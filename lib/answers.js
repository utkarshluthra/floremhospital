// Questions waiting for a nurse's answer, live from Connect.
import { HttpError, json, readJson } from './http.js';
import { requireUser } from './auth.js';
import { callConnect, connectList } from './connect.js';
import { logAccess, logSeen } from './access-log.js';

async function list(req) {
  const u = await requireUser(req, { screen: 'answers' });
  const rows = await connectList(u, '/drafts');
  await logSeen(u, 'question seen', rows.map(d => d.id));
  // Nobody, not even the assistant, has read these yet: they come first.
  rows.sort((a, b) => (b.ai_down === true) - (a.ai_down === true));
  return json({ questions: rows.map(d => ({
    id: d.id, aiDown: d.ai_down === true, chatId: d.context_id || d.conversation_id,
    // All her waiting words, oldest first; one line without a time when Connect does not split them.
    messages: Array.isArray(d.questions) && d.questions.length ? d.questions.map(m => ({ text: m.text, at: m.at })) : [{ text: d.question, at: null }], draft: d.draft, private: d.private === true, tier: d.tier,
    name: d.name, age: d.age, stage: d.stage, weeks: d.weeks, risks: d.risks, createdAt: d.created_at, escalatedAt: d.escalated_at,
  })) });
}

const DONE = { approve: 'answer sent as drafted', edit: 'answer sent, written by staff', reject: 'question closed without an answer', done: 'question marked as complete' };

async function decide(req, url, [id]) {
  const u = await requireUser(req, { screen: 'answers' });
  const { action, text, seen } = await readJson(req);
  if (!Object.hasOwn(DONE, action)) throw new HttpError(400, 'Choose what to do with this question.');
  if (action === 'edit' && (typeof text !== 'string' || !text.trim() || text.length > 2000)) throw new HttpError(422, 'Write an answer of up to 2000 characters.');
  // `seen`: the time of her newest words on the screen. Connect refuses if she has written more since.
  const read = typeof seen === 'string' && !Number.isNaN(Date.parse(seen)) ? { seen } : {};
  await callConnect(u, 'POST', `/drafts/${id}`, { action, ...(action === 'edit' && { text: text.trim() }), ...read });
  await logAccess(u, DONE[action], id);
  return json({ ok: true });
}

export const ANSWER_ROUTES = [
  ['GET', /^admin\/answers$/, list],
  ['POST', /^admin\/answers\/([0-9a-f-]{36})$/, decide],
];
