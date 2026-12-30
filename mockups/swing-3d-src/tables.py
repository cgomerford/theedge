import json
L=open('/Users/georgecomerford/Documents/theedge/research_notes/Better 3D swing view/swing_biomechanics.md').read().split('\n')
def tab(start):
    i=next(k for k,l in enumerate(L) if l.startswith(start)); rows=[]
    for l in L[i+2:]:
        if not l.startswith('|'): break
        rows.append([None if c.strip()=='–' else float(c.replace('−','-')) for c in l.strip('|').split('|')])
    return rows
b=tab('| ms | Pelvis turn |'); a=tab('| ms | Lead sh. elev |')
assert [r[0] for r in b]==[r[0] for r in a]
T=[r[0] for r in b]
bk=['pt','tt','sep','ptilt','pdrop','tbf','tbs','pf','lk','bk']; ak=['le','laz','be','baz','lel','bel','lag','baza','bele','phi','off','hd']
o={'T':T}
for i,k in enumerate(bk): o[k]=[r[i+1] for r in b]
for i,k in enumerate(ak): o[k]=[r[i+1] for r in a]
o['laz'][0]=o['laz'][1]
open('tables.json','w').write(json.dumps(o,separators=(',',':')))
print({k:len(v) for k,v in o.items()})
