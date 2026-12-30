src='/Users/georgecomerford/Documents/theedge/mockups/swing-from-above.html'; s=open(src).read()
def r(a,b):
    global s
    assert s.count(a)==1,(a[:90],s.count(a)); s=s.replace(a,b)
def cut(a,b,new):
    global s
    assert s.count(a)>=1,a; i=s.index(a); j=s.index(b,i); s=s[:i]+new+s[j:]
r('<title>The swing in 3D</title>','<title>The swing in 3D, second version</title>')
cut('<p style="max-width:900px;margin-top:4px">','<div class="who"','<p style="max-width:900px;margin-top:4px">Mockup with real 2026 swings. Play the swing, slide where he meets the ball, drag to turn it, or tap a number to see how it is measured.</p>\n')
cut('/* ---------- 3D hitter.','const LGM=',"const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>t*t*(3-2*t);\n")
cut('/* where the camera stands.','const stageH=','')
cut('const stageH=','\n','const stageH=W=>Math.round(W<520?W*.94:Math.min(W*.81,680));')
cut('function stage()','function range()','')
cut('function drawC()','function tickC()',open('page.js').read()+'\n')
r("$('#cB').innerHTML=lab3d(wOf($('#cB')),stageH(wOf($('#cB'))));","hit();stage();")
cut('function sizeC()','function all()',open('size.js').read()+'\n')
r('cancelAnimationFrame(raf);sel=1;depth=h.usual;','cancelAnimationFrame(raf);sel=1;depth=h.usual;ST&&(ST.w=null);')
r('<script>\n' if s.count('<script>\n')==1 else '<script>','<script>'+open('stage.js').read().replace('</script','<\\/script')+'</script>\n<script>\n')
r('#cB{cursor:grab;touch-action:pan-y;user-select:none}','#cB{position:relative;cursor:grab;touch-action:pan-y;user-select:none;-webkit-user-select:none;border-radius:6px;overflow:hidden;background:var(--cream)}#cB canvas{display:block;width:100%}#cT{position:absolute;transform:translate(-50%,-50%);text-align:center;pointer-events:none;background:#fff;border:1px solid var(--line);border-radius:6px;padding:4px 10px;line-height:1.15;white-space:nowrap}#cT b{display:block;font-size:26px;font-weight:800;color:var(--orangeText)}#cT span{font-size:12px;font-weight:700}#cNote{position:absolute;left:12px;top:10px;font-size:12px;font-weight:700;color:var(--mute);pointer-events:none}@media(max-width:560px){.head h3{flex:1}.head #swing{order:1}.head .views{order:2}#cT b{font-size:20px}#cT{padding:3px 8px}#cNote{left:8px;top:6px;font-size:11px}}.t3 canvas,#cM canvas{display:block;width:100%;border-radius:6px}')
r('${depth.toFixed(0)} in in front of him<span','${depth.toFixed(0)} inches in front of him<span')
r("a+' in '+(y>0?","a+(a==='1'?' inch ':' inches ')+(y>0?")
open('/Users/georgecomerford/Documents/theedge/mockups/swing-3d.html','w').write(s); print(len(s))
