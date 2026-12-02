import re, sys, os, io, base64, json
from PIL import Image

RAW=os.environ.get('FLOREM_RAW','/path/to/original-images')
LOGOS=set(l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'logos.txt')))
def enc(key):
    fn=[f for f in os.listdir(RAW) if f.startswith(key+'.')][0]
    im=Image.open(os.path.join(RAW,fn)); im.load()
    has_a = im.mode in ('RGBA','LA','P')
    im=im.convert('RGBA' if has_a else 'RGB')
    if key in LOGOS: mx,q=260,82
    elif key in POSTERS: mx,q=720,70
    else: mx,q=1100,66
    im.thumbnail((mx,mx), Image.LANCZOS)
    if has_a and im.getextrema()[3][0]==255: im=im.convert('RGB')
    b=io.BytesIO(); im.save(b,'WEBP',quality=q,method=6)
    return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
POSTERS={'a94660_0136859077c845debf160ee05166a365','a94660_2f5712a0eb7e4aa8b11bc5bdea3a43bd','a94660_33413afa53664215b020434da31cdf1f','a94660_795ac9d9e5714c68b91b9b3467da4d28'}
USED=set()
def embed(t):
    def srcrep(m):
        k=m.group(1).split('~')[0]; USED.add(k)
        return 'src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-k="%s"'%k
    t=re.sub(r'src="\{\{W:([^:}]+):\d+:\d+\}\}"',srcrep,t)
    def other(m):
        k=m.group(1).split('~')[0]; USED.add(k); return 'IMG:'+k
    t=re.sub(r'\{\{W:([^:}]+):\d+:\d+\}\}',other,t)
    return t

d=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'')
t=open(d+'index.tpl.html').read()
I={
'book':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/><path d="M8 7h7M8 11h5"/></svg>',
'phone':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
'mail':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
'pin':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
'back':'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
'fb':'<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v8h4v-8h3l1-4h-4V8z"/></svg>',
'ig':'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
}
t=re.sub(r'\{\{I:(\w+)\}\}',lambda m:I[m.group(1)],t)
t=embed(t)
t=re.sub(r'\{\{W:([^:}]+):(\d+):(\d+)\}\}',lambda m:f"https://static.wixstatic.com/media/{m.group(1)}/v1/fill/w_{m.group(2)},h_{m.group(3)},al_c,q_80,enc_auto/{m.group(1)}",t)
data=open(d+'data.js').read()
for m in re.findall(r'(?:a94660|b9d91b)_[0-9a-f]{32}(?=~mv2)',data): USED.add(m)
IMGJS='const IMG='+json.dumps({k:enc(k) for k in sorted(USED)})+';\n'
t=t.replace('<script>/*DATA*/</script>','<script>'+IMGJS+'document.querySelectorAll("img[data-k]").forEach(i=>{const s=IMG[i.dataset.k];if(s)i.src=s;});</script>\n<script>/*DATA*/</script>')
print('images',len(USED))
t=t.replace('/*CSS*/',open(d+'styles.css').read()).replace('/*DATA*/',open(d+'data.js').read()).replace('/*APP*/',open(d+'app.js').read())
t=t.replace('/*LOGO64*/',base64.b64encode(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','assets','img','florem-logo.png'),'rb').read()).decode())
assert '{{' not in t, re.findall(r'\{\{[^}]+\}\}',t)
open(sys.argv[1],'w').write(t); print(len(t)//1024,'KB')
