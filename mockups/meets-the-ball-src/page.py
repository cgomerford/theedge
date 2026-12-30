import json,re
src=open('/Users/georgecomerford/Documents/theedge/mockups/swing-from-above.html').read()
def g(a,b=';\n'): i=src.index(a)+len(a); return src[i:src.index(b,i)]
D=json.loads(g('const D=')); W=json.loads(g('const WHO='))
for h in D['players']:
    F=W[str(h['id'])]['feet']; h['off']=F['off']; h['bd']=F['depth']
    v=sorted(b[0] for b in h['balls']); n=len(v); h['mid']=[round(v[int(n*.25)]+h['bd'],1),round(v[int(n*.75)]+h['bd'],1)]; h['vs']=round(h['usual']+h['bd'],1)
    h['balls']=[[b[0],b[3],b[4]] for b in h['balls']]; print(h['name'],h['vs'],h['mid'],n)
    for k in('kinds','missd'): h.pop(k,None)
css=src[src.index('<style>'):src.index('</style>')]
html='''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Where he meets the ball</title>
<link href="https://fonts.googleapis.com/css2?family=Red+Hat+Display:wght@400;500;600;700;800&display=swap" rel="stylesheet">
'''+css+open('extra.css').read()+'''</style></head><body><main>
<h1>Where he meets the ball</h1>
<p style="max-width:900px;margin-top:4px">Mockup with real 2026 swings.</p>
<div class="who" id="who" role="group" aria-label="Hitter"></div>
<section id="C"></section></main>
<canvas id="gl" hidden></canvas>
<script>'''+open('art.js').read().replace('</script','<\\/script')+'''</script>
<script>
const D='''+json.dumps(D,separators=(',',':'))+''';
'''+open('page.js').read()+'''</script></body></html>'''
open('/Users/georgecomerford/Documents/theedge/mockups/meets-the-ball.html','w').write(html); print(len(html))
