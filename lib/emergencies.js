// Open emergencies and distress cases, asked live from Connect. A case stays listed until someone records the call-back.
import { HttpError, json } from './http.js';
import { requireUser, canOpen, isDoctor } from './auth.js';
import { callConnect, connectList } from './connect.js';
import { logAccess, logSeen } from './access-log.js';

// Only these may be phoned. Anything else, "distress_no_call" and any new kind included, is do-not-phone.
export const mayPhone = c => c.no_call !== true && (c.kind === 'emergency' || (c.kind === 'distress' && c.category === 'distress'));

function toCases(rows, words) {
  const unsafe = new Set(rows.filter(c => !mayPhone(c)).map(c => c.phone));
  return rows.map(c => {
    const noCall = !mayPhone(c);
    return {
      id: c.id, chatId: words ? c.context_id || c.conversation_id : null, kind: c.kind, category: c.category, summary: words ? c.summary : null, createdAt: c.created_at,
      alertedAt: c.doctor_alerted_at, escalatedAt: c.ops_alerted_at, missedAt: c.missed_at, noCall,
      // The number never leaves the server for a do-not-phone case.
      phone: noCall ? null : c.phone,
      // The same woman also has a do-not-phone case: the screen warns and offers no one-tap call.
      callUnsafe: !noCall && (c.call_unsafe === true || (!!c.phone && unsafe.has(c.phone))),
    };
  });
}

async function list(req) {
  const u = await requireUser(req, { screen: 'emergencies' });
  const words = canOpen(u, 'chats');
  // Connect already leaves out distress cases for the front desk; this keeps it so if that changes.
  const cases = toCases((await connectList(u, '/emergencies')).filter(c => words || c.kind === 'emergency'), words);
  await logSeen(u, 'case seen', cases.map(c => c.id));
  return json({ cases, canMiss: !isDoctor(u) });
}

// Connect refuses the wrong one: "answered" is only for a do-not-phone case, the other two only for one that may be phoned.
const OUTCOMES = { 'called-back': 'case closed: called back', 'could-not-reach': 'case: could not reach', answered: 'case closed: answered in the chat' };

async function outcome(req, url, [id, what]) {
  const u = await requireUser(req, { screen: 'emergencies' });
  // Connect's doctor view has one way to close a case, and no "could not reach".
  if (isDoctor(u) && what === 'could-not-reach') throw new HttpError(403, 'Ask the nurse or the emergency desk to try her again.');
  await callConnect(u, 'POST', `/emergencies/${id}/${isDoctor(u) ? 'called-back' : what}`);
  await logAccess(u, OUTCOMES[what], id);
  return json({ ok: true });
}

export const EMERGENCY_ROUTES = [
  ['GET', /^admin\/emergencies$/, list],
  ['POST', /^admin\/emergencies\/([0-9a-f-]{36})\/(called-back|could-not-reach|answered)$/, outcome],
];
