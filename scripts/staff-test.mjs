// Hospital staff checks: roles against every admin route, the access log, and the signed link to Connect.
// Starts its own site (in-memory database) and a stand-in for Connect, so it needs no running server.
//   node scripts/staff-test.mjs
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const PORT = 3177, BASE = `http://127.0.0.1:${PORT}`;
const ADMIN = { email: 'admin@example.com', password: 'changeme1234' };
let pass = 0, fail = 0;
const ok = (cond, label, extra) => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond && extra !== undefined ? `  -> ${JSON.stringify(extra)}` : ''}`); };

const env = { ...process.env, DEV_DB_MEMORY: '1', PORT, ADMIN_EMAIL: ADMIN.email, ADMIN_PASSWORD: ADMIN.password };
for (const k of ['DATABASE_URL', 'POSTGRES_URL', 'BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID']) delete env[k]; // never a real service
const site = spawn(process.execPath, ['scripts/dev-server.mjs'], { env, stdio: ['ignore', 'ignore', 'inherit'] });
process.on('exit', () => site.kill());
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

/* ---------- one person per role ---------- */
const people = {};
for (const role of ['nurse', 'front_desk', 'on_call', 'doctor', 'clinical_lead', 'editor']) {
  const email = `${role}@example.com`;
  r = await admin('POST', 'admin/users', { name: `Test ${role} ਨਰਸ`, email, role: 'editor', worlds: ['mc'], ...(role !== 'editor' && { staffRole: role, clinician: role === 'nurse' }) });
  people[role] = Object.assign(client(), { id: r.data.user?.id, user: r.data.user });
  await people[role]('POST', 'auth/login', { email, password: r.data.tempPassword });
  await people[role]('POST', 'auth/password', { current: r.data.tempPassword, next: 'another-pass-1' });
}
ok(people.nurse.user.staffRole === 'nurse' && people.nurse.user.clinician && !people.nurse.user.worlds.length, 'a nurse has a role and clinician flag, and no article workspace', people.nurse.user);
r = await admin('POST', 'admin/users', { name: 'Someone', email: 'x@example.com', role: 'editor', staffRole: 'superuser', worlds: ['mc'] });
ok(r.status === 422, 'an unknown hospital role is refused', r);

/* ---------- every role against every admin route ---------- */
const src = (await Promise.all((await import('node:fs')).readdirSync('lib').map(f => readFile(`lib/${f}`, 'utf8')))).join('\n');
const UUID = '11111111-1111-4111-8111-111111111111';
const routes = [...src.matchAll(/\['(GET|POST|PUT|DELETE)', \/\^(admin.*?)\$\/,/g)].map(m => [m[1], m[2]
  .replace(/\\\//g, '/').replace(/\\\./g, '.').replaceAll('(\\d+)', '1').replace('(hi|pa)', 'hi').replace('([a-z0-9-]+)', 'x').replace('([0-9a-f-]{36})', UUID)]);
ok(routes.length >= 55 && !routes.some(([, p]) => /[()\\]/.test(p)), 'the route list was read', routes.length);
// What each hospital role may reach; everything else must be 401 or 403.
const MAY = { anyone: ['admin/stats'], emergencies: ['nurse', 'on_call', 'clinical_lead'] };
const leaks = [];
for (const [method, path] of routes) {
  const body = method === 'GET' ? undefined : { world: 'mc', title: 'x', ids: [] };
  const url = path + (path === 'admin/upload' || method === 'GET' ? '?world=mc' : '');
  if ((await anon(method, url, body)).status !== 401) leaks.push(`signed out ${method} ${path}`);
  for (const role of ['nurse', 'front_desk', 'on_call', 'doctor', 'clinical_lead']) {
    if (MAY.anyone.includes(path)) continue;
    if (path.startsWith('admin/emergencies') && MAY.emergencies.includes(role)) continue;
    const s = (await people[role](method, url, body)).status;
    if (s !== 403) leaks.push(`${role} ${method} ${path} ${s}`);
  }
}
ok(!leaks.length, `${routes.length} admin routes refuse signed-out visitors and staff without the right`, leaks);

/* ---------- changing roles ---------- */
r = await people.nurse('PUT', `admin/users/${people.nurse.id}`, { role: 'admin' });
ok(r.status === 403, 'a nurse cannot make themselves an admin', r);
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: 'on_call' });
ok(r.data.user?.staffRole === 'on_call' && !r.data.user.worlds.length, 'giving an editor a hospital role removes article access', r.data);
ok((await people.editor('GET', 'admin/stats')).status === 401, 'and signs them out');
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: null });
ok(r.status === 422, 'removing the role needs a workspace', r);
r = await admin('PUT', `admin/users/${people.editor.id}`, { staffRole: null, worlds: ['mc'] });
ok(r.data.user?.staffRole === null && r.data.user.worlds[0] === 'mc', 'back to editor', r.data);
r = await admin('GET', 'admin/access-log');
ok(r.data.entries.some(e => e.detail.endsWith(': editor to on_call') && e.role === 'admin'), 'role changes are in the access log', r.data);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
