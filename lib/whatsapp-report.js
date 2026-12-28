// Numbers about the WhatsApp assistant, and Connect's own record of what staff did there. Counts and ids only.
import { HttpError, json } from './http.js';
import { requireUser } from './auth.js';
import { callConnect, connectList, down } from './connect.js';

const RANGES = [7, 30, 90, 365];
const istDay = ms => new Date(ms + 330 * 60_000).toISOString().slice(0, 10);

function clicks(u, url) {
  const days = RANGES.includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
  return connectList(u, `/clicks?from=${istDay(Date.now() - (days - 1) * 864e5)}&to=${istDay(Date.now())}`);
}

async function report(req, url) {
  const u = await requireUser(req, { screen: 'report' });
  const [week, rows] = await Promise.all([callConnect(u, 'GET', '/insights'), clicks(u, url)]);
  if (typeof week?.new_chats !== 'number') throw down('Connect sent an answer this site does not understand.');
  const sources = {};
  for (const r of rows) {
    const s = (sources[r.source] ??= { source: r.source, clicks: 0, chats: 0, bookings: 0 });
    for (const k of ['clicks', 'chats', 'bookings']) s[k] += r[k];
  }
  return json({ week, sources: Object.values(sources).sort((a, b) => b.chats - a.chats || b.clicks - a.clicks) });
}

async function csv(req, url) {
  const u = await requireUser(req, { screen: 'report' });
  // A leading = + - @ would run as a formula in Excel.
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const lines = (await clicks(u, url)).map(r => [r.day, r.source, r.clicks, r.chats, r.bookings].map(cell).join(','));
  return new Response(['Day,Source,Clicks,Chats,Bookings', ...lines].join('\r\n'), {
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
