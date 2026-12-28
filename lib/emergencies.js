// Open emergencies and distress cases, asked live from Connect. A case stays listed until someone records the call-back.
import { json } from './http.js';
import { q } from './db.js';
import { requireUser, connectRole } from './auth.js';
import { callConnect, connectList } from './connect.js';
import { logAccess } from './access-log.js';

// Only these may be phoned. Anything else, "distress_no_call" and any new kind included, is do-not-phone.
const mayPhone = c => c.kind === 'emergency' || (c.kind === 'distress' && c.category === 'distress');

function toCases(rows) {
  const unsafe = new Set(rows.filter(c => !mayPhone(c)).map(c => c.phone));
  return rows.map(c => {
    const noCall = !mayPhone(c);
    return {
      id: c.id, kind: c.kind, category: c.category, summary: c.summary, createdAt: c.created_at,
      alertedAt: c.doctor_alerted_at, escalatedAt: c.ops_alerted_at, noCall,
      // The number never leaves the server for a do-not-phone case.
      phone: noCall ? null : c.phone,
      // The same woman also has a do-not-phone case: the screen warns and offers no one-tap call.
      callUnsafe: !noCall && !!c.phone && unsafe.has(c.phone),
    };
  });
}

async function list(req) {
  const u = await requireUser(req, { screen: 'emergencies' });
  const cases = toCases(await connectList(u, '/emergencies'));
  // The screen refreshes every few seconds: one line per person and case an hour is enough.
  await q(`INSERT INTO access_log (user_id, user_name, role, action, item)
    SELECT $1::int, $2, $3, 'case seen', x FROM unnest($4::text[]) x
    WHERE NOT EXISTS (SELECT 1 FROM access_log WHERE user_id = $1::int AND action = 'case seen' AND item = x AND at > now() - interval '1 hour')`,
    [u.id, u.name, connectRole(u), cases.map(c => c.id)]);
  return json({ cases });
}

async function calledBack(req, url, [id]) {
  const u = await requireUser(req, { screen: 'emergencies' });
  await callConnect(u, 'POST', `/emergencies/${id}/called-back`);
  await logAccess(u, 'case closed', id);
  return json({ ok: true });
}

export const EMERGENCY_ROUTES = [
  ['GET', /^admin\/emergencies$/, list],
  ['POST', /^admin\/emergencies\/([0-9a-f-]{36})\/called-back$/, calledBack],
];
