// One function serves the whole API. vercel.json rewrites /api/*, /blog/*
// and /sitemap.xml here, passing the original path as ?__path=.
import { HttpError, json, readJson, str, int, WORLDS } from '../lib/http.js';
import { q, one } from '../lib/db.js';
import { ensureSchema } from '../lib/migrate.js';
import {
  currentUser, requireUser, assertWorld, canSee, publicUser, hashPassword, verifyPassword, passwordProblem,
  makeSession, sessionCookie, clearSessionCookie, checkThrottle, recordAttempt, tempPassword,
} from '../lib/auth.js';
import { listPublished, getBySlug, getById, listAdmin, savePost, toPublic, toAdmin, logActivity } from '../lib/posts.js';
import { saveImage, MAX_UPLOAD } from '../lib/storage.js';
import { suggestFromKeywords, suggestWithClaude } from '../lib/suggest.js';
import { slugify } from '../lib/content.js';
import { sharePage, sitemap } from '../lib/share.js';


const PUBLIC_CACHE = { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' };
const worldParam = (url, required = true) => {
  const w = url.searchParams.get('world');
  if (WORLDS.includes(w)) return w;
  if (required) throw new HttpError(400, 'Say which workspace: world=mc (Ob/Gyn) or world=care (Blue).');
  return null;
};

/* ================= public ================= */
async function publicPosts(req, url) {
  const rows = await listPublished({ world: worldParam(url, false), label: url.searchParams.get('label'), limit: url.searchParams.get('limit') });
  return json({ posts: rows.map(r => toPublic(r, url.origin)) }, 200, PUBLIC_CACHE);
}

async function publicPost(req, url, [slug]) {
  const row = await getBySlug(slug);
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

async function health() {
  const out = {
    database: !!(process.env.DATABASE_URL || process.env.POSTGRES_URL || globalThis.__FLOREM_DEV_DB__),
    imageStorage: !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID || globalThis.__FLOREM_DEV_STORAGE__),
    sessionSecret: (process.env.SESSION_SECRET || '').length >= 32 || !process.env.VERCEL_ENV,
    aiLabels: !!process.env.ANTHROPIC_API_KEY,
  };
  try { await ensureSchema(); await one('SELECT 1'); out.databaseReachable = true; } catch (e) { out.databaseReachable = false; out.databaseError = e.message; }
  return json({ ok: out.database && out.databaseReachable && out.imageStorage && out.sessionSecret, ...out });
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
  const u = await requireUser(req);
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
  return json({ stats, activity });
}

async function adminGet(req, url, [id]) {
  const u = await requireUser(req);
  const row = await getById(Number(id));
  if (!row) throw new HttpError(404, 'This article no longer exists.');
  assertWorld(u, row.world);
  return json({ post: toAdmin(row) });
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
  const world = worldParam(url);
  const u = await requireUser(req, { world });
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

/* ================= admin: team ================= */
const cleanWorlds = w => [...new Set((Array.isArray(w) ? w : []).filter(x => WORLDS.includes(x)))];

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
  const worlds = role === 'admin' ? ['mc', 'care'] : cleanWorlds(body.worlds);
  if (!worlds.length) throw new HttpError(422, 'Give them access to Ob/Gyn, Blue, or both.');
  if (await one(`SELECT id FROM users WHERE email = $1`, [email])) throw new HttpError(409, 'Someone with this email already has an account.');
  const temp = tempPassword();
  const u = await one(
    `INSERT INTO users (email, name, password_hash, role, worlds, must_change_password) VALUES ($1,$2,$3,$4,$5,true) RETURNING *`,
    [email, name, await hashPassword(temp), role, worlds],
  );
  await logActivity(admin, 'user added', null, null, name);
  return json({ user: publicUser(u), tempPassword: temp }, 201);
}

async function adminUserUpdate(req, url, [id]) {
  const admin = await requireUser(req, { admin: true });
  const target = await one(`SELECT * FROM users WHERE id = $1`, [Number(id)]);
  if (!target) throw new HttpError(404, 'This account no longer exists.');
  const body = await readJson(req);
  const role = body.role === 'admin' ? 'admin' : body.role === 'editor' ? 'editor' : target.role;
  const active = typeof body.active === 'boolean' ? body.active : target.active;
  const worlds = role === 'admin' ? ['mc', 'care'] : body.worlds ? cleanWorlds(body.worlds) : target.worlds;
  if (role === 'editor' && !worlds.length) throw new HttpError(422, 'Give them access to Ob/Gyn, Blue, or both.');
  if (target.role === 'admin' && (role !== 'admin' || !active)) {
    const others = await one(`SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND active AND id <> $1`, [target.id]);
    if (!others.n) throw new HttpError(409, 'There must always be at least one active admin. Make someone else an admin first.');
  }
  const name = str(body.name, 120) || target.name;
  let temp = null;
  let sql = `UPDATE users SET name = $1, role = $2, worlds = $3, active = $4`;
  const args = [name, role, worlds, active];
  if (body.resetPassword) {
    temp = tempPassword();
    args.push(await hashPassword(temp));
    sql += `, password_hash = $${args.length}, must_change_password = true`;
  }
  // Any change to access or password signs them out everywhere.
  if (body.resetPassword || !active || role !== target.role || String(worlds) !== String(target.worlds)) sql += `, token_version = token_version + 1`;
  args.push(target.id);
  const u = await one(`${sql} WHERE id = $${args.length} RETURNING *`, args);
  await logActivity(admin, body.resetPassword ? 'password reset' : 'user updated', null, null, name);
  return json({ user: publicUser(u), tempPassword: temp });
}

/* ================= routing ================= */
const ROUTES = [
  ['GET', /^posts$/, publicPosts],
  ['GET', /^posts\/([a-z0-9-]+)$/, publicPost],
  ['GET', /^labels$/, publicLabels],
  ['GET', /^health$/, health, { noSchema: true }],
  ['GET', /^share\/([a-z0-9-]+)$/, (req, url, [slug]) => sharePage(req, slug)],
  ['GET', /^sitemap$/, req => sitemap(req)],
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
  ['POST', /^admin\/suggest$/, adminSuggest],
  ['GET', /^admin\/labels$/, adminLabels],
  ['POST', /^admin\/labels$/, adminLabelCreate],
  ['PUT', /^admin\/labels\/(\d+)$/, adminLabelUpdate],
  ['DELETE', /^admin\/labels\/(\d+)$/, adminLabelDelete],
  ['POST', /^admin\/upload$/, adminUpload],
  ['GET', /^admin\/media$/, adminMedia],
  ['GET', /^admin\/users$/, adminUsers],
  ['POST', /^admin\/users$/, adminUserCreate],
  ['PUT', /^admin\/users\/(\d+)$/, adminUserUpdate],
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

export default { fetch: handle };
