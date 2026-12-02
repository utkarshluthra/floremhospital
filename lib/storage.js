// Image storage. Production uses a public Vercel Blob store connected to the
// project under Storage (Vercel sets BLOB_READ_WRITE_TOKEN, or BLOB_STORE_ID
// for stores that sign in with OIDC). The local dev server uses a folder.
import { put } from '@vercel/blob';
import { randomBytes } from 'node:crypto';
import { HttpError } from './http.js';

export const MAX_UPLOAD = 4 * 1024 * 1024; // Vercel functions accept bodies up to 4.5 MB

const SIGNATURES = [
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ['image/gif', b => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46],
  ['image/webp', b => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP'],
  ['image/avif', b => b.toString('ascii', 4, 12).startsWith('ftypavi')],
];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' };

/** Check the bytes really are an image and return its type. */
export function sniffImage(buf) {
  const hit = SIGNATURES.find(([, test]) => buf.length > 12 && test(buf));
  if (!hit) throw new HttpError(415, 'That file is not a JPG, PNG, WebP, GIF or AVIF image.');
  return hit[0];
}

export async function saveImage(buf, { world, name = 'image' }) {
  if (buf.length > MAX_UPLOAD) throw new HttpError(413, 'Images must be under 4 MB after compression.');
  const type = sniffImage(buf);
  const base = String(name).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';
  const d = new Date();
  const path = `blog/${world}/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${base}-${randomBytes(4).toString('hex')}.${EXT[type]}`;

  if (globalThis.__FLOREM_DEV_STORAGE__) return globalThis.__FLOREM_DEV_STORAGE__(path, buf, type);
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    throw new HttpError(503, 'Image storage is not connected. In Vercel, open Storage, add a Blob store to this project, then redeploy.');
  }
  try {
    const blob = await put(path, buf, { access: 'public', contentType: type, addRandomSuffix: false, cacheControlMaxAge: 31536000 });
    return blob.url;
  } catch (err) {
    console.error('[florem blob]', err);
    const msg = /private/i.test(String(err?.message)) ? 'The connected Blob store is private. Create a store with Public access for article images, connect it, then redeploy.'
      : 'The image could not be saved to storage. Try again; if it keeps failing, check the Blob store under Storage in Vercel.';
    throw new HttpError(502, msg);
  }
}
