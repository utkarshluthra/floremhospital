// Staff side of the calendar: the day's bookings, bookings made by phone or at the desk, and each diary's hours and days off.
import { HttpError, json, readJson, str, int } from './http.js';
import { q, one } from './db.js';
import { requireUser } from './auth.js';
import { SHARED_DIARY, freeSlots, book, move, diaryById, bookingById, indianMobile, inHours, isDay, istDay } from './calendar.js';
import { queueEvent } from './outbox.js';
import { sweep, refundOnCancel } from './payments.js';
import { doNotPhone } from './connect.js';
import { logAccess, logSeen } from './access-log.js';

const dayStart = day => new Date(`${day}T00:00:00+05:30`);
const askedDay = url => { const d = url.searchParams.get('day') || istDay(Date.now()); if (!isDay(d)) throw new HttpError(400, 'Not a date.'); return d; };
/** A doctor sees their own diary only, and nobody whose booking was cancelled: she is no longer their patient. */
const ownOnly = u => (u.role !== 'admin' && u.staff_role === 'doctor' ? u.diary_id || 0 : null);
/** Making and changing bookings is for the hospital's staff, not for a doctor's own view. */
async function bookingStaff(req) {
  const u = await requireUser(req, { screen: 'bookings' });
  if (ownOnly(u) !== null) throw new HttpError(403, 'Ask the front desk to make or change a booking.');
  return u;
}

const toBooking = b => ({ id: b.id, diaryId: b.diary_id, diaryName: b.diary_name, shared: b.diary_code === SHARED_DIARY, mode: b.mode, start: b.start_at, name: b.name || 'Details removed at her request', phone: b.phone, age: b.age,
  status: b.status, source: b.source, note: b.note, holdUntil: b.hold_until, fee: b.fee, paidAt: b.paid_at, refund: b.refund, refundedAt: b.refunded_at, deskPaidAt: b.desk_paid_at, deskRefundDue: b.desk_refund_due && !b.desk_refunded_at, deskRefundedAt: b.desk_refunded_at, cancelledBy: b.cancelled_by, untold: b.untold === true });

/** Her latest bookings, for the side of her chat; a doctor gets those in their own diary. No phone number. */
export async function bookingsOf(u, phone) {
  const rows = phone ? await q(`SELECT b.*, d.name AS diary_name, d.code AS diary_code FROM bookings b JOIN diaries d ON d.id = b.diary_id
    WHERE b.phone = $1 AND ($2::int IS NULL OR (b.diary_id = $2 AND b.status <> 'cancelled' AND d.code <> $3)) ORDER BY b.start_at DESC LIMIT 5`, [phone, ownOnly(u), SHARED_DIARY]) : [];
  return rows.map(b => ({ ...toBooking(b), phone: undefined }));
}

async function list(req, url) {
  const u = await requireUser(req, { screen: 'bookings' });
  const day = askedDay(url), from = dayStart(day);
  const rows = await q(`SELECT b.*, d.name AS diary_name, d.code AS diary_code, EXISTS (SELECT 1 FROM connect_outbox o WHERE o.booking_id = b.id AND o.sent_at IS NULL) AS untold FROM bookings b JOIN diaries d ON d.id = b.diary_id
    WHERE b.start_at >= $1 AND b.start_at < $2 AND ($3::int IS NULL OR (b.diary_id = $3 AND b.status <> 'cancelled' AND d.code <> $4)) ORDER BY b.start_at, d.name`,
    [from.toISOString(), new Date(from.getTime() + 864e5).toISOString(), ownOnly(u), SHARED_DIARY]);
  await logSeen(u, 'bookings seen', [day]);
  const unsafe = rows.length ? await doNotPhone(u) : new Set();
  const bookings = rows.map(b => { const callUnsafe = !!unsafe?.has(b.phone); return { ...toBooking(b), callUnsafe, ...((callUnsafe || !unsafe) && { phone: null }) }; });
  // Shown whatever day is open, or money owed for a day nobody looks at would be forgotten.
  const owed = ownOnly(u) !== null ? [] : await q(`SELECT DISTINCT to_char(start_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day FROM bookings WHERE desk_refund_due AND desk_refunded_at IS NULL ORDER BY day`);
  return json({ day, bookings, numbersHidden: !unsafe, canEdit: ownOnly(u) === null, deskRefundDays: owed.map(r => r.day) });
}

// Staff book visits only: a video consultation needs the link that Connect sends in the chat.
async function slots(req, url) {
  await bookingStaff(req);
  const diary = await diaryById(int(url.searchParams.get('diary')) || 0), mode = url.searchParams.get('mode') === 'video' ? 'video' : 'visit';
  if (!diary) throw new HttpError(400, 'Choose a diary.');
  const from = dayStart(askedDay(url)).getTime();
  return json({ slots: await freeSlots(diary, mode, from, from + 864e5) });
}

async function create(req) {
  const u = await bookingStaff(req);
  const b = await readJson(req);
  const diary = await diaryById(int(b.diaryId) || 0);
  if (!diary) throw new HttpError(422, 'Choose a diary.');
  const name = str(b.name, 120), phone = indianMobile(b.phone), age = b.age === '' || b.age == null ? null : int(b.age);
  if (name.length < 2) throw new HttpError(422, 'Enter her name.');
  if (!phone) throw new HttpError(422, 'Enter a 10-digit Indian mobile number.');
  if (age !== null && !(age > 0 && age < 120)) throw new HttpError(422, 'Enter an age in years, or leave it empty.');
  const row = await book(diary, { mode: 'visit', start: b.start, phone, name, age, note: str(b.note, 500), source: b.source === 'walk_in' ? 'walk_in' : 'phone', createdBy: u.id });
  await logAccess(u, 'booking made', row.id);
  return json({ booking: toBooking({ ...row, diary_name: diary.name, diary_code: diary.code }) }, 201);
}

// What staff can do to a booking: which bookings it applies to, what changes, and what Connect is told.
const CHANGES = {
  attended: { when: `status = 'booked' AND (start_at AT TIME ZONE 'Asia/Kolkata')::date <= (now() AT TIME ZONE 'Asia/Kolkata')::date`, set: `status = 'attended'`,
    event: `jsonb_build_object('type', 'booking.attended', 'bookingId', b.id)`, log: 'booking: she came', no: 'Only a booking of today or earlier that is still open can be marked as came.' },
  'no-show': { when: `status = 'booked' AND start_at <= now()`, set: `status = 'no_show'`,
    event: `jsonb_build_object('type', 'booking.no_show', 'bookingId', b.id)`, log: 'booking: did not come', no: 'This can be recorded only once the appointment time has come, for a booking that is still open.' },
  // The clinic cancels, so whatever she paid goes back in full.
  cancel: { when: `status IN ('booked', 'held')`, set: `status = 'cancelled', cancelled_by = 'clinic', ${refundOnCancel('true')}`,
    event: `jsonb_strip_nulls(jsonb_build_object('type', 'booking.cancelled', 'bookingId', b.id, 'refund', CASE WHEN b.desk_paid_at IS NULL THEN b.refund END, 'refundAtDesk', CASE WHEN b.desk_refund_due THEN true END))`, log: 'booking cancelled', no: 'This booking is over or already cancelled.' },
  // One row, one winner: if her payment by link got here first this is refused, so she is not charged twice.
  'paid-at-desk': { when: `mode = 'visit' AND status IN ('booked', 'attended') AND paid_at IS NULL AND desk_paid_at IS NULL`, set: `desk_paid_at = now()`,
    event: `jsonb_build_object('type', 'booking.paid_at_desk', 'bookingId', b.id)`, log: 'booking: paid at Florem', no: 'She has already paid, or this visit is over. Do not charge her: look at the booking again.' },
  'desk-refunded': { when: `desk_refund_due AND desk_refunded_at IS NULL`, set: `desk_refunded_at = now()`, log: 'booking: money given back at Florem', no: 'No money is waiting to be given back for this booking.' },
};

async function change(req, url, [id, what]) {
  const u = await bookingStaff(req);
  const cur = await bookingById(id);
  if (!cur) throw new HttpError(404, 'This booking no longer exists.');
  if (what === 'move') {
    const b = await readJson(req), diary = await diaryById(b.diaryId === undefined ? cur.diary_id : int(b.diaryId) || 0);
    if (!diary) throw new HttpError(422, 'Choose a doctor from the list.');
    await move(cur, diary, b.start, true);
    await logAccess(u, diary.id === cur.diary_id ? 'booking moved' : 'booking given to another diary', id, diary.id === cur.diary_id ? '' : diary.code);
  } else {
    const c = CHANGES[what];
    const done = await one(`WITH b AS (UPDATE bookings SET ${c.set}, updated_at = now() WHERE id = $1 AND ${c.when} RETURNING *)${c.event ? `, o AS (${queueEvent(c.event)})` : ''} SELECT id FROM b`, [id]);
    if (!done) throw new HttpError(409, c.no);
    await logAccess(u, c.log, id);
  }
  await sweep();
  // Not told yet is not an error: the change stands and is sent as soon as Connect answers.
  const waiting = await one(`SELECT 1 AS yes FROM connect_outbox WHERE booking_id = $1 AND sent_at IS NULL LIMIT 1`, [id]);
  return json({ ok: true, viaWhatsapp: cur.source === 'whatsapp', told: cur.source === 'whatsapp' && !waiting });
}

/* ---------- diaries ---------- */
const toDiary = d => ({ id: d.id, code: d.code, name: d.name, about: d.about, slotMinutes: d.slot_minutes, shared: d.code === SHARED_DIARY, offersVideo: d.offers_video, visitFee: d.visit_fee, videoFee: d.video_fee, hours: JSON.parse(d.hours), active: d.active, daysOff: d.days_off || [] });
const DIARIES = `SELECT d.*, (SELECT array_agg(to_char(day, 'YYYY-MM-DD') ORDER BY day) FROM diary_days_off o WHERE o.diary_id = d.id AND day >= (now() AT TIME ZONE 'Asia/Kolkata')::date) AS days_off FROM diaries d`;

async function diaryList(req) {
  await requireUser(req, { screen: 'bookings' });
  return json({ diaries: (await q(`${DIARIES} ORDER BY active DESC, name`)).map(toDiary) });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function diaryInput(b) {
  const code = str(b.code, 20).toUpperCase(), name = str(b.name, 100), slot = int(b.slotMinutes);
  const [visitFee, videoFee] = [b.visitFee, b.videoFee].map(v => (v === '' || v == null ? null : int(v) ?? -1));
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw new HttpError(422, 'Give the diary a code of 2 to 20 letters or numbers. The WhatsApp assistant uses the same code.');
  if (name.length < 2) throw new HttpError(422, 'Enter the name of the doctor or diary.');
  if (!(slot >= 5 && slot <= 240)) throw new HttpError(422, 'A slot is 5 to 240 minutes long.');
  for (const fee of [visitFee, videoFee]) if (fee !== null && !(fee >= 0 && fee <= 100_000)) throw new HttpError(422, 'Enter each fee in whole rupees, or leave it empty.');
  const about = str(b.about, 80).replace(/\s+/g, ' ');
  // The assistant recommends a doctor by this line, so a doctor who can be booked needs one.
  if (!about && b.active !== false && code !== SHARED_DIARY) throw new HttpError(422, 'Enter the doctor\'s speciality, for example High-risk pregnancy. The WhatsApp assistant uses it to choose a doctor.');
  if (!Array.isArray(b.hours) || b.hours.length > 40) throw new HttpError(422, 'Add the weekly hours.');
  const hours = b.hours.map(h => {
    if (![0, 1, 2, 3, 4, 5, 6].includes(h?.day) || !TIME.test(h.from) || !TIME.test(h.to) || h.from >= h.to || !['visit', 'video', 'both'].includes(h.mode)) throw new HttpError(422, 'Each line of hours needs a day, a start before its end, and visit, video or both.');
    return { day: h.day, from: h.from, to: h.to, mode: h.mode };
  });
  return [code, name, slot, b.offersVideo === true, videoFee, visitFee, JSON.stringify(hours), b.active !== false, about];
}

async function saveDiary(req, url, [id]) {
  const u = await requireUser(req, { screen: 'diaries' });
  const values = diaryInput(await readJson(req));
  if (await one(`SELECT 1 AS yes FROM diaries WHERE code = $1 AND id <> $2`, [values[0], Number(id) || 0])) throw new HttpError(409, 'Another diary already has this code.');
  const d = id ? await one(`UPDATE diaries SET code=$1, name=$2, slot_minutes=$3, offers_video=$4, video_fee=$5, visit_fee=$6, hours=$7, active=$8, about=$9, updated_at=now() WHERE id=$10 RETURNING *`, [...values, Number(id)])
    : await one(`INSERT INTO diaries (code, name, slot_minutes, offers_video, video_fee, visit_fee, hours, active, about) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, values);
  if (!d) throw new HttpError(404, 'This diary no longer exists.');
  await logAccess(u, 'diary changed', d.code);
  // Bookings outside the new hours stay: someone has to move or cancel them, so she is told.
  const ahead = await q(`SELECT mode, start_at, end_at FROM bookings WHERE diary_id = $1 AND start_at > now() AND (status = 'booked' OR (status = 'held' AND hold_until > now())) ORDER BY start_at`, [d.id]);
  return json({ diary: toDiary(d), outside: ahead.filter(b => !inHours(d, b)).map(b => istDay(b.start_at)) }, id ? 200 : 201);
}

async function dayOff(req, url, [id, day]) {
  const u = await requireUser(req, { screen: 'diaries' });
  const d = await diaryById(Number(id));
  if (!d || !isDay(day)) throw new HttpError(404, 'This diary or date does not exist.');
  if (req.method === 'DELETE') await q(`DELETE FROM diary_days_off WHERE diary_id = $1 AND day = $2`, [d.id, day]);
  else await q(`INSERT INTO diary_days_off (diary_id, day) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [d.id, day]);
  await logAccess(u, req.method === 'DELETE' ? 'day off removed' : 'day off added', d.code, day);
  // Bookings already made stay: someone has to move or cancel them, so she is told.
  const from = dayStart(day);
  const n = await one(`SELECT count(*)::int AS n FROM bookings WHERE diary_id = $1 AND status IN ('booked', 'held') AND start_at >= $2 AND start_at < $3`, [d.id, from.toISOString(), new Date(from.getTime() + 864e5).toISOString()]);
  return json({ ok: true, bookings: n.n });
}

export const BOOKING_ROUTES = [
  ['GET', /^admin\/bookings$/, list],
  ['POST', /^admin\/bookings$/, create],
  ['GET', /^admin\/bookings\/slots$/, slots],
  ['POST', /^admin\/bookings\/([0-9a-f-]{36})\/(move|cancel|attended|no-show|paid-at-desk|desk-refunded)$/, change],
  ['GET', /^admin\/diaries$/, diaryList],
  ['POST', /^admin\/diaries$/, saveDiary],
  ['PUT', /^admin\/diaries\/(\d+)$/, saveDiary],
  ['PUT', /^admin\/diaries\/(\d+)\/days-off\/(\d{4}-\d{2}-\d{2})$/, dayOff],
  ['DELETE', /^admin\/diaries\/(\d+)\/days-off\/(\d{4}-\d{2}-\d{2})$/, dayOff],
];
