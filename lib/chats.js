// One woman's WhatsApp chat, read live from Connect and answered through it. Nothing of it is stored here.
// What Connect replaces with "Private: with the nurse" is passed on as it is.
import { HttpError, json, readJson } from './http.js';
import { requireUser, isDoctor } from './auth.js';
import { mayPhone } from './emergencies.js';
import { callConnect, connectList, doNotPhone, down } from './connect.js';
import { logAccess, logSeen } from './access-log.js';

async function list(req) {
  const u = await requireUser(req, { screen: 'chats' });
  const rows = await connectList(u, isDoctor(u) ? '/conversations' : '/inbox');
  await logSeen(u, 'chat list seen', ['newest chats']);
  // `own` false: a woman this doctor sent on to a colleague; her chat stays with the colleague.
  if (isDoctor(u)) return json({ chats: rows.filter(c => c.own).map(c => ({ id: c.id, name: c.patient_name, lastText: c.last_text, lastAt: c.last_active_at })) });
  return json({ chats: rows.map(c => ({ id: c.conversation_id, name: c.name, stage: c.stage, weeks: c.weeks, lastText: c.last_text, lastAt: c.last_at, emergency: c.emergency, callLead: c.call_lead, question: c.draft })) });
}

async function open(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const c = await callConnect(u, 'GET', `/conversations/${id}`);
  if (!Array.isArray(c?.messages)) throw down('Connect sent an answer this site does not understand.');
  await logSeen(u, 'chat opened', [id]);
  if (isDoctor(u)) {
    if (!c.own) throw new HttpError(404, 'This chat is with a colleague.');
    // A call stays unsafe after the case is closed, until she says otherwise. Connect's doctor view does not say so in the
    // chat, so her number (in what was sent to her) is looked up in its do-not-phone list; no answer counts as unsafe.
    const [cases, unsafe] = await Promise.all([connectList(u, '/emergencies'), doNotPhone(u)]);
    const her = c.messages.find(m => m.body?.to)?.body.to;
    return json({ chat: { id, noCall: c.no_call ?? (!unsafe || unsafe.has(her) || cases.some(e => e.context_id === id && (!mayPhone(e) || e.call_unsafe === true))), takenOver: c.takenOver, canReply: true, // Connect says so when it is too late to write
      messages: c.messages.map((m, i) => ({ id: String(i), fromHer: m.direction === 'in', by: m.body?.by ? 'Florem staff' : null, text: m.body?.text ?? null, template: m.body?.template, private: m.private, at: m.created_at })) } });
  }
  return json({ chat: {
    id, name: c.name, age: c.age, stage: c.stage, weeks: c.weeks, noCall: c.no_call !== false, takenOver: c.taken_over, takenOverBy: c.taken_over_by, canReply: c.can_reply,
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

export const CHAT_ROUTES = [
  ['GET', /^admin\/chats$/, list],
  ['GET', /^admin\/chats\/([0-9a-f-]{36})$/, open],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/takeover$/, takeover],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/messages$/, send],
];
