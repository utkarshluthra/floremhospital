// The signed link to Florem Pregnancy Connect, the WhatsApp assistant.
// Browsers never talk to Connect: this server signs each call and names who is acting. No chat, question or
// emergency is stored here; screens ask Connect live, and a failure is always an error, never an empty list.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError, json } from './http.js';
import { q, one } from './db.js';
import { requireUser, connectRole, canOpen, isDoctor } from './auth.js';
import { sweep } from './payments.js';
import { SHARED_DIARY } from './calendar.js';

const MAX_SKEW_MS = 5 * 60_000;
const TIMEOUT_MS = 8000;

const mac = (secret, ts, { method, path, body = '', staff = '' }) =>
  createHmac('sha256', secret).update(`${ts}\n${method} ${path}\n${staff}\n${body}`).digest('hex');

export function signHeaders(secret, r, now = Date.now()) {
  const ts = String(now);
  return { 'x-florem-timestamp': ts, 'x-florem-signature': mac(secret, ts, r), ...(r.staff !== undefined && { 'x-florem-staff': r.staff }) };
}

export function verifySignature(secret, r, ts, signature, now = Date.now()) {
  if (!/^\d{1,15}$/.test(ts || '') || Math.abs(now - Number(ts)) > MAX_SKEW_MS) return false;
  const expected = Buffer.from(mac(secret, ts, r)), given = Buffer.from(signature || '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const down = (message, status = 502) => new HttpError(status, message, { code: 'connect_down' });

function secret() {
  const s = process.env.BRIDGE_SECRET || '';
  if (s.length < 32) throw down('The link to Connect is not set up: BRIDGE_SECRET is missing or shorter than 32 characters.', 503);
  return s;
}

export function connectUrl() {
  let u;
  try { u = new URL(process.env.CONNECT_URL); } catch { throw down('The link to Connect is not set up: CONNECT_URL is missing or not a web address.', 503); }
  if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw down('The link to Connect is not set up: CONNECT_URL must start with https.', 503);
  return u.href.replace(/\/+$/, '');
}

// Header values must be ASCII; a name in Hindi or Punjabi is escaped as JSON allows.
const staffHeader = u => JSON.stringify({ id: String(u.id), name: u.name, role: connectRole(u), clinician: u.clinician === true })
  .replace(/[\u007f-\uffff]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** One signed call to Connect. `staff` is the signed x-florem-staff value, if a person is acting. Returns the parsed answer, or null when it has no body. */
async function send(method, path, data, staff) {
  const key = secret(), target = new URL(`${connectUrl()}${path}`);
  const body = data === undefined ? '' : JSON.stringify(data);
  let res, text;
  try {
    res = await fetch(target, {
      method, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS), ...(body && { body }),
      headers: { ...(body && { 'content-type': 'application/json' }), ...signHeaders(key, { method, path: target.pathname + target.search, body, staff }) },
    });
    text = await res.text();
  } catch (e) {
    console.error('[florem connect]', e.name);
    throw down('Connect is not answering.');
  }
  let out = null;
  try { out = JSON.parse(text); } catch { /* status-only answers have a plain-text body */ }
  if (res.ok) return out;
  // Never pass on 401: the browser would take it as its own session ending.
  if (res.status === 401) throw down('Connect refused the link: the shared secret or the server clock does not match.');
  if ([400, 403, 404, 409].includes(res.status)) throw new HttpError(res.status, out?.error || (res.status === 403 ? 'Connect does not allow your role to do this.' : res.status === 404 ? 'Connect does not have this item, or it is already closed.' : 'Connect could not accept this.'));
  throw down(`Connect has a problem (${res.status}).`);
}

/** Connect's staff routes, as this user. A doctor gets Connect's doctor view instead: own patients only, other paths and shapes. */
export async function callConnect(user, method, path, data) {
  if (!connectRole(user)) throw new HttpError(403, 'Your role cannot open this screen. Ask an admin if you need it.');
  if (isDoctor(user)) {
    const diary = user.diary_id && await one(`SELECT code FROM diaries WHERE id = $1`, [user.diary_id]);
    if (!diary || diary.code === SHARED_DIARY) throw new HttpError(409, 'Your sign-in is not tied to a diary yet. Ask an admin to choose it under Team.');
    return send(method, `/bridge/desk${path}`, data, JSON.stringify({ doctor: diary.code }));
  }
  return send(method, `/bridge/ops${path}`, data, staffHeader(user));
}

/** Tells Connect about a booking; it tells the woman. Throws unless Connect accepted it. */
export const sendEvent = event => send('POST', '/bridge/events', event);

/** Like callConnect for a list: anything but a list is a failure, so a broken answer cannot look like "nothing open". */
export async function connectList(user, path) {
  const rows = await callConnect(user, 'GET', path);
  if (!Array.isArray(rows)) throw down('Connect sent an answer this site does not understand.');
  return rows;
}

/**
 * Numbers of women who must not be phoned now (Connect gives no reason). null: Connect could not say, so nobody's number
 * may be shown. Without Connect there are no such cases. For this server only: the list never goes to a browser.
 */
export async function doNotPhone(user) {
  if (!process.env.CONNECT_URL) return new Set();
  try { return new Set(await connectList(user, '/do-not-phone')); } catch (e) { if (e instanceof HttpError) return null; throw e; }
}

/** Is the link working for this person, and what is waiting? Asked by the menu every minute. */
async function status(req) {
  const u = await requireUser(req, { anyone: true });
  if (!connectRole(u)) return json({ link: null });
  await sweep();
  const last = await one(`SELECT value FROM meta WHERE key = 'connect_last_event'`);
  try {
    if (canOpen(u, 'emergencies')) {
      const [open, waiting] = await Promise.all([connectList(u, '/emergencies'), canOpen(u, 'answers') ? connectList(u, '/drafts') : []]);
      return json({ link: 'ok', open: open.length, waiting: waiting.length, lastEventAt: last?.value || null });
    }
    const me = await callConnect(u, 'GET', '/me');
    if (me?.role !== connectRole(u)) throw down('Connect sent an answer this site does not understand.');
    return json({ link: 'ok', lastEventAt: last?.value || null });
  } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return json({ link: 'down', message: e.message, lastEventAt: last?.value || null });
  }
}

/** The JSON body of a signed request from Connect to /api/bridge<path>; anything else is refused. */
export async function signedBody(req, path) {
  const key = secret();
  if (Number(req.headers.get('content-length') || 0) > 1_000_000) throw new HttpError(413, 'This request is too large.');
  const body = await req.text();
  // The public path, whatever Vercel's rewrite made of the address. BRIDGE_URL on Connect ends in /api/bridge.
  if (!verifySignature(key, { method: 'POST', path: `/api/bridge${path}`, body }, req.headers.get('x-florem-timestamp'), req.headers.get('x-florem-signature'))) {
    throw new HttpError(401, 'Bad signature.');
  }
  let data;
  try { data = JSON.parse(body); } catch { /* refused below */ }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'The request body is not a JSON object.');
  return data;
}

/** Connect's feed of changes. It is acknowledged and dropped: only the time is kept, as a sign of life. */
async function events(req) {
  const event = await signedBody(req, '/events');
  if (typeof event.type !== 'string' || typeof event.id !== 'string') throw new HttpError(400, 'Not an event.');
  await q(`INSERT INTO meta (key, value) VALUES ('connect_last_event', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [new Date().toISOString()]);
  await sweep();
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}

export const CONNECT_ROUTES = [
  ['POST', /^bridge\/events$/, events],
  ['GET', /^admin\/connect$/, status],
];
