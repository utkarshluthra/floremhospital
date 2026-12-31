// End-to-end API check against a running dev server.
//   BASE=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... npm test
const BASE = process.env.BASE || 'http://localhost:3000';
const ADMIN = { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD };
let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${!cond && extra ? `  -> ${extra}` : ''}`); };

function client() {
  let jar = '';
  return async (method, path, body, headers = {}) => {
    const h = { 'x-florem': '1', ...headers };
    if (jar) h.cookie = jar;
    let payload = body;
    if (body && !(body instanceof Uint8Array)) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(BASE + path, { method, headers: h, body: payload });
    const set = res.headers.get('set-cookie');
    if (set) jar = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
}

const anon = client(), admin = client(), editor = client();
let r;

r = await anon('GET', '/api/admin/posts?world=mc');
ok(r.status === 401, 'admin API needs sign-in', r.status);
r = await anon('POST', '/api/auth/login', { email: ADMIN.email, password: 'wrong-password-1' });
ok(r.status === 401, 'wrong password is rejected', r.status);
r = await admin('POST', '/api/auth/login', ADMIN);
ok(r.status === 200 && r.data.user.role === 'admin', 'admin signs in', JSON.stringify(r.data));
r = await admin('GET', '/api/auth/me');
ok(r.data.user?.email === ADMIN.email, 'session cookie works');

r = await admin('POST', '/api/admin/posts', { world: 'care', title: 'Test draft' }, { 'x-florem': '' });
ok(r.status === 403, 'writes without the X-Florem header are blocked', r.status);

r = await admin('POST', '/api/admin/posts', { world: 'care', title: 'Understanding dialysis: a first-week guide', excerpt: 'short' });
ok(r.status === 201 && r.data.post.state === 'draft', 'create draft', JSON.stringify(r.data).slice(0, 200));
const draft = r.data.post;

r = await admin('PUT', `/api/admin/posts/${draft.id}`, { ...draft, status: 'published' });
ok(r.status === 422 && r.data.problems?.length >= 3, 'publishing an incomplete article lists what is missing', JSON.stringify(r.data));

// Tiny real WebP (1x1) to exercise the upload path.
const webp = Uint8Array.from(Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64'));
r = await admin('POST', '/api/admin/upload?world=care&name=dialysis.webp&w=1&h=1', webp, { 'content-type': 'image/webp' });
ok(r.status === 201 && r.data.url, 'image upload', JSON.stringify(r.data));
const cover = r.data.url;
r = await admin('POST', '/api/admin/upload?world=care', Uint8Array.from(Buffer.from('not an image at all, just text')), { 'content-type': 'image/png' });
ok(r.status === 415, 'non-image upload is refused', r.status);

const body = '<h2>What dialysis does</h2>' + '<p>Dialysis cleans the blood when the kidneys cannot. '.repeat(25) + '</p><script>alert(1)</script><p onclick="x()">Ask the dialysis nurse anything.</p>';
r = await admin('POST', '/api/admin/suggest', { world: 'care', title: draft.title, excerpt: 'Dialysis sessions explained for patients and families', body });
ok(r.status === 200 && r.data.category?.name === 'Kidney care' && r.data.tags.some(t => t.name === 'Dialysis'), 'label suggestions pick Kidney care and Dialysis', JSON.stringify(r.data));
const catId = r.data.category.id, tagIds = r.data.tags.map(t => t.id);

const firstDoctor = (await anon('GET', '/api/doctors')).data.doctors[0];
r = await admin('PUT', `/api/admin/posts/${draft.id}`, {
  ...draft, authorDoctorId: firstDoctor.id, excerpt: 'What happens in a dialysis session, how long it takes, and how families can help.', body,
  coverUrl: cover, thumbUrl: cover, coverAlt: 'Dialysis machine beside a hospital bed', categoryId: catId, labelIds: tagIds, status: 'published', reviewer: 'Dr. Test',
});
ok(r.status === 200 && r.data.post.state === 'published', 'publish complete article', JSON.stringify(r.data).slice(0, 300));
const live = r.data.post;
ok(!live.body.includes('<script') && !live.body.includes('onclick'), 'article HTML is sanitised');
ok(live.authorDoctorName === firstDoctor.name, 'author is a doctor from the list');
r = await admin('PUT', `/api/admin/posts/${live.id}`, { ...live, authorDoctorId: 999999 });
ok(r.status === 422, 'an author who is not on the doctors list is refused');
r = await anon('GET', `/api/posts/${live.slug}`);
ok(r.data.post.author === firstDoctor.name && r.data.post.authorRole, 'public article shows the doctor as author');

/* ----- version history ----- */
r = await admin('PUT', `/api/admin/posts/${live.id}`, { ...live, title: 'Understanding dialysis: your first week', expectedUpdatedAt: live.updatedAt });
const v2 = r.data.post;
r = await admin('GET', `/api/admin/posts/${live.id}/revisions`);
ok(r.status === 200 && r.data.revisions.length >= 3 && r.data.revisions[0].title === 'Understanding dialysis: your first week', 'every save is kept in version history', JSON.stringify(r.data).slice(0, 200));
const oldRev = r.data.revisions.find(x => x.title === live.title);
r = await admin('GET', `/api/admin/posts/${live.id}/revisions/${oldRev.id}`);
ok(r.status === 200 && r.data.revision.body.includes('What dialysis does'), 'an older version can be opened in full');
r = await admin('GET', `/api/admin/posts/1/revisions`);
ok(r.status === 200 && r.data.revisions[0].action === 'original', 'older articles start with their original version');

/* ----- Hindi and Punjabi versions ----- */
const hiBody = '<h2>डायलिसिस क्या करता है</h2>' + '<p>जब गुर्दे काम नहीं कर पाते, तब डायलिसिस खून को साफ़ करता है। '.repeat(20) + '</p>';
r = await admin('PUT', `/api/admin/posts/${live.id}/translations/hi`, { title: 'डायलिसिस को समझें', excerpt: 'डायलिसिस के पहले हफ़्ते में क्या होता है, आसान शब्दों में।', body: hiBody, status: 'published' });
ok(r.status === 200 && r.data.translation.status === 'published', 'publish a Hindi version');
r = await admin('PUT', `/api/admin/posts/${live.id}/translations/pa`, { title: 'ਡਾਇਲਸਿਸ', excerpt: 'ਛੋਟਾ', body: '<p>ਥੋੜਾ</p>', status: 'published' });
ok(r.status === 422, 'an incomplete Punjabi version cannot go live');
r = await anon('GET', `/api/posts/${v2.slug}?lang=hi`);
ok(r.data.post?.translated === true && r.data.post.title === 'डायलिसिस को समझें', 'Hindi readers get the Hindi version');
r = await anon('GET', `/api/posts/${v2.slug}?lang=pa`);
ok(r.data.post?.translated === false && r.data.post.title === v2.title, 'Punjabi readers get English when there is no Punjabi version');
r = await anon('GET', `/hi/blog/${v2.slug}`);
ok(r.status === 200 && r.data.includes('og:title" content="डायलिसिस को समझें'), 'Hindi share link shows the Hindi title');
r = await admin('GET', `/api/admin/posts/${live.id}/revisions?lang=hi`);
ok(r.data.revisions.length === 1, 'translations have their own version history');
Object.assign(live, v2);

r = await anon('GET', `/api/posts/${live.slug}`);
ok(r.status === 200 && r.data.post.title === live.title, 'published article is public');
r = await anon('GET', '/api/posts?world=mc');
ok(!r.data.posts.some(p => p.slug === live.slug), 'Blue article does not appear in the Ob/Gyn list');
r = await anon('GET', `/blog/${live.slug}`);
ok(r.status === 200 && r.data.includes(`og:title" content="${live.title}`) && r.data.includes('<base href="/">'), 'share page carries the article in link-preview tags');
r = await anon('GET', '/sitemap.xml');
ok(r.data.includes(`/blog/${live.slug}`), 'sitemap lists the article');

r = await admin('PUT', `/api/admin/posts/${live.id}`, { ...live, title: live.title + ' (edit)', expectedUpdatedAt: '2000-01-01T00:00:00.000Z' });
ok(r.status === 409, 'stale save is caught as a conflict', r.status);
r = await admin('PUT', `/api/admin/posts/${live.id}`, { ...live, status: 'draft', expectedUpdatedAt: live.updatedAt });
ok(r.status === 200 && r.data.post.state === 'draft', 'unpublish');
r = await anon('GET', `/api/posts/${live.slug}`);
ok(r.status === 404, 'unpublished article is hidden from the public');
r = await admin('GET', `/api/posts/${live.slug}?preview=1`);
ok(r.status === 200 && r.data.preview, 'signed-in preview of a draft works');

r = await admin('POST', '/api/admin/labels', { world: 'care', kind: 'tag', name: 'Dialysis tips', keywords: 'Fistula, Dry weight' });
ok(r.status === 201 && r.data.label.keywords === 'fistula, dry weight', 'create label');
const tip = r.data.label;
r = await admin('PUT', `/api/admin/labels/${tip.id}`, { name: 'Living with dialysis', keywords: 'fistula, dry weight, diet' });
ok(r.status === 200 && r.data.label.slug === 'living-with-dialysis', 'rename label');
r = await admin('GET', '/api/admin/labels?world=care');
const kidney = r.data.labels.find(l => l.name === 'Kidney care'), critical = r.data.labels.find(l => l.name === 'Critical care');
r = await admin('DELETE', `/api/admin/labels/${kidney.id}`);
ok(r.status === 409 && r.data.code === 'category_in_use', 'deleting a category in use asks where to move articles', JSON.stringify(r.data));
r = await admin('POST', '/api/admin/labels', { world: 'care', kind: 'category', name: 'Nephrology' });
const neph = r.data.label;
r = await admin('DELETE', `/api/admin/labels/${kidney.id}?moveTo=${neph.id}`);
ok(r.status === 200, 'category deleted after moving articles');
r = await anon('GET', '/api/posts?world=care');
ok(r.data.posts.some(p => p.category?.name === 'Nephrology') && !r.data.posts.some(p => p.category?.name === 'Kidney care'), 'articles moved to the new category');

r = await admin('DELETE', `/api/admin/posts/${live.id}?forever=1`);
ok(r.status === 409, 'cannot delete for good without trashing first');
r = await admin('DELETE', `/api/admin/posts/${live.id}`);
ok(r.status === 200, 'move to trash');
r = await admin('GET', '/api/admin/posts?world=care&state=trash');
ok(r.data.posts.some(p => p.id === live.id), 'article shows in trash');
r = await admin('POST', `/api/admin/posts/${live.id}/restore`);
ok(r.status === 200 && r.data.post.state === 'draft', 'restore brings it back as a draft');

r = await admin('POST', '/api/admin/users', { name: 'Ob/Gyn Editor', email: 'obgyn@florem.test', role: 'editor', worlds: ['mc'] });
ok(r.status === 201 && r.data.tempPassword, 'admin adds an Ob/Gyn-only editor');
const temp = r.data.tempPassword;
r = await editor('POST', '/api/auth/login', { email: 'obgyn@florem.test', password: temp });
ok(r.status === 200 && r.data.user.mustChangePassword, 'editor signs in with temporary password');
r = await editor('GET', '/api/admin/posts?world=mc');
ok(r.status === 403 && r.data.code === 'must_change_password', 'editor must set a new password first');
r = await editor('POST', '/api/auth/password', { current: temp, next: 'short' });
ok(r.status === 422, 'weak password refused');
r = await editor('POST', '/api/auth/password', { current: temp, next: 'NewSecret2026x' });
ok(r.status === 200, 'editor sets own password');
r = await editor('GET', '/api/admin/posts?world=mc');
ok(r.status === 200 && r.data.posts.length >= 9, 'editor sees Ob/Gyn articles');
r = await editor('GET', '/api/admin/posts?world=care');
ok(r.status === 403, 'Ob/Gyn editor cannot open Blue articles');
r = await editor('PUT', `/api/admin/posts/${live.id}`, { ...live });
ok(r.status === 403, 'Ob/Gyn editor cannot edit a Blue article');
r = await editor('GET', '/api/admin/users');
ok(r.status === 403, 'editor cannot manage the team');
r = await editor('DELETE', `/api/admin/posts/${live.id}?forever=1`);
ok(r.status === 403, 'editor cannot delete for good');

const users = (await admin('GET', '/api/admin/users')).data.users;
const me = users.find(u => u.email === ADMIN.email);
r = await admin('PUT', `/api/admin/users/${me.id}`, { role: 'editor', worlds: ['mc'] });
ok(r.status === 409, 'the last admin cannot demote themselves');
const ed = users.find(u => u.email === 'obgyn@florem.test');
r = await admin('PUT', `/api/admin/users/${ed.id}`, { active: false });
ok(r.status === 200, 'switch an account off');
r = await editor('GET', '/api/auth/me');
ok(r.data.user === null, 'switched-off account is signed out at once');

const thr = client();
for (let i = 0; i < 5; i++) await thr('POST', '/api/auth/login', { email: 'nobody@florem.test', password: 'guess-' + i + 'abcdef' });
r = await thr('POST', '/api/auth/login', { email: 'nobody@florem.test', password: 'guess-x-abcdef' });
ok(r.status === 429, 'repeated failed logins are slowed down', r.status);


/* ----- front desk: call-back form, CAPTCHA, inbox, doctors ----- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const solve = c => c.question.match(/(\d+) \+ (\d+)/).slice(1).reduce((a, b) => a + Number(b), 0);
r = await anon('GET', '/api/form-config');
ok(r.status === 200 && r.data.captcha.type === 'builtin' && r.data.challenge?.token, 'form config gives a check question');
let ch = r.data.challenge;
const form = { name: 'Harpreet Kaur', phone: '+91 98765 43210', need: 'Pregnancy care', callTime: 'morning', message: 'First pregnancy, 7 weeks', consent: true };
r = await anon('POST', '/api/queries', { ...form, captchaToken: ch.token, captchaAnswer: solve(ch) });
ok(r.status === 400 && r.data.code === 'captcha', 'form sent in under 3 seconds is refused', JSON.stringify(r.data));
await sleep(3100);
r = await anon('POST', '/api/queries', { ...form, captchaToken: ch.token, captchaAnswer: solve(ch) + 1 });
ok(r.status === 400 && r.data.code === 'captcha', 'wrong check answer is refused');
r = await anon('POST', '/api/queries', { ...form, consent: false, captchaToken: ch.token, captchaAnswer: solve(ch) });
ok(r.status === 422 && r.data.problems.some(p => p.field === 'consent'), 'consent is required');
r = await anon('POST', '/api/queries', { ...form, captchaToken: ch.token, captchaAnswer: solve(ch) });
ok(r.status === 201 && r.data.firstName === 'Harpreet', 'valid call-back request is accepted', JSON.stringify(r.data));
r = await anon('POST', '/api/queries', { ...form, phone: '9876500000', captchaToken: ch.token, captchaAnswer: solve(ch) });
ok(r.status === 400, 'a check token cannot be used twice');
r = await anon('POST', '/api/queries', { ...form, name: 'Bot', website: 'http://spam.example' });
ok(r.status === 201, 'honeypot submissions look accepted to bots');
ch = (await anon('GET', '/api/captcha')).data; await sleep(3100);
r = await anon('POST', '/api/queries', { ...form, captchaToken: ch.token, captchaAnswer: solve(ch) });
ok(r.data.duplicate === true, 'same number twice in 12 hours is not duplicated');

r = await admin('GET', '/api/admin/queries?status=new');
const inbox = r.data.queries;
ok(r.status === 200 && inbox.length === 1 && inbox[0].phone === '9876543210' && inbox[0].callTimeLabel.startsWith('Morning'), 'request shows in the admin inbox (bot one filtered out)', JSON.stringify(r.data).slice(0, 300));
r = await admin('PUT', `/api/admin/queries/${inbox[0].id}`, { status: 'booked', notes: '=Booked with Dr. Swarnima, Tue 11 am' });
ok(r.status === 200 && r.data.query.status === 'booked' && r.data.query.handledByName, 'mark request as booked with a note');
r = await admin('GET', '/api/admin/queries.csv');
ok(typeof r.data === 'string' && r.data.includes('Harpreet Kaur') && r.data.includes(`"'=Booked with Dr. Swarnima`), 'admin can export requests as CSV, notes as plain text');
r = await anon('GET', '/api/admin/queries');
ok(r.status === 401, 'inbox needs sign-in');

r = await admin('POST', '/api/admin/users', { name: 'Front Desk', email: 'desk@florem.test', role: 'editor', worlds: ['mc'], perms: ['queries'] });
const desk = client();
await desk('POST', '/api/auth/login', { email: 'desk@florem.test', password: r.data.tempPassword });
await desk('POST', '/api/auth/password', { current: r.data.tempPassword, next: 'DeskPass2026x' });
r = await desk('GET', '/api/admin/queries?status=all');
ok(r.status === 200, 'staff given request access can see the inbox');
r = await desk('GET', '/api/admin/doctors');
ok(r.status === 403, 'but not the doctors list');
r = await desk('DELETE', `/api/admin/queries/${inbox[0].id}`);
ok(r.status === 403, 'only admins can delete requests');

r = await admin('GET', '/api/admin/doctors');
ok(r.status === 200 && r.data.doctors.length === 8, 'eight doctors from the December 2026 panel');
const docs = r.data.doctors;
r = await admin('POST', '/api/admin/doctors', { name: 'Dr. Test Nephro', role: 'Nephrology', world: 'care', timings: 'Mon to Sat, 10 am to 2 pm', bio: 'Kidney care and dialysis.' });
ok(r.status === 201 && r.data.doctor.sortOrder > docs[3].sortOrder, 'add a doctor');
const nd = r.data.doctor;
r = await admin('POST', '/api/admin/doctors/order', { ids: [nd.id, ...docs.map(d => d.id)] });
r = await anon('GET', '/api/doctors');
ok(r.data.doctors[0].name === 'Dr. Test Nephro', 'new order shows on the public site');
r = await admin('PUT', `/api/admin/doctors/${nd.id}`, { ...nd, visible: false });
r = await anon('GET', '/api/doctors');
ok(!r.data.doctors.some(d => d.id === nd.id), 'hidden doctor is not shown publicly');
r = await admin('POST', '/api/admin/upload?scope=doctors&name=doc.webp', webp, { 'content-type': 'image/webp' });
ok(r.status === 201, 'doctor photo upload');
r = await admin('DELETE', `/api/admin/doctors/${nd.id}`);
ok(r.status === 200, 'remove a doctor');

/* ----- analytics ----- */
const ua = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1', 'content-type': 'text/plain' };
for (const body of [{ k: 'v', p: '/', r: 'https://www.google.com/', w: 390, l: 'en' }, { k: 'v', p: '#/blog/fever-in-children', w: 390, l: 'hi', s: 'whatsapp' },
  { k: 'e', n: 'call_click', p: '/', w: 390 }, { k: 'e', n: 'form_start', p: '/', w: 390 }, { k: 'e', n: 'not_allowed', p: '/' }]) {
  await fetch(BASE + '/api/t', { method: 'POST', headers: ua, body: JSON.stringify(body) });
}
await fetch(BASE + '/api/t', { method: 'POST', headers: { 'user-agent': 'Googlebot/2.1', 'content-type': 'text/plain' }, body: JSON.stringify({ k: 'v', p: '/' }) });
r = await admin('GET', '/api/admin/insights?days=30');
ok(r.status === 200 && r.data.totals.views === 2 && r.data.totals.calls === 1 && r.data.totals.form_starts === 1, 'analytics counts views and actions, ignores bots and unknown events', JSON.stringify(r.data.totals));
ok(r.data.sources.some(x => x.name === 'Google') && r.data.sources.some(x => x.name === 'WhatsApp') && r.data.pages.some(p => p.label.startsWith('Article: Fever')), 'insights show sources and article titles');
r = await desk('GET', '/api/admin/insights');
ok(r.status === 403, 'insights need permission');

r = await admin('GET', '/api/admin/stats');
ok(r.data.stats.care && r.data.activity.length > 3 && r.data.queriesNew === 0, 'dashboard stats, activity and new-request count');
r = await admin('POST', '/api/auth/logout');
r = await admin('GET', '/api/auth/me');
ok(r.data.user === null, 'sign out');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
