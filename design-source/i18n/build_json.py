"""Rebuild hi.json and pa.json from translations.tsv (English<TAB>Hindi<TAB>Punjabi, one string per line).
To add a string: add a line. Strings missing here stay in English and are listed by the build."""
import json, os
H = os.path.dirname(os.path.abspath(__file__))
hi, pa = {}, {}
for ln in open(os.path.join(H, 'translations.tsv'), encoding='utf-8'):
    ln = ln.rstrip('\n')
    if not ln.strip() or ln.startswith('# '): continue
    e, h, p = ln.split('\t'); hi[e] = h; pa[e] = p
json.dump(hi, open(os.path.join(H, 'hi.json'), 'w'), ensure_ascii=False, indent=0)
json.dump(pa, open(os.path.join(H, 'pa.json'), 'w'), ensure_ascii=False, indent=0)
print(len(hi), 'strings per language')
