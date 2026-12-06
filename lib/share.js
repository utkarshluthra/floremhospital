// /blog/<slug>: the site's page with that article's title, summary and cover
// in the link-preview tags, so WhatsApp, LinkedIn and Facebook show the
// article itself. The page then opens the article as usual.
// /sitemap.xml: home, library and every live article.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getBySlug, listPublished, toPublic } from './posts.js';
import { q } from './db.js';

const shells = {};
let seo = null;
async function seoPages() {
  if (seo) return seo;
  try { seo = JSON.parse(await readFile(join(process.cwd(), 'public', 'seo-pages.json'), 'utf8')); } catch { seo = { updated: '', pages: [] }; }
  return seo;
}

async function siteShell(origin, lang) {
  const key = lang || 'en';
  const hit = shells[key];
  if (hit && Date.now() - hit.at < 300_000) return hit.html;
  const rel = lang ? `${lang}/index.html` : 'index.html';
  let html;
  try {
    // Bundled with the function through "includeFiles" in vercel.json.
    html = await readFile(join(process.cwd(), 'public', rel), 'utf8');
  } catch {
    const res = await fetch(`${origin}/${rel}`);
    if (!res.ok) throw new Error(`${rel} ${res.status}`);
    html = await res.text();
  }
  shells[key] = { html, at: Date.now() };
  return html;
}

const escAttr = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function setMeta(html, attr, key, value) {
  const re = new RegExp(`(<meta\\s+${attr}="${key.replace(/[:.]/g, '\\$&')}"\\s+content=")[^"]*(")`, 'i');
  return re.test(html) ? html.replace(re, `$1${escAttr(value)}$2`) : html.replace('</head>', `<meta ${attr}="${key}" content="${escAttr(value)}">\n</head>`);
}

export async function sharePage(request, slug, langParam) {
  const url = new URL(request.url);
  const origin = url.origin;
  const lang = ['hi', 'pa'].includes(langParam) ? langParam : null;
  const row = await getBySlug(slug, lang);
  let html = await siteShell(origin, lang);
  const live = row && row.status === 'published' && new Date(row.published_at) <= new Date();

  if (live) {
    const p = toPublic(row, origin);
    const link = `${origin}${lang ? `/${lang}` : ''}/blog/${p.slug}`;
    const title = `${p.title} | Florem Hospital`;
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escAttr(title)}</title>`);
    html = setMeta(html, 'name', 'description', p.excerpt);
    for (const [k, v] of [['og:type', 'article'], ['og:title', p.title], ['og:description', p.excerpt], ['og:url', link],
      ['og:image', p.cover], ['og:image:secure_url', p.cover], ['og:image:alt', p.coverAlt || p.title]]) html = setMeta(html, 'property', k, v);
    for (const [k, v] of [['twitter:title', p.title], ['twitter:description', p.excerpt], ['twitter:image', p.cover]]) html = setMeta(html, 'name', k, v);
    // The cover's size isn't known here, so drop the fixed 1200x630 hints.
    html = html.replace(/<meta\s+property="og:image:(width|height)"[^>]*>\s*/gi, '');
    html = html.replace(/<link\s+rel="canonical"\s+href="[^"]*">/i, `<link rel="canonical" href="${escAttr(link)}">`);
    const ld = {
      '@context': 'https://schema.org', '@type': 'MedicalWebPage', headline: p.title, description: p.excerpt,
      image: p.cover, datePublished: p.publishedAt, dateModified: p.updatedAt, url: link,
      author: { '@type': 'Organization', name: p.author || 'Florem care team' },
      ...(p.reviewer ? { reviewedBy: { '@type': 'Person', name: p.reviewer } } : {}),
      publisher: { '@type': 'Hospital', name: 'Florem Hospital', url: origin + '/' },
      about: p.category?.name,
    };
    html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  }
  // Relative asset paths must resolve from the site root, not /blog/.
  html = html.replace(/<head([^>]*)>/i, `<head$1>\n<base href="/">`);
  return new Response(html, {
    status: live ? 200 : 404,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, s-maxage=300, stale-while-revalidate=86400' },
  });
}

export async function sitemap(request) {
  const origin = new URL(request.url).origin;
  const rows = await listPublished({ limit: 200 });
  const tr = await q(`SELECT t.lang, p.slug, t.updated_at FROM post_translations t JOIN posts p ON p.id = t.post_id
    WHERE t.status = 'published' AND p.status = 'published' AND p.deleted_at IS NULL AND p.published_at <= now()`);
  const seoList = await seoPages();
  const urls = [
    ...['', '/hi', '/pa'].map(l => `<url><loc>${origin}${l}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>`),
    `<url><loc>${origin}/careers</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`,
    ...seoList.pages.map(p => `<url><loc>${origin}${p}</loc><lastmod>${seoList.updated}</lastmod><priority>${p.startsWith('/services/') && p !== '/services/' ? '0.9' : '0.8'}</priority></url>`),
    ...rows.map(r => `<url><loc>${origin}/blog/${r.slug}</loc><lastmod>${new Date(r.updated_at).toISOString().slice(0, 10)}</lastmod></url>`),
    ...tr.map(t => `<url><loc>${origin}/${t.lang}/blog/${t.slug}</loc><lastmod>${new Date(t.updated_at).toISOString().slice(0, 10)}</lastmod></url>`),
  ];
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, s-maxage=3600' },
  });
}
