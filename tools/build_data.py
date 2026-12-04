"""Lager public/data/signs.json fra Tegnbankens XML (https://www.minetegn.no/Tegnbanken-2016/js/data.php).
Bruk: python3 tools/build_data.py <data.xml> <basis.txt> <ut.json>"""
import json, re, sys, xml.etree.ElementTree as ET

xml_path, basis_path, out_path = sys.argv[1:4]
root = ET.parse(xml_path).getroot()
groups, gidx = [], {}
signs = []
seen, words = {}, set()
for e in root.findall('tegn'):
    word = (e.text or '').strip()
    if not word:
        continue
    gs = []
    for k in ('grupp2', 'grupp3', 'grupp4'):
        g = (e.get(k) or '').strip()
        if g and g != 'Alle tegn':
            if g not in gidx:
                gidx[g] = len(groups); groups.append(g)
            if gidx[g] not in gs:
                gs.append(gidx[g])
    media = [e.get(k) or '' for k in ('video', 'foto', 'la_hend', 'foto2')]
    if not any(media[:3]):
        continue
    key = (word, media[0], media[1], media[2])
    if key in seen:  # identisk duplikat: slå sammen grupper
        old = signs[seen[key]]
        old[5] += [g for g in gs if g not in old[5]]
        continue
    n = 2
    while word in words:  # samme ord, ulikt tegn: gi unikt navn
        word = f'{(e.text or "").strip()} ({n})'; n += 1
    words.add(word); seen[key] = len(signs)
    signs.append([word] + media + [gs])

def base(w):  # "bil 2" -> "bil", "bak (bakom) 1" -> "bak (bakom)"
    return re.sub(r'\s+\d+$', '', w).strip().lower()

by_base = {}
for i, s in enumerate(signs):
    by_base.setdefault(base(s[0]), []).append(i)
    # også uten parentes: "bak (bakom)" -> "bak"
    nb = re.sub(r'\s*\(.*?\)', '', base(s[0])).strip()
    for k in {nb, nb.split('/')[0].strip()} - {base(s[0])}:
        by_base.setdefault(k, []).append(i)

basis, missing = [], []
for line in open(basis_path, encoding='utf-8'):
    w = line.strip().lower()
    if not w or w.startswith('#'):
        continue
    hits = [i for i in by_base.get(w, []) if signs[i][1]]  # krever video
    if hits:
        # første variant (laveste nummer) holder for basis
        if hits[0] not in basis:
            basis.append(hits[0])
    else:
        missing.append(w)

json.dump({'groups': groups, 'signs': signs, 'basis': basis,
           'source': 'Statped / Tegnbanken (minetegn.no)'},
          open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(signs), 'tegn,', len(groups), 'grupper,', len(basis), 'basistegn')
print('Mangler i basis:', ', '.join(missing))
