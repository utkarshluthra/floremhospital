// Database access. In production this is Neon Postgres over HTTP (connected
// through the Vercel Marketplace, which sets DATABASE_URL). The local dev
// server injects an in-process Postgres (PGlite) through globalThis instead.
import { neon } from '@neondatabase/serverless';
import { HttpError } from './http.js';

let client = null;

function connect() {
  if (client) return client;
  if (globalThis.__FLOREM_DEV_DB__) return (client = globalThis.__FLOREM_DEV_DB__);
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) {
    throw new HttpError(503, 'No database is connected. In Vercel, open Storage, add a Neon Postgres database to this project, then redeploy.');
  }
  const sql = neon(url);
  client = { query: (text, params = []) => sql.query(text, params) };
  return client;
}

/** Run one parameterised statement and return its rows. */
export const q = (text, params = []) => connect().query(text, params);

/** Run a statement and return the first row, or null. */
export const one = async (text, params = []) => (await q(text, params))[0] || null;
