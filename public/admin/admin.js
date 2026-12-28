// Florem Health Guides editor. Plain JavaScript, no build step.
// Routes: #/<world>/<view>[/<id>]   world = mc (Ob/Gyn) | care (Blue)

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const W = {
  mc: { name: 'Ob/Gyn', long: 'Ob/Gyn blogs', desc: 'Mother and child: pregnancy, gynaecology, newborns and children.' },
  care: { name: 'Blue', long: 'Blue blogs', desc: 'Advanced care: critical care, keyhole surgery, kidney care and pain medicine.' },
};

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  doc: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
  tag: svg('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  image: svg('<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.5-4.5L6 21"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/>'),
  ext: svg('<path d="M14 4h6v6M20 4 10 14M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>'),
  more: svg('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  eye: svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeoff: svg('<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  copy: svg('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  restore: svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  bold: svg('<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>', 'stroke-width="2.4"'),
  italic: svg('<path d="M19 4h-9M14 20H5M15 4 9 20"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  ul: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>'),
  ol: svg('<path d="M10 6h10M10 12h10M10 18h10M4 5h1v4M4 9h2M4 14.5a1 1 0 0 1 2 0c0 1-2 2-2 3.5h2"/>'),
  quote: svg('<path d="M7 7H4v6h3l-1 4M17 7h-3v6h3l-1 4"/>'),
  callout: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3M12 13.5v.01"/>'),
  hr: svg('<path d="M4 12h16"/>'),
  undo: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  redo: svg('<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>'),
  clear: svg('<path d="M4 7V5h13v2M10 5 7 19M5 19h6M15 13l6 6M21 13l-6 6"/>'),
  code: svg('<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>'),
  sparkle: svg('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  logout: svg('<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>'),
  key: svg('<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M14 9l2 2"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>'),
  edit: svg('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>'),
  power: svg('<path d="M12 3v9M6.4 6.4a8 8 0 1 0 11.2 0"/>'),
  move: svg('<path d="M7 7h13M16 3l4 4-4 4M17 17H4M8 13l-4 4 4 4"/>'),
  brief: svg('<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>'),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
  star: svg('<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/>'),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  board: svg('<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>'),
  list: svg('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'),
  phone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  chat: svg('<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/>'),
  inbox: svg('<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5z"/>'),
  doctor: svg('<circle cx="12" cy="7" r="4"/><path d="M5 21v-2a7 7 0 0 1 14 0v2M12 14v4M10 16h4"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  download: svg('<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>'),
  video: svg('<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 11 6-4v10l-6-4z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  alert: svg('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.01"/>'),
  nophone: svg('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2M3 21 21 3"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
};

const state = { user: null, world: 'mc', stats: {}, activity: [], labels: {}, aiLabels: false, dirty: false, lastHash: '' };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

/* ================= API ================= */
async function api(method, path, body, { quiet = false, timeout = 0 } = {}) {
  const headers = { 'x-florem': '1' };
  let payload;
  if (body instanceof Blob) { payload = body; headers['content-type'] = body.type || 'application/octet-stream'; }
  else if (body !== undefined) { payload = JSON.stringify(body); headers['content-type'] = 'application/json'; }
  let res;
  try {
    res = await fetch(`/api/${path}`, { method, headers, body: payload, credentials: 'same-origin', ...(timeout ? { signal: AbortSignal.timeout(timeout) } : {}) });
  } catch (err) {
    const e = new Error(err?.name === 'TimeoutError' ? 'The upload is taking too long. Check the internet and try again.' : 'No connection. Check the internet and try again; your changes are kept on this device.');
    e.status = 0; throw e;
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (res.status === 401 && !quiet && state.user) {
    state.user = null;
    renderLogin({ message: 'Your session ended. Sign in again to carry on.' });
  }
  if (res.status === 403 && data.code === 'must_change_password') renderForcePassword();
  if (!res.ok) {
    const e = new Error(data.error || `Request failed (${res.status}).`);
    e.status = res.status; e.data = data; throw e;
  }
  return data;
}

/* ================= feedback ================= */
function toast(msg, { bad = false, action = null, ms = 4200 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { action.fn(); t.remove(); };
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), bad ? ms + 2500 : ms);
}

function openDialog(html, { wide = false } = {}) {
  const d = $('#dlg');
  d.className = wide ? 'wide' : '';
  d.innerHTML = `<div class="dlg"><button class="icon-btn x" type="button" data-close aria-label="Close">${I.x}</button>${html}</div>`;
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  if (!d.open) d.showModal();
  return d;
}

function confirmDialog({ title, body = '', ok = 'Confirm', danger = false, cancel = 'Cancel' }) {
  return new Promise(resolve => {
    const d = openDialog(`<h2>${esc(title)}</h2>${body ? `<p>${body}</p>` : ''}
      <div class="dlg-acts"><button class="btn btn-line" data-no>${esc(cancel)}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-yes>${esc(ok)}</button></div>`);
    let answered = false;
    const done = v => { answered = true; d.close(); resolve(v); };
    d.querySelector('[data-yes]').onclick = () => done(true);
    d.querySelector('[data-no]').onclick = () => done(false);
    d.addEventListener('close', () => { if (!answered) resolve(false); }, { once: true });
    d.querySelector('[data-yes]').focus();
  });
}

const busy = (btn, on) => { if (!btn) return; btn.classList.toggle('busy', on); btn.disabled = on; };

/* ================= dates ================= */
const fmtDate = d => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(d));
const fmtDateTime = d => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(d));
function ago(d) {
  if (!d) return '';
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 50) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  return fmtDate(d);
}
const toLocalInput = iso => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

/* ================= images ================= */
// Resize in the browser before upload: keeps pages fast on mobile data and
// stays well under the server's 4 MB limit.
async function compress(file, max, quality = 0.82) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { bmp = await createImageBitmap(file); }
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  const toBlob = (type, q) => new Promise(r => c.toBlob(r, type, q));
  let blob = await toBlob('image/webp', quality);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob('image/jpeg', 0.85);
  return { blob, w, h };
}

async function uploadImage(file, world, { thumb = false } = {}) {
  if (!file.type.startsWith('image/')) throw new Error('Choose a photo or image file.');
  if (file.size > 25 * 1024 * 1024) throw new Error('That image is larger than 25 MB. Choose a smaller one.');
  const full = await compress(file, 1800);
  const name = encodeURIComponent(file.name || 'image');
  const up = await api('POST', `admin/upload?world=${world}&name=${name}&w=${full.w}&h=${full.h}`, full.blob, { timeout: 90000 });
  let thumbUrl = up.url;
  if (thumb) {
    const small = await compress(file, 760, 0.78);
    thumbUrl = (await api('POST', `admin/upload?world=${world}&name=${name}-thumb&thumbFor=${up.mediaId}`, small.blob, { timeout: 90000 })).url;
  }
  return { url: up.url, thumbUrl, w: full.w, h: full.h };
}

function pickFile(accept = 'image/*', multiple = false) {
  return new Promise(resolve => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = multiple;
    i.onchange = () => resolve(multiple ? [...i.files] : i.files[0] || null);
    i.click();
  });
}

/* ================= boot ================= */
async function boot() {
  try {
    const me = await api('GET', 'auth/me', undefined, { quiet: true });
    state.aiLabels = me.aiLabels;
    if (!me.user) return renderLogin({ setupNeeded: me.setupNeeded });
    state.user = me.user;
    if (me.user.mustChangePassword) return renderForcePassword();
    start();
  } catch (e) {
    $('#app').innerHTML = `<div class="login-form" style="min-height:100vh"><div style="max-width:440px"><div class="notice bad">${esc(e.message)}</div>
      <button class="btn btn-primary" id="retry">Try again</button></div></div>`;
    $('#retry').onclick = () => location.reload();
  }
}

function loginArt() {
  return `<section class="login-art">
    <img src="/assets/img/florem-logo.png" alt="Florem Hospital">
    <div><h1>The Florem website editor.</h1><p>Publish health articles, keep the doctors list up to date, and answer call-back requests from floremhospital.com. Ob/Gyn and Blue articles are kept in separate workspaces.</p></div>
    <div class="worlds-key"><span><i class="dot mc"></i>Ob/Gyn: mother and child</span><span><i class="dot care"></i>Blue: advanced care</span></div>
  </section>`;
}

function renderLogin({ setupNeeded = false, message = '' } = {}) {
  document.body.dataset.world = 'mc';
  $('#app').innerHTML = `<div class="login">${loginArt()}
  <section class="login-form"><form id="loginForm" novalidate>
    <h2>Sign in</h2><p class="sub">Use the email your admin added you with.</p>
    ${setupNeeded ? `<div class="notice">No accounts exist yet. In Vercel, add <code>ADMIN_EMAIL</code> and <code>ADMIN_PASSWORD</code> (10+ characters) under Settings, Environment Variables, then redeploy. That creates the first admin.</div>` : ''}
    ${message ? `<div class="notice">${esc(message)}</div>` : ''}
    <div class="notice bad" id="loginErr" hidden></div>
    <label class="field"><span>Email</span><input class="input" type="email" name="email" autocomplete="username" required></label>
    <label class="field"><span>Password</span><div class="pw"><input class="input" type="password" name="password" autocomplete="current-password" required>
      <button class="icon-btn" type="button" data-show aria-label="Show password">${I.eye}</button></div></label>
    <button class="btn btn-primary" style="width:100%;height:46px;margin-top:6px" type="submit">Sign in</button>
    <p style="color:var(--muted);font-size:13px;margin-top:18px">Forgot your password? Ask an admin to reset it from Team.</p>
  </form></section></div>`;
  const f = $('#loginForm');
  bindShowPassword(f);
  f.email.focus();
  f.onsubmit = async e => {
    e.preventDefault();
    const err = $('#loginErr'), btn = f.querySelector('[type=submit]');
    err.hidden = true; busy(btn, true);
    try {
      const r = await api('POST', 'auth/login', { email: f.email.value, password: f.password.value }, { quiet: true });
      state.user = r.user;
      if (r.user.mustChangePassword) return renderForcePassword();
      start();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; busy(btn, false); f.password.select(); }
  };
}

function bindShowPassword(root) {
  root.querySelectorAll('[data-show]').forEach(b => (b.onclick = () => {
    const i = b.previousElementSibling, show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.innerHTML = show ? I.eyeoff : I.eye;
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  }));
}

function passwordFields(withCurrent = true, currentLabel = 'Current password') {
  return `${withCurrent ? `<label class="field"><span>${currentLabel}</span><div class="pw"><input class="input" type="password" name="current" autocomplete="current-password" required><button class="icon-btn" type="button" data-show aria-label="Show password">${I.eye}</button></div></label>` : ''}
  <label class="field"><span>New password</span><div class="pw"><input class="input" type="password" name="next" autocomplete="new-password" required minlength="10"><button class="icon-btn" type="button" data-show aria-label="Show password">${I.eye}</button></div><small>At least 10 characters, with letters and numbers.</small></label>
  <label class="field"><span>Type it again</span><input class="input" type="password" name="again" autocomplete="new-password" required></label>`;
}

async function submitPassword(f, errEl) {
  errEl.hidden = true;
  if (f.next.value !== f.again.value) { errEl.textContent = 'The two new passwords are different.'; errEl.hidden = false; return null; }
  const btn = f.querySelector('[type=submit]');
  busy(btn, true);
  try {
    const r = await api('POST', 'auth/password', { current: f.current.value, next: f.next.value });
    return r.user;
  } catch (e) { errEl.textContent = e.message; errEl.hidden = false; return null; }
  finally { busy(btn, false); }
}

function renderForcePassword() {
  document.body.dataset.world = 'mc';
  $('#app').innerHTML = `<div class="login">${loginArt()}<section class="login-form"><form id="pwForm" novalidate>
    <h2>Choose your own password</h2><p class="sub">You signed in with a temporary password. Set one only you know before carrying on.</p>
    <div class="notice bad" id="pwErr" hidden></div>
    ${passwordFields(true, 'Temporary password')}
    <button class="btn btn-primary" style="width:100%;height:46px" type="submit">Save password and continue</button>
    <button class="btn btn-quiet" style="width:100%;margin-top:8px" type="button" id="pwOut">Sign out</button>
  </form></section></div>`;
  const f = $('#pwForm');
  bindShowPassword(f);
  f.current.focus();
  $('#pwOut').onclick = signOut;
  f.onsubmit = async e => {
    e.preventDefault();
    const u = await submitPassword(f, $('#pwErr'));
    if (u) { state.user = u; toast('Password saved.'); start(); }
  };
}

async function signOut() {
  if (state.dirty && !(await confirmDialog({ title: 'Leave without saving?', body: 'Your latest changes to this article have not been saved.', ok: 'Sign out anyway', danger: true }))) return;
  state.dirty = false;
  await api('POST', 'auth/logout').catch(() => {});
  state.user = null;
  location.hash = '';
  renderLogin({ message: 'You have signed out.' });
}

/* ================= shell and routing ================= */
// Hospital staff have no article workspace; their screens use the Ob/Gyn colours.
const writes = () => state.user.worlds.length > 0;
const allowed = w => (writes() ? state.user.worlds.includes(w) : w === 'mc');
const isNurse = () => state.user.role !== 'admin' && state.user.staffRole === 'nurse';
const canOpen = s => (state.user.screens || []).includes(s);
const STAFF_ROLE = { nurse: 'Nurse', front_desk: 'Front desk', on_call: 'On-call', doctor: 'Doctor', clinical_lead: 'Clinical lead' };
const roleName = u => (u.role === 'admin' ? 'Admin' : STAFF_ROLE[u.staffRole] || 'Editor');
const homeView = () => (writes() ? 'articles' : canOpen('emergencies') ? 'emergencies' : canOpen('bookings') ? 'bookings' : ['queries', 'doctors', 'insights', 'media', 'hiring'].find(can) || 'none');
const can = p => state.user.role === 'admin' || (state.user.perms || []).includes(p);
let viewTimer = null;

function start() {
  const fromHash = location.hash.split('/')[1];
  const saved = store.get('fl_world');
  state.world = [fromHash, saved, ...state.user.worlds, 'mc'].find(w => w && W[w] && allowed(w));
  document.body.dataset.world = state.world;
  renderShell();
  if (!location.hash || location.hash === '#' || location.hash === '#/') history.replaceState(null, '', `#/${state.world}/${homeView()}`);
  refreshStats().finally(route);
}

function renderShell() {
  const u = state.user;
  const tile = w => u.worlds.includes(w) ? `<button class="wtile" data-world="${w}" aria-current="${state.world === w}">
      <i class="dot ${w}"></i><b>${W[w].name}</b><small>${w === 'mc' ? 'Mother and child' : 'Advanced care'}</small><em data-count="${w}">–</em></button>` : '';
  $('#app').innerHTML = `
  <div class="mbar"><button class="icon-btn" id="openRail" aria-label="Open menu">${I.menu}</button><img src="/assets/img/florem-logo.png" alt="Florem">
    ${canOpen('emergencies') ? '<a class="mstat" id="mstat" hidden></a>' : ''}
    <div class="mw">${u.worlds.map(w => `<button data-world="${w}" aria-current="${state.world === w}"><i class="dot ${w}"></i>${W[w].name}</button>`).join('')}</div></div>
  <div class="scrim" id="scrim"></div>
  <div class="shell">
    <aside class="rail" id="rail" aria-label="Editor navigation">
      <div class="logo"><img src="/assets/img/florem-logo.png" alt="Florem Hospital"><small>Website<br>editor</small></div>
      ${writes() ? `<div class="wswitch"><p>Workspace</p>${tile('mc')}${tile('care')}</div>` : ''}
      <nav class="rnav">
        ${canOpen('emergencies') ? `<a href="#" data-view="emergencies">${I.phone}Emergencies<em data-emerg></em></a>` : ''}
        ${canOpen('answers') ? `<a href="#" data-view="answers">${I.edit}Questions<em data-waiting></em></a>` : ''}
        ${canOpen('chats') ? `<a href="#" data-view="chats">${I.chat}Chats</a>` : ''}
        ${canOpen('callbacks') ? `<a href="#" data-view="callbacks">${I.inbox}WhatsApp call-backs</a>` : ''}
        ${canOpen('bookings') ? `<a href="#" data-view="bookings">${I.calendar}Bookings</a>` : ''}
        ${canOpen('diaries') ? `<a href="#" data-view="diaries">${I.doctor}Diaries and hours</a>` : ''}
        ${canOpen('report') ? `<a href="#" data-view="report">${I.chart}WhatsApp report</a>` : ''}
        ${u.screens.length && writes() ? '<hr>' : ''}
        ${writes() ? `<a href="#" data-view="articles">${I.doc}Articles</a>
        <a href="#" data-view="new">${I.plus}New article</a>
        <a href="#" data-view="labels">${I.tag}Labels</a>
        <a href="#" data-view="images">${I.image}Images</a>
        <a href="#" data-view="trash">${I.trash}Trash<em data-trash></em></a>` : ''}
        ${can('queries') || can('doctors') || can('insights') || can('hiring') || can('media') ? '<hr>' : ''}
        ${can('queries') ? `<a href="#" data-view="queries">${I.inbox}Call-back requests<em data-qnew></em></a>` : ''}
        ${can('doctors') ? `<a href="#" data-view="doctors">${I.doctor}Doctors</a>` : ''}
        ${can('insights') ? `<a href="#" data-view="insights">${I.chart}Insights</a>` : ''}
        ${can('media') ? `<a href="#" data-view="media">${I.image}Photos &amp; videos</a>` : ''}
        ${can('hiring') ? `<a href="#" data-view="hiring">${I.users}Job applications<em data-newapps></em></a><a href="#" data-view="jobs">${I.brief}Open roles</a>` : ''}
        ${u.role === 'admin' ? `<hr><a href="#" data-view="team">${I.users}Team</a><a href="#" data-view="access">${I.eye}Access log</a>` : ''}
        <hr><a href="/#/blog" target="_blank" rel="noopener">${I.globe}View Health Guides</a>
      </nav>
      <div class="rfoot">
        ${u.role === 'admin' || u.staffRole ? '<div class="clink" id="clink" role="status">Connect: checking…</div>' : ''}
        <button class="who" id="whoBtn"><span class="avatar">${esc(initials(u.name))}</span><span><b>${esc(u.name)}</b><small>${roleName(u)}, account settings</small></span></button>
        <button class="who" id="outBtn" style="color:var(--rail-muted)">${I.logout}<span style="font-size:13.5px">Sign out</span></button>
      </div>
    </aside>
    <main class="main" id="main"></main>
  </div>
  <div class="wflash" id="wflash"><span></span></div>`;
  $$('[data-world]', $('#app')).forEach(b => (b.onclick = () => switchWorld(b.dataset.world)));
  $$('.rnav a[data-view]').forEach(a => (a.onclick = e => { e.preventDefault(); go(`#/${state.world}/${a.dataset.view}`); closeRail(); }));
  $('#openRail').onclick = () => { $('#rail').classList.add('open'); $('#scrim').classList.add('open'); };
  $('#scrim').onclick = closeRail;
  $('#whoBtn').onclick = () => { closeRail(); accountDialog(); };
  $('#outBtn').onclick = signOut;
  paintCounts();
}
const closeRail = () => { $('#rail')?.classList.remove('open'); $('#scrim')?.classList.remove('open'); };

function switchWorld(w) {
  if (!allowed(w) || w === state.world) return;
  const view = location.hash.split('?')[0].split('/')[2] || homeView();
  go(`#/${w}/${['edit', 'new'].includes(view) ? 'articles' : view}`);
  closeRail();
}

function setWorld(w) {
  if (state.world === w && document.body.dataset.world === w) return;
  state.world = w;
  store.set('fl_world', w);
  document.body.dataset.world = w;
  $$('[data-world]', $('#app')).forEach(b => b.setAttribute('aria-current', b.dataset.world === w));
  const f = $('#wflash');
  if (f) { f.querySelector('span').textContent = W[w].long; f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  paintCounts();
}

function go(hash, replace = false) {
  if (replace) { history.replaceState(null, '', hash); route(); }
  else location.hash = hash;
}

addEventListener('hashchange', async () => {
  if (!state.user) return;
  if (state.dirty) {
    const target = location.hash;
    history.replaceState(null, '', state.lastHash);
    if (!(await confirmDialog({ title: 'Leave without saving?', body: 'Your latest changes to this article have not been saved.', ok: 'Leave', cancel: 'Keep editing', danger: true }))) return;
    state.dirty = false;
    history.replaceState(null, '', target);
  }
  route();
});
addEventListener('beforeunload', e => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });

async function route() {
  const [, w, view = homeView(), id] = location.hash.split('?')[0].split('/');
  const vk = view;
  if (!W[w] || !allowed(w)) return go(`#/${state.world}/${homeView()}`, true);
  if (!writes() && ['articles', 'new', 'edit', 'labels', 'images', 'trash'].includes(view)) return go(`#/${w}/${homeView()}`, true);
  setWorld(w);
  state.lastHash = location.hash;
  $$('.rnav a[data-view]').forEach(a => a.setAttribute('aria-current', a.dataset.view === ({ edit: 'articles', chat: 'chats' }[view] || view) ? 'page' : 'false'));
  document.body.classList.toggle('hiring-mode', ['hiring', 'jobs'].includes(view));
  const main = $('#main');
  clearInterval(viewTimer);
  main.innerHTML = '';
  scrollTo(0, 0);
  try {
    if (view === 'emergencies' && canOpen('emergencies')) await viewEmergencies(main);
    else if (view === 'answers' && canOpen('answers')) await viewAnswers(main);
    else if (view === 'callbacks' && canOpen('callbacks')) await viewCallbacks(main);
    else if (view === 'bookings' && canOpen('bookings')) await viewBookings(main);
    else if (view === 'diaries' && canOpen('diaries')) await viewDiaries(main);
    else if (view === 'report' && canOpen('report')) await viewReport(main);
    else if (view === 'chats' && canOpen('chats')) await viewChats(main);
    else if (view === 'chat' && id && canOpen('chats')) await viewChat(main, id);
    else if (view === 'articles') await viewArticles(main);
    else if (view === 'new') await viewEditor(main, null);
    else if (view === 'edit' && id) await viewEditor(main, Number(id));
    else if (view === 'labels') await viewLabels(main);
    else if (view === 'images') await viewImages(main);
    else if (view === 'trash') await viewTrash(main);
    else if (view === 'team' && state.user.role === 'admin') await viewTeam(main);
    else if (view === 'access' && state.user.role === 'admin') await viewAccessLog(main);
    else if (view === 'none') main.innerHTML = '<div class="empty-state"><h3>No screens yet</h3><p>Your account works, but the screens for your role are not ready. Ask an admin if you need something now.</p></div>';
    else if (view === 'queries' && can('queries')) await viewQueries(main);
    else if (view === 'doctors' && can('doctors')) await viewDoctors(main);
    else if (view === 'insights' && can('insights')) await viewInsights(main);
    else if (view === 'media' && can('media')) await viewSiteMedia(main);
    else if (view === 'hiring' && id && can('hiring')) await viewApplication(main, Number(id));
    else if (view === 'hiring' && can('hiring')) await viewHiring(main);
    else if (view === 'jobs' && can('hiring')) await viewJobs(main);
    else go(`#/${w}/${view === homeView() ? 'none' : homeView()}`, true);
  } catch (e) {
    if (e.status !== 401) { main.innerHTML = `<div class="notice bad">${esc(e.message)}</div><button class="btn btn-line" id="reload">Reload</button>`; $('#reload').onclick = () => location.reload(); }
  }
}

// The WhatsApp assistant's link, always in sight: a silent failure would look like a quiet day.
async function refreshLink() {
  if (!$('#clink')) return;
  let r;
  try { r = await api('GET', 'admin/connect', undefined, { timeout: 15_000 }); } catch { r = { link: 'down', message: 'This site did not answer.' }; }
  if (r.link === 'ok') state.waiting = r.waiting;
  paintLink(r.link === 'ok', r.open, r.message);
}
function paintLink(ok, open, message = '') {
  const el = $('#clink');
  if (!el) return;
  const text = ok ? 'Connect: working' : 'Connect: NOT WORKING';
  el.classList.toggle('bad', !ok);
  if (el.textContent !== text) el.textContent = text;
  el.title = ok ? '' : message;
  state.emergencies = ok ? open : '?';
  paintCounts();
}

async function refreshStats() {
  refreshLink();
  try {
    const r = await api('GET', 'admin/stats');
    state.stats = r.stats; state.activity = r.activity; state.queriesNew = r.queriesNew;
    paintCounts();
  } catch { /* counts are optional */ }
  if (can('hiring')) api('GET', 'admin/hiring/summary', undefined, { quiet: true }).then(r => { const el = $('[data-newapps]'); if (el) el.textContent = r.totals.unread || ''; }).catch(() => {});
}

function paintCounts() {
  for (const [w, s] of Object.entries(state.stats)) {
    const el = $(`[data-count="${w}"]`);
    if (el) { el.textContent = s.published; el.title = `${s.published} live, ${s.drafts} drafts`; }
  }
  const t = $('[data-trash]'), s = state.stats[state.world];
  if (t) t.textContent = s?.trash ? s.trash : '';
  const qn = $('[data-qnew]'), n = state.queriesNew || 0;
  if (qn) { qn.textContent = n || ''; qn.classList.toggle('hot', n > 0); }
  const em = $('[data-emerg]'), open = canOpen('emergencies') ? state.emergencies : 0;
  if (em) { em.textContent = open || ''; em.classList.toggle('hot', !!open); }
  const wn = $('[data-waiting]');
  if (wn) wn.textContent = state.waiting || '';
  const ms = $('#mstat');
  if (ms) {
    ms.hidden = !open;
    ms.href = `#/${state.world}/emergencies`;
    ms.textContent = open === '?' ? 'Connect NOT WORKING' : `${open} emergenc${open === 1 ? 'y' : 'ies'}`;
  }
  document.title = `${open === '?' ? 'CONNECT NOT WORKING | ' : open ? `${open} EMERGENC${open === 1 ? 'Y' : 'IES'} | ` : ''}${n ? `(${n}) ` : ''}Website editor | Florem Hospital`;
}
// Keep the new-request count fresh while the editor is open.
setInterval(() => { if (state.user && !document.hidden) refreshStats(); }, 60_000);

async function ensureLabels(world, force = false) {
  if (!state.labels[world] || force) state.labels[world] = (await api('GET', `admin/labels?world=${world}`)).labels;
  return state.labels[world];
}

/* ================= articles ================= */
const STATE_NAME = { published: 'Live', scheduled: 'Scheduled', draft: 'Draft', trash: 'In trash' };
const thumbHtml = p => p.thumbUrl || p.coverUrl ? `<img class="thumb" src="${esc(p.thumbUrl || p.coverUrl)}" alt="" loading="lazy">` : `<span class="thumb empty">${I.image}</span>`;

function labelChips(p, max = 3) {
  const out = [];
  if (p.categoryName) out.push(`<span class="chip cat">${esc(p.categoryName)}</span>`);
  (p.labels || []).slice(0, max).forEach(l => out.push(`<span class="chip">${esc(l.name)}</span>`));
  if ((p.labels || []).length > max) out.push(`<span class="chip">+${p.labels.length - max}</span>`);
  return out.join('');
}

async function viewArticles(main) {
  const world = state.world;
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  let filter = params.get('state') || 'all', search = '', labelId = '';
  const labels = await ensureLabels(world);
  const s = state.stats[world] || {};
  main.innerHTML = `
  <div class="topline"><div><h1>${W[world].long}</h1><p>${W[world].desc}</p></div>
    <a class="btn btn-primary" href="#/${world}/new">${I.plus}New article</a></div>
  <div class="split"><div>
    <div class="filters">
      <div class="seg" role="group" aria-label="Show">
        <button data-f="all">All</button><button data-f="published">Live <em>${s.published ?? ''}</em></button>
        ${s.scheduled ? `<button data-f="scheduled">Scheduled <em>${s.scheduled}</em></button>` : ''}
        <button data-f="draft">Drafts <em>${s.drafts ?? ''}</em></button>
      </div>
      <label class="search"><span class="sr">Search articles</span>${I.search}<input class="input" type="search" placeholder="Search titles and summaries"></label>
      <select class="select" aria-label="Filter by label"><option value="">Any label</option>
        <optgroup label="Categories">${labels.filter(l => l.kind === 'category').map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</optgroup>
        <optgroup label="Labels">${labels.filter(l => l.kind === 'tag').map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('')}</optgroup></select>
    </div>
    <div class="list" id="plist"><div class="empty-state">Loading articles…</div></div>
  </div>
  <aside class="feed" id="feed"><h3>Recent changes</h3><ul></ul></aside></div>`;

  const paintFilter = () => $$('.seg button', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.f === filter));
  paintFilter();
  const load = async () => {
    const qs = new URLSearchParams({ world, state: filter, q: search, ...(labelId ? { label: labelId } : {}) });
    const { posts } = await api('GET', `admin/posts?${qs}`);
    if (state.world !== world) return;
    renderRows(posts);
  };
  const renderRows = posts => {
    const list = $('#plist');
    if (!posts.length) {
      list.innerHTML = `<div class="empty-state"><h3>${search || labelId ? 'Nothing matches' : filter === 'draft' ? 'No drafts' : `No ${W[world].name} articles yet`}</h3>
        <p>${search || labelId ? 'Try another word or clear the label filter.' : 'Start one now. It stays a draft until you publish it.'}</p>
        ${search || labelId ? '' : `<a class="btn btn-primary" href="#/${world}/new">${I.plus}New article</a>`}</div>`;
      return;
    }
    list.innerHTML = `<div class="row head"><span></span><span>Article</span><span class="lab">Labels</span><span class="st">Status</span><span class="upd">Last change</span><span></span></div>` +
      posts.map(p => `<div class="row" data-id="${p.id}" tabindex="0">
        ${thumbHtml(p)}
        <div class="ttl"><b>${esc(p.title || 'Untitled article')}${p.featured ? ' <span class="chip" title="Pinned to the top of Health Guides">Pinned</span>' : ''}</b><span>${esc(p.excerpt || 'No summary yet')}</span>
          <span class="mstate"><i class="state ${p.state}">${STATE_NAME[p.state]}</i>${ago(p.updatedAt)}</span></div>
        <div class="chips lab">${labelChips(p, 1)}</div>
        <span class="st"><i class="state ${p.state}">${STATE_NAME[p.state]}</i>${p.state === 'scheduled' ? `<div class="when">${fmtDateTime(p.publishedAt)}</div>` : ''}</span>
        <span class="when upd"><b>${ago(p.updatedAt)}</b>${esc(p.updatedByName || p.createdByName || 'Florem team')}</span>
        <div class="menu"><button class="icon-btn" data-menu aria-label="More actions">${I.more}</button><div class="menu-pop">
          <button data-act="edit">${I.edit}Edit</button>
          ${p.state === 'published' ? `<a href="/blog/${esc(p.slug)}" target="_blank" rel="noopener">${I.ext}View on site</a>` : ''}
          <button data-act="dup">${I.copy}Duplicate</button>
          <button data-act="trash" class="bad">${I.trash}Move to trash</button></div></div>
      </div>`).join('');
    $$('.row[data-id]', list).forEach(row => {
      const id = Number(row.dataset.id), post = posts.find(x => x.id === id);
      row.onclick = e => { if (!e.target.closest('.menu')) go(`#/${world}/edit/${id}`); };
      row.onkeydown = e => { if (e.key === 'Enter' && e.target === row) go(`#/${world}/edit/${id}`); };
      bindMenu(row, {
        edit: () => go(`#/${world}/edit/${id}`),
        dup: async () => { const r = await api('POST', `admin/posts/${id}/duplicate`); toast('Copy created as a draft.'); go(`#/${world}/edit/${r.post.id}`); },
        trash: () => trashPost(post, () => { load(); refreshStats(); }),
      });
    });
  };
  $$('.seg button', main).forEach(b => (b.onclick = () => { filter = b.dataset.f; paintFilter(); history.replaceState(null, '', `#/${world}/articles${filter !== 'all' ? `?state=${filter}` : ''}`); state.lastHash = location.hash; load(); }));
  $('.search input', main).oninput = debounce(e => { search = e.target.value.trim(); load(); }, 250);
  $('.filters .select', main).onchange = e => { labelId = e.target.value; load(); };
  await load();
  paintFeed();
}

function paintFeed() {
  const ul = $('#feed ul');
  if (!ul) return;
  const items = state.activity.filter(a => a.world === state.world).slice(0, 8);
  ul.innerHTML = items.length ? items.map(a => `<li><b>${esc(a.user_name || 'Someone')}</b> ${esc(a.action)} ${a.post_id ? `<a href="#/${a.world}/edit/${a.post_id}">${esc(a.detail)}</a>` : esc(a.detail)}<small>${ago(a.at)}</small></li>`).join('')
    : '<li style="color:var(--muted)">Edits, publishing and label changes show here.</li>';
}

function bindMenu(root, actions) {
  const m = root.querySelector('.menu');
  if (!m) return;
  m.querySelector('[data-menu]').onclick = e => {
    e.stopPropagation();
    const was = m.classList.contains('open');
    $$('.menu.open').forEach(x => x.classList.remove('open'));
    if (!was) m.classList.add('open');
  };
  m.querySelectorAll('[data-act]').forEach(b => (b.onclick = async e => {
    e.stopPropagation(); m.classList.remove('open');
    try { await actions[b.dataset.act]?.(); } catch (ex) { toast(ex.message, { bad: true }); }
  }));
}
document.addEventListener('click', e => { if (!e.target.closest('.menu')) $$('.menu.open').forEach(x => x.classList.remove('open')); });

async function trashPost(post, after) {
  const live = post.state === 'published' || post.state === 'scheduled';
  if (!(await confirmDialog({
    title: 'Move this article to the trash?',
    body: `"${esc(post.title || 'Untitled article')}"${live ? ' will come off the website straight away.' : ''} You can restore it from Trash later.`,
    ok: 'Move to trash', danger: true,
  }))) return false;
  await api('DELETE', `admin/posts/${post.id}`);
  toast('Moved to trash.', { action: { label: 'Undo', fn: async () => { await api('POST', `admin/posts/${post.id}/restore`); toast('Restored as a draft.'); after?.(); refreshStats(); } } });
  after?.();
  return true;
}

/* ================= editor ================= */
function blankPost(world) {
  return { id: null, world, status: 'draft', state: 'draft', title: '', excerpt: '', body: '', coverUrl: '', thumbUrl: '', coverAlt: '', categoryId: null,
    labelIds: [], author: 'Florem care team', reviewer: '', featured: false, publishedAt: null, slug: '' };
}

async function viewEditor(main, id) {
  const world = state.world;
  const labels = await ensureLabels(world);
  const loaded = id ? await api('GET', `admin/posts/${id}`) : null;
  let post = loaded?.post || blankPost(world);
  const { doctors } = await api('GET', 'admin/doctor-options');
  if (post.deletedAt) { toast('That article is in the trash. Restore it first.', { bad: true }); return go(`#/${world}/trash`, true); }
  if (post.world !== world) return go(`#/${post.world}/edit/${post.id}`, true);

  const ed = { post, labelIds: new Set(post.labelIds), htmlMode: false, savedRange: null,
    lang: 'en', trs: loaded?.translations || {}, buf: {}, dirty: new Set() };
  const backupKey = () => `fl_backup_${ed.post.id || 'new-' + world}`;
  const cats = labels.filter(l => l.kind === 'category'), tags = labels.filter(l => l.kind === 'tag');
  const bothWorlds = state.user.worlds.length > 1;

  main.innerHTML = `
  <div class="ed-top">
    <a class="icon-btn" href="#/${world}/articles" aria-label="Back to articles">${I.back}</a>
    <div class="savestate" id="saveState"></div>
    <button class="btn btn-quiet btn-sm" id="histBtn" hidden>${I.restore}<span>History</span></button>
    <button class="btn btn-quiet btn-sm" id="previewBtn">${I.eye}<span>Preview</span></button>
    <a class="btn btn-quiet btn-sm" id="liveBtn" target="_blank" rel="noopener" hidden>${I.ext}<span>View live</span></a>
    <button class="btn btn-line" id="saveBtn">Save draft</button>
    <button class="btn btn-primary" id="pubBtn">Publish</button>
  </div>
  <div class="notice" id="backupNote" hidden></div>
  <div class="ed-grid">
    <div class="canvas">
      <div class="langtabs" role="tablist" aria-label="Language" id="langTabs">
        <button role="tab" data-l="en" aria-selected="true">English</button><button role="tab" data-l="hi" aria-selected="false" lang="hi">हिन्दी</button><button role="tab" data-l="pa" aria-selected="false" lang="pa">ਪੰਜਾਬੀ</button>
      </div>
      <div class="cover" id="cover" tabindex="0" role="button" aria-label="Cover image"></div>
      <div class="alt-row en-only"><input class="input" id="coverAlt" maxlength="300" placeholder="Describe the cover photo (for screen readers), e.g. Mother holding her newborn in the ward" value="${esc(post.coverAlt)}"></div>
      <textarea class="t-title" id="title" rows="1" maxlength="200" placeholder="Article title">${esc(post.title)}</textarea>
      <textarea class="t-ex" id="excerpt" rows="1" maxlength="300" placeholder="One-line summary. Shows on cards and when the link is shared.">${esc(post.excerpt)}</textarea>
      <div class="counter" id="exCount"></div>
      <div class="toolbar" id="toolbar" role="toolbar" aria-label="Formatting">
        <select class="select" id="blockSel" aria-label="Text style">
          <option value="p">Paragraph</option><option value="h2">Heading</option><option value="h3">Subheading</option><option value="lead">Intro paragraph</option>
        </select><span class="sep"></span>
        <button data-cmd="bold" title="Bold (Ctrl+B)" aria-label="Bold">${I.bold}</button>
        <button data-cmd="italic" title="Italic (Ctrl+I)" aria-label="Italic">${I.italic}</button>
        <button data-cmd="link" title="Link (Ctrl+K)" aria-label="Link">${I.link}</button><span class="sep"></span>
        <button data-cmd="insertUnorderedList" title="Bulleted list" aria-label="Bulleted list">${I.ul}</button>
        <button data-cmd="insertOrderedList" title="Numbered list" aria-label="Numbered list">${I.ol}</button>
        <button data-cmd="callout" title="Highlight box" aria-label="Highlight box">${I.callout}</button>
        <button data-cmd="quote" title="Quote" aria-label="Quote">${I.quote}</button>
        <button data-cmd="image" title="Insert image" aria-label="Insert image">${I.image}</button>
        <button data-cmd="hr" title="Divider" aria-label="Divider">${I.hr}</button><span class="sep"></span>
        <button data-cmd="undo" title="Undo" aria-label="Undo">${I.undo}</button>
        <button data-cmd="redo" title="Redo" aria-label="Redo">${I.redo}</button>
        <button data-cmd="clear" title="Clear formatting" aria-label="Clear formatting">${I.clear}</button>
        <span class="grow"></span>
        <button data-cmd="html" title="Edit HTML" aria-label="Edit HTML">${I.code}</button>
      </div>
      <div class="prose" id="body" contenteditable="true" data-ph="Start writing. Use Heading for each section so readers can jump around." spellcheck="true"></div>
      <textarea class="html-src" id="htmlSrc" hidden spellcheck="false" aria-label="Article HTML"></textarea>
      <div class="wc" id="wc"></div>
    </div>

    <aside class="side">
      <div class="box problems" id="problems" hidden><h3>Before this can go live</h3><ul></ul></div>
      <div class="box tr-only" id="trBox"><h3 id="trHead">Hindi version</h3>
        <p class="hint">Uses the same cover, category, labels and author as the English article. People reading the site in this language see this version once it is live. Until then they see the English article.</p>
        <div class="danger-zone"><button class="btn btn-line btn-sm" id="copyEn" type="button">${I.copy}Start from the English text</button>
          ${state.aiLabels ? `<button class="btn btn-line btn-sm" id="aiTr" type="button">${I.sparkle}Draft with Claude</button>` : ''}
          <button class="btn btn-line btn-sm" id="trUnpub" type="button" hidden>${I.eyeoff}Unpublish</button></div>
        <small class="hint" style="display:block;margin-top:10px">A doctor or staff member fluent in the language should read every translation before it goes live.</small>
      </div>
      <div class="box en-only"><h3>Publishing</h3>
        <label class="field"><span>Publish date and time</span><input class="input" type="datetime-local" id="pubAt" value="${toLocalInput(post.publishedAt)}">
          <small>Leave empty to publish now. Pick a future time to schedule it.</small></label>
        <label class="toggle"><span>Pin to the top of Health Guides</span><input type="checkbox" id="featured" ${post.featured ? 'checked' : ''}></label>
      </div>
      <div class="box en-only"><h3>Labels <button class="btn btn-quiet btn-sm" id="suggestBtn" type="button">${I.sparkle}Suggest</button></h3>
        <label class="field"><span>Category</span><select class="select" id="category"><option value="">Choose a category</option>
          ${cats.map(c => `<option value="${c.id}" ${c.id === post.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <div class="field tagbox"><span>Labels</span><div class="chips" id="tagChips"></div>
          <input class="input" id="tagInput" placeholder="Add a label" autocomplete="off" aria-autocomplete="list" aria-controls="ac">
          <div class="ac" id="ac" role="listbox"></div>
          <small>Labels help families find related articles. Pick up to 5.</small></div>
        <div class="sugg" id="sugg"></div>
      </div>
      <div class="box en-only"><h3>Details</h3>
        <label class="field"><span>Web address</span><div class="slug"><span>/blog/</span><input class="input" id="slug" value="${esc(post.slug)}" placeholder="made-from-the-title" spellcheck="false"></div>
          <small id="slugHint">Made from the title if left empty.</small></label>
        <label class="field"><span>Written by</span><select class="select" id="authorSel"><option value="">Choose the doctor</option>
          ${doctors.map(d => `<option value="${d.id}" ${d.id === post.authorDoctorId ? 'selected' : ''}>${esc(d.name)}${d.role ? `, ${esc(d.role)}` : ''}${d.visible ? '' : ' (hidden on site)'}</option>`).join('')}</select>
          <small>Only doctors on the Doctors list can be authors.${can('doctors') ? ` <a href="#/${world}/doctors">Manage doctors</a>` : ''}</small></label>
        <label class="field"><span>Medically reviewed by</span><input class="input" id="reviewer" value="${esc(post.reviewer)}" maxlength="160" placeholder="e.g. Dr. Gurpreet Singh Josan, MD"></label>
      </div>
      <div class="box en-only"><h3>More</h3><div class="danger-zone">
        ${bothWorlds ? `<button class="btn btn-line btn-sm" id="moveBtn" type="button">${I.move}Move to ${W[world === 'mc' ? 'care' : 'mc'].name}</button>` : ''}
        <button class="btn btn-line btn-sm" id="dupBtn" type="button">${I.copy}Duplicate</button>
        <button class="btn btn-line btn-sm" id="unpubBtn" type="button" hidden>${I.eyeoff}Unpublish</button>
        <button class="btn btn-danger btn-sm" id="trashBtn" type="button">${I.trash}Move to trash</button>
      </div></div>
    </aside>
  </div>`;

  const body = $('#body'), title = $('#title'), excerpt = $('#excerpt'), htmlSrc = $('#htmlSrc');
  body.innerHTML = post.body || '';
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older browsers */ }

  const autoGrow = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
  [title, excerpt].forEach(el => { autoGrow(el); el.addEventListener('input', () => autoGrow(el)); });
  if (!post.id) title.focus();

  /* ----- dirty tracking, backup and counters ----- */
  const bodyHtml = () => {
    if (ed.htmlMode) return htmlSrc.value;
    if (!body.querySelector('.uploading')) return body.innerHTML;
    const c = body.cloneNode(true);
    c.querySelectorAll('.uploading').forEach(x => x.remove());
    return c.innerHTML;
  };
  const words = () => (bodyHtml().replace(/<[^>]+>/g, ' ').match(/[^\s&;]+/g) || []).length;
  const paintCounts = () => {
    const n = excerpt.value.length;
    $('#exCount').textContent = n ? `${n} characters${n > 220 ? ', try to keep it under 220' : ''}` : '';
    $('#exCount').classList.toggle('over', n > 220);
    const w = words();
    $('#wc').innerHTML = `<span>${w} words</span><span>About ${Math.max(1, Math.round(w / 200))} min read</span>`;
  };
  const backup = debounce(() => { if (ed.lang === 'en') store.set(backupKey(), { at: Date.now(), data: collect() }); }, 1200);
  const markDirty = () => { ed.dirty.add(ed.lang); state.dirty = true; paintState(); paintCounts(); paintTabs(); backup(); };
  const LNAME = { en: 'English', hi: 'Hindi', pa: 'Punjabi' };
  const PH = {
    en: ['Article title', 'One-line summary. Shows on cards and when the link is shared.', 'Start writing. Use Heading for each section so readers can jump around.'],
    hi: ['लेख का शीर्षक (Hindi title)', 'एक पंक्ति का सार (Hindi summary)', 'यहाँ हिन्दी में लेख लिखें या चिपकाएँ। (Write or paste the Hindi article here.)'],
    pa: ['ਲੇਖ ਦਾ ਸਿਰਲੇਖ (Punjabi title)', 'ਇੱਕ ਲਾਈਨ ਦਾ ਸਾਰ (Punjabi summary)', 'ਇੱਥੇ ਪੰਜਾਬੀ ਵਿੱਚ ਲੇਖ ਲਿਖੋ ਜਾਂ ਪੇਸਟ ਕਰੋ। (Write or paste the Punjabi article here.)'],
  };
  const fields = () => ({ title: title.value, excerpt: excerpt.value, body: bodyHtml() });
  function paintTabs() {
    $$('#langTabs button').forEach(b => {
      const l = b.dataset.l, t = ed.trs[l];
      const st = l === 'en' ? (ed.post.id ? ed.post.state : 'draft') : t ? (t.status === 'published' ? 'published' : 'draft') : 'none';
      b.setAttribute('aria-selected', l === ed.lang);
      b.disabled = l !== 'en' && !ed.post.id;
      b.title = l !== 'en' && !ed.post.id ? 'Save the English version first' : '';
      b.dataset.st = st;
      b.classList.toggle('dirty', ed.dirty.has(l));
    });
  }
  function switchLang(l) {
    if (l === ed.lang) return;
    if (ed.htmlMode) toggleHtml(false);
    ed.buf[ed.lang] = fields();
    const src = ed.buf[l] || (l === 'en' ? { title: ed.post.title, excerpt: ed.post.excerpt, body: ed.post.body } : ed.trs[l] || { title: '', excerpt: '', body: '' });
    ed.buf[l] = null;
    title.value = src.title || ''; excerpt.value = src.excerpt || ''; body.innerHTML = src.body || '';
    ed.lang = l;
    main.dataset.lang = l;
    [title.placeholder, excerpt.placeholder] = PH[l]; body.dataset.ph = PH[l][2];
    [title, excerpt, body].forEach(el => (el.lang = l === 'en' ? 'en' : l));
    $('#trHead').textContent = `${LNAME[l]} version`;
    [title, excerpt].forEach(autoGrow);
    showProblems([]); paintTabs(); paintState(); paintCounts();
  }
  $$('#langTabs button').forEach(b => (b.onclick = () => switchLang(b.dataset.l)));
  main.addEventListener('input', e => { if (!e.target.closest('#tagInput')) markDirty(); });
  main.addEventListener('change', e => { if (e.target.matches('select,input[type=checkbox],input[type=datetime-local]')) markDirty(); });

  function paintState() {
    if (ed.lang !== 'en') return paintTrState();
    const p = ed.post, el = $('#saveState');
    const st = p.id ? p.state : 'draft';
    const when = p.updatedAt ? `saved ${ago(p.updatedAt)}${p.updatedByName ? ` by ${esc(p.updatedByName)}` : ''}` : 'not saved yet';
    el.innerHTML = `<i class="state ${st}">${STATE_NAME[st]}</i><span>${state.dirty ? '<b>Unsaved changes</b>' : when}${st === 'scheduled' ? `, goes live ${fmtDateTime(p.publishedAt)}` : ''}</span>`;
    const isLive = p.status === 'published';
    const future = $('#pubAt').value && new Date($('#pubAt').value) > new Date();
    $('#saveBtn').textContent = isLive ? 'Save' : 'Save draft';
    $('#saveBtn').hidden = isLive;
    $('#pubBtn').textContent = isLive ? (future ? 'Update schedule' : 'Update') : future ? 'Schedule' : 'Publish';
    $('#unpubBtn').hidden = !isLive;
    const live = $('#liveBtn');
    live.hidden = p.state !== 'published';
    live.href = `/blog/${p.slug}`;
    $('#dupBtn').hidden = !p.id; $('#trashBtn').hidden = !p.id;
    if ($('#moveBtn')) $('#moveBtn').hidden = !p.id;
    $('#slugHint').textContent = p.state === 'published' ? 'Changing this breaks links people have already shared.' : 'Made from the title if left empty.';
    $('#histBtn').hidden = !p.id;
  }
  function paintTrState() {
    const l = ed.lang, t = ed.trs[l], live = t?.status === 'published';
    const when = t?.updatedAt ? `saved ${ago(t.updatedAt)}${t.updatedByName ? ` by ${esc(t.updatedByName)}` : ''}` : '';
    $('#saveState').innerHTML = `<i class="state ${live ? 'published' : 'draft'}">${LNAME[l]}: ${live ? 'Live' : t ? 'Draft' : 'Not started'}</i><span>${ed.dirty.has(l) ? '<b>Unsaved changes</b>' : when}</span>`;
    $('#saveBtn').hidden = live; $('#saveBtn').textContent = 'Save draft';
    $('#pubBtn').textContent = live ? `Update ${LNAME[l]}` : `Publish ${LNAME[l]}`;
    $('#trUnpub').hidden = !live;
    const lb = $('#liveBtn');
    lb.hidden = !(live && ed.post.state === 'published');
    lb.href = `/${l}/blog/${ed.post.slug}`;
    $('#histBtn').hidden = !ed.post.id;
  }

  const saved = store.get(backupKey());
  if (saved && saved.at > Date.parse(post.updatedAt || 0) + 2000 && JSON.stringify(saved.data.body) !== JSON.stringify(post.body || '') || (saved && !post.id && (saved.data.title || saved.data.body))) {
    const note = $('#backupNote');
    note.hidden = false;
    note.innerHTML = `This device has unsaved changes from ${ago(saved.at)}. <button class="btn btn-sm btn-primary" id="restoreB" style="margin-left:8px">Restore them</button> <button class="btn btn-sm btn-quiet" id="discardB">Discard</button>`;
    $('#restoreB').onclick = () => { applyData(saved.data); note.hidden = true; markDirty(); };
    $('#discardB').onclick = () => { store.del(backupKey()); note.hidden = true; };
  }

  function applyData(d) {
    title.value = d.title || ''; excerpt.value = d.excerpt || ''; body.innerHTML = d.body || '';
    $('#coverAlt').value = d.coverAlt || ''; ed.post.coverUrl = d.coverUrl; ed.post.thumbUrl = d.thumbUrl;
    $('#category').value = d.categoryId || ''; ed.labelIds = new Set(d.labelIds || []);
    $('#slug').value = d.slug || ''; $('#authorSel').value = d.authorDoctorId || ''; $('#reviewer').value = d.reviewer || '';
    $('#featured').checked = !!d.featured; $('#pubAt').value = toLocalInput(d.publishedAt);
    [title, excerpt].forEach(autoGrow); paintCover(); paintTags(); paintCounts();
  }

  function collect(status) {
    const at = $('#pubAt').value;
    const f = ed.lang === 'en' ? fields() : ed.buf.en || { title: ed.post.title, excerpt: ed.post.excerpt, body: ed.post.body };
    return {
      world: ed.post.world, title: f.title, excerpt: f.excerpt, body: f.body, slug: $('#slug').value.trim(),
      coverUrl: ed.post.coverUrl || '', thumbUrl: ed.post.thumbUrl || '', coverAlt: $('#coverAlt').value,
      categoryId: Number($('#category').value) || null, labelIds: [...ed.labelIds],
      authorDoctorId: Number($('#authorSel').value) || null, reviewer: $('#reviewer').value, featured: $('#featured').checked,
      publishedAt: at ? new Date(at).toISOString() : null, status: status ?? ed.post.status, expectedUpdatedAt: ed.post.updatedAt || undefined,
    };
  }

  /* ----- saving ----- */
  const FIELD_EL = { title: '#title', excerpt: '#excerpt', cover: '#cover', coverAlt: '#coverAlt', category: '#category', body: '#body', slug: '#slug', author: '#authorSel' };
  function showProblems(list) {
    $$('.invalid', main).forEach(x => x.classList.remove('invalid'));
    const box = $('#problems');
    box.hidden = !list?.length;
    if (!list?.length) return;
    box.querySelector('ul').innerHTML = list.map(p => `<li>${esc(p.message)}</li>`).join('');
    list.forEach(p => $(FIELD_EL[p.field] || '#none')?.classList.add('invalid'));
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function save(status, btn) {
    if (ed.htmlMode) toggleHtml(false);
    if (ed.lang !== 'en') return saveTr(status, btn);
    busy(btn, true);
    try {
      const data = collect(status);
      const r = ed.post.id ? await api('PUT', `admin/posts/${ed.post.id}`, data) : await api('POST', 'admin/posts', data);
      const wasNew = !ed.post.id, wasLive = ed.post.status === 'published';
      store.del(backupKey());
      ed.post = r.post;
      ed.dirty.delete('en'); ed.buf.en = null;
      state.dirty = ed.dirty.size > 0;
      paintTabs();
      $('#slug').value = r.post.slug;
      body.innerHTML = r.post.body;
      showProblems([]);
      paintState(); paintCounts();
      if (wasNew) { history.replaceState(null, '', `#/${world}/edit/${r.post.id}`); state.lastHash = location.hash; }
      const msg = r.post.state === 'scheduled' ? `Scheduled for ${fmtDateTime(r.post.publishedAt)}.`
        : r.post.state === 'published' ? (wasLive ? 'Updated. The site shows the change within a minute.' : 'Published. It appears on the site within a minute.')
        : wasLive ? 'Unpublished. It is now a draft and hidden from the site.' : 'Draft saved.';
      toast(msg, r.post.state === 'published' ? { action: { label: 'View', fn: () => open(`/blog/${r.post.slug}`, '_blank') } } : {});
      refreshStats();
      return true;
    } catch (e) {
      if (e.data?.problems) { showProblems(e.data.problems); toast(e.message, { bad: true }); }
      else if (e.data?.code === 'conflict') {
        const reload = await confirmDialog({ title: 'Someone else changed this article', body: esc(e.message), ok: 'Load their version', cancel: 'Keep my changes on screen' });
        if (reload) { state.dirty = false; route(); }
      } else toast(e.message, { bad: true });
      return false;
    } finally { busy(btn, false); }
  }

  async function saveTr(status, btn) {
    const l = ed.lang, cur = ed.trs[l];
    busy(btn, true);
    try {
      const r = await api('PUT', `admin/posts/${ed.post.id}/translations/${l}`, { ...fields(), status: status ?? cur?.status ?? 'draft', expectedUpdatedAt: cur?.updatedAt });
      const wasLive = cur?.status === 'published';
      ed.trs[l] = r.translation;
      ed.dirty.delete(l); state.dirty = ed.dirty.size > 0;
      body.innerHTML = r.translation.body;
      showProblems([]); paintTabs(); paintState();
      const live = r.translation.status === 'published';
      toast(live ? `${LNAME[l]} version ${wasLive ? 'updated' : 'published'}.${ed.post.state === 'published' ? '' : ' It shows once the English article is live.'}` : wasLive ? `${LNAME[l]} version unpublished. Readers see the English article.` : `${LNAME[l]} draft saved.`,
        live && ed.post.state === 'published' ? { action: { label: 'View', fn: () => open(`/${l}/blog/${ed.post.slug}`, '_blank') } } : {});
      return true;
    } catch (e) {
      if (e.data?.problems) { showProblems(e.data.problems); toast(e.message, { bad: true }); }
      else if (e.data?.code === 'conflict') {
        if (await confirmDialog({ title: 'Someone else changed this translation', body: esc(e.message), ok: 'Load their version', cancel: 'Keep my changes on screen' })) { state.dirty = false; route(); }
      } else toast(e.message, { bad: true });
      return false;
    } finally { busy(btn, false); }
  }
  $('#trUnpub').onclick = async e => {
    if (await confirmDialog({ title: `Unpublish the ${LNAME[ed.lang]} version?`, body: 'Readers of this language will see the English article instead.', ok: 'Unpublish', danger: true })) saveTr('draft', e.currentTarget);
  };
  $('#copyEn').onclick = async () => {
    const en = ed.buf.en || { title: ed.post.title, excerpt: ed.post.excerpt, body: ed.post.body };
    if ((title.value || excerpt.value || body.textContent.trim()) && !(await confirmDialog({ title: 'Replace what is here?', body: 'The English text will replace the text in this tab, so you can translate it paragraph by paragraph.', ok: 'Replace' }))) return;
    title.value = en.title; excerpt.value = en.excerpt; body.innerHTML = en.body;
    [title, excerpt].forEach(autoGrow); markDirty();
  };
  $('#aiTr')?.addEventListener('click', async e => {
    const en = ed.buf.en || { title: ed.post.title, excerpt: ed.post.excerpt, body: ed.post.body };
    if ((title.value || body.textContent.trim()) && !(await confirmDialog({ title: 'Replace what is here?', body: `Claude's draft will replace the text in this tab.`, ok: 'Replace' }))) return;
    busy(e.currentTarget, true);
    try {
      const r = await api('POST', 'admin/translate', { lang: ed.lang, ...en });
      title.value = r.title; excerpt.value = r.excerpt; body.innerHTML = r.body;
      [title, excerpt].forEach(autoGrow); markDirty();
      toast('Draft ready. Read it carefully, fix anything that sounds wrong, then publish.');
    } catch (ex) { toast(ex.message, { bad: true }); }
    finally { busy(e.currentTarget, false); }
  });
  $('#histBtn').onclick = () => openHistory();

  /* ----- version history ----- */
  const ACTION = { created: 'Created', published: 'Published', updated: 'Saved', unpublished: 'Unpublished', moved: 'Moved workspace', original: 'Original version', saved: 'Saved' };
  async function openHistory() {
    const l = ed.lang;
    const { revisions } = await api('GET', `admin/posts/${ed.post.id}/revisions?lang=${l}`);
    const d = openDialog(`<h2>Version history${l !== 'en' ? `, ${LNAME[l]}` : ''}</h2>
      <p>Every save is kept (the latest 80). Open a version to read it or compare it with what is in the editor now, then restore it if you need it back.</p>
      <div class="hist"><ol class="hlist">${revisions.length ? revisions.map((r, i) => `<li><button type="button" data-id="${r.id}"><b>${fmtDateTime(r.saved_at)}</b>
        <span>${esc(ACTION[r.action] || r.action)}${r.saved_by_name ? ` by ${esc(r.saved_by_name)}` : ''}</span>${i === 0 ? '<em>Latest save</em>' : ''}</button></li>`).join('')
        : '<li class="empty">No saved versions yet. Versions appear here each time you save.</li>'}</ol>
      <div class="hview" id="hview"><p class="muted">Choose a version on the left.</p></div></div>`, { wide: true });
    $$('.hlist button', d).forEach(b => (b.onclick = async () => {
      $$('.hlist button', d).forEach(x => x.classList.toggle('on', x === b));
      const { revision: rv } = await api('GET', `admin/posts/${ed.post.id}/revisions/${b.dataset.id}`);
      let compare = false;
      const paint = () => {
        const now = fields();
        $('#hview', d).innerHTML = `<div class="hbar"><label class="toggle"><span>Compare with the editor now</span><input type="checkbox" id="hcmp" ${compare ? 'checked' : ''}></label>
          <button class="btn btn-primary btn-sm" id="hrestore" type="button">${I.restore}Restore this version</button></div>
          ${compare ? '<p class="hkey"><span class="k-del">In this version, not in the editor</span><span class="k-ins">In the editor, not in this version</span></p>' : ''}
          <div class="prose hprose" lang="${l}">
            ${compare && rv.title !== now.title ? `<h2 class="t"><del>${esc(rv.title)}</del><br><ins>${esc(now.title)}</ins></h2>` : `<h2 class="t">${esc(rv.title || 'Untitled')}</h2>`}
            ${compare && rv.excerpt !== now.excerpt ? `<p class="ex"><del>${esc(rv.excerpt)}</del> <ins>${esc(now.excerpt)}</ins></p>` : `<p class="ex">${esc(rv.excerpt)}</p>`}
            ${compare ? diffHtml(rv.body, now.body) : rv.body}
          </div>`;
        $('#hcmp', d).onchange = e => { compare = e.target.checked; paint(); };
        $('#hrestore', d).onclick = () => {
          title.value = rv.title; excerpt.value = rv.excerpt; body.innerHTML = rv.body;
          if (l === 'en') {
            if (rv.coverUrl) { ed.post.coverUrl = rv.coverUrl; ed.post.thumbUrl = rv.coverUrl; }
            $('#coverAlt').value = rv.coverAlt || '';
            $('#category').value = rv.categoryId || '';
            ed.labelIds = new Set(rv.labelIds || []);
            $('#authorSel').value = rv.authorDoctorId || '';
            paintCover(); paintTags();
          }
          [title, excerpt].forEach(autoGrow); markDirty(); d.close();
          toast('That version is back in the editor. Save or publish to keep it.');
        };
      };
      paint();
    }));
    $('.hlist button', d)?.click();
  }

  $('#saveBtn').onclick = e => save('draft', e.currentTarget);
  $('#pubBtn').onclick = e => save('published', e.currentTarget);
  $('#unpubBtn').onclick = async e => {
    if (await confirmDialog({ title: 'Unpublish this article?', body: 'It will come off the website and become a draft. Shared links will stop working until you publish again.', ok: 'Unpublish', danger: true })) save('draft', e.currentTarget);
  };
  main.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(undefined, ed.post.status === 'published' ? $('#pubBtn') : $('#saveBtn')); }
  });
  $('#dupBtn').onclick = async () => {
    if (state.dirty && !(await save(undefined, $('#saveBtn')))) return;
    const r = await api('POST', `admin/posts/${ed.post.id}/duplicate`);
    toast('Copy created as a draft.');
    go(`#/${world}/edit/${r.post.id}`);
  };
  $('#trashBtn').onclick = async () => {
    const ok = await trashPost(ed.post, () => {});
    if (ok) { state.dirty = false; store.del(backupKey()); refreshStats(); go(`#/${world}/articles`); }
  };
  if ($('#moveBtn')) $('#moveBtn').onclick = async () => {
    const to = world === 'mc' ? 'care' : 'mc';
    if (!(await confirmDialog({
      title: `Move to ${W[to].long}?`,
      body: `The article becomes a draft in ${W[to].name}. Its ${W[world].name} category and labels are removed, so pick new ones there and publish again.`,
      ok: `Move to ${W[to].name}`,
    }))) return;
    try {
      const r = await api('PUT', `admin/posts/${ed.post.id}`, { ...collect('draft'), world: to, categoryId: null, labelIds: [] });
      state.dirty = false; store.del(backupKey());
      toast(`Moved to ${W[to].long}.`);
      refreshStats();
      go(`#/${to}/edit/${r.post.id}`);
    } catch (e) { toast(e.message, { bad: true }); }
  };

  $('#previewBtn').onclick = () => {
    const d = { ...collect(), ...(ed.lang !== 'en' ? fields() : {}) };
    const cat = cats.find(c => c.id === d.categoryId);
    store.set('fl_preview', {
      slug: '__preview', world, title: d.title || 'Untitled article', excerpt: d.excerpt, body: d.body,
      cover: d.coverUrl, thumb: d.thumbUrl, coverAlt: d.coverAlt, category: cat ? { name: cat.name, slug: cat.slug } : null,
      labels: tags.filter(t => ed.labelIds.has(t.id)).map(t => ({ name: t.name, slug: t.slug })),
      author: doctors.find(x => x.id === d.authorDoctorId)?.name || 'Florem care team', authorRole: doctors.find(x => x.id === d.authorDoctorId)?.role || '', reviewer: d.reviewer, readMinutes: Math.max(1, Math.round(words() / 200)), publishedAt: d.publishedAt || new Date().toISOString(),
    });
    open(`${ed.lang !== 'en' ? `/${ed.lang}/` : '/'}?preview=local#/blog/__preview`, '_blank');
  };

  /* ----- cover ----- */
  function paintCover(progress = null) {
    const c = $('#cover'), url = ed.post.coverUrl;
    c.classList.toggle('has', !!url);
    c.innerHTML = url
      ? `<img src="${esc(url)}" alt=""><div class="tools"><button class="btn btn-sm" data-c="pick" aria-label="Choose from uploads">${I.image}<span>From uploads</span></button><button class="btn btn-sm" data-c="replace" aria-label="Replace">${I.upload}<span>Replace</span></button><button class="btn btn-sm" data-c="remove" aria-label="Remove cover">${I.x}<span>Remove</span></button></div>`
      : `<div class="ph">${I.upload}<b>Add a cover image</b>Drop a photo here or click to choose. Wide photos work best.<div style="margin-top:12px"><button class="btn btn-line btn-sm" data-c="pick">${I.image}Choose from uploads</button></div></div>`;
    if (progress !== null) c.insertAdjacentHTML('beforeend', `<div class="prog" style="width:${progress}%"></div>`);
  }
  async function setCoverFile(file) {
    if (!file) return;
    try {
      paintCover(15);
      const up = await uploadImage(file, world, { thumb: true });
      ed.post.coverUrl = up.url; ed.post.thumbUrl = up.thumbUrl;
      paintCover(); markDirty();
      if (!$('#coverAlt').value) $('#coverAlt').focus();
    } catch (e) { paintCover(); toast(e.message, { bad: true }); }
  }
  paintCover();
  const cover = $('#cover');
  cover.onclick = async e => {
    const act = e.target.closest('[data-c]')?.dataset.c;
    if (act === 'remove') { ed.post.coverUrl = ''; ed.post.thumbUrl = ''; paintCover(); markDirty(); return; }
    if (act === 'pick') {
      const m = await mediaPicker(world);
      if (m) { ed.post.coverUrl = m.url; ed.post.thumbUrl = m.thumb_url || m.url; paintCover(); markDirty(); }
      return;
    }
    if (act === 'replace' || !ed.post.coverUrl) setCoverFile(await pickFile());
  };
  cover.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === cover) { e.preventDefault(); cover.click(); } };
  cover.ondragover = e => { e.preventDefault(); cover.classList.add('drag'); };
  cover.ondragleave = () => cover.classList.remove('drag');
  cover.ondrop = e => { e.preventDefault(); cover.classList.remove('drag'); setCoverFile(e.dataTransfer.files[0]); };

  /* ----- rich text ----- */
  const sel = () => window.getSelection();
  const saveRange = () => { const s = sel(); if (s.rangeCount && body.contains(s.anchorNode)) ed.savedRange = s.getRangeAt(0).cloneRange(); };
  const restoreRange = () => { body.focus(); if (ed.savedRange) { const s = sel(); s.removeAllRanges(); s.addRange(ed.savedRange); } };
  const currentBlock = () => {
    let n = sel().anchorNode;
    if (!n || !body.contains(n)) return null;
    while (n && n.parentNode !== body) n = n.parentNode;
    return n && n.nodeType === 1 ? n : null;
  };
  const exec = (cmd, val = null) => { body.focus(); document.execCommand(cmd, false, val); markDirty(); paintToolbar(); };

  function paintToolbar() {
    if (ed.htmlMode) return;
    ['bold', 'italic', 'insertUnorderedList', 'insertOrderedList'].forEach(c => {
      const b = $(`[data-cmd="${c}"]`);
      try { b?.setAttribute('aria-pressed', document.queryCommandState(c)); } catch { /* unsupported */ }
    });
    const blk = currentBlock();
    const tag = blk?.tagName;
    $('#blockSel').value = tag === 'H2' ? 'h2' : tag === 'H3' ? 'h3' : blk?.classList?.contains('lead') ? 'lead' : 'p';
    $('[data-cmd="callout"]').setAttribute('aria-pressed', !!blk?.classList?.contains('callout'));
    $('[data-cmd="quote"]').setAttribute('aria-pressed', tag === 'BLOCKQUOTE');
  }
  document.addEventListener('selectionchange', () => { if (document.activeElement === body) { saveRange(); paintToolbar(); } });

  $('#blockSel').onchange = e => {
    const v = e.target.value;
    restoreRange();
    document.execCommand('formatBlock', false, v === 'lead' ? 'p' : v);
    const blk = currentBlock();
    if (blk) blk.classList.toggle('lead', v === 'lead');
    if (blk && !blk.className) blk.removeAttribute('class');
    markDirty(); paintToolbar();
  };

  async function insertLink() {
    saveRange();
    const existing = sel().anchorNode?.parentElement?.closest('a');
    const d = openDialog(`<h2>${existing ? 'Edit link' : 'Add a link'}</h2>
      <form id="lf"><label class="field"><span>Web address</span><input class="input" name="url" placeholder="https:// or a page on this site like /#/blog" value="${esc(existing?.getAttribute('href') || '')}" required></label>
      <div class="dlg-acts">${existing ? '<button type="button" class="btn btn-quiet" data-unlink>Remove link</button>' : ''}<button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Save link</button></div></form>`);
    const f = d.querySelector('#lf');
    f.url.focus();
    d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
    d.querySelector('[data-unlink]')?.addEventListener('click', () => { d.close(); restoreRange(); if (existing) { const r = document.createRange(); r.selectNodeContents(existing); sel().removeAllRanges(); sel().addRange(r); } exec('unlink'); });
    f.onsubmit = e => {
      e.preventDefault();
      let url = f.url.value.trim();
      if (!/^(https?:|mailto:|tel:|\/|#)/i.test(url)) url = 'https://' + url;
      d.close(); restoreRange();
      if (existing) existing.setAttribute('href', url);
      else if (sel().isCollapsed) document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(url.replace(/^https?:\/\//, ''))}</a>`);
      else document.execCommand('createLink', false, url);
      $$('a', body).forEach(a => { if (/^https?:/i.test(a.getAttribute('href')) && !a.href.startsWith(location.origin)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } });
      markDirty();
    };
  }

  function toggleCallout() {
    restoreRange();
    const blk = currentBlock();
    if (!blk) return;
    let next;
    if (blk.classList.contains('callout')) { next = document.createElement('p'); next.innerHTML = blk.innerHTML; }
    else if (blk.tagName === 'UL' || blk.tagName === 'OL') { toast('Highlight boxes work on paragraphs. Put the list after a highlighted paragraph.'); return; }
    else { next = document.createElement('div'); next.className = 'callout'; next.innerHTML = blk.innerHTML; }
    blk.replaceWith(next);
    const r = document.createRange(); r.selectNodeContents(next); r.collapse(false); sel().removeAllRanges(); sel().addRange(r);
    markDirty(); paintToolbar();
  }

  // Inline images. The placeholder is a real element we keep a reference to,
  // so it can always be replaced or removed, whatever the browser does to the
  // surrounding text.
  async function insertImageFiles(files) {
    const imgs = [...(files || [])].filter(f => f?.type?.startsWith('image/'));
    if (!imgs.length) return;
    let anchor = null;
    if (ed.savedRange && body.contains(ed.savedRange.startContainer)) {
      let n = ed.savedRange.startContainer;
      while (n && n.parentNode !== body) n = n.parentNode;
      anchor = n && n.parentNode === body ? n : null;
    }
    for (const file of imgs) {
      const ph = document.createElement('figure');
      ph.className = 'uploading';
      ph.contentEditable = 'false';
      ph.innerHTML = `<div class="upbox"><span class="upspin"></span>Uploading ${esc(file.name || 'image')}…</div>`;
      if (anchor) anchor.after(ph); else body.appendChild(ph);
      anchor = ph;
      try {
        const up = await uploadImage(file, world);
        const meta = await imageMetaDialog({ alt: '', caption: '' }, up.url);
        if (!ph.isConnected) continue; // removed while uploading
        const fig = document.createElement('figure');
        fig.innerHTML = `<img src="${esc(up.url)}" alt="${esc(meta.alt || '')}" width="${up.w}" height="${up.h}">${meta.caption ? `<figcaption>${esc(meta.caption)}</figcaption>` : ''}`;
        ph.replaceWith(fig);
        anchor = fig;
        if (!fig.nextElementSibling) fig.insertAdjacentHTML('afterend', '<p><br></p>');
        markDirty();
      } catch (e) {
        ph.remove();
        toast(`${file.name || 'Image'}: ${e.message}`, { bad: true });
      }
    }
  }

  function imageMetaDialog({ alt, caption }, src, allowRemove = false) {
    return new Promise(resolve => {
      const d = openDialog(`<h2>${allowRemove ? 'Edit image' : 'Describe this image'}</h2>
        <img src="${esc(src)}" alt="" style="border-radius:12px;max-height:220px;width:100%;object-fit:cover;margin-bottom:14px">
        <form id="imf"><label class="field"><span>What does it show?</span><input class="input" name="alt" value="${esc(alt)}" placeholder="e.g. Ultrasound scan room at Florem"><small>Read aloud to people using screen readers.</small></label>
        <label class="field"><span>Caption (optional)</span><input class="input" name="caption" value="${esc(caption)}"></label>
        <div class="dlg-acts">${allowRemove ? '<button type="button" class="btn btn-danger" data-rm>Remove image</button>' : ''}<button class="btn btn-primary">Done</button></div></form>`);
      const f = d.querySelector('#imf');
      let result = { alt, caption };
      f.alt.focus();
      f.onsubmit = e => { e.preventDefault(); result = { alt: f.alt.value.trim(), caption: f.caption.value.trim() }; d.close(); };
      d.querySelector('[data-rm]')?.addEventListener('click', () => { result = { remove: true }; d.close(); });
      d.addEventListener('close', () => resolve(result), { once: true });
    });
  }

  body.addEventListener('click', async e => {
    const img = e.target.closest('figure img, img');
    if (!img || !body.contains(img)) return;
    const fig = img.closest('figure');
    const cap = fig?.querySelector('figcaption');
    img.classList.add('sel');
    const r = await imageMetaDialog({ alt: img.alt, caption: cap?.textContent || '' }, img.src, true);
    img.classList.remove('sel');
    if (r.remove) { (fig || img).remove(); markDirty(); return; }
    img.alt = r.alt;
    if (fig) {
      if (r.caption) { if (cap) cap.textContent = r.caption; else fig.insertAdjacentHTML('beforeend', `<figcaption>${esc(r.caption)}</figcaption>`); }
      else cap?.remove();
    }
    markDirty();
  });

  function toggleHtml(on = !ed.htmlMode) {
    ed.htmlMode = on;
    if (on) { htmlSrc.value = prettyHtml(body.innerHTML); autoGrow(htmlSrc); }
    else body.innerHTML = htmlSrc.value;
    htmlSrc.hidden = !on; body.hidden = on;
    $('[data-cmd="html"]').setAttribute('aria-pressed', on);
    $$('#toolbar button:not([data-cmd="html"]), #blockSel').forEach(b => (b.disabled = on));
  }
  htmlSrc.addEventListener('input', () => autoGrow(htmlSrc));

  $('#toolbar').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
  $('#toolbar').addEventListener('click', e => {
    const b = e.target.closest('button[data-cmd]');
    if (!b) return;
    const c = b.dataset.cmd;
    if (c === 'html') return toggleHtml();
    if (c !== 'image') restoreRange();
    if (c === 'link') return insertLink();
    if (c === 'callout') return toggleCallout();
    if (c === 'quote') { const blk = currentBlock(); return exec('formatBlock', blk?.tagName === 'BLOCKQUOTE' ? 'p' : 'blockquote'); }
    if (c === 'image') { saveRange(); return pickFile('image/*', true).then(insertImageFiles); }
    if (c === 'hr') return exec('insertHorizontalRule');
    if (c === 'clear') { exec('removeFormat'); const blk = currentBlock(); if (blk && /^(H2|H3|BLOCKQUOTE)$/.test(blk.tagName)) exec('formatBlock', 'p'); return; }
    exec(c);
  });
  body.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); insertLink(); }
  });
  body.addEventListener('paste', e => {
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); saveRange(); insertImageFiles(files); return; }
    const html = e.clipboardData?.getData('text/html');
    const text = e.clipboardData?.getData('text/plain');
    e.preventDefault();
    if (html) document.execCommand('insertHTML', false, cleanPaste(html));
    else if (text) document.execCommand('insertHTML', false, text.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join(''));
    markDirty();
  });
  body.addEventListener('dragover', e => { if ([...e.dataTransfer.items].some(i => i.kind === 'file')) e.preventDefault(); });
  body.addEventListener('drop', e => {
    const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    const r = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    if (r) { sel().removeAllRanges(); sel().addRange(r); }
    saveRange(); insertImageFiles(files);
  });

  /* ----- labels ----- */
  function paintTags() {
    $('#tagChips').innerHTML = [...ed.labelIds].map(id => tags.find(t => t.id === id)).filter(Boolean)
      .map(t => `<span class="chip">${esc(t.name)}<button type="button" data-rm="${t.id}" aria-label="Remove ${esc(t.name)}">${I.x}</button></span>`).join('');
    $$('#tagChips [data-rm]').forEach(b => (b.onclick = () => { ed.labelIds.delete(Number(b.dataset.rm)); paintTags(); markDirty(); }));
    $$('#sugg .chip[data-tag]').forEach(c => c.classList.toggle('added', ed.labelIds.has(Number(c.dataset.tag))));
  }
  paintTags();
  const tagInput = $('#tagInput'), ac = $('#ac');
  let acIndex = -1;
  function addTag(id) {
    if (ed.labelIds.size >= 5 && !ed.labelIds.has(id)) { toast('Five labels is the limit. Remove one first.'); return; }
    ed.labelIds.add(id); paintTags(); markDirty();
  }
  async function createTag(name) {
    try {
      const r = await api('POST', 'admin/labels', { world, kind: 'tag', name });
      tags.push(r.label); labels.push(r.label);
      addTag(r.label.id);
      toast(`Label "${r.label.name}" created.`);
    } catch (e) { toast(e.message, { bad: true }); }
  }
  function paintAc() {
    const term = tagInput.value.trim().toLowerCase();
    const hits = tags.filter(t => !ed.labelIds.has(t.id) && (!term || t.name.toLowerCase().includes(term) || t.keywords.includes(term))).slice(0, 8);
    const exact = tags.some(t => t.name.toLowerCase() === term);
    const items = hits.map(t => `<button type="button" role="option" data-id="${t.id}">${esc(t.name)}<small>${t.count} article${t.count === 1 ? '' : 's'}</small></button>`);
    if (term.length > 1 && !exact) items.push(`<button type="button" role="option" data-new="${esc(tagInput.value.trim())}">Create "${esc(tagInput.value.trim())}"<small>new label</small></button>`);
    ac.innerHTML = items.join('');
    ac.classList.toggle('open', items.length > 0 && document.activeElement === tagInput);
    acIndex = -1;
  }
  tagInput.addEventListener('focus', paintAc);
  tagInput.addEventListener('input', paintAc);
  tagInput.addEventListener('blur', () => setTimeout(() => ac.classList.remove('open'), 150));
  tagInput.addEventListener('keydown', e => {
    const opts = $$('button', ac);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      acIndex = (acIndex + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
      opts.forEach((o, i) => o.classList.toggle('hi', i === acIndex));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      (opts[acIndex] || opts[0])?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    } else if (e.key === 'Escape') ac.classList.remove('open');
  });
  ac.addEventListener('mousedown', e => {
    const b = e.target.closest('button');
    if (!b) return;
    e.preventDefault();
    if (b.dataset.id) addTag(Number(b.dataset.id)); else if (b.dataset.new) createTag(b.dataset.new);
    tagInput.value = ''; paintAc();
  });

  $('#suggestBtn').onclick = async e => {
    const btn = e.currentTarget, box = $('#sugg');
    busy(btn, true);
    try {
      const r = await api('POST', 'admin/suggest', { world, title: title.value, excerpt: excerpt.value, body: bodyHtml(), ai: state.aiLabels });
      const cat = r.ai?.categoryId ? cats.find(c => c.id === r.ai.categoryId) : r.category ? cats.find(c => c.id === r.category.id) : null;
      const tagIds = [...new Set([...(r.ai?.tagIds || []), ...r.tags.map(t => t.id)])].slice(0, 6);
      const why = Object.fromEntries(r.tags.map(t => [t.id, t.matched.join(', ')]));
      if (!cat && !tagIds.length && !r.ai?.newTags?.length) {
        box.innerHTML = `<p>No matches yet. Write a little more, or add keywords to your labels under Labels so they can be matched.</p>`;
      } else {
        box.innerHTML = `<p>${r.ai ? 'Suggested from your label keywords and by Claude.' : 'Suggested from the keywords on each label.'} Click to add.</p>
          ${cat ? `<div class="chips" style="margin-bottom:8px"><span class="chip ${Number($('#category').value) === cat.id ? 'added' : ''}" data-cat="${cat.id}">Category: ${esc(cat.name)}</span></div>` : ''}
          <div class="chips">${tagIds.map(id => tags.find(t => t.id === id)).filter(Boolean).map(t => `<span class="chip" data-tag="${t.id}" title="${esc(why[t.id] ? 'Matched: ' + why[t.id] : 'Suggested by Claude')}">${esc(t.name)}</span>`).join('')}
          ${(r.ai?.newTags || []).filter(n => !tags.some(t => t.name.toLowerCase() === n.toLowerCase())).map(n => `<span class="chip new" data-newtag="${esc(n)}">+ ${esc(n)}</span>`).join('')}</div>
          <div class="sugg-actions"><button class="btn btn-primary btn-sm" type="button" data-all>Add all</button><button class="btn btn-quiet btn-sm" type="button" data-hide>Hide</button></div>`;
      }
      box.classList.add('open');
      box.querySelector('[data-cat]')?.addEventListener('click', ev => { $('#category').value = ev.currentTarget.dataset.cat; ev.currentTarget.classList.add('added'); markDirty(); });
      $$('[data-tag]', box).forEach(c => (c.onclick = () => addTag(Number(c.dataset.tag))));
      $$('[data-newtag]', box).forEach(c => (c.onclick = () => { c.remove(); createTag(c.dataset.newtag); }));
      box.querySelector('[data-all]')?.addEventListener('click', () => {
        if (cat && !$('#category').value) { $('#category').value = cat.id; markDirty(); }
        $$('[data-tag]', box).forEach(c => { if (ed.labelIds.size < 5) ed.labelIds.add(Number(c.dataset.tag)); });
        paintTags(); markDirty();
      });
      box.querySelector('[data-hide]')?.addEventListener('click', () => box.classList.remove('open'));
      paintTags();
    } catch (ex) { toast(ex.message, { bad: true }); }
    finally { busy(btn, false); }
  };

  $('#pubAt').addEventListener('input', paintState);
  main.dataset.lang = 'en';
  paintState(); paintCounts(); paintToolbar(); paintTabs();
}

// Paragraph-level comparison of two article bodies.
function diffHtml(oldHtml, newHtml) {
  const blocks = h => { const d = document.createElement('div'); d.innerHTML = h || ''; return [...d.childNodes].map(n => n.nodeType === 1 ? n.outerHTML : n.textContent.trim() ? `<p>${esc(n.textContent)}</p>` : '').filter(Boolean); };
  const norm = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const A = blocks(oldHtml), B = blocks(newHtml), a = A.map(norm), b = B.map(norm);
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push(A[i]); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push(`<div class="d-del">${A[i++]}</div>`);
    else out.push(`<div class="d-ins">${B[j++]}</div>`);
  }
  while (i < n) out.push(`<div class="d-del">${A[i++]}</div>`);
  while (j < m) out.push(`<div class="d-ins">${B[j++]}</div>`);
  return out.join('') || '<p class="muted">Both are empty.</p>';
}

// Strip pasted Word / Google Docs styling down to the tags the site supports.
function cleanPaste(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const KEEP = new Set(['P', 'H2', 'H3', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'A', 'BR', 'BLOCKQUOTE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
  const walk = node => {
    [...node.children].forEach(el => {
      walk(el);
      let tag = el.tagName;
      if (tag === 'H1') tag = 'H2';
      if (tag === 'H4' || tag === 'H5' || tag === 'H6') tag = 'H3';
      if (tag === 'DIV') tag = 'P';
      const boldSpan = tag === 'SPAN' && /font-weight:\s*(bold|[6-9]00)/.test(el.getAttribute('style') || '');
      const fakeBold = tag === 'B' && /font-weight:\s*normal/.test(el.getAttribute('style') || '');
      if (boldSpan) tag = 'B';
      if (!KEEP.has(tag) || fakeBold) { el.replaceWith(...el.childNodes); return; }
      const clean = document.createElement(tag);
      if (tag === 'A' && el.getAttribute('href')) clean.setAttribute('href', el.getAttribute('href'));
      clean.append(...el.childNodes);
      el.replaceWith(clean);
    });
  };
  walk(doc.body);
  return doc.body.innerHTML.replace(/<p>\s*<\/p>/g, '');
}

function prettyHtml(h) {
  return h.replace(/>\s*</g, '><').replace(/<(\/?(p|h2|h3|ul|ol|li|div|figure|blockquote|hr|table|tr))(\s|>)/g, '\n<$1$3').replace(/^\n/, '');
}

/* ================= media picker ================= */
async function mediaPicker(world) {
  const { media } = await api('GET', `admin/media?world=${world}`);
  return new Promise(resolve => {
    let chosen = null;
    const d = openDialog(`<h2>Choose an image</h2><p>Images uploaded to ${W[world].long}. Newest first.</p>
      <div class="picker">${media.length ? `<div class="mgrid">${media.map(m => `<button class="mitem" type="button" data-id="${m.id}"><img src="${esc(m.thumb_url || m.url)}" alt="" loading="lazy"><div>${ago(m.created_at)}</div></button>`).join('')}</div>` : '<div class="empty-state">No images uploaded here yet.</div>'}</div>`, { wide: true });
    $$('.mitem', d).forEach(b => (b.onclick = () => { chosen = media.find(m => m.id === Number(b.dataset.id)); d.close(); }));
    d.addEventListener('close', () => resolve(chosen), { once: true });
  });
}

/* ================= labels ================= */
async function viewLabels(main) {
  const world = state.world;
  const labels = await ensureLabels(world, true);
  const section = (kind, title, help) => {
    const rows = labels.filter(l => l.kind === kind);
    return `<section class="lsec"><h2>${title}</h2><p>${help}</p><div class="list">${rows.length ? rows.map(l => `
      <div class="lrow" data-id="${l.id}"><b>${esc(l.name)}<em>${l.count} article${l.count === 1 ? '' : 's'}</em></b>
        <span class="kw">${l.keywords ? `Matches: ${esc(l.keywords)}` : '<i>No keywords yet. Add some so suggestions can find this label.</i>'}</span>
        <span class="acts"><button class="icon-btn" data-edit aria-label="Edit ${esc(l.name)}">${I.edit}</button><button class="icon-btn" data-del aria-label="Delete ${esc(l.name)}">${I.trash}</button></span></div>`).join('')
      : '<div class="empty-state">None yet.</div>'}</div></section>`;
  };
  main.innerHTML = `<div class="topline"><div><h1>Labels for ${W[world].long}</h1><p>Each article has one category and up to five labels. Keywords tell the Suggest button when a label fits. ${W[world].name} labels are separate from ${W[world === 'mc' ? 'care' : 'mc'].name} labels.</p></div></div>
    <form class="addlabel" id="addL">
      <label class="field"><span>New label</span><input class="input" name="name" required maxlength="40" placeholder="${world === 'mc' ? 'e.g. IVF' : 'e.g. Dialysis diet'}"></label>
      <label class="field"><span>Type</span><select class="select" name="kind"><option value="tag">Label</option><option value="category">Category</option></select></label>
      <label class="field kwf"><span>Keywords, separated by commas</span><input class="input" name="keywords" maxlength="600" placeholder="${world === 'mc' ? 'ivf, embryo, egg retrieval' : 'potassium, fluid limit, dialysis diet'}"></label>
      <button class="btn btn-primary">${I.plus}Add</button>
    </form>
    <div class="lgrid">${section('category', 'Categories', 'The main topic. Shown on article cards and used for the Health Guides filters.')}${section('tag', 'Labels', 'Smaller topics that link related articles together.')}</div>`;
  $('#addL').onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector('button');
    busy(btn, true);
    try {
      await api('POST', 'admin/labels', { world, name: f.name.value, kind: f.kind.value, keywords: f.keywords.value });
      toast('Label added.'); viewLabels(main);
    } catch (ex) { toast(ex.message, { bad: true }); busy(btn, false); }
  };
  $$('.lrow', main).forEach(row => {
    const l = labels.find(x => x.id === Number(row.dataset.id));
    row.querySelector('[data-edit]').onclick = () => {
      const d = openDialog(`<h2>Edit ${l.kind === 'category' ? 'category' : 'label'}</h2>
        <form id="ef"><label class="field"><span>Name</span><input class="input" name="name" value="${esc(l.name)}" maxlength="40" required></label>
        <label class="field"><span>Keywords, separated by commas</span><textarea class="textarea" name="keywords" maxlength="600">${esc(l.keywords)}</textarea><small>Words and phrases that mean this label fits. Include everyday words families use, not only medical terms.</small></label>
        <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`);
      d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
      d.querySelector('#ef').onsubmit = async e => {
        e.preventDefault();
        try { await api('PUT', `admin/labels/${l.id}`, { name: e.target.name.value, keywords: e.target.keywords.value }); d.close(); toast('Saved.'); viewLabels(main); }
        catch (ex) { toast(ex.message, { bad: true }); }
      };
    };
    row.querySelector('[data-del]').onclick = () => deleteLabel(l, labels, () => viewLabels(main));
  });
}

function deleteLabel(l, labels, after) {
  const others = labels.filter(x => x.kind === l.kind && x.id !== l.id);
  const isCat = l.kind === 'category';
  const d = openDialog(`<h2>Delete "${esc(l.name)}"?</h2>
    <p>${l.count ? `${l.count} article${l.count === 1 ? ' uses' : 's use'} this ${isCat ? 'category' : 'label'}.` : `No articles use this ${isCat ? 'category' : 'label'}.`}</p>
    <form id="df">${l.count ? `<label class="field"><span>${isCat ? 'Move those articles to' : 'Move those articles to (optional)'}</span>
      <select class="select" name="to" ${isCat ? 'required' : ''}><option value="">${isCat ? 'Choose a category' : 'Just remove the label'}</option>${others.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></label>` : ''}
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-danger">Delete</button></div></form>`);
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  d.querySelector('#df').onsubmit = async e => {
    e.preventDefault();
    const to = e.target.to?.value;
    try {
      await api('DELETE', `admin/labels/${l.id}${to ? `?moveTo=${to}` : ''}`);
      d.close(); toast(to ? 'Deleted, and articles moved.' : 'Deleted.'); after();
    } catch (ex) { toast(ex.message, { bad: true }); }
  };
}

/* ================= images ================= */
async function viewImages(main) {
  const world = state.world;
  const { media } = await api('GET', `admin/media?world=${world}`);
  main.innerHTML = `<div class="topline"><div><h1>Images in ${W[world].long}</h1><p>Every image uploaded for ${W[world].name} articles. Photos are resized in your browser before upload so pages stay fast on mobile data.</p></div>
    <button class="btn btn-primary" id="upBtn">${I.upload}Upload images</button></div>
    ${media.length ? `<div class="mgrid">${media.map(m => `<button class="mitem" data-id="${m.id}"><img src="${esc(m.thumb_url || m.url)}" alt="" loading="lazy">
      <div>${m.width ? `${m.width}×${m.height}, ` : ''}${m.bytes ? Math.round(m.bytes / 1024) + ' KB' : ''}<br>${esc(m.uploaded_by_name || '')}, ${ago(m.created_at)}</div></button>`).join('')}</div>`
      : '<div class="list"><div class="empty-state"><h3>No images yet</h3><p>Images you add to articles appear here so you can reuse them.</p></div></div>'}`;
  $('#upBtn').onclick = async e => {
    const files = await pickFile('image/*', true);
    if (!files?.length) return;
    busy(e.currentTarget, true);
    let n = 0;
    for (const f of files) { try { await uploadImage(f, world, { thumb: true }); n++; } catch (ex) { toast(`${f.name}: ${ex.message}`, { bad: true }); } }
    if (n) toast(`${n} image${n > 1 ? 's' : ''} uploaded.`);
    viewImages(main);
  };
  $$('.mitem', main).forEach(b => (b.onclick = () => {
    const m = media.find(x => x.id === Number(b.dataset.id));
    const full = new URL(m.url, location.origin).href;
    const d = openDialog(`<h2>Image</h2><img src="${esc(m.url)}" alt="" style="border-radius:12px;width:100%;max-height:50vh;object-fit:contain;background:var(--soft)">
      <label class="field" style="margin-top:14px"><span>Link</span><input class="input" readonly value="${esc(full)}"></label>
      <div class="dlg-acts"><a class="btn btn-line" href="${esc(full)}" target="_blank" rel="noopener">${I.ext}Open</a><button class="btn btn-primary" data-copy>${I.copy}Copy link</button></div>`, { wide: true });
    d.querySelector('[data-copy]').onclick = () => navigator.clipboard?.writeText(full).then(() => toast('Link copied.'));
  }));
}

/* ================= trash ================= */
async function viewTrash(main) {
  const world = state.world;
  const { posts } = await api('GET', `admin/posts?world=${world}&state=trash`);
  const admin = state.user.role === 'admin';
  main.innerHTML = `<div class="topline"><div><h1>Trash</h1><p>Articles moved to the trash from ${W[world].long}. Restored articles come back as drafts. ${admin ? 'Deleting for good cannot be undone.' : 'Only an admin can delete for good.'}</p></div></div>
    <div class="list">${posts.length ? posts.map(p => `<div class="row" data-id="${p.id}" style="cursor:default">${thumbHtml(p)}
      <div class="ttl"><b>${esc(p.title || 'Untitled article')}</b><span>Trashed ${ago(p.deletedAt)}${p.updatedByName ? ` by ${esc(p.updatedByName)}` : ''}</span></div>
      <div class="chips lab">${labelChips(p, 2)}</div><span class="st"><i class="state trash">In trash</i></span>
      <span class="upd" style="display:flex;gap:6px;justify-content:flex-end"><button class="btn btn-line btn-sm" data-restore>${I.restore}Restore</button></span>
      <span>${admin ? `<button class="icon-btn" data-kill aria-label="Delete for good" title="Delete for good" style="color:var(--bad)">${I.trash}</button>` : ''}</span></div>`).join('')
      : '<div class="empty-state"><h3>The trash is empty</h3></div>'}</div>`;
  $$('.row[data-id]', main).forEach(row => {
    const p = posts.find(x => x.id === Number(row.dataset.id));
    row.querySelector('[data-restore]').onclick = async () => {
      await api('POST', `admin/posts/${p.id}/restore`);
      toast('Restored as a draft.', { action: { label: 'Open', fn: () => go(`#/${world}/edit/${p.id}`) } });
      refreshStats(); viewTrash(main);
    };
    row.querySelector('[data-kill]')?.addEventListener('click', async () => {
      if (!(await confirmDialog({ title: 'Delete for good?', body: `"${esc(p.title || 'Untitled article')}" will be removed permanently. This cannot be undone.`, ok: 'Delete for good', danger: true }))) return;
      try { await api('DELETE', `admin/posts/${p.id}?forever=1`); toast('Deleted for good.'); refreshStats(); viewTrash(main); }
      catch (e) { toast(e.message, { bad: true }); }
    });
    // On phones the restore button column is hidden; tapping the row restores.
    row.addEventListener('click', e => { if (innerWidth <= 860 && !e.target.closest('button')) row.querySelector('[data-restore]').click(); });
  });
}

/* ================= team ================= */
let diaryChoices = [];
async function viewTeam(main) {
  const [{ users }, { diaries }] = await Promise.all([api('GET', 'admin/users'), api('GET', 'admin/diaries')]);
  diaryChoices = diaries.filter(d => !d.shared);
  const access = u => u.worlds.map(w => `<span class="chip"><i class="dot ${w}"></i>${W[w].name}</span>`).join('') +
    (u.role !== 'admin' ? (u.perms || []).map(p => `<span class="chip">${({ queries: 'Requests', doctors: 'Doctors', insights: 'Insights', hiring: 'Hiring', media: 'Photos & videos' })[p]}</span>`).join('') : '') +
    (u.clinician ? '<span class="chip">Clinician</span>' : '');
  main.innerHTML = `<div class="topline"><div><h1>Team</h1><p>Who can sign in to the editor. Editors only see the workspaces you give them. Hospital staff see patient screens for their role, not articles. Admins see everything, patient chats and cases included.</p></div>
    <button class="btn btn-primary" id="addU">${I.plus}Add a person</button></div>
    <div class="list"><div class="trow head"><span>Person</span><span class="role">Role</span><span class="acc">Access</span><span class="seen">Last sign-in</span><span></span></div>
    ${users.map(u => `<div class="trow ${u.active ? '' : 'off'}" data-id="${u.id}">
      <span class="person"><span class="avatar">${esc(initials(u.name))}</span><span><b>${esc(u.name)}${u.id === state.user.id ? ' (you)' : ''}</b><small>${esc(u.email)}${u.active ? '' : ', switched off'}</small></span></span>
      <span class="role">${roleName(u)}</span><span class="acc chips">${access(u)}</span>
      <span class="when seen">${u.lastLoginAt ? ago(u.lastLoginAt) : u.mustChangePassword ? 'Not signed in yet' : 'Never'}</span>
      <div class="menu"><button class="icon-btn" data-menu aria-label="Actions for ${esc(u.name)}">${I.more}</button><div class="menu-pop">
        <button data-act="edit">${I.edit}Edit access</button><button data-act="reset">${I.key}Reset password</button>
        ${u.id !== state.user.id ? `<button data-act="toggle" class="${u.active ? 'bad' : ''}">${I.power}${u.active ? 'Switch off' : 'Switch on'}</button>` : ''}</div></div>
    </div>`).join('')}</div>`;
  $('#addU').onclick = () => userDialog(null, () => viewTeam(main));
  $$('.trow[data-id]', main).forEach(row => {
    const u = users.find(x => x.id === Number(row.dataset.id));
    bindMenu(row, {
      edit: () => userDialog(u, () => viewTeam(main)),
      reset: async () => {
        if (!(await confirmDialog({ title: `Reset ${esc(u.name)}'s password?`, body: 'They are signed out everywhere and get a temporary password to sign in with once.', ok: 'Reset password' }))) return;
        const r = await api('PUT', `admin/users/${u.id}`, { resetPassword: true });
        showTempPassword(r.user, r.tempPassword);
      },
      toggle: async () => {
        if (u.active && !(await confirmDialog({ title: `Switch off ${esc(u.name)}?`, body: 'They are signed out at once and cannot sign in until you switch them back on. Their articles stay.', ok: 'Switch off', danger: true }))) return;
        await api('PUT', `admin/users/${u.id}`, { active: !u.active });
        toast(u.active ? 'Switched off.' : 'Switched back on.'); viewTeam(main);
      },
    });
  });
}

function userDialog(u, after) {
  const d = openDialog(`<h2>${u ? `Edit ${esc(u.name)}` : 'Add a person'}</h2>${u ? '' : '<p>They get a temporary password to sign in with once, then choose their own.</p>'}
    <form id="uf"><label class="field"><span>Name</span><input class="input" name="name" value="${esc(u?.name || '')}" required maxlength="120"></label>
    ${u ? '' : '<label class="field"><span>Work email</span><input class="input" type="email" name="email" required></label>'}
    <label class="field"><span>Role</span><select class="select" name="role"><option value="editor">Editor: writes and publishes articles</option>${Object.entries(STAFF_ROLE).map(([k, v]) => `<option value="${k}" ${u?.staffRole === k ? 'selected' : ''}>${v}</option>`).join('')}<option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>Admin: everything, including patient chats and cases</option></select></label>
    <label class="check" id="clinF"><input type="checkbox" name="clinician" ${u?.clinician ? 'checked' : ''}><span><b>Clinician</b>, a registered nurse or doctor who may approve medical content</span></label>
    <label class="field" id="diaryF"><span>Diary</span><select class="select" name="diaryId"><option value="">None yet: sees no bookings</option>${diaryChoices.map(x => `<option value="${x.id}" ${u?.diaryId === x.id ? 'selected' : ''}>${esc(x.name)} (${esc(x.code)})</option>`).join('')}</select><small>A doctor sees their own diary only.</small></label>
    <fieldset class="field" id="accF" style="border:0"><div id="worldF"><span>Workspaces they can use</span>
      <label class="check"><input type="checkbox" name="w" value="mc" ${!u || u.worlds.includes('mc') ? 'checked' : ''}><span><b>Ob/Gyn</b>, mother and child articles</span></label>
      <label class="check"><input type="checkbox" name="w" value="care" ${u?.worlds.includes('care') ? 'checked' : ''}><span><b>Blue</b>, advanced care articles</span></label></div>
      <span style="margin-top:10px">Front desk</span>
      <label class="check"><input type="checkbox" name="p" value="queries" ${u?.perms?.includes('queries') ? 'checked' : ''}><span><b>Call-back requests</b>. They will see patients' names and phone numbers</span></label>
      <label class="check"><input type="checkbox" name="p" value="doctors" ${u?.perms?.includes('doctors') ? 'checked' : ''}><span><b>Doctors list</b>, add and edit doctors on the website</span></label>
      <label class="check"><input type="checkbox" name="p" value="insights" ${u?.perms?.includes('insights') ? 'checked' : ''}><span><b>Insights</b>, website visits and how people contact the hospital</span></label>
      <label class="check"><input type="checkbox" name="p" value="hiring" ${u?.perms?.includes('hiring') ? 'checked' : ''}><span><b>Hiring</b>, job applications, resumes and open roles (for HR)</span></label>
      <label class="check"><input type="checkbox" name="p" value="media" ${u?.perms?.includes('media') ? 'checked' : ''}><span><b>Photos and videos</b>, change any picture or video on the website</span></label></fieldset>
    <div class="notice bad" id="uErr" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">${u ? 'Save' : 'Add and create password'}</button></div></form>`);
  const f = d.querySelector('#uf');
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  const syncRole = () => { 
    d.querySelector('#accF').hidden = f.role.value === 'admin';
    d.querySelector('#worldF').hidden = f.role.value !== 'editor';
    d.querySelector('#clinF').hidden = f.role.value === 'editor';
    d.querySelector('#diaryF').hidden = f.role.value !== 'doctor';
  };
  f.role.onchange = syncRole; syncRole();
  f.onsubmit = async e => {
    e.preventDefault();
    const data = { name: f.name.value, role: f.role.value === 'admin' ? 'admin' : 'editor', staffRole: STAFF_ROLE[f.role.value] ? f.role.value : null, clinician: f.clinician.checked, diaryId: Number(f.diaryId.value) || null, worlds: $$('input[name=w]:checked', f).map(i => i.value), perms: $$('input[name=p]:checked', f).map(i => i.value) };
    try {
      if (u) { await api('PUT', `admin/users/${u.id}`, data); d.close(); toast('Saved.'); after(); }
      else { const r = await api('POST', 'admin/users', { ...data, email: f.email.value }); after(); showTempPassword(r.user, r.tempPassword); }
    } catch (ex) { const el = d.querySelector('#uErr'); el.textContent = ex.message; el.hidden = false; }
  };
}

/* ================= emergencies ================= */
const waited = d => { const m = Math.max(0, Math.floor((Date.now() - new Date(d)) / 60_000)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const intlPhone = p => /^91\d{10}$/.test(p) ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`;

function emergencyCard(c, canMiss) {
  const title = c.noCall ? 'DO NOT PHONE' : c.kind === 'emergency' ? 'Emergency' : 'Distress';
  const kind = c.noCall ? 'She may be hurt at home and has not said that a call is safe' : c.kind === 'emergency' ? String(c.category || '').replaceAll('_', ' ') : 'Promised a call from the nurse';
  const contact = c.noCall
    ? '<p class="ewarn">Do not call or send her a message from another phone. Answer her only in her WhatsApp chat with Florem.</p>'
    : !c.phone ? '<p class="ewarn">There is no phone number for this case.</p>'
    : c.callUnsafe ? `<p class="ewarn">She also has a DO NOT PHONE case: someone at home may answer. Ask the clinical lead before calling ${intlPhone(c.phone)}.</p>`
    : `<a class="btn btn-primary ecall" href="tel:+${esc(c.phone)}">${I.phone}Call ${intlPhone(esc(c.phone))}</a>`;
  return `<article class="ecard ${c.noCall ? 'nocall' : c.kind === 'emergency' ? 'urgent' : ''}" data-id="${esc(c.id)}">
    <header><h2>${title}</h2><b>Waiting ${waited(c.createdAt)}</b></header>
    <p class="ekind">${esc(kind)}</p>${c.summary ? `<p class="esum">${esc(c.summary)}</p>` : ''}
    ${contact}
    ${c.chatId ? `<a class="btn ${c.noCall ? 'btn-primary' : 'btn-line'}" href="#/${state.world}/chat/${esc(c.chatId)}">${I.chat}${(c.noCall || c.callUnsafe) && isNurse() ? 'Open the chat, or decide if a call is safe' : 'Open the chat'}</a>` : ''}
    <footer><small>Since ${fmtDateTime(c.createdAt)}. ${c.alertedAt === undefined ? '' : `${c.alertedAt ? 'Staff phone alerted' : '<b>No staff phone was alerted</b>'}${c.escalatedAt ? ', then the next people' : ''}.`}${c.missedAt ? ' <b>Could not be reached</b>; the next people are told.' : ''}</small>
      ${c.noCall || c.missedAt || !canMiss ? '' : '<button class="btn btn-line" data-missed>Could not reach</button>'}<button class="btn btn-line" data-done>${c.noCall ? 'Answered in the chat' : 'Called back'}</button></footer></article>`;
}

/**
 * A list that asks again every 10 seconds, also in a background tab. When that fails it says so loudly and keeps what was
 * there, marked as old: a broken link must never look like "nothing waiting".
 */
async function liveList(main, { path, key, title, help, danger, paint }) {
  main.innerHTML = `<div class="topline"><div><h1>${title}</h1><p>${help}</p></div><span class="when" id="eat"></span></div>
    <div class="notice bad efail" id="efail" role="alert" hidden></div><div class="egrid" id="elist" data-screen="${key}"><div class="empty-state">Loading…</div></div>`;
  let lastOk = null, busyNow = false;
  const load = async () => {
    if (busyNow) return;
    busyNow = true;
    let rows = null, why = '';
    let answer;
    try { answer = await api('GET', path, undefined, { timeout: 15_000 }); rows = answer[key]; if (!Array.isArray(rows)) throw new Error('The answer was not a list.'); }
    catch (e) { rows = null; why = e.status === 0 ? 'This computer cannot reach the website.' : e.message; }
    busyNow = false;
    const list = $('#elist');
    if (!list || !main.contains(list) || list.dataset.screen !== key) return; // another screen is open
    const fail = $('#efail');
    fail.hidden = !!rows;
    list.classList.toggle('stale', !rows);
    if (!rows) {
      const text = `NOT CONNECTED. ${why} ${lastOk ? `What you see is from ${lastOk} and may be out of date.` : 'Nothing can be shown.'} ${danger} Trying again every 10 seconds.`;
      if (fail.textContent !== text) fail.textContent = text;
      if (!lastOk) list.innerHTML = '';
      else if (list.querySelector('.empty-state')) list.innerHTML = '<div class="empty-state"><h3>Not known</h3><p>The connection was lost, so anything new would not show here.</p></div>';
      list.shown = null;
      paintLink(false, 0, why);
      return;
    }
    lastOk = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date());
    $('#eat').textContent = `Updated ${lastOk}`;
    paint(list, rows, load, answer);
  };
  viewTimer = setInterval(load, 10_000);
  await load();
}

const viewEmergencies = main => liveList(main, {
  path: 'admin/emergencies', key: 'cases', title: 'Emergencies',
  help: 'Women waiting for Florem. A case stays here until someone records that she was called back or answered.',
  danger: 'Do not phone a distress case until the connection is back. There may be emergencies waiting: check the emergency phone.',
  paint(list, cases, load, { canMiss }) {
    paintLink(true, cases.length);
    const html = cases.map(c => emergencyCard(c, canMiss)).join('') || '<div class="empty-state"><h3>No open emergencies</h3><p>Connected to Connect. New cases appear here within about 10 seconds.</p></div>';
    if (html === list.shown) return;
    list.shown = html;
    const focused = document.activeElement?.closest?.('.ecard')?.dataset.id;
    list.innerHTML = html;
    $$('.ecard', list).forEach(card => {
      const c = cases.find(x => x.id === card.dataset.id), btn = card.querySelector('[data-done]');
      if (c.id === focused) btn.focus();
      const record = async (what, done) => {
        try { await api('POST', `admin/emergencies/${c.id}/${what}`); toast(done); }
        catch (ex) { toast(`NOT recorded. ${ex.message}`, { bad: true }); }
        load();
      };
      const missed = card.querySelector('[data-missed]');
      if (missed) missed.onclick = () => record('could-not-reach', 'Recorded. The next people are being told; the case stays open.');
      btn.onclick = async () => {
        if (!(await confirmDialog({ title: c.noCall ? 'Was she answered in the chat?' : 'Did you speak to her?', body: `<b>${esc(c.summary || '')}</b><br>This closes the case for everyone. If nobody has reached her yet, leave it open.`, ok: c.noCall ? 'Yes, she was answered' : 'Yes, she was called back', cancel: 'No, leave it open' }))) return;
        record(c.noCall ? 'answered' : 'called-back', 'Recorded. The case is closed.');
      };
    });
  },
});

/* ================= questions for a nurse ================= */
const herFacts = p => [p.weeks ? `${p.weeks} weeks` : (p.stage || '').replaceAll('_', ' '), p.age && `age ${p.age}`].filter(Boolean).join(', ');

const viewAnswers = main => liveList(main, {
  path: 'admin/answers', key: 'questions', title: 'Questions',
  help: 'Health questions waiting for an answer, one card for each woman, oldest first. A card closes by itself when a nurse answers her here or in the chat.',
  danger: 'Questions may be waiting.',
  paint(list, rows, load) {
    state.waiting = rows.length; paintCounts();
    list.querySelector(':scope > .empty-state')?.remove();
    const cards = $$('.ecard', list);
    // A card with a half-written answer is never taken away or emptied.
    cards.filter(el => !rows.some(q => q.id === el.dataset.id)).forEach(el => {
      const t = el.querySelector('textarea');
      if (el.classList.contains('gone')) return;
      if (!t || t.value === t.defaultValue) return el.remove();
      el.classList.add('gone');
      el.querySelector('.eacts').innerHTML = '<p class="ewarn">This question has already been answered or closed. Your text was not sent.</p>';
    });
    rows.forEach(q => {
      const el = cards.find(x => x.dataset.id === q.id);
      if (el) return el.update(q);
      const fresh = questionCard(q, load);
      if (q.aiDown) list.prepend(fresh); else list.append(fresh);
    });
    if (!rows.length && !list.children.length) list.innerHTML = '<div class="empty-state"><h3>No questions waiting</h3><p>New questions appear here within about 10 seconds.</p></div>';
  },
});

function questionCard(q, load) {
  const mine = isNurse(), el = document.createElement('article');
  el.className = 'ecard'; el.dataset.id = q.id;
  el.innerHTML = `<header><h2>${esc(q.name || 'Name not given')}</h2><b data-wait></b></header>
    <p class="ewarn" data-down hidden>The assistant was down: read this now. It may be urgent.</p>
    <p class="ekind">${esc(herFacts(q))}</p><div class="qwords" data-words></div>
    ${q.private ? `<p class="ekind">${mine ? 'Private: only nurses can read and answer this.' : 'Only a nurse can read and answer this.'}</p>` : ''}
    ${q.private && !mine ? '' : `<label class="field" style="width:100%"><span data-hint></span><textarea class="textarea" rows="5" maxlength="2000"></textarea></label>
    <div class="eacts"><button class="btn btn-primary" data-send>Send to her</button><button class="btn btn-line" data-done>Mark as complete</button><button class="btn btn-line" data-no>Close without an answer</button></div>`}
    <a class="btn btn-quiet btn-sm" href="#/${state.world}/chat/${esc(q.chatId)}">${I.chat}Open the chat</a>`;
  const t = el.querySelector('textarea');
  let words = '';
  el.update = next => {
    q = next;
    el.querySelector('[data-wait]').textContent = `Waiting ${waited(q.createdAt)}`;
    el.querySelector('[data-down]').hidden = !q.aiDown;
    const html = q.messages.map(m => `<p class="esum">${m.at ? `<small>${fmtDateTime(m.at)}</small>` : ''}${esc(m.text)}</p>`).join('');
    if (html !== words) el.querySelector('[data-words]').innerHTML = words = html;
    if (!t) return;
    el.querySelector('[data-hint]').textContent = q.draft ? 'Draft by the assistant. Check it before you send it' : 'No draft. Write the answer';
    // A new draft replaces the old one only while nobody has changed it.
    if (t.value === t.defaultValue && t.defaultValue !== (q.draft || '')) t.value = q.draft || '';
    t.defaultValue = q.draft || '';
  };
  el.update(q);
  if (!t) return el;
  const send = el.querySelector('[data-send]');
  const act = async (body, seen, done) => {
    busy(send, true);
    try { await api('POST', `admin/answers/${q.id}`, { ...body, seen }); toast(done); el.remove(); }
    catch (ex) { toast(`Not confirmed. ${ex.message}`, { bad: true, ms: 9000 }); busy(send, false); }
    load();
  };
  const newest = () => q.messages.at(-1).at; // what is on the screen when the nurse decides
  send.onclick = () => {
    const text = t.value.trim();
    if (!text) return toast('Write the answer first.', { bad: true });
    act(q.draft && text === q.draft.trim() ? { action: 'approve' } : { action: 'edit', text }, newest(), 'Sent to her.');
  };
  const close = async (action, seen, dialog, done) => {
    const unsent = t.value !== t.defaultValue ? ' <b>What you have written here is not sent.</b>' : '';
    if (await confirmDialog({ ...dialog, body: dialog.body + unsent })) act({ action }, seen, done);
  };
  el.querySelector('[data-done]').onclick = () => close('done', newest(), { title: 'Mark as complete?', body: 'Choose this when she already has her answer, for example by phone. Nothing is sent to her. Your name is recorded.', ok: 'Mark as complete' }, 'Marked as complete.');
  el.querySelector('[data-no]').onclick = () => close('reject', newest(), { title: 'Close without an answer?', body: 'She gets no answer to this question, and nothing is sent to her. Your name is recorded.', ok: 'Close it', danger: true }, 'Closed. Nothing was sent.');
  return el;
}

/* ================= chats ================= */
const viewChats = main => liveList(main, {
  path: 'admin/chats', key: 'chats', title: 'Chats', help: 'The newest 100 WhatsApp chats. Opening one is recorded.', danger: 'New messages may be missing.',
  paint(list, rows) {
    const html = rows.map(c => `<a class="ecard" href="#/${state.world}/chat/${esc(c.id)}"><header><h2>${esc(c.name || 'Name not given')}</h2><small>${ago(c.lastAt)}</small></header>
      <p class="ekind">${esc(herFacts(c))}</p><p class="esum">${esc(c.lastText || 'Photo, voice note or file')}</p>
      <span class="chips">${c.emergency ? '<span class="chip hot">Open emergency</span>' : ''}${c.question ? '<span class="chip">Question waiting</span>' : ''}${c.callLead ? '<span class="chip">Wants a call</span>' : ''}</span></a>`).join('') || '<div class="empty-state"><h3>No chats yet</h3></div>';
    if (html === list.shown) return;
    list.shown = html; list.innerHTML = html;
  },
});

/* ================= call-backs from WhatsApp ================= */
const WINDOW = { morning: 'morning, 10 to 12', afternoon: 'afternoon, 2 to 4', evening: 'evening, 5 to 7' };
const viewCallbacks = main => liveList(main, {
  path: 'admin/callbacks', key: 'callbacks', title: 'WhatsApp call-backs',
  help: 'Women who asked for a call in the WhatsApp chat, soonest first. After a second call she does not answer, the request closes.',
  danger: 'Women may be waiting for a call.',
  paint(list, rows, load, { canMiss }) {
    const html = rows.map(c => {
      const due = c.dueAt && new Date(c.dueAt);
      return `<article class="ecard ${c.callUnsafe ? 'nocall' : ''}" data-id="${esc(c.id)}"><header><h2>${c.callUnsafe ? 'DO NOT PHONE' : esc(c.name || 'Name not given')}</h2><b>${due ? (due < Date.now() ? 'Due now' : `From ${fmtDateTime(due)}`) : 'No time chosen'}</b></header>
        <p class="ekind">${esc(c.reason || 'Needs a call from Florem')}${c.window ? `. She chose ${esc(WINDOW[c.window] || c.window)}` : ''}</p>
        ${c.forWhom && c.forWhom !== 'self' ? `<p>For: ${esc(String(c.forWhom).replaceAll('_', ' '))}</p>` : ''}
        ${c.callUnsafe ? '<p class="ewarn">A call may not be safe for her now. Ask the nurse.</p>' : c.phone ? `<a class="btn btn-primary ecall" href="tel:+${esc(c.phone)}">${I.phone}Call ${intlPhone(esc(c.phone))}</a>` : '<p class="ewarn">There is no phone number.</p>'}
        ${c.chatId ? `<a class="btn btn-quiet btn-sm" href="#/${state.world}/chat/${esc(c.chatId)}">${I.chat}Open the chat</a>` : ''}
        <footer><small>Asked ${fmtDateTime(c.createdAt)}.${c.attempts ? ` <b>Called ${c.attempts} time, no answer.</b>` : ''}</small>
          ${c.callUnsafe ? '' : `${canMiss ? '<button class="btn btn-line" data-r="no">Could not reach</button>' : ''}<button class="btn btn-line" data-r="yes">Reached her</button>`}</footer></article>`;
    }).join('') || '<div class="empty-state"><h3>No call-backs waiting</h3><p>New requests appear here within about 10 seconds.</p></div>';
    if (html === list.shown) return;
    list.shown = html; list.innerHTML = html;
    $$('[data-r]', list).forEach(b => (b.onclick = () => {
      const c = rows.find(x => x.id === b.closest('.ecard').dataset.id), reached = b.dataset.r === 'yes';
      const d = openDialog(`<h2>${reached ? 'You reached her' : 'You could not reach her'}</h2><p>${reached ? 'This closes the request.' : c.attempts ? 'This is the second try: the request closes, and she gets a message.' : 'She gets a message and can choose another time.'}</p>
        <form id="cbf"><label class="field"><span>Note for the team (optional)</span><textarea class="textarea" name="note" rows="3" maxlength="1000"></textarea></label>
        <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Record</button></div></form>`);
      d.querySelector('#cbf').onsubmit = async e => {
        e.preventDefault();
        const btn = e.target.querySelector('.btn-primary');
        busy(btn, true);
        try { await api('POST', `admin/callbacks/${c.id}`, { reached, note: e.target.note.value }); d.close(); toast('Recorded.'); }
        catch (ex) { toast(`NOT confirmed. ${ex.message}`, { bad: true }); busy(btn, false); }
        load();
      };
    }));
  },
});

/* ================= bookings ================= */
const BSTATUS = { held: 'Waiting for payment', booked: 'Booked', attended: 'Came', no_show: 'Did not come', cancelled: 'Cancelled' };
const BSOURCE = { whatsapp: 'WhatsApp', phone: 'Phone', walk_in: 'Walk-in' };
const istToday = (plus = 0) => new Date(Date.now() + 330 * 60_000 + plus * 864e5).toISOString().slice(0, 10);
const istTime = d => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' }).format(new Date(d));
const dayName = day => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

async function viewBookings(main) {
  let day = new URLSearchParams(location.hash.split('?')[1] || '').get('day') || istToday(), canEdit = false;
  main.innerHTML = `<div class="topline"><div><h1>Bookings</h1><p id="bday"></p></div><button class="btn btn-primary" id="badd" hidden>${I.plus}Add a booking</button></div>
    <div class="filters"><button class="btn btn-line btn-sm" data-step="-1">Day before</button><input class="input" type="date" id="bdate" aria-label="Day" style="width:auto"><button class="btn btn-line btn-sm" data-step="1">Next day</button><button class="btn btn-quiet btn-sm" id="btoday">Today</button></div>
    <div class="notice bad" id="berr" role="alert" hidden></div><div class="notice" id="bowed" hidden></div><div class="list" id="blist" data-screen="bookings"></div>`;
  const load = async () => {
    if (!$('#bdate')) return; // a change finished after another screen was opened
    const asked = day;
    $('#bdate').value = day;
    let r;
    try { r = await api('GET', `admin/bookings?day=${day}`); }
    catch (ex) { if ($('#berr')) { $('#berr').hidden = false; $('#berr').textContent = `The bookings could not be loaded. ${ex.message} What you see may be out of date.`; } return; }
    if (!$('#blist') || asked !== day) return;
    canEdit = r.canEdit;
    $('#berr').hidden = !r.numbersHidden;
    if (r.numbersHidden) $('#berr').textContent = 'Phone numbers are hidden: Connect is not answering, so this site cannot tell who must not be phoned. Ask the nurse before you call anyone.';
    $('#badd').hidden = !canEdit;
    $('#bowed').hidden = !r.deskRefundDays.length;
    $('#bowed').innerHTML = `Money to give back at Florem for cancelled visits on: ${r.deskRefundDays.map(d => `<button class="btn btn-line btn-sm" data-owed="${d}">${dayName(d)}</button>`).join(' ')}`;
    $$('[data-owed]', main).forEach(b => (b.onclick = () => show(b.dataset.owed)));
    $('#bday').textContent = `${dayName(day)}. ${r.bookings.filter(b => b.status !== 'cancelled').length} booked.`;
    $('#blist').innerHTML = r.bookings.length ? r.bookings.map(b => bookingRow(b, canEdit)).join('') : '<div class="empty-state"><h3>No bookings on this day</h3></div>';
    bindBookings($('#blist'), r.bookings, load);
  };
  const show = d => { day = d; history.replaceState(null, '', `#/${state.world}/bookings?day=${d}`); state.lastHash = location.hash; $('#blist').innerHTML = '<div class="empty-state">Loading…</div>'; load(); };
  $$('[data-step]', main).forEach(b => (b.onclick = () => show(new Date(Date.parse(day) + Number(b.dataset.step) * 864e5).toISOString().slice(0, 10))));
  $('#btoday').onclick = () => show(istToday());
  $('#bdate').onchange = e => { if (e.target.value) show(e.target.value); };
  $('#badd').onclick = () => bookingDialog(day, d => show(d));
  viewTimer = setInterval(() => { if (!document.hidden && !$('#dlg').open) load(); }, 30_000);
  await load();
}

const istDayOf = d => new Date(new Date(d).getTime() + 330 * 60_000).toISOString().slice(0, 10);
// Who has the money, so nobody is charged twice.
function paidText(b) {
  const back = b.refund ? `₹${b.refund} ${b.refundedAt ? 'refunded on WhatsApp' : '<b class="ewarn">refund on WhatsApp due</b>'}` : '';
  const what = b.deskPaidAt ? 'Paid at Florem' : b.refund ? '' : b.paidAt ? `Paid on WhatsApp${b.fee ? `, ₹${b.fee}` : ''}`
    : b.mode === 'visit' && ['booked', 'attended'].includes(b.status) ? 'Pay at Florem' : b.mode === 'video' && b.fee ? `₹${b.fee} not paid` : '';
  const desk = b.deskRefundDue ? '<b class="ewarn">Give her money back at Florem</b>' : b.deskRefundedAt ? 'Money given back at Florem' : '';
  return [what && `<small><b>${what}</b></small>`, desk && `<small>${desk}</small>`, back && `<small>${back}</small>`].filter(Boolean).join('');
}
const canPayDesk = b => b.mode === 'visit' && ['booked', 'attended'].includes(b.status) && !b.paidAt && !b.deskPaidAt;
const bookingRow = (b, canEdit) => `<div class="brow st-${b.status}" data-id="${esc(b.id)}"><b class="bt">${istTime(b.start)}</b>
  <span><b>${esc(b.name)}</b><small>${b.age ? `Age ${b.age}. ` : ''}${b.callUnsafe ? '<b class="ewarn">Do not phone her. Ask the nurse.</b>' : b.phone ? `<a href="tel:+${esc(b.phone)}">${intlPhone(esc(b.phone))}</a>` : 'Number hidden'}</small></span>
  <span>${esc(b.diaryName)}${b.shared && ['booked', 'held'].includes(b.status) ? '<small>No doctor yet</small>' : ''}<small>${b.mode === 'video' ? 'Video' : 'Visit'}, ${BSOURCE[b.source]}</small></span>
  <span><span class="chip">${b.status === 'held' && new Date(b.holdUntil) < new Date() ? 'Not paid in time' : BSTATUS[b.status]}</span>${paidText(b)}${b.untold ? '<small class="ewarn">She has not been told yet. Trying again.</small>' : ''}${b.note ? `<small>${esc(b.note)}</small>` : ''}</span>
  <span class="menu">${canEdit && (['booked', 'held'].includes(b.status) || canPayDesk(b) || b.deskRefundDue) ? `<button class="icon-btn" data-menu aria-label="Actions for ${esc(b.name)}">${I.more}</button><div class="menu-pop">
    ${b.status === 'booked' && istDayOf(b.start) <= istToday() ? '<button data-act="attended">She came</button>' : ''}${b.status === 'booked' && new Date(b.start) <= new Date() ? '<button data-act="missed">She did not come</button>' : ''}
    ${b.deskRefundDue ? '<button data-act="back">Money given back</button>' : ''}${canPayDesk(b) ? '<button data-act="desk">Paid at Florem</button>' : ''}${['booked', 'held'].includes(b.status) ? `<button data-act="give">${b.shared ? 'Give to a doctor' : 'Give to another doctor'}</button><button data-act="move">Move</button><button data-act="cancel" class="bad">Cancel the booking</button>` : ''}</div>` : ''}</span></div>`;

function bindBookings(list, rows, load) {
  $$('.brow', list).forEach(row => {
    if (!row.querySelector('[data-menu]')) return;
    const b = rows.find(x => x.id === row.dataset.id), chat = b.source === 'whatsapp';
    const act = async (what, body, done) => {
      try {
        const r = await api('POST', `admin/bookings/${b.id}/${what}`, body || {});
        const quiet = what === 'move' && Date.parse(body.start) === Date.parse(b.start);
        toast(`${done} ${!r.viaWhatsapp ? '' : quiet ? 'She is not messaged: the time is the same.' : ['attended', 'paid-at-desk', 'desk-refunded'].includes(what) ? '' : r.told ? 'She has been told on WhatsApp.' : 'She has not been told yet: Connect is not answering. The site keeps trying.'}`.trim(), { bad: r.viaWhatsapp && !r.told, ms: 7000 });
      } catch (ex) { toast(ex.message, { bad: true }); }
      load();
    };
    const tell = chat ? 'She is told on WhatsApp.' : b.callUnsafe ? 'She must not be phoned now: ask the nurse how to tell her.' : 'She did not book on WhatsApp, so tell her yourself.';
    bindMenu(row, {
      attended: () => act('attended', null, 'Recorded.'),
      back: async () => { if (await confirmDialog({ title: `${esc(b.name)} has her money back?`, body: 'Record this only when she has it. The reminder then goes away.', ok: 'Yes, she has it' })) act('desk-refunded', null, 'Recorded.'); },
      desk: async () => { if (await confirmDialog({ title: `${esc(b.name)} paid at Florem?`, body: `Record this only when you have the money. It cannot be undone here.${chat ? ' Her payment link on WhatsApp stops working.' : ''}`, ok: 'Yes, she paid' })) act('paid-at-desk', null, 'Recorded.'); },
      missed: async () => { if (await confirmDialog({ title: `${esc(b.name)} did not come?`, body: chat ? 'She gets one “we missed you” message and goes on the call-back list.' : 'Nothing is sent to her.', ok: 'Yes, record it' })) act('no-show', null, 'Recorded.'); },
      cancel: async () => { if (await confirmDialog({ title: `Cancel ${esc(b.name)}'s booking?`, body: `${dayName(istDayOf(b.start))}, ${istTime(b.start)}. ${tell}${b.deskPaidAt ? ' She paid at Florem: give the money back at the desk. The booking reminds you until you record it.' : b.paidAt ? ` Her ₹${b.fee} goes back in full.` : ''}`, ok: 'Cancel the booking', cancel: 'Keep it', danger: true })) act('cancel', null, 'Cancelled.'); },
      give: async () => {
        const { diaries } = await api('GET', 'admin/diaries').catch(ex => { toast(ex.message, { bad: true }); return {}; });
        const open = (diaries || []).filter(x => x.active && !x.shared && x.id !== b.diaryId && (b.mode === 'visit' || x.offersVideo));
        if (!open.length) return diaries && toast('There is no other doctor with a diary for this. Add one under Diaries and hours.', { bad: true });
        const d = openDialog(`<h2>Give ${esc(b.name)} to a doctor</h2><p>Now: ${dayName(istDayOf(b.start))}, ${istTime(b.start)}, ${esc(b.diaryName)}.${chat ? ' She gets a message only if the time changes.' : ''} The doctor can then see ${chat ? 'her chat' : 'the booking'}.</p><form id="gf"><input type="hidden" name="mode" value="${b.mode}">
          <label class="field"><span>Doctor</span><select class="select" name="diary">${open.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
          <label class="field"><span>Day</span><input class="input" type="date" name="day" min="${istToday()}" value="${istDayOf(b.start) < istToday() ? istToday() : istDayOf(b.start)}" required></label>
          <label class="field"><span>Free time</span><select class="select" name="start" required></select></label>
          <div class="notice" id="gnote" role="status" hidden></div>
          <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Give to this doctor</button></div></form>`);
        const f = d.querySelector('#gf'), note = d.querySelector('#gnote');
        const say = () => { note.hidden = !f.start.value || Date.parse(f.start.value) === Date.parse(b.start); note.textContent = `This is a new time. ${tell}`; };
        const times = async () => { await fillSlots(f, f.diary.value, b.start); say(); };
        f.diary.onchange = f.day.onchange = times;
        f.start.onchange = say;
        times();
        f.onsubmit = e => { e.preventDefault(); const body = { start: f.start.value, diaryId: Number(f.diary.value) }; d.close(); act('move', body, 'Given to the doctor.'); };
      },
      move: () => {
        const d = openDialog(`<h2>Move ${esc(b.name)}</h2><p>Now: ${dayName(istDayOf(b.start))}, ${istTime(b.start)}. ${tell}</p><form id="mf"><input type="hidden" name="mode" value="${b.mode}">
          <label class="field"><span>New day</span><input class="input" type="date" name="day" min="${istToday()}" value="${istDayOf(b.start) < istToday() ? istToday() : istDayOf(b.start)}" required></label>
          <label class="field"><span>Free time</span><select class="select" name="start" required></select></label>
          <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Keep the old time</button><button class="btn btn-primary">Move</button></div></form>`);
        const f = d.querySelector('#mf');
        f.day.onchange = () => fillSlots(f, b.diaryId);
        fillSlots(f, b.diaryId);
        f.onsubmit = e => { e.preventDefault(); const start = f.start.value; d.close(); act('move', { start }, 'Moved.'); };
      },
    });
  });
}

/** Picks a free time: fills the select from the chosen diary, kind and day. */
async function fillSlots(f, diaryId, wish) {
  const sel = f.start;
  sel.innerHTML = '<option value="">Loading…</option>';
  const key = f.dataset.asked = `${diaryId}|${f.mode.value}|${f.day.value}`;
  try {
    const { slots } = await api('GET', `admin/bookings/slots?diary=${diaryId}&mode=${f.mode.value}&day=${f.day.value}`);
    if (f.dataset.asked !== key) return;
    sel.innerHTML = slots.length ? slots.map(s => `<option value="${s}" ${Date.parse(s) === Date.parse(wish) ? 'selected' : ''}>${istTime(s)}</option>`).join('') : '<option value="">No free time on this day</option>';
  } catch (ex) { if (f.dataset.asked === key) sel.innerHTML = `<option value="">${esc(ex.message)}</option>`; }
}

async function bookingDialog(day, after) {
  const { diaries } = await api('GET', 'admin/diaries').catch(ex => { toast(ex.message, { bad: true }); return { diaries: null }; });
  if (!diaries) return;
  const open = diaries.filter(x => x.active);
  if (!open.length) return toast('Add a diary with its hours first.', { bad: true });
  const d = openDialog(`<h2>Add a visit</h2><p>Video consultations are booked in the WhatsApp chat, where she gets the link.</p><form id="bf">
    <label class="field"><span>Doctor or diary</span><select class="select" name="diary">${open.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
    <input type="hidden" name="mode" value="visit">
    <label class="field"><span>Day</span><input class="input" type="date" name="day" value="${day < istToday() ? istToday() : day}" min="${istToday()}" required></label>
    <label class="field"><span>Free time</span><select class="select" name="start" required></select></label>
    <label class="field"><span>Name</span><input class="input" name="name" required maxlength="120"></label>
    <label class="field"><span>Mobile number</span><input class="input" name="phone" inputmode="tel" required maxlength="20"></label>
    <label class="field"><span>Age (optional)</span><input class="input" name="age" type="number" min="1" max="119"></label>
    <label class="field"><span>How did she book?</span><select class="select" name="source"><option value="phone">By phone</option><option value="walk_in">At the desk</option></select></label>
    <label class="field"><span>Note (optional)</span><input class="input" name="note" maxlength="500"></label>
    <div class="notice bad" id="bErr" role="alert" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Book</button></div></form>`);
  const f = d.querySelector('#bf'), times = () => fillSlots(f, f.diary.value);
  f.diary.onchange = f.day.onchange = times;
  times();
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('.btn-primary');
    busy(btn, true);
    try {
      await api('POST', 'admin/bookings', { diaryId: Number(f.diary.value), start: f.start.value, name: f.name.value, phone: f.phone.value, age: f.age.value, source: f.source.value, note: f.note.value });
      d.close(); toast('Booked.'); after(f.day.value);
    } catch (ex) { const el = d.querySelector('#bErr'); el.textContent = ex.message; el.hidden = false; if (ex.status === 409) times(); }
    busy(btn, false);
  };
}

/* ================= diaries ================= */
const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
const HMODE = { both: 'Visit and video', visit: 'Visit only', video: 'Video only' };
const plusDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const shortDay = day => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayHours = (d, day) => d.hours.filter(h => h.day === new Date(day).getUTCDay()).sort((a, b) => a.from.localeCompare(b.from));
/** 09:00 as "9 am", 17:30 as "5:30 pm". */
const clock = t => { const [h, m] = t.split(':'); return `${h % 12 || 12}${m === '00' ? '' : `:${m}`} ${h < 12 ? 'am' : 'pm'}`; };
/** "video only" says something only where the doctor takes both. */
const kindOf = (d, h) => (d.offersVideo && h.mode !== 'both' ? HMODE[h.mode].toLowerCase() : '');

async function viewDiaries(main, week) {
  const { diaries } = await api('GET', 'admin/diaries');
  const today = istToday(), monday = d => plusDays(d, -((new Date(d).getUTCDay() + 6) % 7));
  week = monday(week || today);
  const days = WEEK.map((_, i) => plusDays(week, i));
  const cell = (d, day) => {
    const off = d.daysOff.includes(day), hours = dayHours(d, day);
    const said = off ? 'Day off' : hours.map(h => `${clock(h.from)} to ${clock(h.to)}${kindOf(d, h) ? `, ${kindOf(d, h)}` : ''}`).join('; ') || 'No hours';
    return `<td data-label="${WEEK[days.indexOf(day)][1].slice(0, 3)} ${shortDay(day)}" class="${day === today ? 'today' : ''}"><button type="button" class="dcell ${off ? 'off' : hours.length ? '' : 'none'}" data-day="${day}" aria-label="${esc(d.name)}, ${dayName(day)}: ${said}. Change">
      ${off ? '<b>Day off</b>' : hours.map(h => `<span><b>${clock(h.from)} – ${clock(h.to)}</b>${kindOf(d, h) ? `<small>${h.mode === 'video' ? I.video : ''}${kindOf(d, h)}</small>` : ''}</span>`).join('') || 'No hours'}</button></td>`;
  };
  const row = d => {
    const later = d.daysOff.filter(x => !days.includes(x));
    return `<tr data-id="${d.id}" class="${d.active ? '' : 'closed'}"><th scope="row"><div class="dname"><b>${esc(d.name)}</b><button class="btn btn-line btn-sm" data-edit aria-label="Edit ${esc(d.name)}">Edit</button></div>
      <p>${d.shared ? 'Shared by the hospital: no doctor of its own' : esc(d.about || 'No line about this doctor yet')}</p>
      <span class="chips">${d.active ? '' : '<span class="chip hot">Closed for booking</span>'}<span class="chip ${d.offersVideo ? 'video' : 'novideo'}">${d.offersVideo ? `${I.video}Video ${d.videoFee ? `₹${d.videoFee}` : 'free'}` : 'No video'}</span><span class="chip">Visit ${d.visitFee ? `₹${d.visitFee}` : 'fee not set'}</span><span class="chip">${d.slotMinutes} min</span></span>
      ${later.length ? `<p>Also off: ${later.slice(0, 3).map(shortDay).join(', ')}${later.length > 3 ? ` and ${later.length - 3} more` : ''}</p>` : ''}</th>${days.map(x => cell(d, x)).join('')}</tr>`;
  };
  main.innerHTML = `<div class="topline"><div><h1>Diaries and hours</h1><p>When each doctor can be booked. The WhatsApp assistant offers only these times. Choose a day to change it.</p></div><button class="btn btn-primary" id="dadd2">${I.plus}Add a diary</button></div>
    <div class="filters dweek"><button class="btn btn-line btn-sm" data-week="-7" ${week <= monday(today) ? 'disabled' : ''}>Week before</button><b role="status">${shortDay(days[0])} to ${shortDay(days[6])}</b><button class="btn btn-line btn-sm" data-week="7">Next week</button>
      <label class="dgo"><span>Go to</span><input class="input" type="date" min="${today}" value="${week < today ? today : week}"></label></div>
    <div data-screen="diaries">${diaries.length ? `<table class="dtable"><thead><tr><th scope="col">Doctor</th>${days.map((x, k) => `<th scope="col" class="${x === today ? 'today' : ''}">${WEEK[k][1].slice(0, 3)}<small>${x === today ? 'Today' : shortDay(x)}</small></th>`).join('')}</tr></thead>
      <tbody>${diaries.map(row).join('')}</tbody></table>` : '<div class="empty-state"><h3>No diaries yet</h3><p>Add one for each doctor who takes appointments, and one with the code FLRM for the hospital.</p></div>'}</div>`;
  const again = (w = week, focus) => viewDiaries(main, w).then(() => focus && $(focus, main)?.focus()).catch(ex => toast(ex.message, { bad: true }));
  $('#dadd2').onclick = () => diaryDialog(null, () => again());
  $$('[data-week]', main).forEach(b => (b.onclick = () => again(plusDays(week, Number(b.dataset.week)), `[data-week="${b.dataset.week}"]:not([disabled])`)));
  $('.dgo input', main).onchange = e => { if (e.target.value) again(e.target.value < today ? today : e.target.value, '.dgo input'); };
  $$('tr[data-id]', main).forEach(tr => {
    const d = diaries.find(x => x.id === Number(tr.dataset.id));
    tr.querySelector('[data-edit]').onclick = () => diaryDialog(d, () => again(week, `tr[data-id="${d.id}"] [data-edit]`));
    $$('[data-day]', tr).forEach(b => (b.onclick = () => dayDialog(d, b.dataset.day, () => again(week, `tr[data-id="${d.id}"] [data-day="${b.dataset.day}"]`))));
  });
}

/** One day of one doctor: take it off, alone or with the days after it, or change that weekday's hours. */
function dayDialog(d, day, after) {
  const off = d.daysOff.includes(day), past = day < istToday(), weekday = dayName(day).split(',')[0], hours = dayHours(d, day);
  const dlg = openDialog(`<h2>${esc(d.name)}</h2><p>${dayName(day)}. ${off ? 'Day off.' : hours.length ? `Hours ${hours.map(h => `${clock(h.from)} to ${clock(h.to)}`).join(' and ')}.` : 'No hours on this weekday.'}</p>
    <form id="dayf">${past ? '<p class="ekind">This day has passed.</p>' : off ? '' : `<label class="field"><span>Off until and including</span><input class="input" type="date" name="until" min="${day}" max="${plusDays(day, 59)}" value="${day}" required><small>Leave it as it is for this one day. No new bookings are taken on days off.</small></label>`}
    <div class="notice bad" id="dayErr" role="alert" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-hours>Change ${weekday} hours</button>${past ? '' : `<button class="btn btn-primary">${off ? 'Open this day again' : 'Take off'}</button>`}</div></form>`);
  const f = dlg.querySelector('#dayf');
  dlg.querySelector('[data-hours]').onclick = () => diaryDialog(d, after, new Date(day).getUTCDay());
  f.onsubmit = async e => {
    e.preventDefault();
    const btn = f.querySelector('.btn-primary');
    busy(btn, true);
    let booked = 0, x = day;
    try {
      if (off) await api('DELETE', `admin/diaries/${d.id}/days-off/${day}`, {});
      else for (; x <= f.until.value; x = plusDays(x, 1)) booked += (await api('PUT', `admin/diaries/${d.id}/days-off/${x}`, {})).bookings;
    } catch (ex) {
      const el = dlg.querySelector('#dayErr'); el.textContent = `${x > day ? `Saved up to ${dayName(plusDays(x, -1))}, then stopped. ` : ''}${ex.message}`; el.hidden = false;
      return busy(btn, false);
    }
    dlg.close();
    if (booked) await confirmDialog({ title: `${booked} booked on ${f.until.value > day ? 'these days' : 'this day'}`, body: 'No new bookings are taken. Those already booked are not told: move or cancel them under Bookings.', ok: 'I will do that', cancel: 'Close' });
    else toast(off ? 'Open for booking again.' : 'Saved as off.');
    after();
  };
}

function diaryDialog(x, after, focusDay = null) {
  const range = (h = { from: '10:00', to: '14:00', mode: 'both' }) => `<div class="hline"><input class="input" type="time" data-h="from" value="${h.from}" aria-label="From" required><span>to</span><input class="input" type="time" data-h="to" value="${h.to}" aria-label="To" required>
    <select class="select" data-h="mode" aria-label="Kind">${Object.entries(HMODE).map(([k, v]) => `<option value="${k}" ${k === h.mode ? 'selected' : ''}>${v}</option>`).join('')}</select><button type="button" class="icon-btn" data-rm aria-label="Remove these hours">${I.x}</button></div>`;
  const d = openDialog(`<h2>${x ? `Edit ${esc(x.name)}` : 'Add a diary'}</h2><form id="yf">
    <div class="two"><label class="field"><span>Doctor or diary name</span><input class="input" name="name" value="${esc(x?.name || '')}" required maxlength="100"></label>
    <label class="field"><span>Code</span><input class="input" name="code" value="${esc(x?.code || '')}" required maxlength="20"><small>The WhatsApp assistant uses the same code.</small></label></div>
    <label class="field"><span>About, one line (optional)</span><input class="input" name="about" value="${esc(x?.about || '')}" maxlength="80" placeholder="e.g. Pregnancy and high-risk care"><small>Women read this on WhatsApp when they choose a doctor.</small></label>
    <div class="three"><label class="field"><span>Minutes each</span><input class="input" type="number" name="slot" min="5" max="240" value="${x?.slotMinutes || 15}" required></label>
    <label class="field"><span>Visit fee, ₹</span><input class="input" type="number" name="vfee" min="0" value="${x?.visitFee ?? ''}"><small>Empty: she cannot pay it on WhatsApp.</small></label>
    <label class="field"><span>Video fee, ₹</span><input class="input" type="number" name="fee" min="0" value="${x?.videoFee ?? ''}"><small>Empty: free.</small></label></div>
    <div class="dticks"><label class="check"><input type="checkbox" name="video" ${x?.offersVideo ? 'checked' : ''}><span>Takes video consultations</span></label>
    <label class="check"><input type="checkbox" name="active" ${x?.active === false ? '' : 'checked'}><span>Open for booking</span></label></div>
    <h3 class="hhead">Weekly hours, India time</h3><div id="hdays">${WEEK.map(([n, name]) => `<div class="hday" data-day="${n}" role="group" aria-label="${name}"><b>${name}</b><div class="hranges">${(x?.hours || []).filter(h => h.day === n).sort((a, b) => a.from.localeCompare(b.from)).map(range).join('')}</div>
      <span><button type="button" class="btn btn-line btn-sm" data-add aria-label="Add hours on ${name}">${I.plus}Add</button><button type="button" class="btn btn-quiet btn-sm" data-copy aria-label="Copy ${name}'s hours to every day">Copy to every day</button></span></div>`).join('')}</div>
    <div class="notice bad" id="yErr" role="alert" hidden></div>
    <div class="dlg-acts dstick"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`, { wide: true });
  const f = d.querySelector('#yf'), box = d.querySelector('#hdays');
  const read = day => $$('.hline', day).map(l => { const v = k => l.querySelector(`[data-h=${k}]`).value; return { day: Number(day.dataset.day), from: v('from'), to: v('to'), mode: v('mode') }; });
  box.onclick = e => {
    const day = e.target.closest('.hday'), b = e.target.closest('button');
    if (!b) return;
    if (b.matches('[data-rm]')) { b.closest('.hline').remove(); day.querySelector('[data-add]').focus(); }
    if (b.matches('[data-add]')) {
      // After the last hours of the day, or the usual morning.
      const last = read(day).at(-1), from = last && last.to < '22:00' ? last.to : '10:00';
      day.querySelector('.hranges').insertAdjacentHTML('beforeend', range({ from, to: last && last.to < '22:00' ? `${String(Number(from.slice(0, 2)) + 2).padStart(2, '0')}${from.slice(2)}` : '14:00', mode: last?.mode || 'both' }));
      $$('.hline', day).at(-1).querySelector('input').focus();
    }
    if (b.matches('[data-copy]')) { const html = read(day).map(range).join(''); $$('.hranges', box).forEach(r => (r.innerHTML = html)); toast(`Every day now has the hours of ${day.querySelector('b').textContent}. Press Save to keep them.`); }
  };
  if (focusDay !== null) { const day = box.querySelector(`[data-day="${focusDay}"]`); day.scrollIntoView({ block: 'center' }); (day.querySelector('input') || day.querySelector('[data-add]')).focus(); }
  f.onsubmit = async e => {
    e.preventDefault();
    const data = { name: f.name.value, about: f.about.value, code: f.code.value, slotMinutes: f.slot.value, offersVideo: f.video.checked, visitFee: f.vfee.value, videoFee: f.fee.value, active: f.active.checked, hours: $$('.hday', box).flatMap(read) };
    const btn = f.querySelector('.dstick .btn-primary');
    busy(btn, true);
    try { await api(x ? 'PUT' : 'POST', `admin/diaries${x ? `/${x.id}` : ''}`, data); d.close(); toast('Saved.'); after(); }
    catch (ex) { const el = d.querySelector('#yErr'); el.textContent = ex.message; el.hidden = false; el.scrollIntoView({ block: 'nearest' }); busy(btn, false); }
  };
}

/* ================= WhatsApp report ================= */
async function viewReport(main) {
  let days = 30;
  main.innerHTML = `<div class="topline"><div><h1>WhatsApp report</h1><p>How the WhatsApp assistant is used. Counts only, no patient details.</p></div><a class="btn btn-line" id="rcsv" download>${I.download}Download for Excel</a></div>
    <div class="filters"><div class="seg" role="group" aria-label="Period" id="rseg">${[7, 30, 90, 365].map(d => `<button data-d="${d}">${d} days</button>`).join('')}</div></div><div id="rbody" data-screen="report"></div>`;
  const load = async () => {
    $$('#rseg button').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.d) === days));
    $('#rcsv').href = `/api/admin/whatsapp-report.csv?days=${days}`;
    const { week: w, sources, doctors } = await api('GET', `admin/whatsapp-report?days=${days}`);
    if (!$('#rbody')) return;
    const n = v => nf(v ?? 0), sum = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
    const rows = [['New chats', n(w.new_chats)], ['Messages from women', n(w.messages_in)], ['Bookings', n(sum(w.bookings))], ['Missed visits', n(w.no_shows)], ['Call-backs asked for', n(w.call_leads)], ['Call-backs reached', n(w.call_leads_reached)],
      ['Emergencies', n(w.emergencies?.emergency)], ['Distress cases', n(w.emergencies?.distress)], ['Usual wait for an emergency call-back', w.emergency_callback_minutes == null ? 'Not known' : `${n(w.emergency_callback_minutes)} min`], ['Questions for a nurse', n(sum(w.drafts))]];
    const table = (head, body) => `<table class="rtable"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${body.map(([k, ...v]) => `<tr><th scope="row">${esc(k)}</th>${v.map(x => `<td>${x === null ? 'Not known' : n(x)}</td>`).join('')}</tr>`).join('')}</table>`;
    $('#rbody').innerHTML = `<section class="box" style="margin-bottom:14px"><h3>Doctors, last ${days} days</h3><p class="muted">Outreached: women whose first ever message on WhatsApp came through that doctor's link. Booked: women who made a booking that was not cancelled, by WhatsApp, phone or at the desk. Bookings nobody has given to a doctor yet count under Florem. Outreached and booked: women in both. Each woman counts once.</p>
      ${table(['Doctor', 'Outreached', 'Booked', 'Outreached and booked'], doctors.map(d => [d.name, d.outreached, d.booked, d.both]))}
      ${doctors[0].outreached === null ? '<div class="notice bad" style="margin:12px 0 0">Connect did not say who came through which link, so those two counts are not known. Booked comes from this website and is complete.</div>' : ''}</section>
      <section class="box" style="margin-bottom:14px"><h3>Last 7 days</h3><table class="rtable">${rows.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${v}</td></tr>`).join('')}</table></section>
      <section class="box"><h3>Links and ads, last ${days} days</h3>${sources.length ? table(['Source', 'Clicks', 'Chats', 'Bookings'], sources.map(s => [s.source, s.clicks, s.chats, s.bookings])) : '<p class="muted">No clicks or chats from a link or ad in this period.</p>'}</section>`;
  };
  $$('#rseg button').forEach(b => (b.onclick = () => { days = Number(b.dataset.d); load().catch(ex => toast(ex.message, { bad: true })); }));
  await load();
}

/* ================= one chat ================= */
const chatDrafts = {}; // half-written replies, kept while the panel is open
const chatDay = d => { const day = istDayOf(d); return day === istToday() ? 'Today' : day === istToday(-1) ? 'Yesterday' : dayName(day); };

function chatMessages(messages) {
  let day = '', from = '';
  return messages.map(m => {
    const d = chatDay(m.at), who = m.fromHer ? 'Her' : m.by || 'Florem assistant';
    const head = d !== day ? `<h2 class="cday">${d}</h2>` : '', name = head || who !== from;
    day = d; from = who;
    const text = m.text ? esc(m.text) : `<i>${m.template ? `Standard message: ${esc(m.template.replaceAll('_', ' '))}` : 'Photo, voice note or file'}</i>`;
    return `${head}<div class="cmsg ${m.fromHer ? 'her' : m.by ? 'us staff' : 'us'}${m.private ? ' private' : ''}${name ? ' first' : ''}">${name ? `<b>${m.fromHer ? '' : m.by ? I.users : I.chat}${esc(who)}</b>` : `<span class="sr">${esc(who)}: </span>`}<span>${text}</span><small>${m.private ? `${I.lock}Private, ` : ''}${istTime(m.at)}</small></div>`;
  }).join('') || '<div class="empty-state"><h3>No messages yet</h3></div>';
}

function chatSide(c) {
  const facts = [['Pregnancy', c.weeks ? `${c.weeks} weeks` : (c.stage || '').replaceAll('_', ' ')], ['Age', c.age]].filter(([, v]) => v);
  const row = b => `<li><b>${dayName(istDayOf(b.start))}, ${istTime(b.start)}</b><span>${esc(b.diaryName)}, ${b.mode === 'video' ? 'video' : 'visit'}</span><span class="chip">${BSTATUS[b.status]}</span>${paidText(b)}
    ${canOpen('bookings') ? `<a href="#/${state.world}/bookings?day=${istDayOf(b.start)}">See this day</a>` : ''}</li>`;
  const e = c.openEmergency;
  return `${e ? `<section class="calarm"><h2>${I.alert}${e.kind === 'emergency' ? 'Emergency open' : 'Distress case open'}</h2><p>Waiting ${waited(e.createdAt)}. Writing here does not close it.</p><a class="btn btn-line btn-sm" href="#/${state.world}/emergencies">Go to the case</a></section>`
    : e === null ? '<section class="calarm"><p>Connect did not say if she has an open emergency. Look under Emergencies.</p></section>' : ''}
    <section><h2>Her details</h2><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}
      <dt>Phone</dt><dd>${c.noCall ? '<b class="ewarn">Do not phone</b>' : c.phone ? `<a href="tel:+${esc(c.phone)}">${intlPhone(esc(c.phone))}</a>` : 'Not shown'}</dd></dl></section>
    <section><h2>Bookings</h2>${c.bookings.length ? `<ul>${c.bookings.map(row).join('')}</ul>` : '<p>She has no booking.</p>'}</section>`;
}

async function viewChat(main, id) {
  main.innerHTML = `<div class="chatpage"><header class="chead"><a class="icon-btn" href="#/${state.world}/chats" aria-label="Back to chats">${I.back}</a>
      <div class="cwho"><h1 id="cname">Chat</h1><p id="cfacts"></p></div><div class="cstate" id="cstate" role="status"></div>
      <button class="btn btn-line btn-sm" id="cinfo" type="button" aria-expanded="false" aria-controls="cside">Details</button></header>
    <section class="cconv" aria-label="Conversation">
      <div class="cstrip" id="cfail" role="alert" hidden></div>
      <div class="cstrip stop" id="cnocall" hidden>${I.nophone}<p><b>DO NOT PHONE.</b> She may be hurt at home and has not said that a call is safe. Answer her only here.</p>${isNurse() ? '<button class="btn btn-sm" type="button" id="csafe">A call is safe now</button>' : ''}</div>
      <div class="cscroll" id="cmsgs" data-screen="chat" tabindex="0" role="region" aria-label="Messages"><div class="empty-state">Loading…</div></div>
      <form class="cform" id="cform"><button class="btn btn-primary btn-sm cnew" id="cnew" type="button" hidden>${I.down}New message</button><div class="cbar" id="cbar"></div>
        <div class="cwrite" id="cwrite"><label class="sr" for="ctext">Your message to her</label><textarea class="textarea" id="ctext" name="text" maxlength="2000" rows="2" placeholder="Write to her. She reads it as “Florem: …”" aria-describedby="chint" required></textarea>
          <button class="btn btn-primary">Send</button><small id="chint">Ctrl and Enter sends</small></div></form></section>
    <aside class="chatside" id="cside" aria-label="About her"></aside></div>`;
  const here = () => main.contains($('#cmsgs')) && location.hash.includes(id);
  const failed = (why = '') => { $('#cfail').hidden = !why; const t = why && `NOT CONNECTED. ${why} New messages may be missing. Trying again every 10 seconds.`; if ($('#cfail').textContent !== t) $('#cfail').textContent = t; };
  const url = `admin/chats/${id}`, box = $('#cmsgs'), form = $('#cform');
  let shown = null, busyNow = false, cur = null;
  const atEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const toEnd = () => { box.scrollTop = box.scrollHeight; $('#cnew').hidden = true; };
  box.onscroll = () => { if (atEnd()) $('#cnew').hidden = true; };
  $('#cnew').onclick = toEnd;
  form.text.value = chatDrafts[id] || '';
  form.text.oninput = () => { chatDrafts[id] = form.text.value; };
  form.text.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); form.requestSubmit(); } };
  $('#cinfo').onclick = e => { const open = $('.chatpage').classList.toggle('info'); e.currentTarget.setAttribute('aria-expanded', open); };

  const paint = c => {
    const first = !cur, stay = !first && !atEnd(), more = !first && c.messages.length > cur.messages.length;
    cur = c;
    $('#cname').textContent = c.name || 'Name not given';
    $('#cfacts').textContent = herFacts(c);
    $('#cstate').innerHTML = `<span class="chip ${c.takenOver ? 'mine' : ''}">${c.takenOver ? `${I.users}${esc(c.takenOverBy || 'Staff')} has this chat` : `${I.chat}The assistant is answering`}</span>${c.openEmergency ? `<span class="chip hot">${I.alert}${c.openEmergency.kind === 'emergency' ? 'Emergency open' : 'Distress case open'}</span>` : ''}`;
    $('#cnocall').hidden = !c.noCall;
    const top = box.scrollTop;
    box.innerHTML = chatMessages(c.messages);
    $('#cside').innerHTML = chatSide(c);
    $('#cwrite').hidden = !c.canReply;
    form.querySelector('.cwrite .btn').textContent = c.takenOver ? 'Send' : 'Take over and send';
    $('#cbar').innerHTML = !c.canReply ? `<p><b>You cannot write to her now.</b> She has not written in the last 24 hours, and WhatsApp allows no messages after that.${c.noCall ? ' Do not phone her: ask the clinical lead.' : ''}</p>`
      : c.takenOver ? `<p>The assistant is silent. Hand the chat back when you have finished.</p><button class="btn btn-line btn-sm" type="button" data-take>Hand back to the assistant</button>`
      : '<p>The assistant answers her until you take over.</p><button class="btn btn-line btn-sm" type="button" data-take>Take over the chat</button>';
    // After the form has its height, so that the newest message is in view.
    if (stay) { box.scrollTop = top; if (more) $('#cnew').hidden = false; } else toEnd();
    const t = $('[data-take]', main);
    if (t) t.onclick = async () => {
      busy(t, true);
      try { await api('POST', `${url}/takeover`, { on: !c.takenOver }); } catch (ex) { toast(ex.message, { bad: true }); }
      await load(); busy(t, false); if (!c.takenOver && here()) form.text.focus();
    };
    const safe = $('#csafe');
    if (safe) safe.onclick = async () => {
      // What the nurse has read when deciding: if she writes meanwhile, Connect refuses.
      const seen = c.messages.findLast(m => m.fromHer)?.at;
      if (!(await confirmDialog({ title: 'Is a call safe for her now?', body: 'Say yes only if you are sure, for example because she told you so. All staff then see her number and can phone her again. This does not close her case. Your name is recorded.', ok: 'Yes, a call is safe', cancel: 'No, do not phone', danger: true }))) return;
      try { await api('POST', `${url}/call-safe`, { seen }); toast('Recorded. She can be phoned again.'); }
      catch (ex) { toast(`NOT changed. ${ex.message}`, { bad: true, ms: 9000 }); }
      load();
    };
  };
  const load = async () => {
    if (busyNow) return;
    busyNow = true;
    try {
      const { chat } = await api('GET', url, undefined, { timeout: 15_000 });
      if (here()) {
        const now = JSON.stringify(chat);
        if (now !== shown) paint(chat);
        shown = now;
        failed();
      }
    } catch (e) { if (here()) { if (!cur) box.innerHTML = ''; failed(e.status ? e.message : 'This computer cannot reach the website.'); } }
    busyNow = false;
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const btn = form.querySelector('.cwrite .btn'), text = form.text.value;
    if (!text.trim() || !cur || btn.disabled) return;
    busy(btn, true);
    try {
      if (!cur.takenOver) await api('POST', `${url}/takeover`, { on: true });
      await api('POST', `${url}/messages`, { text });
      delete chatDrafts[id]; form.text.value = ''; toEnd();
    } catch (ex) { toast(`Not confirmed as sent. ${ex.message} Look at the chat before you send it again.`, { bad: true, ms: 9000 }); }
    busy(btn, false);
    if (!here()) return;
    await load(); form.text.focus();
  };
  viewTimer = setInterval(load, 10_000);
  await load();
}

/* ================= access log ================= */
async function viewAccessLog(main, connect = false) {
  main.innerHTML = `<div class="topline"><div><h1>Access log</h1><p>Who opened or acted on a patient case, and who changed someone's role. Admins are recorded too. Times are when it happened; case numbers match Connect.</p></div></div>
    <div class="filters"><div class="seg" role="group" aria-label="Which record"><button data-log="" aria-pressed="${!connect}">This website</button><button data-log="1" aria-pressed="${connect}">WhatsApp assistant</button></div></div>
    <div class="list" id="alist"><div class="lrow head"><span>When</span><span>Who</span><span>What</span><span>Item</span></div></div>
    <button class="btn btn-line" id="amore" style="margin-top:14px" hidden>Show older</button>`;
  let before = '';
  const load = async () => {
    const { entries } = await api('GET', `admin/${connect ? 'connect-audit' : 'access-log'}${before ? `?before=${encodeURIComponent(before)}` : ''}`);
    if (!$('#alist')) return;
    if (!entries.length && !before) $('#alist').innerHTML = '<div class="empty-state"><h3>Nothing recorded yet</h3></div>';
    else $('#alist').insertAdjacentHTML('beforeend', entries.map(e => `<div class="lrow"><span class="when">${fmtDateTime(e.at)}</span><span><b>${esc(e.userName)}</b><small>${esc((e.role || '').replace('_', ' '))}</small></span><span>${esc(e.action)}${e.detail ? `<small>${esc(e.detail)}</small>` : ''}</span><code>${esc(e.item)}</code></div>`).join(''));
    before = connect ? entries.at(-1)?.at : entries.at(-1)?.id;
    $('#amore').hidden = entries.length < (connect ? 200 : 100);
  };
  $$('[data-log]', main).forEach(b => (b.onclick = () => viewAccessLog(main, !!b.dataset.log).catch(ex => toast(ex.message, { bad: true }))));
  $('#amore').onclick = () => load().catch(ex => toast(ex.message, { bad: true }));
  await load();
}

function showTempPassword(u, pw) {
  const msg = `Hi ${u.name.split(' ')[0]}, here is your login for the Florem website editor.\n\nAddress: ${location.origin}/admin\nEmail: ${u.email}\nTemporary password: ${pw}\n\nYou'll be asked to choose your own password when you first sign in.`;
  const d = openDialog(`<h2>Temporary password for ${esc(u.name)}</h2><p>Share this with them privately. It is shown only once.</p>
    <div class="secret"><code>${esc(pw)}</code><button class="btn btn-line btn-sm" data-cp>${I.copy}Copy</button></div>
    <div class="dlg-acts"><a class="btn btn-line" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">Send on WhatsApp</a><button class="btn btn-line" data-msg>${I.copy}Copy message</button><button class="btn btn-primary" data-close>Done</button></div>`);
  d.querySelector('[data-cp]').onclick = () => navigator.clipboard?.writeText(pw).then(() => toast('Password copied.'));
  d.querySelector('[data-msg]').onclick = () => navigator.clipboard?.writeText(msg).then(() => toast('Message copied.'));
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
}


/* ================= call-back requests ================= */
const QSTATUS = { new: 'New', called: 'Called', booked: 'Booked', no_answer: 'No answer', closed: 'Closed' };
const telLink = p => `tel:+91${p}`;
const waLink = (q, text) => `https://wa.me/91${q.phone}?text=${encodeURIComponent(text || `Hello ${q.name.split(' ')[0]}, this is Florem Hospital, Amritsar, about your request for ${q.need.toLowerCase()}.`)}`;
const fmtPhone = p => `${p.slice(0, 5)} ${p.slice(5)}`;

async function viewQueries(main) {
  let status = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || 'new', search = '', need = '';
  main.innerHTML = `<div class="topline"><div><h1>Call-back requests</h1><p>People who asked Florem to call them from the website. Call them, then mark what happened so everyone on the desk can see it.</p></div>
    ${state.user.role === 'admin' ? `<a class="btn btn-line" href="/api/admin/queries.csv" download>${I.download}Export to Excel</a>` : ''}</div>
    <div class="filters"><div class="seg" role="group" aria-label="Show" id="qseg"></div>
      <label class="search"><span class="sr">Search requests</span>${I.search}<input class="input" type="search" placeholder="Search name, number or note"></label>
      <select class="select" id="qneed" aria-label="Filter by need"><option value="">Any need</option></select></div>
    <div class="list" id="qlist"><div class="empty-state">Loading requests…</div></div>`;
  const load = async (quiet = false) => {
    const qs = new URLSearchParams({ status, q: search, ...(need ? { need } : {}) });
    const r = await api('GET', `admin/queries?${qs}`);
    const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
    $('#qseg').innerHTML = [...Object.entries(QSTATUS), ['all', 'All']].map(([k, v]) => `<button data-s="${k}" aria-pressed="${k === status}">${v}${k === 'all' ? (total ? ` <em>${total}</em>` : '') : r.counts[k] ? ` <em>${r.counts[k]}</em>` : ''}</button>`).join('');
    $$('#qseg button').forEach(b => (b.onclick = () => { status = b.dataset.s; history.replaceState(null, '', `#/${state.world}/queries?status=${status}`); state.lastHash = location.hash; load(); }));
    const sel = $('#qneed');
    if (sel.options.length === 1) sel.insertAdjacentHTML('beforeend', r.needs.map(n => `<option>${esc(n)}</option>`).join(''));
    state.queriesNew = r.counts.new || 0; paintCounts();
    renderQ(r.queries, quiet);
  };
  const renderQ = (rows) => {
    const list = $('#qlist');
    if (!rows.length) {
      list.innerHTML = `<div class="empty-state"><h3>${status === 'new' ? 'No new requests' : 'Nothing here'}</h3><p>${status === 'new' ? 'New requests from the website form appear here within seconds. This page refreshes every minute.' : 'Try another filter.'}</p></div>`;
      return;
    }
    list.innerHTML = `<div class="qrow head"><span>Received</span><span>Patient</span><span>Needs</span><span class="qt">Best time</span><span>Status</span><span></span></div>` + rows.map(q => `
      <div class="qrow ${q.status === 'new' ? 'is-new' : ''}" data-id="${q.id}" tabindex="0">
        <span class="when"><b>${ago(q.createdAt)}</b>${fmtDateTime(q.createdAt)}</span>
        <span class="who2"><b>${esc(q.name)}</b><a href="${telLink(q.phone)}" class="ph">${fmtPhone(q.phone)}</a></span>
        <span class="need"><b>${esc(q.need)}</b>${q.doctorName ? `<small>Asked for ${esc(q.doctorName)}</small>` : ''}${q.message ? `<small class="msg">“${esc(q.message)}”</small>` : ''}${q.notes ? `<small class="note">Note: ${esc(q.notes)}</small>` : ''}</span>
        <span class="qt when">${esc(q.callTimeLabel)}</span>
        <span><select class="select qstat s-${q.status}" aria-label="Status for ${esc(q.name)}">${Object.entries(QSTATUS).map(([k, v]) => `<option value="${k}" ${k === q.status ? 'selected' : ''}>${v}</option>`).join('')}</select>
          ${q.handledByName && q.status !== 'new' ? `<small class="by">by ${esc(q.handledByName)}</small>` : ''}</span>
        <span class="qacts"><a class="icon-btn" href="${telLink(q.phone)}" aria-label="Call ${esc(q.name)}" title="Call">${I.phone}</a><a class="icon-btn" href="${waLink(q)}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(q.name)}" title="WhatsApp">${I.chat}</a></span>
      </div>`).join('');
    $$('.qrow[data-id]', list).forEach(row => {
      const q = rows.find(x => x.id === Number(row.dataset.id));
      row.onclick = e => { if (!e.target.closest('a,select')) queryDialog(q, load); };
      row.onkeydown = e => { if (e.key === 'Enter' && e.target === row) queryDialog(q, load); };
      row.querySelector('.qstat').onchange = async e => {
        try { await api('PUT', `admin/queries/${q.id}`, { status: e.target.value }); toast(`${q.name}: ${QSTATUS[e.target.value]}.`); load(); }
        catch (ex) { toast(ex.message, { bad: true }); }
      };
    });
  };
  $('.search input', main).oninput = debounce(e => { search = e.target.value.trim(); load(); }, 250);
  $('#qneed').onchange = e => { need = e.target.value; load(); };
  await load();
  viewTimer = setInterval(() => { if (!document.hidden && !$('#dlg').open) load(true).catch(() => {}); }, 60_000);
}

function queryDialog(q, after) {
  const d = openDialog(`<h2>${esc(q.name)}</h2><p>Asked ${ago(q.createdAt)} (${fmtDateTime(q.createdAt)}) for <b>${esc(q.need.toLowerCase())}</b>.</p>
    <div class="secret" style="font-family:var(--display)"><code>${fmtPhone(q.phone)}</code>
      <a class="btn btn-primary btn-sm" href="${telLink(q.phone)}">${I.phone}Call</a><a class="btn btn-line btn-sm" href="${waLink(q)}" target="_blank" rel="noopener">${I.chat}WhatsApp</a></div>
    <dl class="qdl"><dt>Doctor</dt><dd>${esc(q.doctorName || 'Any available doctor')}</dd><dt>Best time to call</dt><dd>${esc(q.callTimeLabel)}</dd>
      ${q.message ? `<dt>Their note</dt><dd>${esc(q.message)}</dd>` : ''}${q.handledByName ? `<dt>Last updated</dt><dd>${esc(q.handledByName)}, ${ago(q.updatedAt)}</dd>` : ''}</dl>
    <form id="qf"><label class="field"><span>Status</span><select class="select" name="status">${Object.entries(QSTATUS).map(([k, v]) => `<option value="${k}" ${k === q.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="field"><span>Desk notes</span><textarea class="textarea" name="notes" maxlength="2000" placeholder="e.g. Booked with Dr. Swarnima, Tuesday 11 am">${esc(q.notes)}</textarea><small>Only staff see these notes.</small></label>
    <div class="dlg-acts">${state.user.role === 'admin' ? '<button type="button" class="btn btn-danger" data-del>Delete</button>' : ''}<button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`);
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  d.querySelector('#qf').onsubmit = async e => {
    e.preventDefault();
    try { await api('PUT', `admin/queries/${q.id}`, { status: e.target.status.value, notes: e.target.notes.value }); d.close(); toast('Saved.'); after(); }
    catch (ex) { toast(ex.message, { bad: true }); }
  };
  d.querySelector('[data-del]')?.addEventListener('click', async () => {
    d.close();
    if (!(await confirmDialog({ title: `Delete ${esc(q.name)}'s request?`, body: 'Their name, number and notes are removed for good. Do this when someone asks for their details to be deleted.', ok: 'Delete', danger: true }))) return;
    try { await api('DELETE', `admin/queries/${q.id}`); toast('Deleted.'); after(); } catch (ex) { toast(ex.message, { bad: true }); }
  });
}

/* ================= doctors ================= */
const SECTION = { mc: 'Mother and child', care: 'Advanced care', all: 'Both' };

async function viewDoctors(main) {
  const { doctors } = await api('GET', 'admin/doctors');
  main.innerHTML = `<div class="topline"><div><h1>Doctors</h1><p>The doctors shown on the website, in this order. They also appear in the "Preferred doctor" list on the call-back form. Hidden doctors stay here but don't show on the site.</p></div>
    <button class="btn btn-primary" id="addD">${I.plus}Add a doctor</button></div>
    <div class="list">${doctors.length ? doctors.map((d, i) => `<div class="drow ${d.visible ? '' : 'off'}" data-id="${d.id}">
      ${d.photoUrl ? `<img class="dph" src="${esc(d.photoUrl)}" alt="">` : `<span class="dph mono">${esc(initials(d.name.replace(/^Dr\.?\s*/, '')))}</span>`}
      <span class="ttl"><b>${esc(d.name)}</b><span>${esc(d.role)}${d.qualifications ? `, ${esc(d.qualifications)}` : ''}</span></span>
      <span class="chips"><span class="chip">${d.world !== 'all' ? `<i class="dot ${d.world}"></i>` : ''}${SECTION[d.world]}</span>${d.visible ? '' : '<span class="chip">Hidden</span>'}</span>
      <span class="when dtime">${esc(d.timings || 'No timings added')}</span>
      <span class="dacts"><button class="icon-btn" data-up aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${I.up}</button><button class="icon-btn" data-down aria-label="Move down" ${i === doctors.length - 1 ? 'disabled' : ''}>${I.down}</button>
        <button class="icon-btn" data-edit aria-label="Edit ${esc(d.name)}">${I.edit}</button><button class="icon-btn" data-del aria-label="Remove ${esc(d.name)}">${I.trash}</button></span></div>`).join('')
      : '<div class="empty-state"><h3>No doctors listed</h3><p>Add the first one.</p></div>'}</div>`;
  $('#addD').onclick = () => doctorDialog(null, () => viewDoctors(main));
  const move = async (i, dir) => {
    const ids = doctors.map(d => d.id);
    [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
    await api('POST', 'admin/doctors/order', { ids });
    viewDoctors(main);
  };
  $$('.drow', main).forEach((row, i) => {
    const d = doctors[i];
    row.querySelector('[data-up]').onclick = () => move(i, -1);
    row.querySelector('[data-down]').onclick = () => move(i, 1);
    row.querySelector('[data-edit]').onclick = () => doctorDialog(d, () => viewDoctors(main));
    row.querySelector('[data-del]').onclick = async () => {
      if (!(await confirmDialog({ title: `Remove ${esc(d.name)}?`, body: 'They come off the website and the call-back form. To take them off the site only for a while, edit them and untick "Show on the website" instead.', ok: 'Remove', danger: true }))) return;
      try { await api('DELETE', `admin/doctors/${d.id}`); }
      catch (e) {
        if (e.data?.code !== 'doctor_has_articles') { toast(e.message, { bad: true }); return; }
        if (!(await confirmDialog({ title: `${esc(d.name)} has written ${e.data.count} article${e.data.count > 1 ? 's' : ''}`, body: 'If you remove them, those articles keep their name as text but need a new author from the list before they can be updated. Hiding them instead keeps everything linked.', ok: 'Remove anyway', danger: true }))) return;
        await api('DELETE', `admin/doctors/${d.id}?force=1`);
      }
      toast('Removed.'); viewDoctors(main);
    };
  });
}

function doctorDialog(doc, after) {
  const d0 = doc || { name: 'Dr. ', role: '', qualifications: '', bio: '', timings: '', photoUrl: '', world: 'mc', visible: true };
  let photo = d0.photoUrl || '';
  const d = openDialog(`<h2>${doc ? `Edit ${esc(doc.name)}` : 'Add a doctor'}</h2>
    <form id="df2"><div class="dphoto"><div id="dph">${photo ? `<img src="${esc(photo)}" alt="">` : I.doctor}</div>
      <div><button type="button" class="btn btn-line btn-sm" id="dup">${I.upload}${photo ? 'Change photo' : 'Add a photo'}</button>
      ${photo ? '<button type="button" class="btn btn-quiet btn-sm" id="drm">Remove</button>' : ''}<small style="display:block;margin-top:6px;color:var(--muted);font-size:12.5px">A portrait photo works best. Without one, the site shows their initials.</small></div></div>
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(d0.name)}" required maxlength="100"></label>
    <label class="field"><span>Speciality</span><input class="input" name="role" value="${esc(d0.role)}" required maxlength="120" placeholder="e.g. Obstetrics and Gynaecology"></label>
    <label class="field"><span>Qualifications (optional)</span><input class="input" name="qualifications" value="${esc(d0.qualifications)}" maxlength="160" placeholder="e.g. MBBS, MS (Obstetrics and Gynaecology)"></label>
    <label class="field"><span>Short introduction</span><textarea class="textarea" name="bio" maxlength="400" placeholder="One or two sentences families will read on the website">${esc(d0.bio)}</textarea></label>
    <label class="field"><span>OPD days and times (optional)</span><input class="input" name="timings" value="${esc(d0.timings)}" maxlength="160" placeholder="e.g. Monday to Saturday, 10 am to 2 pm"></label>
    <label class="field"><span>Website section</span><select class="select" name="world">${Object.entries(SECTION).map(([k, v]) => `<option value="${k}" ${k === d0.world ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="visible" ${d0.visible ? 'checked' : ''}><span>Show on the website and the call-back form</span></label>
    <div class="notice bad" id="dErr" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">${doc ? 'Save' : 'Add doctor'}</button></div></form>`);
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  const paintPhoto = () => { $('#dph', d).innerHTML = photo ? `<img src="${esc(photo)}" alt="">` : I.doctor; };
  $('#dup', d).onclick = async e => {
    const f = await pickFile();
    if (!f) return;
    busy(e.currentTarget, true);
    try {
      const img = await compress(f, 1000);
      photo = (await api('POST', `admin/upload?scope=doctors&name=${encodeURIComponent(f.name)}&w=${img.w}&h=${img.h}`, img.blob)).url;
      paintPhoto();
    } catch (ex) { toast(ex.message, { bad: true }); }
    finally { busy(e.currentTarget, false); }
  };
  $('#drm', d)?.addEventListener('click', () => { photo = ''; paintPhoto(); });
  $('#df2', d).onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    const data = { name: f.name.value, role: f.role.value, qualifications: f.qualifications.value, bio: f.bio.value, timings: f.timings.value, world: f.world.value, visible: f.visible.checked, photoUrl: photo };
    try {
      if (doc) await api('PUT', `admin/doctors/${doc.id}`, data); else await api('POST', 'admin/doctors', data);
      d.close(); toast(doc ? 'Saved. The website updates within a minute.' : 'Doctor added. The website updates within a minute.'); after();
    } catch (ex) { const el = $('#dErr', d); el.textContent = ex.message; el.hidden = false; }
  };
}


/* ================= insights ================= */
const nf = n => new Intl.NumberFormat('en-IN').format(n || 0);
function delta(now, before) {
  if (!before) return now ? '<small class="dl">new</small>' : '';
  const pct = Math.round(((now - before) / before) * 100);
  return `<small class="dl ${pct >= 0 ? 'up' : 'down'}">${pct >= 0 ? '+' : ''}${pct}% vs previous</small>`;
}
function barChart(series, key, label) {
  const W = 760, H = 150, pad = 26, max = Math.max(1, ...series.map(d => d[key]));
  const step = (W - pad) / Math.max(series.length, 1), bw = Math.max(2, Math.min(24, step - 2));
  const ticks = [0, Math.ceil(max / 2), max];
  const y = v => H - 18 - (v / max) * (H - 30);
  const bars = series.map((d, i) => {
    const x = pad + i * step + (step - bw) / 2, h = Math.max(d[key] ? 2 : 0, H - 18 - y(d[key]));
    const r = Math.min(4, bw / 2, h);
    const path = h ? `M${x},${H - 18} v${-(h - r)} q0,${-r} ${r},${-r} h${bw - 2 * r} q${r},0 ${r},${r} v${h - r} z` : '';
    return `<g class="bar" tabindex="0" data-tip="${new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${nf(d[key])} ${label}">
      <rect x="${pad + i * step}" y="0" width="${step}" height="${H}" fill="transparent"></rect>${path ? `<path d="${path}"></path>` : ''}</g>`;
  }).join('');
  const every = Math.ceil(series.length / 7);
  const xl = series.map((d, i) => i % every === 0 ? `<text x="${pad + i * step + step / 2}" y="${H - 2}" text-anchor="middle">${new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</text>` : '').join('');
  const grid = ticks.map(t => `<line x1="${pad}" x2="${W}" y1="${y(t)}" y2="${y(t)}"></line><text x="${pad - 6}" y="${y(t) + 4}" text-anchor="end">${nf(t)}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${label} per day">${grid}${bars}${xl}</svg>`;
}
function hbars(rows, labelKey, valueKey) {
  const max = Math.max(1, ...rows.map(r => r[valueKey]));
  return rows.length ? `<ul class="hbars">${rows.map(r => `<li><span class="hl">${esc(r[labelKey])}</span><span class="track"><i style="width:${(r[valueKey] / max) * 100}%"></i></span><b>${nf(r[valueKey])}</b></li>`).join('')}</ul>` : '<p class="muted">No data yet.</p>';
}
function fillDays(daily, days) {
  const map = Object.fromEntries(daily.map(d => [d.day, d]));
  const out = [];
  const today = new Date(Date.now() + 5.5 * 36e5);
  for (let i = Math.min(days, 90) - 1; i >= 0; i--) {
    const d = new Date(today - i * 864e5).toISOString().slice(0, 10);
    out.push(map[d] || { day: d, views: 0, visits: 0, requests: 0 });
  }
  return out;
}

async function viewInsights(main) {
  let days = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('days')) || 30;
  main.innerHTML = `<div class="topline"><div><h1>Insights</h1><p>How many people visit the website, where they come from, what they read, and how many go on to call, WhatsApp or ask for a call back. No cookies are used and nobody is tracked across days.</p></div>
    <div class="seg" id="iseg">${[7, 30, 90, 365].map(d => `<button data-d="${d}" aria-pressed="${d === days}">${d === 365 ? '1 year' : `${d} days`}</button>`).join('')}</div></div>
    <div id="ibody"><div class="empty-state">Loading…</div></div>`;
  const load = async () => {
    const r = await api('GET', `admin/insights?days=${days}`);
    const t = r.totals, p = r.previous;
    const rate = t.visits ? Math.min(100, (t.form_submits / t.visits) * 100).toFixed(1) : '0.0';
    const series = fillDays(r.daily.length ? r.daily : r.dailyRequestsOnly.map(x => ({ day: x.day, views: 0, visits: 0, requests: x.n })), days);
    const langName = { en: 'English', hi: 'Hindi', pa: 'Punjabi' };
    const devName = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Computer' };
    $('#ibody').innerHTML = `
      <div class="kpis">
        <div><span>Visits</span><b>${nf(t.visits)}</b>${delta(t.visits, p.visits)}</div>
        <div><span>Pages viewed</span><b>${nf(t.views)}</b>${delta(t.views, p.views)}</div>
        <div><span>Call-back requests</span><b>${nf(t.requests)}</b>${delta(t.requests, p.requests)}</div>
        <div><span>Visits that asked for a call back</span><b>${rate}%</b><small class="dl">${nf(t.form_starts)} started the form</small></div>
        <div><span>Taps on call or WhatsApp</span><b>${nf(t.calls + t.whatsapp)}</b><small class="dl">${nf(t.calls)} ${t.calls === 1 ? 'call' : 'calls'}, ${nf(t.whatsapp)} WhatsApp</small></div>
      </div>
      <section class="ibox"><h3>Visits per day${days > 90 ? ' (last 90 days)' : ''}</h3>${barChart(series, 'visits', 'visits')}</section>
      <section class="ibox"><h3>Call-back requests per day${days > 90 ? ' (last 90 days)' : ''}</h3>${barChart(series, 'requests', 'requests')}</section>
      <div class="igrid">
        <section class="ibox"><h3>Most viewed pages</h3>${r.pages.length ? `<table class="itable"><thead><tr><th>Page</th><th>Views</th><th>Visitors</th></tr></thead><tbody>${r.pages.map(x => `<tr><td>${esc(x.label)}</td><td>${nf(x.views)}</td><td>${nf(x.visitors)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">No visits recorded yet.</p>'}</section>
        <section class="ibox"><h3>Where visitors come from</h3>${hbars(r.sources, 'name', 'visitors')}</section>
        <section class="ibox"><h3>Device</h3>${hbars(r.devices.map(x => ({ ...x, key: devName[x.key] || x.key })), 'key', 'visitors')}</section>
        <section class="ibox"><h3>Language</h3>${hbars(r.langs.map(x => ({ ...x, key: langName[x.key] || x.key })), 'key', 'visitors')}</section>
        <section class="ibox"><h3>Other actions</h3>${hbars([
          { k: 'Directions opened', v: t.directions }, { k: 'Articles read to the end', v: t.reads }, { k: 'Articles shared', v: t.shares }, { k: 'Form started', v: t.form_starts }, { k: 'Form sent', v: t.form_submits },
        ], 'k', 'v')}</section>
      </div>
      <div class="tip" id="itip" hidden></div>`;
    const tip = $('#itip');
    $$('.chart .bar', main).forEach(g => {
      const show = e => { tip.hidden = false; tip.textContent = g.dataset.tip; const b = g.getBoundingClientRect(); tip.style.left = `${b.left + b.width / 2}px`; tip.style.top = `${b.top - 8}px`; };
      g.addEventListener('mouseenter', show); g.addEventListener('focus', show);
      g.addEventListener('mouseleave', () => (tip.hidden = true)); g.addEventListener('blur', () => (tip.hidden = true));
    });
  };
  $$('#iseg button').forEach(b => (b.onclick = () => { days = Number(b.dataset.d); $$('#iseg button').forEach(x => x.setAttribute('aria-pressed', x === b)); history.replaceState(null, '', `#/${state.world}/insights?days=${days}`); state.lastHash = location.hash; load(); }));
  await load();
}

/* ================= account ================= */
function accountDialog() {
  const u = state.user;
  const d = openDialog(`<h2>${esc(u.name)}</h2><p>${esc(u.email)}. ${u.role === 'admin' ? 'Admin' : 'Editor'} with access to ${u.worlds.map(w => W[w].long).join(' and ')}.</p>
    <form id="af"><h3 style="font-size:15px;margin:4px 0 12px">Change password</h3>${passwordFields(true)}
    <div class="notice bad" id="aErr" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Close</button><button class="btn btn-primary" type="submit">Change password</button></div></form>`);
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  const f = d.querySelector('#af');
  bindShowPassword(f);
  f.onsubmit = async e => {
    e.preventDefault();
    const nu = await submitPassword(f, d.querySelector('#aErr'));
    if (nu) { state.user = nu; d.close(); toast('Password changed. Other devices have been signed out.'); }
  };
}

boot();

/* ================= hiring ================= */
const STAGES = [
  ['new', 'New'], ['screening', 'Screening'], ['shortlisted', 'Shortlisted'], ['interview', 'Interview'],
  ['offer', 'Offer made'], ['hired', 'Hired'], ['on_hold', 'On hold'], ['rejected', 'Not selected'],
];
const STAGE = Object.fromEntries(STAGES);
const stagePill = s => `<em class="stage s-${s}">${STAGE[s] || s}</em>`;
const stars = (n, edit = false) => `<span class="stars${edit ? ' edit' : ''}" ${edit ? 'role="radiogroup" aria-label="Rating"' : `aria-label="${n} of 5"`}>${[1, 2, 3, 4, 5].map(i => edit
  ? `<button type="button" data-r="${i}" aria-label="${i} star${i > 1 ? 's' : ''}" class="${i <= n ? 'on' : ''}">${I.star}</button>` : `<i class="${i <= n ? 'on' : ''}">${I.star}</i>`).join('')}</span>`;
const hireState = { view: store.get('fl_hview') || 'list', team: null, jobs: null };
async function hiringTeam() { return (hireState.team ??= (await api('GET', 'admin/hiring/team')).team); }
async function hiringJobs(force) { if (force || !hireState.jobs) hireState.jobs = (await api('GET', 'admin/jobs')).jobs; return hireState.jobs; }
const hWa = (phone, text = '') => { let d = String(phone).replace(/\D/g, ''); if (d.length === 10) d = '91' + d; return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`; };

async function viewHiring(main) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const f = { status: params.get('status') || 'active', job: params.get('job') || '', dept: '', assigned: params.get('assigned') || '', minRating: '', from: '', to: '', q: params.get('q') || '', sort: 'new', page: 1 };
  const [sum, jobs, team] = await Promise.all([api('GET', 'admin/hiring/summary'), hiringJobs(true), hiringTeam()]);
  const t = sum.totals, maxDay = Math.max(1, ...sum.daily.map(d => d.n));
  const pipe = sum.statuses.filter(s => s.n);
  const pipeTotal = pipe.reduce((a, b) => a + b.n, 0) || 1;
  const depts = [...new Set(jobs.map(j => j.department).filter(Boolean))];
  main.innerHTML = `<div class="topline"><div><h1>Applications</h1><p>Every application from the careers page lands here. Move people through the stages, rate them, assign an owner and keep notes.</p></div>
    <div class="tl-acts"><a class="btn btn-line" href="/careers" target="_blank" rel="noopener">${I.globe}Careers page</a><a class="btn btn-primary" href="#/${state.world}/jobs">${I.brief}Open roles</a></div></div>
    <div class="kpis">
      <button class="kpi" data-k="new"><small>New, not yet looked at</small><b>${t.unread}</b></button>
      <div class="kpi"><small>Received this week</small><b>${t.week}</b></div>
      <div class="kpi"><small>All applications</small><b>${t.total}</b></div>
      <div class="kpi"><small>Open roles</small><b>${jobs.filter(j => j.status === 'open').length}</b><em>${jobs.filter(j => j.status === 'open').reduce((a, j) => a + j.openings, 0)} positions</em></div>
      <div class="kpi"><small>Average days to first action</small><b>${t.days_to_first_action ?? '–'}</b><em>Target: 2 days</em></div>
    </div>
    <div class="hgrid">
      <section class="box"><h3>Pipeline</h3>
        <div class="pipebar">${pipe.length ? pipe.map(s => `<button class="pseg s-${s.key}" style="flex:${s.n}" data-s="${s.key}" title="${s.name}: ${s.n}"><span>${s.n}</span></button>`).join('') : '<span class="muted">No applications yet.</span>'}</div>
        <div class="pipekey">${sum.statuses.map(s => `<button data-s="${s.key}"><i class="sd s-${s.key}"></i>${s.name} <b>${s.n}</b></button>`).join('')}</div>
        <h3 style="margin-top:22px">Last 30 days</h3>
        <div class="spark" aria-label="Applications per day, last 30 days">${sum.daily.map(d => `<i style="height:${Math.max(3, d.n / maxDay * 100)}%" title="${fmtDate(d.day)}: ${d.n}"></i>`).join('')}</div>
      </section>
      <section class="box"><h3>By role</h3>
        <div class="byrole">${sum.jobs.filter(j => j.status !== 'closed' || j.n).map(j => `<button data-job="${j.id}"><span><b>${esc(j.title)}</b><small>${j.status === 'open' ? `${j.openings} opening${j.openings > 1 ? 's' : ''}` : j.status === 'paused' ? 'Paused' : 'Closed'}${j.hired ? `, ${j.hired} hired` : ''}</small></span><em>${j.n}${j.fresh ? ` <i>${j.fresh} new</i>` : ''}</em></button>`).join('')}
          <button data-job="general"><span><b>General applications</b><small>No specific role</small></span><em>${sum.generalCount}</em></button></div>
        ${sum.upcoming.length ? `<h3 style="margin-top:20px">Upcoming interviews</h3><ul class="upc">${sum.upcoming.map(u => `<li><a href="#/${state.world}/hiring/${u.id}"><b>${esc(u.name)}</b> ${esc(u.role_text)}</a><small>${fmtDateTime(u.interview_at)}</small></li>`).join('')}</ul>` : ''}
      </section>
    </div>
    <div class="filters hfilters">
      <div class="search">${I.search}<input class="input" id="hq" placeholder="Search name, phone, email, role, qualification" value="${esc(f.q)}"></div>
      <select class="select" id="hs"><option value="active">Active (not hired or rejected)</option><option value="">All stages</option>${STAGES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
      <select class="select" id="hj"><option value="">All roles</option>${jobs.map(j => `<option value="${j.id}">${esc(j.title)}${j.status !== 'open' ? ` (${j.status})` : ''}</option>`).join('')}<option value="general">General applications</option></select>
      ${depts.length > 1 ? `<select class="select" id="hd"><option value="">All departments</option>${depts.map(d => `<option>${esc(d)}</option>`).join('')}</select>` : ''}
      <select class="select" id="ha"><option value="">Anyone</option><option value="none">Unassigned</option>${team.map(m => `<option value="${m.id}">${esc(m.name)}${m.id === state.user.id ? ' (me)' : ''}</option>`).join('')}</select>
      <select class="select" id="hr"><option value="">Any rating</option><option value="3">3★ and up</option><option value="4">4★ and up</option><option value="5">5★</option></select>
      <label class="dt"><span>From</span><input class="input" type="date" id="hf"></label><label class="dt"><span>To</span><input class="input" type="date" id="ht"></label>
      <select class="select" id="hso"><option value="new">Newest first</option><option value="old">Oldest first</option><option value="rating">Highest rated</option><option value="exp">Most experience</option><option value="name">Name A–Z</option></select>
      <div class="seg" id="hv"><button data-v="list" aria-label="List view">${I.list}</button><button data-v="board" aria-label="Board view">${I.board}</button></div>
      <button class="btn btn-line btn-sm" id="hx">${I.download}Export CSV</button>
    </div>
    <div class="bulkbar" id="bulk" hidden><b id="bulkN"></b><select class="select" id="bulkS"><option value="">Move to…</option>${STAGES.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select>
      ${state.user.role === 'admin' ? `<button class="btn btn-danger btn-sm" id="bulkD">${I.trash}Delete</button>` : ''}<button class="btn btn-quiet btn-sm" id="bulkC">Clear</button></div>
    <div id="hlist"></div>`;
  const sel = id => $(id, main);
  sel('#hs').value = f.status; sel('#hj').value = f.job; sel('#ha').value = f.assigned;
  const qs = () => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(f)) if (v !== '' && v !== null && k !== 'page') p.set(k, v); return p; };
  const checked = new Set();
  const paintBulk = () => { sel('#bulk').hidden = !checked.size; sel('#bulkN').textContent = `${checked.size} selected`; };
  async function load() {
    const box = sel('#hlist');
    const p = qs(); p.set('page', f.page);
    const r = await api('GET', `admin/applications?${p}`);
    hireState.lastIds = r.applications.map(a => a.id);
    if (!r.applications.length) { box.innerHTML = `<div class="list"><div class="empty-state">${I.inbox}<p>No applications match these filters.</p></div></div>`; return; }
    if (hireState.view === 'board') return paintBoard(box, r.applications);
    box.innerHTML = `<div class="list"><div class="arow head"><span><input type="checkbox" id="all" aria-label="Select all"></span><span>Candidate</span><span>Role</span><span class="hide-s">Experience</span><span>Stage</span><span class="hide-s">Rating</span><span class="hide-s">Applied</span></div>
      ${r.applications.map(a => `<div class="arow ${a.status === 'new' ? 'unread' : ''}" data-id="${a.id}" tabindex="0">
        <span><input type="checkbox" data-c="${a.id}" ${checked.has(a.id) ? 'checked' : ''} aria-label="Select ${esc(a.name)}"></span>
        <span class="person"><span class="avatar">${esc(initials(a.name))}</span><span><b>${esc(a.name)}</b><small>${esc(a.phone)}${a.city ? `, ${esc(a.city)}` : ''}</small></span></span>
        <span><b class="rl">${esc(a.role)}</b><small>${esc(a.qualification || '')}</small></span>
        <span class="hide-s">${a.experience === null ? '–' : `${a.experience} yr${a.experience === 1 ? '' : 's'}`}</span>
        <span>${stagePill(a.status)}${a.assignedName ? `<small>${esc(a.assignedName)}</small>` : ''}</span>
        <span class="hide-s">${stars(a.rating)}</span>
        <span class="when hide-s">${ago(a.createdAt)}<small>${a.ref}</small></span></div>`).join('')}</div>
      ${r.total > r.pageSize ? `<div class="pager"><button class="btn btn-line btn-sm" ${f.page <= 1 ? 'disabled' : ''} data-p="-1">Previous</button><span>Page ${f.page} of ${Math.ceil(r.total / r.pageSize)}, ${r.total} applications</span><button class="btn btn-line btn-sm" ${f.page * r.pageSize >= r.total ? 'disabled' : ''} data-p="1">Next</button></div>` : `<p class="count">${r.total} application${r.total === 1 ? '' : 's'}</p>`}`;
    $$('.arow[data-id]', box).forEach(row => {
      row.onclick = e => { if (e.target.closest('input')) return; go(`#/${state.world}/hiring/${row.dataset.id}`); };
      row.onkeydown = e => { if (e.key === 'Enter' && e.target === row) go(`#/${state.world}/hiring/${row.dataset.id}`); };
    });
    $$('[data-c]', box).forEach(c => (c.onchange = () => { c.checked ? checked.add(+c.dataset.c) : checked.delete(+c.dataset.c); paintBulk(); }));
    $('#all', box).onchange = e => { $$('[data-c]', box).forEach(c => { c.checked = e.target.checked; c.checked ? checked.add(+c.dataset.c) : checked.delete(+c.dataset.c); }); paintBulk(); };
    $$('[data-p]', box).forEach(b => (b.onclick = () => { f.page += Number(b.dataset.p); load(); scrollTo({ top: sel('.hfilters').offsetTop - 20 }); }));
  }
  function paintBoard(box, apps) {
    const cols = STAGES.filter(([k]) => f.status === 'active' ? !['hired', 'rejected'].includes(k) : !f.status || f.status === k);
    box.innerHTML = `<div class="board">${cols.map(([k, n]) => { const list = apps.filter(a => a.status === k); return `<section class="bcol" data-s="${k}"><h4><i class="sd s-${k}"></i>${n}<em>${list.length}</em></h4>
      <div class="bdrop">${list.map(a => `<article class="bcard" draggable="true" data-id="${a.id}"><b>${esc(a.name)}</b><small>${esc(a.role)}</small><span>${stars(a.rating)}<em>${ago(a.createdAt)}</em></span></article>`).join('')}</div></section>`; }).join('')}</div>
      <p class="count">Drag a card to another column to move it. Showing up to 50; use filters to narrow down.</p>`;
    $$('.bcard', box).forEach(c => {
      c.ondragstart = e => { e.dataTransfer.setData('text/plain', c.dataset.id); c.classList.add('drag'); };
      c.ondragend = () => c.classList.remove('drag');
      c.onclick = () => go(`#/${state.world}/hiring/${c.dataset.id}`);
    });
    $$('.bcol', box).forEach(col => {
      col.ondragover = e => { e.preventDefault(); col.classList.add('over'); };
      col.ondragleave = () => col.classList.remove('over');
      col.ondrop = async e => {
        e.preventDefault(); col.classList.remove('over');
        const id = e.dataTransfer.getData('text/plain');
        try { await api('PUT', `admin/applications/${id}`, { status: col.dataset.s }); toast(`Moved to ${STAGE[col.dataset.s]}.`); load(); refreshStats(); } catch (ex) { toast(ex.message, { bad: true }); }
      };
    });
  }
  const reload = () => { f.page = 1; checked.clear(); paintBulk(); history.replaceState(null, '', `#/${state.world}/hiring${qs().toString() ? '?' + qs() : ''}`); state.lastHash = location.hash; load(); };
  sel('#hq').oninput = debounce(e => { f.q = e.target.value.trim(); reload(); }, 300);
  for (const [id, k] of [['#hs', 'status'], ['#hj', 'job'], ['#hd', 'dept'], ['#ha', 'assigned'], ['#hr', 'minRating'], ['#hf', 'from'], ['#ht', 'to'], ['#hso', 'sort']]) { const el = sel(id); if (el) el.onchange = () => { f[k] = el.value; reload(); }; }
  const paintView = () => $$('#hv button', main).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === hireState.view));
  $$('#hv button', main).forEach(b => (b.onclick = () => { hireState.view = b.dataset.v; store.set('fl_hview', hireState.view); paintView(); load(); }));
  paintView();
  $$('[data-s]', main.querySelector('.hgrid')).forEach(b => (b.onclick = () => { f.status = b.dataset.s; sel('#hs').value = f.status; reload(); sel('.hfilters').scrollIntoView({ behavior: 'smooth' }); }));
  $$('[data-job]', main).forEach(b => (b.onclick = () => { f.job = b.dataset.job; sel('#hj').value = f.job; f.status = ''; sel('#hs').value = ''; reload(); sel('.hfilters').scrollIntoView({ behavior: 'smooth' }); }));
  $('.kpi[data-k]', main).onclick = () => { f.status = 'new'; sel('#hs').value = 'new'; reload(); sel('.hfilters').scrollIntoView({ behavior: 'smooth' }); };
  sel('#hx').onclick = () => { location.href = `/api/admin/applications.csv?${qs()}`; };
  sel('#bulkC').onclick = () => { checked.clear(); $$('[data-c]', main).forEach(c => (c.checked = false)); paintBulk(); };
  sel('#bulkS').onchange = async e => {
    if (!e.target.value) return;
    try { const r = await api('POST', 'admin/applications/bulk', { ids: [...checked], status: e.target.value }); toast(`${r.n} moved to ${STAGE[e.target.value]}.`); e.target.value = ''; checked.clear(); paintBulk(); load(); refreshStats(); }
    catch (ex) { toast(ex.message, { bad: true }); }
  };
  if (sel('#bulkD')) sel('#bulkD').onclick = async () => {
    if (!(await confirmDialog({ title: `Delete ${checked.size} application${checked.size > 1 ? 's' : ''}?`, body: 'Their resumes are erased for good. Use this when a candidate asks for their data to be removed.', ok: 'Delete', danger: true }))) return;
    try { await api('POST', 'admin/applications/bulk', { ids: [...checked], action: 'delete' }); toast('Deleted.'); checked.clear(); paintBulk(); load(); refreshStats(); } catch (ex) { toast(ex.message, { bad: true }); }
  };
  await load();
}

async function viewApplication(main, id) {
  const [{ application: a, events, others }, team] = await Promise.all([api('GET', `admin/applications/${id}`), hiringTeam()]);
  if (a.status === 'new') { api('PUT', `admin/applications/${id}`, { status: 'screening' }).then(() => refreshStats()).catch(() => {}); a.status = 'screening'; }
  const ids = hireState.lastIds || [], at = ids.indexOf(id);
  const first = a.name.split(' ')[0];
  const field = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : '';
  main.innerHTML = `<div class="ed-top cand-top"><a class="icon-btn" href="#/${state.world}/hiring" aria-label="Back to applications">${I.back}</a>
      <div class="ct-name"><span class="avatar lg">${esc(initials(a.name))}</span><div><h1>${esc(a.name)}</h1><p>${esc(a.role)}${a.department ? `, ${esc(a.department)}` : ''} <span class="muted">${a.ref}, applied ${fmtDateTime(a.createdAt)}</span></p></div></div>
      <div class="ct-nav">${at > 0 ? `<a class="btn btn-line btn-sm" href="#/${state.world}/hiring/${ids[at - 1]}">Previous</a>` : ''}${at >= 0 && at < ids.length - 1 ? `<a class="btn btn-line btn-sm" href="#/${state.world}/hiring/${ids[at + 1]}">Next</a>` : ''}</div></div>
    <div class="cgrid">
      <div class="cmain">
        <section class="box"><div class="cacts">
          <a class="btn btn-primary" href="tel:${esc(a.phone.replace(/[^\d+]/g, ''))}">${I.phone}Call ${esc(a.phone)}</a>
          <a class="btn btn-line" target="_blank" rel="noopener" href="${hWa(a.phone, `Hello ${first}, this is the HR team at Florem Hospital, Amritsar, about your application for ${a.role}.`)}">WhatsApp</a>
          <a class="btn btn-line" href="mailto:${esc(a.email)}?subject=${encodeURIComponent(`Your application to Florem Hospital: ${a.role}`)}">${I.mail}Email</a>
          ${a.resumeName ? `<a class="btn btn-line" target="_blank" rel="noopener" href="/api/admin/applications/${a.id}/resume?view=1">${I.eye}View resume</a><a class="btn btn-quiet" href="/api/admin/applications/${a.id}/resume">${I.download}Download</a>` : '<span class="muted">No resume on file</span>'}
        </div>
        <dl class="cfields">${field('Email', esc(a.email))}${field('Phone', esc(a.phone))}${field('City', esc(a.city))}${field('Qualification', esc(a.qualification))}${field('Council registration', esc(a.registration))}
          ${field('Experience', a.experience === null ? '' : `${a.experience} years`)}${field('Current or last workplace', esc(a.currentOrg))}${field('Notice period', esc(a.notice))}${field('Expected salary', a.expectedCtc ? `₹${esc(a.expectedCtc)}` : '')}
          ${field('Link', a.linkedin ? `<a href="${esc(a.linkedin)}" target="_blank" rel="noopener noreferrer">${esc(a.linkedin.replace(/^https?:\/\//, '').slice(0, 48))}</a>` : '')}${field('Resume', a.resumeName ? `${esc(a.resumeName)} (${Math.max(1, Math.round(a.resumeBytes / 1024))} KB)` : '')}</dl>
        ${a.cover ? `<h3>In their words</h3><p class="cover">${esc(a.cover)}</p>` : ''}</section>
        <section class="box"><h3>Notes and history</h3>
          <form id="nf" class="notef"><textarea class="input textarea" name="body" rows="3" placeholder="Add a note: call outcome, interview feedback, salary discussion…" required maxlength="4000"></textarea><button class="btn btn-primary btn-sm">Add note</button></form>
          <ul class="tl">${events.map(e => `<li class="k-${e.kind}"><i></i><div><p>${e.kind === 'note' ? esc(e.body).replace(/\n/g, '<br>') : esc(e.body)}</p><small>${esc(e.user_name || (e.kind === 'created' ? 'Careers page' : 'Someone'))}, ${fmtDateTime(e.at)}</small></div></li>`).join('')}</ul>
        </section>
      </div>
      <aside class="side cside">
        <section class="box"><h3>Stage</h3><div class="stagepick">${STAGES.map(([k, n]) => `<button data-s="${k}" class="s-${k}" aria-pressed="${a.status === k}">${n}</button>`).join('')}</div></section>
        <section class="box"><h3>Rating</h3>${stars(a.rating, true)}</section>
        <section class="box"><h3>Owner</h3><select class="select" id="own"><option value="">Unassigned</option>${team.map(m => `<option value="${m.id}" ${a.assignedTo === m.id ? 'selected' : ''}>${esc(m.name)}${m.id === state.user.id ? ' (me)' : ''}</option>`).join('')}</select></section>
        <section class="box"><h3>Interview</h3><input class="input" type="datetime-local" id="iv" value="${toLocalInput(a.interviewAt)}">
          <div class="ivacts"><button class="btn btn-line btn-sm" id="ivSave">${I.cal}Save time</button>${a.interviewAt ? `<a class="btn btn-quiet btn-sm" target="_blank" rel="noopener" href="${hWa(a.phone, `Hello ${first}, your interview at Florem Hospital, Majitha Road, Amritsar is on ${new Date(a.interviewAt).toLocaleString('en-IN', { dateStyle: 'full', timeStyle: 'short' })}. Please bring your resume and certificates. Reply to confirm.`)}">Send on WhatsApp</a>` : ''}</div></section>
        ${others.length ? `<section class="box"><h3>Other applications</h3><ul class="upc">${others.map(o => `<li><a href="#/${state.world}/hiring/${o.id}">${esc(o.role)}</a><small>${STAGE[o.status]}, ${fmtDate(o.createdAt)}</small></li>`).join('')}</ul></section>` : ''}
        ${state.user.role === 'admin' ? `<section class="box"><button class="btn btn-danger btn-sm" id="del">${I.trash}Delete application and resume</button><p class="muted" style="font-size:12.5px;margin-top:8px">For data-removal requests. This cannot be undone.</p></section>` : ''}
      </aside>
    </div>`;
  const save = async (body, msg) => { try { await api('PUT', `admin/applications/${id}`, body); toast(msg); refreshStats(); viewApplication(main, id); } catch (ex) { toast(ex.message, { bad: true }); } };
  $$('.stagepick button', main).forEach(b => (b.onclick = () => b.getAttribute('aria-pressed') !== 'true' && save({ status: b.dataset.s }, `Moved to ${STAGE[b.dataset.s]}.`)));
  $$('.stars.edit button', main).forEach(b => (b.onclick = () => save({ rating: Number(b.dataset.r) === a.rating ? 0 : Number(b.dataset.r) }, 'Rating saved.')));
  $('#own', main).onchange = e => save({ assignedTo: e.target.value ? Number(e.target.value) : null }, 'Owner updated.');
  $('#ivSave', main).onclick = () => { const v = $('#iv', main).value; save({ interviewAt: v ? new Date(v).toISOString() : null }, v ? 'Interview time saved.' : 'Interview time cleared.'); };
  $('#nf', main).onsubmit = async e => { e.preventDefault(); const v = e.target.body.value.trim(); if (!v) return; try { await api('POST', `admin/applications/${id}/notes`, { body: v }); toast('Note added.'); viewApplication(main, id); } catch (ex) { toast(ex.message, { bad: true }); } };
  if ($('#del', main)) $('#del', main).onclick = async () => {
    if (!(await confirmDialog({ title: `Delete ${esc(a.name)}'s application?`, body: 'The application and resume are erased for good.', ok: 'Delete', danger: true }))) return;
    try { await api('DELETE', `admin/applications/${id}`); toast('Deleted.'); go(`#/${state.world}/hiring`); } catch (ex) { toast(ex.message, { bad: true }); }
  };
}

async function viewJobs(main) {
  const jobs = await hiringJobs(true);
  const ST = { open: 'Open, shown on the site', paused: 'Paused, hidden', closed: 'Closed' };
  main.innerHTML = `<div class="topline"><div><h1>Open roles</h1><p>Roles marked Open appear on the careers page and in Google job search. Pause a role to hide it for a while; close it when it's filled.</p></div>
    <button class="btn btn-primary" id="addJ">${I.plus}Add a role</button></div>
    <div class="list">${jobs.length ? `<div class="jrow head"><span>Role</span><span class="hide-s">Department</span><span>Status</span><span class="hide-s">Applicants</span><span></span></div>` + jobs.map(j => `<div class="jrow" data-id="${j.id}">
      <span><b>${esc(j.title)}</b><small>${esc(j.jobType)}, ${j.openings} opening${j.openings > 1 ? 's' : ''}${j.experience ? `, ${esc(j.experience)}` : ''}</small></span>
      <span class="hide-s">${esc(j.department)}</span><span><em class="jst j-${j.status}">${ST[j.status]}</em></span>
      <span class="hide-s"><a href="#/${state.world}/hiring?job=${j.id}&status=">${j.applicants}${j.fresh ? ` <i class="newb">${j.fresh} new</i>` : ''}</a></span>
      <div class="menu"><button class="icon-btn" data-menu aria-label="Actions for ${esc(j.title)}">${I.more}</button><div class="menu-pop">
        <button data-act="edit">${I.edit}Edit</button>
        ${j.status !== 'open' ? `<button data-act="open">${I.eye}Open on site</button>` : `<button data-act="pause">${I.eyeoff}Pause</button>`}
        ${j.status !== 'closed' ? `<button data-act="close">${I.power}Close role</button>` : ''}
        <button data-act="del" class="bad">${I.trash}Delete</button></div></div></div>`).join('') : `<div class="empty-state">${I.brief}<p>No roles yet. Add one to start receiving applications for it.</p></div>`}</div>`;
  $('#addJ').onclick = () => jobDialog(null, () => viewJobs(main));
  $$('.jrow[data-id]', main).forEach(row => {
    const j = jobs.find(x => x.id === Number(row.dataset.id));
    const setStatus = async s => { await api('PUT', `admin/jobs/${j.id}`, { status: s }); toast({ open: 'Role is live on the careers page.', paused: 'Role paused and hidden.', closed: 'Role closed.' }[s]); viewJobs(main); };
    bindMenu(row, {
      edit: () => jobDialog(j, () => viewJobs(main)), open: () => setStatus('open'), pause: () => setStatus('paused'), close: () => setStatus('closed'),
      del: async () => { if (!(await confirmDialog({ title: `Delete ${esc(j.title)}?`, ok: 'Delete', danger: true }))) return; await api('DELETE', `admin/jobs/${j.id}`); toast('Role deleted.'); viewJobs(main); },
    });
  });
}

function jobDialog(j, after) {
  const d = openDialog(`<h2>${j ? 'Edit role' : 'Add a role'}</h2>
    <form id="jf"><label class="field"><span>Job title</span><input class="input" name="title" required maxlength="140" value="${esc(j?.title || '')}" placeholder="For example, ICU Staff Nurse"></label>
    <div class="two"><label class="field"><span>Department</span><input class="input" name="department" maxlength="80" value="${esc(j?.department || '')}" list="deps" placeholder="Nursing"></label>
      <label class="field"><span>Type</span><select class="select" name="jobType">${['Full time', 'Part time', 'Contract', 'Internship', 'Visiting consultant'].map(t => `<option ${j?.jobType === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="two"><label class="field"><span>Experience needed</span><input class="input" name="experience" maxlength="80" value="${esc(j?.experience || '')}" placeholder="1–3 years"></label>
      <label class="field"><span>Openings</span><input class="input" type="number" min="1" max="99" name="openings" value="${j?.openings || 1}"></label></div>
    <label class="field"><span>Location</span><input class="input" name="location" maxlength="80" value="${esc(j?.location || 'Amritsar')}"></label>
    <label class="field"><span>What the job involves</span><textarea class="input textarea" name="summary" rows="3" maxlength="2000">${esc(j?.summary || '')}</textarea></label>
    <label class="field"><span>Requirements</span><textarea class="input textarea" name="requirements" rows="3" maxlength="2000" placeholder="Qualifications, registration, skills">${esc(j?.requirements || '')}</textarea></label>
    <label class="field"><span>Status</span><select class="select" name="status">${[['open', 'Open, show on the careers page'], ['paused', 'Paused, hidden for now'], ['closed', 'Closed']].map(([k, n]) => `<option value="${k}" ${(j?.status || 'open') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <datalist id="deps">${['Nursing', 'Neonatology', 'Critical care', 'Obstetrics and Gynaecology', 'Paediatrics', 'Operation theatre', 'Laboratory', 'Radiology', 'Pharmacy', 'Patient services', 'Accounts', 'Housekeeping'].map(x => `<option>${x}</option>`).join('')}</datalist>
    <div class="notice bad" id="jErr" hidden></div>
    <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">${j ? 'Save' : 'Add role'}</button></div></form>`, { wide: true });
  d.querySelectorAll('[data-close]').forEach(b => (b.onclick = () => d.close()));
  const f = d.querySelector('#jf');
  f.onsubmit = async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(f));
    try { if (j) await api('PUT', `admin/jobs/${j.id}`, data); else await api('POST', 'admin/jobs', data); d.close(); toast(j ? 'Saved.' : 'Role added.'); after(); }
    catch (ex) { const el = d.querySelector('#jErr'); el.textContent = ex.message; el.hidden = false; }
  };
}

/* ================= website photos and videos ================= */
const isVideoFile = f => /^video\//.test(f.type) || /\.(mp4|mov|webm)$/i.test(f.name);
async function videoPoster(file) {
  const url = URL.createObjectURL(file);
  try {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('This video could not be read. Try an MP4 file.')); });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise(res => { v.onseeked = res; setTimeout(res, 2500); });
    const scale = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
    return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(url); }
}
async function uploadSiteFile(file, directUpload, onStep = () => {}) {
  const slug = s => String(s).toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'file';
  if (!isVideoFile(file)) {
    if (!file.type.startsWith('image/')) throw new Error('Choose a photo (JPG, PNG, WebP) or a video (MP4, MOV, WebM).');
    onStep('Preparing the photo…');
    const { blob } = await compress(file, 2200, 0.84);
    onStep('Uploading…');
    const r = await api('POST', `admin/site-media/upload?name=${encodeURIComponent(slug(file.name))}`, blob);
    return { kind: 'image', url: r.url, poster: null };
  }
  if (file.size > 200 * 1024 * 1024) throw new Error('This video is over 200 MB. Trim it or export it smaller, then try again.');
  onStep('Making a cover image…');
  const pblob = await videoPoster(file);
  const p = await api('POST', `admin/site-media/upload?name=${encodeURIComponent(slug(file.name) + '-cover')}`, pblob);
  let url;
  if (directUpload) {
    const { upload } = await import('/admin/vendor/blob-client.js');
    const ext = (file.name.match(/\.(mp4|mov|webm)$/i)?.[1] || 'mp4').toLowerCase();
    const pathname = `site/videos/${slug(file.name)}.${ext}`;
    const contentType = file.type || { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' }[ext];
    try {
      const res = await upload(pathname, file, {
        access: 'public', handleUploadUrl: '/api/admin/site-media/blob-token', contentType, multipart: file.size > 20 * 1024 * 1024,
        onUploadProgress: e => onStep(`Uploading video… ${Math.round(e.percentage)}%`),
      });
      url = res.url;
    } catch (err) {
      // The Blob client hides the server's reason; ask the server directly so the editor sees it.
      if (/client token/i.test(err?.message || '')) {
        await api('POST', 'admin/site-media/blob-token', { type: 'blob.generate-client-token', payload: { pathname, multipart: false } });
      }
      throw err;
    }
  } else if (file.size > 4 * 1024 * 1024) {
    throw new Error('Video upload is not switched on for files over 4 MB yet. Ask your developer to connect the Blob store with a read-write token (BLOB_READ_WRITE_TOKEN) in Vercel.');
  } else {
    onStep('Uploading video…');
    url = (await api('POST', `admin/site-media/upload?name=${encodeURIComponent(slug(file.name))}`, file)).url;
  }
  return { kind: 'video', url, poster: p.url };
}

function mediaPreview(item, cls = '') {
  if (!item?.url && !item?.src) return `<span class="mthumb empty ${cls}">${I.image}</span>`;
  const u = item.url || item.src;
  return item.kind === 'video'
    ? `<video class="mthumb ${cls}" src="${esc(u)}" ${item.poster ? `poster="${esc(item.poster)}"` : ''} muted loop playsinline preload="metadata"></video>`
    : `<img class="mthumb ${cls}" src="${esc(u)}" alt="" loading="lazy">`;
}

document.addEventListener('mouseover', e => { const v = e.target.closest?.('video.mthumb'); if (v) v.play().catch(() => {}); });
document.addEventListener('mouseout', e => { const v = e.target.closest?.('video.mthumb'); if (v) v.pause(); });
async function viewSiteMedia(main) {
  const data = await api('GET', 'admin/site-media');
  const mode = store.get('fl_mmode') || 'visual';
  if (mode === 'visual') return renderVisualEditor(main, data);
  return renderMediaList(main, data);
}
const mediaTabs = mode => `<div class="seg mtabs"><button data-mm="visual" aria-pressed="${mode === 'visual'}">${I.eye}Visual editor</button><button data-mm="list" aria-pressed="${mode === 'list'}">${I.list || I.doc}List</button></div>`;
function bindMediaTabs(main) { $$('[data-mm]', main).forEach(b => (b.onclick = () => { store.set('fl_mmode', b.dataset.mm); viewSiteMedia(main); })); }

async function renderMediaList(main, data) {
  const { manifest, slots, galleries, directUpload } = data;
  const groups = {};
  manifest.slots.forEach(sl => (groups[sl.section] ||= []).push(sl));
  const changed = Object.keys(slots).length + Object.keys(galleries).length;
  main.innerHTML = `<div class="topline"><div><h1>Photos &amp; videos</h1><p>Every photo and video on the website. Replace one with your own photo or video, hide it, or go back to the original. Changes show on the website within a minute.</p></div>
    <div class="tl-acts">${mediaTabs('list')}<a class="btn btn-line" href="/" target="_blank" rel="noopener">${I.globe}Open website</a></div></div>
    <div class="notice">${changed ? `${changed} change${changed > 1 ? 's' : ''} live on the website.` : 'Everything is showing the original photos and videos.'} Tips: use landscape photos, at least 1600 px wide. Keep videos short (10 to 30 seconds), without important sound, as they play muted.</div>
    <div class="mjump">${[...manifest.galleries.map(g => ['gal-' + g.key, 'Gallery']), ...Object.keys(groups).map(k => ['sec-' + k.replace(/\W+/g, '-'), k])].map(([id, n]) => `<a href="#" data-jump="${esc(id)}">${esc(n)}</a>`).join('')}</div>
    ${manifest.galleries.map(g => galleryBlock(g, galleries['gallery:' + g.key])).join('')}
    ${Object.entries(groups).map(([sec, list]) => `<section class="box msec" id="sec-${esc(sec.replace(/\W+/g, '-'))}"><h3>${esc(sec)}</h3><div class="mgrid2">${list.map(sl => slotCard(sl, slots[sl.key])).join('')}</div></section>`).join('')}`;
  bindMediaTabs(main);
  $$('[data-jump]', main).forEach(a => (a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); }));

  // slots
  $$('.mcard[data-key]', main).forEach(card => {
    const sl = manifest.slots.find(x => x.key === card.dataset.key);
    const cur = () => slots[sl.key] || {};
    const save = async (patch, msg) => {
      const d = { kind: sl.kind, url: null, poster: null, alt: sl.alt, hidden: false, ...cur(), ...patch };
      await api('PUT', `admin/site-media/slot/${sl.key}`, d); slots[sl.key] = d; toast(msg); repaint();
    };
    const repaint = () => { card.outerHTML = slotCard(sl, slots[sl.key]); viewSiteMediaRebind(); };
    card.querySelector('[data-act=replace]').onclick = async () => {
      const f = await pickFile(sl.area === 'hero' || sl.area === 'nav' || sl.area === 'top' ? 'image/*' : 'image/*,video/mp4,video/quicktime,video/webm');
      if (!f) return;
      const st = card.querySelector('.mstate');
      try { const r = await uploadSiteFile(f, directUpload, t => (st.textContent = t)); await save({ ...r, hidden: false }, 'Replaced. It shows on the website within a minute.'); }
      catch (ex) { st.textContent = ''; toast(ex.message, { bad: true }); }
    };
    card.querySelector('[data-act=hide]').onclick = () => save({ hidden: !cur().hidden }, cur().hidden ? 'Showing again.' : 'Hidden from the website.').catch(ex => toast(ex.message, { bad: true }));
    const rs = card.querySelector('[data-act=reset]');
    if (rs) rs.onclick = async () => {
      if (!(await confirmDialog({ title: 'Go back to the original?', body: 'The original photo or video comes back on the website.', ok: 'Use original' }))) return;
      await api('DELETE', `admin/site-media/slot/${sl.key}`); delete slots[sl.key]; toast('Original restored.'); repaint();
    };
    const alt = card.querySelector('[data-alt]');
    if (alt) alt.onchange = () => save({ alt: alt.value.trim() }, 'Description saved.').catch(ex => toast(ex.message, { bad: true }));
  });

  // galleries
  manifest.galleries.forEach(g => {
    const box = $(`#gal-${g.key}`, main); if (!box) return;
    let items = (galleries['gallery:' + g.key]?.items || g.items).map(x => ({ ...x }));
    const paint = () => {
      $('.glist', box).innerHTML = items.map((it, i) => `<div class="gitem" data-i="${i}">${mediaPreview(it)}
        <input class="input" data-cap value="${esc(it.caption || '')}" placeholder="Caption" maxlength="160">
        <div class="gacts"><button class="icon-btn" data-mv="-1" aria-label="Move earlier" ${i ? '' : 'disabled'}>${I.up || '↑'}</button><button class="icon-btn" data-mv="1" aria-label="Move later" ${i < items.length - 1 ? '' : 'disabled'}>${I.down || '↓'}</button><button class="icon-btn" data-rm aria-label="Remove">${I.trash}</button></div></div>`).join('')
        || '<p class="muted">No photos or videos. Add some below.</p>';
      $$('.gitem', box).forEach(row => {
        const i = Number(row.dataset.i);
        row.querySelector('[data-cap]').oninput = e => { items[i].caption = e.target.value; dirty(); };
        row.querySelectorAll('[data-mv]').forEach(b => (b.onclick = () => { const j = i + Number(b.dataset.mv); [items[i], items[j]] = [items[j], items[i]]; dirty(); paint(); }));
        row.querySelector('[data-rm]').onclick = () => { items.splice(i, 1); dirty(); paint(); };
      });
    };
    const dirty = () => { $('[data-gsave]', box).disabled = false; $('[data-gsave]', box).textContent = 'Save gallery'; };
    $('[data-gadd]', box).onclick = async () => {
      const files = await pickFile('image/*,video/mp4,video/quicktime,video/webm', true);
      if (!files?.length) return;
      const st = $('.gstate', box);
      for (const f of files) {
        try { const r = await uploadSiteFile(f, directUpload, t => (st.textContent = `${f.name}: ${t}`)); items.push({ ...r, caption: '', alt: '' }); dirty(); paint(); }
        catch (ex) { toast(`${f.name}: ${ex.message}`, { bad: true }); }
      }
      st.textContent = 'Added. Press Save gallery to put them on the website.';
    };
    $('[data-gsave]', box).onclick = async e => {
      busy(e.target, true);
      try { await api('PUT', `admin/site-media/gallery/${g.key}`, { items }); e.target.textContent = 'Saved'; e.target.disabled = true; $('.gstate', box).textContent = ''; toast('Gallery saved. It shows on the website within a minute.'); }
      catch (ex) { toast(ex.message, { bad: true }); } finally { busy(e.target, false); }
    };
    const greset = $('[data-greset]', box);
    if (greset) greset.onclick = async () => {
      if (!(await confirmDialog({ title: 'Go back to the original gallery?', ok: 'Use original' }))) return;
      await api('DELETE', `admin/site-media/gallery/${g.key}`); toast('Original gallery restored.'); viewSiteMedia(main);
    };
    paint();
  });
  function viewSiteMediaRebind() { viewSiteMedia(main); }
}

function slotCard(sl, o) {
  const changed = !!o && (o.url || o.hidden || (o.alt && o.alt !== sl.alt));
  const show = o?.url ? o : { kind: sl.kind, src: sl.src, poster: sl.poster };
  return `<div class="mcard ${o?.hidden ? 'off' : ''}" data-key="${esc(sl.key)}">
    <div class="mprev">${mediaPreview(show)}${o?.hidden ? '<span class="mbadge">Hidden</span>' : changed ? '<span class="mbadge new">Changed</span>' : ''}<span class="mkind">${show.kind === 'video' ? 'Video' : 'Photo'}</span></div>
    <b>${esc(sl.label)}</b>${sl.caption && sl.caption !== sl.label ? `<small>${esc(sl.caption)}</small>` : ''}
    ${show.kind === 'image' ? `<input class="input" data-alt value="${esc(o?.alt ?? sl.alt ?? '')}" placeholder="Describe the photo (for Google and screen readers)" maxlength="200">` : ''}
    <span class="mstate"></span>
    <div class="macts"><button class="btn btn-primary btn-sm" data-act="replace">${I.upload}Replace</button>
      <button class="btn btn-line btn-sm" data-act="hide">${o?.hidden ? `${I.eye}Show` : `${I.eyeoff}Hide`}</button>
      ${changed ? `<button class="btn btn-quiet btn-sm" data-act="reset">${I.restore}Original</button>` : ''}</div>
  </div>`;
}

function galleryBlock(g, saved) {
  return `<section class="box msec" id="gal-${esc(g.key)}"><div class="gtop"><div><h3>${esc(g.label)}</h3><p class="muted">${esc(g.section)}. Add, remove, reorder and caption photos and videos. Press Save gallery when you're done.</p></div>
    <div class="macts"><button class="btn btn-line btn-sm" data-gadd>${I.plus}Add photos or videos</button>${saved ? `<button class="btn btn-quiet btn-sm" data-greset>${I.restore}Original</button>` : ''}<button class="btn btn-primary btn-sm" data-gsave disabled>Saved</button></div></div>
    <span class="gstate muted"></span><div class="glist"></div></section>`;
}

/* ---------- visual editor: the real website, click a photo or video to change it ---------- */
function renderVisualEditor(main, data) {
  const { manifest } = data;
  const svc = manifest.slots.filter(x => x.key.startsWith('svc-')).map(x => [`/services/${x.key.slice(4)}/`, x.label.replace(/ page photo$/, '') + ' page']);
  const pages = [['/', 'Home page'], ['/careers', 'Careers page'], ...svc];
  const path = store.get('fl_vpage') || '/';
  const dev = store.get('fl_vdev') || 'desktop';
  main.innerHTML = `<div class="ve-head"><div><h1>Photos &amp; videos</h1><p>This is the real website. Point at any photo or video, then choose <b>Replace</b>, <b>Hide</b> or <b>Original</b>. Changes go live within a minute.</p></div>
    <div class="tl-acts">${mediaTabs('visual')}</div></div>
    <div class="ve-bar">
      <label class="ve-page"><span>Page</span><select class="select" id="vePage">${pages.map(([u, n]) => `<option value="${esc(u)}" ${u === path ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
      <div class="seg" id="veDev"><button data-d="desktop" aria-pressed="${dev === 'desktop'}">Computer</button><button data-d="mobile" aria-pressed="${dev === 'mobile'}">Phone</button></div>
      <button class="btn btn-line btn-sm" id="veReload">${I.restore}Refresh</button>
      <span class="ve-hint" id="veHint">Hidden items show faded here, so you can bring them back.</span>
    </div>
    <div class="ve-stage ${dev}"><iframe id="veFrame" title="Website preview" src="${esc(path)}${path.includes('?') ? '&' : '?'}edit=1"></iframe></div>`;
  bindMediaTabs(main);
  const fr = $('#veFrame', main);
  fr.onload = () => attachVisualEditor(fr, main);
  $('#vePage', main).onchange = e => { store.set('fl_vpage', e.target.value); fr.src = e.target.value + '?edit=1'; };
  $$('#veDev button', main).forEach(b => (b.onclick = () => {
    store.set('fl_vdev', b.dataset.d); $$('#veDev button', main).forEach(x => x.setAttribute('aria-pressed', x === b));
    $('.ve-stage', main).className = 've-stage ' + b.dataset.d;
  }));
  $('#veReload', main).onclick = () => reloadFrame(fr);
}

function reloadFrame(fr) {
  const y = fr.contentWindow?.scrollY || 0;
  fr.dataset.keepY = y;
  fr.contentWindow.location.reload();
}

async function attachVisualEditor(fr, main) {
  const doc = fr.contentDocument, win = fr.contentWindow;
  if (!doc || !doc.body) return;
  if (fr.dataset.keepY) { const y = Number(fr.dataset.keepY); delete fr.dataset.keepY; setTimeout(() => win.scrollTo(0, y), 400); }
  const data = await api('GET', 'admin/site-media');
  const { manifest, slots, galleries, directUpload } = data;
  const slotInfo = k => manifest.slots.find(x => x.key === k);
  const css = doc.createElement('style');
  css.textContent = `
    #fl-box{position:fixed;z-index:2147483000;pointer-events:none;border:3px solid #EE0D87;border-radius:12px;box-shadow:0 0 0 9999px rgba(20,10,50,.18);transition:all .12s;display:none}
    #fl-tb{position:fixed;z-index:2147483001;display:none;gap:6px;align-items:center;flex-wrap:wrap;max-width:min(520px,94vw);background:#19123A;color:#fff;border-radius:14px;padding:8px;font:500 13px/1.3 system-ui,sans-serif;box-shadow:0 14px 40px -12px rgba(0,0,0,.6)}
    #fl-tb .fl-l{padding:0 6px;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #fl-tb .fl-l small{display:block;opacity:.65;font-size:11px}
    #fl-tb button{all:unset;cursor:pointer;background:rgba(255,255,255,.12);padding:7px 11px;border-radius:9px;font-weight:600}
    #fl-tb button:hover{background:rgba(255,255,255,.22)}
    #fl-tb button.p{background:#EE0D87}#fl-tb button.p:hover{background:#C2096E}
    #fl-tb .fl-busy{padding:6px 10px;color:#FFC7E4}
    .fl-hidden{opacity:.28!important;outline:2px dashed #EE0D87;outline-offset:-2px}
    .cursor{display:none!important} body.has-cursor *{cursor:auto!important}`;
  doc.head.appendChild(css);
  const box = doc.createElement('div'); box.id = 'fl-box';
  const tb = doc.createElement('div'); tb.id = 'fl-tb';
  doc.body.append(box, tb);
  let cur = null, busyNow = false, pinned = false;
  const vis = el => { const cs = win.getComputedStyle(el); const r = el.getBoundingClientRect(); return r.width > 24 && r.height > 24 && (parseFloat(cs.opacity) > 0.08 || el.closest('.fl-hidden')) && cs.visibility !== 'hidden'; };
  const hitAt = (x, y) => {
    for (const el of doc.elementsFromPoint(x, y)) {
      if (el.closest('#fl-tb')) return 'tb';
      const s = el.closest('[data-slot]');
      if (s && vis(s)) return { el: s, key: s.dataset.slot };
      const g = el.closest('[data-gallery]');
      if (g) return { el: g, gallery: g.dataset.gallery };
    }
    // stacked images under overlays (hero monitor)
    for (const s of doc.querySelectorAll('[data-slot]')) {
      const r = s.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && vis(s)) return { el: s, key: s.dataset.slot };
    }
    return null;
  };
  const frameOf = hit => (hit.key ? (hit.el.closest('figure, .hph, .accmark, .badge, .door, .big') || hit.el) : hit.el);
  const place = () => {
    if (!cur) return;
    const r = frameOf(cur).getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 6 + 'px', height: r.height + 6 + 'px' });
    tb.style.display = 'flex';
    const th = tb.offsetHeight, tw = tb.offsetWidth;
    let top = r.top + 10; if (r.height < th + 24) top = r.top - th - 8; if (top < 6) top = Math.min(r.bottom + 8, win.innerHeight - th - 6);
    tb.style.top = top + 'px'; tb.style.left = Math.max(6, Math.min(r.left + 10, win.innerWidth - tw - 6)) + 'px';
  };
  const hide = () => { if (busyNow || pinned) return; cur = null; box.style.display = 'none'; tb.style.display = 'none'; };
  const esc2 = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const show = hit => {
    cur = hit;
    if (hit.gallery) {
      tb.innerHTML = `<span class="fl-l">Photo gallery<small>${(galleries['gallery:' + hit.gallery]?.items || []).length || 'Original'} items</small></span><button class="p" data-a="gallery">Edit gallery</button>`;
    } else {
      const info = slotInfo(hit.key) || { label: hit.key, kind: 'image' };
      const o = slots[hit.key] || {};
      const kind = o.url ? o.kind : info.kind;
      tb.innerHTML = `<span class="fl-l">${esc2(info.label)}<small>${kind === 'video' ? 'Video' : 'Photo'}${o.hidden ? ', hidden' : o.url ? ', changed' : ''}</small></span>
        <button class="p" data-a="replace">Replace</button><button data-a="hide">${o.hidden ? 'Show' : 'Hide'}</button>
        ${kind !== 'video' ? '<button data-a="alt">Describe</button>' : ''}${slots[hit.key] ? '<button data-a="reset">Original</button>' : ''}`;
    }
    place();
  };
  doc.addEventListener('mousemove', e => {
    if (busyNow) return;
    const hit = hitAt(e.clientX, e.clientY);
    if (hit === 'tb') return;
    pinned = false;
    if (!hit) return hide();
    if (!cur || hit.el !== cur.el) show(hit);
  }, { passive: true });
  doc.addEventListener('mouseleave', () => { pinned = false; hide(); });
  win.addEventListener('scroll', place, { passive: true });
  win.addEventListener('resize', place);
  // touch / click: select instead of following links on media
  doc.addEventListener('click', e => {
    if (e.target.closest('#fl-tb')) return;
    const hit = hitAt(e.clientX, e.clientY);
    if (hit && hit !== 'tb') { e.preventDefault(); e.stopPropagation(); show(hit); pinned = true; }
  }, true);

  const setBusy = t => { busyNow = !!t; if (t) { tb.innerHTML = `<span class="fl-busy">${esc2(t)}</span>`; place(); } };
  const putInFrame = (key, d) => {
    doc.querySelectorAll(`[data-slot="${key}"]`).forEach(el => {
      const wrap = el.closest('figure, .door, .hph, .accmark, .badge') || el;
      wrap.classList.toggle('fl-hidden', !!d.hidden);
      if (!d.url) return;
      const isVid = el.tagName === 'VIDEO';
      if ((d.kind === 'video') !== isVid) {
        let n;
        if (d.kind === 'video') { n = doc.createElement('video'); n.muted = true; n.loop = true; n.autoplay = true; n.playsInline = true; n.setAttribute('playsinline', ''); if (d.poster) n.poster = d.poster; n.src = d.url; }
        else { n = doc.createElement('img'); n.src = d.url; n.alt = d.alt || ''; }
        n.className = el.className; n.dataset.slot = key; el.replaceWith(n); if (n.play) n.play().catch(() => {});
      } else if (isVid) { if (d.poster) el.poster = d.poster; const sEl = el.querySelector('source'); if (sEl) sEl.remove(); el.src = d.url; el.load(); el.play().catch(() => {}); }
      else { el.removeAttribute('srcset'); el.src = d.url; if (d.alt) el.alt = d.alt; }
    });
  };
  const saveSlot = async (key, patch) => {
    const info = slotInfo(key) || {};
    const d = { kind: info.kind || 'image', url: null, poster: null, alt: info.alt || '', hidden: false, ...(slots[key] || {}), ...patch };
    await api('PUT', `admin/site-media/slot/${key}`, d); slots[key] = d; putInFrame(key, d);
  };

  tb.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !cur) return;
    const hit = cur;
    try {
      if (a === 'gallery') { pinned = false; hide(); return openGalleryDialog(manifest.galleries.find(g => g.key === hit.gallery), galleries['gallery:' + hit.gallery], directUpload, () => reloadFrame(fr)); }
      const info = slotInfo(hit.key) || {};
      if (a === 'replace') {
        const onlyImg = ['hero', 'nav', 'top', 'services'].includes(info.area);
        const f = await pickFile(onlyImg ? 'image/*' : 'image/*,video/mp4,video/quicktime,video/webm');
        if (!f) return;
        if (onlyImg && isVideoFile(f)) throw new Error('This place takes a photo only.');
        setBusy('Starting…');
        const r = await uploadSiteFile(f, directUpload, t => setBusy(t));
        setBusy('Saving…');
        await saveSlot(hit.key, { ...r, hidden: false });
        toast('Replaced. It shows on the website within a minute.');
      } else if (a === 'hide') {
        const h = !(slots[hit.key]?.hidden);
        await saveSlot(hit.key, { hidden: h }); toast(h ? 'Hidden from the website. It shows faded here so you can bring it back.' : 'Showing again.');
      } else if (a === 'alt') {
        const v = await promptDialog('Describe this photo', 'A short description for Google and for people using screen readers, for example "Nurse caring for a newborn in the NICU".', slots[hit.key]?.alt ?? info.alt ?? '');
        if (v === null) return;
        await saveSlot(hit.key, { alt: v.trim() }); toast('Description saved.');
      } else if (a === 'reset') {
        if (!(await confirmDialog({ title: 'Go back to the original?', body: 'The original photo or video comes back on the website.', ok: 'Use original' }))) return;
        await api('DELETE', `admin/site-media/slot/${hit.key}`); delete slots[hit.key]; toast('Original restored.'); return reloadFrame(fr);
      }
    } catch (ex) { toast(ex.message, { bad: true }); }
    finally { busyNow = false; if (cur) show(cur); }
  });
}

function promptDialog(title, help, value) {
  return new Promise(resolve => {
    const d = openDialog(`<h2>${esc(title)}</h2><p>${esc(help)}</p><form id="pf"><input class="input" name="v" value="${esc(value)}" maxlength="200" autofocus>
      <div class="dlg-acts"><button type="button" class="btn btn-line" data-close>Cancel</button><button class="btn btn-primary">Save</button></div></form>`);
    let done = false;
    d.querySelector('[data-close]').onclick = () => { done = true; d.close(); resolve(null); };
    d.querySelector('#pf').onsubmit = e => { e.preventDefault(); done = true; const v = e.target.v.value; d.close(); resolve(v); };
    d.addEventListener('close', () => { if (!done) resolve(null); }, { once: true });
  });
}

function openGalleryDialog(g, saved, directUpload, after) {
  if (!g) return;
  const d = openDialog(galleryBlock(g, saved), { wide: true });
  const box = d.querySelector('.msec');
  let items = (saved?.items || g.items).map(x => ({ ...x }));
  const dirty = () => { const b = box.querySelector('[data-gsave]'); b.disabled = false; b.textContent = 'Save gallery'; };
  const paint = () => {
    box.querySelector('.glist').innerHTML = items.map((it, i) => `<div class="gitem" data-i="${i}">${mediaPreview(it)}
      <input class="input" data-cap value="${esc(it.caption || '')}" placeholder="Caption" maxlength="160">
      <div class="gacts"><button class="icon-btn" data-mv="-1" aria-label="Move earlier" ${i ? '' : 'disabled'}>${I.up}</button><button class="icon-btn" data-mv="1" aria-label="Move later" ${i < items.length - 1 ? '' : 'disabled'}>${I.down}</button><button class="icon-btn" data-rm aria-label="Remove">${I.trash}</button></div></div>`).join('') || '<p class="muted">No photos or videos. Add some.</p>';
    box.querySelectorAll('.gitem').forEach(row => {
      const i = Number(row.dataset.i);
      row.querySelector('[data-cap]').oninput = e => { items[i].caption = e.target.value; dirty(); };
      row.querySelectorAll('[data-mv]').forEach(b => (b.onclick = () => { const j = i + Number(b.dataset.mv); [items[i], items[j]] = [items[j], items[i]]; dirty(); paint(); }));
      row.querySelector('[data-rm]').onclick = () => { items.splice(i, 1); dirty(); paint(); };
    });
  };
  box.querySelector('[data-gadd]').onclick = async () => {
    const files = await pickFile('image/*,video/mp4,video/quicktime,video/webm', true);
    if (!files?.length) return;
    const st = box.querySelector('.gstate');
    for (const f of files) {
      try { const r = await uploadSiteFile(f, directUpload, t => (st.textContent = `${f.name}: ${t}`)); items.push({ ...r, caption: '', alt: '' }); dirty(); paint(); }
      catch (ex) { toast(`${f.name}: ${ex.message}`, { bad: true }); }
    }
    st.textContent = 'Added. Press Save gallery to put them on the website.';
  };
  box.querySelector('[data-gsave]').onclick = async e => {
    busy(e.target, true);
    try { await api('PUT', `admin/site-media/gallery/${g.key}`, { items }); toast('Gallery saved.'); d.close(); after(); }
    catch (ex) { toast(ex.message, { bad: true }); } finally { busy(e.target, false); }
  };
  const gr = box.querySelector('[data-greset]');
  if (gr) gr.onclick = async () => { if (!(await confirmDialog({ title: 'Go back to the original gallery?', ok: 'Use original' }))) return; await api('DELETE', `admin/site-media/gallery/${g.key}`); toast('Original gallery restored.'); d.close(); after(); };
  const cl = document.createElement('button'); cl.className = 'btn btn-line btn-sm'; cl.textContent = 'Close'; cl.onclick = () => d.close();
  box.querySelector('.gtop .macts').prepend(cl);
  paint();
}
