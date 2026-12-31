// Made-up staff and diaries for trying the staff screens locally. dev-server.mjs runs this for DEV_DEMO=1, and only
// with the in-memory database. The password is new at every start and shown only in the start-up output.
import { ensureSchema } from '../lib/migrate.js';
import { q, one } from '../lib/db.js';
import { hashPassword, tempPassword, STAFF_ROLES } from '../lib/auth.js';

const EVERY = [0, 1, 2, 3, 4, 5, 6];
const hours = (days, from, to, mode) => days.map(day => ({ day, from, to, mode }));

export async function addDemoData() {
  await ensureSchema();
  const diary = (code, name, about, minutes, visitFee, videoFee, h) => one(`INSERT INTO diaries (code, name, about, slot_minutes, visit_fee, offers_video, video_fee, hours) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [code, name, about, minutes, visitFee, videoFee !== null, videoFee, JSON.stringify(h)]);
  await diary('FLRM', 'Florem Hospital', '', 30, 300, 500, [...hours(EVERY, '10:00', '14:00', 'both'), ...hours(EVERY, '16:00', '19:00', 'both')]);
  const own = await diary('DEMO', 'Dr. Demo Kaur', 'High-risk pregnancy', 30, 350, 400, [...hours(EVERY, '11:00', '14:00', 'both'), ...hours([1, 3, 5], '17:00', '18:30', 'video')]);
  await diary('DEMO2', 'Dr. Demo Sharma', 'Pregnancy care and normal delivery', 20, 300, null, hours([1, 2, 3, 4, 5, 6], '09:00', '12:00', 'visit'));
  await diary('DEMO3', 'Dr. Demo Gill', 'Fertility and planning a pregnancy', 30, 500, null, [...hours([2, 4], '15:00', '18:00', 'visit'), ...hours([0, 6], '10:00', '13:00', 'visit')]);
  await diary('DEMO4', 'Dr. Demo Bedi', 'General gynaecology: periods, PCOS, menopause', 20, 300, null, hours([1, 2, 3, 4, 5], '16:00', '19:00', 'visit'));
  const password = tempPassword(), hash = await hashPassword(password);
  const people = STAFF_ROLES.map(role => [role, role === 'doctor' ? 'Dr. Demo Kaur' : `Demo ${role.replace('_', ' ')}`, role === 'doctor' ? own.id : null]);
  for (const [role, name, diaryId] of people) {
    await q(`INSERT INTO users (email, name, password_hash, role, worlds, staff_role, clinician, diary_id) VALUES ($1, $2, $3, 'editor', '{}', $4, $5, $6)`,
      [`${role}@example.com`, name, hash, role, ['doctor', 'clinical_lead'].includes(role), diaryId]);
  }
  console.log(`Demo sign-ins, all with the password ${password}\n${people.map(([role, name]) => `  ${`${role}@example.com`.padEnd(28)}${name}`).join('\n')}`);
}
