import re, sys, os, io, base64, json
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import i18n
# usage: build_site.py <out/index.html> [en|hi|pa] [--site <assets root dir>]
LANG = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] in ('en', 'hi', 'pa') else 'en'
SITE = 'https://www.floremhospital.com'

RAW=os.environ.get('FLOREM_RAW','/path/to/original-images')
OUT=os.path.dirname(sys.argv[1]) if LANG=='en' else os.path.dirname(os.path.dirname(os.path.abspath(sys.argv[1])))
LOGOS=set(l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'logos.txt')))
def enc(key):
    if os.path.exists(f'{OUT}/assets/img/{key}.webp'): return f'assets/img/{key}.webp'
    fn=[f for f in os.listdir(RAW) if f.startswith(key+'.')][0]
    im=Image.open(os.path.join(RAW,fn)); im.load()
    has_a = im.mode in ('RGBA','LA','P')
    im=im.convert('RGBA' if has_a else 'RGB')
    if key in LOGOS: mx,q=260,82
    elif key in POSTERS: mx,q=720,70
    else: mx,q=1100,66
    im.thumbnail((mx,mx), Image.LANCZOS)
    if has_a and im.getextrema()[3][0]==255: im=im.convert('RGB')
    os.makedirs(OUT+'/assets/img',exist_ok=True)
    if not os.path.exists(f'{OUT}/assets/img/{key}.webp'): im.save(f'{OUT}/assets/img/{key}.webp','WEBP',quality=q,method=6)
    return f'assets/img/{key}.webp'
POSTERS={'a94660_0136859077c845debf160ee05166a365','a94660_2f5712a0eb7e4aa8b11bc5bdea3a43bd','a94660_33413afa53664215b020434da31cdf1f','a94660_795ac9d9e5714c68b91b9b3467da4d28'}
USED=set()
def embed(t):
    def srcrep(m):
        k=m.group(1).split('~')[0]; USED.add(k)
        return 'src="assets/img/%s.webp" data-k="%s"'%(k,k)
    t=re.sub(r'src="\{\{W:([^:}]+):\d+:\d+\}\}"',srcrep,t)
    def other(m):
        k=m.group(1).split('~')[0]; USED.add(k); return 'IMG:'+k
    t=re.sub(r'\{\{W:([^:}]+):\d+:\d+\}\}',other,t)
    return t

d=i18n.SRC
t=open(d+'index.tpl.html').read()
DATA=open(d+'data.js').read()
MISSING=set()
if LANG!='en':
    D=i18n.load(LANG)
    t=i18n.translate_template(t,D,MISSING)
    def opt(m):
        v=m.group(1)
        if v not in D: MISSING.add(v); return m.group(0)
        return f'<option value="{v}">{D[v]}</option>'
    t=re.sub(r'<option value="([^"]+)">\1</option>',opt,t)
    DATA=i18n.translate_data(DATA,D,MISSING)
I={
'book':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7M8 11h5"/></svg>',
'phone':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
'mail':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
'pin':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
'back':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
'fb':'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v8h4v-8h3l1-4h-4V8z"/></svg>',
'ig':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
}

# ---- Website media slots: tag every <img>/<video> so the admin can replace it
def slotify(t):
    """Adds data-slot="<section>-<n>" to each photo and video in the template
    (same keys in every language) and returns the slot list for the admin."""
    out, slots, galleries = [], [], []
    sec, sec_label, chap, counts = 'top', 'Top of page', '', {}
    pos = 0
    tag_re = re.compile(r'<div class="gallery" id="([a-z0-9-]+)"|<(?:(section|div|main|header|footer)\b[^>]*?\bid="([^"]+)"[^>]*>)|<(img|video)\b([^>]*)>', re.S)
    gal, gal_end, skip_end = None, -1, -1
    for m in tag_re.finditer(t):
        out.append(t[pos:m.start()]); pos = m.end(); whole = m.group(0)
        if m.group(1):
            gal, gal_end = m.group(1), t.find('\n  </div>', m.end())
            galleries.append({'key': gal, 'section': chap or sec_label, 'label': 'Photo and video gallery'})
            out.append(whole.replace('<div class="gallery"', f'<div data-gallery="{gal}" class="gallery"')); continue
        if m.group(2):
            sid = m.group(3)
            if sid == 'docGrid': skip_end = t.find('\n    </div>', m.end())
            dn = re.search(r'data-name="([^"]+)"', whole)
            if 'class="chapter' in whole and dn: chap = dn.group(1)
            NAMES = {'nav': 'Header', 'page-careers': 'Careers page', 'page-blog': 'Health Guides page', 'page-post': 'Article page', 'page-privacy': 'Privacy page', 'page-home': 'Prologue'}
            if m.group(2) in ('main', 'header', 'footer'): chap = ''
            if m.group(2) in ('section', 'main', 'header', 'footer') or 'class="chapter' in whole:
                sec, sec_label = sid, (chap or NAMES.get(sid, sid))
            out.append(whole); continue
        attrs = m.group(5)
        if 'data-slot=' in attrs or m.start() < skip_end:
            out.append(whole); continue
        counts[sec] = counts.get(sec, 0) + 1
        key = re.sub(r'[^a-z0-9-]', '-', f'{sec}-{counts[sec]}'.lower())
        kind = 'video' if m.group(4) == 'video' else 'image'
        alt = (re.search(r'(?:alt|aria-label)="([^"]*)"', attrs) or [None, ''])[1]
        after = t[m.end():m.end() + 600]
        cap = re.search(r'<figcaption>(.*?)</figcaption>', after, re.S)
        caption = re.sub('<[^>]+>', '', cap.group(1)).strip() if cap and after.find('</figure>') > after.find('<figcaption>') >= 0 else ''
        src = (re.search(r'src="([^"]+)"', attrs) or [None, ''])[1]
        poster = (re.search(r'poster="([^"]+)"', attrs) or [None, ''])[1]
        if kind == 'video':
            vs = re.search(r'<source src="([^"]+)"', after)
            src = vs.group(1) if vs else src
        def resolve(u):
            w = re.match(r'\{\{W:([^:}]+):\d+:\d+\}\}', u or '')
            if w: return '/assets/img/' + w.group(1).split('~')[0] + '.webp'
            return ('/' + u) if u and u.startswith('assets/') else u
        in_gallery = m.start() < gal_end
        slots.append({'key': key, 'section': chap or sec_label, 'area': sec, 'kind': kind, 'label': alt or caption or key, 'caption': caption,
                      'src': resolve(src), 'poster': resolve(poster), 'alt': alt, 'gallery': bool(in_gallery)})
        out.append(whole if in_gallery else whole.replace('<' + m.group(4), f'<{m.group(4)} data-slot="{key}"', 1))
    out.append(t[pos:])
    return ''.join(out), slots, galleries

t, SLOTS, GALLERIES = slotify(t)

t=re.sub(r'\{\{I:(\w+)\}\}',lambda m:I[m.group(1)],t)
t=embed(t)
t=re.sub(r'\{\{W:([^:}]+):(\d+):(\d+)\}\}',lambda m:f"https://static.wixstatic.com/media/{m.group(1)}/v1/fill/w_{m.group(2)},h_{m.group(3)},al_c,q_80,enc_auto/{m.group(1)}",t)
data=DATA
for m in re.findall(r'(?:a94660|b9d91b)_[0-9a-f]{32}(?=~mv2)',data): USED.add(m)
IMGJS='const IMG='+json.dumps({k:enc(k) for k in sorted(USED)})+';\n'
t=t.replace('<script>/*DATA*/</script>','<script>'+IMGJS+'document.querySelectorAll("img[data-k]").forEach(i=>{const s=IMG[i.dataset.k];if(s)i.src=s;});</script>\n<script>/*DATA*/</script>')
print('images',len(USED))
t=t.replace('/*CSS*/',open(d+'styles.css').read()).replace('/*DATA*/',DATA).replace('/*APP*/',open(d+'app.js').read())
t=t.replace('data:image/png;base64,/*LOGO64*/','assets/img/florem-logo.webp')
LOC={'en':'en_IN','hi':'hi_IN','pa':'pa_IN'}[LANG]
URL=SITE+('/' if LANG=='en' else f'/{LANG}/')
t=t.replace('<html lang="en">',f'<html lang="{LANG}">',1)
t=t.replace(f'<link rel="canonical" href="{SITE}/">',f'<link rel="canonical" href="{URL}">',1)
t=t.replace(f'<meta property="og:url" content="{SITE}/">',f'<meta property="og:url" content="{URL}">',1)
t=t.replace('<meta property="og:locale" content="en_IN">',f'<meta property="og:locale" content="{LOC}">',1)
HREF=''.join(f'<link rel="alternate" hreflang="{h}" href="{SITE}{p}">' for h,p in (('en','/'),('hi','/hi/'),('pa','/pa/'),('x-default','/')))
t=t.replace('<link rel="canonical"',HREF+'\n<link rel="canonical"',1)
if LANG!='en':
    fam={'hi':'Noto+Sans+Devanagari:wght@400..700&family=Noto+Serif+Devanagari:wght@400..600','pa':'Noto+Sans+Gurmukhi:wght@400..700&family=Noto+Serif+Gurmukhi:wght@400..600'}[LANG]
    t=t.replace('&display=swap" rel="stylesheet">',f'&family={fam}&display=swap" rel="stylesheet">',1)
    t=t.replace('<script>const IMG=','<script>const I18N='+json.dumps(i18n.runtime_dict(D),ensure_ascii=False)+';\nconst IMG=',1)
    junk={'en','mc','care','any','captcha'}
    real=sorted(k for k in MISSING if k not in junk and re.search('[A-Za-z]{2,}',k))
    print('missing translations:',len(real))
    for k in real[:40]: print('  -',k[:90])
    if os.environ.get('FLOREM_MISSING'): json.dump(real,open(os.environ['FLOREM_MISSING'],'w'),ensure_ascii=False,indent=0)
t=re.sub(r'(["(\'])assets/', r'\1/assets/', t)
if LANG=='en':
    # hero monitor photos are created by app.js from LIVES
    app=open(d+'app.js').read()
    lives=re.findall(r"\{who: T\(['\"]([^'\"]+)['\"]\).*?vid: '([a-z0-9-]+)'", app[app.find('const LIVES'):app.find('];', app.find('const LIVES'))])
    hero=[{'key': f'hero-life-{i}', 'section': 'Prologue', 'area': 'hero', 'kind': 'video', 'label': f'Heartbeat monitor: {w}', 'caption': '', 'src': f'/assets/media/vid/life-{v}.mp4', 'poster': f'/assets/media/vid/life-{v}-poster.jpg', 'alt': '', 'gallery': False} for i,(w,v) in enumerate(lives)]
    for g in GALLERIES:
        g['items']=[{'kind': x['kind'], 'url': x['src'], 'poster': x['poster'], 'caption': x['caption'], 'alt': x['alt']} for x in SLOTS if x['gallery']]
    man={'slots': hero + [x for x in SLOTS if not x['gallery'] and x['src']], 'galleries': GALLERIES}
    json.dump(man, open(os.path.join(OUT,'site-media.json'),'w'), indent=1, ensure_ascii=False)
    print('media slots', len(man['slots']), 'galleries', len(GALLERIES))
assert '{{' not in t, re.findall(r'\{\{[^}]+\}\}',t)
open(sys.argv[1],'w').write(t); print(len(t)//1024,'KB')
