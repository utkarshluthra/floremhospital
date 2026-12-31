// One woman's WhatsApp chat, read live from Connect and answered through it. Nothing of it is stored here.
// What Connect puts in place of private words is passed on as it is.
import { HttpError, json, readJson } from './http.js';
import { requireUser, isDoctor, decidesCallSafe } from './auth.js';
import { q } from './db.js';
import { callConnect, connectList, down } from './connect.js';
import { logAccess, logSeen } from './access-log.js';
import { mayPhone } from './emergencies.js';
import { bookingsOf } from './bookings.js';

async function list(req) {
  const u = await requireUser(req, { screen: 'chats' });
  const rows = await connectList(u, isDoctor(u) ? '/conversations' : '/inbox');
  await logSeen(u, 'chat list seen', ['newest chats']);
  // `own` false: a woman this doctor sent on to a colleague; her chat stays with the colleague.
  if (isDoctor(u)) return json({ chats: rows.filter(c => c.own).map(c => ({ id: c.id, name: c.patient_name, lastText: c.last_text, lastAt: c.last_active_at })) });
  return json({ chats: rows.map(c => ({ id: c.conversation_id, name: c.name, stage: c.stage, weeks: c.weeks, lastText: c.last_text, lastAt: c.last_at, emergency: c.emergency, callLead: c.call_lead })) });
}

/** Which chat belongs to which booking in this doctor's diary: { booking id: chat id }. Asked apart, so that the calendar never waits for Connect. */
async function ofBookings(req) {
  const u = await requireUser(req, { screen: 'chats' });
  if (!isDoctor(u)) throw new HttpError(403, 'Only a doctor has these links.');
  const chatOf = new Map((await connectList(u, '/conversations')).filter(c => c.own).flatMap(c => (c.appointments || []).map(b => [b, c.id])));
  const own = await q(`SELECT id FROM bookings WHERE id::text = ANY($1) AND diary_id = $2 AND status <> 'cancelled'`, [[...chatOf.keys()], u.diary_id]);
  return json({ chats: Object.fromEntries(own.map(b => [b.id, chatOf.get(b.id)])) });
}

/** Her oldest open case, false when there is none, null when Connect could not say. */
async function openCase(u, id) {
  try {
    const c = (await connectList(u, '/emergencies')).find(e => (e.context_id || e.conversation_id) === id);
    return c ? { kind: mayPhone(c) ? c.kind : 'distress', createdAt: c.created_at } : false;
  } catch (e) { if (e instanceof HttpError) return null; throw e; }
}

async function open(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const c = await callConnect(u, 'GET', `/conversations/${id}`);
  if (!Array.isArray(c?.messages)) throw down('Connect sent an answer this site does not understand.');
  await logSeen(u, 'chat opened', [id]);
  const her = isDoctor(u) ? c.messages.find(m => m.body?.to)?.body.to : c.phone;
  const [openEmergency, bookings] = await Promise.all([openCase(u, id), bookingsOf(u, her)]);
  if (isDoctor(u)) {
    if (!c.own) throw new HttpError(404, 'This chat is with a colleague.');
    return json({ chat: { id, name: c.name, openEmergency, bookings, noCall: c.no_call !== false, takenOver: c.takenOver, story: c.story, canReply: true, // Connect says so when it is too late to write
      messages: c.messages.map((m, i) => ({ id: String(i), fromHer: m.direction === 'in', by: m.body?.by ? 'Florem staff' : null, text: m.body?.text ?? null, template: m.body?.template, private: m.private, at: m.created_at })) } });
  }
  return json({ chat: {
    id, name: c.name, age: c.age, stage: c.stage, weeks: c.weeks, noCall: c.no_call !== false, phone: c.no_call === false ? c.phone : null, openEmergency, bookings, takenOver: c.taken_over, takenOverBy: c.taken_over_by, canReply: c.can_reply, story: c.story,
    messages: c.messages.map(m => ({ id: m.id, fromHer: m.direction === 'in', by: m.by, text: m.text, template: m.template, private: m.private, at: m.created_at })),
  } });
}

async function takeover(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const on = (await readJson(req)).on;
  if (typeof on !== 'boolean') throw new HttpError(400, 'Say whether to take over the chat or hand it back.');
  await callConnect(u, 'POST', `/conversations/${id}/takeover`, { on });
  await logAccess(u, on ? 'chat taken over' : 'chat handed back', id);
  return json({ ok: true });
}

async function send(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const { text } = await readJson(req);
  if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new HttpError(422, 'Write a message of up to 2000 characters.');
  await callConnect(u, 'POST', `/conversations/${id}/messages`, { text: text.trim() });
  await logAccess(u, 'message sent', id);
  return json({ ok: true });
}

/** Decides that she may be phoned again. `seen`: the time of her last message that was read before deciding. */
async function callSafe(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  if (!decidesCallSafe(u)) throw new HttpError(403, 'Only the clinical lead can decide that a call is safe.');
  const { seen } = await readJson(req);
  if (typeof seen !== 'string' || Number.isNaN(Date.parse(seen))) throw new HttpError(400, 'Open the chat and read it first.');
  await callConnect(u, 'POST', `/conversations/${id}/call-safe`, { seen });
  await logAccess(u, 'decided that a call is safe', id);
  return json({ ok: true });
}

export const CHAT_ROUTES = [
  ['GET', /^admin\/chats$/, list],
  ['GET', /^admin\/chats\/bookings$/, ofBookings],
  ['GET', /^admin\/chats\/([0-9a-f-]{36})$/, open],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/takeover$/, takeover],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/messages$/, send],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/call-safe$/, callSafe],
];
