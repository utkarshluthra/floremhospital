// Local stand-in for Vercel: serves public/, applies the same rewrites as
// vercel.json, runs api/router.js, keeps data in an on-disk Postgres (PGlite)
// and saves uploaded images to .devdata/uploads.
//
//   ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=changeme123 npm run dev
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

const { handle } = await import('../api/router.js');
// Apply the same response headers as vercel.json (security headers, admin CSP).
const VJSON = JSON.parse(await readFile(join(ROOT, 'vercel.json'), 'utf8'));
const HEADER_RULES = (VJSON.headers || []).map(h => ({ re: new RegExp('^' + h.source.replace(/\(\.\*\)/g, '.*') + '$'), headers: h.headers }));
const extraHeaders = path => Object.fromEntries(HEADER_RULES.filter(r => r.re.test(path)).flatMap(r => r.headers.map(h => [h.key.toLowerCase(), h.value])));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml',
  '.woff2': 'font/woff2',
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

function rewrite(pathname) {
  let m;
  if ((m = pathname.match(/^\/api\/(.*)$/))) return `api:${m[1]}`;
  if ((m = pathname.match(/^\/blog\/([^/]+)$/))) return `api:share/${m[1]}`;
  if (pathname === '/sitemap.xml') return 'api:sitemap';
  if (pathname === '/admin') return '/admin/index.html';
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
    const r = rewrite(pathname);
    if (r && r.startsWith('/')) {
      const g = await tryFile(PUBLIC, r);
      if (g) { res.writeHead(200, { ...extraHeaders(pathname), 'content-type': g.type }); return res.end(g.body); }
    }
    if (r && r.startsWith('api:')) {
      url.searchParams.set('__path', r.slice(4));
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
