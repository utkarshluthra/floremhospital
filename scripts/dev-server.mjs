// Local stand-in for Vercel: serves public/, applies the same rewrites as
// vercel.json, runs api/router.js, keeps data in an on-disk Postgres (PGlite)
// and saves uploaded images to .devdata/uploads.
//
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=changeme123 npm run dev
//
// DEV_DB_MEMORY=1 forgets everything when stopped; with it, DEV_DEMO=1 adds made-up staff and diaries.
//
// If DATABASE_URL / BLOB_READ_WRITE_TOKEN are set (e.g. from `vercel env pull`),
// the real Neon database and Blob store are used instead.
import http from 'node:http';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { join, extname, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const DATA = join(ROOT, '.devdata');
const PORT = Number(process.env.PORT || 3000);

if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) {
  const { PGlite } = await import('@electric-sql/pglite');
  await mkdir(DATA, { recursive: true });
  const pg = process.env.DEV_DB_MEMORY ? new PGlite() : new PGlite(join(DATA, 'pg'));
  globalThis.__FLOREM_DEV_DB__ = { query: async (text, params = []) => (await pg.query(text, params)).rows };
  console.log('Database: local PGlite in .devdata/pg');
}
if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
  globalThis.__FLOREM_DEV_STORAGE__ = async (path, buf) => {
    const file = join(DATA, 'uploads', path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, buf);
    return `/uploads/${path}`;
  };
  console.log('Images: saved to .devdata/uploads');
}

if (process.env.DEV_DEMO) {
  if (!globalThis.__FLOREM_DEV_DB__ || !process.env.DEV_DB_MEMORY || process.env.VERCEL_ENV) throw new Error('DEV_DEMO needs the in-memory database: set DEV_DB_MEMORY=1 and leave DATABASE_URL unset.');
  await (await import('./demo-data.mjs')).addDemoData();
}
const { handle } = await import('../api/router.js');
// Apply the same response headers as vercel.json (security headers, admin CSP).
const VJSON = JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8'));
const HEADER_RULES = (VJSON.headers || []).map(h => ({ re: new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*') + '$'), headers: h.headers }));
const RULES = kind => (VJSON[kind] || []).map(r => ({ ...compile(r.source), ...r }));
const REWRITES = RULES('rewrites'), REDIRECTS = RULES('redirects');
const extraHeaders = path => Object.fromEntries(HEADER_RULES.filter(r => r.re.test(path)).flatMap(r => r.headers.map(h => [h.key.toLowerCase(), h.value])));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json',
};

async function tryFile(base, rel) {
  const p = normalize(join(base, rel));
  if (!p.startsWith(base)) return null;
  try {
    const s = await stat(p);
    if (s.isDirectory()) return tryFile(base, join(rel, 'index.html'));
    return { body: await readFile(p), type: TYPES[extname(p)] || 'application/octet-stream' };
  } catch { return null; }
}

// Rewrites and redirects are read from vercel.json, so local routing matches production.
function compile(source) {
  const keys = [];
  const re = source.replace(/[.]/g, '\\.').replace(/:(\w+)\*/g, (_, k) => { keys.push(k); return '(.*)'; }).replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  return { re: new RegExp(`^${re}$`), keys };
}
const fill = (dest, keys, m) => keys.reduce((d, k, i) => d.replaceAll(`:${k}*`, m[i + 1]).replaceAll(`:${k}`, m[i + 1]), dest);
function matchRule(rules, pathname) {
  for (const r of rules) { const m = pathname.match(r.re); if (m) return { ...r, target: fill(r.destination, r.keys, m) }; }
  return null;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.startsWith('/uploads/')) {
      const f = await tryFile(join(DATA, 'uploads'), pathname.slice(9));
      if (f) { res.writeHead(200, { 'content-type': f.type, 'cache-control': 'public, max-age=3600' }); return res.end(f.body); }
    }
    // Filesystem first, like Vercel.
    const f = pathname.startsWith('/api/') ? null : await tryFile(PUBLIC, pathname);
    if (f) { res.writeHead(200, { ...extraHeaders(pathname), 'content-type': f.type }); return res.end(f.body); }
    const red = matchRule(REDIRECTS, pathname);
    if (red) { res.writeHead(red.permanent ? 308 : 307, { location: red.target }); return res.end(); }
    const rw = matchRule(REWRITES, pathname);
    const r = rw?.target;
    if (r && !r.startsWith('/api/')) {
      const g = await tryFile(PUBLIC, r);
      if (g) { res.writeHead(200, { ...extraHeaders(pathname), 'content-type': g.type }); return res.end(g.body); }
    }
    if (r && r.startsWith('/api/router')) {
      const dest = new URL(r, url.origin);
      dest.searchParams.forEach((v, k) => url.searchParams.set(k, v));
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
      headers.set('x-forwarded-for', req.socket.remoteAddress || '127.0.0.1');
      const request = new Request(url, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const response = await handle(request);
      const out = {};
      response.headers.forEach((v, k) => { out[k] = v; });
      res.writeHead(response.status, out);
      return res.end(Buffer.from(await response.arrayBuffer()));
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
  } catch (e) {
    console.error(e);
    res.writeHead(500); res.end('Dev server error');
  }
}).listen(PORT, () => console.log(`Florem site running at http://localhost:${PORT}  (admin: /admin)`));
