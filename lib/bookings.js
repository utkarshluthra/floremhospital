// Staff side of the calendar: the day's bookings, bookings made by phone or at the desk, and each diary's hours and days off.
import { HttpError, json, readJson, str, int } from './http.js';
import { q, one } from './db.js';
import { requireUser } from './auth.js';
import { MODES, freeSlots, book, diaryById, indianMobile, isDay, istDay } from './calendar.js';
import { logAccess, logSeen } from './access-log.js';

const dayStart = day => new Date(`${day}T00:00:00+05:30`);
const askedDay = url => { const d = url.searchParams.get('day') || istDay(Date.now()); if (!isDay(d)) throw new HttpError(400, 'Not a date.'); return d; };
/** A doctor sees their own diary only. */
const ownOnly = u => (u.role !== 'admin' && u.staff_role === 'doctor' ? u.diary_id || 0 : null);
/** Making and changing bookings is for the hospital's staff, not for a doctor's own view. */
async function bookingStaff(req) {
  const u = await requireUser(req, { screen: 'bookings' });
  if (ownOnly(u) !== null) throw new HttpError(403, 'Ask the front desk to make or change a booking.');
  return u;
}

const toBooking = b => ({ id: b.id, diaryId: b.diary_id, diaryName: b.diary_name, mode: b.mode, start: b.start_at, name: b.name, phone: b.phone, age: b.age,
  status: b.status, source: b.source, note: b.note, holdUntil: b.hold_until, fee: b.fee, paidAt: b.paid_at, refund: b.refund, cancelledBy: b.cancelled_by });

async function list(req, url) {
  const u = await requireUser(req, { screen: 'bookings' });
  const day = askedDay(url), from = dayStart(day);
  const rows = await q(`SELECT b.*, d.name AS diary_name FROM bookings b JOIN diaries d ON d.id = b.diary_id
    WHERE b.start_at >= $1 AND b.start_at < $2 AND ($3::int IS NULL OR b.diary_id = $3) ORDER BY b.start_at, d.name`,
    [from.toISOString(), new Date(from.getTime() + 864e5).toISOString(), ownOnly(u)]);
  await logSeen(u, 'bookings seen', [day]);
  return json({ day, bookings: rows.map(toBooking), canEdit: ownOnly(u) === null });
}

async function slots(req, url) {
  await bookingStaff(req);
  const diary = await diaryById(int(url.searchParams.get('diary')) || 0), mode = url.searchParams.get('mode');
  if (!diary || !MODES.includes(mode)) throw new HttpError(400, 'Choose a diary, and visit or video.');
  const from = dayStart(askedDay(url)).getTime();
  return json({ slots: await freeSlots(diary, mode, from, from + 864e5) });
}

async function create(req) {
  const u = await bookingStaff(req);
  const b = await readJson(req);
  const diary = await diaryById(int(b.diaryId) || 0);
  if (!diary || !MODES.includes(b.mode)) throw new HttpError(422, 'Choose a diary, and visit or video.');
  const name = str(b.name, 120), phone = indianMobile(b.phone), age = b.age === '' || b.age == null ? null : int(b.age);
  if (name.length < 2) throw new HttpError(422, 'Enter her name.');
  if (!phone) throw new HttpError(422, 'Enter a 10-digit Indian mobile number.');
  if (age !== null && !(age > 0 && age < 120)) throw new HttpError(422, 'Enter an age in years, or leave it empty.');
  const row = await book(diary, { mode: b.mode, start: b.start, phone, name, age, note: str(b.note, 500), source: b.source === 'walk_in' ? 'walk_in' : 'phone', createdBy: u.id });
  await logAccess(u, 'booking made', row.id);
  return json({ booking: toBooking({ ...row, diary_name: diary.name }) }, 201);
}

/* ---------- diaries ---------- */
const toDiary = d => ({ id: d.id, code: d.code, name: d.name, slotMinutes: d.slot_minutes, offersVideo: d.offers_video, videoFee: d.video_fee, hours: JSON.parse(d.hours), active: d.active, daysOff: d.days_off || [] });
const DIARIES = `SELECT d.*, (SELECT array_agg(to_char(day, 'YYYY-MM-DD') ORDER BY day) FROM diary_days_off o WHERE o.diary_id = d.id AND day >= (now() AT TIME ZONE 'Asia/Kolkata')::date) AS days_off FROM diaries d`;

async function diaryList(req) {
  await requireUser(req, { screen: 'bookings' });
  return json({ diaries: (await q(`${DIARIES} ORDER BY active DESC, name`)).map(toDiary) });
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function diaryInput(b) {
  const code = str(b.code, 20).toUpperCase(), name = str(b.name, 100), slot = int(b.slotMinutes), fee = b.videoFee === '' || b.videoFee == null ? null : int(b.videoFee);
  if (!/^[A-Z0-9_-]{2,20}$/.test(code)) throw new HttpError(422, 'Give the diary a code of 2 to 20 letters or numbers. The WhatsApp assistant uses the same code.');
  if (name.length < 2) throw new HttpError(422, 'Enter the name of the doctor or diary.');
  if (!(slot >= 5 && slot <= 240)) throw new HttpError(422, 'A slot is 5 to 240 minutes long.');
  if (fee !== null && !(fee >= 0 && fee <= 100_000)) throw new HttpError(422, 'Enter the video fee in whole rupees, or leave it empty.');
  if (!Array.isArray(b.hours) || b.hours.length > 40) throw new HttpError(422, 'Add the weekly hours.');
  const hours = b.hours.map(h => {
    if (![0, 1, 2, 3, 4, 5, 6].includes(h?.day) || !TIME.test(h.from) || !TIME.test(h.to) || h.from >= h.to || !['visit', 'video', 'both'].includes(h.mode)) throw new HttpError(422, 'Each line of hours needs a day, a start before its end, and visit, video or both.');
    return { day: h.day, from: h.from, to: h.to, mode: h.mode };
  });
  return [code, name, slot, b.offersVideo === true, fee, JSON.stringify(hours), b.active !== false];
}

async function saveDiary(req, url, [id]) {
  const u = await requireUser(req, { screen: 'diaries' });
  const values = diaryInput(await readJson(req));
  if (await one(`SELECT 1 AS yes FROM diaries WHERE code = $1 AND id <> $2`, [values[0], Number(id) || 0])) throw new HttpError(409, 'Another diary already has this code.');
  const d = id ? await one(`UPDATE diaries SET code=$1, name=$2, slot_minutes=$3, offers_video=$4, video_fee=$5, hours=$6, active=$7, updated_at=now() WHERE id=$8 RETURNING *`, [...values, Number(id)])
    : await one(`INSERT INTO diaries (code, name, slot_minutes, offers_video, video_fee, hours, active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, values);
  if (!d) throw new HttpError(404, 'This diary no longer exists.');
  await logAccess(u, 'diary changed', d.code);
  return json({ diary: toDiary(d) }, id ? 200 : 201);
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
  ['GET', /^admin\/diaries$/, diaryList],
  ['POST', /^admin\/diaries$/, saveDiary],
  ['PUT', /^admin\/diaries\/(\d+)$/, saveDiary],
  ['PUT', /^admin\/diaries\/(\d+)\/days-off\/(\d{4}-\d{2}-\d{2})$/, dayOff],
  ['DELETE', /^admin\/diaries\/(\d+)\/days-off\/(\d{4}-\d{2}-\d{2})$/, dayOff],
];
