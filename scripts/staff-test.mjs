// Hospital staff checks: roles against every admin route, the access log, and the signed link to Connect.
// Starts its own site (in-memory database) and a stand-in for Connect, so it needs no running server.
//   node scripts/staff-test.mjs
import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { signHeaders, verifySignature } from '../lib/connect.js';

const PORT = 3177, BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = { email: 'admin@example.com', password: 'changeme1234' };
let pass = 0, fail = 0;
const ok = (cond, label, extra) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond && extra !== undefined ? `  -> ${JSON.stringify(extra)}` : ''}`); };

/* ---------- a stand-in for Connect ---------- */
const SECRET = 'staff-test-secret-staff-test-secret';
const connect = { calls: [], answer: null }; // answer: (req) => [status, body] to break it
const fakeConnect = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const bytes = Buffer.concat(chunks), body = bytes.toString();
  if (req.url === '/webhook/whatsapp') { // Connect checks AiSensy's own signature
    connect.calls.push({ path: req.url, bytes, signature: req.headers['x-aisensy-signature'] });
    return res.writeHead(connect.answer ? connect.answer(req)[0] : 200).end();
  }
  const staff = req.headers['x-florem-staff'] || '';
  const signed = verifySignature(SECRET, { method: req.method, path: req.url, body, staff }, req.headers['x-florem-timestamp'], req.headers['x-florem-signature']);
  const who = JSON.parse(staff || 'null');
  connect.calls.push({ method: req.method, path: req.url, body, who, signed });
  const [status, out] = !signed ? [401] : connect.answer?.(req, body) || ({ '/bridge/ops/me': [200, who], '/bridge/ops/emergencies': [200, []] }[req.url] || [404]);
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(out === undefined ? '' : typeof out === 'string' ? out : JSON.stringify(out));
});
await new Promise(r => fakeConnect.listen(0, '127.0.0.1', r));
const CONNECT_PORT = fakeConnect.address().port;

Object.assign(process.env, { DEV_DB_MEMORY: '1', PORT, ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password, CONNECT_URL: `http://127.0.0.1:${CONNECT_PORT}/`, BRIDGE_SECRET: SECRET, PAYMENT_PROVIDER: 'simulated' });
for (const k of ['DATABASE_URL', 'POSTGRES_URL', 'BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'VERCEL_ENV']) delete process.env[k]; // never a real service
await import('./dev-server.mjs');
const sql = (text, params) => globalThis.__FLOREM_DEV_DB__.query(text, params); // to move time along
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 250)); }

function client() {
  let jar = '';
  return async (method, path, body) => {
    const res = await fetch(`${BASE}/api/${path}`, { method, headers: { 'x-florem': '1', 'content-type': 'application/json', ...(jar && { cookie: jar }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) jar = set.split(';')[0];
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data };
  };
}

const anon = client(), admin = client();
let r = await admin('POST', 'auth/login', ADMIN);
ok(r.data.user?.screens.includes('emergencies'), 'an admin may open patient screens', r.data);

ok(Object.keys((await anon('GET', 'health')).data).join() === 'ok' && (await admin('GET', 'health')).data.databaseReachable, 'the health check lists the settings to admins only');

/* ---------- sign-in limits and visit counting ---------- */
const failures = (key, n) => sql(`INSERT INTO login_attempts (key, ok) SELECT $1, false FROM generate_series(1, $2::int)`, [key, n]);
await failures(`e:${ADMIN.email}`, 49); await failures(`ei:${ADMIN.email}|203.0.113.9`, 5);
ok((await client()('POST', 'auth/login', ADMIN)).status === 200, 'failed sign-ins from another address do not stop the right password');
await failures(`e:${ADMIN.email}`, 1);
ok((await client()('POST', 'auth/login', ADMIN)).status === 429, 'fifty failed sign-ins for one email over all addresses do');
await sql(`DELETE FROM login_attempts`);
await Promise.all(Array.from({ length: 130 }, () => fetch(`${BASE}/api/t`, { method: 'POST', headers: { 'user-agent': 'Mozilla/5.0 Safari' }, body: '{"k":"v","p":"/"}' })));
r = (await sql(`SELECT count(*)::int AS n FROM hits`))[0].n;
ok(r >= 120 && r < 130 || new Date().getSeconds() < 5, 'visits from one address are counted up to a limit each minute', r);

/* ---------- one person per role ---------- */
const people = {};
for (const role of ['front_desk', 'on_call', 'doctor', 'clinical_lead', 'editor', 'website']) {
  const email = `${role}@example.com`;
  r = await admin('POST', 'admin/users', { name: `Test ${role} ਕੌਰ`, email, role: 'editor', worlds: ['mc'], ...(!['editor', 'website'].includes(role) && { staffRole: role, clinician: role === 'on_call' }) });
  people[role] = Object.assign(client(), { id: r.data.user?.id, user: r.data.user });
  await people[role]('POST', 'auth/login', { email, password: r.data.tempPassword });
  await people[role]('POST', 'auth/password', { current: r.data.tempPassword, next: 'another-pass-1' });
}
ok(people.on_call.user.staffRole === 'on_call' && people.on_call.user.clinician && !people.on_call.user.worlds.length, 'on-call staff have a role and clinician flag, and no article workspace', people.on_call.user);
for (const staffRole of ['superuser', 'nurse']) ok((await admin('POST', 'admin/users', { name: 'Someone', email: 'x@example.com', role: 'editor', staffRole, worlds: ['mc'] })).status === 422, `${staffRole} is not a hospital role`);

/* ---------- every role against every admin route ---------- */
const src = (await Promise.all((await import('node:fs')).readdirSync('lib').map(f => readFile(`lib/${f}`, 'utf8')))).join('\n');
const UUID = '11111111-1111-4111-8111-111111111111';
const routes = [...src.matchAll(/\['(GET|POST|PUT|DELETE)', \/\^(admin.*?)\$\/,/g)].map(m => [m[1], m[2]
  .replace(/\\\//g, '/').replace(/\\\./g, '.').replaceAll('(\\d+)', '1').replace('(hi|pa)', 'hi').replace('([a-z0-9-]+)', 'x').replace('([0-9a-f-]{36})', UUID).replace('(called-back|could-not-reach|answered)', 'called-back').replace('(\\d{4}-\\d{2}-\\d{2})', '2099-01-01').replace('(move|cancel|attended|no-show|paid-at-desk|desk-refunded)', 'cancel')]);
ok(routes.length >= 55 && !routes.some(([, p]) => /[()\\]/.test(p)), 'the route list was read', routes.length);
// What each hospital role may reach; everything else must be 401 or 403.
const MAY = { bookings: ['on_call', 'clinical_lead', 'front_desk'], diaries: ['clinical_lead', 'front_desk'],  callbacks: ['on_call', 'front_desk'], 'whatsapp-report': ['clinical_lead'], doctor: /^admin\/(emergencies|chats|callbacks)/,  anyone: ['admin/stats', 'admin/connect'], patients: ['on_call', 'clinical_lead'], emergencies: ['on_call', 'clinical_lead', 'front_desk'] };
const leaks = [];
for (const [method, path] of routes) {
  const body = method === 'GET' ? undefined : { world: 'mc', title: 'x', ids: [] };
  const url = path + (path === 'admin/upload' || method === 'GET' ? '?world=mc' : '');
  if ((await anon(method, url, body)).status !== 401) leaks.push(`signed out ${method} ${path}`);
  for (const role of ['front_desk', 'on_call', 'doctor', 'clinical_lead']) {
    if (MAY.anyone.includes(path)) continue;
    if (role === 'doctor' && MAY.doctor.test(path)) { // not tied to a diary yet: Connect is not asked
      if (![400, 403, 409, 422].includes((await people.doctor(method, url, body)).status)) leaks.push(`doctor ${method} ${path}`);
      continue;
    }
    if (/^admin\/chats/.test(path) && MAY.patients.includes(role)) continue;
    if ((MAY[path.match(/^admin\/([a-z-]+)/)[1]] || []).includes(role) && /^admin\/(callbacks|whatsapp|bookings|diaries)/.test(path)) continue;
    if (method === 'GET' && (path === 'admin/diaries' || (path === 'admin/bookings' && role === 'doctor'))) continue; // who works when; a doctor's own diary
    if (/^admin\/emergencies/.test(path) && MAY.emergencies.includes(role)) continue;
    const s = (await people[role](method, url, body)).status;
    if (s !== 403) leaks.push(`${role} ${method} ${path} ${s}`);
  }
}
ok(!leaks.length, `${routes.length} admin routes refuse signed-out visitors and staff without the right`, leaks);

/* ---------- changing roles ---------- */
r = await people.on_call('PUT', `admin/users/${people.on_call.id}`, { role: 'admin' });
ok(r.status === 403, 'on-call staff cannot make themselves an admin', r);
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: 'on_call' });
ok(r.data.user?.staffRole === 'on_call' && !r.data.user.worlds.length, 'giving an editor a hospital role removes article access', r.data);
ok((await people.editor('GET', 'admin/stats')).status === 401, 'and signs them out');
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: null });
ok(r.status === 422, 'removing the role needs a workspace', r);
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: null, worlds: ['mc'] });
ok(r.data.user?.staffRole === null && r.data.user.worlds[0] === 'mc', 'back to editor', r.data);
r = await admin('GET', 'admin/access-log');
ok(r.data.entries.some(e => e.detail.endsWith(': editor to on_call') && e.role === 'admin'), 'role changes are in the access log', r.data);

/* ---------- people who had the nurse role before the update ---------- */
const former = client();
r = await admin('POST', 'admin/users', { name: 'Former Staff', email: 'former@example.com', role: 'editor', staffRole: 'on_call', clinician: true, perms: ['queries'] });
const formerId = r.data.user.id, signIn = password => former('POST', 'auth/login', { email: 'former@example.com', password });
await signIn(r.data.tempPassword);
await former('POST', 'auth/password', { current: r.data.tempPassword, next: 'another-pass-1' });
await sql(`ALTER TABLE users DROP CONSTRAINT users_staff_role_check, ADD CONSTRAINT users_staff_role_check CHECK (staff_role IN ('nurse','front_desk','on_call','doctor','clinical_lead'))`);
await sql(`UPDATE users SET staff_role = 'nurse' WHERE id = $1`, [formerId]);
await sql(`UPDATE meta SET value = '11' WHERE key = 'schema_version'`);
ok((await former('GET', 'admin/stats')).status === 200, 'signed in before the update');
const others = async () => JSON.stringify(await sql(`SELECT id, role, staff_role, worlds, perms, token_version FROM users WHERE id <> $1 ORDER BY id`, [formerId]));
const othersBefore = await others();
for (const n of [1, 2]) { await sql(`UPDATE meta SET value = '11' WHERE key = 'schema_version'`); await (await import(`../lib/migrate.js?again=${n}`)).ensureSchema(); }
ok((await former('GET', 'admin/stats')).status === 401 && (await others()) === othersBefore, 'the update signs them out, and changes nobody else');
r = await signIn('another-pass-1');
ok(r.status === 200 && r.data.user.role === 'editor' && r.data.user.staffRole === null && !r.data.user.clinician && !r.data.user.decidesCallSafe && ['worlds', 'perms', 'screens'].every(k => !r.data.user[k].length), 'they can sign in, with no role, workspace, permission or screen', r);
const reached = [];
for (const [method, path] of routes) {
  if (MAY.anyone.includes(path)) continue;
  const s = (await former(method, path + (path === 'admin/upload' || method === 'GET' ? '?world=mc' : ''), method === 'GET' ? undefined : { world: 'mc', title: 'x', ids: [] })).status;
  if (s !== 403) reached.push(`${method} ${path} ${s}`);
}
ok(!reached.length, 'and every admin route refuses them', reached);
r = [await former('GET', 'admin/stats'), await former('GET', 'admin/connect')];
ok(!Object.keys(r[0].data.stats).length && !r[0].data.activity.length && r[0].data.queriesNew === null && r[1].data.link === null, 'the menu counts tell them nothing', r);
r = (await admin('GET', 'admin/access-log')).data.entries.filter(e => e.item === `user ${formerId}` && e.userName === 'Website update');
ok(r.length === 1 && r[0].detail === 'Former Staff: nurse to no role, had also queries', 'the access log says it once, with what they had', r);
ok((await admin('GET', 'admin/users')).data.users.some(u => u.id === formerId && u.staffRole === null && !u.worlds.length), 'an admin sees them in the team');
ok((await admin('PUT', `admin/users/${formerId}`, { active: false })).status === 200 && (await admin('PUT', `admin/users/${formerId}`, { active: true })).status === 200 && (await admin('PUT', `admin/users/${formerId}`, { role: 'editor', staffRole: null, worlds: [] })).status === 422, 'can switch them off and on, and cannot save them as an editor by accident');
r = await admin('PUT', `admin/users/${formerId}`, { staffRole: 'front_desk' });
await signIn('another-pass-1');
ok(r.data.user?.staffRole === 'front_desk' && (await former('GET', 'admin/diaries')).status === 200, 'and can give them another role', r);
ok(await sql(`UPDATE users SET staff_role = 'nurse' WHERE id = $1`, [formerId]).then(() => false, () => true), 'the database refuses the old role');

/* ---------- the signed link, both ways ---------- */
// Checks the signing maths only; the old role and path in it no longer exist.
const VECTOR = { method: 'POST', path: '/bridge/ops/drafts/1', body: '{"action":"approve"}', staff: '{"id":"7","name":"\\u0a28","role":"nurse","clinician":true}' };
ok(signHeaders('test-secret-test-secret-test-secret', VECTOR, 1767000000000)['x-florem-signature'] === 'caec5c7174d7fb4c589ff1a1f508e16f4fee6abcb4b35aad80ccd8c0607bd82e', "signatures match one made by Connect's own code");

r = await people.on_call('GET', 'admin/connect');
const call = connect.calls.at(-1);
ok(r.data.link === 'ok' && call.signed && call.who.role === 'on_call' && call.who.clinician && call.who.name === 'Test on_call ਕੌਰ' && call.who.id === String(people.on_call.id), 'a call names the person, with a Punjabi name intact', { r, call });
ok((await admin('GET', 'admin/connect')).data.link === 'ok' && connect.calls.at(-1).who.role === 'admin', 'an admin acts on Connect as admin');
const before = connect.calls.length;
r = await people.website('GET', 'admin/connect');
ok(r.data.link === null && connect.calls.length === before, 'a website editor never reaches Connect', r);
ok(!JSON.stringify([r, await admin('GET', 'admin/connect'), await anon('GET', 'health')]).includes(SECRET), 'the secret is in no answer');
for (const [name, answer] of [['a refused signature', () => [401]], ['a crash', () => [500, 'boom']], ['a web page instead of data', () => [200, '<html>']]]) {
  connect.answer = answer;
  r = await people.on_call('GET', 'admin/connect');
  ok(r.status === 200 && r.data.link === 'down' && r.data.message, `${name} shows as not working`, r);
}
connect.answer = null;

const feed = async ({ secret = SECRET, at = Date.now(), path = '/api/bridge/events', body = JSON.stringify({ type: 'emergency.created', id: UUID, item: { summary: 'PATIENT WORDS' } }), sent = body } = {}) =>
  (await fetch(`${BASE}/api/bridge/events`, { method: 'POST', body: sent, headers: signHeaders(secret, { method: 'POST', path, body }, at) })).status;
ok((await feed()) === 204, "Connect's feed is accepted");
ok((await people.on_call('GET', 'admin/connect')).data.lastEventAt, 'and its time is kept');
ok((await feed({ secret: 'another-secret-another-secret-12345' })) === 401, 'wrong secret refused');
ok((await feed({ at: Date.now() - 6 * 60_000 })) === 401, 'old timestamp refused');
ok((await feed({ at: Date.now() + 6 * 60_000 })) === 401, 'future timestamp refused');
ok((await feed({ sent: '{"type":"x","id":"y"}' })) === 401, 'changed body refused');
ok((await feed({ path: '/api/bridge/other' })) === 401, 'signature for another path refused');
ok((await anon('POST', 'bridge/events', { type: 'x', id: 'y' })).status === 401, 'unsigned refused');
ok((await feed({ body: '{}' })) === 400, 'a signed message that is not an event is refused');

/* ---------- emergencies ---------- */
const row = (n, over) => ({ id: UUID.replace(/^1/, n), kind: 'emergency', category: 'bleeding_in_pregnancy', summary: '20 weeks. "bleeding"', created_at: new Date().toISOString(), doctor_alerted_at: null, ops_alerted_at: null, doctor_code: null, phone: `91980000000${n}`, ...over });
const open = [row(2), row(3, { kind: 'distress', category: 'distress_no_call' }), row(4, { kind: 'distress', category: 'distress' }), row(5, { kind: 'distress', category: 'something_new' }), row(6, { phone: '919800000003' }), row(7, { call_unsafe: true })];
connect.answer = req => (req.url === '/bridge/ops/emergencies' ? [200, open] : /called-back$/.test(req.url) ? [204] : null);
for (const role of ['on_call', 'clinical_lead']) ok((await people[role]('GET', 'admin/emergencies')).data.cases?.length === 6, `${role} sees every open case`);
ok((await admin('GET', 'admin/emergencies')).data.cases?.length === 6, 'an admin sees every open case');
r = await people.front_desk('GET', 'admin/emergencies');
ok(r.data.cases.length === 3 && r.data.cases[2].callUnsafe && r.data.cases.every(c => c.kind === 'emergency' && c.summary === null && c.chatId === null && c.phone), 'the front desk sees medical cases only, without her words or chat', r);
for (const role of ['website']) {
  const n = connect.calls.length;
  ok((await people[role]('GET', 'admin/emergencies')).status === 403 && (await people[role]('POST', `admin/emergencies/${UUID}/called-back`, {})).status === 403 && connect.calls.length === n, `${role} is refused before Connect is asked`);
}
r = await people.on_call('GET', 'admin/emergencies');
const [bleeding, unsafe, distress, unknown, same, flagged] = r.data.cases;
ok(bleeding.phone === '919800000002' && !bleeding.noCall && !bleeding.callUnsafe, 'an emergency can be phoned');
ok(unsafe.noCall && unsafe.phone === null, 'a do-not-phone case carries no number');
ok(!distress.noCall && distress.phone, 'a distress case that may be phoned has its number');
ok(unknown.noCall && unknown.phone === null, 'an unknown kind of case is do-not-phone');
ok(same.callUnsafe && flagged.callUnsafe, 'an emergency of a woman with a do-not-phone case is marked');
connect.answer = () => [200, open];
r = await people.on_call('GET', 'admin/connect');
ok(r.data.open === 6, 'the menu count matches');
r = await admin('GET', 'admin/access-log');
ok(r.data.entries.filter(e => e.action === 'case seen' && e.role === 'on_call').length === 6, 'each case seen is logged once, not at every refresh', r.data.entries.length);
ok(r.data.entries.some(e => e.action === 'case seen' && e.role === 'admin'), 'admins are logged too');
ok(!/bleeding|98000/.test(JSON.stringify(r.data)), 'the log holds no patient details');
r = await people.on_call('POST', `admin/emergencies/${UUID}/called-back`, {});
ok(r.status === 200 && connect.calls.at(-1).path === `/bridge/ops/emergencies/${UUID}/called-back` && connect.calls.at(-1).who.role === 'on_call', 'a call-back reaches Connect in the name of who made it', r);
for (const [name, answer] of [['an error', () => [500]], ['a refused signature', () => [401]], ['an object instead of a list', () => [200, {}]], ['an empty body', () => [200]]]) {
  connect.answer = answer;
  r = await people.on_call('GET', 'admin/emergencies');
  ok(r.status === 502 && r.data.code === 'connect_down' && !r.data.cases, `${name} is a failure, not an empty list`, r);
}
/* ---------- could not reach, answered, and the chat ---------- */
connect.answer = () => [204];
for (const what of ['could-not-reach', 'answered']) {
  r = await people.on_call('POST', `admin/emergencies/${UUID}/${what}`, {});
  ok(r.status === 200 && connect.calls.at(-1).path === `/bridge/ops/emergencies/${UUID}/${what}`, `${what} reaches Connect`, r);
}
connect.answer = () => [409, { error: 'Do not phone her.' }];
r = await people.on_call('POST', `admin/emergencies/${UUID}/called-back`, {});
ok(r.status === 409 && r.data.error === 'Do not phone her.', "Connect's refusal and its reason are shown", r);
const chat = { id: UUID, phone: '919800000003', name: 'Asha', no_call: true, taken_over: false, can_reply: true, messages: [{ id: '1', direction: 'in', text: 'Private: for the clinical lead', private: true, by: null, created_at: new Date().toISOString() }] };
connect.answer = req => (req.method === 'POST' ? [204] : req.url.endsWith('/inbox') ? [200, [{ conversation_id: UUID, phone: '919800000003', last_text: 'her words', last_at: 'T1' }]] : [200, chat]);
r = await admin('GET', `admin/chats/${UUID}`);
ok(r.data.chat?.messages[0].text === 'Private: for the clinical lead' && r.data.chat.noCall && !JSON.stringify(r.data).includes('98000'), "a chat shows Connect's private line as it is, and no number", r);
ok(r.data.chat.phone === null && r.data.chat.openEmergency === null, 'a chat says when the open cases could not be read', r);
ok((await people.on_call('POST', `admin/chats/${UUID}/takeover`, { on: true })).status === 200 && connect.calls.at(-1).body === '{"on":true}', 'taking over reaches Connect');
ok((await people.on_call('POST', `admin/chats/${UUID}/messages`, { text: ' Are you safe? ' })).status === 200 && connect.calls.at(-1).body === '{"text":"Are you safe?"}', 'a message reaches Connect');
ok((await people.on_call('POST', `admin/chats/${UUID}/messages`, { text: ' ' })).status === 422, 'an empty message is refused');
for (const role of ['front_desk', 'website']) ok((await people[role]('GET', `admin/chats/${UUID}`)).status === 403, `${role} cannot open a chat`);
ok(!('story' in r.data.chat), 'a chat without a story has none');
chat.story = [{ kind: 'symptom', text: 'I keep vomiting', means: null, topic: 'Nausea and vomiting', at: '2026-12-31T10:00:00Z' }];
r = await people.on_call('GET', `admin/chats/${UUID}`);
ok(JSON.stringify(r.data.chat.story) === JSON.stringify(chat.story), 'other staff who may open the chat get her story', r);
for (const role of ['front_desk', 'website']) { r = await people[role]('GET', `admin/chats/${UUID}`); ok(r.status === 403 && !JSON.stringify(r.data).includes('vomiting'), `${role} gets nothing of her story`, r); }
const safe = (who, body = { seen: '2026-12-28T10:00:00.000Z' }) => people[who]('POST', `admin/chats/${UUID}/call-safe`, body);
ok((await safe('clinical_lead')).status === 200 && connect.calls.at(-1).path === `/bridge/ops/conversations/${UUID}/call-safe` && connect.calls.at(-1).body === '{"seen":"2026-12-28T10:00:00.000Z"}' && connect.calls.at(-1).who.role === 'clinical_lead', 'the clinical lead decides that a call is safe');
const asked = connect.calls.length;
for (const role of ['on_call', 'front_desk', 'doctor', 'website']) ok((await safe(role)).status === 403, `${role} does not`);
ok((await admin('POST', `admin/chats/${UUID}/call-safe`, { seen: '2026-12-28T10:00:00.000Z' })).status === 403 && (await safe('clinical_lead', {})).status === 400 && connect.calls.length === asked, 'nor an admin, nor anyone who has not read the chat; Connect is not asked');
r = (await admin('GET', 'admin/access-log')).data.entries;
ok(r.some(e => e.action === 'decided that a call is safe' && e.role === 'clinical_lead') && r.some(e => e.action === 'chat opened' && e.role === 'admin') && r.some(e => e.action === 'message sent' && e.role === 'on_call') && !JSON.stringify(r).includes('safe?'), 'opening and writing are logged, without the words');

/* ---------- the chat list; no questions wait for staff ---------- */
for (const role of ['front_desk', 'website']) ok((await people[role]('GET', 'admin/chats')).status === 403, `${role} sees no chats`);
const asks = connect.calls.length;
for (const who of [admin, people.on_call, people.doctor]) ok((await who('GET', 'admin/answers')).status === 404 && (await who('POST', `admin/answers/${UUID}`, { action: 'approve' })).status === 404 && connect.calls.length === asks, 'the questions route is gone');
connect.answer = () => [200, [{ conversation_id: UUID, phone: '919800000003', name: 'Asha', last_text: 'hello', last_at: 'T1' }]];
r = await people.clinical_lead('GET', 'admin/chats');
ok(r.data.chats?.[0].lastText === 'hello' && !JSON.stringify(r.data).includes('98000'), 'chats are listed without a number', r);

/* ---------- call-backs, report, Connect's audit ---------- */
const lead = (n, over) => ({ id: UUID.replace(/^1/, n), conversation_id: UUID, phone: `91980000000${n}`, name: 'Asha', reason: 'She asked for a call', last_text: 'her words', attempts: 0, created_at: new Date().toISOString(), ...over });
connect.answer = req => (req.method === 'POST' ? [204] : req.url.endsWith('/call-leads') ? [200, [lead(2), lead(3, { rule: 'tell-her', tell: 'Your visit is now at 4 pm.' }), lead(4, { call_unsafe: true })]] : req.url.endsWith('/emergencies') ? [200, open] : null);
r = await people.on_call('GET', 'admin/callbacks');
ok(r.data.callbacks?.[0].phone && r.data.callbacks[1].callUnsafe && r.data.callbacks[1].phone === null && r.data.callbacks[2].phone === null && !JSON.stringify(r.data).includes('her words'), 'a call-back to a woman with a do-not-phone case carries no number', r);
ok(r.data.callbacks[1].tell === 'Your visit is now at 4 pm.' && r.data.callbacks[1].callUnsafe && !r.data.callbacks[0].tell, 'a call-back with something to tell her carries it, still marked do not phone', r);
r = await people.front_desk('GET', 'admin/callbacks');
ok(r.data.callbacks?.[2].callUnsafe && r.data.callbacks.every(c => c.chatId === null), 'the front desk gets call-backs without the chat', r);
r = await people.front_desk('POST', `admin/callbacks/${UUID}`, { reached: false, note: ' busy ' });
ok(r.status === 200 && connect.calls.at(-1).body === '{"reached":false,"note":"busy"}' && connect.calls.at(-1).who.role === 'front_desk', 'a call attempt reaches Connect', r);
ok((await people.on_call('POST', `admin/callbacks/${UUID}`, { reached: 'yes' })).status === 400, 'a call attempt must say reached or not');
ok((await people.clinical_lead('GET', 'admin/callbacks')).status === 403, 'the clinical lead has no call-back list');
connect.answer = req => (req.url.includes('/insights') ? [200, { new_chats: 4 }] : req.url.includes('/clicks') ? [200, [{ day: '2026-12-01', source: '=A1', clicks: 2, chats: 1, bookings: 0 }, { day: '2026-12-02', source: '=A1', clicks: 3, chats: 1, bookings: 1 }]] : req.url.includes('/outreach') ? [200, []] : req.url.includes('/audit') ? [200, [{ at: 'T', who: 'Asha', action: 'chat_opened', conversation_id: UUID, detail: { text: 'her words' } }]] : null);
r = await people.clinical_lead('GET', 'admin/whatsapp-report?days=7');
ok(r.data.week?.new_chats === 4 && r.data.sources[0].clicks === 5 && r.data.sources[0].bookings === 1, 'the report adds up each source', r);
r = await people.clinical_lead('GET', 'admin/whatsapp-report.csv');
ok(/\r\nDay,Source/.test(r.data) && r.data.includes(`"'=A1"`), 'the download is safe to open in Excel', r);
r = await admin('GET', 'admin/connect-audit');
ok(r.data.entries?.[0].action === 'chat opened' && !JSON.stringify(r.data).includes('her words'), "Connect's record is shown to admins, without details", r);

connect.answer = () => [500];
const logged = (await admin('GET', 'admin/access-log')).data.entries.length;
r = await people.on_call('POST', `admin/emergencies/${UUID}/called-back`, {});
ok(r.status === 502 && (await admin('GET', 'admin/access-log')).data.entries.length === logged, 'a call-back that failed is not reported or logged as done', r);
connect.answer = null;

/* ---------- the calendar ---------- */
connect.answer = null;
const bridge = async (path, body, secret = SECRET) => {
  const raw = JSON.stringify(body);
  const res = await fetch(`${BASE}/api/bridge${path}`, { method: 'POST', body: raw, headers: signHeaders(secret, { method: 'POST', path: `/api/bridge${path}`, body: raw }) });
  return { status: res.status, data: await res.json().catch(() => null) };
};
const every = [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, from: '10:00', to: '12:00', mode: 'both' }));
const FLRM = { code: 'flrm', name: 'Florem Hospital', slotMinutes: 30, offersVideo: true, hours: every };
r = await people.front_desk('POST', 'admin/diaries', FLRM);
const diary = r.data.diary;
ok(r.status === 201 && diary.code === 'FLRM', 'the front desk adds a diary', r);
ok((await people.on_call('POST', 'admin/diaries', { ...FLRM, code: 'X1' })).status === 403, 'on-call staff cannot change diaries');
ok((await admin('POST', 'admin/diaries', { ...FLRM, code: 'X1' })).status === 422 && (await admin('POST', 'admin/diaries', { ...FLRM, code: 'X1', about: ' ' })).status === 422, 'a doctor who can be booked needs a speciality; the shared diary does not');
ok((await admin('POST', 'admin/diaries', FLRM)).status === 409, 'a code is used once');
for (const bad of [{ code: '!' }, { slotMinutes: 0 }, { videoFee: -1 }, { hours: [{ day: 7, from: '10:00', to: '11:00', mode: 'both' }] }, { hours: [{ day: 1, from: '12:00', to: '11:00', mode: 'both' }] }]) ok((await admin('POST', 'admin/diaries', { ...FLRM, code: 'BAD', about: 'Fertility', ...bad })).status === 422, `refused: ${JSON.stringify(bad)}`);

const day = n => new Date(Date.now() + 330 * 60_000 + n * 864e5).toISOString().slice(0, 10);
const at = (n, time) => new Date(`${day(n)}T${time}:00+05:30`).toISOString();
const slots = async (n, mode = 'visit') => (await bridge('/slots', { doctorCode: 'FLRM', mode, from: at(n, '00:00'), to: at(n + 1, '00:00') })).data.slots;
ok(JSON.stringify(await slots(2)) === JSON.stringify(['10:00', '10:30', '11:00', '11:30'].map(t => at(2, t))), 'Connect gets the free times of a day', await slots(2));
for (const p of ['/slots', '/bookings', '/bookings/reschedule', '/bookings/cancel', '/patients/lookup']) ok((await bridge(p, {}, 'another-secret-another-secret-12345')).status === 401, `${p} refuses a wrong secret`);
ok((await bridge('/slots', { doctorCode: 'NOPE', mode: 'visit', from: at(1, '00:00'), to: at(2, '00:00') })).status === 404, 'an unknown doctor code is refused');
const past = await bridge('/slots', { doctorCode: 'FLRM', mode: 'visit', from: at(-3, '00:00'), to: at(400, '00:00') });
ok(past.data.slots.every(s => Date.parse(s) > Date.now() && Date.parse(s) < Date.now() + 93 * 864e5), 'never a time in the past or far ahead');

const her = (n, over) => ({ doctorCode: 'FLRM', mode: 'visit', start: at(2, '10:00'), phone: `91980000010${n}`, name: `Test ${n}`, age: 28, ...over });
const race = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => bridge('/bookings', her(n))));
ok(race.filter(x => x.status === 200).length === 1 && race.filter(x => x.status === 409).length === 9, 'ten women, one slot: one gets it', race.map(x => x.status));
const won = race.findIndex(x => x.status === 200), mine = race[won].data;
ok(mine.payment === null && typeof mine.bookingId === 'string' && mine.start === at(2, '10:00'), 'the booking answers as agreed', mine);
ok((await bridge('/bookings', her(won))).data.bookingId === mine.bookingId, 'the same request again gives the same booking');
const herChat = (no_call, cases) => { connect.answer = req => [200, req.url.endsWith('/emergencies') ? cases : { ...chat, phone: her(won).phone, no_call }]; return people.on_call('GET', `admin/chats/${UUID}`); };
r = (await herChat(false, [])).data.chat;
ok(r.phone === her(won).phone && r.openEmergency === false && r.bookings.length === 1 && r.bookings[0].start === at(2, '10:00') && !('phone' in r.bookings[0]), 'a chat brings her booking, and her number when a call is safe', r);
r = await herChat(true, [{ id: UUID, conversation_id: UUID, kind: 'emergency', category: 'bleeding', no_call: false, call_unsafe: true, phone: her(won).phone, created_at: 'T1' }]);
ok(r.data.chat.openEmergency.createdAt === 'T1' && r.data.chat.bookings.length === 1 && !JSON.stringify(r.data).includes('98000'), 'on a do-not-phone chat the booking and the open case bring no number', r);
connect.answer = null;
ok(!(await slots(2)).includes(at(2, '10:00')) && !(await slots(2, 'video')).includes(at(2, '10:00')), 'a booked time is gone, for video too');
for (const start of [at(2, '10:10'), at(2, '15:00'), at(-1, '10:00'), 'soon']) ok([400, 409].includes((await bridge('/bookings', her(5, { start }))).status), `refused time ${start.slice(0, 16)}`);
ok((await bridge('/bookings', her(5, { start: at(2, '11:00'), phone: '12345' }))).status === 400, 'a wrong phone number is refused');
r = await bridge('/bookings', her(5, { start: at(9, '11:00'), phone: '447700900123' }));
ok(r.status === 200, 'a WhatsApp number from abroad can book', r);
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, slotMinutes: 20 });
ok(!(await slots(2)).includes(at(2, '10:20')) && (await bridge('/bookings', her(5, { start: at(2, '10:20') }))).status === 409, 'after the slot length changes, an overlapping time is still taken');
await admin('PUT', `admin/diaries/${diary.id}`, FLRM);

r = await people.front_desk('PUT', `admin/diaries/${diary.id}/days-off/${day(3)}`, {});
ok(r.status === 200 && r.data.bookings === 0 && !(await slots(3)).length && (await bridge('/bookings', her(6, { start: at(3, '10:00') }))).status === 409, 'a day off has no times and takes no booking', r);
ok((await people.front_desk('PUT', `admin/diaries/${diary.id}/days-off/${day(2)}`, {})).data.bookings === 1, 'a new day off says how many bookings it hits');
await people.front_desk('DELETE', `admin/diaries/${diary.id}/days-off/${day(2)}`);

ok((await bridge('/bookings/reschedule', { bookingId: mine.bookingId, start: at(3, '10:00') })).status === 409, 'no moving to a day off');
r = await bridge('/bookings/reschedule', { bookingId: mine.bookingId, start: at(4, '11:00') });
ok(r.data.start === at(4, '11:00') && (await slots(2)).includes(at(2, '10:00')) && !(await slots(4)).includes(at(4, '11:00')), 'moving frees the old time and takes the new', r);
r = await people.front_desk('POST', 'admin/bookings', { diaryId: diary.id, mode: 'visit', start: at(4, '11:30'), name: 'Phone Caller', phone: '98000 00200', source: 'phone' });
ok(r.status === 201 && r.data.booking.phone === '919800000200' && r.data.booking.source === 'phone', 'the front desk books by phone', r);
ok((await bridge('/bookings/reschedule', { bookingId: mine.bookingId, start: at(4, '11:30') })).status === 409, 'no moving onto a taken time');
ok((await people.front_desk('POST', 'admin/bookings', { diaryId: diary.id, mode: 'visit', start: at(4, '11:00'), name: 'Second Caller', phone: '9800000201' })).status === 409, 'the front desk cannot take a WhatsApp booking\'s time');
r = await people.on_call('GET', `admin/bookings?day=${day(4)}`);
ok(r.data.bookings?.length === 2 && r.data.canEdit, 'the day shows both bookings', r);
ok(r.data.numbersHidden && r.data.bookings.every(b => b.phone === null), 'when Connect cannot say who must not be phoned, no number is shown', r);
connect.answer = req => (req.url.endsWith('/do-not-phone') ? [200, ['919800000200']] : null);
r = await people.front_desk('GET', `admin/bookings?day=${day(4)}`);
ok(!r.data.numbersHidden && r.data.bookings.find(b => b.name === 'Phone Caller').callUnsafe && !JSON.stringify(r.data).includes('919800000200') && r.data.bookings.some(b => b.phone), 'a woman who must not be phoned is marked, without her number', r);
connect.answer = null;
r = await bridge('/bookings/cancel', { bookingId: mine.bookingId });
ok(r.data.refund === null && (await bridge('/bookings/cancel', { bookingId: mine.bookingId })).status === 200 && (await slots(4)).includes(at(4, '11:00')), 'cancelling frees the time, and may be repeated', r);
for (const id of ['x', UUID]) ok((await bridge('/bookings/cancel', { bookingId: id })).status === 404, 'an unknown booking is 404');
ok((await bridge('/patients/lookup', { phone: '919800000200' })).data.patient === false, 'someone who has not come yet is not a patient');

/* ---------- giving a booking to a doctor ---------- */
await admin('POST', 'admin/diaries', { ...FLRM, code: 'OTHER', name: 'Dr. Other', about: 'Fertility', slotMinutes: 20 });
const other = (await admin('GET', 'admin/diaries')).data.diaries.find(d => d.code === 'OTHER');
ok((await admin('PUT', `admin/users/${people.doctor.id}`, { diaryId: diary.id })).status === 422, 'a sign-in cannot be tied to the shared diary');
await admin('PUT', `admin/users/${people.doctor.id}`, { diaryId: other.id });
await people.doctor('POST', 'auth/login', { email: 'doctor@example.com', password: 'another-pass-1' });
const doctorSees = async n => (await people.doctor('GET', `admin/bookings?day=${day(n)}`)).data.bookings.map(b => b.name).join();
const moves = () => connect.calls.filter(c => c.path === '/bridge/events').map(c => JSON.parse(c.body));
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
connect.calls.length = 0;
const g1 = (await bridge('/bookings', her(1, { start: at(13, '10:00') }))).data.bookingId, g2 = (await bridge('/bookings', her(2, { start: at(13, '10:30') }))).data.bookingId;
ok((await doctorSees(13)) === '', 'a booking in the shared diary is no doctor\'s');
const give = (who, id, start, diaryId = other.id) => who('POST', `admin/bookings/${id}/move`, { start, diaryId });
ok((await give(people.doctor, g1, at(13, '10:00'))).status === 403, 'a doctor cannot take a booking');
r = await give(people.front_desk, g1, at(13, '10:00'));
ok(r.status === 200 && (await doctorSees(13)) === 'Test 1' && JSON.stringify(moves()) === JSON.stringify([{ type: 'booking.moved', start: at(13, '10:00').replace('.000', ''), bookingId: g1, doctorCode: 'OTHER' }]), 'given at the same time: the doctor sees her, Connect hears the code', { r, m: moves() });
ok((await give(people.front_desk, g2, at(13, '10:30'))).status === 409 && (await give(people.front_desk, g2, at(13, '10:00'))).status === 409, 'not at a time the doctor does not have, or has already given');
ok((await give(people.front_desk, g2, at(13, '10:20'))).status === 200 && moves().at(-1).start === at(13, '10:20').replace('.000', '') && (await slots(13)).length === 4, 'given at a new time; the shared diary is free again', moves().at(-1));
ok((await give(people.front_desk, g2, at(13, '11:00'), 999)).status === 422, 'an unknown diary is refused');
ok((await people.front_desk('POST', `admin/bookings/${g2}/move`, { start: at(13, '11:00') })).status === 200 && moves().at(-1).doctorCode === undefined && (await doctorSees(13)) === 'Test 1,Test 2', 'a plain move stays with the doctor');
ok((await people.doctor('POST', 'admin/bookings', {})).status === 403, 'a doctor does not change the calendar');
for (const b of [g1, g2]) await bridge('/bookings/cancel', { bookingId: b });
connect.answer = null;

/* ---------- the doctor's own patients ---------- */
const CTX = '22222222-2222-4222-8222-222222222222';
const desk = { '/emergencies': [{ id: UUID, context_id: CTX, conversation_id: UUID, kind: 'distress', category: 'distress_no_call', no_call: true, call_unsafe: true, summary: 'he hits me', phone: '919800000009', created_at: new Date().toISOString() }],
  '/conversations': [{ id: CTX, own: true, patient_name: 'Asha', last_text: 'hello', last_active_at: 'T1' }, { id: UUID, own: false, patient_name: null, last_text: null }],
  [`/conversations/${CTX}`]: { id: CTX, own: true, no_call: true, takenOver: false, messages: [{ direction: 'out', body: { to: '919800000009', text: 'Hello', by: 'OTHER' }, created_at: 'T1' }] }, [`/conversations/${UUID}`]: { id: UUID, own: false, messages: [] },
  '/call-leads': [{ ...lead(8), context_id: CTX, call_unsafe: false }] };
connect.answer = req => (req.method === 'POST' ? [204] : desk[req.url.replace('/bridge/desk', '')] && [200, desk[req.url.replace('/bridge/desk', '')]]);
connect.calls.length = 0;
r = await people.doctor('GET', 'admin/emergencies');
ok(r.data.cases?.[0].noCall && r.data.cases[0].phone === null && r.data.cases[0].chatId === CTX && !r.data.canMiss, "a doctor's emergency list", r);
r = await people.doctor('GET', 'admin/chats');
ok(r.data.chats?.length === 1 && r.data.chats[0].id === CTX, "a doctor's chats, without a colleague's", r);
r = await people.doctor('GET', `admin/chats/${CTX}`);
ok(r.data.chat?.noCall && r.data.chat.messages[0].text === 'Hello' && !JSON.stringify(r.data).includes('98000'), 'her chat says do not phone, and has no number', r);
for (const [says, shown] of [[undefined, true], [false, false]]) { desk[`/conversations/${CTX}`].no_call = says; ok((await people.doctor('GET', `admin/chats/${CTX}`)).data.chat.noCall === shown, `no_call ${says}: ${shown ? 'counts as unsafe' : 'safe to phone'}`); }
ok((await people.doctor('GET', `admin/chats/${UUID}`)).status === 404, "a colleague's chat stays closed");
ok(!('story' in (await people.doctor('GET', `admin/chats/${CTX}`)).data.chat), "a doctor's chat without a story has none");
const story = [{ kind: 'symptom', text: '<img src=x onerror=alert(1)>', means: null, topic: 'Headache', at: '2026-12-29T10:00:00Z' }, { kind: 'for_whom', text: 'for me', means: null, topic: null, at: '2026-12-31T11:00:00Z' },
  { kind: 'symptom', text: 'I keep vomiting', means: null, topic: 'Nausea <b>', at: '2026-12-31T10:00:00Z' }, { kind: 'worse', text: 'haan ji', means: 'worse after meals', topic: 'Nausea <b>', at: '2026-12-31T20:00:00Z' }, { kind: 'new_<i>', text: 'x', means: '<u>', topic: 'Headache', at: '2026-12-29T10:01:00Z' }];
desk[`/conversations/${CTX}`].story = story;
desk[`/conversations/${UUID}`].story = story;
r = await people.doctor('GET', `admin/chats/${CTX}`);
ok(JSON.stringify(r.data.chat.story) === JSON.stringify(story), "a doctor's chat brings what she told the assistant", r);
r = await people.doctor('GET', `admin/chats/${UUID}`);
ok(r.status === 404 && !JSON.stringify(r.data).includes('vomiting'), "nothing of a colleague's patient's story", r);
// The card's own code, taken out of the panel: there is no browser here.
const panel = await readFile('public/admin/admin.js', 'utf8');
const card = new Function(`${['const esc = ', 'const fmtDate = ', 'const istDayOf = '].map(s => panel.split('\n').find(l => l.startsWith(s))).join('\n')}\n${panel.match(/const STORY = [\s\S]*?\n}\n/)[0]}return chatStory;`)()(story);
ok(!/<(img|i|u)\b/.test(card) && card.includes('<q>&lt;img src=x onerror=alert(1)&gt;</q>') && card.includes('<h3>Nausea &lt;b&gt;</h3>') && card.includes('new &lt;i&gt;') && card.includes('&lt;u&gt;'), 'HTML in her words is shown as text', card);
ok([...card.matchAll(/<h3>(\w+)/g)].map(m => m[1]).join() === 'Nausea,Headache,Also' && card.includes('<b>Worse with</b>') && card.includes('worse after meals <q>haan ji</q>') && card.includes('1 Jan 2027'), 'the latest trouble first, the meaning before her words, dates in India time', card);
const beside = [];
for (const [doctorCode, time] of [['OTHER', '10:00'], ['FLRM', '11:00']]) beside.push((await bridge('/bookings', her(9, { doctorCode, start: at(20, time), phone: '919800000009' }))).data.bookingId);
r = (await people.doctor('GET', `admin/chats/${CTX}`)).data.chat;
ok(beside.every(Boolean) && r.bookings.length === 1 && r.bookings[0].id === beside[0] && !('phone' in r.bookings[0]), "a doctor's chat brings her booking in their own diary only", r);
for (const name of ['Asha', null, undefined]) { desk[`/conversations/${CTX}`].name = name; ok((await people.doctor('GET', `admin/chats/${CTX}`)).data.chat.name === name, `a doctor's chat passes on her name: ${name}`); }
const links = async (who = people.doctor) => { const x = await who('GET', 'admin/chats/bookings'); return x.data.chats ? JSON.stringify(x.data.chats) : x.status; };
ok(await links() === '{}', 'an older assistant names no bookings: no links');
desk['/conversations'][0].appointments = [...beside, UUID, 'x'];
ok(await links() === JSON.stringify({ [beside[0]]: CTX }), "a doctor's booking leads to her chat; one in another diary, or unknown, does not");
desk['/conversations'][0].appointments = []; desk['/conversations'][1].appointments = [beside[0]];
ok(await links() === '{}', "no link without a match, nor to a colleague's chat");
desk['/conversations'][0].appointments = beside; desk['/conversations'][1].appointments = [];
for (const who of [people.on_call, people.clinical_lead, people.front_desk, admin]) ok(await links(who) === 403, 'the links are for doctors only');
const answers = connect.answer;
connect.answer = () => [500];
ok(await links() === 502 && (await people.doctor('GET', `admin/bookings?day=${day(20)}`)).data.bookings.length === 1, 'with the assistant not answering there are no links, and the calendar still opens');
connect.answer = answers;
for (const bookingId of beside) await bridge('/bookings/cancel', { bookingId });
ok(await links() === '{}', 'a cancelled booking has no link');
ok((await people.doctor('GET', 'admin/callbacks')).data.callbacks?.[0].phone, "a doctor's call-backs");
await people.doctor('POST', `admin/callbacks/${UUID}`, { reached: true, note: 'x' });
ok(connect.calls.at(-1).body === '{"status":"called","note":"x"}', 'a doctor records a call');
await people.doctor('POST', `admin/emergencies/${UUID}/answered`, {});
ok(connect.calls.at(-1).path === `/bridge/desk/emergencies/${UUID}/called-back`, 'a doctor closes a case');
ok((await people.doctor('POST', `admin/emergencies/${UUID}/could-not-reach`, {})).status === 403, 'could not reach is not for a doctor');
ok(connect.calls.length > 8 && connect.calls.every(c => c.signed && c.path.startsWith('/bridge/desk/') && JSON.stringify(c.who) === '{"doctor":"OTHER"}'), 'a doctor only ever reaches the doctor view, under their own code', connect.calls.map(c => c.path));

/* ---------- changes the clinic makes ---------- */
const told = () => connect.calls.filter(c => c.path === '/bridge/events').map(c => JSON.parse(c.body));
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
const w1 = (await bridge('/bookings', her(1, { start: at(5, '10:00') }))).data.bookingId, w2 = (await bridge('/bookings', her(2, { start: at(5, '10:30') }))).data.bookingId;
r = await people.front_desk('POST', `admin/bookings/${w1}/move`, { start: at(5, '11:00') });
ok(r.data.told && JSON.stringify(told()) === JSON.stringify([{ type: 'booking.moved', start: at(5, '11:00').replace('.000', ''), bookingId: w1 }]) && connect.calls.at(-1).signed && !connect.calls.at(-1).who, 'a move reaches Connect, signed', { r, told: told() });
ok((await people.front_desk('POST', `admin/bookings/${w1}/move`, { start: at(5, '10:30') })).status === 409 && told().length === 1, 'a refused move tells nobody');
for (const what of ['attended', 'no-show']) ok((await people.on_call('POST', `admin/bookings/${w1}/${what}`, {})).status === 409, `${what} is refused before the day`);
connect.answer = () => [500];
r = await people.on_call('POST', `admin/bookings/${w1}/cancel`, {});
ok(r.status === 200 && r.data.told === false && (await slots(5)).includes(at(5, '11:00')), 'with Connect failing, the cancellation stands and says she was not told', r);
ok((await people.on_call('GET', `admin/bookings?day=${day(5)}`)).data.bookings.find(b => b.id === w1).untold, 'and the list shows it');
await people.on_call('POST', `admin/bookings/${w2}/move`, { start: at(5, '11:30') });
connect.calls.length = 0;
// The older event keeps failing: only that booking waits.
const w1Fails = (req, body) => (req.url === '/bridge/events' ? [body.includes(w1) ? 500 : 200] : null);
connect.answer = w1Fails;
await feed();
ok(told().some(e => e.bookingId === w2) && (await sql(`SELECT count(*)::int AS n FROM connect_outbox WHERE sent_at IS NULL`))[0].n === 1, "one woman's stuck event does not hold back another's", told());
connect.calls.length = 0;
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
await feed();
ok(told().map(e => `${e.type} ${e.bookingId}`).join() === `booking.cancelled ${w1}`, 'once Connect answers, what was waiting goes out', told());
await people.on_call('GET', 'admin/connect');
ok(told().length === 1, 'and only once');
ok((await people.on_call('POST', `admin/bookings/${w1}/cancel`, {})).status === 409, 'a cancelled booking is not cancelled again');
r = await people.front_desk('POST', 'admin/bookings', { diaryId: diary.id, start: at(6, '10:00'), name: 'Phone Caller', phone: '9800000202' });
r = await people.front_desk('POST', `admin/bookings/${r.data.booking.id}/cancel`, {});
ok(r.data.viaWhatsapp === false && told().length === 1, 'Connect hears nothing about a booking made by phone', r);
const w3 = (await bridge('/bookings', her(3, { start: at(7, '10:00') }))).data.bookingId, w4 = (await bridge('/bookings', her(4, { start: at(7, '10:30') }))).data.bookingId;
await sql(`UPDATE bookings SET start_at = now() - interval '20 minutes', end_at = now() - interval '10 minutes' WHERE id = $1`, [w3]);
await sql(`UPDATE bookings SET start_at = now() - interval '50 minutes', end_at = now() - interval '40 minutes' WHERE id = $1`, [w4]);
r = [await people.on_call('POST', `admin/bookings/${w3}/no-show`, {}), await people.on_call('POST', `admin/bookings/${w4}/attended`, {})];
ok(r.every(x => x.status === 200 && x.data.told) && told().slice(-2).map(e => `${e.type} ${e.bookingId}`).join() === `booking.no_show ${w3},booking.attended ${w4}`, 'did not come, and came, reach Connect', told().slice(-2));
ok((await people.on_call('POST', `admin/bookings/${w3}/attended`, {})).status === 409 && (await bridge('/bookings/cancel', { bookingId: w4 })).status === 409, 'a booking that is over does not change again');
ok((await bridge('/patients/lookup', { phone: '919800000104' })).data.patient === true, 'a woman who came is a patient');
connect.answer = null;

/* ---------- paying for a video consultation ---------- */
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500 });
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
const video = (n, time, d = 8) => bridge('/bookings', her(n, { mode: 'video', start: at(d, time) }));
const pay = id => fetch(`${BASE}/api/pay/${id}`, { method: 'POST' }).then(x => x.status);
const status = async id => (await sql('SELECT * FROM bookings WHERE id = $1', [id]))[0];
const runOut = id => sql(`UPDATE bookings SET hold_until = now() - interval '1 second' WHERE id = $1`, [id]);
const expire = async id => { const x = await bridge('/holds/expire', { bookingId: id }); return x.data.status || x.status; };
r = await video(1, '10:00');
const v1 = r.data;
ok(v1.payment.amount === 500 && v1.payment.url === `${BASE}/api/pay/${v1.bookingId}` && Date.parse(v1.payment.expiresAt) > Date.now() + 14 * 60_000 && !(await slots(8)).includes(at(8, '10:00')), 'a paid video consultation is held, with a link', r);
ok((await video(1, '10:00')).data.payment.url === v1.payment.url && (await video(2, '10:00')).status === 409, 'the same request gives the same link; another woman is refused');
ok((await expire(v1.bookingId)) === 409, 'a hold that has not run out stays');
ok((await fetch(v1.payment.url).then(x => x.text())).includes('No money is taken') && (await status(v1.bookingId)).status === 'held', 'opening the page pays nothing');
connect.calls.length = 0;
await pay(v1.bookingId); await pay(v1.bookingId);
ok((await status(v1.bookingId)).status === 'booked' && told().length === 1 && told()[0].type === 'booking.paid', 'paying twice books once and tells Connect once', told());
await runOut(v1.bookingId);
ok((await expire(v1.bookingId)) === 'paid', 'a paid hold answers paid');
r = await bridge('/bookings/cancel', { bookingId: v1.bookingId });
ok(r.data.refund === 500 && told().length === 1, 'cancelled in time: the full fee back', r);
await people.on_call('GET', 'admin/connect'); await people.on_call('GET', 'admin/connect');
ok((await status(v1.bookingId)).refunded_at && told().slice(1).map(e => `${e.type} ${e.amount}`).join() === 'payment.refunded 500', 'refunded once, and she is told once', told());
ok((await bridge('/bookings/cancel', { bookingId: v1.bookingId })).data.refund === 500, 'asking again gives the same answer');

const v2 = (await video(2, '10:30')).data.bookingId;
await runOut(v2);
ok((await slots(8)).includes(at(8, '10:30')) && (await expire(v2)) === 'released' && (await expire(v2)) === 'released', 'unpaid in time: the slot is free again, and asking twice is safe');
await pay(v2);
ok((await status(v2)).refund === 500 && (await status(v2)).refunded_at, 'paid after the slot was given up: the money goes back');
const v3 = (await video(3, '11:00')).data.bookingId;
await runOut(v3);
ok((await video(4, '11:00')).status === 200 && (await expire(v3)) === 'released', 'another woman gets a time whose hold ran out');
const v5 = (await video(5, '11:30')).data.bookingId;
await pay(v5);
await sql(`UPDATE bookings SET start_at = now() + interval '119 minutes', end_at = now() + interval '125 minutes' WHERE id = $1`, [v5]);
ok((await bridge('/bookings/cancel', { bookingId: v5 })).data.refund === null, 'cancelled less than 2 hours before: no refund');
const v6 = (await video(6, '11:30')).data.bookingId;
await pay(v6);
await sql(`UPDATE bookings SET start_at = now() + interval '60 minutes', end_at = now() + interval '70 minutes' WHERE id = $1`, [v6]);
await people.front_desk('POST', `admin/bookings/${v6}/cancel`, {});
ok(told().slice(-2).map(e => `${e.type} ${e.refund || e.amount}`).sort().join() === 'booking.cancelled 500,payment.refunded 500', 'the clinic cancels late: still the full fee back', told().slice(-2));
ok((await expire('nonsense')) === 'released' && (await bridge('/holds/expire', { bookingId: UUID }, 'another-secret-another-secret-12345')).status === 401, 'an unknown hold is released; a wrong secret is refused');
process.env.VERCEL_ENV = 'preview'; process.env.SESSION_SECRET = 'x'.repeat(32);
ok((await video(7, '10:30')).status === 503 && !(await slots(8, 'video')).length && (await pay(v2)) === 404, 'on a deployed site the practice payment does not exist');
delete process.env.VERCEL_ENV; delete process.env.SESSION_SECRET;
connect.answer = null;

/* ---------- paying for a visit, if she likes ---------- */
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500, visitFee: 300 });
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
const visit = async (n, time) => (await bridge('/bookings', her(n, { start: at(10, time) }))).data;
const link = id => bridge('/bookings/pay', { bookingId: id });
const deskPaid = id => people.front_desk('POST', `admin/bookings/${id}/paid-at-desk`, {});
const events = id => told().filter(e => e.bookingId === id).map(e => [e.type, e.amount ?? e.refund, e.reason].filter(x => x !== undefined).join(' ')).join();
const settle = () => people.on_call('GET', 'admin/connect');
connect.calls.length = 0;
const p1 = await visit(1, '10:00');
ok(p1.payment === null && p1.payable === 300 && v1.payable === null && (await status(p1.bookingId)).status === 'booked', 'a visit is booked at once, and may be paid', p1);
r = await link(p1.bookingId);
ok(r.status === 200 && r.data.amount === 300 && r.data.expiresAt === at(10, '10:00') && (await link(p1.bookingId)).data.url === r.data.url, 'one link, the same each time, until the visit starts', r);
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500, visitFee: 350 });
ok((await link(p1.bookingId)).data.amount === 300 && (await expire(p1.bookingId)) === 'kept' && (await status(p1.bookingId)).status === 'booked', 'a new fee does not change her link; unpaid never gives the visit up');
await bridge('/bookings/reschedule', { bookingId: p1.bookingId, start: at(10, '10:30') });
await Promise.all([pay(p1.bookingId), pay(p1.bookingId)]);
ok((await status(p1.bookingId)).paid_at && events(p1.bookingId) === 'booking.paid', 'after a move the link still works; paid twice counts once', events(p1.bookingId));
r = await deskPaid(p1.bookingId);
ok(r.status === 409 && /Do not charge her/.test(r.data.error) && (await link(p1.bookingId)).data.code === 'paid', 'paid on WhatsApp: the desk is told not to charge her', r);
r = await bridge('/bookings/cancel', { bookingId: p1.bookingId });
ok(r.data.refund === 300 && !('refundAtDesk' in r.data), 'cancelled in time: the money goes back', r);
await settle();
ok(events(p1.bookingId) === 'booking.paid,payment.refunded 300', 'once', events(p1.bookingId));

const p2 = (await visit(2, '11:00')).bookingId;
await link(p2);
ok((await people.doctor('POST', `admin/bookings/${p2}/paid-at-desk`, {})).status === 403, 'a doctor does not record money');
ok((await deskPaid(p2)).status === 200 && (await deskPaid(p2)).status === 409 && (await link(p2)).data.code === 'paid_at_desk' && events(p2) === 'booking.paid_at_desk', 'the desk takes the money once; the link is over', events(p2));
await pay(p2);
r = await status(p2);
ok(r.status === 'booked' && r.refund === 350 && r.refunded_at && events(p2) === 'booking.paid_at_desk,payment.refunded 350 paid_at_desk', 'paid by link after the desk: that money goes back, the visit stands', { r, e: events(p2) });
r = (await people.on_call('GET', `admin/bookings?day=${day(10)}`)).data.bookings.find(b => b.id === p2);
ok(r.deskPaidAt && r.refundedAt, 'the list shows both', r);
for (const time of ['first', 'second']) { r = await bridge('/bookings/cancel', { bookingId: p2 }); ok(r.data.refund === null && r.data.refundAtDesk === true, `money taken at the desk: Connect hears it waits at the desk (${time} time)`, r); }
await settle();
ok(events(p2) === 'booking.paid_at_desk,payment.refunded 350 paid_at_desk', 'and the other is not refunded again', events(p2));
const back = id => people.front_desk('POST', `admin/bookings/${id}/desk-refunded`, {});
const owed = async who => (await who('GET', `admin/bookings?day=${day(1)}`)).data.deskRefundDays.join();
r = (await people.on_call('GET', `admin/bookings?day=${day(10)}`)).data.bookings.find(b => b.id === p2);
ok(r.status === 'cancelled' && r.deskRefundDue && (await owed(people.on_call)) === day(10) && (await owed(people.doctor)) === '', 'she cancelled on WhatsApp: staff are reminded on any day to give the desk money back', r);
const sentBefore = events(p2);
ok((await back(p2)).status === 200 && (await back(p2)).status === 409 && (await owed(people.on_call)) === '' && events(p2) === sentBefore, 'recorded once, the reminder goes; Connect hears nothing');
const p6 = (await visit(6, '11:00')).bookingId, p7 = (await visit(7, '10:00')).bookingId;
ok((await back(p6)).status === 409, 'nothing to give back for a visit that stands');
await deskPaid(p6); await deskPaid(p7);
await sql(`UPDATE bookings SET start_at = now() + interval '90 minutes', end_at = now() + interval '100 minutes' WHERE id = $1`, [p6]);
ok(!('refundAtDesk' in (await bridge('/bookings/cancel', { bookingId: p6 })).data), 'too late: nothing waits at the desk'); await people.front_desk('POST', `admin/bookings/${p7}/cancel`, {});
ok(!(await status(p6)).desk_refund_due && (await status(p7)).desk_refund_due && (await back(p7)).status === 200 && told().find(e => e.bookingId === p7 && e.type === 'booking.cancelled').refundAtDesk === true, 'less than 2 hours before, she gets nothing back; if the clinic cancels, she does');

const p3 = (await visit(3, '11:30')).bookingId;
await link(p3);
await sql(`UPDATE bookings SET start_at = now() + interval '30 minutes', end_at = now() + interval '40 minutes' WHERE id = $1`, [p3]);
await pay(p3);
ok((await people.front_desk('POST', `admin/bookings/${p3}/cancel`, {})).status === 200 && events(p3) === 'booking.paid,booking.cancelled 350,payment.refunded 350' && !told().some(e => e.bookingId === p3 && 'refundAtDesk' in e), 'the clinic cancels late: the full fee back', events(p3));
const p4 = (await visit(4, '10:00')).bookingId;
await link(p4);
await bridge('/bookings/cancel', { bookingId: p4 });
ok((await link(p4)).data.code === 'not_offered', 'no link for a cancelled visit');
await pay(p4);
ok((await status(p4)).refunded_at, 'an old link paid after she cancelled: the money goes back');
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500 });
r = await visit(5, '10:00');
ok(r.payable === null && (await link(r.bookingId)).data.code === 'not_offered', 'no visit fee: payment is not offered');
ok((await link(UUID)).status === 404 && (await link(v1.bookingId)).data.code === 'not_offered' && (await bridge('/bookings/pay', { bookingId: p2 }, 'another-secret-another-secret-12345')).status === 401, 'an unknown booking, a video booking and a wrong secret get no link');
connect.answer = null;

/* ---------- asked again, because the answer got lost ---------- */
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500, visitFee: 300 });
connect.answer = req => (req.url === '/bridge/events' ? [200] : null);
connect.calls.length = 0;
for (const mode of ['visit', 'video']) {
  const same = await Promise.all([1, 1, 1, 1].map(n => bridge('/bookings', her(n, { mode, start: at(16, mode === 'visit' ? '10:00' : '10:30') }))));
  ok(same.every(x => x.status === 200 && JSON.stringify(x.data) === JSON.stringify(same[0].data)) && !!same[0].data.payment === (mode === 'video'), `the same ${mode} asked for four times at once is one booking, with one answer`, same);
}
ok((await bridge('/bookings', her(2, { start: at(16, '10:00') }))).data.code === 'slot_taken', "another woman's request for it is still refused");
const again = (await bridge('/bookings', her(1, { start: at(16, '10:00') }))).data.bookingId;
await pay((await link(again)).data.url.split('/').at(-1));
const shift = () => bridge('/bookings/reschedule', { bookingId: again, start: at(16, '11:00') });
r = [...await Promise.all([shift(), shift(), shift()]), await shift()];
ok(r.every(x => x.status === 200 && x.data.start === at(16, '11:00')), 'the same move asked for again gives the same answer', r);
r = [];
for (let i = 0; i < 3; i++) { r.push((await bridge('/bookings/cancel', { bookingId: again })).data); await settle(); }
ok(r.every(x => JSON.stringify(x) === '{"refund":300}') && events(again) === 'booking.paid,payment.refunded 300', 'cancelling again: the same answer, one refund, no other event', { r, e: events(again) });
ok((await shift()).status === 409, 'a cancelled booking is not moved to its own time');

/* ---------- removing her details on request ---------- */
const HER = '919800000177', hers = (time, over) => bridge('/bookings', her(7, { phone: HER, name: 'Gone Woman', start: at(17, time), ...over })).then(x => x.data.bookingId);
const [paid, atDesk, plain, lapsed, came, soon] = [await hers('10:00'), await hers('10:30'), await hers('11:00'), await hers('11:30', { mode: 'video' }), await hers('10:00', { start: at(18, '10:00') }), await hers('10:30', { start: at(18, '10:30') })];
for (const id of [paid, soon]) { await link(id); await pay(id); }
await deskPaid(atDesk);
await runOut(lapsed);
await sql(`UPDATE bookings SET note = 'her note', start_at = now() - interval '3 days', end_at = now() - interval '3 days' + interval '10 minutes', status = 'attended', fee = 300 WHERE id = $1`, [came]);
await sql(`UPDATE bookings SET start_at = now() + interval '100 minutes', end_at = now() + interval '110 minutes' WHERE id = $1`, [soon]);
const neighbour = (await bridge('/bookings', her(8, { start: at(18, '11:00') }))).data.bookingId;
for (const phone of ['9800000177', '9800000178']) await sql(`INSERT INTO queries (name, phone, need, message) VALUES ('Gone Woman', $1, 'x', 'her words')`, [phone]);
const eraseHer = (phone = HER, ...secret) => bridge('/patients/erase', { phone }, ...secret);
ok((await eraseHer(HER, 'another-secret-another-secret-12345')).status === 401 && (await eraseHer('x')).status === 400 && (await status(paid)).name === 'Gone Woman', 'a wrong secret or no number removes nothing');
connect.calls.length = 0;
r = await eraseHer();
ok(r.status === 200 && JSON.stringify(r.data) === '{"cancelled":4}', 'her future bookings are cancelled; a hold that had run out does not count', r);
const left = await sql(`SELECT * FROM bookings WHERE id = ANY($1)`, [[paid, atDesk, plain, lapsed, came, soon]]);
ok(left.length === 6 && left.every(b => b.name === '' && b.phone === '' && b.note === '' && b.age === null && b.start_at && b.diary_id === diary.id) && left.every(b => (b.id === came ? b.status === 'attended' && b.fee === 300 : b.status === 'cancelled' && b.cancelled_by === 'patient')), 'the date, diary and money stay; her details do not', left);
const by = id => left.find(b => b.id === id);
ok(by(paid).refund === 300 && by(paid).refunded_at && by(soon).refund === null && by(atDesk).desk_refund_due, 'the usual refunds, though her name is gone', left);
ok(told().map(e => e.type).join() === 'payment.refunded', 'Connect hears of the refund, not of the cancellations', told());
ok(!(await sql(`SELECT 1 FROM connect_outbox WHERE booking_id = ANY($1)`, [left.map(b => b.id)])).length, 'what was sent about her bookings is gone');
ok((await sql(`SELECT phone FROM queries WHERE name = 'Gone Woman'`)).map(x => x.phone).join() === '9800000178', "her call-back request is gone, another woman's is not");
for (const { t } of await sql(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public'`)) { const n = (await sql(`SELECT count(*)::int AS n FROM "${t}" x WHERE x::text LIKE '%9800000177%'`))[0].n; if (n) ok(false, `${t} still holds her number`); }
r = (await people.front_desk('GET', `admin/bookings?day=${day(17)}`)).data.bookings;
ok(r.length === 4 && r.every(b => b.name === 'Details removed at her request' && !b.phone), 'staff see that her details were removed', r);
ok((await back(atDesk)).status === 200 && (await bridge('/bookings/cancel', { bookingId: paid })).data.refund === 300, 'the desk can still record the money given back');
r = (await admin('GET', 'admin/access-log')).data.entries.filter(e => e.action === 'details removed at her request');
ok(r.length === 7 && r.every(e => /^([0-9a-f-]{36}|request \d+)$/.test(e.item) && !e.detail), 'the access log holds ids only', r);
for (const phone of [HER, '919800000999']) ok(JSON.stringify((await eraseHer(phone)).data) === '{"cancelled":0}', 'asking again, or for an unknown number, is safe');
ok((await status(neighbour)).name === 'Test 8' && (await admin('GET', 'admin/access-log')).data.entries.filter(e => e.action === 'details removed at her request').length === 7, 'nobody else is touched');

/* ---------- new hours with bookings outside them ---------- */
const only = (from, to, over) => admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, ...over, hours: every.map(h => ({ ...h, from, to })) });
await sql(`DELETE FROM connect_outbox`); await sql(`DELETE FROM bookings`);
const early = (await bridge('/bookings', her(1, { start: at(19, '10:00') }))).data.bookingId;
await bridge('/bookings', her(2, { start: at(19, '11:30') }));
r = [await only('10:00', '12:00'), await only('10:30', '12:00'), await only('10:30', '11:45'), await only('10:00', '12:00', { active: false })].map(x => x.data.outside.length);
ok(r.join() === '0,1,2,2' && (await status(early)).status === 'booked' && (await status(early)).start_at.toISOString() === at(19, '10:00'), 'saving says how many bookings are outside the hours, and changes none', r);
await admin('PUT', `admin/diaries/${diary.id}`, { ...FLRM, videoFee: 500 });
connect.answer = null;

/* ---------- outreached and booked ---------- */
await sql(`DELETE FROM connect_outbox`); await sql(`DELETE FROM bookings`);
const bk = async (n, time, code = 'FLRM') => (await bridge('/bookings', her(n, { start: at(11, time), doctorCode: code }))).data.bookingId;
await bk(1, '10:00'); await bk(1, '10:30'); await bk(2, '11:00'); await bk(1, '10:00', 'OTHER');
await bridge('/bookings/cancel', { bookingId: await bk(3, '11:30') });
await people.front_desk('POST', 'admin/bookings', { diaryId: diary.id, start: at(12, '10:00'), name: 'Phone Caller', phone: '9800000104' });
await sql(`UPDATE bookings SET created_at = now() - interval '40 days' WHERE phone = '919800000102'`);
const out = n => ({ code: 'FLRM', phone: `91980000010${n}` });
connect.answer = req => (req.url.includes('/insights') ? [200, { new_chats: 4 }] : req.url.includes('/clicks') ? [200, []] : req.url.includes('/outreach') ? [200, [out(1), out(3), out(4), out(9), { code: 'GONE', phone: '919800000108' }]] : null);
r = await people.clinical_lead('GET', 'admin/whatsapp-report?days=30');
const counts = name => { const d = r.data.doctors.find(x => x.name === name); return d && [d.outreached, d.booked, d.both].join(); };
// FLRM: 1 (twice) and 4 (by phone) booked; 3 cancelled; 2 booked 40 days ago.
ok(counts('Florem (shared diary)') === '4,2,2', 'women count once; cancelled and older bookings do not', r.data.doctors);
ok(counts('GONE') === '1,0,0' && counts('All doctors') === '5,2,2', 'a doctor without a diary, and the total', r.data.doctors);
ok(!/98000/.test(JSON.stringify(r.data)), 'the report holds counts, no numbers of women');
ok(/\/outreach\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/.test(connect.calls.find(c => c.path.includes('/outreach')).path), 'Connect is asked for the same period');
r = await people.clinical_lead('GET', 'admin/whatsapp-report.csv?days=90');
ok(r.data.includes('Doctor,Outreached,Booked,Outreached and booked') && r.data.includes('"All doctors","5","3","2"') && !/98000/.test(r.data), 'the Excel file has the same counts', r.data);
ok((await people.on_call('GET', 'admin/whatsapp-report')).status === 403, 'not for on-call staff');
connect.answer = req => (req.url.includes('/insights') ? [200, { new_chats: 4 }] : req.url.includes('/clicks') ? [200, []] : [404]);
r = await people.clinical_lead('GET', 'admin/whatsapp-report?days=30');
ok(r.status === 200 && r.data.doctors.at(-1).booked === 2 && r.data.doctors.every(d => d.outreached === null && d.both === null), 'without the link counts from Connect: booked is shown, the others are not known, never 0', r);
ok((await people.clinical_lead('GET', 'admin/whatsapp-report.csv?days=30')).data.includes('"All doctors","Not known","2","Not known"'), 'and the same in Excel');
connect.answer = req => (req.url.endsWith('/do-not-phone') ? [200, []] : null);
ok((await doctorSees(11)) === 'Test 1', 'a doctor sees who is booked');
await sql(`UPDATE bookings SET status = 'cancelled' WHERE diary_id = $1`, [other.id]);
ok((await doctorSees(11)) === '', 'and no longer, once she has cancelled');
connect.answer = null;

/* ---------- she chooses another doctor ---------- */
connect.calls.length = 0;
const c1 = (await bridge('/bookings', her(1, { start: at(14, '10:00') }))).data.bookingId;
const toDoctor = (start, doctorCode) => bridge('/bookings/reschedule', { bookingId: c1, start, doctorCode });
ok((await toDoctor(at(14, '10:00'), 'NOPE')).status === 404 && (await toDoctor(at(14, '10:30'), 'OTHER')).status === 409, 'not to an unknown doctor, nor at a time the doctor does not have');
r = await toDoctor(at(14, '10:20'), 'OTHER');
ok(r.data.start === at(14, '10:20') && (await status(c1)).diary_id === other.id && (await slots(14)).length === 4 && !(await sql(`SELECT 1 FROM connect_outbox WHERE booking_id = $1`, [c1])).length, 'moved to the chosen doctor, and Connect is not told what it asked for', r);

/* ---------- the doctors she can choose ---------- */
const put = (d, over) => admin('PUT', `admin/diaries/${d.id}`, { ...FLRM, code: d.code, name: d.name, about: 'Fertility', ...over });
const list = async () => (await bridge('/doctors', {})).data;
await put(diary, { visitFee: 300, videoFee: 500 });
await put(other, { about: ' High-risk \n care ', visitFee: 350, videoFee: 400 });
r = await list();
ok(JSON.stringify(r) === JSON.stringify({ doctors: [{ code: 'OTHER', name: 'Dr. Other', about: 'High-risk care', modes: ['visit', 'video'], visitFee: 350, videoFee: 400 }], shared: { code: 'FLRM', modes: ['visit', 'video'], visitFee: 300, videoFee: 500 } }), 'doctors with their line, kinds and fees; the shared diary apart', r);
process.env.PAYMENT_PROVIDER = '';
ok((await list()).doctors[0].modes.join() === 'visit', 'paid video is not offered without a way to pay');
process.env.PAYMENT_PROVIDER = 'simulated';
await put(other, { offersVideo: false });
await sql(`UPDATE diaries SET about = '' WHERE id = $1`, [other.id]); // saved before a speciality was needed
ok((await list()).doctors[0].modes.join() === 'visit' && (await list()).doctors[0].about === null, 'a doctor without video, and without a line');
await put(other, { active: false }); await put(diary, { hours: [] });
r = await list();
ok(!r.doctors.length && r.shared === null, 'closed diaries, and those without hours, are not offered', r);
await put(other, {}); await put(diary, {});
ok((await bridge('/doctors', {}, 'another-secret-another-secret-12345')).status === 401, 'a wrong secret gets no list');

/* ---------- WhatsApp deliveries ---------- */
const raw = Buffer.from('{"text":  "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",\n "odd":"\\u0a28 "}  ');
const deliver = headers => fetch(`${BASE}/api/webhook/whatsapp`, { method: 'POST', body: raw, headers }).then(x => x.status);
connect.calls.length = 0;
ok((await deliver({ 'x-aisensy-signature': 'abc' })) === 200 && connect.calls.length === 1 && connect.calls[0].bytes.equals(raw) && connect.calls[0].signature === 'abc', 'a WhatsApp delivery goes on byte for byte, with its signature');
ok((await deliver({})) === 401 && connect.calls.length === 1, 'an unsigned one does not');
for (const [theirs, ours] of [[401, 401], [500, 502]]) { connect.answer = () => [theirs]; ok((await deliver({ 'x-aisensy-signature': 'abc' })) === ours, `Connect says ${theirs}: AiSensy gets ${ours}`); }
connect.answer = null;

/* ---------- Connect switched off (last: it stays off) ---------- */
fakeConnect.closeAllConnections();
await new Promise(r => fakeConnect.close(r));
r = await people.on_call('GET', 'admin/connect');
ok(r.data.link === 'down', 'Connect switched off shows as not working', r);
r = await people.on_call('GET', 'admin/emergencies');
ok(r.status === 502 && !r.data.cases, 'Connect switched off is a failure on the emergency screen', r);
ok((await deliver({ 'x-aisensy-signature': 'abc' })) === 502, 'Connect switched off: AiSensy is asked to send again');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
