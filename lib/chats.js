// One woman's WhatsApp chat, read live from Connect and answered through it. Nothing of it is stored here.
// What Connect replaces with "Private: with the nurse" is passed on as it is.
import { HttpError, json, readJson } from './http.js';
import { requireUser } from './auth.js';
import { callConnect, connectList, down } from './connect.js';
import { logAccess, logSeen } from './access-log.js';

async function open(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const c = await callConnect(u, 'GET', `/conversations/${id}`);
  if (!Array.isArray(c?.messages)) throw down('Connect sent an answer this site does not understand.');
  await logSeen(u, 'chat opened', [id]);
  return json({ chat: {
    id, name: c.name, age: c.age, stage: c.stage, weeks: c.weeks, noCall: c.no_call !== false, takenOver: c.taken_over, canReply: c.can_reply,
    messages: c.messages.map(m => ({ id: m.id, fromHer: m.direction === 'in', byStaff: !!m.by, text: m.text, template: m.template, private: m.private, at: m.created_at })),
  } });
}

// Connect logs every opening of a chat, so the screen asks this every few seconds and opens the chat again only when she has written.
async function latest(req, url, [id]) {
  const u = await requireUser(req, { screen: 'chats' });
  const row = (await connectList(u, '/inbox')).find(c => c.conversation_id === id);
  return json({ lastAt: row?.last_at || null });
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
  ['GET', /^admin\/chats\/([0-9a-f-]{36})$/, open],
  ['GET', /^admin\/chats\/([0-9a-f-]{36})\/latest$/, latest],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/takeover$/, takeover],
  ['POST', /^admin\/chats\/([0-9a-f-]{36})\/messages$/, send],
];
