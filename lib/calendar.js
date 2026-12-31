// Florem's appointment calendar: diaries (a doctor's, or the hospital's own), their weekly hours and days off, and bookings.
// Times are India time; a booking keeps the diary's slot length at the time it was made.
import { HttpError } from './http.js';
import { q, one } from './db.js';
import { queueEvent } from './outbox.js';

const DAY = 864e5, IST = 330 * 60_000;
export const MODES = ['visit', 'video'];
/** The hospital's shared diary. A booking there is nobody's own patient until staff give it to a doctor. */
export const SHARED_DIARY = 'FLRM';
export const istDay = t => new Date(new Date(t).getTime() + IST).toISOString().slice(0, 10);
export const isDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const atIst = (day, minutes) => Date.parse(`${day}T00:00:00+05:30`) + minutes * 60_000;
const minutes = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

/** 91XXXXXXXXXX, the form Connect uses, or null. */
export function indianMobile(v) {
  const p = String(v ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(p) ? `91${p}` : null;
}

/** Every slot of a diary's weekly hours in [from, to), booked or not. */
function gridSlots(diary, mode, from, to, daysOff) {
  const out = new Set(), step = diary.slot_minutes;
  for (let t = Date.parse(istDay(from)); t <= Date.parse(istDay(to)); t += DAY) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (daysOff.has(day)) continue;
    for (const h of JSON.parse(diary.hours)) {
      if (h.day !== new Date(t).getUTCDay() || (h.mode !== 'both' && h.mode !== mode)) continue;
      for (let m = minutes(h.from); m + step <= minutes(h.to); m += step) {
        const at = atIst(day, m);
        if (at >= from && at < to) out.add(at);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

const daysOff = async id => new Set((await q(`SELECT to_char(day, 'YYYY-MM-DD') AS day FROM diary_days_off WHERE diary_id = $1`, [id])).map(r => r.day));
const offers = (diary, mode) => diary.active && (mode === 'visit' || diary.offers_video);

/** Free start times from now on, at most 92 days ahead. Slots overlapping a booking or a running hold are left out. */
export async function freeSlots(diary, mode, from, to) {
  const a = Math.max(from, Date.now()), b = Math.min(to, Date.now() + 92 * DAY);
  if (!offers(diary, mode) || !(a < b)) return [];
  const [off, busy] = await Promise.all([daysOff(diary.id), q(`SELECT start_at, end_at FROM bookings WHERE diary_id = $1 AND end_at > $2 AND start_at < $3::timestamptz + interval '1 day'
    AND (status IN ('booked', 'attended', 'no_show') OR (status = 'held' AND hold_until > now()))`, [diary.id, new Date(a).toISOString(), new Date(b).toISOString()])]);
  const taken = busy.map(r => [new Date(r.start_at).getTime(), new Date(r.end_at).getTime()]);
  const len = diary.slot_minutes * 60_000;
  return gridSlots(diary, mode, a, b, off).filter(s => !taken.some(([x, y]) => s < y && s + len > x)).map(s => new Date(s));
}

const TAKEN = () => new HttpError(409, 'This time is no longer free. Choose another.', { code: 'slot_taken' });
/** The database refuses two active bookings that overlap in one diary (bookings_no_overlap); that is the last word.
    Several writers on one time can also end as a deadlock (40P01), which Postgres resolves by letting one of them through. */
async function guarded(fn) {
  try { return await fn(); } catch (e) { if (['23P01', '40P01'].includes(e?.code)) throw TAKEN(); throw e; }
}

/** Whether a booking lies inside the diary's weekly hours. */
export function inHours(diary, b) {
  const day = istDay(b.start_at), at = hhmm => atIst(day, minutes(hhmm));
  return offers(diary, b.mode) && JSON.parse(diary.hours).some(h => h.day === new Date(day).getUTCDay() && (h.mode === 'both' || h.mode === b.mode)
    && at(h.from) <= new Date(b.start_at).getTime() && at(h.to) >= new Date(b.end_at).getTime());
}

async function checkSlot(diary, mode, start) {
  const t = Date.parse(start);
  if (Number.isNaN(t)) throw new HttpError(400, 'That is not a time.');
  if (!offers(diary, mode) || t <= Date.now() || !gridSlots(diary, mode, t, t + 1, await daysOff(diary.id)).length) throw TAKEN();
  // An unpaid hold that has run out gives its slot up when somebody else wants it.
  await q(`UPDATE bookings SET status = 'cancelled', cancelled_by = 'unpaid', updated_at = now()
    WHERE diary_id = $1 AND status = 'held' AND hold_until <= now() AND start_at < $3 AND end_at > $2`,
    [diary.id, new Date(t).toISOString(), new Date(t + diary.slot_minutes * 60_000).toISOString()]);
  return new Date(t).toISOString();
}

export async function book(diary, b) {
  const start = await checkSlot(diary, b.mode, b.start);
  const row = await guarded(() => one(
    `INSERT INTO bookings (diary_id, mode, start_at, end_at, phone, name, age, source, note, created_by, status, hold_until, fee)
     SELECT $1, $2, $3::timestamptz, $3::timestamptz + make_interval(mins => $4::int), $5, $6, $7::int, $8, $9, $10::int, $11, $12::timestamptz, $13::int
     WHERE NOT EXISTS (SELECT 1 FROM diary_days_off WHERE diary_id = $1 AND day = ($3::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)
     RETURNING *`,
    [diary.id, b.mode, start, diary.slot_minutes, b.phone, b.name, b.age ?? null, b.source, b.note || '', b.createdBy ?? null,
      b.holdUntil ? 'held' : 'booked', b.holdUntil?.toISOString() ?? null, b.fee ?? null]));
  if (!row) throw TAKEN();
  return row;
}

/**
 * Moves an active booking to another time, another diary, or both; its payment stays with it. `tell`: staff did it, so
 * Connect hears the time, and the doctor's code if that changed. Connect writes to her only when the time is new.
 */
export async function move(booking, diary, startAt, tell = false) {
  const newDiary = diary.id !== booking.diary_id;
  // Asked again, or already there: nothing to do.
  const there = b => b.diary_id === diary.id && new Date(b.start_at).getTime() === Date.parse(startAt) && (b.status === 'booked' || (b.status === 'held' && new Date(b.hold_until) > new Date()));
  if (there(booking)) return booking;
  const start = await checkSlot(diary, booking.mode, startAt);
  const event = `jsonb_build_object('type', 'booking.moved', 'bookingId', b.id, 'start', to_char(b.start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
    ${newDiary ? `|| jsonb_build_object('doctorCode', (SELECT code FROM diaries WHERE id = b.diary_id))` : ''}`;
  // It must still be where staff saw it: a move of hers in the same moment is not undone.
  const row = await guarded(() => one(
    `WITH b AS (UPDATE bookings SET start_at = $2::timestamptz, end_at = $2::timestamptz + make_interval(mins => $3::int), diary_id = $4::int, updated_at = now()
     WHERE id = $1 AND start_at = $5::timestamptz AND diary_id = $6::int AND (status = 'booked' OR (status = 'held' AND hold_until > now()))
       AND NOT EXISTS (SELECT 1 FROM diary_days_off o WHERE o.diary_id = $4::int AND o.day = ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)
     RETURNING *)${tell ? `, o AS (${queueEvent(event)})` : ''}
     SELECT * FROM b`, [booking.id, start, diary.slot_minutes, diary.id, new Date(booking.start_at).toISOString(), booking.diary_id]));
  const now = row || await bookingById(booking.id);
  if (!row && there(now)) return now; // the same request, a moment earlier
  if (!row) throw new HttpError(409, 'This booking has changed or can no longer be moved. Look at it again.');
  return row;
}

export const diaryByCode = code => one(`SELECT * FROM diaries WHERE code = $1`, [String(code ?? '')]);
export const diaryById = id => one(`SELECT * FROM diaries WHERE id = $1`, [id]);
export const bookingById = id => (/^[0-9a-f-]{36}$/.test(id || '') ? one(`SELECT * FROM bookings WHERE id = $1`, [id]) : null);
