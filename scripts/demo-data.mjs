// Made-up staff and diaries for trying the staff screens locally. dev-server.mjs runs this for DEV_DEMO=1, and only
// with the in-memory database. The password is new at every start and shown only in the start-up output.
import { ensureSchema } from '../lib/migrate.js';
import { q, one } from '../lib/db.js';
import { hashPassword, tempPassword, STAFF_ROLES } from '../lib/auth.js';

const hours = (from, to, mode) => [0, 1, 2, 3, 4, 5, 6].map(day => ({ day, from, to, mode }));

export async function addDemoData() {
  await ensureSchema();
  const diary = (code, name, minutes, videoFee, visitFee, h) => one(`INSERT INTO diaries (code, name, slot_minutes, offers_video, video_fee, visit_fee, hours) VALUES ($1, $2, $3, true, $4, $5, $6) RETURNING id`, [code, name, minutes, videoFee, visitFee, JSON.stringify(h)]);
  await diary('FLRM', 'Florem Hospital', 30, 500, 300, [...hours('10:00', '14:00', 'both'), ...hours('16:00', '19:00', 'both')]);
  const own = await diary('DEMO', 'Dr. Demo Kaur', 20, 400, 350, hours('11:00', '15:00', 'both'));
  const password = tempPassword(), hash = await hashPassword(password);
  const people = STAFF_ROLES.map(role => [role, role === 'doctor' ? 'Dr. Demo Kaur' : `Demo ${role.replace('_', ' ')}`, role === 'doctor' ? own.id : null]);
  for (const [role, name, diaryId] of people) {
    await q(`INSERT INTO users (email, name, password_hash, role, worlds, staff_role, clinician, diary_id) VALUES ($1, $2, $3, 'editor', '{}', $4, $5, $6)`,
      [`${role}@example.com`, name, hash, role, ['nurse', 'doctor', 'clinical_lead'].includes(role), diaryId]);
  }
  console.log(`Demo sign-ins, all with the password ${password}\n${people.map(([role, name]) => `  ${`${role}@example.com`.padEnd(28)}${name}`).join('\n')}`);
}
