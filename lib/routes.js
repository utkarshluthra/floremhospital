// All API routes. Loaded by api/router.js, the only Vercel function.
import { HttpError, json, readJson, str, int, WORLDS } from './http.js';
import { q, one } from './db.js';
import { ensureSchema } from './migrate.js';
import {
  currentUser, requireUser, assertWorld, canSee, publicUser, hashPassword, verifyPassword, passwordProblem,
  makeSession, sessionCookie, clearSessionCookie, checkThrottle, recordAttempt, tempPassword,
} from './auth.js';
import { listPublished, getBySlug, getById, listAdmin, savePost, toPublic, toAdmin, logActivity, listRevisions, getTranslations, saveTranslation, LANGS } from './posts.js';
import { plainText } from './content.js';
import { saveImage, MAX_UPLOAD } from './storage.js';
import { suggestFromKeywords, suggestWithClaude } from './suggest.js';
import { slugify } from './content.js';
import { sharePage, sitemap } from './share.js';
import { captchaConfig, newChallenge, verifyCaptcha } from './captcha.js';
import { hasPerm, PERMS, STAFF_ROLES } from './auth.js';
import { logAccess, ACCESS_ROUTES } from './access-log.js';
import { CONNECT_ROUTES } from './connect.js';
import { EMERGENCY_ROUTES } from './emergencies.js';
import { CHAT_ROUTES } from './chats.js';
import { CALLBACK_ROUTES } from './callbacks.js';
import { REPORT_ROUTES } from './whatsapp-report.js';
import { BRIDGE_BOOKING_ROUTES } from './bridge-bookings.js';
import { BOOKING_ROUTES } from './bookings.js';
import { PAYMENT_ROUTES } from './payments.js';
import { WEBHOOK_ROUTES } from './whatsapp-webhook.js';
import { diaryById, SHARED_DIARY } from './calendar.js';
import { createHash } from 'node:crypto';
import { clientIp } from './http.js';
import { CAREER_ROUTES } from './careers.js';
import { MEDIA_ROUTES } from './sitemedia.js';


const PUBLIC_CACHE = { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' };
const worldParam = (url, required = true) => {
  const w = url.searchParams.get('world');
  if (WORLDS.includes(w)) return w;
  if (required) throw new HttpError(400, 'Say which workspace: world=mc (Ob/Gyn) or world=care (Blue).');
  return null;
};

/* ================= public ================= */
async function publicPosts(req, url) {
  const rows = await listPublished({ world: worldParam(url, false), label: url.searchParams.get('label'), limit: url.searchParams.get('limit'), lang: url.searchParams.get('lang') });
  return json({ posts: rows.map(r => toPublic(r, url.origin)) }, 200, PUBLIC_CACHE);
}

async function publicPost(req, url, [slug]) {
  const row = await getBySlug(slug, url.searchParams.get('lang'));
  const preview = url.searchParams.get('preview') === '1';
  const live = row && row.status === 'published' && new Date(row.published_at) <= new Date();
  if (live && !preview) return json({ post: toPublic(row, url.origin, true) }, 200, PUBLIC_CACHE);
  if (row && preview) {
    const u = await currentUser(req);
    if (u && canSee(u, row.world)) return json({ post: toPublic(row, url.origin, true), preview: true });
  }
  throw new HttpError(404, 'This article does not exist or is not published.');
}

async function publicLabels(req, url) {
  const rows = await q(`
    SELECT l.world, l.kind, l.name, l.slug, count(p.id)::int AS count
    FROM labels l LEFT JOIN posts p ON (p.category_id = l.id OR l.id = ANY(p.label_ids))
      AND p.deleted_at IS NULL AND p.status = 'published' AND p.published_at <= now()
    GROUP BY l.id HAVING count(p.id) > 0 ORDER BY l.world, l.kind, count(p.id) DESC, l.name`);
  return json({ labels: rows }, 200, PUBLIC_CACHE);
}

// Anyone may ask whether the site works; only a signed-in admin sees what is set up.
async function health(req) {
  const out = {
    database: !!(process.env.DATABASE_URL || process.env.POSTGRES_URL || globalThis.__FLOREM_DEV_DB__),
    imageStorage: !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || globalThis.__FLOREM_DEV_STORAGE__),
    sessionSecret: (process.env.SESSION_SECRET || '').length >= 32 || !process.env.VERCEL_ENV,
    aiLabels: !!process.env.ANTHROPIC_API_KEY,
    formCheck: captchaConfig().type,
    queryAlerts: !!process.env.QUERY_WEBHOOK_URL,
  };
  try { await ensureSchema(); await one('SELECT 1'); out.databaseReachable = true; } catch (e) { out.databaseReachable = false; out.databaseError = e.message; }
  const ok = out.database && out.databaseReachable && out.imageStorage && out.sessionSecret;
  if (!ok) console.error('[florem health]', out);
  const user = await currentUser(req).catch(() => null); // the database may be down
  return json(user?.role === 'admin' ? { ok, ...out } : { ok });
}

/* ================= auth ================= */
async function login(req) {
  const body = await readJson(req);
  const email = str(body.email, 200).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email || !password) throw new HttpError(400, 'Enter your email and password.');
  await checkThrottle(req, email);
  const u = await one(`SELECT * FROM users WHERE email = $1`, [email]);
  const ok = !!u && u.active && (await verifyPassword(password, u.password_hash));
  await recordAttempt(req, email, ok);
  if (!ok) throw new HttpError(401, u && !u.active ? 'This account has been switched off. Ask an admin to turn it back on.' : 'That email and password do not match.');
  await q(`UPDATE users SET last_login_at = now() WHERE id = $1`, [u.id]);
  return json({ user: publicUser(u) }, 200, { 'set-cookie': sessionCookie(req, makeSession(u)) });
}

async function logout(req) {
  return json({ ok: true }, 200, { 'set-cookie': clearSessionCookie(req) });
}

async function me(req) {
  const u = await currentUser(req);
  const n = u ? null : await one(`SELECT count(*)::int AS n FROM users`);
  return json({ user: publicUser(u), setupNeeded: n ? n.n === 0 : false, aiLabels: !!process.env.ANTHROPIC_API_KEY });
}

async function changePassword(req) {
  const u = await requireUser(req, { allowPasswordChange: true });
  const body = await readJson(req);
  const row = await one(`SELECT password_hash FROM users WHERE id = $1`, [u.id]);
  if (!(await verifyPassword(String(body.current || ''), row.password_hash))) throw new HttpError(400, 'Your current password is not right.');
  const problem = passwordProblem(body.next);
  if (problem) throw new HttpError(422, problem);
  if (body.next === body.current) throw new HttpError(422, 'Choose a password you have not used here before.');
  const r = await one(
    `UPDATE users SET password_hash = $1, must_change_password = false, token_version = token_version + 1 WHERE id = $2 RETURNING *`,
    [await hashPassword(body.next), u.id],
  );
  // Signs out every other device; this one gets a fresh session.
  return json({ user: publicUser(r) }, 200, { 'set-cookie': sessionCookie(req, makeSession(r)) });
}

/* ================= admin: posts ================= */
async function adminList(req, url) {
  const world = worldParam(url);
  await requireUser(req, { world });
  const posts = await listAdmin({
    world, state: url.searchParams.get('state') || 'all', search: str(url.searchParams.get('q') || '', 100), labelId: int(url.searchParams.get('label')),
  });
  return json({ posts });
}

async function adminStats(req) {
  const u = await requireUser(req, { anyone: true });
  const rows = await q(`
    SELECT world,
      count(*) FILTER (WHERE deleted_at IS NULL AND status = 'published' AND published_at <= now())::int AS published,
      count(*) FILTER (WHERE deleted_at IS NULL AND status = 'published' AND published_at > now())::int AS scheduled,
      count(*) FILTER (WHERE deleted_at IS NULL AND status = 'draft')::int AS drafts,
      count(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS trash
    FROM posts GROUP BY world`);
  const worlds = WORLDS.filter(w => canSee(u, w));
  const stats = Object.fromEntries(worlds.map(w => [w, rows.find(r => r.world === w) || { published: 0, scheduled: 0, drafts: 0, trash: 0 }]));
  const activity = await q(`
    SELECT a.action, a.post_id, a.world, a.detail, a.at, u.name AS user_name
    FROM activity a LEFT JOIN users u ON u.id = a.user_id
    WHERE a.world = ANY($1) ORDER BY a.at DESC LIMIT 15`, [worlds]);
  const queriesNew = hasPerm(u, 'queries') ? (await one(`SELECT count(*)::int AS n FROM queries WHERE status = 'new'`)).n : null;
  return json({ stats, activity, queriesNew });
}

async function adminGet(req, url, [id]) {
  const u = await requireUser(req);
  const row = await getById(Number(id));
  if (!row) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, row.world);
  return json({ post: toAdmin(row), translations: await getTranslations(row.id) });
}

async function adminCreate(req) {
  const u = await requireUser(req);
  const post = await savePost(await readJson(req), u);
  return json({ post }, 201);
}

async function adminUpdate(req, url, [id]) {
  const u = await requireUser(req);
  const existing = await getById(Number(id));
  if (!existing || existing.deleted_at) throw new HttpError(404, 'This article is in the trash or no longer exists.');
  const post = await savePost(await readJson(req), u, existing);
  return json({ post });
}

async function adminDelete(req, url, [id]) {
  const u = await requireUser(req);
  const row = await getById(Number(id));
  if (!row) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, row.world);
  if (url.searchParams.get('forever') === '1') {
    if (u.role !== 'admin') throw new HttpError(403, 'Only admins can delete articles for good. Moving to the trash is enough; an admin can empty it.');
    if (!row.deleted_at) throw new HttpError(409, 'Move the article to the trash first.');
    await q(`DELETE FROM posts WHERE id = $1`, [row.id]);
    await logActivity(u, 'deleted', row.id, row.world, row.title);
    return json({ ok: true });
  }
  await q(`UPDATE posts SET deleted_at = now(), updated_by = $2 WHERE id = $1`, [row.id, u.id]);
  await logActivity(u, 'trashed', row.id, row.world, row.title);
  return json({ ok: true });
}

async function adminRestore(req, url, [id]) {
  const u = await requireUser(req);
  const row = await getById(Number(id));
  if (!row) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, row.world);
  // Restored articles come back as drafts so nothing goes live by surprise.
  await q(`UPDATE posts SET deleted_at = NULL, status = 'draft', updated_at = now(), updated_by = $2 WHERE id = $1`, [row.id, u.id]);
  await logActivity(u, 'restored', row.id, row.world, row.title);
  return json({ post: toAdmin(await getById(row.id)) });
}

async function adminDuplicate(req, url, [id]) {
  const u = await requireUser(req);
  const row = await getById(Number(id));
  if (!row) throw new HttpError(404, 'This article no longer exists.');
  const a = toAdmin(row);
  const post = await savePost({ ...a, title: `${a.title} (copy)`, slug: '', status: 'draft', publishedAt: null, featured: false }, u);
  return json({ post }, 201);
}

/* ================= admin: suggestions ================= */
async function adminSuggest(req) {
  const body = await readJson(req);
  const world = WORLDS.includes(body.world) ? body.world : null;
  if (!world) throw new HttpError(400, 'Missing workspace.');
  await requireUser(req, { world });
  const labels = await q(`SELECT id, kind, name, keywords FROM labels WHERE world = $1`, [world]);
  const article = { title: str(body.title, 200), excerpt: str(body.excerpt, 300), body: String(body.body || '').slice(0, 200_000) };
  const fromKeywords = suggestFromKeywords(labels, article);
  const ai = body.ai ? await suggestWithClaude(labels, article, world) : null;
  return json({ ...fromKeywords, ai, aiAvailable: !!process.env.ANTHROPIC_API_KEY });
}

/* ================= admin: labels ================= */
async function adminLabels(req, url) {
  const world = worldParam(url);
  await requireUser(req, { world });
  const labels = await q(`
    SELECT l.id, l.world, l.kind, l.name, l.slug, l.keywords,
      (SELECT count(*)::int FROM posts p WHERE p.deleted_at IS NULL AND (p.category_id = l.id OR l.id = ANY(p.label_ids))) AS count
    FROM labels l WHERE l.world = $1 ORDER BY l.kind, lower(l.name)`, [world]);
  return json({ labels });
}

function labelInput(body) {
  const name = str(body.name, 40);
  if (name.length < 2) throw new HttpError(422, 'Give the label a name of at least 2 characters.');
  const keywords = str(body.keywords, 600).split(',').map(s => s.trim().toLowerCase()).filter(Boolean).join(', ');
  return { name, keywords, slug: slugify(name) };
}

async function adminLabelCreate(req) {
  const body = await readJson(req);
  const world = WORLDS.includes(body.world) ? body.world : null;
  if (!world) throw new HttpError(400, 'Missing workspace.');
  const u = await requireUser(req, { world });
  const { name, keywords, slug } = labelInput(body);
  const kind = body.kind === 'category' ? 'category' : 'tag';
  const clash = await one(`SELECT id FROM labels WHERE world = $1 AND slug = $2`, [world, slug]);
  if (clash) throw new HttpError(409, `There is already a label called "${name}" here.`);
  const label = await one(`INSERT INTO labels (world, kind, name, slug, keywords) VALUES ($1,$2,$3,$4,$5) RETURNING *`, [world, kind, name, slug, keywords]);
  await logActivity(u, 'label added', null, world, name);
  return json({ label: { ...label, count: 0 } }, 201);
}

async function adminLabelUpdate(req, url, [id]) {
  const label = await one(`SELECT * FROM labels WHERE id = $1`, [Number(id)]);
  if (!label) throw new HttpError(404, 'This label no longer exists.');
  const u = await requireUser(req, { world: label.world });
  const { name, keywords, slug } = labelInput(await readJson(req));
  const clash = await one(`SELECT id FROM labels WHERE world = $1 AND slug = $2 AND id <> $3`, [label.world, slug, label.id]);
  if (clash) throw new HttpError(409, `There is already a label called "${name}" here.`);
  const out = await one(`UPDATE labels SET name = $1, slug = $2, keywords = $3 WHERE id = $4 RETURNING *`, [name, slug, keywords, label.id]);
  if (out.name !== label.name) await logActivity(u, 'label renamed', null, label.world, `${label.name} → ${name}`);
  return json({ label: out });
}

async function adminLabelDelete(req, url, [id]) {
  const label = await one(`SELECT * FROM labels WHERE id = $1`, [Number(id)]);
  if (!label) throw new HttpError(404, 'This label no longer exists.');
  const u = await requireUser(req, { world: label.world });
  const moveTo = int(url.searchParams.get('moveTo'));
  const target = moveTo ? await one(`SELECT * FROM labels WHERE id = $1 AND world = $2 AND kind = $3`, [moveTo, label.world, label.kind]) : null;
  if (moveTo && !target) throw new HttpError(422, 'Pick a label of the same type in the same workspace to move articles to.');
  if (label.kind === 'category') {
    const used = await one(`SELECT count(*)::int AS n FROM posts WHERE category_id = $1 AND deleted_at IS NULL`, [label.id]);
    if (used.n && !target) throw new HttpError(409, `${used.n} article${used.n > 1 ? 's use' : ' uses'} this category. Choose another category to move them to.`, { code: 'category_in_use', count: used.n });
    if (target) await q(`UPDATE posts SET category_id = $2 WHERE category_id = $1`, [label.id, target.id]);
  } else if (target) {
    await q(`UPDATE posts SET label_ids = ARRAY(SELECT DISTINCT x FROM unnest(array_replace(label_ids, $1, $2)) AS x) WHERE $1 = ANY(label_ids)`, [label.id, target.id]);
  } else {
    await q(`UPDATE posts SET label_ids = array_remove(label_ids, $1) WHERE $1 = ANY(label_ids)`, [label.id]);
  }
  await q(`DELETE FROM labels WHERE id = $1`, [label.id]);
  await logActivity(u, target ? 'labels merged' : 'label removed', null, label.world, target ? `${label.name} → ${target.name}` : label.name);
  return json({ ok: true });
}

/* ================= admin: images ================= */
async function adminUpload(req, url) {
  const forDoctors = url.searchParams.get('scope') === 'doctors';
  const world = forDoctors ? 'doctors' : worldParam(url);
  const u = await requireUser(req, forDoctors ? { perm: 'doctors' } : { world });
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_UPLOAD) throw new HttpError(413, 'Images must be under 4 MB after compression.');
  const buf = Buffer.from(await req.arrayBuffer());
  const fileUrl = await saveImage(buf, { world, name: url.searchParams.get('name') || 'image' });
  const thumbFor = int(url.searchParams.get('thumbFor'));
  if (thumbFor) {
    await q(`UPDATE media SET thumb_url = $1 WHERE id = $2`, [fileUrl, thumbFor]);
    return json({ url: fileUrl, mediaId: thumbFor }, 201);
  }
  const m = await one(
    `INSERT INTO media (url, width, height, bytes, world, uploaded_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [fileUrl, int(url.searchParams.get('w')), int(url.searchParams.get('h')), buf.length, world, u.id],
  );
  return json({ url: fileUrl, mediaId: m.id }, 201);
}

async function adminMedia(req, url) {
  const world = worldParam(url);
  await requireUser(req, { world });
  const rows = await q(`
    SELECT m.id, m.url, m.thumb_url, m.width, m.height, m.bytes, m.created_at, u.name AS uploaded_by_name
    FROM media m LEFT JOIN users u ON u.id = m.uploaded_by WHERE m.world = $1 ORDER BY m.created_at DESC LIMIT 120`, [world]);
  return json({ media: rows });
}


/* ================= public: call-back form and doctors ================= */
export const NEEDS = ['Pregnancy care', 'Gynaecology', 'Baby or child', 'Newborn intensive care', 'Pain medicine', 'Critical care follow-up',
  'Surgery', 'Kidney care', 'General medicine', 'Something else'];
const CALL_TIMES = { morning: 'Morning (9 am to 12 pm)', afternoon: 'Afternoon (12 to 4 pm)', evening: 'Evening (4 to 7 pm)', any: 'Any time' };
const STATUSES = ['new', 'called', 'booked', 'no_answer', 'closed'];

const publicDoctor = (d, origin) => ({
  id: d.id, name: d.name, role: d.role, qualifications: d.qualifications, bio: d.bio, timings: d.timings, world: d.world,
  photo: d.photo_url ? (d.photo_url.startsWith('/') ? origin + d.photo_url : d.photo_url) : null,
});

async function publicDoctors(req, url) {
  const rows = await q(`SELECT * FROM doctors WHERE visible ORDER BY sort_order, id`);
  return json({ doctors: rows.map(d => publicDoctor(d, url.origin)) }, 200, PUBLIC_CACHE);
}

async function formConfig() {
  const captcha = captchaConfig();
  return json({ captcha, challenge: captcha.type === 'builtin' ? newChallenge() : null, needs: NEEDS, callTimes: CALL_TIMES });
}

const newCaptcha = async () => json(newChallenge());
const ipHash = req => createHash('sha256').update(clientIp(req) + (process.env.SESSION_SECRET || 'dev')).digest('hex').slice(0, 32);

async function submitQuery(req, url) {
  const body = await readJson(req, 20_000);
  // Honeypot: real people never see or fill this field.
  if (str(body.website, 200)) return json({ ok: true }, 201);
  const name = str(body.name, 80);
  const phone = String(body.phone || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const problems = [];
  if (name.length < 2) problems.push({ field: 'name', message: 'Add the patient\'s name.' });
  if (!/^[6-9]\d{9}$/.test(phone)) problems.push({ field: 'phone', message: 'Enter a 10-digit Indian mobile number.' });
  if (!NEEDS.includes(body.need)) problems.push({ field: 'need', message: 'Choose what you need help with.' });
  if (body.consent !== true) problems.push({ field: 'consent', message: 'Tick the box so our desk is allowed to call you.' });
  if (problems.length) throw new HttpError(422, 'Please check the highlighted fields.', { problems });
  await verifyCaptcha(body, clientIp(req));

  const ip = ipHash(req);
  const recentIp = await one(`SELECT count(*)::int AS n FROM queries WHERE ip_hash = $1 AND created_at > now() - interval '1 hour'`, [ip]);
  if (recentIp.n >= 6) throw new HttpError(429, 'Too many requests from this network. Please call 77103 06161 instead.');
  const dup = await one(`SELECT id FROM queries WHERE phone = $1 AND created_at > now() - interval '12 hours' AND status IN ('new','no_answer')`, [phone]);
  if (dup) return json({ ok: true, duplicate: true, firstName: name.split(' ')[0] }, 200);

  const doc = int(body.doctorId) ? await one(`SELECT id, name FROM doctors WHERE id = $1 AND visible`, [int(body.doctorId)]) : null;
  const callTime = CALL_TIMES[body.callTime] ? body.callTime : 'any';
  const row = await one(
    `INSERT INTO queries (name, phone, need, doctor_id, doctor_name, call_time, message, consent, source, ip_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7,true,$8,$9) RETURNING id, created_at`,
    [name, phone, body.need, doc?.id ?? null, doc?.name ?? '', callTime, str(body.message, 500), str(body.source, 200), ip],
  );
  await notifyWebhook({ id: row.id, name, phone, need: body.need, doctor: doc?.name || 'Any available doctor', callTime: CALL_TIMES[callTime], message: str(body.message, 500) });
  return json({ ok: true, firstName: name.split(' ')[0] }, 201);
}

// Optional: post new requests to Slack, Google Chat, n8n, Zapier or Make.
async function notifyWebhook(qr) {
  const hook = process.env.QUERY_WEBHOOK_URL;
  if (!hook) return;
  const text = `New call-back request #${qr.id}: ${qr.name}, ${qr.phone}. ${qr.need}. Doctor: ${qr.doctor}. Best time: ${qr.callTime}.${qr.message ? ` Note: ${qr.message}` : ''}`;
  try {
    await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, query: qr }), signal: AbortSignal.timeout(3000) });
  } catch (e) { console.error('[florem webhook]', e.message); }
}

/* ================= admin: call-back requests ================= */
const adminQuery = r => ({
  id: r.id, name: r.name, phone: r.phone, need: r.need, doctorId: r.doctor_id, doctorName: r.doctor_name, callTime: r.call_time,
  callTimeLabel: CALL_TIMES[r.call_time] || 'Any time', message: r.message, status: r.status, notes: r.notes, source: r.source,
  handledByName: r.handled_by_name || '', createdAt: r.created_at, updatedAt: r.updated_at,
});

async function adminQueries(req, url) {
  await requireUser(req, { perm: 'queries' });
  const status = url.searchParams.get('status') || 'new';
  const search = str(url.searchParams.get('q') || '', 80);
  const args = [], where = [];
  if (STATUSES.includes(status)) { args.push(status); where.push(`qr.status = $${args.length}`); }
  if (search) { args.push(`%${search}%`); where.push(`(qr.name ILIKE $${args.length} OR qr.phone LIKE $${args.length} OR qr.message ILIKE $${args.length})`); }
  const need = url.searchParams.get('need');
  if (need && NEEDS.includes(need)) { args.push(need); where.push(`qr.need = $${args.length}`); }
  const rows = await q(`SELECT qr.*, u.name AS handled_by_name FROM queries qr LEFT JOIN users u ON u.id = qr.handled_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY qr.created_at DESC LIMIT 400`, args);
  const counts = Object.fromEntries((await q(`SELECT status, count(*)::int AS n FROM queries GROUP BY status`)).map(r => [r.status, r.n]));
  return json({ queries: rows.map(adminQuery), counts, needs: NEEDS });
}

async function adminQueryUpdate(req, url, [id]) {
  const u = await requireUser(req, { perm: 'queries' });
  const body = await readJson(req);
  const cur = await one(`SELECT * FROM queries WHERE id = $1`, [Number(id)]);
  if (!cur) throw new HttpError(404, 'This request no longer exists.');
  const status = STATUSES.includes(body.status) ? body.status : cur.status;
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 2000) : cur.notes;
  const r = await one(`UPDATE queries SET status = $1, notes = $2, handled_by = $3, updated_at = now() WHERE id = $4 RETURNING *`, [status, notes, u.id, cur.id]);
  return json({ query: adminQuery({ ...r, handled_by_name: u.name }) });
}

async function adminQueryDelete(req, url, [id]) {
  const u = await requireUser(req, { admin: true });
  const cur = await one(`SELECT id, name FROM queries WHERE id = $1`, [Number(id)]);
  if (!cur) throw new HttpError(404, 'This request no longer exists.');
  await q(`DELETE FROM queries WHERE id = $1`, [cur.id]);
  await logActivity(u, 'request deleted', null, null, cur.name);
  return json({ ok: true });
}

async function adminQueriesCsv(req) {
  await requireUser(req, { admin: true });
  const rows = await q(`SELECT qr.*, u.name AS handled_by_name FROM queries qr LEFT JOIN users u ON u.id = qr.handled_by ORDER BY qr.created_at DESC`);
  const cell = v => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`; // text, never a formula
  const head = ['Received', 'Name', 'Mobile', 'Needs', 'Doctor', 'Best time', 'Message', 'Status', 'Notes', 'Last handled by'];
  const lines = rows.map(r => [new Date(r.created_at).toISOString(), r.name, r.phone, r.need, r.doctor_name || 'Any', CALL_TIMES[r.call_time], r.message, r.status, r.notes, r.handled_by_name].map(cell).join(','));
  return new Response('﻿' + [head.map(cell).join(','), ...lines].join('\r\n'), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="florem-callback-requests-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' },
  });
}

/* ================= admin: doctors ================= */
const adminDoctor = d => ({ id: d.id, name: d.name, role: d.role, qualifications: d.qualifications, bio: d.bio, timings: d.timings,
  photoUrl: d.photo_url, world: d.world, sortOrder: d.sort_order, visible: d.visible, updatedAt: d.updated_at });

// Every signed-in editor needs the list to pick an article's author.
async function adminDoctorOptions(req) {
  await requireUser(req);
  const rows = await q(`SELECT id, name, role, visible FROM doctors ORDER BY visible DESC, sort_order, id`);
  return json({ doctors: rows });
}

async function adminDoctors(req) {
  await requireUser(req, { perm: 'doctors' });
  return json({ doctors: (await q(`SELECT * FROM doctors ORDER BY sort_order, id`)).map(adminDoctor) });
}

function doctorInput(body) {
  const d = {
    name: str(body.name, 100), role: str(body.role, 120), qualifications: str(body.qualifications, 160), bio: str(body.bio, 400),
    timings: str(body.timings, 160), photo_url: str(body.photoUrl, 1000) || null,
    world: ['mc', 'care', 'all'].includes(body.world) ? body.world : 'all', visible: body.visible !== false,
  };
  if (d.name.length < 3) throw new HttpError(422, 'Enter the doctor\'s name.');
  if (d.role.length < 3) throw new HttpError(422, 'Enter their speciality, for example Obstetrics and Gynaecology.');
  return d;
}

async function adminDoctorCreate(req) {
  const u = await requireUser(req, { perm: 'doctors' });
  const d = doctorInput(await readJson(req));
  const max = await one(`SELECT COALESCE(max(sort_order), 0)::int AS m FROM doctors`);
  const r = await one(`INSERT INTO doctors (name, role, qualifications, bio, timings, photo_url, world, visible, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [d.name, d.role, d.qualifications, d.bio, d.timings, d.photo_url, d.world, d.visible, max.m + 10]);
  await logActivity(u, 'doctor added', null, null, d.name);
  return json({ doctor: adminDoctor(r) }, 201);
}

async function adminDoctorUpdate(req, url, [id]) {
  const u = await requireUser(req, { perm: 'doctors' });
  const cur = await one(`SELECT id FROM doctors WHERE id = $1`, [Number(id)]);
  if (!cur) throw new HttpError(404, 'This doctor is no longer listed.');
  const d = doctorInput(await readJson(req));
  const r = await one(`UPDATE doctors SET name=$1, role=$2, qualifications=$3, bio=$4, timings=$5, photo_url=$6, world=$7, visible=$8, updated_at=now() WHERE id=$9 RETURNING *`,
    [d.name, d.role, d.qualifications, d.bio, d.timings, d.photo_url, d.world, d.visible, cur.id]);
  await logActivity(u, 'doctor updated', null, null, d.name);
  return json({ doctor: adminDoctor(r) });
}

async function adminDoctorDelete(req, url, [id]) {
  const u = await requireUser(req, { perm: 'doctors' });
  const cur = await one(`SELECT id, name FROM doctors WHERE id = $1`, [Number(id)]);
  if (!cur) throw new HttpError(404, 'This doctor is no longer listed.');
  const authored = await one(`SELECT count(*)::int AS n FROM posts WHERE author_doctor_id = $1 AND deleted_at IS NULL`, [cur.id]);
  if (authored.n && url.searchParams.get('force') !== '1') {
    throw new HttpError(409, `${cur.name} is the author of ${authored.n} article${authored.n > 1 ? 's' : ''}.`, { code: 'doctor_has_articles', count: authored.n });
  }
  await q(`DELETE FROM doctors WHERE id = $1`, [cur.id]);
  await logActivity(u, 'doctor removed', null, null, cur.name);
  return json({ ok: true });
}

async function adminDoctorOrder(req) {
  await requireUser(req, { perm: 'doctors' });
  const ids = (await readJson(req)).ids;
  if (!Array.isArray(ids)) throw new HttpError(400, 'Send the doctors in their new order.');
  for (let i = 0; i < ids.length; i++) await q(`UPDATE doctors SET sort_order = $1 WHERE id = $2`, [(i + 1) * 10, Number(ids[i])]);
  return json({ ok: true });
}


/* ================= admin: version history and translations ================= */
async function adminRevisions(req, url, [id]) {
  const u = await requireUser(req);
  const post = await getById(Number(id));
  if (!post) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, post.world);
  const lang = LANGS.includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
  return json({ revisions: await listRevisions(post, lang) });
}

async function adminRevision(req, url, [id, rid]) {
  const u = await requireUser(req);
  const post = await getById(Number(id));
  if (!post) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, post.world);
  const r = await one(`SELECT r.*, u.name AS saved_by_name FROM post_revisions r LEFT JOIN users u ON u.id = r.saved_by WHERE r.id = $1 AND r.post_id = $2`, [Number(rid), post.id]);
  if (!r) throw new HttpError(404, 'That version no longer exists.');
  return json({ revision: { id: r.id, lang: r.lang, action: r.action, status: r.status, title: r.title, excerpt: r.excerpt, body: r.body, coverUrl: r.cover_url,
    coverAlt: r.cover_alt, categoryId: r.category_id, labelIds: r.label_ids, authorDoctorId: r.author_doctor_id, savedAt: r.saved_at, savedByName: r.saved_by_name || '' } });
}

async function adminSaveTranslation(req, url, [id, lang]) {
  const u = await requireUser(req);
  const post = await getById(Number(id));
  if (!post || post.deleted_at) throw new HttpError(404, 'This article is in the trash or no longer exists.');
  return json({ translation: await saveTranslation(post, lang, await readJson(req), u) });
}

// Optional: a first draft of the Hindi or Punjabi version by Claude, for a
// person to check before publishing. Needs ANTHROPIC_API_KEY.
async function adminTranslate(req) {
  await requireUser(req);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new HttpError(501, 'Automatic draft translation needs ANTHROPIC_API_KEY in Vercel. You can still type or paste the translation.');
  const b = await readJson(req);
  const lang = LANGS.includes(b.lang) ? b.lang : null;
  if (!lang) throw new HttpError(400, 'Choose Hindi or Punjabi.');
  const language = lang === 'hi' ? 'Hindi (Devanagari script)' : 'Punjabi (Gurmukhi script)';
  const prompt = `Translate this patient-education article from Florem Hospital, Amritsar, into ${language}.
Write the way a kind doctor would explain it to a family in Punjab: simple, everyday words, not formal or Sanskritised language. Keep common medical words people already use in English (ICU, NICU, scan, BP, dialysis) as they are, written in the target script. Keep every number, phone number, dose and warning exactly. Keep the HTML tags and their classes exactly as they are; translate only the text inside them.
Reply with JSON only: {"title": "...", "excerpt": "...", "body": "..."}

Title: ${str(b.title, 200)}
Summary: ${str(b.excerpt, 300)}
Body HTML:
${String(b.body || '').slice(0, 60000)}`;
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: process.env.ANTHROPIC_TRANSLATE_MODEL || 'claude-sonnet-5-5', max_tokens: 16000, messages: [{ role: 'user', content: prompt }] }),
      signal: AbortSignal.timeout(55000),
    });
  } catch { throw new HttpError(504, 'The translation took too long. Try again, or translate a shorter part at a time.'); }
  if (!res.ok) throw new HttpError(502, 'The translation service did not answer. Try again in a minute.');
  const data = await res.json();
  const text = data.content?.map(c => c.text || '').join('') || '';
  try {
    const out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return json({ title: str(out.title, 200), excerpt: str(out.excerpt, 300), body: String(out.body || '') });
  } catch { throw new HttpError(502, 'The translation came back in an unexpected format. Try again.'); }
}

/* ================= analytics ================= */
// Cookieless and anonymous: no cookies, no stored network addresses. A visitor
// is a one-way hash of network address + browser + date, so the same person
// counts once a day and can't be followed from one day to the next.
const BOTS = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|vercel/i;
const EVENTS = ['form_start', 'form_submit', 'call_click', 'whatsapp_click', 'directions_click', 'share_whatsapp', 'share_copy', 'article_read', 'lang_switch'];
const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

// shortcut: counted per running copy of the site, move to the database if one shared count is needed.
const PER_MINUTE = 120; // high, because a phone network can put many people behind one address
let minute = 0, seen = new Map();
function tooMany(ip) {
  const now = Math.floor(Date.now() / 6e4);
  if (now !== minute) { minute = now; seen = new Map(); }
  seen.set(ip, (seen.get(ip) || 0) + 1);
  return seen.get(ip) > PER_MINUTE;
}

async function collect(req, url) {
  const ua = req.headers.get('user-agent') || '';
  if (!ua || BOTS.test(ua) || tooMany(clientIp(req))) return noContent();
  let d;
  try { d = JSON.parse((await req.text()).slice(0, 3000)); } catch { return noContent(); }
  const kind = d.k === 'e' ? 'event' : 'view';
  const name = kind === 'event' ? (EVENTS.includes(d.n) ? d.n : null) : '';
  if (name === null) return noContent();
  let path = str(d.p, 200);
  if (!/^[/#]/.test(path)) path = '/';
  let ref = str(d.s, 60).toLowerCase();
  if (!ref && d.r) {
    try { const h = new URL(d.r).hostname.replace(/^www\./, ''); if (h && h !== url.hostname.replace(/^www\./, '')) ref = h; } catch { /* bad referrer */ }
  }
  const w = Number(d.w) || 0;
  const device = w && w < 760 ? 'mobile' : w && w < 1100 ? 'tablet' : 'desktop';
  const lang = ['en', 'hi', 'pa'].includes(d.l) ? d.l : 'en';
  const day = new Date(Date.now() + 5.5 * 36e5).toISOString().slice(0, 10);
  const visitor = createHash('sha256').update(`${clientIp(req)}|${ua}|${day}|${process.env.SESSION_SECRET || 'dev'}`).digest('hex').slice(0, 16);
  await q(`INSERT INTO hits (visitor, kind, path, name, ref, device, lang) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [visitor, kind, path, name, ref, device, lang]);
  if (Math.random() < 0.01) await q(`DELETE FROM hits WHERE at < now() - interval '400 days'`);
  return noContent();
}

function sourceOf(ref) {
  if (!ref) return 'Direct or typed';
  if (/google/.test(ref)) return 'Google';
  if (/whatsapp|wa\.me|l\.wl\.co/.test(ref)) return 'WhatsApp';
  if (/facebook|fb\.com|fb\.me/.test(ref)) return 'Facebook';
  if (/instagram/.test(ref)) return 'Instagram';
  if (/bing|duckduckgo|yahoo/.test(ref)) return 'Other search';
  if (/youtube/.test(ref)) return 'YouTube';
  if (/linkedin|lnkd/.test(ref)) return 'LinkedIn';
  if (/^t\.co$|twitter|x\.com/.test(ref)) return 'X (Twitter)';
  return ref;
}

async function adminInsights(req, url) {
  await requireUser(req, { perm: 'insights' });
  const days = [7, 30, 90, 365].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
  const IST = `(at + interval '5 hours 30 minutes')`;
  const period = (from, to) => `at > now() - interval '${from} days' AND at <= now() - interval '${to} days'`;
  const totals = async (from, to) => one(`SELECT count(*) FILTER (WHERE kind = 'view')::int AS views,
      count(DISTINCT visitor) FILTER (WHERE kind = 'view')::int AS visits,
      count(*) FILTER (WHERE name = 'call_click')::int AS calls,
      count(*) FILTER (WHERE name = 'whatsapp_click')::int AS whatsapp,
      count(*) FILTER (WHERE name = 'directions_click')::int AS directions,
      count(*) FILTER (WHERE name = 'form_start')::int AS form_starts,
      count(*) FILTER (WHERE name = 'form_submit')::int AS form_submits,
      count(*) FILTER (WHERE name LIKE 'share_%')::int AS shares,
      count(*) FILTER (WHERE name = 'article_read')::int AS reads
    FROM hits WHERE ${period(from, to)}`);
  const reqCount = async (from, to) => (await one(`SELECT count(*)::int AS n FROM queries WHERE created_at > now() - interval '${from} days' AND created_at <= now() - interval '${to} days'`)).n;
  const [cur, prev, reqNow, reqPrev] = await Promise.all([totals(days, 0), totals(days * 2, days), reqCount(days, 0), reqCount(days * 2, days)]);
  // "Visits" counts each visitor once per day.
  const visits = await one(`SELECT count(*)::int AS n FROM (SELECT DISTINCT visitor, ${IST}::date FROM hits WHERE kind = 'view' AND ${period(days, 0)}) v`);
  const visitsPrev = await one(`SELECT count(*)::int AS n FROM (SELECT DISTINCT visitor, ${IST}::date FROM hits WHERE kind = 'view' AND ${period(days * 2, days)}) v`);
  const daily = await q(`SELECT to_char(${IST}::date, 'YYYY-MM-DD') AS day, count(*) FILTER (WHERE kind = 'view')::int AS views,
      count(DISTINCT visitor) FILTER (WHERE kind = 'view')::int AS visits FROM hits WHERE ${period(days, 0)} GROUP BY 1 ORDER BY 1`);
  const dailyReq = await q(`SELECT to_char((created_at + interval '5 hours 30 minutes')::date, 'YYYY-MM-DD') AS day, count(*)::int AS n
      FROM queries WHERE created_at > now() - interval '${days} days' GROUP BY 1`);
  const pages = await q(`SELECT path, count(*)::int AS views, count(DISTINCT visitor)::int AS visitors FROM hits
      WHERE kind = 'view' AND ${period(days, 0)} GROUP BY path ORDER BY views DESC LIMIT 12`);
  const slugs = pages.map(p => (p.path.match(/^#\/blog\/([a-z0-9-]+)/) || [])[1]).filter(Boolean);
  const titles = slugs.length ? Object.fromEntries((await q(`SELECT slug, title FROM posts WHERE slug = ANY($1)`, [slugs])).map(r => [r.slug, r.title])) : {};
  const label = path => {
    if (path === '/' || path === '#/' || path === '') return 'Home page';
    const m = path.match(/^#\/blog\/([a-z0-9-]+)/);
    if (m) return titles[m[1]] ? `Article: ${titles[m[1]]}` : `Article: ${m[1]}`;
    if (path === '#/blog') return 'Health Guides';
    if (path.startsWith('#/topic/')) return `Library label: ${path.slice(8)}`;
    if (path === '#/privacy') return 'Privacy policy';
    return path;
  };
  const refs = await q(`SELECT ref, count(DISTINCT visitor)::int AS visitors FROM hits WHERE kind = 'view' AND ${period(days, 0)} GROUP BY ref`);
  const sources = {};
  refs.forEach(r => { const k = sourceOf(r.ref); sources[k] = (sources[k] || 0) + r.visitors; });
  const split = async col => q(`SELECT ${col} AS key, count(DISTINCT visitor)::int AS visitors FROM hits WHERE kind = 'view' AND ${period(days, 0)} GROUP BY ${col} ORDER BY 2 DESC`);
  const [devices, langs] = await Promise.all([split('device'), split('lang')]);
  return json({
    days,
    totals: { ...cur, visits: visits.n, requests: reqNow },
    previous: { ...prev, visits: visitsPrev.n, requests: reqPrev },
    daily: daily.map(d => ({ ...d, requests: dailyReq.find(r => r.day === d.day)?.n || 0 })),
    dailyRequestsOnly: dailyReq,
    pages: pages.map(p => ({ ...p, label: label(p.path) })),
    sources: Object.entries(sources).map(([name, visitors]) => ({ name, visitors })).sort((a, b) => b.visitors - a.visitors).slice(0, 8),
    devices, langs,
  });
}

/* ================= admin: team ================= */
const cleanWorlds = w => [...new Set((Array.isArray(w) ? w : []).filter(x => WORLDS.includes(x)))];
const cleanPerms = p => [...new Set((Array.isArray(p) ? p : []).filter(x => PERMS.includes(x)))];

// A hospital role replaces article access; an admin already has every role's screens.
function staffRoleInput(body, current = null) {
  if (body.staffRole === undefined) return current;
  if (body.staffRole === null || body.staffRole === '') return null;
  if (!STAFF_ROLES.includes(body.staffRole)) throw new HttpError(422, 'Choose a role from the list.');
  return body.staffRole;
}

// A doctor's sign-in is tied to one diary; no other role has one.
async function diaryInput(body, staffRole, current = null) {
  if (staffRole !== 'doctor') return null;
  if (body.diaryId === undefined) return current;
  if (!body.diaryId) return null;
  const d = await diaryById(int(body.diaryId) || 0);
  if (!d) throw new HttpError(422, 'Choose the doctor\'s diary from the list.');
  if (d.code === SHARED_DIARY) throw new HttpError(422, 'This diary is shared by the hospital. Give the doctor a diary of their own.');
  return d.id;
}

async function adminUsers(req) {
  await requireUser(req, { admin: true });
  const rows = await q(`SELECT * FROM users ORDER BY active DESC, role, lower(name)`);
  return json({ users: rows.map(publicUser) });
}

async function adminUserCreate(req) {
  const admin = await requireUser(req, { admin: true });
  const body = await readJson(req);
  const email = str(body.email, 200).toLowerCase();
  const name = str(body.name, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(422, 'Enter a valid email address.');
  if (name.length < 2) throw new HttpError(422, 'Enter their name.');
  const role = body.role === 'admin' ? 'admin' : 'editor';
  const staffRole = role === 'admin' ? null : staffRoleInput(body);
  const clinician = (role === 'admin' || !!staffRole) && body.clinician === true;
  const worlds = role === 'admin' ? ['mc', 'care'] : staffRole ? [] : cleanWorlds(body.worlds);
  if (!worlds.length && !staffRole) throw new HttpError(422, 'Give them access to Ob/Gyn, Blue, or both.');
  if (await one(`SELECT id FROM users WHERE email = $1`, [email])) throw new HttpError(409, 'Someone with this email already has an account.');
  const temp = tempPassword();
  const perms = cleanPerms(body.perms);
  const diaryId = await diaryInput(body, staffRole);
  const u = await one(
    `INSERT INTO users (email, name, password_hash, role, worlds, perms, staff_role, clinician, diary_id, must_change_password) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true) RETURNING *`,
    [email, name, await hashPassword(temp), role, worlds, perms, staffRole, clinician, diaryId],
  );
  await logAccess(admin, 'role set', `user ${u.id}`, `${u.name}: ${accessLabel(u)}`);
  await logActivity(admin, 'user added', null, null, name);
  return json({ user: publicUser(u), tempPassword: temp }, 201);
}

const accessLabel = u => (u.staff_role || u.role) + (u.clinician ? ', clinician' : '') + (u.diary_id ? `, diary ${u.diary_id}` : '');

async function adminUserUpdate(req, url, [id]) {
  const admin = await requireUser(req, { admin: true });
  const target = await one(`SELECT * FROM users WHERE id = $1`, [Number(id)]);
  if (!target) throw new HttpError(404, 'This account no longer exists.');
  const body = await readJson(req);
  const role = body.role === 'admin' ? 'admin' : body.role === 'editor' ? 'editor' : target.role;
  const active = typeof body.active === 'boolean' ? body.active : target.active;
  const staffRole = role === 'admin' ? null : staffRoleInput(body, target.staff_role);
  const clinician = (role === 'admin' || !!staffRole) && (typeof body.clinician === 'boolean' ? body.clinician : target.clinician);
  const worlds = role === 'admin' ? ['mc', 'care'] : staffRole ? [] : body.worlds ? cleanWorlds(body.worlds) : target.worlds;
  // Someone left without a role by an update can still be renamed, reset or switched off.
  if (role === 'editor' && !staffRole && !worlds.length && (body.worlds || target.staff_role)) throw new HttpError(422, 'Give them access to Ob/Gyn, Blue, or both.');
  if (target.role === 'admin' && (role !== 'admin' || !active)) {
    const others = await one(`SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND active AND id <> $1`, [target.id]);
    if (!others.n) throw new HttpError(409, 'There must always be at least one active admin. Make someone else an admin first.');
  }
  const name = str(body.name, 120) || target.name;
  let temp = null;
  const perms = body.perms ? cleanPerms(body.perms) : target.perms || [];
  const diaryId = await diaryInput(body, staffRole, target.diary_id);
  let sql = `UPDATE users SET name = $1, role = $2, worlds = $3, active = $4, perms = $5, staff_role = $6, clinician = $7, diary_id = $8`;
  const args = [name, role, worlds, active, perms, staffRole, clinician, diaryId];
  if (body.resetPassword) {
    temp = tempPassword();
    args.push(await hashPassword(temp));
    sql += `, password_hash = $${args.length}, must_change_password = true`;
  }
  // Any change to access or password signs them out everywhere.
  if (body.resetPassword || !active || role !== target.role || staffRole !== target.staff_role || clinician !== target.clinician || diaryId !== target.diary_id || String(worlds) !== String(target.worlds) || String(perms) !== String(target.perms || [])) sql += `, token_version = token_version + 1`;
  args.push(target.id);
  const u = await one(`${sql} WHERE id = $${args.length} RETURNING *`, args);
  if (accessLabel(u) !== accessLabel(target)) await logAccess(admin, 'role set', `user ${u.id}`, `${u.name}: ${accessLabel(target)} to ${accessLabel(u)}`);
  await logActivity(admin, body.resetPassword ? 'password reset' : 'user updated', null, null, name);
  return json({ user: publicUser(u), tempPassword: temp });
}

/* ================= routing ================= */
const ROUTES = [
  ['GET', /^posts$/, publicPosts],
  ['GET', /^posts\/([a-z0-9-]+)$/, publicPost],
  ['GET', /^labels$/, publicLabels],
  ['GET', /^health$/, health, { noSchema: true }],
  ['GET', /^share\/([a-z0-9-]+)$/, (req, url, [slug]) => sharePage(req, slug, url.searchParams.get('lang'))],
  ['GET', /^sitemap$/, req => sitemap(req)],
  ['GET', /^doctors$/, publicDoctors],
  ['POST', /^t$/, collect],
  ['GET', /^form-config$/, formConfig],
  ['GET', /^captcha$/, newCaptcha],
  ['POST', /^queries$/, submitQuery],
  ['POST', /^auth\/login$/, login],
  ['POST', /^auth\/logout$/, logout, { noSchema: true }],
  ['GET', /^auth\/me$/, me],
  ['POST', /^auth\/password$/, changePassword],
  ['GET', /^admin\/stats$/, adminStats],
  ['GET', /^admin\/posts$/, adminList],
  ['POST', /^admin\/posts$/, adminCreate],
  ['GET', /^admin\/posts\/(\d+)$/, adminGet],
  ['PUT', /^admin\/posts\/(\d+)$/, adminUpdate],
  ['DELETE', /^admin\/posts\/(\d+)$/, adminDelete],
  ['POST', /^admin\/posts\/(\d+)\/restore$/, adminRestore],
  ['POST', /^admin\/posts\/(\d+)\/duplicate$/, adminDuplicate],
  ['GET', /^admin\/posts\/(\d+)\/revisions$/, adminRevisions],
  ['GET', /^admin\/posts\/(\d+)\/revisions\/(\d+)$/, adminRevision],
  ['PUT', /^admin\/posts\/(\d+)\/translations\/(hi|pa)$/, adminSaveTranslation],
  ['POST', /^admin\/translate$/, adminTranslate],
  ['GET', /^admin\/insights$/, adminInsights],
  ['POST', /^admin\/suggest$/, adminSuggest],
  ['GET', /^admin\/labels$/, adminLabels],
  ['POST', /^admin\/labels$/, adminLabelCreate],
  ['PUT', /^admin\/labels\/(\d+)$/, adminLabelUpdate],
  ['DELETE', /^admin\/labels\/(\d+)$/, adminLabelDelete],
  ['POST', /^admin\/upload$/, adminUpload],
  ['GET', /^admin\/media$/, adminMedia],
  ['GET', /^admin\/queries$/, adminQueries],
  ['GET', /^admin\/queries\.csv$/, adminQueriesCsv],
  ['PUT', /^admin\/queries\/(\d+)$/, adminQueryUpdate],
  ['DELETE', /^admin\/queries\/(\d+)$/, adminQueryDelete],
  ['GET', /^admin\/doctors$/, adminDoctors],
  ['GET', /^admin\/doctor-options$/, adminDoctorOptions],
  ['POST', /^admin\/doctors$/, adminDoctorCreate],
  ['POST', /^admin\/doctors\/order$/, adminDoctorOrder],
  ['PUT', /^admin\/doctors\/(\d+)$/, adminDoctorUpdate],
  ['DELETE', /^admin\/doctors\/(\d+)$/, adminDoctorDelete],
  ['GET', /^admin\/users$/, adminUsers],
  ['POST', /^admin\/users$/, adminUserCreate],
  ['PUT', /^admin\/users\/(\d+)$/, adminUserUpdate],
  ...ACCESS_ROUTES,
  ...CONNECT_ROUTES,
  ...EMERGENCY_ROUTES,
  ...CHAT_ROUTES,
  ...CALLBACK_ROUTES,
  ...REPORT_ROUTES,
  ...BRIDGE_BOOKING_ROUTES,
  ...BOOKING_ROUTES,
  ...PAYMENT_ROUTES,
  ...WEBHOOK_ROUTES,
  ...CAREER_ROUTES,
  ...MEDIA_ROUTES,
];

export async function handle(request) {
  const url = new URL(request.url);
  const path = (url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
  url.searchParams.delete('__path');
  try {
    let methodMismatch = false;
    for (const [method, re, fn, opts = {}] of ROUTES) {
      const m = path.match(re);
      if (!m) continue;
      if (method !== request.method) { methodMismatch = true; continue; }
      if (!opts.noSchema) await ensureSchema();
      return await fn(request, url, m.slice(1));
    }
    throw new HttpError(methodMismatch ? 405 : 404, methodMismatch ? 'Method not allowed.' : 'Not found.');
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message, ...err.extra }, err.status);
    console.error('[florem api]', request.method, path, err);
    return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500);
  }
}

