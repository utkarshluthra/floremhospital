// Article HTML cleaning, slugs and reading time.
import sanitizeHtml from 'sanitize-html';

const OPTIONS = {
  allowedTags: ['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'u', 'a', 'br', 'hr',
    'blockquote', 'figure', 'figcaption', 'img', 'div', 'span', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sup', 'sub'],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    '*': ['class'],
    td: ['colspan', 'rowspan'], th: ['colspan', 'rowspan'],
  },
  // Only the classes the site's article styles know about survive.
  allowedClasses: { p: ['lead'], div: ['callout'], figure: ['wide'], span: ['hl'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  transformTags: {
    h1: 'h2',
    a: (tag, attribs) => {
      const out = { ...attribs };
      if (out.target === '_blank') out.rel = 'noopener noreferrer';
      else delete out.target;
      return { tagName: 'a', attribs: out };
    },
    img: (tag, attribs) => ({ tagName: 'img', attribs: { ...attribs, loading: 'lazy' } }),
  },
  exclusiveFilter: frame => (frame.tag === 'p' || frame.tag === 'span') && !frame.text.trim() && !frame.mediaChildren?.length,
};

export function cleanBody(html) {
  if (typeof html !== 'string') return '';
  return sanitizeHtml(html.slice(0, 400_000), OPTIONS).replace(/(<p>\s*<\/p>)+/g, '').trim();
}

export function plainText(html) {
  return sanitizeHtml(String(html || ''), { allowedTags: [], allowedAttributes: {} })
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

export const wordCount = html => (plainText(html).match(/\S+/g) || []).length;
export const readMinutes = html => Math.max(1, Math.round(wordCount(html) / 200));

export function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
