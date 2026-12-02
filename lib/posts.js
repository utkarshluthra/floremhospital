// Post queries, shaping for the public site and the admin, and validation.
import { q, one } from './db.js';
import { HttpError, str, WORLDS } from './http.js';
import { cleanBody, readMinutes, wordCount, slugify, SLUG_RE } from './content.js';
import { assertWorld } from './auth.js';

const SELECT = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug,
    ad.name AS author_doctor_name, ad.role AS author_doctor_role, ad.photo_url AS author_doctor_photo,
    COALESCE((SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'slug', l.slug) ORDER BY l.name)
              FROM labels l WHERE l.id = ANY(p.label_ids)), '[]'::json) AS labels,
    ub.name AS updated_by_name, cb.name AS created_by_name
  FROM posts p
  LEFT JOIN labels c ON c.id = p.category_id
  LEFT JOIN users ub ON ub.id = p.updated_by
  LEFT JOIN users cb ON cb.id = p.created_by
  LEFT JOIN doctors ad ON ad.id = p.author_doctor_id`;

// Same as SELECT, plus the published translation for one language, if any.
const selectLang = lang => SELECT.replace('FROM posts p', `, tr.title AS tr_title, tr.excerpt AS tr_excerpt, tr.body AS tr_body, tr.read_minutes AS tr_read
  FROM posts p LEFT JOIN post_translations tr ON tr.post_id = p.id AND tr.lang = '${lang === 'pa' ? 'pa' : 'hi'}' AND tr.status = 'published'`);
export const LANGS = ['hi', 'pa'];

const iso = d => (d ? new Date(d).toISOString() : null);
const abs = (url, origin) => (url && url.startsWith('/') ? origin + url : url);

export function toPublic(r, origin, withBody = false) {
  const tr = !!r.tr_title;
  const out = {
    slug: r.slug, world: r.world, title: tr ? r.tr_title : r.title, excerpt: tr ? r.tr_excerpt : r.excerpt,
    translated: tr,
    cover: abs(r.cover_url, origin), thumb: abs(r.thumb_url || r.cover_url, origin), coverAlt: r.cover_alt,
    category: r.category_name ? { name: r.category_name, slug: r.category_slug } : null,
    labels: (r.labels || []).map(({ name, slug }) => ({ name, slug })),
    author: r.author_doctor_name || r.author, authorRole: r.author_doctor_name ? r.author_doctor_role : '',
    authorPhoto: r.author_doctor_photo ? abs(r.author_doctor_photo, origin) : null,
    reviewer: r.reviewer, readMinutes: tr ? r.tr_read : r.read_minutes, featured: r.featured,
    publishedAt: iso(r.published_at), updatedAt: iso(r.updated_at),
  };
  if (withBody) out.body = tr ? r.tr_body : r.body;
  return out;
}

export function toAdmin(r) {
  const now = Date.now();
  return {
    id: r.id, slug: r.slug, world: r.world, status: r.status,
    state: r.deleted_at ? 'trash' : r.status === 'draft' ? 'draft' : new Date(r.published_at).getTime() > now ? 'scheduled' : 'published',
    title: r.title, excerpt: r.excerpt, body: r.body,
    coverUrl: r.cover_url, thumbUrl: r.thumb_url, coverAlt: r.cover_alt,
    categoryId: r.category_id, categoryName: r.category_name, labelIds: r.label_ids || [], labels: r.labels || [],
    author: r.author, authorDoctorId: r.author_doctor_id, authorDoctorName: r.author_doctor_name || '',
    reviewer: r.reviewer, readMinutes: r.read_minutes, featured: r.featured,
    publishedAt: iso(r.published_at), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), deletedAt: iso(r.deleted_at),
    updatedByName: r.updated_by_name, createdByName: r.created_by_name,
  };
}

/* ---------- reads ---------- */
export async function listPublished({ world, label, limit = 100, lang = null }) {
  const where = [`p.deleted_at IS NULL`, `p.status = 'published'`, `p.published_at <= now()`];
  const args = [];
  if (WORLDS.includes(world)) { args.push(world); where.push(`p.world = $${args.length}`); }
  if (label) {
    args.push(label);
    where.push(`(c.slug = $${args.length} OR EXISTS (SELECT 1 FROM labels l WHERE l.id = ANY(p.label_ids) AND l.slug = $${args.length}))`);
  }
  args.push(Math.min(Number(limit) || 100, 200));
  return q(`${LANGS.includes(lang) ? selectLang(lang) : SELECT} WHERE ${where.join(' AND ')} ORDER BY p.published_at DESC LIMIT $${args.length}`, args);
}

export const getBySlug = (slug, lang = null) => one(`${LANGS.includes(lang) ? selectLang(lang) : SELECT} WHERE p.slug = $1 AND p.deleted_at IS NULL`, [slug]);
export const getById = id => one(`${SELECT} WHERE p.id = $1`, [id]);

export async function listAdmin({ world, state = 'all', search = '', labelId = null }) {
  const args = [world];
  const where = [`p.world = $1`];
  if (state === 'trash') where.push(`p.deleted_at IS NOT NULL`);
  else {
    where.push(`p.deleted_at IS NULL`);
    if (state === 'draft') where.push(`p.status = 'draft'`);
    if (state === 'published') where.push(`p.status = 'published' AND p.published_at <= now()`);
    if (state === 'scheduled') where.push(`p.status = 'published' AND p.published_at > now()`);
  }
  if (search) { args.push(`%${search}%`); where.push(`(p.title ILIKE $${args.length} OR p.excerpt ILIKE $${args.length})`); }
  if (labelId) { args.push(labelId); where.push(`(p.category_id = $${args.length} OR $${args.length} = ANY(p.label_ids))`); }
  const rows = await q(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(p.deleted_at, p.updated_at) DESC LIMIT 300`, args);
  return rows.map(r => { const a = toAdmin(r); delete a.body; return a; });
}

/* ---------- writes ---------- */
async function uniqueSlug(base, selfId = 0) {
  let slug = base || `article-${Date.now().toString(36)}`;
  for (let i = 2; i < 200; i++) {
    const hit = await one(`SELECT id FROM posts WHERE slug = $1 AND id <> $2`, [slug, selfId]);
    if (!hit) return slug;
    slug = `${base}-${i}`;
  }
  throw new HttpError(409, 'Could not find a free web address for this article. Change the title or address.');
}

function publishProblems(p) {
  const out = [];
  if (p.title.length < 8) out.push({ field: 'title', message: 'Add a title of at least 8 characters.' });
  if (p.excerpt.length < 30) out.push({ field: 'excerpt', message: 'Add a one-line summary of at least 30 characters. It shows on cards and in link previews.' });
  if (!p.cover_url) out.push({ field: 'cover', message: 'Add a cover image.' });
  else if (p.cover_alt.length < 4) out.push({ field: 'coverAlt', message: 'Describe the cover image for people using screen readers.' });
  if (!p.category_id) out.push({ field: 'category', message: 'Choose a category.' });
  if (wordCount(p.body) < 80) out.push({ field: 'body', message: 'The article needs at least 80 words before it can go live.' });
  if (!p.author_doctor_id) out.push({ field: 'author', message: 'Choose the doctor who wrote this article.' });
  return out;
}

/**
 * Create or update a post from editor input. `existing` is the current row
 * for updates. Returns the saved admin-shaped post.
 */
export async function savePost(input, user, existing = null) {
  const world = WORLDS.includes(input.world) ? input.world : existing?.world;
  if (!world) throw new HttpError(400, 'Choose Ob/Gyn or Blue for this article.');
  assertWorld(user, world);
  if (existing) assertWorld(user, existing.world);

  if (existing && input.expectedUpdatedAt && iso(existing.updated_at) !== input.expectedUpdatedAt) {
    throw new HttpError(409, `${existing.updated_by_name || 'Someone'} saved this article after you opened it. Copy your changes, reload, and apply them again.`, { code: 'conflict' });
  }

  const p = {
    title: str(input.title, 200),
    excerpt: str(input.excerpt, 300),
    body: cleanBody(input.body ?? existing?.body ?? ''),
    cover_url: str(input.coverUrl, 1000) || null,
    thumb_url: str(input.thumbUrl, 1000) || null,
    cover_alt: str(input.coverAlt, 300),
    author: existing?.author || 'Florem care team',
    reviewer: str(input.reviewer, 160),
    featured: !!input.featured,
    status: input.status === 'published' ? 'published' : 'draft',
  };

  // Labels must belong to this workspace. Moving an article between
  // workspaces drops labels from the old one.
  const allowed = await q(`SELECT id, kind FROM labels WHERE world = $1`, [world]);
  const cats = new Set(allowed.filter(l => l.kind === 'category').map(l => l.id));
  const tags = new Set(allowed.filter(l => l.kind === 'tag').map(l => l.id));
  p.category_id = cats.has(Number(input.categoryId)) ? Number(input.categoryId) : null;
  p.label_ids = [...new Set((Array.isArray(input.labelIds) ? input.labelIds : []).map(Number).filter(i => tags.has(i)))].slice(0, 12);

  // "Written by" must be one of the doctors on the Doctors list.
  const authorId = Number(input.authorDoctorId) || null;
  const doc = authorId ? await one(`SELECT id, name FROM doctors WHERE id = $1`, [authorId]) : null;
  if (authorId && !doc) throw new HttpError(422, 'That doctor is no longer on the Doctors list. Choose another.', { problems: [{ field: 'author', message: 'Choose a doctor from the list.' }] });
  p.author_doctor_id = doc?.id ?? null;
  if (doc) p.author = doc.name;

  const wantSlug = str(input.slug, 90).toLowerCase();
  if (wantSlug && !SLUG_RE.test(wantSlug)) throw new HttpError(422, 'The web address can only use lowercase letters, numbers and hyphens.', { problems: [{ field: 'slug', message: 'Use lowercase letters, numbers and hyphens only.' }] });
  p.slug = await uniqueSlug(wantSlug || slugify(p.title) || existing?.slug, existing?.id || 0);

  if (p.status === 'published') {
    const problems = publishProblems(p);
    if (problems.length) throw new HttpError(422, 'A few things are needed before this article can go live.', { problems });
  }
  const when = input.publishedAt ? new Date(input.publishedAt) : null;
  p.published_at = when && !isNaN(when) ? when.toISOString()
    : p.status === 'published' ? (existing?.published_at ? iso(existing.published_at) : new Date().toISOString())
    : existing?.published_at ? iso(existing.published_at) : null;
  p.read_minutes = readMinutes(p.body);

  const cols = ['slug', 'world', 'status', 'title', 'excerpt', 'body', 'cover_url', 'thumb_url', 'cover_alt', 'category_id', 'label_ids',
    'author', 'author_doctor_id', 'reviewer', 'read_minutes', 'featured', 'published_at'];
  const vals = [p.slug, world, p.status, p.title, p.excerpt, p.body, p.cover_url, p.thumb_url, p.cover_alt, p.category_id, p.label_ids,
    p.author, p.author_doctor_id, p.reviewer, p.read_minutes, p.featured, p.published_at];

  let id;
  if (existing) {
    const sets = cols.map((c, i) => `${c} = $${i + 1}`).join(', ');
    await q(`UPDATE posts SET ${sets}, updated_at = now(), updated_by = $${cols.length + 1} WHERE id = $${cols.length + 2}`, [...vals, user.id, existing.id]);
    id = existing.id;
  } else {
    const r = await one(
      `INSERT INTO posts (${cols.join(', ')}, created_by, updated_by) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}, $${cols.length + 1}, $${cols.length + 1}) RETURNING id`,
      [...vals, user.id],
    );
    id = r.id;
  }

  const action = !existing ? (p.status === 'published' ? 'published' : 'created')
    : existing.status !== p.status ? (p.status === 'published' ? 'published' : 'unpublished')
    : existing.world !== world ? 'moved' : 'updated';
  await logActivity(user, action, id, world, p.title);
  await saveRevision(id, 'en', action, { ...p, world }, user);
  return toAdmin(await getById(id));
}

/* ---------- version history ---------- */
const KEEP_REVISIONS = 80;
export async function saveRevision(postId, lang, action, p, user) {
  await q(`INSERT INTO post_revisions (post_id, lang, action, status, title, excerpt, body, cover_url, cover_alt, category_id, label_ids, author_doctor_id, saved_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
    [postId, lang, action, p.status, p.title, p.excerpt, p.body, p.cover_url ?? null, p.cover_alt ?? '', p.category_id ?? null, p.label_ids ?? [], p.author_doctor_id ?? null, user?.id ?? null]);
  await q(`DELETE FROM post_revisions WHERE post_id = $1 AND lang = $2 AND id NOT IN
           (SELECT id FROM post_revisions WHERE post_id = $1 AND lang = $2 ORDER BY id DESC LIMIT ${KEEP_REVISIONS})`, [postId, lang]);
}

export async function listRevisions(post, lang) {
  let rows = await q(`SELECT r.id, r.action, r.status, r.title, r.saved_at, length(r.body) AS size, u.name AS saved_by_name
                      FROM post_revisions r LEFT JOIN users u ON u.id = r.saved_by WHERE r.post_id = $1 AND r.lang = $2 ORDER BY r.id DESC`, [post.id, lang]);
  if (!rows.length && lang === 'en') {
    // Articles from before version history: keep their current text as the first version.
    await q(`INSERT INTO post_revisions (post_id, lang, action, status, title, excerpt, body, cover_url, cover_alt, category_id, label_ids, author_doctor_id, saved_at)
             SELECT id, 'en', 'original', status, title, excerpt, body, cover_url, cover_alt, category_id, label_ids, author_doctor_id, updated_at FROM posts WHERE id = $1`, [post.id]);
    return listRevisions(post, lang);
  }
  return rows;
}

/* ---------- Hindi and Punjabi versions ---------- */
export async function getTranslations(postId) {
  const rows = await q(`SELECT t.*, u.name AS updated_by_name FROM post_translations t LEFT JOIN users u ON u.id = t.updated_by WHERE t.post_id = $1`, [postId]);
  return Object.fromEntries(rows.map(t => [t.lang, { lang: t.lang, status: t.status, title: t.title, excerpt: t.excerpt, body: t.body, updatedAt: iso(t.updated_at), updatedByName: t.updated_by_name || '' }]));
}

export async function saveTranslation(post, lang, input, user) {
  if (!LANGS.includes(lang)) throw new HttpError(400, 'Choose Hindi or Punjabi.');
  assertWorld(user, post.world);
  const cur = await one(`SELECT * FROM post_translations WHERE post_id = $1 AND lang = $2`, [post.id, lang]);
  if (cur && input.expectedUpdatedAt && iso(cur.updated_at) !== input.expectedUpdatedAt) {
    throw new HttpError(409, 'Someone else saved this translation after you opened it. Copy your changes, reload, and apply them again.', { code: 'conflict' });
  }
  const t = { title: str(input.title, 200), excerpt: str(input.excerpt, 300), body: cleanBody(input.body ?? ''), status: input.status === 'published' ? 'published' : 'draft' };
  if (t.status === 'published') {
    const problems = [];
    if (t.title.length < 4) problems.push({ field: 'title', message: 'Add the translated title.' });
    if (t.excerpt.length < 15) problems.push({ field: 'excerpt', message: 'Add the translated summary.' });
    if (wordCount(t.body) < 60) problems.push({ field: 'body', message: 'Add the translated article text.' });
    if (problems.length) throw new HttpError(422, 'A few things are needed before this translation can go live.', { problems });
  }
  await q(`INSERT INTO post_translations (post_id, lang, status, title, excerpt, body, read_minutes, updated_by, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8, now())
           ON CONFLICT (post_id, lang) DO UPDATE SET status = EXCLUDED.status, title = EXCLUDED.title, excerpt = EXCLUDED.excerpt, body = EXCLUDED.body,
             read_minutes = EXCLUDED.read_minutes, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [post.id, lang, t.status, t.title, t.excerpt, t.body, readMinutes(t.body), user.id]);
  const action = !cur ? (t.status === 'published' ? 'published' : 'created') : cur.status !== t.status ? (t.status === 'published' ? 'published' : 'unpublished') : 'updated';
  await saveRevision(post.id, lang, action, { ...t, cover_url: post.cover_url, cover_alt: post.cover_alt, category_id: post.category_id, label_ids: post.label_ids, author_doctor_id: post.author_doctor_id }, user);
  await logActivity(user, `${action} ${lang === 'hi' ? 'Hindi' : 'Punjabi'}`, post.id, post.world, t.title || post.title);
  return (await getTranslations(post.id))[lang];
}

export async function logActivity(user, action, postId, world, detail = '') {
  await q(`INSERT INTO activity (user_id, action, post_id, world, detail) VALUES ($1,$2,$3,$4,$5)`, [user?.id ?? null, action, postId, world, String(detail).slice(0, 200)]);
}
