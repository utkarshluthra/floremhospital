// Bot protection for the public call-back form.
//
// If TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set, Cloudflare
// Turnstile is used (free, usually invisible to people). Otherwise a built-in
// challenge is used: a small sum signed by the server, single use, which must
// be answered between 3 seconds and 15 minutes after it was issued.
// Both run alongside a hidden honeypot field and per-network rate limits.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { q } from './db.js';
import { HttpError } from './http.js';

const key = () => process.env.SESSION_SECRET || 'florem-dev-captcha-key';
const mac = s => createHmac('sha256', key()).update(s).digest('base64url');
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');

export function captchaConfig() {
  if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY) return { type: 'turnstile', siteKey: process.env.TURNSTILE_SITE_KEY };
  return { type: 'builtin' };
}

export function newChallenge() {
  const a = 2 + (randomBytes(1)[0] % 8), b = 1 + (randomBytes(1)[0] % 9);
  const payload = b64({ n: randomBytes(9).toString('base64url'), h: mac(`${a + b}`), t: Date.now() });
  return { question: `What is ${a} + ${b}?`, token: `${payload}.${mac(payload)}` };
}

function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

async function checkBuiltin(token, answer) {
  const fail = () => { throw new HttpError(400, 'The check answer is not right. Try the new question.', { code: 'captcha' }); };
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig || !safeEq(sig, mac(payload))) fail();
  let data;
  try { data = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { fail(); }
  const age = Date.now() - data.t;
  if (age < 3000) throw new HttpError(400, 'That was very quick. Please check your details and send again.', { code: 'captcha' });
  if (age > 15 * 60_000) throw new HttpError(400, 'The check expired. Answer the new question and send again.', { code: 'captcha' });
  if (!safeEq(data.h, mac(String(parseInt(answer, 10))))) fail();
  const fresh = await q(`INSERT INTO captcha_used (nonce) VALUES ($1) ON CONFLICT DO NOTHING RETURNING nonce`, [data.n]);
  if (!fresh.length) fail();
  if (Math.random() < 0.05) await q(`DELETE FROM captcha_used WHERE at < now() - interval '1 day'`);
}

async function checkTurnstile(token, ip) {
  if (!token) throw new HttpError(400, 'Please complete the security check.', { code: 'captcha' });
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: token });
  if (ip && ip !== 'unknown') body.set('remoteip', ip);
  let ok = false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(8000) });
    ok = (await r.json()).success === true;
  } catch { /* treated as failure below */ }
  if (!ok) throw new HttpError(400, 'The security check did not pass. Please try again.', { code: 'captcha' });
}

export async function verifyCaptcha(input, ip) {
  return captchaConfig().type === 'turnstile' ? checkTurnstile(input.turnstileToken, ip) : checkBuiltin(input.captchaToken, input.captchaAnswer);
}
