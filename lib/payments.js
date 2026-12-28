// Payment on WhatsApp. A video consultation is held until it is paid; a visit is firm at once and may be paid by link, or at
// Florem. A real provider is not chosen yet.
// A provider has two functions:
//   link(booking, origin)  the address where she pays
//   refund(booking)        gives booking.refund back, or throws; must be safe to repeat, so use booking.id as its reference
// A link must stop taking money once linkLive(booking) is false; money that still comes is given back by markPaid.
// The provider calls markPaid(id) once it has checked the provider's own signature and that the full booking.fee was paid.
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

/** Whether her link may still take money. A visit's link works until the visit starts. */
export const linkLive = b => !b.paid_at && !b.desk_paid_at && !!b.fee
  && (b.status === 'held' || (b.mode === 'visit' && b.status === 'booked' && new Date(b.start_at) > new Date()));

/** What she may be offered to pay now for a visit, or null. */
export const payable = (b, diary) => (provider() && b.mode === 'visit' && linkLive({ ...b, fee: b.fee ?? diary.visit_fee }) ? b.fee ?? diary.visit_fee : null);

/**
 * SQL that settles the money when a booking is cancelled; `due` is whether she gets it back. Money the desk took never goes
 * back online: staff give it back and record that. A second payment by link that is already on its way back stays so.
 */
export const refundOnCancel = due => `desk_refund_due = desk_paid_at IS NOT NULL AND ${due}, refund = CASE WHEN desk_paid_at IS NOT NULL THEN refund WHEN paid_at IS NOT NULL AND ${due} THEN fee END`;

/** The money came. Safe to repeat. Paid after the booking was given up, or after the desk took the money: it goes straight back. */
export async function markPaid(id) {
  await q(`WITH b AS (UPDATE bookings SET paid_at = now(), updated_at = now(), status = CASE WHEN status = 'held' THEN 'booked' ELSE status END,
      refund = CASE WHEN desk_paid_at IS NOT NULL OR status IN ('cancelled', 'no_show') THEN fee END
      WHERE id = $1 AND paid_at IS NULL AND fee IS NOT NULL RETURNING *),
    o AS (${queueEvent(`jsonb_build_object('type', 'booking.paid', 'bookingId', b.id)`, 'b.refund IS NULL')}) SELECT id FROM b`, [id]);
  await sweep();
}

async function settleRefunds() {
  const p = provider();
  for (const b of await q(`SELECT * FROM bookings WHERE refund IS NOT NULL AND paid_at IS NOT NULL AND refunded_at IS NULL LIMIT 20`)) {
    if (!p) return; // stays listed as due
    try { await p.refund(b); } catch (e) { console.error('[florem refund]', b.id, e.message); continue; }
    await q(`WITH b AS (UPDATE bookings SET refunded_at = now(), updated_at = now() WHERE id = $1 AND refunded_at IS NULL RETURNING *),
      o AS (${queueEvent(`jsonb_strip_nulls(jsonb_build_object('type', 'payment.refunded', 'bookingId', b.id, 'amount', b.refund, 'reason', CASE WHEN b.desk_paid_at IS NOT NULL THEN 'paid_at_desk' END))`)}) SELECT id FROM b`, [b.id]);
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
  if (now.paid_at && now.refund) return page('Your money goes back', `<p>This payment was not needed. ₹${Number(now.refund)} goes back in full.</p>`);
  if (now.paid_at) return page('Paid', '<p>Thank you. You can go back to WhatsApp.</p>');
  if (now.desk_paid_at) return page('Already paid', '<p>You paid at Florem. There is nothing to pay here.</p>');
  if (!linkLive(now)) return page('This link has expired', '<p>Please go back to WhatsApp.</p>');
  return page('Practice payment', `<p>This is a test page. No money is taken.</p><p>${b.mode === 'video' ? 'Video consultation' : 'Visit'}: ₹${Number(b.fee)}</p><form method="post"><button style="font:inherit;padding:.6em 1.4em">Pay ₹${Number(b.fee)}</button></form>`);
}

export const PAYMENT_ROUTES = [
  ['GET', /^pay\/([0-9a-f-]{36})$/, payPage],
  ['POST', /^pay\/([0-9a-f-]{36})$/, payPage],
];
