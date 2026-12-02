(() => {
/* /blog/<slug> is the shareable address; inside the page we use hash routes. */
const pathPost = location.pathname.match(/^(\/(?:hi|pa))?\/blog\/([a-z0-9-]+)\/?$/);
if (pathPost) history.replaceState(null, '', (pathPost[1] || '') + '/' + location.search + '#/blog/' + pathPost[2]);
if (/^\/privacy\/?$/.test(location.pathname)) history.replaceState(null, '', '/#/privacy');
const API = /^https?:$/.test(location.protocol) ? '/api' : null;
/* Language: the /hi/ and /pa/ builds set <html lang> and inline an I18N dictionary. */
const LANG = ['hi', 'pa'].includes(document.documentElement.lang) ? document.documentElement.lang : 'en';
const LP = LANG === 'en' ? '' : `/${LANG}`;
const T = s => (typeof I18N !== 'undefined' && I18N[s]) || s;
const F = (s, v) => T(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const LOCALE = {en: 'en-GB', hi: 'hi-IN', pa: 'pa-IN'}[LANG];
const PREVIEW = new URLSearchParams(location.search).get('preview');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CATL = {Gynecology:"Gynaecology", Pediatrics:"Paediatrics"};
const fmtDate = d => new Date(d + "T00:00:00").toLocaleDateString(LOCALE, {day:'numeric', month:'short', year:'numeric'});
const ICON = {
  arrow:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  phone:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>'
};

/* ---------- Logo ---------- */
const FALLBACK = '<svg viewBox="0 0 40 40" width="40" height="40"><g fill="#EE0D87">' +
  [0,60,120,180,240,300].map(a => `<ellipse cx="20" cy="11" rx="5" ry="9" transform="rotate(${a} 20 20)" opacity=".85"/>`).join('') +
  '</g><circle cx="20" cy="20" r="4" fill="#fff"/></svg>';
$$('.logo-slot').forEach(s => {
  const img = new Image(); img.alt = "Florem Hospital logo"; img.src = LOGO_URL;
  img.onload = () => s.closest('.brand')?.classList.add('has-logo');
  img.onerror = () => { if (img.src !== LOGO_ALT) { img.src = LOGO_ALT; return; } s.innerHTML = FALLBACK; s.classList.add('fb'); s.closest('.brand')?.classList.remove('has-logo'); };
  s.appendChild(img);
});

/* ---------- Loader / ready ---------- */
let readied = false;
const ready = () => { if (readied) return; readied = true; $('#loader').classList.add('done'); document.body.classList.add('ready'); };
window.addEventListener('load', () => setTimeout(ready, 500));
setTimeout(ready, RM ? 50 : 1500);

/* ---------- Nav ---------- */
const nav = $('#nav'), fab = $('#fab'), prog = $('#progress');
let page = 'home';
const onScroll = () => {
  const y = scrollY;
  nav.classList.toggle('solid', y > 40);
  fab.classList.toggle('show', page === 'home' ? y > innerHeight * .8 : y > 300);
  if (page === 'post') {
    const h = document.documentElement.scrollHeight - innerHeight;
    prog.style.width = (y / h * 100) + '%';
  }
  journeyTick();
  storyTick();
};
addEventListener('scroll', onScroll, {passive:true});
/* ---------- Router ---------- */
function show(id) {
  page = id;
  $$('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + id));
  nav.classList.toggle('light-page', id !== 'home');
  prog.style.width = 0;
  $('#crail').classList.toggle('hide', id !== 'home');
  if (id !== 'home') { $('#dock').classList.add('show'); $('#dockName').textContent = T(id === 'privacy' ? 'Privacy policy' : 'Health library'); $('#dockNum').textContent = id === 'privacy' ? 'PP' : 'HL'; setWorld(id === 'post' ? (curPost?.world === 'care' ? 'care' : 'lib') : 'lib'); }
  else curCh = -1;
}
function route() {
  closeMenu();
  const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
  if (a === 'blog' && b) { renderPost(decodeURIComponent(b)); show('post'); scrollTo(0, 0); }
  else if (a === 'privacy') { show('privacy'); scrollTo(0, 0); privacyToc(); }
  else if (a === 'blog' || a === 'topic') { blogState.label = a === 'topic' && b ? b : null; if (a === 'topic') blogState.w = 'all', blogState.cat = 'All'; renderAll(); show('blog'); scrollTo(0, 0); }
  else {
    const wasHome = page === 'home';
    show('home');
    const t = a && document.getElementById(a);
    if (t) requestAnimationFrame(() => t.scrollIntoView({behavior: wasHome && !RM ? 'smooth' : 'auto'}));
    else if (!wasHome) scrollTo(0, 0);
  }
  onScroll();
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#/"]'); if (!a) return;
  if (a.dataset.need) $('#fNeed').value = a.dataset.need;
  if (a.getAttribute('href') === location.hash) { e.preventDefault(); route(); }
});
addEventListener('hashchange', route);

/* ---------- Hero: every heartbeat, watched ---------- */
const cv = $('#bloom'), cx = cv.getContext('2d'), heroEl = $('.hero'), hstatus = $('#hstatus');
let W = 0, H = 0, heroOn = true;
const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
size(); addEventListener('resize', size);
const g = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s));
const ecg = x => .12 * g(x, -.2, .035) - .22 * g(x, -.045, .012) + 1 * g(x, 0, .014) - .35 * g(x, .04, .014) + .28 * g(x, .17, .045);
const TAU = Math.PI * 2;
const frac = v => ((v % 1) + 1) % 1;
const env = p => g(p, .03, .035) + .55 * g(p, .2, .045);
// the people Florem is watching over right now
const LIVES = [
  {who: T('A newborn'), where: T('Level 2B NICU'), bpm: 142, s: .40, rgb: '255,205,230', ox: .32, oy: -.18, link: '#/ch-first', baby: true},
  {who: T('A mother in labour'), where: T('Labour room'), bpm: 84, s: .62, rgb: '238,40,140', ox: -.42, oy: -.42, link: '#/ch-day'},
  {who: T('An adult in intensive care'), where: T('Critical care unit'), bpm: 96, s: .66, rgb: '120,165,255', ox: 1.02, oy: -.62, link: '#/ch-critical'},
  {who: T('Someone with back pain'), where: T('Pain medicine'), bpm: 72, s: .5, rgb: '245,170,70', ox: 1.08, oy: .62, link: '#/ch-pain'},
  {who: T('A child with a fever'), where: T('Paediatrics'), bpm: 118, s: .44, rgb: '70,215,180', ox: -.78, oy: .66, link: '#/ch-anyhour'},
  {who: T('A grandfather after surgery'), where: T('Keyhole surgery recovery'), bpm: 64, s: .54, rgb: '196,184,255', ox: .2, oy: 1.02, link: '#/ch-surgery'},
  {who: T('Someone with a kidney stone'), where: T('Kidney care'), bpm: 102, s: .42, rgb: '110,220,255', ox: -1.12, oy: .0, link: '#/ch-kidney'}
];
LIVES.forEach((l, i) => { l.f = l.bpm / 60; l.k = -1; l.beatT = -9; l.focus = 0; l.x = 0; l.y = 0; l.r = 0; l.ph = i * 1.7; l.cur = l.bpm; });
let ptr = null, holding = false, holdK = 0, hLastT = 0, focusI = 0, hoverI = -1, tourT = 0, ripples = [], spread = 0;
const team = Array.from({length: 14}, (_, i) => ({a: i / 14 * TAU, sp: (.18 + Math.random() * .2) * (i % 2 ? 1 : -1), rr: .7 + Math.random() * .5, x: null, y: null, s: 1.6 + Math.random() * 1.2}));
const hbI = $('#hbI'), hbWho = $('#hbWho'), hbWhere = $('#hbWhere'), hbBpm = $('#hbBpm'), hbLink = $('#hbLink'), hbHint = $('#hbHint');
$('#hbList').innerHTML = LIVES.map(l => `<li><a href="${l.link}">${l.who}, ${l.where}</a></li>`).join('');
if (matchMedia('(pointer:coarse)').matches) hbHint.textContent = T('Tap a heartbeat to see whose it is. Touch and hold to call the team.');
function setFocus(i) {
  if (i === focusI) return; focusI = i; const l = LIVES[i];
  hbWho.textContent = l.who; hbWhere.textContent = l.where; hbBpm.textContent = l.cur; hbLink.href = l.link;
  hbI.style.background = `rgb(${l.rgb})`; hbI.style.boxShadow = `0 0 12px rgb(${l.rgb})`;
  if (sndOn) restartSound();
}
function hCenter() {
  const r = hstatus.getBoundingClientRect(), c = cv.getBoundingClientRect(), mob = innerWidth < 1020;
  return [r.left - c.left + r.width / 2, r.top - c.top + r.height * (mob ? .44 : .42)];
}
function ring(x, y, R, amp, f, t, lapBeats, dir, rgb, width, alpha) {
  const w = f / lapBeats * TAU, head = dir * t * w, span = TAU * .86, M = 120, pts = [];
  for (let i = 0; i <= M; i++) {
    const da = span * i / M, p = frac((t - da / w) * f), a = head - dir * da, r = R + amp * ecg((p - .35) * .9);
    pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
  }
  cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.strokeStyle = `rgba(${rgb},${.12 * alpha})`; cx.lineWidth = 1; cx.stroke();
  cx.lineWidth = width; cx.lineCap = 'round'; cx.lineJoin = 'round';
  const B = 8;
  for (let b = 0; b < B; b++) {
    const i0 = Math.floor(b * M / B), i1 = Math.floor((b + 1) * M / B);
    cx.beginPath(); cx.moveTo(pts[i0][0], pts[i0][1]);
    for (let i = i0 + 1; i <= i1; i++) cx.lineTo(pts[i][0], pts[i][1]);
    cx.strokeStyle = `rgba(${rgb},${(Math.pow(1 - b / B, 1.6) * alpha).toFixed(3)})`; cx.stroke();
  }
  const [hx, hy] = pts[0];
  const gl = cx.createRadialGradient(hx, hy, 0, hx, hy, width * 8);
  gl.addColorStop(0, `rgba(${rgb},${.9 * alpha})`); gl.addColorStop(1, `rgba(${rgb},0)`);
  cx.fillStyle = gl; cx.beginPath(); cx.arc(hx, hy, width * 8, 0, TAU); cx.fill();
  cx.fillStyle = `rgba(255,255,255,${alpha})`; cx.beginPath(); cx.arc(hx, hy, width * 1.2, 0, TAU); cx.fill();
}
function glow(x, y, R, rgb, a) {
  const gr = cx.createRadialGradient(x, y, R * .05, x, y, R);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(.7, `rgba(${rgb},${a * .3})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  cx.fillStyle = gr; cx.beginPath(); cx.arc(x, y, R, 0, TAU); cx.fill();
}
const flash = el => { el.classList.add('beat'); setTimeout(() => el.classList.remove('beat'), 160); };
function heartbeats(t) {
  const dt = Math.min(.05, t - hLastT || .016); hLastT = t;
  cx.clearRect(0, 0, W, H);
  const mob = innerWidth < 1020;
  const [ccx, ccy] = hCenter();
  const U = mob ? Math.min(W * .24, W > 600 ? 150 : 110) : Math.min(W * .115, H * .19, 170);
  spread += ((RM ? 0 : Math.min(1, scrollY / (innerHeight * .8)) * (mob ? .35 : 1)) - spread) * .15;
  holdK += ((holding ? 1 : 0) - holdK) * .08;
  // gentle auto-tour when nobody is pointing
  if (hoverI < 0 && !holding) { tourT += dt; if (tourT > 3.4) { tourT = 0; setFocus((focusI + 1) % LIVES.length); } } else tourT = 0;
  // place every life, drifting slowly; they drift apart as you scroll on
  LIVES.forEach((l, i) => {
    const sp = 1 + spread * .9;
    l.x = ccx + (l.ox + Math.sin(t * .23 + l.ph) * .05) * U * sp;
    l.y = ccy + (l.oy + Math.cos(t * .19 + l.ph) * .05) * U * sp;
    l.focus += ((i === focusI ? 1 : 0) - l.focus) * .1;
    l.r = l.s * U * .62 * (1 + l.focus * .14);
  });
  const core = [ccx + .12 * U, ccy + .12 * U];
  // room light
  const fl = LIVES[focusI], room = cx.createRadialGradient(core[0], core[1], 0, core[0], core[1], U * 3);
  room.addColorStop(0, `rgba(${fl.rgb},${.1 + .08 * holdK})`); room.addColorStop(.55, 'rgba(70,40,170,.10)'); room.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = room; cx.fillRect(0, 0, W, H);
  cx.globalCompositeOperation = 'lighter';
  // threads from each life to the care team at the centre, with a signal travelling inward on every beat
  LIVES.forEach((l, i) => {
    const k = Math.floor(t * l.f);
    if (k !== l.k) {
      l.k = k; l.beatT = t;
      if (i === focusI) { ripples.push({t0: t, i}); flash(hbI); if (k % 4 === 0) { l.cur = l.bpm - 2 + Math.round(Math.random() * 4); hbBpm.textContent = l.cur; } if (holding && navigator.vibrate) navigator.vibrate(12); }
    }
    const a = .1 + .25 * l.focus + .2 * holdK * l.focus;
    cx.beginPath(); cx.moveTo(l.x, l.y); cx.lineTo(core[0], core[1]);
    cx.strokeStyle = `rgba(${l.rgb},${a})`; cx.lineWidth = 1; cx.stroke();
    const age = t - l.beatT;
    if (age < .7) {
      const p = age / .7, d = Math.hypot(core[0] - l.x, core[1] - l.y) || 1, sx = l.x + (core[0] - l.x) * (l.r / d), sy = l.y + (core[1] - l.y) * (l.r / d);
      const qx = sx + (core[0] - sx) * p, qy = sy + (core[1] - sy) * p;
      glow(qx, qy, 7 + 5 * l.focus, l.rgb, (1 - p) * (.6 + .4 * l.focus));
    }
  });
  ripples = ripples.filter(r => t - r.t0 < 1.8);
  for (const r of ripples) {
    const l = LIVES[r.i], age = t - r.t0, rad = l.r + age * l.r * .7 * (1 + holdK * .5), al = Math.max(0, 1 - age / 1.8) * .32 * (1 + holdK);
    cx.beginPath(); cx.arc(l.x, l.y, rad, 0, TAU); cx.strokeStyle = `rgba(${l.rgb},${al})`; cx.lineWidth = 1.4; cx.stroke();
  }
  LIVES.forEach(l => {
    const e = env(frac(t * l.f)), al = .5 + .5 * l.focus;
    glow(l.x, l.y, l.r * 1.15 * (1 + .05 * e), l.rgb, (.12 + .1 * e) * (.6 + .7 * l.focus));
    ring(l.x, l.y, l.r * (1 + .03 * e), l.r * (l.baby ? .3 : .22), l.f, t, 5, l.baby ? -1 : 1, l.rgb, (mob ? 1.4 : 1.8) + l.focus * .6, al);
    if (l.focus > .05) {
      cx.globalCompositeOperation = 'source-over';
      cx.font = `600 ${mob ? 12 : 13.5}px "Bricolage Grotesque", system-ui, sans-serif`; cx.textAlign = 'center';
      cx.fillStyle = `rgba(255,255,255,${l.focus * .95})`; cx.fillText(l.who, l.x, l.y + l.r + 24);
      cx.fillStyle = `rgba(255,255,255,${l.focus * .55})`; cx.font = `500 ${mob ? 11 : 12}px "Bricolage Grotesque", system-ui, sans-serif`; cx.fillText(l.where, l.x, l.y + l.r + 41);
      cx.globalCompositeOperation = 'lighter';
    }
  });
  // the care team: a small constellation at the centre that rushes to whoever needs it when you hold
  const tgt = holdK > .05 ? LIVES[focusI] : null;
  for (const d of team) {
    d.a += d.sp * dt * (1 + holdK);
    let px, py;
    if (tgt) { const rr = tgt.r * (1.25 + d.rr * .3); px = tgt.x + Math.cos(d.a) * rr; py = tgt.y + Math.sin(d.a) * rr; }
    else { const rr = U * .22 * d.rr; px = core[0] + Math.cos(d.a) * rr; py = core[1] + Math.sin(d.a) * rr; }
    if (ptr && !tgt) { const dd = Math.hypot(ptr[0] - px, ptr[1] - py), k = Math.max(0, 1 - dd / (U * 1.2)) * .3; px += (ptr[0] - px) * k; py += (ptr[1] - py) * k; }
    const ease = tgt ? .06 + holdK * .06 : .1;
    d.x = d.x == null ? px : d.x + (px - d.x) * ease; d.y = d.y == null ? py : d.y + (py - d.y) * ease;
    glow(d.x, d.y, d.s * 5, '60,203,168', .55);
    cx.fillStyle = 'rgba(215,255,242,.95)'; cx.beginPath(); cx.arc(d.x, d.y, d.s, 0, TAU); cx.fill();
  }
  glow(core[0], core[1], U * .16, '255,240,248', .5 + .2 * (1 - holdK));
  cx.globalCompositeOperation = 'source-over';
}
const toCanvas = e => { const c = cv.getBoundingClientRect(); return [e.clientX - c.left, e.clientY - c.top]; };
const hitLife = p => LIVES.findIndex(l => Math.hypot(p[0] - l.x, p[1] - l.y) < l.r * 1.15 + 6);
heroEl.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse') return;
  ptr = toCanvas(e); const i = e.target.closest('a,button,.hb,.chip') ? -1 : hitLife(ptr);
  hoverI = i; if (i >= 0) setFocus(i);
  heroEl.classList.toggle('on-life', i >= 0);
}, {passive: true});
heroEl.addEventListener('pointerleave', () => { ptr = null; hoverI = -1; holding = false; heroEl.classList.remove('on-life'); });
let downAt = 0, downI = -1;
heroEl.addEventListener('pointerdown', e => {
  if (e.target.closest('a,button,.hb')) return;
  const p = toCanvas(e); downI = hitLife(p); downAt = performance.now();
  if (downI >= 0) setFocus(downI);
  holding = true; ptr = e.pointerType === 'mouse' ? p : null;
});
addEventListener('pointerup', e => {
  if (holding && downI >= 0 && performance.now() - downAt < 260 && e.pointerType === 'mouse') location.hash = LIVES[downI].link;
  holding = false; downI = -1;
});
addEventListener('pointercancel', () => { holding = false; downI = -1; });
heroEl.addEventListener('contextmenu', e => { if (holding) e.preventDefault(); });

/* heartbeat sound for the life in focus: synthesised, off until asked for */
let actx = null, master = null, noiseBuf = null, sndOn = false, schedT = null, nextK = 0;
function thump(time, f0, gain, dur) {
  const o = actx.createOscillator(), gn = actx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, time); o.frequency.exponentialRampToValueAtTime(f0 * .55, time + dur);
  gn.gain.setValueAtTime(.0001, time); gn.gain.exponentialRampToValueAtTime(gain, time + .012); gn.gain.exponentialRampToValueAtTime(.0001, time + dur);
  o.connect(gn).connect(master); o.start(time); o.stop(time + dur + .05);
}
function whoosh(time, gain, dur) {
  const s = actx.createBufferSource(), f = actx.createBiquadFilter(), gn = actx.createGain();
  s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 1.4;
  gn.gain.setValueAtTime(.0001, time); gn.gain.exponentialRampToValueAtTime(gain, time + .02); gn.gain.exponentialRampToValueAtTime(.0001, time + dur);
  s.connect(f).connect(gn).connect(master); s.start(time); s.stop(time + dur + .05);
}
function schedule() {
  const l = LIVES[focusI], now = performance.now() / 1000, off = actx.currentTime - now;
  while (nextK / l.f < now + .15) {
    const tt = nextK / l.f + off;
    if (tt > actx.currentTime) {
      if (l.baby) { whoosh(tt, .24, .12); thump(tt, 95, .22, .08); }
      else { const f0 = 70 - l.s * 25; thump(tt, f0, .5, .16); thump(tt + .17, f0 * .85, .3, .14); }
    }
    nextK++;
  }
}
function restartSound() { clearInterval(schedT); nextK = Math.ceil(performance.now() / 1000 * LIVES[focusI].f); schedT = setInterval(schedule, 25); }
$('#hbSound').addEventListener('click', e => {
  const b = e.currentTarget;
  if (!actx) {
    actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.gain.value = .8; master.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * .5, actx.sampleRate); const ch = noiseBuf.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  }
  sndOn = !sndOn; b.setAttribute('aria-pressed', sndOn); $('span', b).textContent = sndOn ? T('Sound on') : T('Hear it');
  if (sndOn) { actx.resume(); restartSound(); } else clearInterval(schedT);
});
new IntersectionObserver(([e]) => { heroOn = e.isIntersecting; if (!heroOn && sndOn) $('#hbSound').click(); }).observe(heroEl);
focusI = -1; setFocus(0);
const loopHB = ms => { if (heroOn && page === 'home') heartbeats(ms / 1000); if (!RM) requestAnimationFrame(loopHB); };
requestAnimationFrame(loopHB);
if (RM) setTimeout(() => heartbeats(1.25), 50);

/* ---------- OPD status + clock (IST) ---------- */
const ist = () => new Date(new Date().toLocaleString('en-US', {timeZone: 'Asia/Kolkata'}));
function opd() {
  const n = ist(), d = n.getDay(), h = n.getHours() + n.getMinutes() / 60;
  const wk = d >= 1 && d <= 5, open = wk && h >= 9 && h < 17;
  let txt = 'Clinics open till 5 pm';
  if (!open) txt = (wk && h < 9) ? 'Clinics open at 9 am' : (d === 5 || d === 6) ? 'Clinics open 9 am Monday' : 'Clinics open 9 am tomorrow';
  $('#opdText').textContent = T(txt);
  $('#opdLed').classList.toggle('amber', !open);
  $('#clock').textContent = n.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', hour12: false}) + ' IST';
}
opd(); setInterval(opd, 30000);

/* ---------- Navigator ---------- */
const LV = {now: [T('Come now'), '#E5484D', 'urgent'], today: [T('See us today'), '#F0A23B', 'today'], book: [T('Book a visit'), '#3CCBA8', 'calm']};
const who = $('#whoPills'), what = $('#whatPills'), ans = $('#answer');
Object.keys(NAV).forEach(k => {
  const b = document.createElement('button'); b.className = 'pill'; b.textContent = k; b.setAttribute('aria-pressed', 'false');
  b.onclick = () => {
    $$('.pill', who).forEach(x => x.setAttribute('aria-pressed', x === b));
    what.innerHTML = '';
    NAV[k].forEach((o, i) => {
      const c = document.createElement('button'); c.className = 'pill' + (o.f ? ' flag' : ''); c.textContent = o.c; c.setAttribute('aria-pressed', 'false');
      c.style.opacity = 0; c.style.transform = 'translateY(8px)';
      setTimeout(() => { c.style.transition = '.4s cubic-bezier(.2,.7,.1,1)'; c.style.opacity = 1; c.style.transform = 'none'; }, 40 * i);
      c.onclick = () => { $$('.pill', what).forEach(x => x.setAttribute('aria-pressed', x === c)); answer(o); };
      what.appendChild(c);
    });
  };
  who.appendChild(b);
});
let typer;
function wavePath(level) {
  const amp = level === 'now' ? 1 : level === 'today' ? .7 : .45, beats = level === 'now' ? 5 : level === 'today' ? 4 : 3;
  let d = 'M0 28';
  for (let x = 0; x <= 400; x += 2) { const ph = (x / 400 * beats) % 1 - .5; d += ` L${x} ${(28 - ecg(ph * 1.2) * 24 * amp).toFixed(1)}`; }
  return d;
}
function answer(o) {
  const [lab, col, cls] = LV[o.l], D = DOCS[o.k];
  ans.className = 'answer ' + cls;
  const acts = o.l === 'now'
    ? `<a class="btn btn-rose" href="tel:+917710306161">${ICON.phone}${T('Call')} 77103 06161</a><a class="btn btn-ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=Florem+Hospital+Amritsar">${T('Get directions')}</a>`
    : `<a class="btn btn-rose" href="#/book" data-need="${({obs: 'Pregnancy care', neo: 'Newborn intensive care', paed: 'Baby or child', pain: 'Pain medicine'})[o.k] || 'General medicine'}">${T('Book this visit')}</a><a class="btn btn-ghost" href="tel:+917710306161">${T('Call us')}</a>`;
  ans.innerHTML = `<svg class="wave" viewBox="0 0 400 56" preserveAspectRatio="none"><path d="${wavePath(o.l)}" stroke="${col}" stroke-width="2" fill="none" stroke-dasharray="1400" stroke-dashoffset="1400" style="transition:stroke-dashoffset 1.2s cubic-bezier(.2,.7,.1,1)"/></svg>
    <span class="level"><i style="background:${col};box-shadow:0 0 10px ${col}"></i>${lab}</span>
    <h4><span class="ty"></span><span class="caret"></span></h4>
    <div class="rest" style="opacity:0;transform:translateY(10px);transition:.6s cubic-bezier(.2,.7,.1,1)">
      <p>${o.p}</p>
      <div class="meta"><div><small>${T('Team')}</small><b>${D.dept}</b></div><div><small>${T("Who you'll see")}</small><b>${D.doc}</b></div><div style="grid-column:1/-1"><small>${T('Bring')}</small><b>${o.b}</b></div></div>
      <div class="acts">${acts}</div>
      <p class="fine">${T("This guide helps you reach the right team quickly. It doesn't replace a doctor's assessment. If you're worried, call us.")}</p>
    </div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => $('path', ans).style.strokeDashoffset = 0));
  clearInterval(typer);
  const ty = $('.ty', ans), txt = o.h; let i = 0;
  const done = () => { $('.caret', ans)?.remove(); const r = $('.rest', ans); r.style.opacity = 1; r.style.transform = 'none'; };
  if (RM) { ty.textContent = txt; done(); return; }
  typer = setInterval(() => { ty.textContent = txt.slice(0, ++i); if (i >= txt.length) { clearInterval(typer); setTimeout(done, 150); } }, 22);
  if (innerWidth < 1020) setTimeout(() => ans.scrollIntoView({behavior: 'smooth', block: 'center'}), 120);
}

/* ---------- Monitor waves ---------- */
const WAVES = {
  ecg: t => { const p = (t / 420) % 1; return ecg((p - .35) * .9); },
  pleth: t => { const p = (t / 420) % 1; return .9 * g(p, .25, .08) + .35 * g(p, .5, .07); },
  resp: t => .5 + .45 * Math.sin(t / 1300 * TAU),
  flat: t => .5 + .04 * Math.sin(t / 5000)
};
const mons = $$('.monitor canvas').map(c => ({c, x: c.getContext('2d'), f: WAVES[c.dataset.wave], col: c.dataset.color, buf: [], cur: 0}));
let monOn = false;
new IntersectionObserver(([e]) => monOn = e.isIntersecting).observe($('.monitor'));
const sizeMon = () => mons.forEach(m => { const d = Math.min(devicePixelRatio || 1, 2); m.w = m.c.clientWidth; m.h = m.c.clientHeight; m.c.width = m.w * d; m.c.height = m.h * d; m.x.setTransform(d, 0, 0, d, 0, 0); m.buf = Array.from({length: Math.ceil(m.w)}, (_, i) => m.f(i / .09)); m.cur = 0; });
sizeMon(); addEventListener('resize', sizeMon);
let lastT = 0;
function monLoop(t) {
  if (monOn) {
    const dt = Math.min(t - lastT, 50), px = dt * .09;
    mons.forEach(m => {
      for (let k = 0; k < px; k++) { m.buf[m.cur] = m.f(t - (px - k) / .09); m.cur = (m.cur + 1) % m.buf.length; }
      m.x.clearRect(0, 0, m.w, m.h);
      m.x.strokeStyle = m.col; m.x.lineWidth = 1.8; m.x.shadowColor = m.col; m.x.shadowBlur = 6;
      m.x.beginPath(); let pen = false;
      for (let i = 0; i < m.buf.length; i++) {
        const gap = (i - m.cur + m.buf.length) % m.buf.length < 14, v = m.buf[i];
        if (v === null || gap) { pen = false; continue; }
        const y = m.h - 8 - v * (m.h - 16);
        pen ? m.x.lineTo(i, y) : m.x.moveTo(i, y); pen = true;
      }
      m.x.stroke();
    });
  }
  lastT = t; if (!RM) requestAnimationFrame(monLoop);
}
requestAnimationFrame(monLoop);
const NUMS = {hr: [138, 146], spo2: [96, 99], rr: [42, 50]};
setInterval(() => { if (!monOn) return; $$('[data-num]').forEach(el => { const [a, b] = NUMS[el.dataset.num]; el.textContent = Math.round(a + Math.random() * (b - a)); }); }, 2200);

/* ---------- Specialities ---------- */
const slist = $('#slist'), fl = $('#floatimg'), flImg = $('img', fl);
function renderSpecs(gname) {
  slist.innerHTML = '';
  SPECS[gname].forEach((s, i) => {
    const r = document.createElement('div'); r.className = 'srow'; r.dataset.cursor = 'Open'; r.tabIndex = 0; r.setAttribute('role', 'button'); r.setAttribute('aria-expanded', 'false');
    r.innerHTML = `<h3>${s.n}</h3><p>${s.d}</p><span class="go">${ICON.arrow}</span>
      <div class="more"><div><div class="in"><img src="${WIX(s.img, 520, 390)}" alt="${s.n}" loading="lazy"><ul>${s.t.map(x => `<li>${x}</li>`).join('')}</ul></div></div></div>`;
    r.style.opacity = 0; r.style.transform = 'translateY(14px)';
    setTimeout(() => { r.style.transition = 'opacity .5s, transform .5s cubic-bezier(.2,.7,.1,1), padding .35s'; r.style.opacity = 1; r.style.transform = 'none'; }, 60 * i);
    const tog = () => { const o = r.classList.toggle('open'); r.setAttribute('aria-expanded', o); fl.classList.remove('on'); };
    r.onclick = tog; r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } };
    r.onmouseenter = () => { if (r.classList.contains('open')) return; flImg.src = WIX(s.img, 520, 390); fl.classList.add('on'); };
    r.onmouseleave = () => fl.classList.remove('on');
    slist.appendChild(r);
  });
}
addEventListener('mousemove', e => { if (fl.classList.contains('on')) fl.style.left = (e.clientX + 24) + 'px', fl.style.top = (e.clientY - 100) + 'px'; });
$$('#specTabs button').forEach(b => b.onclick = () => { $$('#specTabs button').forEach(x => x.setAttribute('aria-selected', x === b)); renderSpecs(b.dataset.g); });
renderSpecs('mc');

/* ---------- Keyhole vs open surgery ---------- */
const belly = $('#belly'), stog = $('.stoggle');
function setSurg(m) {
  belly.dataset.m = m; stog.dataset.m = m;
  $$('.stoggle button').forEach(b => b.setAttribute('aria-selected', b.dataset.m === m));
  $$('#sben dd').forEach((dd, i) => { dd.classList.remove('flip'); void dd.offsetWidth; dd.textContent = dd.dataset[m === 'key' ? 'key' : 'open']; dd.classList.add('flip'); dd.parentElement.classList.toggle('good', m === 'key'); });
}
$$('.stoggle button').forEach(b => b.onclick = () => setSurg(b.dataset.m));
setSurg('key');

/* ---------- Kidney map ---------- */
const KID = {
  kidney: {h: T('Kidneys'), p: T('The kidneys clean your blood and make urine. We look after kidney function, kidney infections and stones that form inside the kidney.'), t: [T('Kidney stones'), T('Kidney infections'), T('Kidney disease and nephrology'), T('Swelling, high BP and kidney checks')]},
  ureter: {h: T('Ureters'), p: T('Thin tubes that carry urine down to the bladder. When a stone gets stuck here, it causes the classic severe pain in the side that comes in waves.'), t: [T('Stones stuck in the ureter'), T('Pain relief and medicines to pass stones'), T('Procedures to remove stuck stones')]},
  bladder: {h: T('Bladder'), p: T('Where urine is stored. We treat bladder stones, urinary infections and trouble passing urine.'), t: [T('Bladder stones'), T('Urinary infections'), T('Difficulty passing urine'), T('Blood in the urine')]}
};
const kinfo = $('#kinfo');
function setKid(k) {
  $$('.kpart').forEach(g => g.classList.toggle('on', g.dataset.k === k));
  const d = KID[k];
  kinfo.classList.remove('show'); void kinfo.offsetWidth;
  kinfo.innerHTML = `<h3>${d.h}</h3><p>${d.p}</p><ul>${d.t.map(x => `<li>${x}</li>`).join('')}</ul>`;
  kinfo.classList.add('show');
}
$$('.kpart').forEach(g => { g.addEventListener('click', () => setKid(g.dataset.k)); g.addEventListener('mouseenter', () => { if (matchMedia('(hover:hover)').matches) setKid(g.dataset.k); }); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setKid(g.dataset.k); } }); });
setKid('kidney');

/* ---------- Pain body map ---------- */
const painOut = $('#painOut');
$$('.spot2').forEach(b => b.addEventListener('click', () => {
  $$('.spot2').forEach(x => x.classList.toggle('on', x === b));
  const p = PAIN[b.dataset.p];
  painOut.classList.remove('show'); void painOut.offsetWidth;
  painOut.innerHTML = `<h3>${p.h}</h3><p class="pof">${p.often}</p><h4>${T('How we help')}</h4><p>${p.help}</p>${p.flag ? `<p class="pflag">${p.flag}</p>` : ''}<a class="btn btn-rose" href="#/book" data-need="${p.need || 'Pain medicine'}">${p.need ? T('Plan your delivery') : T('Book a pain consultation')}</a>`;
  painOut.classList.add('show');
}));

/* ---------- Pregnancy weeks ---------- */
const rng = $('#wkRange'), wkNum = $('#wkNum'), wkInfo = $('#wkInfo');
let curBand = null, shown = +rng.value, numAnim;
function setWeek(w) {
  rng.style.setProperty('--p', ((w - 4) / 36 * 100) + '%');
  cancelAnimationFrame(numAnim);
  const step = () => { shown += Math.sign(w - shown); wkNum.textContent = shown; if (shown !== w) numAnim = requestAnimationFrame(step); };
  step();
  const band = WEEKS.find(b => w >= b.from && w <= b.to);
  if (band === curBand) return; curBand = band;
  wkInfo.style.opacity = 0;
  setTimeout(() => {
    wkInfo.innerHTML = `<h3>${band.h}</h3><p class="size">${F('Weeks {from}–{to}. About the size of a {size}.', {from: band.from, to: band.to, size: LANG === 'en' ? band.size.toLowerCase() : band.size})}</p>
      <div class="cols"><div><h4>${T('Your baby')}</h4><p>${band.grow}</p></div><div><h4>${T('Due at Florem')}</h4><p>${band.tests}</p></div><div style="grid-column:1/-1"><h4>${T('Call us if')}</h4><p>${band.watch}</p></div></div>`;
    wkInfo.style.opacity = 1;
  }, curBand && !RM ? 180 : 0);
}
rng.addEventListener('input', () => setWeek(+rng.value));
setWeek(12);

/* ---------- Journey rail ---------- */
const track = $('#track'), rail = $('#railFill'), jsteps = $$('.jstep');
function journeyTick() {
  if (page !== 'home') return;
  const r = track.getBoundingClientRect(), mid = innerHeight * .6;
  const p = Math.max(0, Math.min(1, (mid - r.top) / r.height));
  rail.style.height = (p * 100) + '%';
  jsteps.forEach(s => s.classList.toggle('lit', s.getBoundingClientRect().top < mid));
}

/* ---------- Insurers ---------- */
const logo = ([n, id]) => `<div class="logo" title="${n}"><img src="${WIX(id, 240, 168)}" alt="${n}" loading="lazy" onerror="this.outerHTML='<span>${n}</span>'"></div>`;
const half = Math.ceil(INSURERS.length / 2);
const A = INSURERS.slice(0, half), B = INSURERS.slice(half);
$('#belt1').innerHTML = [...A, ...A].map(logo).join('');
$('#belt2').innerHTML = [...B, ...B].map(logo).join('');

/* ---------- Blog ----------
   Articles come from the editor's database through /api/posts. The posts in
   data.js are the offline fallback (the single-file preview, or if the API
   is unreachable). */
const DAY = 864e5;
const normalize = a => ({
  slug: a.slug, world: a.world, cat: a.category?.name || '', catSlug: a.category?.slug || '', title: a.title, ex: a.excerpt,
  read: a.readMinutes || 3, date: (a.publishedAt || new Date().toISOString()).slice(0, 10), cover: a.cover, thumb: a.thumb, coverAlt: a.coverAlt || '',
  labels: a.labels || [], author: a.author || 'Florem care team', reviewer: a.reviewer || '', featured: !!a.featured,
  isNew: Date.now() - Date.parse(a.publishedAt) < 21 * DAY, body: a.body, translated: a.translated, authorRole: a.authorRole || '',
});
const imgOf = (p, w, h) => (w <= 900 ? p.thumb || p.cover : p.cover || p.thumb) || (p.img ? WIX(p.img, w, h) : '');
const catName = p => T(CATL[p.cat] || p.cat || 'Health library');
const escH = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
const card = (p, feat) => `<a class="post tilt w-${p.world}${feat === true ? ' feat' : ''}" data-cursor="Read" href="#/blog/${p.slug}">
  <div class="im"><img src="${escH(imgOf(p, 900, 600))}" alt="" loading="lazy"></div>
  <span class="cat">${escH(catName(p))}<em>${F('{n} min read', {n: p.read})}</em></span>${p.isNew ? `<span class="new">${T('New')}</span>` : ''}
  <h3>${escH(p.title)}</h3>${feat === 'ex' ? `<p class="ex">${escH(p.ex)}</p>` : ''}</a>`;
const byPin = list => [...list].sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0));
let libW = 'all';
function renderLib(w = libW) {
  libW = w;
  const list = byPin(POSTS.filter(p => w === 'all' || p.world === w)).slice(0, 3);
  const g = $('#bgrid'); g.style.opacity = 0;
  setTimeout(() => { g.innerHTML = list.map((p, i) => card(p, i === 0)).join('') || `<p class="sub">${T('New articles are on the way.')}</p>`; g.style.opacity = 1; }, RM ? 0 : 160);
}
$$('#libTabs button').forEach(b => b.onclick = () => { $$('#libTabs button').forEach(x => x.setAttribute('aria-selected', x === b)); renderLib(b.dataset.w); });

/* full library page: Ob/Gyn and Blue are kept apart, then filtered by category or label */
const blogState = {w: 'all', cat: 'All', label: null};
const fBox = $('#filters'), ball = $('#ball'), bWorlds = $('#blogWorlds');
function renderAll() {
  const {w, cat, label} = blogState;
  $$('button', bWorlds).forEach(b => b.setAttribute('aria-selected', b.dataset.w === w));
  const inWorld = POSTS.filter(p => w === 'all' || p.world === w);
  const cats = ['All', ...new Set(inWorld.map(p => p.cat).filter(Boolean))];
  if (!cats.includes(cat)) blogState.cat = 'All';
  const lab = label && POSTS.flatMap(p => p.labels || []).find(l => l.slug === label);
  fBox.innerHTML = (lab ? `<button class="pill on-label" aria-pressed="true" data-clear>${T('Label')}: ${escH(T(lab.name))} <span aria-hidden="true">×</span></button>` : '') +
    cats.map(c => `<button class="pill" data-c="${escH(c)}" aria-pressed="${!lab && c === blogState.cat}">${escH(c === 'All' ? T(w === 'mc' ? 'All mother and child' : w === 'care' ? 'All advanced care' : 'All topics') : T(CATL[c] || c))}</button>`).join('');
  $$('[data-c]', fBox).forEach(b => b.onclick = () => { blogState.cat = b.dataset.c; blogState.label = null; if (location.hash.startsWith('#/topic')) history.replaceState(null, '', '#/blog'); renderAll(); });
  $('[data-clear]', fBox)?.addEventListener('click', () => { blogState.label = null; history.replaceState(null, '', '#/blog'); renderAll(); });
  const list = inWorld.filter(p => lab ? (p.labels || []).some(l => l.slug === label) || p.catSlug === label : blogState.cat === 'All' || p.cat === blogState.cat);
  ball.innerHTML = list.map(p => card(p, 'ex')).join('') || `<p class="sub">${T('No articles here yet.')}</p>`;
}
$$('button', bWorlds).forEach(b => b.onclick = () => { blogState.w = b.dataset.w; blogState.cat = 'All'; renderAll(); });

function renderBlog() {
  $('#libCount').textContent = POSTS.length;
  renderLib();
  $$('.readnext[data-post]').forEach(el => {
    const p = POSTS.find(x => x.slug === el.dataset.post);
    el.hidden = !p; if (!p) return;
    el.innerHTML = `<a href="#/blog/${p.slug}" class="rn w-${p.world}" data-cursor="Read"><span class="rnimg"><img src="${escH(imgOf(p, 300, 300))}" alt=""></span><span class="rntx"><small><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/></svg>${T('From the health library')}</small><b>${escH(p.title)}</b><em>${escH(catName(p))}, ${F('{n} min read', {n: p.read})}</em></span></a>`;
  });
  renderAll();
  const ix = $('#ixLib');
  if (ix) ix.innerHTML = [POSTS.find(p => p.world === 'mc'), ...POSTS.filter(p => p.world === 'care').slice(0, 2)].filter(Boolean)
    .map(p => `<a href="#/blog/${p.slug}" class="w-${p.world}"><span>${escH(catName(p))}</span>${escH(p.title)}</a>`).join('');
}
renderBlog();

if (API && PREVIEW !== 'local') {
  fetch(`${API}/posts?limit=200${LANG !== 'en' ? `&lang=${LANG}` : ''}`).then(r => r.ok ? r.json() : null).then(d => {
    if (!d?.posts?.length) return;
    POSTS.splice(0, POSTS.length, ...d.posts.map(normalize));
    renderBlog();
  }).catch(() => { /* keep the built-in articles */ });
}

let tocObs;
let curPost = null;
let postReq = 0;
function previewPost() {
  try { const d = JSON.parse(localStorage.getItem('fl_preview')); return d ? {...normalize(d), isNew: false} : null; } catch { return null; }
}
async function renderPost(slug) {
  const req = ++postReq;
  let p = PREVIEW === 'local' && slug === '__preview' ? previewPost() : POSTS.find(x => x.slug === slug);
  if (API && slug !== '__preview' && (!p || !p.body)) {
    $('#pTitle').textContent = p?.title || ''; $('#pBody').innerHTML = `<p style="opacity:.5">${T('Loading…')}</p>`;
    try {
      const qs = new URLSearchParams({...(PREVIEW === '1' ? {preview: '1'} : {}), ...(LANG !== 'en' ? {lang: LANG} : {})});
      const r = await fetch(`${API}/posts/${encodeURIComponent(slug)}${qs.toString() ? '?' + qs : ''}`, {credentials: 'same-origin'});
      if (r.ok) { const full = normalize((await r.json()).post); const i = POSTS.findIndex(x => x.slug === slug); if (i >= 0) POSTS[i] = full; p = full; }
    } catch { /* offline: fall through */ }
    if (req !== postReq) return;
  }
  if (!p) { location.replace('#/blog'); return; }
  curPost = p;
  document.body.classList.toggle('is-preview', !!PREVIEW);
  document.title = p.title + ' | Florem Hospital';
  $('#pTitle').textContent = p.title;
  $('#pBy').innerHTML = `<span>${escH(catName(p))}</span><span>${fmtDate(p.date)}</span><span>${F('{n} min read', {n: p.read})}</span><span>${p.author ? `${T('By')} ${escH(p.author)}${p.authorRole ? `, ${escH(T(p.authorRole))}` : ''}` : escH(T('Florem care team'))}</span>${p.reviewer ? `<span>${T('Medically reviewed by')} ${escH(p.reviewer)}</span>` : ''}${LANG !== 'en' && API && p.translated === false ? `<span class="notr">${T('This article is not yet available in your language.')}</span>` : ''}`;
  $('#pImg').src = imgOf(p, 1600, 686); $('#pImg').alt = p.coverAlt || '';
  const body = $('#pBody'); body.innerHTML = p.body || '';
  const hs = $$('h2', body); hs.forEach((h, i) => h.id = 's' + i);
  $('#toc').innerHTML = hs.length ? `<b>${T('In this article')}</b>` + hs.map(h => `<a href="javascript:void 0" data-t="${h.id}">${escH(h.textContent)}</a>`).join('') : '';
  $$('#toc a').forEach(a => a.onclick = () => document.getElementById(a.dataset.t).scrollIntoView({behavior: 'smooth'}));
  tocObs?.disconnect();
  tocObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) $$('#toc a').forEach(a => a.classList.toggle('on', a.dataset.t === e.target.id)); }), {rootMargin: '-20% 0px -70% 0px'});
  hs.forEach(h => tocObs.observe(h));
  const link = API ? `${location.origin}${p.translated ? LP : ''}/blog/${p.slug}` : location.href;
  $('#pTags').innerHTML = (p.labels || []).map(l => `<a class="tagpill" href="#/topic/${escH(l.slug)}">${escH(T(l.name))}</a>`).join('');
  $('#pShare').innerHTML = PREVIEW ? '' : `<span>${T('Share this article')}</span><a class="sharebtn" data-ev="share_whatsapp" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(p.title + ' ' + link)}">WhatsApp</a><button class="sharebtn" type="button" data-copy>${T('Copy link')}</button>`;
  $('[data-copy]', $('#pShare'))?.addEventListener('click', e => { navigator.clipboard?.writeText(link).then(() => { e.target.textContent = T('Link copied'); setTimeout(() => e.target.textContent = T('Copy link'), 1800); beacon('e', {n: 'share_copy', p: pagePath()}); }); });
  const tagSet = new Set((p.labels || []).map(l => l.slug));
  const related = POSTS.filter(x => x.slug !== p.slug).map(x => ({x, s: (x.world === p.world ? 2 : 0) + (x.cat === p.cat ? 2 : 0) + (x.labels || []).filter(l => tagSet.has(l.slug)).length}))
    .sort((a, b) => b.s - a.s).slice(0, 3).map(o => o.x);
  $('#relGrid').innerHTML = related.map(x => card(x)).join('');
  if (page === 'post') setWorld(p.world === 'care' ? 'care' : 'lib');
}
addEventListener('hashchange', () => { if (!location.hash.startsWith('#/blog/')) document.title = T('Florem Hospital, Amritsar | Mother, newborn and critical care'); });

/* ---------- FAQ ---------- */
$('#faqList').innerHTML = FAQ.map(([q, a]) => `<div class="qa"><button aria-expanded="false">${q}</button><div class="a"><div><p>${a}</p></div></div></div>`).join('');
$$('.qa button').forEach(b => b.onclick = () => { const o = b.parentElement.classList.toggle('open'); b.setAttribute('aria-expanded', o); });

/* ---------- Doctors (managed in the editor under Doctors) ---------- */
const docGrid = $('#docGrid'), fDoc = $('#fDoc');
const docInitials = n => n.replace(/^Dr\.?\s*/i, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
function fillDoctorSelect(list) {
  fDoc.innerHTML = `<option value="">${T('Any available doctor')}</option>` + list.map(d => `<option value="${d.id ?? ''}">${escH(d.name)}${d.role ? `, ${escH(T(d.role))}` : ''}</option>`).join('');
}
fillDoctorSelect($$('.doc', docGrid).map(el => ({id: '', name: $('h3', el).textContent, role: $('.role', el)?.textContent || ''})));
if (API) {
  fetch(`${API}/doctors`).then(r => r.ok ? r.json() : null).then(d => {
    if (!d?.doctors?.length) return;
    docGrid.innerHTML = d.doctors.map(doc => `<article class="doc tilt w-${doc.world}"><div class="ph">${doc.photo ? `<img src="${escH(doc.photo)}" alt="${escH(doc.name)}" loading="lazy">` : `<span class="mono">${escH(docInitials(doc.name))}</span>`}</div>
      <h3>${escH(doc.name)}</h3><div class="role">${escH(T(doc.role))}</div>${doc.qualifications ? `<div class="quals">${escH(doc.qualifications)}</div>` : ''}
      ${doc.bio ? `<p>${escH(T(doc.bio))}</p>` : ''}${doc.timings ? `<p class="otime">${T('OPD')}: ${escH(T(doc.timings))}</p>` : ''}</article>`).join('');
    docGrid.dataset.n = Math.min(d.doctors.length, 4);
    fillDoctorSelect(d.doctors);
  }).catch(() => { /* keep the built-in doctors */ });
}

/* ---------- Call-back form ----------
   Sends to /api/queries, which shows in the editor under Call-back requests.
   Bot check: Cloudflare Turnstile when configured, otherwise a small sum. */
const form = $('#form'), capBox = $('#captchaBox'), fErr = $('#fErr');
let capType = null, capToken = null, tsWidget = null;
function paintChallenge(ch) {
  capToken = ch.token;
  const [qa, qb] = (ch.question.match(/\d+/g) || []);
  capBox.innerHTML = `<label for="fCap">${T('Quick check')}: ${escH(qa ? F('What is {a} + {b}?', {a: qa, b: qb}) : ch.question)}</label><div class="capline"><input id="fCap" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="${T('Answer')}"><button type="button" class="caprf" aria-label="${T('Show a different question')}">${T('New question')}</button></div><div class="err">${T("Answer the question so we know you're not a bot.")}</div>`;
  $('.caprf', capBox).onclick = () => fetch(`${API}/captcha`).then(r => r.json()).then(paintChallenge).catch(() => {});
}
function loadTurnstile(siteKey) {
  capBox.innerHTML = `<div id="tsBox"></div><div class="err">${T('Please complete the security check.')}</div>`;
  window.floremTs = () => { tsWidget = window.turnstile.render('#tsBox', {sitekey: siteKey, theme: 'light', language: LANG === 'en' ? 'auto' : LANG, callback: t => { capToken = t; capBox.classList.remove('bad'); }, 'expired-callback': () => { capToken = null; }}); };
  const sc = document.createElement('script');
  sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=floremTs'; sc.async = true;
  document.head.appendChild(sc);
}
let capReady = false;
function setupCaptcha() {
  if (capReady || !API) return; capReady = true;
  fetch(`${API}/form-config`).then(r => r.json()).then(c => {
    capType = c.captcha.type;
    if (capType === 'turnstile') loadTurnstile(c.captcha.siteKey); else paintChallenge(c.challenge);
  }).catch(() => { capReady = false; });
}
// Load the check only when someone is near the form.
new IntersectionObserver(([e], o) => { if (e.isIntersecting) { setupCaptcha(); o.disconnect(); } }, {rootMargin: '600px'}).observe(form);
form.addEventListener('focusin', setupCaptcha);

form.addEventListener('input', e => e.target.closest('.field,.consent')?.classList.remove('bad'));
form.addEventListener('change', e => e.target.closest('.field,.consent')?.classList.remove('bad'));
const mark = (id, bad) => document.getElementById(id)?.closest('.field')?.classList.toggle('bad', bad);
form.addEventListener('submit', async e => {
  e.preventDefault();
  fErr.hidden = true;
  const name = $('#fName').value.trim(), digits = $('#fPhone').value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const okN = name.length > 1, okP = /^[6-9]\d{9}$/.test(digits), okC = $('#fConsent').checked;
  const okCap = !API || (capType === 'turnstile' ? !!capToken : !!$('#fCap')?.value.trim());
  mark('fName', !okN); mark('fPhone', !okP); $('#fConsent').closest('.consent').classList.toggle('bad', !okC); capBox.classList.toggle('bad', !okCap);
  if (!okN || !okP || !okC || !okCap) return;
  const callTime = $('input[name=callTime]:checked', form)?.value || 'any';
  const done = (dup) => {
    const need = $('#fNeed').value.toLowerCase();
    const v = {name: escH(name.split(' ')[0]), phone: `${digits.slice(0, 5)} ${digits.slice(5)}`, need: escH(LANG === 'en' ? need : $('#fNeed').selectedOptions[0].text)};
    $('#formBody').innerHTML = `<div class="sent"><svg viewBox="0 0 52 52"><path d="M14 27l8 8 16-17"/></svg><h3>${dup ? T('We already have your request') : T('Request received')}</h3>
      <p class="perk" style="margin:10px auto 0;max-width:34ch">${dup ? F('Our desk will call {name} on {phone} soon.', v) : F(callTime === 'any' ? 'Our desk will call {name} on {phone} about {need}.' : `Our desk will call {name} on {phone} about {need}, in the ${callTime}.`, v)}</p>
      <p style="font-size:13.5px;color:var(--muted);margin-top:18px">${T('Need help sooner? Call')} <a href="tel:+917710306161">77103 06161</a>.</p></div>`;
    if (!dup) beacon('e', {n: 'form_submit', p: pagePath()});
  };
  if (!API) { done(false); return; }
  const btn = $('button[type=submit]', form); btn.disabled = true; btn.textContent = T('Sending…');
  try {
    const r = await fetch(`${API}/queries`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({
      name, phone: digits, need: $('#fNeed').value, doctorId: Number(fDoc.value) || null, callTime, message: $('#fMsg').value.trim(), consent: true,
      website: $('#fWeb').value, source: `${LANG}:${location.hash || '/'}`,
      ...(capType === 'turnstile' ? {turnstileToken: capToken} : {captchaToken: capToken, captchaAnswer: $('#fCap')?.value.trim()}),
    })});
    const d = await r.json().catch(() => ({}));
    if (r.ok) { done(!!d.duplicate); return; }
    if (d.problems) d.problems.forEach(p => mark({name: 'fName', phone: 'fPhone', need: 'fNeed'}[p.field], true));
    if (d.code === 'captcha') {
      capBox.classList.add('bad');
      if (capType === 'turnstile') { capToken = null; window.turnstile?.reset(tsWidget); } else fetch(`${API}/captcha`).then(x => x.json()).then(paintChallenge);
    }
    fErr.textContent = LANG === 'en' ? (d.error || 'Something went wrong. Please call 77103 06161.') : T(d.code === 'captcha' ? 'The check did not pass. Please try the new question.' : r.status === 429 ? 'Too many requests. Please call 77103 06161.' : 'Please check the form and try again. For help, call 77103 06161.');
    fErr.hidden = false;
  } catch {
    fErr.textContent = T('No connection. Check your internet, or call 77103 06161.'); fErr.hidden = false;
  } finally { btn.disabled = false; btn.textContent = T('Request a call back'); }
});

/* Privacy page: the side contents list is built once from its headings. */
function privacyToc() {
  const box = $('#page-privacy .toc');
  if (!box || box.childElementCount) return;
  const hs = $$('#page-privacy .prose h2');
  hs.forEach((h, i) => { h.id = h.id || `pp-${i + 1}`; });
  box.innerHTML = `<b>${T('On this page')}</b>` + hs.map(h => `<a href="javascript:void 0" data-t="${h.id}">${escH(h.textContent)}</a>`).join('');
  box.querySelectorAll('a').forEach(a => a.onclick = () => document.getElementById(a.dataset.t).scrollIntoView({behavior: 'smooth'}));
  const ob = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) box.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.t === e.target.id)); }), {rootMargin: '-20% 0px -70% 0px'});
  hs.forEach(h => ob.observe(h));
}

/* ---------- Analytics: cookieless, see the editor's Insights page ---------- */
let lastPath = null, firstView = true;
const pagePath = () => { const h = location.hash.split('?')[0]; return /^#\/(blog|topic|privacy)/.test(h) ? h : '/'; };
function beacon(k, extra = {}) {
  if (!API || PREVIEW) return;
  const body = JSON.stringify({k, w: innerWidth, l: LANG, ...extra});
  try { if (!(navigator.sendBeacon && navigator.sendBeacon(`${API}/t`, new Blob([body], {type: 'text/plain'})))) fetch(`${API}/t`, {method: 'POST', body, keepalive: true}); } catch { /* never block the page */ }
}
function trackView() {
  const p = pagePath();
  if (p === lastPath) return; lastPath = p;
  const utm = new URLSearchParams(location.search).get('utm_source') || '';
  beacon('v', {p, r: firstView ? document.referrer : '', s: firstView ? utm : ''});
  firstView = false;
}
addEventListener('hashchange', trackView);
setTimeout(trackView, 0);
document.addEventListener('click', e => {
  const a = e.target.closest('a,button'); if (!a) return;
  const href = a.getAttribute('href') || '';
  const n = a.dataset.ev || (href.startsWith('tel:') ? 'call_click' : /wa\.me|whatsapp/i.test(href) ? 'whatsapp_click' : /google\.[a-z.]+\/maps|maps\.app|goo\.gl\/maps/.test(href) ? 'directions_click' : null);
  if (n) beacon('e', {n, p: pagePath()});
}, true);
form.addEventListener('focusin', () => { if (!form.dataset.started) { form.dataset.started = 1; beacon('e', {n: 'form_start', p: pagePath()}); } });
let readSent = '';
addEventListener('scroll', () => {
  if (page !== 'post' || !curPost || readSent === curPost.slug) return;
  const b = $('#pBody').getBoundingClientRect();
  if (b.height > 300 && b.bottom < innerHeight * 1.05) { readSent = curPost.slug; beacon('e', {n: 'article_read', p: pagePath()}); }
}, {passive: true});

/* ---------- Reveals, counters, magnetic ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; $$('.reveal', e.target).forEach(h => h.classList.add('in')); io.unobserve(e.target); }), {threshold: .05, rootMargin: '0px 0px -12% 0px'});
[...new Set($$('.reveal').map(el => el.parentElement))].forEach(el => io.observe(el));
new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('in', e.isIntersecting)), {threshold: .25}).observe ? $$('.part').forEach(el => new IntersectionObserver(([e]) => el.classList.toggle('in', e.isIntersecting), {threshold: .25}).observe(el)) : 0;
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && !e.target.closest('.logo-slot,.marq')) e.target.style.visibility = 'hidden'; }, true);
const co = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; co.unobserve(e.target);
  const end = +e.target.dataset.count, t0 = performance.now();
  const tick = t => { const k = Math.min(1, (t - t0) / 1400); e.target.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
  RM ? e.target.textContent = end : requestAnimationFrame(tick);
}), {threshold: .6});
$$('[data-count]').forEach(el => co.observe(el));
if (matchMedia('(hover:hover)').matches && !RM) $$('.magnetic').forEach(b => {
  b.addEventListener('mousemove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px,${(e.clientY - r.top - r.height / 2) * .25}px)`; });
  b.addEventListener('mouseleave', () => b.style.transform = '');
});

/* =========================================================
   STORY LAYER
   ========================================================= */
const chapters = $$('.chapter');
const nodesBox = $('#nodes'), crail = $('#crail'), railPath = $('#railPath'), railFill = $('#railFillPath');
const pulse = document.createElement('i'); pulse.className = 'pulse';
let chTops = [], maxScroll = 1, curCh = -1, railL = 0;
chapters.forEach((c, i) => {
  const a = document.createElement('a'); a.className = 'node w-' + (c.dataset.world || 'all'); a.href = '#/' + c.id; a.setAttribute('aria-label', c.dataset.name);
  a.innerHTML = `<span><small>${String(i).padStart(2, '0')}</small>${c.dataset.name}</span>`; nodesBox.appendChild(a);
});
nodesBox.appendChild(pulse);
const nodes = $$('.node', nodesBox);
function measure() {
  maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  chTops = chapters.map(c => c.getBoundingClientRect().top + scrollY);
  const ys = chTops.map(t => Math.min(1, t / maxScroll));
  nodes.forEach((n, i) => n.style.top = (ys[i] * 100) + '%');
  let d = 'M12 0';
  for (let i = 0; i < ys.length - 1; i++) {
    const m = (ys[i] + ys[i + 1]) / 2 * 600;
    if ((ys[i + 1] - ys[i]) * 600 > 34) d += ` L12 ${(m - 12).toFixed(1)} L9 ${(m - 8).toFixed(1)} L17 ${(m - 3).toFixed(1)} L5 ${(m + 3).toFixed(1)} L14 ${(m + 7).toFixed(1)} L12 ${(m + 10).toFixed(1)}`;
  }
  d += ' L12 600';
  railPath.setAttribute('d', d); railFill.setAttribute('d', d);
  railL = railFill.getTotalLength(); railFill.style.strokeDasharray = railL;
  hMeasure(); storyTick();
}
const pad2 = n => String(n).padStart(2, '0');
function storyTick() {
  if (page !== 'home') return;
  const y = scrollY, p = Math.min(1, y / maxScroll);
  railFill.style.strokeDashoffset = railL * (1 - p);
  pulse.style.top = (p * 100) + '%';
  let c = 0; chTops.forEach((t, i) => { if (y + innerHeight * .45 >= t) c = i; });
  if (c !== curCh) {
    curCh = c; const ch = chapters[c];
    nodes.forEach((n, i) => n.classList.toggle('on', i === c));
    $('#nowNum').textContent = pad2(c); $('#nowName').textContent = ch.dataset.name;
    $('#dockNum').textContent = pad2(c); $('#dockName').textContent = ch.dataset.name;
    $$('#ixlist a').forEach((a, i) => a.classList.toggle('cur', i === c));
    setWorld(ch.dataset.world);
  }
  nodes.forEach((n, i) => n.classList.toggle('done', i <= c));
  crail.classList.toggle('hide', y < innerHeight * .6);
  $('#dock').classList.toggle('show', y > innerHeight * .5);
  $('#dockRing').style.strokeDashoffset = 106.8 * (1 - p);
  parallax(); scrub(); hTick(); heroOut(y); tickerSkew(y);
}

/* worlds: mother and child vs advanced care */
const wnav = $('#worlds'), wind = $('#wind');
let world = null, toastReady = false;
setTimeout(() => toastReady = true, 1500);
function placeInd() {
  const act = $(`#worlds a[data-w="${world}"]`);
  if (!act) { wind.style.opacity = 0; return; }
  wind.style.opacity = 1; wind.style.width = act.offsetWidth + 'px'; wind.style.transform = `translateX(${act.offsetLeft}px)`;
}
function setWorld(w) {
  if (w === 'all') w = null;
  if (w === world) return; world = w;
  const was = document.body.classList.contains('world-care');
  document.body.classList.toggle('world-care', w === 'care');
  $('#dock').dataset.w = w || 'all';
  const msg = {mc: T('Part one. Mother and child'), care: T('Part two. Advanced care')}[w];
  if (msg && page === 'home' && toastReady) { const tt = $('#wtoast'); tt.textContent = msg; tt.dataset.w = w; tt.classList.remove('show'); void tt.offsetWidth; tt.classList.add('show'); }
  $$('#worlds a').forEach(x => x.classList.toggle('on', x.dataset.w === w));
  placeInd();
}
addEventListener('resize', placeInd);
document.fonts?.ready.then(placeInd);

/* parallax */
const parEls = $$('[data-speed],[data-speed-img]');
function parallax() {
  if (RM) return;
  const vh = innerHeight;
  parEls.forEach(el => {
    const isImg = el.dataset.speedImg !== undefined;
    const host = isImg ? el.parentElement : (el.closest('.opener,.hero') || el.parentElement);
    const r = host.getBoundingClientRect();
    if (r.bottom < -150 || r.top > vh + 150) return;
    const c = r.top + r.height / 2 - vh / 2, s = parseFloat(isImg ? el.dataset.speedImg : el.dataset.speed);
    el.style.setProperty('--py', (-c * s).toFixed(1) + 'px');
  });
}

/* word-by-word scrub */
const scrubs = $$('.scrub').map(el => {
  const words = el.textContent.trim().split(/\s+/);
  el.innerHTML = words.map(w => `<span class="w">${w}</span>`).join(' ');
  return {el, ws: $$('.w', el)};
});
function scrub() {
  const vh = innerHeight;
  scrubs.forEach(s => {
    const r = s.el.getBoundingClientRect();
    if (r.bottom < -50 || r.top > vh + 50) return;
    const p = RM ? 1 : Math.max(0, Math.min(1, (vh * .92 - r.top) / (vh * .5)));
    const n = Math.round(p * s.ws.length);
    s.ws.forEach((w, i) => w.classList.toggle('on', i < n));
  });
}

/* the day: horizontal pin */
const hday = $('#day'), htrack = $('#htrack'), hfill = $('#hfill'), himgs = $$('.hpanel figure img');
let hMax = 0;
function hMeasure() { hMax = Math.max(0, htrack.scrollWidth - innerWidth); }
function hTick() {
  if (innerWidth <= 760) return;
  const r = hday.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return;
  const total = hday.offsetHeight - innerHeight, p = Math.max(0, Math.min(1, -r.top / total));
  htrack.style.transform = `translate3d(${(-p * hMax).toFixed(1)}px,0,0)`;
  hfill.style.width = (p * 100) + '%';
  himgs.forEach(img => { const fr = img.parentElement.getBoundingClientRect(); img.style.setProperty('--px', ((fr.left + fr.width / 2 - innerWidth / 2) * -.07).toFixed(1) + 'px'); });
}

/* hero scroll-out */
const herocopy = $('#herocopy');
function heroOut(y) {
  if (RM || y > innerHeight * 1.3) return;
  const k = y / innerHeight;
  herocopy.style.transform = `translate3d(0,${(y * .32).toFixed(1)}px,0)`;
  herocopy.style.opacity = Math.max(0, 1 - k * 1.25).toFixed(3);
  cv.style.opacity = Math.max(0, 1 - Math.max(0, k - .55) * 2.2).toFixed(3);
}

/* ticker velocity skew */
const ticker = $('.ticker'); let lastY = scrollY, skew = 0, skewRun = false;
function tickerSkew(y) {
  const v = y - lastY; lastY = y;
  skew = Math.max(-12, Math.min(12, skew + v * .12));
  if (!skewRun && !RM) { skewRun = true; requestAnimationFrame(skewLoop); }
}
function skewLoop() {
  skew *= .9; ticker.style.transform = `rotate(-1.6deg) scale(1.04) skewX(${(-skew).toFixed(2)}deg)`;
  if (Math.abs(skew) > .05) requestAnimationFrame(skewLoop); else { skewRun = false; ticker.style.transform = ''; }
}

/* chapter index overlay */
const idx = $('#index'), idxbtn = $('#idxbtn'), ixlist = $('#ixlist'), ixImg = $('#ixImg'), ixLine = $('#ixLine');
const chImg = c => c.img.startsWith('IMG:') ? (IMG[c.img.slice(4)] || '') : c.img;
const GROUPS = {'ch-news': ['mc', T('Part one. Mother and child')], 'ch-critical': ['care', T('Part two. Advanced care')], 'ch-people': ['all', T('For every family')]};
CHAPTERS.forEach((c, i) => {
  if (GROUPS[c.id]) { const h = document.createElement('p'); h.className = 'ixgh g-' + GROUPS[c.id][0]; h.innerHTML = `<i></i>${GROUPS[c.id][1]}`; ixlist.appendChild(h); }
  const a = document.createElement('a'); a.href = '#/' + c.id; a.className = 'w-' + c.world;
  a.innerHTML = `<small>${pad2(i)}</small>${c.name}`;
  ixlist.appendChild(a);
  const prev = () => {
    if (ixImg.dataset.i == i) return; ixImg.dataset.i = i;
    ixImg.classList.add('swap'); ixLine.textContent = c.line;
    setTimeout(() => { ixImg.src = chImg(c); ixImg.alt = c.name; setTimeout(() => ixImg.classList.remove('swap'), 60); }, 220);
  };
  a.addEventListener('mouseenter', prev); a.addEventListener('focus', prev);
});
function openIndex() {
  idx.classList.add('open'); idx.setAttribute('aria-hidden', 'false'); idxbtn.setAttribute('aria-expanded', 'true');
  document.body.classList.add('ix-open'); document.body.style.overflow = 'hidden';
  const as = $$('a', ixlist);
  as.forEach((a, i) => a.style.transitionDelay = (.15 + i * .05) + 's');
  setTimeout(() => as.forEach(a => a.style.transitionDelay = ''), 1200);
  (as[page === 'home' ? Math.max(0, curCh) : 0]).dispatchEvent(new Event('mouseenter'));
}
function closeMenu() {
  if (!idx.classList.contains('open')) return;
  idx.classList.remove('open'); idx.setAttribute('aria-hidden', 'true'); idxbtn.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('ix-open'); document.body.style.overflow = '';
}
idxbtn.onclick = () => idx.classList.contains('open') ? closeMenu() : openIndex();
$('#dockIdx').onclick = openIndex;
addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
idx.addEventListener('mousemove', e => { const b = $('#ixbg'); b.style.setProperty('--mx', e.clientX + 'px'); b.style.setProperty('--my', e.clientY + 'px'); });

/* custom cursor, tilt, spotlight (fine pointers only) */
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches && !RM;
if (fine) {
  document.body.classList.add('has-cursor');
  const cur = $('#cursor'), dot = $('i', cur), ring = $('span', cur);
  let mx = -100, my = -100, rx = -100, ry = -100;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; dot.style.transform = `translate3d(${mx}px,${my}px,0)`; cur.classList.remove('gone'); }, {passive: true});
  document.addEventListener('mouseleave', () => cur.classList.add('gone'));
  (function lp() { rx += (mx - rx) * .2; ry += (my - ry) * .2; ring.style.transform = `translate3d(${rx.toFixed(1)}px,${ry.toFixed(1)}px,0)`; requestAnimationFrame(lp); })();
  document.addEventListener('mouseover', e => {
    const big = e.target.closest('[data-cursor]');
    const lk = e.target.closest('a,button,.pill,[role=button],select,label,input[type=range]');
    cur.classList.toggle('big', !!big && !lk?.matches('.btn'));
    cur.classList.toggle('link', !big && !!lk);
    ring.textContent = big ? big.dataset.cursor : '';
  });
  let tiltEl = null;
  document.addEventListener('mousemove', e => {
    const t = e.target.closest('.tilt');
    if (tiltEl && tiltEl !== t) { tiltEl.style.transform = ''; tiltEl = null; }
    if (t) {
      tiltEl = t; const r = t.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      t.style.transform = `perspective(900px) rotateY(${((x - .5) * 9).toFixed(2)}deg) rotateX(${((.5 - y) * 7).toFixed(2)}deg)`;
      t.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); t.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
    }
    const s = e.target.closest('.spot');
    if (s) { const r = s.getBoundingClientRect(); s.style.setProperty('--mx', (e.clientX - r.left) + 'px'); s.style.setProperty('--my', (e.clientY - r.top) + 'px'); }
  }, {passive: true});
}

/* gallery drag */
const gal = $('#gallery'); let gd = null;
gal.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; gd = {x: e.clientX, s: gal.scrollLeft, moved: false}; gal.setPointerCapture(e.pointerId); });
gal.addEventListener('pointermove', e => { if (!gd) return; const dx = e.clientX - gd.x; if (Math.abs(dx) > 4) { gd.moved = true; gal.classList.add('drag'); } gal.scrollLeft = gd.s - dx; });
const gup = () => { gd = null; gal.classList.remove('drag'); };
gal.addEventListener('pointerup', gup); gal.addEventListener('pointercancel', gup);

addEventListener('resize', measure);
addEventListener('load', measure);
new ResizeObserver(() => measure()).observe($('#page-home'));
document.fonts?.ready.then(measure);
measure();

/* Language switch: mark the current language and keep the reader on the same page. Offline copies have no /hi/ or /pa/, so the switch is hidden there. */
document.querySelectorAll('a[data-lang]').forEach(a => {
  if (!API) { a.parentElement.hidden = true; return; }
  if (a.dataset.lang === LANG) a.setAttribute('aria-current', 'true');
  a.addEventListener('click', e => {
    e.preventDefault();
    if (a.dataset.lang === LANG) return;
    const h = location.hash.split('?')[0];
    beacon('e', {n: 'lang_switch', p: pagePath()});
    location.href = a.getAttribute('href') + (h && h !== '#/' ? h : '');
  });
});

route();
})();
