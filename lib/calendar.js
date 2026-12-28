// Florem's appointment calendar: diaries (a doctor's, or the hospital's own), their weekly hours and days off, and bookings.
// Times are India time; a booking keeps the diary's slot length at the time it was made.
import { HttpError } from './http.js';
import { q, one } from './db.js';
import { queueEvent } from './outbox.js';

const DAY = 864e5, IST = 330 * 60_000;
export const MODES = ['visit', 'video'];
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
/** The database refuses two active bookings that overlap in one diary (bookings_no_overlap); that is the last word. */
async function guarded(fn) {
  try { return await fn(); } catch (e) { if (e?.code === '23P01') throw TAKEN(); throw e; }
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

/** Moves an active booking within its diary. `tell`: the clinic moved it, so she has to hear of it. */
export async function move(booking, diary, startAt, tell = false) {
  if (new Date(booking.start_at).getTime() === Date.parse(startAt)) return booking;
  const start = await checkSlot(diary, booking.mode, startAt);
  const row = await guarded(() => one(
    `WITH b AS (UPDATE bookings SET start_at = $2::timestamptz, end_at = $2::timestamptz + make_interval(mins => $3::int), updated_at = now()
     WHERE id = $1 AND (status = 'booked' OR (status = 'held' AND hold_until > now()))
       AND NOT EXISTS (SELECT 1 FROM diary_days_off WHERE diary_id = bookings.diary_id AND day = ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)
     RETURNING *)${tell ? `, o AS (${queueEvent(`jsonb_build_object('type', 'booking.moved', 'bookingId', b.id, 'start', to_char(b.start_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))`)})` : ''}
     SELECT * FROM b`, [booking.id, start, diary.slot_minutes]));
  if (!row) throw new HttpError(409, 'This booking can no longer be moved.');
  return row;
}

export const diaryByCode = code => one(`SELECT * FROM diaries WHERE code = $1`, [String(code ?? '')]);
export const diaryById = id => one(`SELECT * FROM diaries WHERE id = $1`, [id]);
export const bookingById = id => (/^[0-9a-f-]{36}$/.test(id || '') ? one(`SELECT * FROM bookings WHERE id = $1`, [id]) : null);
