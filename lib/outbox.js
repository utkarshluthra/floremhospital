// What the website still has to tell Connect about its bookings. An event is written in the same statement as the change
// it reports, so neither exists without the other, and is sent in order until Connect accepts it.
import { q, one } from './db.js';
import { HttpError } from './http.js';
import { sendEvent } from './connect.js';

/** SQL for the end of a CTE: queues `event` (a jsonb expression over row b) for bookings that Connect made, if `only` holds. */
export const queueEvent = (event, only = 'true') => `INSERT INTO connect_outbox (booking_id, event) SELECT b.id, (${event})::text FROM b WHERE b.source = 'whatsapp' AND ${only}`;

/**
 * Sends what is waiting, oldest first. A booking whose event fails keeps its later ones back; three failures end the run. One sender at a time (a 60-second lease), so a slow
 * old event can never arrive after a newer one. Never throws. There are no background jobs here: it runs after each
 * change, when Connect calls, and with every signed-in staff member's status check.
 */
export async function flushOutbox() {
  try {
    if (!(await one(`SELECT 1 AS yes FROM connect_outbox WHERE sent_at IS NULL LIMIT 1`))) return;
    const lease = await one(`INSERT INTO meta (key, value) VALUES ('outbox_lease', (now() + interval '60 seconds')::text)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE meta.value::timestamptz < now() RETURNING value`);
    if (!lease) return;
    const until = Date.now() + 40_000, failed = new Set();
    for (const e of await q(`SELECT id, booking_id, event FROM connect_outbox WHERE sent_at IS NULL ORDER BY id LIMIT 50`)) {
      if (Date.now() > until || failed.size >= 3) break;
      if (failed.has(e.booking_id)) continue;
      try { await sendEvent(JSON.parse(e.event)); } catch (err) {
        // 400: Connect will never take this one; anything else is tried again later.
        if (!(err instanceof HttpError) || err.status !== 400) { failed.add(e.booking_id); continue; }
        console.error('[florem outbox] refused', e.id);
      }
      await q(`UPDATE connect_outbox SET sent_at = now() WHERE id = $1`, [e.id]);
    }
    await q(`UPDATE meta SET value = now()::text WHERE key = 'outbox_lease' AND value = $1`, [lease.value]);
    await q(`DELETE FROM connect_outbox WHERE sent_at < now() - interval '30 days'`);
  } catch (e) { console.error('[florem outbox]', e.message); }
}
