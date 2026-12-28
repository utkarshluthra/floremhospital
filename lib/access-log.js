// Who opened or acted on which patient case, admins included. Ids only, never patient details.
import { q } from './db.js';
import { json, int } from './http.js';
import { requireUser, connectRole } from './auth.js';

export const logAccess = (user, action, item = '', detail = '') =>
  q(`INSERT INTO access_log (user_id, user_name, role, action, item, detail) VALUES ($1,$2,$3,$4,$5,$6)`,
    [user.id, user.name, connectRole(user) || user.role, action, item, detail]);

async function list(req, url) {
  await requireUser(req, { admin: true });
  const before = int(url.searchParams.get('before')) || null;
  const rows = await q(`SELECT id, user_name, role, action, item, detail, at FROM access_log
    WHERE $1::bigint IS NULL OR id < $1 ORDER BY id DESC LIMIT 100`, [before]);
  return json({ entries: rows.map(r => ({ id: Number(r.id), userName: r.user_name, role: r.role, action: r.action, item: r.item, detail: r.detail, at: r.at })) });
}

export const ACCESS_ROUTES = [['GET', /^admin\/access-log$/, list]];
