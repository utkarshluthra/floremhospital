// Creates the tables on first use, loads starter labels and the existing
// articles, and creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD.
// Safe to run on every cold start: each step checks before it acts.
import { q, one } from './db.js';
import { hashPassword } from './auth.js';
import { slugify, readMinutes } from './content.js';
import { suggestFromKeywords } from './suggest.js';
import SEED_POSTS from './seed-posts.js';

const VERSION = 1;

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
  `CREATE TABLE IF NOT EXISTS activity (
    id bigserial PRIMARY KEY,
    user_id int REFERENCES users(id) ON DELETE SET NULL,
    action text NOT NULL,
    post_id int,
    world text,
    detail text NOT NULL DEFAULT '',
    at timestamptz NOT NULL DEFAULT now()
  )`,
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
  await bootstrapAdmin();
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
