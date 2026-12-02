"""Translation support for the Florem site build.

The English template, data.js and app.js are the source. For /hi/ and /pa/:
  - template text is translated unit by unit (a "unit" is an element whose
    content is text plus inline tags only, e.g. a <p> with a link inside),
    plus a few attributes (placeholder, alt, aria-label, title, data-name...);
  - data.js double-quoted strings are translated, except code values
    (need, k, l, img, link...) and the article/insurer sections;
  - app.js strings are looked up at runtime through T() and F(), using an
    I18N dictionary inlined into the page.

Translations live in i18n/<lang>.json as {"English text": "translation"}.
`python3 i18n.py extract` lists every English string into i18n/strings.json.
"""
import json, os, re, sys
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.environ.get('FLOREM_SRC', os.path.join(os.path.dirname(HERE), ''))
I18N_DIR = os.environ.get('FLOREM_I18N', os.path.join(SRC, 'i18n'))

INLINE = {'a', 'b', 'strong', 'em', 'i', 'br', 'span', 'small', 'sup', 'sub', 'u', 'abbr', 'mark', 'time', 'code'}
VOID = {'br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
OPAQUE = {'script', 'style', 'svg', 'textarea', 'select', 'option'}
ATTRS = {'placeholder', 'aria-label', 'alt', 'title', 'data-name', 'data-open', 'data-key', 'data-cursor'}
META_KEYS = {'description', 'og:title', 'og:description', 'og:image:alt', 'twitter:title', 'twitter:description'}
LETTERS = re.compile(r'[A-Za-z]{2,}')
norm = lambda s: re.sub(r'\s+', ' ', s).strip()


class Node:
    def __init__(self, tag, attrs, start, start_end, parent):
        self.tag, self.attrs, self.start, self.start_end, self.parent = tag, attrs, start, start_end, parent
        self.children, self.end_start = [], None


class Tree(HTMLParser):
    """Builds a light DOM with source offsets."""
    def __init__(self, src):
        super().__init__(convert_charrefs=False)
        self.src = src
        self.line_starts = [0]
        for m in re.finditer('\n', src): self.line_starts.append(m.end())
        self.root = Node('#root', [], 0, 0, None)
        self.cur = self.root
        self.feed(src)

    def off(self):
        line, col = self.getpos()
        return self.line_starts[line - 1] + col

    def handle_starttag(self, tag, attrs):
        o = self.off()
        n = Node(tag, attrs, o, o + len(self.get_starttag_text()), self.cur)
        self.cur.children.append(n)
        if tag in VOID: n.end_start = n.start_end
        else: self.cur = n

    def handle_startendtag(self, tag, attrs):
        o = self.off()
        n = Node(tag, attrs, o, o + len(self.get_starttag_text()), self.cur)
        n.end_start = n.start_end
        self.cur.children.append(n)

    def handle_endtag(self, tag):
        o = self.off()
        n = self.cur
        while n is not self.root and n.tag != tag: n = n.parent
        if n is self.root: return
        n.end_start = o
        self.cur = n.parent

    def handle_data(self, data):
        o = self.off()
        self.cur.children.append(('#text', o, o + len(data)))


def pure_inline(n):
    for c in n.children:
        if isinstance(c, tuple): continue
        if c.tag not in INLINE or not pure_inline(c): return False
    return True


def template_units(src):
    """Return ([(start, end, key)], [(start_tag_start, start_tag_end, node)])."""
    tree = Tree(src)
    units, tags = [], []

    def walk(n):
        for c in n.children:
            if isinstance(c, tuple):
                s, e = c[1], c[2]
                txt = src[s:e]
                if LETTERS.search(txt) and n.tag not in OPAQUE and not txt.strip().startswith('{{'):
                    lead = len(txt) - len(txt.lstrip()); trail = len(txt) - len(txt.rstrip())
                    units.append((s + lead, e - trail, norm(txt)))
                continue
            tags.append(c)
            if c.tag in OPAQUE or c.end_start is None or c.tag in VOID: continue
            if dict(c.attrs).get('translate') == 'no': continue
            inner = src[c.start_end:c.end_start]
            direct = any(isinstance(x, tuple) and LETTERS.search(re.sub(r'\{\{[^}]+\}\}', '', src[x[1]:x[2]])) for x in c.children)
            if c.children and direct and pure_inline(c):
                lead = len(inner) - len(inner.lstrip()); trail = len(inner) - len(inner.rstrip())
                units.append((c.start_end + lead, c.end_start - trail, norm(inner)))
            else:
                walk(c)
    walk(tree.root)
    return units, tags


def attr_strings(node):
    d = dict(node.attrs)
    out = []
    for k, v in node.attrs:
        if not v or not LETTERS.search(v) or v.startswith('{{'): continue
        if k in ATTRS: out.append((k, v))
        if node.tag == 'meta' and k == 'content' and (d.get('name') in META_KEYS or d.get('property') in META_KEYS): out.append((k, v))
    return out


# data.js: double-quoted strings, skipping code values and English-only sections
SKIP_PROPS = {'need', 'k', 'l', 'img', 'link', 'id', 'slug', 'cat', 'rgb', 'icon', 'w', 'world', 'key', 'date'}
STR_RE = re.compile(r'(?:(\b\w+)\s*:\s*)?"((?:[^"\\\n]|\\.)*)"')


def data_ranges(src):
    """Spans of data.js that must stay English: the built-in articles and insurer names."""
    skip = []
    for start_kw, end_kw in [('const INSURERS', 'const POSTS'), ('const POSTS', 'const PAIN')]:
        a = src.find(start_kw); b = src.find(end_kw, a + 1)
        if a >= 0: skip.append((a, b if b > a else len(src)))
    return skip


def data_strings(src):
    skip = data_ranges(src)
    out = []
    for m in STR_RE.finditer(src):
        if any(a <= m.start() < b for a, b in skip): continue
        prop, val = m.group(1), m.group(2)
        if prop in SKIP_PROPS or not LETTERS.search(val) or val.startswith('a94660') or val.startswith('#'): continue
        if not (' ' in val or val[:1].isupper()): continue
        out.append((m.start(2), m.end(2), val))
    return out


def app_keys(src):
    keys = []
    for m in re.finditer(r'\b[TF]\(((?:[^()]|\([^()]*\))*)\)', src):
        for lit in re.findall(r"'((?:[^'\\]|\\.)*)'|\"((?:[^\"\\]|\\.)*)\"|`([^`$]*)`", m.group(1)):
            v = next(x for x in lit if x) if any(lit) else ''
            if v and LETTERS.search(v): keys.append(v.replace("\\'", "'"))
    return keys


EXTRA_KEYS = [
    # runtime strings built from variables
    'Clinics open till 5 pm', 'Clinics open at 9 am', 'Clinics open 9 am Monday', 'Clinics open 9 am tomorrow',
    'Our desk will call {name} on {phone} about {need}, in the morning.', 'Our desk will call {name} on {phone} about {need}, in the afternoon.',
    'Our desk will call {name} on {phone} about {need}, in the evening.',
    # categories, labels and doctors that come from the database
    'Obstetrics', 'Gynaecology', 'Neonatology', 'Paediatrics', 'Critical care', 'Surgery', 'Kidney care', 'Pain medicine', 'Nephrology',
    'Pregnancy', 'Labour and delivery', 'Warning signs', 'Newborn care', 'Breastfeeding', 'Fertility', "Women's health", 'Child health', 'Nutrition',
    'Family guide', 'ICU', 'Keyhole surgery', 'Recovery', 'Dialysis', 'Kidney stones', 'Back and neck pain', 'Joint pain', 'Emergency', 'Anaesthesia',
    'Paediatrician and Neonatologist', 'Critical Care and Pain Medicine', 'Obstetrics and Gynaecology',
    'Co-founder. Over a decade caring for newborns, including premature and very low birth weight babies.',
    'Co-founder and Managing Director. MD Anaesthesiology, with over a decade in intensive care and pain management.',
    "Pregnancy care, high-risk pregnancies, deliveries and women's health.",
    'Antenatal care, laparoscopic gynaecology and fertility consultations.',
    'Privacy policy',
]


def chapter_strings(src):
    m = re.search(r'const CHAPTERS=(\[.*?\]);', src)
    if not m: return []
    return [v for c in json.loads(m.group(1)) for v in (c['name'], c['line'])]


def extract():
    tpl = open(SRC + 'index.tpl.html').read()
    units, tags = template_units(tpl)
    keys = [k for _, _, k in units]
    for n in tags:
        keys += [v for _, v in attr_strings(n)]
    keys += chapter_strings(tpl)
    keys += [v for _, _, v in data_strings(open(SRC + 'data.js').read())]
    app = app_keys(open(SRC + 'app.js').read())
    keys += app + EXTRA_KEYS
    seen, out = set(), []
    for k in keys:
        if k not in seen: seen.add(k); out.append(k)
    os.makedirs(I18N_DIR, exist_ok=True)
    json.dump(out, open(os.path.join(I18N_DIR, 'strings.json'), 'w'), ensure_ascii=False, indent=0)
    runtime = sorted(set(app + EXTRA_KEYS))
    json.dump(runtime, open(os.path.join(I18N_DIR, 'runtime-keys.json'), 'w'), ensure_ascii=False, indent=0)
    print(len(out), 'strings,', sum(len(k.split()) for k in out), 'words;', len(runtime), 'used at runtime')
    return out


def load(lang):
    return json.load(open(os.path.join(I18N_DIR, f'{lang}.json')))


def esc_attr(v):
    return v.replace('&', '&amp;').replace('"', '&quot;') if '&' not in v or '&amp;' not in v else v.replace('"', '&quot;')


def translate_template(src, D, missing):
    units, tags = template_units(src)
    edits = []
    for s, e, k in units:
        if k in D: edits.append((s, e, D[k]))
        else: missing.add(k)
    for n in tags:
        pairs = attr_strings(n)
        if not pairs: continue
        tag = src[n.start:n.start_end]
        new = tag
        for k, v in pairs:
            if v in D:
                new = new.replace(f'{k}="{v}"', f'{k}="{esc_attr(D[v])}"')
            else: missing.add(v)
        if new != tag: edits.append((n.start, n.start_end, new))
    out = src
    for s, e, r in sorted(edits, key=lambda x: -x[0]):
        out = out[:s] + r + out[e:]
    # chapter index names and lines
    def ch(m):
        arr = json.loads(m.group(1))
        for c in arr:
            for f in ('name', 'line'):
                if c[f] in D: c[f] = D[c[f]]
                else: missing.add(c[f])
        return 'const CHAPTERS=' + json.dumps(arr, ensure_ascii=False) + ';'
    return re.sub(r'const CHAPTERS=(\[.*?\]);', ch, out)


def translate_data(src, D, missing):
    edits = []
    for s, e, v in data_strings(src):
        if v in D: edits.append((s, e, D[v].replace('\\', '\\\\').replace('"', '\\"')))
        else: missing.add(v)
    out = src
    for s, e, r in sorted(edits, key=lambda x: -x[0]):
        out = out[:s] + r + out[e:]
    return out


def runtime_dict(D):
    keys = set(app_keys(open(SRC + 'app.js').read()) + EXTRA_KEYS)
    return {k: D[k] for k in sorted(keys) if k in D}


if __name__ == '__main__' and sys.argv[1:] == ['extract']:
    extract()
