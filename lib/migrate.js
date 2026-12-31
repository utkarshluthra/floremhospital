// Creates the tables on first use, loads starter labels and the existing
// articles, and creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD.
// Safe to run on every cold start: each step checks before it acts.
import { q, one } from './db.js';
import { hashPassword } from './auth.js';
import { slugify, readMinutes } from './content.js';
import { suggestFromKeywords } from './suggest.js';
import SEED_POSTS from './seed-posts.js';

const VERSION = 12;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id serial PRIMARY KEY,
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'editor' CHECK (role IN ('admin','editor')),
    worlds text[] NOT NULL DEFAULT '{mc,care}',
    active boolean NOT NULL DEFAULT true,
    token_version int NOT NULL DEFAULT 1,
    must_change_password boolean NOT NULL DEFAULT false,
    last_login_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS labels (
    id serial PRIMARY KEY,
    world text NOT NULL CHECK (world IN ('mc','care')),
    kind text NOT NULL DEFAULT 'tag' CHECK (kind IN ('category','tag')),
    name text NOT NULL,
    slug text NOT NULL,
    keywords text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (world, slug)
  )`,
  `CREATE TABLE IF NOT EXISTS posts (
    id serial PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    world text NOT NULL CHECK (world IN ('mc','care')),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
    title text NOT NULL DEFAULT '',
    excerpt text NOT NULL DEFAULT '',
    body text NOT NULL DEFAULT '',
    cover_url text,
    thumb_url text,
    cover_alt text NOT NULL DEFAULT '',
    category_id int REFERENCES labels(id) ON DELETE SET NULL,
    label_ids int[] NOT NULL DEFAULT '{}',
    author text NOT NULL DEFAULT 'Florem care team',
    reviewer text NOT NULL DEFAULT '',
    read_minutes int NOT NULL DEFAULT 3,
    featured boolean NOT NULL DEFAULT false,
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    created_by int REFERENCES users(id) ON DELETE SET NULL,
    updated_by int REFERENCES users(id) ON DELETE SET NULL,
    deleted_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS posts_live ON posts (world, status, published_at DESC) WHERE deleted_at IS NULL`,
  `CREATE TABLE IF NOT EXISTS media (
    id serial PRIMARY KEY,
    url text NOT NULL,
    thumb_url text,
    width int, height int, bytes int,
    world text,
    uploaded_by int REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    id bigserial PRIMARY KEY, key text NOT NULL, ok boolean NOT NULL, at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS login_attempts_key ON login_attempts (key, at)`,
  // v2: front desk (call-back requests), doctors, per-user permissions
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS perms text[] NOT NULL DEFAULT '{}'`,
  `CREATE TABLE IF NOT EXISTS doctors (
    id serial PRIMARY KEY,
    name text NOT NULL,
    role text NOT NULL DEFAULT '',
    qualifications text NOT NULL DEFAULT '',
    bio text NOT NULL DEFAULT '',
    timings text NOT NULL DEFAULT '',
    photo_url text,
    world text NOT NULL DEFAULT 'all' CHECK (world IN ('mc','care','all')),
    sort_order int NOT NULL DEFAULT 100,
    visible boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS queries (
    id serial PRIMARY KEY,
    name text NOT NULL,
    phone text NOT NULL,
    need text NOT NULL DEFAULT '',
    doctor_id int REFERENCES doctors(id) ON DELETE SET NULL,
    doctor_name text NOT NULL DEFAULT '',
    call_time text NOT NULL DEFAULT 'any',
    message text NOT NULL DEFAULT '',
    consent boolean NOT NULL DEFAULT false,
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','called','booked','no_answer','closed')),
    notes text NOT NULL DEFAULT '',
    source text NOT NULL DEFAULT '',
    ip_hash text NOT NULL DEFAULT '',
    handled_by int REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS queries_status ON queries (status, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS queries_ip ON queries (ip_hash, created_at)`,
  `CREATE TABLE IF NOT EXISTS captcha_used (nonce text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now())`,
  // v3: article authors from the doctors list, version history, translations, analytics
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS author_doctor_id int REFERENCES doctors(id) ON DELETE SET NULL`,
  `CREATE TABLE IF NOT EXISTS post_revisions (
    id bigserial PRIMARY KEY,
    post_id int NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    lang text NOT NULL DEFAULT 'en',
    action text NOT NULL DEFAULT 'saved',
    status text NOT NULL DEFAULT 'draft',
    title text NOT NULL DEFAULT '',
    excerpt text NOT NULL DEFAULT '',
    body text NOT NULL DEFAULT '',
    cover_url text,
    cover_alt text NOT NULL DEFAULT '',
    category_id int,
    label_ids int[] NOT NULL DEFAULT '{}',
    author_doctor_id int,
    saved_by int REFERENCES users(id) ON DELETE SET NULL,
    saved_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS post_revisions_post ON post_revisions (post_id, lang, id DESC)`,
  `CREATE TABLE IF NOT EXISTS post_translations (
    post_id int NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    lang text NOT NULL CHECK (lang IN ('hi','pa')),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
    title text NOT NULL DEFAULT '',
    excerpt text NOT NULL DEFAULT '',
    body text NOT NULL DEFAULT '',
    read_minutes int NOT NULL DEFAULT 3,
    updated_by int REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, lang)
  )`,
  `CREATE TABLE IF NOT EXISTS hits (
    id bigserial PRIMARY KEY,
    at timestamptz NOT NULL DEFAULT now(),
    visitor text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('view','event')),
    path text NOT NULL DEFAULT '',
    name text NOT NULL DEFAULT '',
    ref text NOT NULL DEFAULT '',
    device text NOT NULL DEFAULT '',
    lang text NOT NULL DEFAULT 'en'
  )`,
  `CREATE INDEX IF NOT EXISTS hits_at ON hits (at)`,
  // v5: website photos and videos
  `CREATE TABLE IF NOT EXISTS site_media (
    key text PRIMARY KEY,
    kind text NOT NULL DEFAULT 'slot' CHECK (kind IN ('slot','gallery')),
    data text NOT NULL DEFAULT '{}',
    updated_by int REFERENCES users(id) ON DELETE SET NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  // v4: careers and hiring
  `CREATE TABLE IF NOT EXISTS jobs (
    id serial PRIMARY KEY,
    title text NOT NULL,
    department text NOT NULL DEFAULT '',
    job_type text NOT NULL DEFAULT 'Full time',
    location text NOT NULL DEFAULT 'Amritsar',
    experience text NOT NULL DEFAULT '',
    openings int NOT NULL DEFAULT 1,
    summary text NOT NULL DEFAULT '',
    requirements text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paused','closed')),
    sort int NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS applications (
    id serial PRIMARY KEY,
    job_id int REFERENCES jobs(id) ON DELETE SET NULL,
    role_text text NOT NULL DEFAULT '',
    department text NOT NULL DEFAULT '',
    name text NOT NULL,
    email text NOT NULL,
    phone text NOT NULL,
    city text NOT NULL DEFAULT '',
    qualification text NOT NULL DEFAULT '',
    registration text NOT NULL DEFAULT '',
    experience_years numeric(4,1),
    current_org text NOT NULL DEFAULT '',
    notice text NOT NULL DEFAULT '',
    expected_ctc text NOT NULL DEFAULT '',
    linkedin text NOT NULL DEFAULT '',
    cover text NOT NULL DEFAULT '',
    resume_name text NOT NULL DEFAULT '',
    resume_type text NOT NULL DEFAULT '',
    resume_bytes int NOT NULL DEFAULT 0,
    resume_b64 text,
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','screening','shortlisted','interview','offer','hired','rejected','on_hold')),
    rating int NOT NULL DEFAULT 0,
    assigned_to int REFERENCES users(id) ON DELETE SET NULL,
    interview_at timestamptz,
    source text NOT NULL DEFAULT 'website',
    ip text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    deleted_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS applications_list ON applications (status, created_at DESC) WHERE deleted_at IS NULL`,
  `CREATE TABLE IF NOT EXISTS application_events (
    id bigserial PRIMARY KEY,
    application_id int NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
    user_id int REFERENCES users(id) ON DELETE SET NULL,
    kind text NOT NULL DEFAULT 'note',
    body text NOT NULL DEFAULT '',
    at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS activity (
    id bigserial PRIMARY KEY,
    user_id int REFERENCES users(id) ON DELETE SET NULL,
    action text NOT NULL,
    post_id int,
    world text,
    detail text NOT NULL DEFAULT '',
    at timestamptz NOT NULL DEFAULT now()
  )`,
  // v6: hospital staff roles, and who opened which patient case (ids only, never patient details)
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_role text CHECK (staff_role IN ('nurse','front_desk','on_call','doctor','clinical_lead'))`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS clinician boolean NOT NULL DEFAULT false`,
  `CREATE TABLE IF NOT EXISTS access_log (
    id bigserial PRIMARY KEY,
    user_id int REFERENCES users(id) ON DELETE SET NULL,
    user_name text NOT NULL,
    role text NOT NULL,
    action text NOT NULL,
    item text NOT NULL DEFAULT '',
    detail text NOT NULL DEFAULT '',
    at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS access_log_user ON access_log (user_id, action, item, at)`,
  // v7: the appointment calendar
  `CREATE TABLE IF NOT EXISTS diaries (
    id serial PRIMARY KEY,
    code text NOT NULL UNIQUE,
    name text NOT NULL,
    slot_minutes int NOT NULL CHECK (slot_minutes BETWEEN 5 AND 240),
    offers_video boolean NOT NULL DEFAULT false,
    video_fee int,
    hours text NOT NULL DEFAULT '[]',
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS diary_days_off (diary_id int NOT NULL REFERENCES diaries(id), day date NOT NULL, PRIMARY KEY (diary_id, day))`,
  // bookings_no_overlap: two active bookings in one diary can never overlap, whoever writes them.
  `CREATE TABLE IF NOT EXISTS bookings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    diary_id int NOT NULL REFERENCES diaries(id),
    mode text NOT NULL CHECK (mode IN ('visit','video')),
    start_at timestamptz NOT NULL,
    end_at timestamptz NOT NULL CHECK (end_at > start_at),
    phone text NOT NULL,
    name text NOT NULL,
    age int,
    status text NOT NULL CHECK (status IN ('held','booked','attended','no_show','cancelled')),
    source text NOT NULL CHECK (source IN ('whatsapp','phone','walk_in')),
    note text NOT NULL DEFAULT '',
    hold_until timestamptz,
    fee int,
    paid_at timestamptz,
    refund int,
    refunded_at timestamptz,
    cancelled_by text,
    created_by int REFERENCES users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'held' OR hold_until IS NOT NULL),
    CONSTRAINT bookings_no_overlap EXCLUDE USING gist (int4range(diary_id, diary_id, '[]') WITH &&, tstzrange(start_at, end_at) WITH &&) WHERE (status <> 'cancelled')
  )`,
  `CREATE INDEX IF NOT EXISTS bookings_start ON bookings (start_at)`,
  `CREATE INDEX IF NOT EXISTS bookings_phone ON bookings (phone)`,
  // v8: booking changes Connect has to hear about
  `CREATE TABLE IF NOT EXISTS connect_outbox (
    id bigserial PRIMARY KEY,
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    event text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz
  )`,
  `CREATE INDEX IF NOT EXISTS connect_outbox_unsent ON connect_outbox (id) WHERE sent_at IS NULL`,
  // v9: a visit can be paid by link (paid_at) or at the desk (desk_paid_at)
  `ALTER TABLE diaries ADD COLUMN IF NOT EXISTS visit_fee int`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS desk_paid_at timestamptz`,
  // v10: desk money that has to be given back by hand after a cancellation
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS desk_refund_due boolean NOT NULL DEFAULT false`,
  `ALTER TABLE bookings ADD COLUMN IF NOT EXISTS desk_refunded_at timestamptz`,
  // v11: one line about the doctor, for women choosing one in the chat
  `ALTER TABLE diaries ADD COLUMN IF NOT EXISTS about text NOT NULL DEFAULT ''`,
  // A doctor's sign-in belongs to one diary.
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS diary_id int REFERENCES diaries(id)`,
  // v12: the nurse role is gone. Its people are signed out with no access at all until an admin gives them a role.
  // The log keeps what they had, so an admin can see it.
  `WITH had AS (SELECT id, name, perms FROM users WHERE staff_role = 'nurse'),
    gone AS (UPDATE users SET staff_role = NULL, clinician = false, diary_id = NULL, worlds = '{}', perms = '{}', token_version = token_version + 1 WHERE staff_role = 'nurse' RETURNING id)
    INSERT INTO access_log (user_name, role, action, item, detail)
    SELECT 'Website update', 'system', 'role set', 'user ' || id, name || ': nurse to no role' || CASE WHEN perms = '{}' THEN '' ELSE ', had also ' || array_to_string(perms, ', ') END FROM had JOIN gone USING (id)`,
  `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_staff_role_check, ADD CONSTRAINT users_staff_role_check CHECK (staff_role IN ('front_desk','on_call','doctor','clinical_lead'))`,
];

// Starter labels. Keywords drive the "Suggest labels" button and can be
// edited in the admin under Labels.
const LABELS = {
  mc: {
    category: {
      Obstetrics: 'pregnancy, pregnant, trimester, antenatal, labour, labor, delivery, contractions, caesarean, c-section, due date, scan, baby movements',
      Gynaecology: 'period, periods, menstrual, pcos, pcod, ovary, ovaries, uterus, fibroid, fibroids, menopause, cervical, pap smear, vaginal, hormones',
      Neonatology: 'newborn, nicu, premature, preterm, jaundice, neonatal, birth weight, incubator',
      Paediatrics: 'child, children, fever, vaccination, vaccine, toddler, kids, paediatric, pediatric, infant',
    },
    tag: {
      Pregnancy: 'pregnancy, pregnant, trimester, expecting, antenatal',
      'Labour and delivery': 'labour, labor, delivery, contractions, caesarean, c-section, birth plan, normal delivery',
      'Warning signs': 'danger sign, danger signs, warning, bleeding, immediately, urgent, red flag, emergency',
      'Newborn care': 'newborn, cord, nappy, diaper, swaddle, first weeks, jaundice',
      Breastfeeding: 'breastfeed, breastfeeding, latch, milk supply, colostrum, feeding',
      Fertility: 'fertility, conceive, conceiving, ivf, ovulation, trying for a baby, infertility',
      "Women's health": 'period, periods, pcos, pcod, menopause, fibroid, pap smear, cervical',
      'Child health': 'fever, vaccination, vaccine, cough, diarrhoea, growth, temperature',
      Nutrition: 'diet, iron, folic acid, nutrition, eat, food, calcium',
    },
  },
  care: {
    category: {
      'Critical care': 'icu, intensive care, ventilator, critical, sepsis, monitor, life support',
      Surgery: 'surgery, laparoscopic, keyhole, operation, surgeon, stitches, gallbladder, hernia, appendix',
      'Kidney care': 'kidney, kidneys, dialysis, creatinine, urine, nephrology, renal, kidney stone',
      'Pain medicine': 'pain, back pain, nerve, nerve block, sciatica, arthritis, joint pain, migraine, injection',
    },
    tag: {
      'Family guide': 'family, families, visiting, loved one, caregiver, relatives',
      ICU: 'icu, ventilator, intensive care',
      'Keyhole surgery': 'keyhole, laparoscopic, laparoscopy',
      Recovery: 'recovery, recover, after surgery, discharge, healing, rest',
      Dialysis: 'dialysis',
      'Kidney stones': 'kidney stone, kidney stones, stones',
      'Back and neck pain': 'back pain, neck pain, spine, sciatica, slipped disc',
      'Joint pain': 'knee, joint, joints, arthritis, shoulder',
      Emergency: 'emergency, urgent, immediately, call 108, casualty',
      Anaesthesia: 'anaesthesia, anesthesia, anaesthetist, anaesthesiologist, sedation',
    },
  },
};

let ready = null;
/** Ensure tables exist. Memoised per function instance. */
export function ensureSchema() {
  return (ready ??= run().catch(err => { ready = null; throw err; }));
}

async function run() {
  await q(`CREATE TABLE IF NOT EXISTS meta (key text PRIMARY KEY, value text NOT NULL)`);
  const v = await one(`SELECT value FROM meta WHERE key = 'schema_version'`);
  if (!v || Number(v.value) < VERSION) {
    for (const stmt of SCHEMA) await q(stmt);
    await q(`INSERT INTO meta (key, value) VALUES ('schema_version', $1)
             ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [String(VERSION)]);
  }
  // Only one instance gets to seed, even if several start at once.
  const claim = await q(`INSERT INTO meta (key, value) VALUES ('seeded', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [new Date().toISOString()]);
  if (claim.length) await seed();
  const docClaim = await q(`INSERT INTO meta (key, value) VALUES ('seeded_doctors', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [new Date().toISOString()]);
  if (docClaim.length) await seedDoctors();
  const jobsClaim = await q(`INSERT INTO meta (key, value) VALUES ('jobs_seeded', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [new Date().toISOString()]);
  if (jobsClaim.length) await seedJobs();
  const panelClaim = await q(`INSERT INTO meta (key, value) VALUES ('doctors_panel_2026_12', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [new Date().toISOString()]);
  if (panelClaim.length) await updatePanel();
  const nicuClaim = await q(`INSERT INTO meta (key, value) VALUES ('nicu_level_iii_2026_12', $1) ON CONFLICT (key) DO NOTHING RETURNING key`, [new Date().toISOString()]);
  if (nicuClaim.length) await nicuLevelIII();
  await bootstrapAdmin();
}

// Example openings so the careers page is not empty on day one. Florem's HR
// edits, pauses or closes them under Hiring > Openings.
const STARTER_JOBS = [
  ['Staff Nurse (GNM / B.Sc Nursing)', 'Nursing', 'Full time', '0–3 years', 4, 'Bedside care across wards, labour room and ICU, on rotating shifts.', 'GNM or B.Sc Nursing; registered with the Punjab Nurses Registration Council.'],
  ['NICU Staff Nurse', 'Neonatology', 'Full time', '1+ years in NICU', 2, 'Care for newborns in our Level III NICU: monitoring, feeds, phototherapy and family support.', 'GNM or B.Sc Nursing with NICU experience; NRP training preferred.'],
  ['Resident Medical Officer (MBBS)', 'Critical care', 'Full time', '0–2 years', 2, 'Round-the-clock cover for emergency, ICU and wards with our consultants.', 'MBBS with valid registration; ACLS preferred.'],
  ['Front Office Executive', 'Patient services', 'Full time', '1+ years', 1, 'Welcome patients, register visits, handle appointments and insurance desks.', 'Graduate; good Punjabi, Hindi and English; comfortable with computers.'],
];
async function seedJobs() {
  for (const [i, [title, department, job_type, experience, openings, summary, requirements]] of STARTER_JOBS.entries()) {
    await q(`INSERT INTO jobs (title, department, job_type, experience, openings, summary, requirements, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [title, department, job_type, experience, openings, summary, requirements, i]);
  }
}

async function seed() {
  const labelRows = [];
  for (const world of ['mc', 'care']) {
    for (const kind of ['category', 'tag']) {
      for (const [name, keywords] of Object.entries(LABELS[world][kind])) {
        const r = await one(
          `INSERT INTO labels (world, kind, name, slug, keywords) VALUES ($1,$2,$3,$4,$5)
           ON CONFLICT (world, slug) DO UPDATE SET name = EXCLUDED.name RETURNING id, world, kind, name, keywords`,
          [world, kind, name, slugify(name), keywords],
        );
        labelRows.push(r);
      }
    }
  }
  const existing = await one(`SELECT count(*)::int AS n FROM posts`);
  if (existing.n > 0) return;
  for (const p of SEED_POSTS) {
    const worldLabels = labelRows.filter(l => l.world === p.world);
    const cat = worldLabels.find(l => l.kind === 'category' && l.name === p.category);
    const tags = suggestFromKeywords(worldLabels, { title: p.title, excerpt: p.excerpt, body: p.body }).tags.map(t => t.id);
    await q(
      `INSERT INTO posts (slug, world, status, title, excerpt, body, cover_url, thumb_url, cover_alt, category_id, label_ids,
                          read_minutes, published_at, created_at, updated_at)
       VALUES ($1,$2,'published',$3,$4,$5,$6,$6,$7,$8,$9,$10,$11::timestamptz,$11::timestamptz,$11::timestamptz)
       ON CONFLICT (slug) DO NOTHING`,
      [p.slug, p.world, p.title, p.excerpt, p.body, p.cover, p.title, cat?.id ?? null, tags, p.read || readMinutes(p.body), `${p.date}T09:00:00+05:30`],
    );
  }
}

// The four doctors on the redesigned site. Edit them under Doctors in the admin.
const SEED_DOCTORS = [
  { name: 'Dr. Ritu Singh Josan', role: 'Paediatrician and Neonatologist', world: 'mc', photo: '/assets/img/a94660_cd0e6023bfa84059be57a17739e4e937.webp',
    bio: 'Co-founder. Over a decade caring for newborns, including premature and very low birth weight babies.' },
  { name: 'Dr. Gurpreet Singh Josan', role: 'Critical Care and Pain Medicine', qualifications: 'MD Anaesthesiology', world: 'care', photo: '/assets/img/a94660_35f24534ba944995acb718074da76419.webp',
    bio: 'Co-founder and Managing Director. MD Anaesthesiology, with over a decade in intensive care and pain management.' },
  { name: 'Dr. Swarnima Singh', role: 'Obstetrics and Gynaecology', world: 'mc', bio: 'Pregnancy care, high-risk pregnancies, deliveries and women\'s health.' },
  { name: 'Dr. Roopsi Saluja', role: 'Obstetrics and Gynaecology', world: 'mc', bio: 'Antenatal care, laparoscopic gynaecology and fertility consultations.' },
];

async function seedDoctors() {
  const n = await one(`SELECT count(*)::int AS n FROM doctors`);
  if (n.n > 0) return;
  let order = 10;
  for (const d of SEED_DOCTORS) {
    await q(`INSERT INTO doctors (name, role, qualifications, bio, photo_url, world, sort_order) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [d.name, d.role, d.qualifications || '', d.bio, d.photo || null, d.world, order]);
    order += 10;
  }
}

// December 2026 panel of doctors (from Florem's PANEL OF DOCTORS list). Runs once:
// fills in qualifications for doctors already listed and adds the ones missing.
// Edit anything afterwards under Doctors in the admin.
const PANEL_2026_12 = [
  { match: 'gurpreet', name: 'Dr. Gurpreet Singh Josan', role: 'Critical Care', qualifications: 'MBBS, MD, FCCS', world: 'care', bio: 'Co-founder and Managing Director. Critical care specialist, formerly at DMC Ludhiana.' },
  { match: 'ritu', name: 'Dr. Ritu Josan', role: 'Paediatrics', qualifications: 'MBBS, DCH, MD (Paediatrics)', world: 'mc', bio: 'Co-founder. Formerly consultant at IVY Hospital, Amritsar, and registrar at CMC and DMC Ludhiana.' },
  { match: 'swarnima', name: 'Dr. Swarnima Singh', role: 'Obstetrics and Gynaecology', qualifications: 'MD (Obstetrics and Gynaecology)', world: 'mc', bio: 'Consultant gynaecologist.' },
  { match: 'roopsi', name: 'Dr. Roopsi Saluja', role: 'Obstetrics and Gynaecology', qualifications: 'DNB (Obstetrics and Gynaecology)', world: 'mc', bio: 'Senior consultant gynaecologist.' },
  { match: 'sourabh', name: 'Dr. Sourabh Sharma', role: 'Neonatology', qualifications: 'MD, DM (Neonatology)', world: 'mc', bio: 'Consultant neonatologist.' },
  { match: 'nahim', name: 'Dr. Nahim', role: 'Neonatology', qualifications: 'MD, DM (Neonatology)', world: 'mc', bio: 'Consultant neonatologist.' },
  { match: 'amritpal', name: 'Dr. Amritpal Singh', role: 'Internal Medicine', qualifications: 'MD (Medicine)', world: 'care', bio: 'Consultant in internal medicine.' },
  { match: 'vikalap', name: 'Dr. Vikalap Gupta', role: 'Urology', qualifications: 'MS, MCh (Urology)', world: 'care', bio: 'Consultant urologist.' },
];
async function updatePanel() {
  let order = 10;
  for (const d of PANEL_2026_12) {
    const ex = await one(`SELECT id FROM doctors WHERE lower(name) LIKE $1 LIMIT 1`, [`%${d.match}%`]);
    if (ex) await q(`UPDATE doctors SET qualifications = $1, role = $2, bio = $3, sort_order = $4, updated_at = now() WHERE id = $5`, [d.qualifications, d.role, d.bio, order, ex.id]);
    else await q(`INSERT INTO doctors (name, role, qualifications, bio, world, sort_order) VALUES ($1,$2,$3,$4,$5,$6)`, [d.name, d.role, d.qualifications, d.bio, d.world, order]);
    order += 10;
  }
}

// Dec 2026: the NICU is described as Level III (was Level II-B / 2B), with no
// NNF wording next to the level. Rewrites text already stored in the database.
const NICU_PAIRS = [
  ['NNF accredited Level II-B NICU', 'Level III NICU'], ['NNF Level II-B NICU', 'Level III NICU'],
  ['Level II-B', 'Level III'], ['Level 2B', 'Level III'],
  ['लेवल II-B', 'लेवल III'], ['लेवल 2B', 'लेवल III'],
  ['ਲੈਵਲ II-B', 'ਲੈਵਲ III'], ['ਲੈਵਲ 2B', 'ਲੈਵਲ III'],
];
function nicuSql(col) {
  return NICU_PAIRS.reduce((e, _, i) => `replace(${e}, $${2 * i + 1}, $${2 * i + 2})`, col);
}
async function nicuLevelIII() {
  const params = NICU_PAIRS.flat();
  for (const [table, cols] of [['posts', ['title', 'excerpt', 'body', 'cover_alt']], ['post_translations', ['title', 'excerpt', 'body']], ['jobs', ['summary', 'requirements']], ['site_media', ['data']]]) {
    await q(`UPDATE ${table} SET ${cols.map(c => `${c} = ${nicuSql(c)}`).join(', ')}`, params);
  }
}

async function bootstrapAdmin() {
  const n = await one(`SELECT count(*)::int AS n FROM users`);
  if (n.n > 0) return;
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || '';
  if (!email || pw.length < 10) return;
  await q(
    `INSERT INTO users (email, name, password_hash, role, worlds) VALUES ($1, $2, $3, 'admin', '{mc,care}') ON CONFLICT (email) DO NOTHING`,
    [email, process.env.ADMIN_NAME || 'Admin', await hashPassword(pw)],
  );
}
