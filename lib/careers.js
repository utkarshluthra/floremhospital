// Careers page and Hiring dashboard.
// Public:  GET /api/jobs, GET /api/careers/challenge, POST /api/careers/apply, GET /careers (page with Google for Jobs data)
// Hiring:  /api/admin/hiring/*, /api/admin/applications*, /api/admin/jobs*  (admins, or users with "hiring" switched on)
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { q, one } from './db.js';
import { HttpError, json, readJson, str, int, clientIp } from './http.js';
import { requireUser } from './auth.js';

const STATUSES = ['new', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'on_hold'];
const STATUS_NAME = { new: 'New', screening: 'Screening', shortlisted: 'Shortlisted', interview: 'Interview', offer: 'Offer made', hired: 'Hired', rejected: 'Not selected', on_hold: 'On hold' };
const MAX_RESUME = 3 * 1024 * 1024;
const APPLY_LIMIT_PER_HOUR = 5;

const secret = () => process.env.SESSION_SECRET || (globalThis.__FLOREM_CAP_SECRET__ ??= randomBytes(32).toString('hex'));
const sign = s => createHmac('sha256', secret()).update(s).digest('base64url');

/* ---------------- public ---------------- */
const jobOut = j => ({
  id: j.id, title: j.title, department: j.department, jobType: j.job_type, location: j.location, experience: j.experience,
  openings: j.openings, summary: j.summary, requirements: j.requirements, status: j.status, createdAt: j.created_at, updatedAt: j.updated_at,
});

async function publicJobs() {
  const rows = await q(`SELECT * FROM jobs WHERE status = 'open' ORDER BY sort, created_at DESC`);
  return json({ jobs: rows.map(jobOut) }, 200, { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' });
}

// Captcha: Cloudflare Turnstile when TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY are set,
// otherwise a signed arithmetic question (no third party), plus a honeypot, a minimum
// fill time and a per-IP hourly limit.
async function challenge() {
  if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY) {
    return json({ provider: 'turnstile', siteKey: process.env.TURNSTILE_SITE_KEY, token: '' });
  }
  const a = 2 + Math.floor(Math.random() * 9), b = 1 + Math.floor(Math.random() * 9);
  const plus = Math.random() < 0.6;
  const x = plus ? a + b : Math.max(a, b) - Math.min(a, b);
  const question = plus ? `${a} + ${b}` : `${Math.max(a, b)} − ${Math.min(a, b)}`;
  const payload = `${x}.${Date.now() + 30 * 60_000}.${randomBytes(9).toString('base64url')}`;
  const [, exp, n] = payload.split('.');
  return json({ provider: 'math', question, token: `${exp}.${n}.${sign(payload)}` });
}

async function verifyCaptcha(req, form) {
  const answer = String(form.get('captchaAnswer') || '').trim();
  if (process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY) {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY, response: answer, remoteip: clientIp(req) }),
    }).then(r => r.json()).catch(() => ({}));
    if (!r.success) throw new HttpError(422, 'The security check did not pass. Please try it again.', { code: 'captcha' });
    return;
  }
  const [exp, n, sig] = String(form.get('captchaToken') || '').split('.');
  const fail = () => { throw new HttpError(422, 'The answer to the quick check is not right. Here is a new one.', { code: 'captcha' }); };
  if (!exp || !n || !sig || !/^\d{1,3}$/.test(answer)) fail();
  if (Number(exp) < Date.now()) throw new HttpError(422, 'The quick check expired. Here is a new one.', { code: 'captcha' });
  const good = Buffer.from(sign(`${answer}.${exp}.${n}`)), got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) fail();
  const used = await q(`INSERT INTO login_attempts (key, ok) SELECT $1, true WHERE NOT EXISTS (SELECT 1 FROM login_attempts WHERE key = $1) RETURNING id`, [`cap:${n}`]);
  if (!used.length) fail();
}

function sniffResume(buf, name) {
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf'];
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0 && ext === 'doc') return ['application/msword', 'doc'];
  if (buf[0] === 0x50 && buf[1] === 0x4b && ext === 'docx') return ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'];
  throw new HttpError(415, 'Please attach your resume as a PDF or Word (.doc, .docx) file.');
}

async function apply(req) {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX_RESUME + 400_000) throw new HttpError(413, 'Your resume is over 3 MB. Please attach a smaller file.');
  let form;
  try { form = await req.formData(); } catch { throw new HttpError(400, 'The form could not be read. Please try again.'); }
  // Honeypot and fill-time: bots fill hidden fields and submit instantly. Pretend success.
  if (String(form.get('website') || '').trim() || Number(form.get('elapsed') || 0) < 4000) return json({ id: 0, role: 'this role' }, 201);

  const ip = clientIp(req);
  const recent = await one(`SELECT count(*)::int AS n FROM login_attempts WHERE key = $1 AND at > now() - interval '1 hour'`, [`apply:${ip}`]);
  if (recent.n >= APPLY_LIMIT_PER_HOUR) throw new HttpError(429, 'Too many applications from this connection. Please try again in an hour.');
  await verifyCaptcha(req, form);

  const f = k => str(String(form.get(k) ?? ''), 3000);
  const name = f('name').slice(0, 120), email = f('email').slice(0, 200).toLowerCase(), phone = f('phone').replace(/[^\d+ -]/g, '').slice(0, 16);
  if (name.length < 2) throw new HttpError(422, 'Enter your full name.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(422, 'Check your email address.');
  if (phone.replace(/\D/g, '').length < 10) throw new HttpError(422, 'Enter a 10-digit mobile number.');
  if (!form.get('consent')) throw new HttpError(422, 'Please tick the consent box so we can store your application.');
  const jobId = int(form.get('jobId')) || null;
  const job = jobId ? await one(`SELECT * FROM jobs WHERE id = $1 AND status <> 'closed'`, [jobId]) : null;
  const roleText = job ? job.title : f('roleText').slice(0, 120);
  if (!roleText) throw new HttpError(422, 'Tell us which role or department you want.');
  const exp = Number(form.get('experience'));
  const file = form.get('resume');
  if (!file || typeof file === 'string' || !file.size) throw new HttpError(422, 'Please attach your resume.');
  if (file.size > MAX_RESUME) throw new HttpError(413, 'Your resume is over 3 MB. Please attach a smaller file.');
  const buf = Buffer.from(await file.arrayBuffer());
  const [type, ext] = sniffResume(buf, file.name || '');
  const safeName = `${name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'resume'}-resume.${ext}`;

  const dup = await one(`SELECT id FROM applications WHERE lower(email) = $1 AND coalesce(job_id, 0) = coalesce($2::int, 0) AND role_text = $3 AND created_at > now() - interval '1 day' AND deleted_at IS NULL`, [email, job?.id ?? null, roleText]);
  if (dup) return json({ id: dup.id, role: roleText, duplicate: true }, 200);

  await q(`INSERT INTO login_attempts (key, ok) VALUES ($1, true)`, [`apply:${ip}`]);
  const row = await one(
    `INSERT INTO applications (job_id, role_text, department, name, email, phone, city, qualification, registration, experience_years, current_org, notice,
       expected_ctc, linkedin, cover, resume_name, resume_type, resume_bytes, resume_b64, ip)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) RETURNING id`,
    [job?.id ?? null, roleText, job?.department || '', name, email, phone, f('city').slice(0, 80), f('qualification').slice(0, 160), f('registration').slice(0, 80),
      Number.isFinite(exp) && exp >= 0 && exp <= 60 ? exp : null, f('currentOrg').slice(0, 160), f('notice').slice(0, 40), f('expectedCtc').slice(0, 40),
      /^https?:\/\//i.test(f('linkedin')) ? f('linkedin').slice(0, 300) : '', f('cover'), safeName, type, buf.length, buf.toString('base64'), ip],
  );
  await q(`INSERT INTO application_events (application_id, kind, body) VALUES ($1, 'created', 'Applied on the website')`, [row.id]);
  notifyHr({ id: row.id, name, roleText, phone, email }).catch(e => console.error('[florem hr mail]', e));
  return json({ id: row.id, role: roleText }, 201);
}

// Optional: email HR on every new application (set RESEND_API_KEY and HR_EMAIL).
async function notifyHr(a) {
  if (!process.env.RESEND_API_KEY || !process.env.HR_EMAIL) return;
  const site = process.env.SITE_URL || 'https://www.floremhospital.com';
  await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.HR_FROM || 'Florem Careers <onboarding@resend.dev>', to: process.env.HR_EMAIL.split(',').map(s => s.trim()),
      subject: `New application: ${a.roleText} (FL-${String(a.id).padStart(5, '0')})`,
      text: `${a.name} applied for ${a.roleText}.\nPhone: ${a.phone}\nEmail: ${a.email}\n\nOpen it in the Hiring dashboard: ${site}/admin#/hiring/${a.id}`,
    }),
  });
}

/* /careers: the site shell with Google for Jobs data for every open role */
let shell = null, shellAt = 0;
async function careersPage(req) {
  const origin = new URL(req.url).origin;
  if (!shell || Date.now() - shellAt > 300_000) {
    try { shell = await readFile(join(process.cwd(), 'public', 'index.html'), 'utf8'); }
    catch { shell = await (await fetch(`${origin}/index.html`)).text(); }
    shellAt = Date.now();
  }
  const jobs = await q(`SELECT * FROM jobs WHERE status = 'open' ORDER BY sort, created_at DESC`);
  const typeMap = t => (/part/i.test(t) ? 'PART_TIME' : /contract|temp/i.test(t) ? 'CONTRACTOR' : /intern/i.test(t) ? 'INTERN' : 'FULL_TIME');
  const ld = jobs.map(j => ({
    '@context': 'https://schema.org', '@type': 'JobPosting', title: j.title,
    description: `<p>${esc(j.summary)}</p>${j.requirements ? `<p><b>Requirements:</b> ${esc(j.requirements)}</p>` : ''}<p>Department: ${esc(j.department)}. Experience: ${esc(j.experience || 'Any')}. Openings: ${j.openings}.</p>`,
    datePosted: new Date(j.created_at).toISOString().slice(0, 10),
    validThrough: new Date(new Date(j.updated_at).getTime() + 60 * 864e5).toISOString().slice(0, 10),
    employmentType: typeMap(j.job_type), identifier: { '@type': 'PropertyValue', name: 'Florem Hospital', value: `FL-JOB-${j.id}` },
    hiringOrganization: { '@type': 'Hospital', name: 'Florem Hospital', sameAs: origin, logo: `${origin}/apple-touch-icon.png` },
    jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', streetAddress: 'Majitha Road, Bypass Chowk, Rishi Vihar', addressLocality: 'Amritsar', addressRegion: 'Punjab', postalCode: '143001', addressCountry: 'IN' } },
    directApply: true,
  }));
  let html = shell
    .replace(/<title>[^<]*<\/title>/, '<title>Careers at Florem Hospital, Amritsar | Nursing, doctor and staff jobs</title>')
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1Open jobs at Florem Hospital, Amritsar: nurses, NICU nurses, doctors, technicians and front-office staff. Apply online in three minutes.$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1Careers at Florem Hospital, Amritsar$2')
    .replace(/(<meta property="og:url" content=")[^"]*(")/, `$1${origin}/careers$2`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${origin}/careers$2`);
  if (ld.length) html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' } });
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/* ---------------- hiring dashboard ---------------- */
const hirer = req => requireUser(req, { perm: 'hiring' });
const appOut = (a, full = false) => ({
  id: a.id, ref: `FL-${String(a.id).padStart(5, '0')}`, jobId: a.job_id, jobTitle: a.job_title || null, role: a.role_text, department: a.department || a.job_department || '',
  name: a.name, email: a.email, phone: a.phone, city: a.city, qualification: a.qualification, registration: a.registration,
  experience: a.experience_years === null ? null : Number(a.experience_years), currentOrg: a.current_org, notice: a.notice, expectedCtc: a.expected_ctc,
  linkedin: a.linkedin, status: a.status, rating: a.rating, assignedTo: a.assigned_to, assignedName: a.assigned_name || null,
  interviewAt: a.interview_at, resumeName: a.resume_name, resumeBytes: a.resume_bytes, createdAt: a.created_at, updatedAt: a.updated_at,
  ...(full ? { cover: a.cover } : {}),
});
const LIST_COLS = `a.id, a.job_id, a.role_text, a.department, a.name, a.email, a.phone, a.city, a.qualification, a.registration, a.experience_years,
  a.current_org, a.notice, a.expected_ctc, a.linkedin, a.status, a.rating, a.assigned_to, a.interview_at, a.resume_name, a.resume_bytes, a.created_at, a.updated_at,
  j.title AS job_title, j.department AS job_department, u.name AS assigned_name`;

function filters(url) {
  const where = ['a.deleted_at IS NULL'], args = [];
  const add = (sql, v) => { args.push(v); where.push(sql.replace('?', `$${args.length}`)); };
  const st = url.searchParams.get('status');
  if (st === 'active') where.push(`a.status NOT IN ('hired','rejected')`);
  else if (STATUSES.includes(st)) add('a.status = ?', st);
  const job = url.searchParams.get('job');
  if (job === 'general') where.push('a.job_id IS NULL'); else if (int(job)) add('a.job_id = ?', int(job));
  const dep = str(url.searchParams.get('dept') || '', 80);
  if (dep) add(`coalesce(nullif(a.department,''), j.department, '') = ?`, dep);
  const who = url.searchParams.get('assigned');
  if (who === 'none') where.push('a.assigned_to IS NULL'); else if (int(who)) add('a.assigned_to = ?', int(who));
  if (int(url.searchParams.get('minRating'))) add('a.rating >= ?', int(url.searchParams.get('minRating')));
  const from = url.searchParams.get('from'), to = url.searchParams.get('to');
  if (/^\d{4}-\d{2}-\d{2}$/.test(from || '')) add(`a.created_at >= ?::date`, from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(to || '')) add(`a.created_at < (?::date + 1)`, to);
  const s = str(url.searchParams.get('q') || '', 100);
  if (s) add(`(a.name ILIKE ? OR a.email ILIKE $${args.length} OR a.phone ILIKE $${args.length} OR a.role_text ILIKE $${args.length} OR a.qualification ILIKE $${args.length} OR a.city ILIKE $${args.length})`, `%${s.replace(/[%_]/g, '')}%`);
  return { where: where.join(' AND '), args };
}
const SORTS = { new: 'a.created_at DESC', old: 'a.created_at ASC', rating: 'a.rating DESC, a.created_at DESC', name: 'lower(a.name) ASC', exp: 'a.experience_years DESC NULLS LAST' };

async function summary(req) {
  await hirer(req);
  const [byStatus, byJob, daily, totals, upcoming] = await Promise.all([
    q(`SELECT status, count(*)::int AS n FROM applications WHERE deleted_at IS NULL GROUP BY status`),
    q(`SELECT j.id, j.title, j.status, j.openings, count(a.id)::int AS n,
          count(a.id) FILTER (WHERE a.status = 'new')::int AS fresh, count(a.id) FILTER (WHERE a.status = 'hired')::int AS hired
        FROM jobs j LEFT JOIN applications a ON a.job_id = j.id AND a.deleted_at IS NULL GROUP BY j.id ORDER BY j.status, j.sort, j.created_at DESC`),
    q(`SELECT to_char(d, 'YYYY-MM-DD') AS day, count(a.id)::int AS n FROM generate_series(current_date - 29, current_date, interval '1 day') d
        LEFT JOIN applications a ON a.created_at::date = d::date AND a.deleted_at IS NULL GROUP BY d ORDER BY d`),
    one(`SELECT count(*)::int AS total, count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS week,
          count(*) FILTER (WHERE status = 'new')::int AS unread,
          count(*) FILTER (WHERE job_id IS NULL)::int AS general,
          round(avg(EXTRACT(EPOCH FROM (updated_at - created_at)) / 86400) FILTER (WHERE status <> 'new'))::int AS days_to_first_action
        FROM applications WHERE deleted_at IS NULL`),
    q(`SELECT a.id, a.name, a.role_text, a.interview_at FROM applications a WHERE a.deleted_at IS NULL AND a.status = 'interview' AND a.interview_at >= now() - interval '2 hours' ORDER BY a.interview_at LIMIT 8`),
  ]);
  const generalCount = totals.general;
  return json({ statuses: STATUSES.map(s => ({ key: s, name: STATUS_NAME[s], n: byStatus.find(r => r.status === s)?.n || 0 })), jobs: byJob, generalCount, daily, totals, upcoming });
}

async function listApps(req, url) {
  await hirer(req);
  const { where, args } = filters(url);
  const sort = SORTS[url.searchParams.get('sort')] || SORTS.new;
  const page = Math.max(1, int(url.searchParams.get('page')) || 1), size = 50;
  const rows = await q(`SELECT ${LIST_COLS}, count(*) OVER()::int AS total FROM applications a LEFT JOIN jobs j ON j.id = a.job_id LEFT JOIN users u ON u.id = a.assigned_to
     WHERE ${where} ORDER BY ${sort} LIMIT ${size} OFFSET ${(page - 1) * size}`, args);
  return json({ applications: rows.map(r => appOut(r)), total: rows[0]?.total || 0, page, pageSize: size });
}

async function getApp(req, url, [id]) {
  await hirer(req);
  const a = await one(`SELECT ${LIST_COLS}, a.cover FROM applications a LEFT JOIN jobs j ON j.id = a.job_id LEFT JOIN users u ON u.id = a.assigned_to WHERE a.id = $1 AND a.deleted_at IS NULL`, [Number(id)]);
  if (!a) throw new HttpError(404, 'This application no longer exists.');
  const events = await q(`SELECT e.id, e.kind, e.body, e.at, u.name AS user_name FROM application_events e LEFT JOIN users u ON u.id = e.user_id WHERE e.application_id = $1 ORDER BY e.at DESC`, [a.id]);
  const others = await q(`SELECT id, role_text, status, created_at FROM applications WHERE lower(email) = lower($1) AND id <> $2 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 10`, [a.email, a.id]);
  return json({ application: appOut(a, true), events, others: others.map(o => ({ id: o.id, role: o.role_text, status: o.status, createdAt: o.created_at })) });
}

async function updateApp(req, url, [id]) {
  const u = await hirer(req);
  const a = await one(`SELECT * FROM applications WHERE id = $1 AND deleted_at IS NULL`, [Number(id)]);
  if (!a) throw new HttpError(404, 'This application no longer exists.');
  const body = await readJson(req);
  const sets = [], args = [], events = [];
  const set = (col, v) => { args.push(v); sets.push(`${col} = $${args.length}`); };
  if (body.status !== undefined && body.status !== a.status) {
    if (!STATUSES.includes(body.status)) throw new HttpError(422, 'Unknown stage.');
    set('status', body.status); events.push(['status', `Moved from ${STATUS_NAME[a.status]} to ${STATUS_NAME[body.status]}`]);
  }
  if (body.rating !== undefined && Number(body.rating) !== a.rating) {
    const r = Math.max(0, Math.min(5, int(body.rating) || 0)); set('rating', r); events.push(['rating', r ? `Rated ${r} of 5` : 'Rating cleared']);
  }
  if (body.assignedTo !== undefined && (body.assignedTo || null) !== a.assigned_to) {
    const to = body.assignedTo ? await one(`SELECT id, name FROM users WHERE id = $1 AND active AND (role = 'admin' OR 'hiring' = ANY(perms))`, [int(body.assignedTo)]) : null;
    if (body.assignedTo && !to) throw new HttpError(422, 'That person cannot be assigned. They need hiring access.');
    set('assigned_to', to?.id ?? null); events.push(['assign', to ? `Assigned to ${to.name}` : 'Unassigned']);
  }
  if (body.interviewAt !== undefined) {
    const t = body.interviewAt ? new Date(body.interviewAt) : null;
    if (t && isNaN(t)) throw new HttpError(422, 'Check the interview date and time.');
    set('interview_at', t ? t.toISOString() : null);
    events.push(['interview', t ? `Interview set for ${t.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}` : 'Interview time cleared']);
    if (t && a.status !== 'interview' && body.status === undefined) { set('status', 'interview'); events.push(['status', `Moved from ${STATUS_NAME[a.status]} to Interview`]); }
  }
  if (!sets.length) return getApp(req, url, [id]);
  args.push(a.id);
  await q(`UPDATE applications SET ${sets.join(', ')}, updated_at = now() WHERE id = $${args.length}`, args);
  for (const [kind, text] of events) await q(`INSERT INTO application_events (application_id, user_id, kind, body) VALUES ($1,$2,$3,$4)`, [a.id, u.id, kind, text]);
  return getApp(req, url, [id]);
}

async function bulk(req) {
  const u = await hirer(req);
  const body = await readJson(req);
  const ids = (Array.isArray(body.ids) ? body.ids : []).map(Number).filter(Number.isInteger).slice(0, 500);
  if (!ids.length) throw new HttpError(422, 'Select at least one application.');
  if (body.action === 'delete') {
    if (u.role !== 'admin') throw new HttpError(403, 'Only admins can delete applications.');
    await q(`UPDATE applications SET deleted_at = now(), resume_b64 = NULL WHERE id = ANY($1)`, [ids]);
    return json({ ok: true, n: ids.length });
  }
  if (!STATUSES.includes(body.status)) throw new HttpError(422, 'Choose a stage.');
  const rows = await q(`UPDATE applications SET status = $1, updated_at = now() WHERE id = ANY($2) AND deleted_at IS NULL AND status <> $1 RETURNING id`, [body.status, ids]);
  for (const r of rows) await q(`INSERT INTO application_events (application_id, user_id, kind, body) VALUES ($1,$2,'status',$3)`, [r.id, u.id, `Moved to ${STATUS_NAME[body.status]} (bulk)`]);
  return json({ ok: true, n: rows.length });
}

async function addNote(req, url, [id]) {
  const u = await hirer(req);
  const body = await readJson(req);
  const text = str(body.body, 4000);
  if (!text) throw new HttpError(422, 'Write a note first.');
  const a = await one(`SELECT id FROM applications WHERE id = $1 AND deleted_at IS NULL`, [Number(id)]);
  if (!a) throw new HttpError(404, 'This application no longer exists.');
  await q(`INSERT INTO application_events (application_id, user_id, kind, body) VALUES ($1,$2,'note',$3)`, [a.id, u.id, text]);
  await q(`UPDATE applications SET updated_at = now() WHERE id = $1`, [a.id]);
  return getApp(req, url, [id]);
}

async function deleteApp(req, url, [id]) {
  const u = await requireUser(req, { admin: true });
  const a = await one(`UPDATE applications SET deleted_at = now(), resume_b64 = NULL WHERE id = $1 AND deleted_at IS NULL RETURNING id, name`, [Number(id)]);
  if (!a) throw new HttpError(404, 'This application no longer exists.');
  await q(`INSERT INTO application_events (application_id, user_id, kind, body) VALUES ($1,$2,'deleted','Deleted, resume erased')`, [a.id, u.id]);
  return json({ ok: true });
}

async function resume(req, url, [id]) {
  await hirer(req);
  const a = await one(`SELECT resume_name, resume_type, resume_b64 FROM applications WHERE id = $1 AND deleted_at IS NULL`, [Number(id)]);
  if (!a?.resume_b64) throw new HttpError(404, 'The resume is not available.');
  const inline = url.searchParams.get('view') === '1' && a.resume_type === 'application/pdf';
  return new Response(Buffer.from(a.resume_b64, 'base64'), {
    headers: { 'content-type': a.resume_type, 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${a.resume_name.replace(/"/g, '')}"`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
  });
}

async function exportCsv(req, url) {
  await hirer(req);
  const { where, args } = filters(url);
  const rows = await q(`SELECT ${LIST_COLS} FROM applications a LEFT JOIN jobs j ON j.id = a.job_id LEFT JOIN users u ON u.id = a.assigned_to WHERE ${where} ORDER BY a.created_at DESC LIMIT 5000`, args);
  const cols = ['Ref', 'Applied on', 'Name', 'Phone', 'Email', 'City', 'Role', 'Department', 'Qualification', 'Registration', 'Experience (yrs)', 'Current org', 'Notice', 'Expected salary', 'Stage', 'Rating', 'Assigned to', 'Interview'];
  const cell = v => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s; };
  const ist = d => (d ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '');
  const lines = [cols.join(','), ...rows.map(r => [`FL-${String(r.id).padStart(5, '0')}`, ist(r.created_at), r.name, r.phone, r.email, r.city, r.role_text, r.department || r.job_department, r.qualification, r.registration,
    r.experience_years, r.current_org, r.notice, r.expected_ctc, STATUS_NAME[r.status], r.rating || '', r.assigned_name, ist(r.interview_at)].map(cell).join(','))];
  return new Response('\ufeff' + lines.join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="florem-applications-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store' } });
}

async function hiringTeam(req) {
  await hirer(req);
  const rows = await q(`SELECT id, name FROM users WHERE active AND (role = 'admin' OR 'hiring' = ANY(perms)) ORDER BY lower(name)`);
  return json({ team: rows });
}

/* jobs */
function jobFields(body) {
  const title = str(body.title, 140);
  if (title.length < 3) throw new HttpError(422, 'Give the role a title.');
  const status = ['open', 'paused', 'closed'].includes(body.status) ? body.status : 'open';
  return [title, str(body.department, 80), str(body.jobType, 40) || 'Full time', str(body.location, 80) || 'Amritsar', str(body.experience, 80),
    Math.max(1, Math.min(99, int(body.openings) || 1)), str(body.summary, 2000), str(body.requirements, 2000), status];
}
async function adminJobs(req) {
  await hirer(req);
  const rows = await q(`SELECT j.*, count(a.id)::int AS applicants, count(a.id) FILTER (WHERE a.status = 'new')::int AS fresh
     FROM jobs j LEFT JOIN applications a ON a.job_id = j.id AND a.deleted_at IS NULL GROUP BY j.id ORDER BY j.status = 'closed', j.sort, j.created_at DESC`);
  return json({ jobs: rows.map(j => ({ ...jobOut(j), applicants: j.applicants, fresh: j.fresh })) });
}
async function createJob(req) {
  await hirer(req);
  const v = jobFields(await readJson(req));
  const j = await one(`INSERT INTO jobs (title, department, job_type, location, experience, openings, summary, requirements, status, sort)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, (SELECT coalesce(min(sort),0) - 1 FROM jobs)) RETURNING *`, v);
  return json({ job: jobOut(j) }, 201);
}
async function updateJob(req, url, [id]) {
  await hirer(req);
  const body = await readJson(req);
  const cur = await one(`SELECT * FROM jobs WHERE id = $1`, [Number(id)]);
  if (!cur) throw new HttpError(404, 'This role no longer exists.');
  const merged = { title: cur.title, department: cur.department, jobType: cur.job_type, location: cur.location, experience: cur.experience, openings: cur.openings, summary: cur.summary, requirements: cur.requirements, status: cur.status, ...body };
  const v = jobFields(merged);
  const j = await one(`UPDATE jobs SET title=$1, department=$2, job_type=$3, location=$4, experience=$5, openings=$6, summary=$7, requirements=$8, status=$9, updated_at=now() WHERE id=$10 RETURNING *`, [...v, cur.id]);
  return json({ job: jobOut(j) });
}
async function deleteJob(req, url, [id]) {
  await hirer(req);
  const n = await one(`SELECT count(*)::int AS n FROM applications WHERE job_id = $1 AND deleted_at IS NULL`, [Number(id)]);
  if (n.n) throw new HttpError(409, `This role has ${n.n} application${n.n === 1 ? '' : 's'}. Close it instead, so their history is kept.`);
  await q(`DELETE FROM jobs WHERE id = $1`, [Number(id)]);
  return json({ ok: true });
}

export const CAREER_ROUTES = [
  ['GET', /^jobs$/, publicJobs],
  ['GET', /^careers\/challenge$/, challenge],
  ['POST', /^careers\/apply$/, apply],
  ['GET', /^careers-page$/, careersPage],
  ['GET', /^admin\/hiring\/summary$/, summary],
  ['GET', /^admin\/hiring\/team$/, hiringTeam],
  ['GET', /^admin\/applications$/, listApps],
  ['GET', /^admin\/applications\.csv$/, exportCsv],
  ['POST', /^admin\/applications\/bulk$/, bulk],
  ['GET', /^admin\/applications\/(\d+)$/, getApp],
  ['PUT', /^admin\/applications\/(\d+)$/, updateApp],
  ['DELETE', /^admin\/applications\/(\d+)$/, deleteApp],
  ['POST', /^admin\/applications\/(\d+)\/notes$/, addNote],
  ['GET', /^admin\/applications\/(\d+)\/resume$/, resume],
  ['GET', /^admin\/jobs$/, adminJobs],
  ['POST', /^admin\/jobs$/, createJob],
  ['PUT', /^admin\/jobs\/(\d+)$/, updateJob],
  ['DELETE', /^admin\/jobs\/(\d+)$/, deleteJob],
];
