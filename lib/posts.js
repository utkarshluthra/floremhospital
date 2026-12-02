// Post queries, shaping for the public site and the admin, and validation.
import { q, one } from './db.js';
import { HttpError, str, WORLDS } from './http.js';
import { cleanBody, readMinutes, wordCount, slugify, SLUG_RE } from './content.js';
import { assertWorld } from './auth.js';

const SELECT = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug,
    COALESCE((SELECT json_agg(json_build_object('id', l.id, 'name', l.name, 'slug', l.slug) ORDER BY l.name)
              FROM labels l WHERE l.id = ANY(p.label_ids)), '[]'::json) AS labels,
    ub.name AS updated_by_name, cb.name AS created_by_name
  FROM posts p
  LEFT JOIN labels c ON c.id = p.category_id
  LEFT JOIN users ub ON ub.id = p.updated_by
  LEFT JOIN users cb ON cb.id = p.created_by`;

const iso = d => (d ? new Date(d).toISOString() : null);
const abs = (url, origin) => (url && url.startsWith('/') ? origin + url : url);

export function toPublic(r, origin, withBody = false) {
  const out = {
    slug: r.slug, world: r.world, title: r.title, excerpt: r.excerpt,
    cover: abs(r.cover_url, origin), thumb: abs(r.thumb_url || r.cover_url, origin), coverAlt: r.cover_alt,
    category: r.category_name ? { name: r.category_name, slug: r.category_slug } : null,
    labels: (r.labels || []).map(({ name, slug }) => ({ name, slug })),
    author: r.author, reviewer: r.reviewer, readMinutes: r.read_minutes, featured: r.featured,
    publishedAt: iso(r.published_at), updatedAt: iso(r.updated_at),
  };
  if (withBody) out.body = r.body;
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
    author: r.author, reviewer: r.reviewer, readMinutes: r.read_minutes, featured: r.featured,
    publishedAt: iso(r.published_at), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at), deletedAt: iso(r.deleted_at),
    updatedByName: r.updated_by_name, createdByName: r.created_by_name,
  };
}

/* ---------- reads ---------- */
export async function listPublished({ world, label, limit = 100 }) {
  const where = [`p.deleted_at IS NULL`, `p.status = 'published'`, `p.published_at <= now()`];
  const args = [];
  if (WORLDS.includes(world)) { args.push(world); where.push(`p.world = $${args.length}`); }
  if (label) {
    args.push(label);
    where.push(`(c.slug = $${args.length} OR EXISTS (SELECT 1 FROM labels l WHERE l.id = ANY(p.label_ids) AND l.slug = $${args.length}))`);
  }
  args.push(Math.min(Number(limit) || 100, 200));
  return q(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY p.published_at DESC LIMIT $${args.length}`, args);
}

export const getBySlug = slug => one(`${SELECT} WHERE p.slug = $1 AND p.deleted_at IS NULL`, [slug]);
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
    author: str(input.author, 120) || 'Florem care team',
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
    'author', 'reviewer', 'read_minutes', 'featured', 'published_at'];
  const vals = [p.slug, world, p.status, p.title, p.excerpt, p.body, p.cover_url, p.thumb_url, p.cover_alt, p.category_id, p.label_ids,
    p.author, p.reviewer, p.read_minutes, p.featured, p.published_at];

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
  return toAdmin(await getById(id));
}

export async function logActivity(user, action, postId, world, detail = '') {
  await q(`INSERT INTO activity (user_id, action, post_id, world, detail) VALUES ($1,$2,$3,$4,$5)`, [user?.id ?? null, action, postId, world, String(detail).slice(0, 200)]);
}
