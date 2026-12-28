// Connect's signed questions about the calendar: free times, booking, moving and cancelling by the patient, and who is a patient.
import { HttpError, json, str } from './http.js';
import { q, one } from './db.js';
import { signedBody } from './connect.js';
import { provider, holdMinutes } from './payments.js';
import { MODES, freeSlots, book, move, diaryByCode, diaryById, bookingById } from './calendar.js';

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
  return json({ bookingId: row.id, start: row.start_at, payment: row.status === 'held' ? { url: provider().link(row, url.origin), amount: row.fee, expiresAt: row.hold_until } : null });
}

async function reschedule(req) {
  const b = await signedBody(req, '/bookings/reschedule');
  const row = need(await bookingById(b.bookingId), 'booking');
  return json({ start: (await move(row, await diaryById(row.diary_id), b.start)).start_at });
}

/** She cancels: a paid booking is refunded in full more than 2 hours before it starts, else not. Asking twice changes nothing. */
async function cancel(req) {
  const b = await signedBody(req, '/bookings/cancel');
  const row = need(await bookingById(b.bookingId), 'booking');
  const done = await one(`UPDATE bookings SET status = 'cancelled', cancelled_by = 'patient', updated_at = now(),
      refund = CASE WHEN paid_at IS NOT NULL AND start_at > now() + interval '2 hours' THEN fee END
    WHERE id = $1 AND status IN ('booked', 'held') RETURNING *`, [row.id]) || await bookingById(row.id);
  if (done.status !== 'cancelled') throw new HttpError(409, 'This booking is over and cannot be cancelled.');
  return json({ refund: done.refund });
}

/** Connect's minute job asks once a hold should have run out: give the time up, or say that she paid. */
async function expireHold(req) {
  const id = (await signedBody(req, '/holds/expire')).bookingId;
  if (await one(`SELECT 1 AS yes FROM bookings WHERE id::text = $1 AND status = 'held' AND hold_until > now()`, [String(id)])) throw new HttpError(409, 'The hold has not run out yet.');
  await q(`UPDATE bookings SET status = 'cancelled', cancelled_by = 'unpaid', updated_at = now() WHERE id::text = $1 AND status = 'held' AND hold_until <= now()`, [String(id)]);
  const b = await bookingById(id);
  return json({ status: b && b.status !== 'cancelled' ? 'paid' : 'released' });
}

/** Known here means she has come to an appointment made in this calendar. */
async function lookup(req) {
  const phone = whatsappNumber((await signedBody(req, '/patients/lookup')).phone);
  if (!phone) throw new HttpError(400, 'Send a phone number.');
  return json({ patient: !!(await one(`SELECT 1 AS yes FROM bookings WHERE phone = $1 AND status = 'attended' LIMIT 1`, [phone])) });
}

export const BRIDGE_BOOKING_ROUTES = [
  ['POST', /^bridge\/slots$/, slots],
  ['POST', /^bridge\/bookings$/, create],
  ['POST', /^bridge\/bookings\/reschedule$/, reschedule],
  ['POST', /^bridge\/bookings\/cancel$/, cancel],
  ['POST', /^bridge\/holds\/expire$/, expireHold],
  ['POST', /^bridge\/patients\/lookup$/, lookup],
];
