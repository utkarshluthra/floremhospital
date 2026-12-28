// Payment for video consultations: hold the time, take the money, give it back. No real provider is chosen yet.
// A provider has two functions:
//   link(booking, origin)  the address where she pays
//   refund(booking)        gives booking.refund back, or throws; must be safe to repeat, so use booking.id as its reference
// and calls markPaid(id) once it has checked the provider's own signature and that the full booking.fee was paid.
import { HttpError } from './http.js';
import { q, one } from './db.js';
import { queueEvent, flushOutbox } from './outbox.js';
import { bookingById } from './calendar.js';

const simulated = {
  link: (b, origin) => `${origin}/api/pay/${b.id}`,
  refund: async () => {},
};
/** The simulated provider takes no money, so it never runs on a deployed site. */
export const provider = () => (process.env.PAYMENT_PROVIDER === 'simulated' && !process.env.VERCEL_ENV ? simulated : null);

/** Minutes a time is held for her while she pays. */
export const holdMinutes = () => Number(process.env.PAYMENT_HOLD_MINUTES) || 15;

/** The money came. Safe to repeat. Paid after the time was given up: it goes straight back. */
export async function markPaid(id) {
  const ok = await one(`WITH b AS (UPDATE bookings SET status = 'booked', paid_at = now(), updated_at = now() WHERE id = $1 AND status = 'held' RETURNING *),
    o AS (${queueEvent(`jsonb_build_object('type', 'booking.paid', 'bookingId', b.id)`)}) SELECT id FROM b`, [id]);
  if (!ok) await q(`UPDATE bookings SET paid_at = now(), refund = fee, updated_at = now() WHERE id = $1 AND status = 'cancelled' AND paid_at IS NULL AND fee IS NOT NULL`, [id]);
  await sweep();
}

async function settleRefunds() {
  const p = provider();
  for (const b of await q(`SELECT * FROM bookings WHERE refund IS NOT NULL AND paid_at IS NOT NULL AND refunded_at IS NULL LIMIT 20`)) {
    if (!p) return; // stays listed as due
    try { await p.refund(b); } catch (e) { console.error('[florem refund]', b.id, e.message); continue; }
    await q(`WITH b AS (UPDATE bookings SET refunded_at = now(), updated_at = now() WHERE id = $1 AND refunded_at IS NULL RETURNING *),
      o AS (${queueEvent(`jsonb_build_object('type', 'payment.refunded', 'bookingId', b.id, 'amount', b.refund)`)}) SELECT id FROM b`, [b.id]);
  }
}

/** Everything that would be a background job elsewhere: refunds that are due, then what Connect has not heard. Never throws. */
export async function sweep() {
  try { await settleRefunds(); } catch (e) { console.error('[florem refunds]', e.message); }
  await flushOutbox();
}

/* ---------- the simulated payment page ---------- */
const page = (title, body) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>${title}</title>
<body style="font:18px/1.5 system-ui;max-width:28em;margin:3em auto;padding:0 1em"><h1>${title}</h1>${body}</body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

async function payPage(req, url, [id]) {
  const b = provider() === simulated && await bookingById(id);
  if (!b || !b.fee) throw new HttpError(404, 'Not found.');
  if (req.method === 'POST') await markPaid(b.id);
  const now = req.method === 'POST' ? await bookingById(id) : b;
  if (now.paid_at) return page(now.status === 'cancelled' ? 'Paid too late' : 'Paid', now.status === 'cancelled' ? '<p>The time was already given up. The money goes back in full.</p>' : '<p>Thank you. You can go back to WhatsApp.</p>');
  if (now.status === 'cancelled') return page('This link has expired', '<p>Please book again on WhatsApp.</p>');
  return page('Practice payment', `<p>This is a test page. No money is taken.</p><p>Video consultation: ₹${Number(b.fee)}</p><form method="post"><button style="font:inherit;padding:.6em 1.4em">Pay ₹${Number(b.fee)}</button></form>`);
}

export const PAYMENT_ROUTES = [
  ['GET', /^pay\/([0-9a-f-]{36})$/, payPage],
  ['POST', /^pay\/([0-9a-f-]{36})$/, payPage],
];
