// Passwords (scrypt), signed session cookies and access checks.
import { scrypt as _scrypt, randomBytes, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { q, one } from './db.js';
import { HttpError, parseCookies, cookie, isLocal, clientIp } from './http.js';

const scrypt = promisify(_scrypt);
const COOKIE = 'fl_session';
const SESSION_DAYS = 7;

let devSecret = null;
function secret() {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview') {
    throw new HttpError(500, 'SESSION_SECRET is missing or shorter than 32 characters. Add it in Vercel, under Settings, Environment Variables.');
  }
  return (devSecret ??= randomBytes(32).toString('hex'));
}

/* ---------- passwords ---------- */
export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function verifyPassword(pw, stored) {
  try {
    const [algo, N, r, p, salt, hash] = String(stored).split('$');
    if (algo !== 'scrypt') return false;
    const expected = Buffer.from(hash, 'base64');
    const key = await scrypt(pw, Buffer.from(salt, 'base64'), expected.length, { N: +N, r: +r, p: +p });
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

export function passwordProblem(pw) {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'That password is too long.';
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Use a mix of letters and numbers.';
  return null;
}

/* ---------- session tokens ---------- */
const b64u = buf => Buffer.from(buf).toString('base64url');
const sign = data => createHmac('sha256', secret()).update(data).digest('base64url');

export function makeSession(user) {
  const payload = b64u(JSON.stringify({ uid: user.id, tv: user.token_version, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return `${payload}.${sign(payload)}`;
}

export function sessionCookie(request, token) {
  return cookie(COOKIE, token, { maxAge: SESSION_DAYS * 86400, secure: !isLocal(request) });
}

export function clearSessionCookie(request) {
  return cookie(COOKIE, '', { maxAge: 0, secure: !isLocal(request) });
}

function readToken(request) {
  const raw = parseCookies(request)[COOKIE];
  if (!raw || !raw.includes('.')) return null;
  const [payload, mac] = raw.split('.');
  const good = sign(payload);
  if (mac.length !== good.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

const USER_COLS = 'id, email, name, role, worlds, perms, staff_role, clinician, diary_id, active, token_version, must_change_password, last_login_at, created_at';
export const PERMS = ['queries', 'doctors', 'insights', 'hiring', 'media'];
export const STAFF_ROLES = ['front_desk', 'on_call', 'doctor', 'clinical_lead'];
// Who may open each patient screen. A role that is not listed is refused.
export const STAFF_SCREENS = {
  // Connect gives the front desk medical cases only, without her words, and a doctor their own patients only.
  emergencies: ['on_call', 'clinical_lead', 'front_desk', 'doctor', 'admin'],
  chats: ['on_call', 'clinical_lead', 'doctor', 'admin'],
  callbacks: ['on_call', 'front_desk', 'doctor', 'admin'],
  report: ['clinical_lead', 'admin'],
  // A doctor sees their own diary only (lib/bookings.js).
  bookings: ['on_call', 'clinical_lead', 'front_desk', 'doctor', 'admin'],
  diaries: ['clinical_lead', 'front_desk', 'admin'],
};
/** The role this person acts with on Connect, or null: a website editor has none. */
export const connectRole = u => (u.role === 'admin' ? 'admin' : u.staff_role || null);
/** Only the clinical lead decides that a woman may be phoned again; not even an admin. */
export const decidesCallSafe = u => connectRole(u) === 'clinical_lead';
export const isDoctor = u => connectRole(u) === 'doctor';
export const canOpen = (u, screen) => !!STAFF_SCREENS[screen]?.includes(connectRole(u));

/** The signed-in user, or null. */
export async function currentUser(request) {
  const t = readToken(request);
  if (!t) return null;
  const u = await one(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [t.uid]);
  if (!u || !u.active || u.token_version !== t.tv) return null;
  return u;
}

/**
 * Require a signed-in user. Options:
 *  admin: true   -> only admins
 *  world: 'mc'   -> user must have access to that workspace
 *  screen: 'x'   -> user's hospital role must be listed for it in STAFF_SCREENS
 *  anyone: true  -> any signed-in user
 * With no option, the user needs at least one article workspace.
 * Also blocks cross-site writes: every non-GET call must carry X-Florem: 1,
 * which a form or link on another site cannot add without a CORS preflight.
 */
export async function requireUser(request, { admin = false, world = null, perm = null, screen = null, anyone = false, allowPasswordChange = false } = {}) {
  if (request.method !== 'GET' && request.headers.get('x-florem') !== '1') {
    throw new HttpError(403, 'This request was blocked for security. Reload the editor and try again.');
  }
  const u = await currentUser(request);
  if (!u) throw new HttpError(401, 'Please sign in again.');
  if (u.must_change_password && !allowPasswordChange) {
    throw new HttpError(403, 'Set a new password before continuing.', { code: 'must_change_password' });
  }
  if (admin && u.role !== 'admin') throw new HttpError(403, 'Only admins can do this.');
  if (world) assertWorld(u, world);
  if (screen && !canOpen(u, screen)) throw new HttpError(403, 'Your role cannot open this screen. Ask an admin if you need it.');
  if (!admin && !world && !perm && !screen && !anyone && !allowPasswordChange && u.role !== 'admin' && !u.worlds.length) {
    throw new HttpError(403, 'Your account does not have access to articles.');
  }
  if (perm && !hasPerm(u, perm)) {
    throw new HttpError(403, perm === 'queries' ? 'Your account cannot see call-back requests. Ask an admin to give you access.' : perm === 'hiring' ? 'Your account does not have access to hiring. Ask an admin to turn it on.' : perm === 'media' ? 'Your account cannot change website photos and videos. Ask an admin to give you access.' : 'Your account cannot edit the doctors list. Ask an admin to give you access.');
  }
  return u;
}

export const hasPerm = (u, p) => u.role === 'admin' || (u.perms || []).includes(p);

export function assertWorld(u, world) {
  if (u.role === 'admin') return;
  if (!u.worlds?.includes(world)) {
    throw new HttpError(403, `Your account doesn't have access to ${world === 'mc' ? 'Ob/Gyn' : 'Blue'} blogs. Ask an admin to add it.`);
  }
}

export const canSee = (u, world) => u.role === 'admin' || u.worlds?.includes(world);

export const publicUser = u => u && ({
  id: u.id, email: u.email, name: u.name, role: u.role,
  worlds: u.role === 'admin' ? ['mc', 'care'] : u.worlds,
  perms: u.role === 'admin' ? PERMS : (u.perms || []).filter(p => PERMS.includes(p)),
  staffRole: u.staff_role, clinician: u.clinician, diaryId: u.diary_id, screens: Object.keys(STAFF_SCREENS).filter(s => canOpen(u, s)),
  decidesCallSafe: decidesCallSafe(u),
  canHire: u.role === 'admin' || (u.perms || []).includes('hiring'),
  mustChangePassword: u.must_change_password, lastLoginAt: u.last_login_at, active: u.active, createdAt: u.created_at,
});

/* ---------- login throttling ---------- */
// Inside 15 minutes: five failed attempts per email from one network address, twenty per
// address, and fifty per email over all addresses.
export async function checkThrottle(request, email) {
  const ip = clientIp(request);
  const rows = await q(
    `SELECT key, count(*)::int AS n FROM login_attempts
     WHERE ok = false AND at > now() - interval '15 minutes' AND key = ANY($1) GROUP BY key`,
    [[`ei:${email}|${ip}`, `ip:${ip}`, `e:${email}`]],
  );
  const n = Object.fromEntries(rows.map(r => [r.key, r.n]));
  if ((n[`ei:${email}|${ip}`] || 0) >= 5 || (n[`ip:${ip}`] || 0) >= 20 || (n[`e:${email}`] || 0) >= 50) {
    throw new HttpError(429, 'Too many failed attempts. Wait 15 minutes and try again, or ask an admin to reset your password.');
  }
}

export async function recordAttempt(request, email, ok) {
  const ip = clientIp(request);
  await q(`INSERT INTO login_attempts (key, ok) VALUES ($1, $4), ($2, $4), ($3, $4)`, [`ei:${email}|${ip}`, `ip:${ip}`, `e:${email}`, ok]);
  if (Math.random() < 0.05) await q(`DELETE FROM login_attempts WHERE at < now() - interval '2 days'`);
}

export function tempPassword() {
  const words = ['lotus', 'river', 'amber', 'cedar', 'harbor', 'maple', 'orbit', 'pearl', 'sunrise', 'willow', 'meadow', 'falcon'];
  const pick = () => words[randomBytes(1)[0] % words.length];
  return `${pick()}-${pick()}-${100 + (randomBytes(2).readUInt16BE() % 900)}`;
}
