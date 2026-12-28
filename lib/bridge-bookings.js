// Connect's signed questions about the calendar: free times, booking, moving and cancelling by the patient, and who is a patient.
import { HttpError, json, str } from './http.js';
import { q, one } from './db.js';
import { signedBody } from './connect.js';
import { provider, holdMinutes, payable, refundOnCancel } from './payments.js';
import { MODES, SHARED_DIARY, freeSlots, book, move, diaryByCode, diaryById, bookingById } from './calendar.js';

// Her WhatsApp number, checked by WhatsApp and maybe from abroad: country code and digits, taken as it is.
const whatsappNumber = v => (/^\d{8,15}$/.test(v) ? String(v) : null);

const need = (row, what) => { if (!row) throw new HttpError(404, `There is no such ${what}.`); return row; };

async function slots(req) {
  const b = await signedBody(req, '/slots');
  const from = Date.parse(b.from), to = Date.parse(b.to);
  if (!MODES.includes(b.mode) || Number.isNaN(from) || Number.isNaN(to)) throw new HttpError(400, 'Send doctorCode, mode, from and to.');
  const diary = need(await diaryByCode(b.doctorCode), 'diary');
  if (b.mode === 'video' && diary.video_fee && !provider()) return json({ slots: [] }); // no way to pay
  return json({ slots: await freeSlots(diary, b.mode, from, to) });
}

/** The doctors she can choose from, and the hospital's shared diary apart: it is no doctor, only a fallback. */
async function doctors(req) {
  await signedBody(req, '/doctors');
  const all = (await q(`SELECT * FROM diaries WHERE active ORDER BY name, code`)).map(d => {
    const hours = JSON.parse(d.hours), has = mode => hours.some(h => h.mode === 'both' || h.mode === mode);
    const modes = MODES.filter(m => has(m) && (m === 'visit' || (d.offers_video && (!d.video_fee || provider()))));
    return { code: d.code, name: d.name, about: d.about || null, modes, visitFee: d.visit_fee || null, videoFee: d.video_fee || null };
  }).filter(d => d.modes.length);
  const { name, about, ...shared } = all.find(d => d.code === SHARED_DIARY) || {};
  return json({ doctors: all.filter(d => d.code !== SHARED_DIARY), shared: shared.code ? shared : null });
}

async function create(req, url) {
  const b = await signedBody(req, '/bookings');
  const phone = whatsappNumber(b.phone), name = str(b.name, 120), age = Number.isInteger(b.age) && b.age > 0 && b.age < 120 ? b.age : null;
  if (!MODES.includes(b.mode) || !phone || !name) throw new HttpError(400, 'Send doctorCode, mode, start, phone, name and age.');
  const diary = need(await diaryByCode(b.doctorCode), 'diary');
  const pay = b.mode === 'video' && diary.video_fee ? provider() : null;
  if (b.mode === 'video' && diary.video_fee && !pay) throw new HttpError(503, 'Video payments are not set up.');
  // The same request again (a lost answer): the booking she already has, not a refusal.
  const same = Number.isNaN(Date.parse(b.start)) ? null : await one(`SELECT * FROM bookings WHERE diary_id = $1 AND phone = $2 AND mode = $3 AND start_at = $4 AND (status = 'booked' OR (status = 'held' AND hold_until > now()))`, [diary.id, phone, b.mode, new Date(b.start).toISOString()]);
  const row = same || await book(diary, { mode: b.mode, start: b.start, phone, name, age, source: 'whatsapp', ...(pay && { fee: diary.video_fee, holdUntil: new Date(Date.now() + holdMinutes() * 60_000) }) });
  return json({ bookingId: row.id, start: row.start_at, payment: row.status === 'held' ? { url: provider().link(row, url.origin), amount: row.fee, expiresAt: row.hold_until } : null, payable: payable(row, diary) });
}

/** Her link to pay for a visit, now or later: always the same one. The visit is booked whether she pays or not. */
async function payLink(req, url) {
  const row = need(await bookingById((await signedBody(req, '/bookings/pay')).bookingId), 'booking');
  if (row.mode === 'visit' && row.status !== 'cancelled') {
    if (row.desk_paid_at) throw new HttpError(409, 'She has already paid at Florem.', { code: 'paid_at_desk' });
    if (row.paid_at) throw new HttpError(409, 'She has already paid on WhatsApp.', { code: 'paid' });
  }
  const amount = payable(row, await diaryById(row.diary_id));
  // The fee is fixed with the first link, so a later change of the diary's fee does not change what she was told.
  const b = amount && await one(`UPDATE bookings SET fee = COALESCE(fee, $2::int), updated_at = now()
    WHERE id = $1 AND status = 'booked' AND paid_at IS NULL AND desk_paid_at IS NULL RETURNING *`, [row.id, amount]);
  if (!b) throw new HttpError(409, 'Payment on WhatsApp is not offered for this booking.', { code: 'not_offered' });
  return json({ url: provider().link(b, url.origin), amount: b.fee, expiresAt: b.start_at });
}

async function reschedule(req) {
  const b = await signedBody(req, '/bookings/reschedule');
  const row = need(await bookingById(b.bookingId), 'booking');
  // With a doctor's code she has chosen another doctor; Connect knows, so it is not told again.
  const diary = b.doctorCode === undefined ? await diaryById(row.diary_id) : need(await diaryByCode(b.doctorCode), 'diary');
  return json({ start: (await move(row, diary, b.start)).start_at });
}

/** She cancels: a paid booking is refunded in full more than 2 hours before it starts, else not. Asking twice changes nothing. */
async function cancel(req) {
  const b = await signedBody(req, '/bookings/cancel');
  const row = need(await bookingById(b.bookingId), 'booking');
  const done = await one(`UPDATE bookings SET status = 'cancelled', cancelled_by = 'patient', updated_at = now(),
      ${refundOnCancel(`start_at > now() + interval '2 hours'`)}
    WHERE id = $1 AND status IN ('booked', 'held') RETURNING *`, [row.id]) || await bookingById(row.id);
  if (done.status !== 'cancelled') throw new HttpError(409, 'This booking is over and cannot be cancelled.');
  return json({ refund: done.desk_paid_at ? null : done.refund, ...(done.desk_refund_due && { refundAtDesk: true }) });
}

/** Connect's minute job asks once a hold should have run out: give the time up, or say that she paid. */
async function expireHold(req) {
  const id = (await signedBody(req, '/holds/expire')).bookingId;
  if (await one(`SELECT 1 AS yes FROM bookings WHERE id::text = $1 AND status = 'held' AND hold_until > now()`, [String(id)])) throw new HttpError(409, 'The hold has not run out yet.');
  await q(`UPDATE bookings SET status = 'cancelled', cancelled_by = 'unpaid', updated_at = now() WHERE id::text = $1 AND status = 'held' AND hold_until <= now()`, [String(id)]);
  const b = await bookingById(id);
  // A visit is never held: unpaid, it simply stays booked.
  return json({ status: !b || b.status === 'cancelled' ? 'released' : b.mode === 'visit' && !b.paid_at ? 'kept' : 'paid' });
}

/** Known here means she has come to an appointment made in this calendar. */
async function lookup(req) {
  const phone = whatsappNumber((await signedBody(req, '/patients/lookup')).phone);
  if (!phone) throw new HttpError(400, 'Send a phone number.');
  return json({ patient: !!(await one(`SELECT 1 AS yes FROM bookings WHERE phone = $1 AND status = 'attended' LIMIT 1`, [phone])) });
}

export const BRIDGE_BOOKING_ROUTES = [
  ['POST', /^bridge\/doctors$/, doctors],
  ['POST', /^bridge\/slots$/, slots],
  ['POST', /^bridge\/bookings$/, create],
  ['POST', /^bridge\/bookings\/pay$/, payLink],
  ['POST', /^bridge\/bookings\/reschedule$/, reschedule],
  ['POST', /^bridge\/bookings\/cancel$/, cancel],
  ['POST', /^bridge\/holds\/expire$/, expireHold],
  ['POST', /^bridge\/patients\/lookup$/, lookup],
];
