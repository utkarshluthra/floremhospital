// Numbers about the WhatsApp assistant, and Connect's own record of what staff did there. Counts and ids only.
import { HttpError, json } from './http.js';
import { q } from './db.js';
import { requireUser } from './auth.js';
import { SHARED_DIARY } from './calendar.js';
import { callConnect, connectList, down } from './connect.js';

const RANGES = [7, 30, 90, 365];
const istDay = ms => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);

const period = url => {
  const days = RANGES.includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
  return { from: istDay(Date.now() - (days - 1) * 864e5), to: istDay(Date.now()) };
};
const clicks = (u, { from, to }) => connectList(u, `/clicks?from=${from}&to=${to}`);

/**
 * Women per doctor, each counted once: outreached (her first ever message came through that doctor's link, in the period, from Connect),
 * booked (made a booking in the period by any route, not cancelled, from the calendar), and both. The total counts a
 * woman once however many doctors she has. If Connect cannot say who came by a link, those counts are null: not known, never 0. Numbers are compared here and only the counts leave.
 */
async function doctors(u, { from, to }) {
  const [came, booked, diaries] = await Promise.all([
    connectList(u, `/outreach?from=${from}&to=${to}`).catch(e => { if (e instanceof HttpError) return null; throw e; }),
    // Without her number each booking counts as one woman.
    q(`SELECT DISTINCT d.code, COALESCE(NULLIF(b.phone, ''), b.id::text) AS phone FROM bookings b JOIN diaries d ON d.id = b.diary_id
      WHERE (b.status IN ('booked', 'attended', 'no_show') OR (b.status = 'held' AND b.hold_until > now()))
        AND (b.created_at AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $1 AND $2`, [from, to]),
    q(`SELECT code, name FROM diaries ORDER BY name`),
  ]);
  const key = r => `${r.code}|${r.phone}`, women = rows => new Set(rows.map(r => r.phone)).size, bookedKeys = new Set(booked.map(key));
  const count = (code, name) => {
    const mine = rows => (code === null ? rows : rows.filter(r => r.code === code));
    return { name, outreached: came && women(mine(came)), booked: women(mine(booked)), both: came && women(mine(came).filter(r => bookedKeys.has(key(r)))) };
  };
  const names = new Map([...(came || []).map(r => [r.code, r.code]), ...diaries.map(d => [d.code, d.name]), [SHARED_DIARY, 'Florem (shared diary)']]);
  return [...[...names].map(([code, name]) => count(code, name)), count(null, 'All doctors')];
}

async function report(req, url) {
  const u = await requireUser(req, { screen: 'report' });
  const span = period(url);
  const [week, rows, perDoctor] = await Promise.all([callConnect(u, 'GET', '/insights'), clicks(u, span), doctors(u, span)]);
  if (typeof week?.new_chats !== 'number') throw down('Connect sent an answer this site does not understand.');
  const sources = {};
  for (const r of rows) {
    const s = (sources[r.source] ??= { source: r.source, clicks: 0, chats: 0, bookings: 0 });
    for (const k of ['clicks', 'chats', 'bookings']) s[k] += r[k];
  }
  return json({ week, doctors: perDoctor, sources: Object.values(sources).sort((a, b) => b.chats - a.chats || b.clicks - a.clicks) });
}

async function csv(req, url) {
  const u = await requireUser(req, { screen: 'report' });
  // A leading = + - @ would run as a formula in Excel.
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const span = period(url), [rows, perDoctor] = await Promise.all([clicks(u, span), doctors(u, span)]);
  const lines = ['Doctor,Outreached,Booked,Outreached and booked', ...perDoctor.map(d => [d.name, d.outreached ?? 'Not known', d.booked, d.both ?? 'Not known'].map(cell).join(',')), '',
    'Day,Source,Clicks,Chats,Bookings', ...rows.map(r => [r.day, r.source, r.clicks, r.chats, r.bookings].map(cell).join(','))];
  // The mark at the start makes Excel read Hindi and Punjabi names correctly.
  return new Response(`\ufeff${lines.join('\r\n')}`, {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="florem-whatsapp-report.csv"', 'cache-control': 'no-store' },
  });
}

async function audit(req, url) {
  const u = await requireUser(req, { admin: true });
  const before = url.searchParams.get('before');
  if (before && Number.isNaN(Date.parse(before))) throw new HttpError(400, 'Not a time.');
  const rows = await connectList(u, `/audit${before ? `?before=${encodeURIComponent(before)}` : ''}`);
  return json({ entries: rows.map(r => ({ at: r.at, userName: r.who, action: String(r.action || '').replaceAll('_', ' '), item: r.conversation_id || '' })) });
}

export const REPORT_ROUTES = [
  ['GET', /^admin\/whatsapp-report$/, report],
  ['GET', /^admin\/whatsapp-report\.csv$/, csv],
  ['GET', /^admin\/connect-audit$/, audit],
];
