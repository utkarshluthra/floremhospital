// Women who asked the WhatsApp assistant for a call, live from Connect.
import { HttpError, json, readJson, str } from './http.js';
import { requireUser, canOpen, isDoctor } from './auth.js';
import { callConnect, connectList } from './connect.js';
import { mayPhone } from './emergencies.js';
import { logAccess, logSeen } from './access-log.js';

async function list(req) {
  const u = await requireUser(req, { screen: 'callbacks' });
  // Someone who asked for a call may since have become a do-not-phone case. Connect marks it; this looks as well where the role allows.
  const [rows, cases] = await Promise.all([connectList(u, '/call-leads'), canOpen(u, 'chats') ? connectList(u, '/emergencies') : []]);
  const unsafe = new Set(cases.filter(c => !mayPhone(c)).map(c => c.phone));
  await logSeen(u, 'call-back seen', rows.map(l => l.id));
  return json({ callbacks: rows.map(l => {
    const callUnsafe = l.call_unsafe === true || l.no_call === true || unsafe.has(l.phone);
    return { id: l.id, name: l.name, forWhom: l.for_whom, reason: l.reason, tell: l.tell, window: l.call_window, dueAt: l.due_at, attempts: l.attempts, createdAt: l.created_at,
      callUnsafe, phone: callUnsafe ? null : l.phone, chatId: canOpen(u, 'chats') ? l.context_id || l.conversation_id : null };
  }), canMiss: !isDoctor(u) });
}

async function record(req, url, [id]) {
  const u = await requireUser(req, { screen: 'callbacks' });
  const body = await readJson(req);
  if (typeof body.reached !== 'boolean') throw new HttpError(400, 'Say whether you reached her.');
  const note = str(body.note, 1000);
  if (isDoctor(u) && !body.reached) throw new HttpError(403, 'Ask the front desk to try her again.');
  await callConnect(u, 'POST', `/call-leads/${id}`, isDoctor(u) ? { status: 'called', note } : { reached: body.reached, note });
  await logAccess(u, body.reached ? 'call-back done' : 'call-back: could not reach', id);
  return json({ ok: true });
}

export const CALLBACK_ROUTES = [
  ['GET', /^admin\/callbacks$/, list],
  ['POST', /^admin\/callbacks\/([0-9a-f-]{36})$/, record],
];
