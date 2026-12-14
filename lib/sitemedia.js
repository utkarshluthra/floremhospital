// Website media: every photo and video on the public site can be replaced,
// hidden or reset from the admin, and the photo gallery can be edited.
// The list of places (slots) comes from public/site-media.json, written by the
// site build; changes are stored in the site_media table and applied in the
// browser on page load.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { q, one } from './db.js';
import { HttpError, json, readJson, str } from './http.js';
import { currentUser, requireUser } from './auth.js';
import { saveSiteFile, blobConnected, directVideoUpload } from './storage.js';

const KEY = /^[a-z0-9][a-z0-9-]{0,80}$/;
const okUrl = u => typeof u === 'string' && (/^https:\/\//.test(u) || /^\/(uploads|assets)\//.test(u)) && u.length < 600;
const editor = req => requireUser(req, { perm: 'media' });

let manifest = null, manifestAt = 0;
async function getManifest(origin) {
  if (manifest && Date.now() - manifestAt < 60_000) return manifest;
  try { manifest = JSON.parse(await readFile(join(process.cwd(), 'public', 'site-media.json'), 'utf8')); }
  catch { manifest = await (await fetch(`${origin}/site-media.json`)).json().catch(() => ({ slots: [], galleries: [] })); }
  manifestAt = Date.now();
  return manifest;
}

async function overrides() {
  const rows = await q(`SELECT key, kind, data, updated_at FROM site_media`);
  const slots = {}, galleries = {};
  for (const r of rows) {
    const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
    (r.kind === 'gallery' ? galleries : slots)[r.key] = { ...d, updatedAt: r.updated_at };
  }
  return { slots, galleries };
}

async function publicMedia() {
  return json(await overrides(), 200, { 'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=300' });
}

async function adminMedia(req, url) {
  await editor(req);
  return json({ manifest: await getManifest(url.origin), ...(await overrides()), directUpload: directVideoUpload(), storage: blobConnected() });
}

function cleanItem(b) {
  const kind = b.kind === 'video' ? 'video' : 'image';
  if (b.url !== undefined && b.url !== null && !okUrl(b.url)) throw new HttpError(422, 'That file address is not valid. Upload the file again.');
  if (b.poster && !okUrl(b.poster)) throw new HttpError(422, 'That cover image address is not valid.');
  return { kind, url: b.url || null, poster: b.poster || null, alt: str(b.alt, 200), caption: str(b.caption, 160), hidden: !!b.hidden };
}

async function saveSlot(req, url, [key]) {
  const u = await editor(req);
  if (!KEY.test(key)) throw new HttpError(400, 'Unknown place.');
  const m = await getManifest(url.origin);
  if (!m.slots.some(s => s.key === key)) throw new HttpError(404, 'This place is no longer on the website.');
  const d = cleanItem(await readJson(req));
  await q(`INSERT INTO site_media (key, kind, data, updated_by) VALUES ($1, 'slot', $2, $3)
           ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()`, [key, JSON.stringify(d), u.id]);
  return json({ ok: true, slot: d });
}

async function resetSlot(req, url, [key]) {
  await editor(req);
  await q(`DELETE FROM site_media WHERE key = $1 AND kind = 'slot'`, [key]);
  return json({ ok: true });
}

async function saveGallery(req, url, [key]) {
  const u = await editor(req);
  const m = await getManifest(url.origin);
  if (!m.galleries.some(g => g.key === key)) throw new HttpError(404, 'This gallery is no longer on the website.');
  const body = await readJson(req);
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 40).map(cleanItem).filter(i => i.url);
  await q(`INSERT INTO site_media (key, kind, data, updated_by) VALUES ($1, 'gallery', $2, $3)
           ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()`, ['gallery:' + key, JSON.stringify({ items }), u.id]);
  return json({ ok: true, items });
}

async function resetGallery(req, url, [key]) {
  await editor(req);
  await q(`DELETE FROM site_media WHERE key = $1`, ['gallery:' + key]);
  return json({ ok: true });
}

// Photos (compressed in the browser) and, on the local dev server, videos.
async function upload(req, url) {
  await editor(req);
  const buf = Buffer.from(await req.arrayBuffer());
  return json({ url: await saveSiteFile(buf, { name: url.searchParams.get('name') || 'file' }) }, 201);
}

// Large videos upload from the browser straight to Vercel Blob; this hands out
// a short-lived upload token to signed-in media editors only.
async function blobToken(req) {
  const u = await currentUser(req);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) throw new HttpError(403, 'Blocked for security.');
  if (!u) throw new HttpError(401, 'Please sign in again.');
  if (!(u.role === 'admin' || (u.perms || []).includes('media'))) throw new HttpError(403, 'Your account cannot change website photos and videos. Ask an admin to give you access.');
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new HttpError(503, 'Video upload is not switched on yet. In Vercel, open Storage, then the Blob store, and connect it to this project with a read-write token (BLOB_READ_WRITE_TOKEN), then redeploy.');
  }
  const body = await readJson(req, 20_000);
  if (body?.type !== 'blob.generate-client-token') throw new HttpError(400, 'Unexpected upload request.');
  const { handleUpload } = await import('@vercel/blob/client');
  try {
    const result = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async pathname => {
        if (!/^site\/videos\/[a-z0-9-]+\.(mp4|mov|webm)$/.test(pathname)) throw new HttpError(422, 'That video name is not allowed. Rename the file using letters and numbers, then try again.');
        return { allowedContentTypes: ['video/mp4', 'video/quicktime', 'video/webm'], maximumSizeInBytes: 200 * 1024 * 1024, addRandomSuffix: true, cacheControlMaxAge: 31536000 };
      },
    });
    return json(result);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error('[florem blob-token]', err);
    throw new HttpError(502, `Video storage refused the upload: ${String(err?.message || err).slice(0, 200)}`);
  }
}

export const MEDIA_ROUTES = [
  ['GET', /^site-media$/, publicMedia],
  ['GET', /^admin\/site-media$/, adminMedia],
  ['PUT', /^admin\/site-media\/slot\/([a-z0-9-]+)$/, saveSlot],
  ['DELETE', /^admin\/site-media\/slot\/([a-z0-9-]+)$/, resetSlot],
  ['PUT', /^admin\/site-media\/gallery\/([a-z0-9-]+)$/, saveGallery],
  ['DELETE', /^admin\/site-media\/gallery\/([a-z0-9-]+)$/, resetGallery],
  ['POST', /^admin\/site-media\/upload$/, upload],
  ['POST', /^admin\/site-media\/blob-token$/, blobToken],
];
