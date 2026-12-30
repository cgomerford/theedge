/* ---------- The players. A lifelike body (MakeHuman base mesh, CC0) in simulated cloth, packed at build time in FIGURE, on our own 21-bone skeleton.
   The delivery and the swing are keyed by hand from slow-motion clips, and bent so the hand reaches each pitcher's real release point.
   Feet, world axes: x to right field, y to centre field, z up. The figure is built facing the plate (-y) at 6 ft 2 in and scaled to his height. ---------- */
const Arm3D=(()=>{
const V={add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul:(a,k)=>[a[0]*k,a[1]*k,a[2]*k],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len:a=>Math.hypot(a[0],a[1],a[2]),x:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]};
const nrm=a=>V.mul(a,1/(V.len(a)||1)),lp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{const t=cl((v-a)/(b-a),0,1);return t*t*(3-2*t)};
/* ---- skeleton at rest ---- */
const PEL=0,ABD=1,CHE=2,HEA=3,RUA=4,RFA=5,RHA=6,LUA=7,LFA=8,LHA=9,RTH=10,RSH=11,RFO=12,LTH=13,LSH=14,LFO=15,BAT=16,RUT=17,RFT=18,LUT=19,LFT=20;
const HIPW=.34,UA=.98,FA=.88,GRIP=.36,HOLD=.3,TH=1.46,SH=1.44,SHO=.66,RISE=.05;
const REST=[];REST[PEL]=[0,0,3.25];REST[ABD]=[0,0,3.6];REST[CHE]=[0,0,3.6];REST[HEA]=[0,.03,5.16];
REST[RUA]=[-SHO,0,4.95];REST[RFA]=[-SHO-UA,0,4.95];REST[RHA]=[-SHO-UA-FA,0,4.95];REST[LUA]=[SHO,0,4.95];REST[LFA]=[SHO+UA,0,4.95];REST[LHA]=[SHO+UA+FA,0,4.95];
REST[RTH]=[-HIPW,0,3.12];REST[RSH]=[-HIPW,0,3.12-TH];REST[RFO]=[-HIPW,0,3.12-TH-SH];REST[LTH]=[HIPW,0,3.12];REST[LSH]=[HIPW,0,3.12-TH];REST[LFO]=[HIPW,0,3.12-TH-SH];REST[BAT]=[0,0,0];REST[RUT]=REST[RUA];REST[RFT]=REST[RFA];REST[LUT]=REST[LUA];REST[LFT]=REST[LFA];
/* ---- the delivery. t is seconds from release. Lengths are body feet from the middle of the rubber: [x, toward home, up].
   P hips, hp/hc hip and chest turn (0 faces third base, 90 faces home), u spine line, hy/hz head turn and nod.
   r/l arms: [upper arm, forearm] directions, or {h:[ahead, to his left, up] hand point from the chest, e: elbow side}.
   rf/lf ankles, rk/lk knees point, rt/lt toes. ---- */
const K=[
{t:-1.75,P:[0,.5,3.17],hp:0,hc:4,u:[-.05,0,1],hy:74,r:{h:[.98,-.12,-.2],e:[-.1,-.5,-1]},l:{h:[1.0,.06,-.16],e:[-.1,.5,-1]},rf:[0,.0,.33],lf:[-.04,1.02,.33],rk:[-1,-.1,0],lk:[-1,.1,0],rt:[-1,0,0],lt:[-1,.12,0]},
{t:-1.13,P:[0,.5,3.17],hp:0,hc:4,u:[-.05,0,1],hy:74,r:{h:[.98,-.12,-.2],e:[-.1,-.5,-1]},l:{h:[1.0,.06,-.16],e:[-.1,.5,-1]},rf:[0,0,.33],lf:[-.04,1.02,.33],rk:[-1,-.1,0],lk:[-1,.1,0],rt:[-1,0,0],lt:[-1,.12,0]},
{t:-1.0,P:[0,.3,3.17],hp:-2,hc:2,u:[-.06,-.02,1],hy:76,r:{h:[.96,-.12,-.12],e:[-.1,-.5,-1]},l:{h:[.98,.06,-.08],e:[-.1,.5,-1]},rf:[0,0,.33],lf:[-.12,.82,.62],rk:[-1,-.1,0],lk:[-1,.2,0],rt:[-1,0,0],lt:[-1,.12,-.5]},
{t:-.87,P:[.02,.1,3.17],hp:-8,hc:-3,u:[-.05,-.03,1],hy:80,r:{h:[.94,-.12,-.08],e:[-.1,-.5,-1]},l:{h:[.97,.06,-.04],e:[-.1,.5,-1]},rf:[0,0,.33],lf:[-.55,.62,1.45],rk:[-1,-.1,0],lk:[-1,.35,.6],rt:[-1,0,0],lt:[-1,.1,-.5]},
{t:-.67,P:[.04,.12,3.18],hp:-16,hc:-9,u:[-.03,-.05,1],hy:86,r:{h:[.92,-.12,-.2],e:[-.1,-.5,-1]},l:{h:[.98,.06,-.16],e:[-.1,.5,-1]},rf:[0,0,.33],lf:[-.92,.42,2.0],rk:[-1,-.1,0],lk:[-1,.35,.9],rt:[-1,0,0],lt:[-1,.1,-.45]},
{t:-.57,P:[.03,.34,3.12],hp:-14,hc:-9,u:[-.04,-.05,1],hy:88,r:{h:[.72,-.22,-.66],e:[-.3,-.6,-.8]},l:{h:[.98,.36,-.36],e:[0,.6,-.8]},rf:[0,0,.33],lf:[-.78,.85,1.62],rk:[-1,.0,0],lk:[-1,.45,.7],rt:[-1,0,0],lt:[-1,.15,-.4]},
{t:-.467,P:[.02,.88,2.98],hp:-6,hc:-7,u:[-.05,-.09,1],hy:90,r:[[-.12,-.5,-.86],[-.22,-.25,-.95]],l:[[-.5,.78,-.38],[-.28,.95,.02]],rf:[0,0,.33],lf:[-.55,2.0,.92],rk:[-1,.3,0],lk:[-1,.9,.3],rt:[-1,0,0],lt:[-1,.45,-.2]},
{t:-.333,P:[.03,1.8,2.8],hp:10,hc:-4,u:[-.06,-.13,1],hy:90,r:[[-.05,-.97,-.24],[.05,-.45,-.9]],l:[[-.2,.97,.03],[-.12,.98,.12]],rf:[0,0,.33],lf:[-.3,3.95,.42],rk:[-.9,.6,0],lk:[-.8,1,.2],rt:[-1,.05,0],lt:[-.75,.75,.05]},
{t:-.267,P:[.04,2.4,2.68],hp:28,hc:2,u:[-.05,-.12,1],hy:90,r:[[-.03,-.99,.04],[-.16,-.62,-.3]],l:[[-.06,.98,.1],[-.25,.92,.3]],rf:[0,.02,.36],lf:[-.12,5.1,.1],rk:[-.75,.8,0],lk:[-.5,1,.2],rt:[-.95,.25,-.06],lt:[-.4,.95,.12]},
{t:-.2,P:[.06,3.0,2.56],hp:56,hc:20,u:[-.02,-.06,1],hy:90,r:[[-.3,-.93,.12],[-.32,-.22,.92]],l:[[.12,.93,.05],[-.75,.5,.4]],rf:[0,.1,.46],lf:[-.05,5.7,-.12],rk:[-.45,1,0],lk:[-.25,1,.1],rt:[-.75,.55,-.3],lt:[-.18,1,0]},
{t:-.133,P:[.1,3.5,2.5],hp:84,hc:62,u:[.08,.06,1],hy:90,r:[[-.84,-.5,.16],[.1,-.62,.78]],l:[[.82,.4,-.38],[-.5,.72,.1]],rf:[-.02,.3,.62],lf:[-.05,5.7,-.12],rk:[-.2,1,-.1],lk:[-.12,1,.1],rt:[-.4,.7,-.6],lt:[-.18,1,0]},
{t:-.1,P:[.12,3.74,2.47],hp:92,hc:80,u:[.14,.16,1],hy:90,r:[[-.97,-.16,.2],[.24,-.86,.42]],l:[[.86,.05,-.52],[-.35,.78,.05]],rf:[-.03,.42,.68],lf:[-.05,5.7,-.12],rk:[-.15,1,-.1],lk:[-.08,1,.1],rt:[-.3,.7,-.7],lt:[-.18,1,0]},
{t:-.067,P:[.14,3.95,2.45],hp:97,hc:93,u:[.2,.28,1],hy:90,r:[[-.95,.16,.28],[.2,-.96,.12]],l:[[.8,-.25,-.58],[-.25,.85,.1]],rf:[-.05,.56,.74],lf:[-.05,5.7,-.12],rk:[-.12,1,-.1],lk:[-.05,1,.1],rt:[-.25,.7,-.75],lt:[-.18,1,0]},
{t:-.033,P:[.16,4.13,2.45],hp:100,hc:101,u:[.27,.42,1],hy:90,r:[[-.86,.4,.34],[-.55,-.5,.66]],l:[[.7,-.45,-.58],[-.15,.9,.15]],rf:[-.08,.75,.82],lf:[-.05,5.7,-.12],rk:[-.1,1,-.1],lk:[-.03,1,.1],rt:[-.2,.7,-.8],lt:[-.18,1,0]},
{t:0,P:[.18,4.28,2.46],hp:102,hc:107,u:[.32,.56,1],hy:90,r:[[-.76,.52,.4],[-.72,.5,.46]],l:[[.62,-.55,-.56],[-.1,.92,.2]],rf:[-.12,1.0,.9],lf:[-.05,5.7,-.12],rk:[-.1,1,-.1],lk:[-.02,1,.1],rt:[-.2,.7,-.8],lt:[-.18,1,0]},
{t:.033,P:[.19,4.4,2.48],hp:104,hc:114,u:[.34,.7,1],hy:91,r:[[-.55,.8,.2],[-.05,.92,-.38]],l:[[.55,-.62,-.55],[-.1,.92,.25]],rf:[-.2,1.3,.98],lf:[-.05,5.7,-.12],rk:[-.12,1,-.1],lk:[0,1,.1],rt:[-.2,.65,-.85],lt:[-.18,1,0]},
{t:.067,P:[.2,4.5,2.51],hp:107,hc:122,u:[.34,.82,1],hy:91,r:[[-.12,.95,-.22],[.86,.34,-.42]],l:[[.5,-.66,-.55],[-.12,.92,.3]],rf:[-.34,1.62,1.08],lf:[-.05,5.7,-.12],rk:[-.2,1,-.1],lk:[0,1,.1],rt:[-.2,.6,-.9],lt:[-.18,1,0]},
{t:.133,P:[.2,4.66,2.58],hp:112,hc:132,u:[.32,.98,1],hy:91,r:[[.4,.68,-.62],[.8,-.02,-.6]],l:[[.45,-.68,-.55],[-.15,.88,.4]],rf:[-.72,2.2,1.35],lf:[-.05,5.7,-.12],rk:[-.4,1,-.2],lk:[.02,1,.1],rt:[-.3,.45,-.95],lt:[-.18,1,0]},
{t:.25,P:[.2,4.84,2.7],hp:117,hc:136,u:[.28,1.04,1],hy:91,r:[[.42,.42,-.8],[.5,-.12,-.86]],l:[[.5,-.6,-.6],[-.1,.85,.4]],rf:[-1.7,3.2,2.05],lf:[-.05,5.7,-.12],rk:[-.7,.8,-.5],lk:[.04,1,.1],rt:[-.6,-.2,-.8],lt:[-.18,1,0]},
{t:.4,P:[.18,4.95,2.78],hp:114,hc:130,u:[.22,.92,1],hy:91,r:[[.24,.42,-.88],[.36,.04,-.93]],l:[[.5,-.5,-.7],[-.12,.85,.3]],rf:[-2.1,3.85,2.2],lf:[-.05,5.7,-.12],rk:[-.6,.9,-.6],lk:[.04,1,.1],rt:[-.8,-.1,-.6],lt:[-.18,1,0]},
{t:.6,P:[.05,5.1,2.88],hp:104,hc:116,u:[.12,.55,1],hy:90,r:[[-.12,.35,-.93],[.35,.5,-.8]],l:[[.42,-.2,-.88],[-.2,.85,.2]],rf:[-1.5,4.9,1.0],lf:[-.05,5.7,-.12],rk:[-.3,1,-.2],lk:[.05,1,.1],rt:[-.3,.8,-.5],lt:[-.18,1,0]},
{t:.85,P:[-.4,5.32,2.98],hp:93,hc:97,u:[.03,.2,1],hy:90,r:[[-.35,.2,-.92],[.12,.75,-.6]],l:[[.36,.05,-.93],[-.2,.85,.2]],rf:[-1.02,5.65,-.1],lf:[-.05,5.7,-.12],rk:[-.1,1,0],lk:[.08,1,.1],rt:[-.2,1,0],lt:[-.18,1,0]},
{t:1.2,P:[-.5,5.45,3.03],hp:90,hc:90,u:[0,.1,1],hy:90,r:[[-.35,.1,-.93],[0,.6,-.75]],l:[[.36,.05,-.93],[-.1,.7,.05]],rf:[-1.02,5.65,-.1],lf:[-.05,5.7,-.12],rk:[-.1,1,0],lk:[.08,1,.1],rt:[-.2,1,0],lt:[-.18,1,0]}];
const W3=a=>[a[0],-a[1],a[2]]; // authored "toward home" is -y
const face=d=>[-Math.cos(d*Math.PI/180),-Math.sin(d*Math.PI/180),0];
const frame=(u,f)=>{const U_=nrm(u),l=nrm(V.x(U_,f)),F=V.x(l,U_);return [l[0],-F[0],U_[0],l[1],-F[1],U_[1],l[2],-F[2],U_[2]]}; // columns: his left, back, up
const mv=(m,v)=>[m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[3]*v[0]+m[4]*v[1]+m[5]*v[2],m[6]*v[0]+m[7]*v[1]+m[8]*v[2]];
const mm=(a,b)=>{const o=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return o};
const swing3=(a,b)=>{const v=V.x(a,b),c=V.dot(a,b);if(c<-.9995)return [-1,0,0,0,-1,0,0,0,1];const k=1/(1+c);return [v[0]*v[0]*k+c,v[0]*v[1]*k-v[2],v[0]*v[2]*k+v[1],v[1]*v[0]*k+v[2],v[1]*v[1]*k+c,v[1]*v[2]*k-v[0],v[2]*v[0]*k-v[1],v[2]*v[1]*k+v[0],v[2]*v[2]*k+c]};
const ik=(a,b,l1,l2,pole)=>{const d=V.sub(b,a),D=cl(V.len(d),.2,(l1+l2)*.9995),n=nrm(d),q=nrm(V.sub(pole,V.mul(n,V.dot(pole,n)))),c=cl((l1*l1+D*D-l2*l2)/(2*l1*D),-1,1),m=V.add(a,V.add(V.mul(n,l1*c),V.mul(q,l1*Math.sqrt(1-c*c))));return [nrm(V.sub(m,a)),nrm(V.sub(V.add(a,V.mul(n,D)),m)),m,q]};
const torsoOf=k=>{const u=nrm(W3(k.u)),P=V.add(W3(k.P),[0,0,RISE]),W=V.add(P,V.mul(nrm(lp([0,0,1],u,.45)),.35)),R=frame(u,face(k.hc));return {P,W,R,u,C:V.add(W,V.mul(u,1.35))}};
// turn hand points into arm directions once, so every key speaks the same language
const keys=K.map(k=>{const T=torsoOf(k),arm=(a,s)=>{if(Array.isArray(a))return [nrm(W3(a[0])),nrm(W3(a[1]))];const loc=v=>mv(T.R,[v[1],-v[0],v[2]]),S=V.add(T.C,mv(T.R,[s*SHO,0,0]));return ik(S,V.add(T.C,loc(a.h)),UA,FA+.2,loc(a.e)).slice(0,2)};const r=arm(k.r,-1),l=arm(k.l,1);
  return {t:k.t,v:[...k.P,k.hp,k.hc,...k.u,k.hy,...r[0],...r[1],...l[0],...l[1],...k.rf,...k.lf,...k.rk,...k.lk,...k.rt,...k.lt]}});
const NCH=keys[0].v.length,slopes=(()=>{const n=keys.length,o=keys.map(()=>new Float64Array(NCH));for(let c=0;c<NCH;c++){const d=[],h=[];for(let i=0;i<n-1;i++){h[i]=keys[i+1].t-keys[i].t;d[i]=(keys[i+1].v[c]-keys[i].v[c])/h[i]}for(let i=1;i<n-1;i++){if(d[i-1]*d[i]<=0)continue;const a=2*h[i]+h[i-1],b=h[i]+2*h[i-1];o[i][c]=(a+b)/(a/d[i-1]+b/d[i])}}return o})();
function sample(t){t=cl(t,keys[0].t,keys.at(-1).t);let i=0;while(i<keys.length-2&&t>keys[i+1].t)i++;const a=keys[i],b=keys[i+1],h=b.t-a.t,s=(t-a.t)/h,s2=s*s,s3=s2*s,o=[];for(let c=0;c<NCH;c++)o[c]=a.v[c]*(2*s3-3*s2+1)+slopes[i][c]*h*(s3-2*s2+s)+b.v[c]*(3*s2-2*s3)+slopes[i+1][c]*h*(s3-s2);return o}
/* upper arm turned so the elbow folds in its own plane; a and b are the two arm directions */
function armBones(M,s,U_,F_,H_,UT_,FT_,S,a,b,TR,turn){const R0=mm(swing3(mv(TR,[s,0,0]),a),TR),pb=V.sub(b,V.mul(a,V.dot(a,b))),L=V.len(pb);let ph=0;if(L>.02){const n=nrm(pb),cur=mv(R0,[0,-1,0]);ph=cl(Math.atan2(V.dot(a,V.x(cur,n)),V.dot(cur,n)),-2.5,2.5)*ss(.08,.5,L)}
  const R1=mm(rotAx(a,ph),R0),E=V.add(S,V.mul(a,UA)),R2=mm(swing3(a,b),R1),Wr=V.add(E,V.mul(b,FA)),q=turn(R2);M[U_]=[R1,S];M[UT_]=[mm(rotAx(a,ph*.4),R0),S];M[F_]=[R2,E];M[FT_]=[mm(rotAx(b,q*.5),R2),E];M[H_]=[mm(rotAx(b,q),R2),Wr];return Wr}
/* pose at time t. fix = {turn, move}: how the arm turns and the body shifts so the hand meets his real release point */
function pose(t,fix,br=0){
  const v=sample(t);v[5]+=br*.012;v[2]+=br*.006;const g=(i)=>[v[i],v[i+1],v[i+2]],near=t<0?ss(-.5,0,t):1-ss(0,.7,t)*.75;
  const k={P:g(0),hp:v[3],hc:v[4],u:g(5),hy:v[8]},mvd=V.mul(fix.move,near);
  const T=torsoOf({...k,P:V.add(k.P,mvd)}),M=[];
  const pr=frame(nrm(lp([0,0,1],T.u,.3)),face(k.hp)),mid=frame(nrm(lp([0,0,1],T.u,.62)),face((k.hp+k.hc)/2));
  M[PEL]=[pr,T.P];M[ABD]=[mid,T.W];M[CHE]=[T.R,T.W];
  M[HEA]=[frame(nrm(lp([0,0,1],T.u,.38)),face(k.hy)),V.add(T.W,mv(T.R,V.sub(REST[HEA],REST[CHE])))];
  const aim=near*(t<0?ss(-.1,0,t):1-ss(0,.1,t)),tr=mm(rotAx([0,1,0],fix.turn[0]*aim),rotAx([0,0,1],fix.turn[1]*aim));
  const arm=(s,U_,F_,H_,UT_,FT_,a,b,tw)=>armBones(M,s,U_,F_,H_,UT_,FT_,V.add(T.C,mv(T.R,[s*SHO,0,0])),a,b,T.R,R=>tw(b,R));
  let ra=nrm(g(9)),rb=nrm(g(12));if(aim>0){ra=nrm(mv(tr,ra));rb=nrm(mv(tr,rb))}
  // palm turns to face the plate as he lets go
  const palm=want=>(b,R)=>{const cur=mv(R,[0,-1,0]),q=nrm(V.sub(want,V.mul(b,V.dot(want,b)))),s=V.dot(b,V.x(cur,q)),c=V.dot(cur,q);return Math.atan2(s,c)};
  arm(-1,RUA,RFA,RHA,RUT,RFT,ra,rb,palm(t<-.62?[0,-.9,-.2]:t>.03?[.5,.4,-.6]:lp([0,.9,-.2],[0,-1,-.1],ss(-.12,-.01,t))));
  arm(1,LUA,LFA,LHA,LUT,LFT,nrm(g(15)),nrm(g(18)),palm(t<-.62?[0,.8,0]:nrm(lp([-.2,-.8,-.3],[-1,.1,.2],ss(-.35,-.1,t)))));
  const legs=(s,T_,S_,F_,f,pk,to,w)=>{const H=V.add(T.P,mv(pr,[s*HIPW,0,-.13])),A=W3(V.add(f,[fix.move[0]*w,fix.move[1]*w,-fix.move[1]*w/12])),q=ik(H,A,TH,SH,W3(pk)),A2=V.add(q[2],V.mul(q[1],SH));M[T_]=[frame(V.mul(q[0],-1),q[3]),H];M[S_]=[frame(V.mul(q[1],-1),q[3]),q[2]];const tn=nrm(W3(to)),up=Math.abs(tn[2])>.95?[0,1,0]:[0,0,1],sd=nrm(V.x(up,tn));M[F_]=[frame(V.x(tn,sd),tn),A2]};
  legs(-1,RTH,RSH,RFO,g(21),g(27),g(33),ss(-.25,.45,t));legs(1,LTH,LSH,LFO,g(24),g(30),g(36),ss(-.57,-.2,t));
  const hd=M[RHA],ball=V.add(hd[1],mv(hd[0],[-GRIP,-.14,0]));
  return {M,ball,t};
}
const rotAx=([x,y,z],a)=>{const c=Math.cos(a),s=Math.sin(a),t=1-c;return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c]};
const RUB=[0,60.5,.83];
/* world point -> body feet on the rubber, right-handed */
function fitTo(rel,thr,ht){const s=ht/74,m=thr==='R'?1:-1,goal=[rel[0]*m/s,(RUB[1]-rel[1])/s,(rel[2]-RUB[2])/s],G=W3(goal);let fix={turn:[0,0],move:[0,0,0]};
  for(let i=0;i<14;i++){let p=pose(0,fix);const S=p.M[RUA][1],a=V.sub(p.ball,S),b=V.sub(G,S),el=v=>Math.atan2(v[2],-v[0]),az=v=>Math.atan2(-v[1],-v[0]);
    fix.turn=[cl(fix.turn[0]+(el(b)-el(a))*.5,-.5,.5),cl(fix.turn[1]+(az(b)-az(a))*.5,-.3,.3)];p=pose(0,fix);const e=V.sub(G,p.ball);fix.move=V.add(fix.move,[e[0]*.8,-e[1]*.8,e[2]*.8])}
  return {fix,s,m,miss:V.len(V.sub(G,pose(0,fix).ball))*s}}
/* ---- drawing with WebGL into its own small picture, same camera as the park ---- */
let gl=null,cvs,ok=null,sets=null,P0={},smap=null;const Arm3D_info={};
const SKIN=`attribute vec3 p;attribute vec4 b;attribute vec4 w;uniform vec4 B[63];uniform vec3 root;uniform vec2 sc;uniform vec2 hd;
vec3 tr(float i,vec4 q){int k=int(i+.5)*3;return vec3(dot(B[k],q),dot(B[k+1],q),dot(B[k+2],q));}
vec3 bl(vec4 q){return tr(b.x,q)*w.x+tr(b.y,q)*w.y+tr(b.z,q)*w.z+tr(b.w,q)*w.w;}
vec3 turn(vec3 a){a.x*=sc.y;a.xy=vec2(a.x*hd.x-a.y*hd.y,a.x*hd.y+a.y*hd.x);return a;}
vec3 place(){return turn(bl(vec4(p*.0002,1.))*sc.x)+root;}
uniform vec4 cs;uniform vec4 pj;uniform vec3 eye;uniform vec2 cen;
vec4 view(vec3 a){vec3 d=a-eye;float f=d.x*cs.x+d.y*cs.y;vec3 e=vec3(d.x*cs.y-d.y*cs.x,f*cs.w+d.z*cs.z,-f*cs.z+d.z*cs.w);return vec4(cen.x*e.y+pj.x*e.x,cen.y*e.y+pj.y*e.z,(e.y-pj.z)/pj.w*e.y,e.y);}
uniform vec3 sx;uniform vec3 sy;uniform vec3 sun;uniform vec4 sm;
vec3 sh(vec3 a){a-=sm.xyz;return vec3(dot(a,sx),dot(a,sy),-dot(a,sun))/sm.w;}
`;
const VS=SKIN+`attribute vec3 n;attribute float c;attribute float o;varying vec3 N;varying vec3 R;varying vec3 RN;varying float C;varying float O;varying vec3 E;varying vec3 S;
void main(){vec3 a=place();N=turn(normalize(bl(vec4(n,0.))));R=p*.0002;RN=n;C=c;O=o;E=eye-a;S=sh(a+normalize(N)*.035)*.5+.5;gl_Position=view(a);}`;
const VD=SKIN+`varying float D;void main(){vec3 q=sh(place());D=q.z*.5+.5;gl_Position=vec4(q,1.);}`;
const FD=`precision highp float;varying float D;void main(){vec4 e=fract(vec4(1.,255.,65025.,16581375.)*D);e-=e.yzww*vec4(1./255.,1./255.,1./255.,0.);gl_FragColor=e;}`;
const VG=SKIN+`uniform vec4 plane;void main(){vec3 a=place();a-=sun*max(0.,dot(plane.xyz,a)-plane.w)/dot(plane.xyz,sun);gl_Position=view(a);}`;
const FG=`precision mediump float;uniform float dark;void main(){gl_FragColor=vec4(.10,.055,.03,1.)*dark;}`;
const FS=`precision highp float;varying vec3 N;varying vec3 R;varying vec3 RN;varying float C;varying float O;varying vec3 E;varying vec3 S;
uniform vec3 col[4];uniform vec3 sun;uniform sampler2D map;uniform sampler2D tag;uniform float px;uniform float mir;uniform float pin;uniform float named;
float un(vec4 v){return dot(v,vec4(1.,1./255.,1./65025.,1./16581375.));}
float hash(vec3 q){return fract(sin(dot(q,vec3(12.9898,78.233,37.719)))*43758.5453);}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 lin(vec3 c){return c*c*(c*.305+.682)+c*.0125;}
float band(float x,float w){float a=1.1/px;return 1.-smoothstep(w-a,w+a,abs(x));}
void main(){
 vec3 n=normalize(N),e=normalize(E);if(dot(n,e)<-.25)n=-n;float m=floor(C+.5),rough=.85,spec=.03,skin=0.,cloth=0.,env=0.,d=clamp((px-22.)/60.,0.,1.);vec3 b,club=lin(col[2]);vec2 u;
 if(m<1.5){ // jersey and trousers
  cloth=1.;b=lin(m<.5?col[0]:col[1]);float ax=abs(R.x);
  if(pin>.5){float s=m<.5&&ax<.72?R.x*8.:m<.5?R.z*8.:R.z<2.95?atan(R.y+.02,ax-.34)*2.864:atan(R.y+.13,R.x)*4.297;b=mix(b,club,.72*band((fract(s+.5)-.5)/8.,.0042)*clamp(px/70.,.2,1.));}
  if(m<.5){
   if(RN.y<-.1&&ax<.5){float pl=band(ax-.05,.006);b=mix(b,club,.85*pl);b*=1.-.25*band(R.x-.012*0.,.004);if(ax<.03){float z=mod(R.z-3.72,.235)-.12;float q=length(vec2(R.x,z));b=mix(b,vec3(.62,.6,.55),(1.-smoothstep(.02,.02+1.2/px,q)));}}
   b=mix(b,club,.95*smoothstep(1.155-.6/px,1.155+.6/px,ax)*(1.-smoothstep(1.2,1.2+1.2/px,ax)));
   if(named>.5&&dot(normalize(N),e)>0.&&RN.y>.12&&ax<.375&&R.z>3.78&&R.z<4.92){u=vec2(.5-R.x*mir/.76,(R.z-3.78)/1.14);float k=texture2D(tag,u).r;b=mix(b,club,k);cloth=1.-.5*k;}
  }else{float s=band(R.y+.10-.05*(R.z-2.4),.02)*step(.2,ax*step(.0,RN.x*R.x))*step(1.42,R.z);b=mix(b,club,.95*s);}
 }else if(m<2.5||m>17.5&&m<18.5){skin=1.;b=vec3(.46,.235,.135);if(R.z>5.2&&abs(R.x)<.5){float bd=smoothstep(.03,-.05,R.z-(5.51+.42*clamp(abs(R.x)-.09,0.,1.)))*smoothstep(5.29,5.36,R.z)*smoothstep(-.10,-.20,R.y);b=mix(b,vec3(.14,.09,.065),bd*(.34+.14*noise(R*150.)*d));}b*=.93+.14*noise(R*34.);if(m>17.)b=mix(b,vec3(.10,.065,.05),.38+.12*noise(R*150.)*d);rough=.48;spec=.035;}
 else if(m<3.5){b=vec3(.30,.115,.035)*(.75+.5*noise(R*26.));rough=.42;spec=.05;}
 else if(m<4.5){b=club;rough=.8;cloth=.7;}
 else if(m<5.5){b=vec3(.018,.018,.021);rough=.34;spec=.05;}
 else if(m<6.5){b=vec3(.34,.12,.09);rough=.4;spec=.04;}
 else if(m<7.5){b=club*.92;cloth=.8;b*=.88+.12*sin(R.z*260.)*d+.0;}
 else if(m<8.5){b=vec3(.84,.83,.79);rough=.5;}
 else if(m<9.5){ // the bat: maple with a long, fine grain under a clear coat; a wrapped grip with a clean edge; one thin ring in the club's colour
  float an=atan(R.y,R.x),lg=noise(vec3(R.xy*44.+noise(vec3(R.z*1.1,R.xy*5.))*2.2,R.z*.9)),fi=noise(vec3(R.xy*190.,R.z*2.6)),dk=smoothstep(.56,.86,lg);
  b=mix(vec3(.56,.31,.125),vec3(.37,.175,.062),dk*.62)*(.93+.12*fi*d);rough=.21;spec=.045;env=.42;
  float w1=1.1/px,ring=smoothstep(1.105-w1,1.105+w1,R.z)*(1.-smoothstep(1.155-w1,1.155+w1,R.z)),tape=1.-smoothstep(.985-w1,.985+w1,R.z);tape*=smoothstep(.125-w1,.125+w1,R.z);b=mix(b,club*.8,ring);
  float wr=fract(R.z*9.5+an/6.2832),sm_=smoothstep(.0,.10,wr)*smoothstep(1.,.86,wr);b=mix(b,vec3(.024,.023,.024)*(.55+.6*sm_),tape);rough=mix(rough,.72,tape);env*=1.-tape;spec=mix(spec,.03,tape);}
 else if(m<10.5){float k=step(.16,noise(vec3(R.xz*3.,2.)));b=mix(club,vec3(.80,.79,.77),RN.y>.1?.0:.85*k);rough=.6;}
 else if(m<11.5){b=club;rough=.15;spec=.045;env=.6;}
 else if(m<12.5){b=vec3(.032,.02,.014)*(.7+.6*noise(R*vec3(90.,90.,22.)));rough=.5;spec=.04;}
 else if(m<13.5){b=vec3(.74,.72,.68);rough=.12;spec=.05;}
 else if(m<14.5){b=vec3(.035,.018,.01);rough=.08;spec=.06;}
 else if(m<15.5){b=vec3(.74,.74,.72);rough=.5;}
 else if(m<16.5){b=vec3(.24,.085,.025);rough=.5;}
 else if(m>19.5&&m<20.5){ // cleat upper: textured body, smooth toe guard, club heel panel, open lace row
  float t=(.225-R.y)/.96,u=abs(R.x)-.355,toe=smoothstep(-.006,.006,t-(.80-.10*clamp((R.z-.05)/.12,0.,1.))),heel=smoothstep(.006,-.006,t-(.17+.35*clamp(.2-R.z,0.,.2))),row=step(.33,t)*step(t,.63)*smoothstep(.05,.044,abs(u));
  b=mix(vec3(.026,.026,.03),vec3(.016,.016,.018),toe);b*=.86+.28*noise(R*vec3(120.,120.,120.))*(1.-toe);b=mix(b,club*.8,heel);b=mix(b,vec3(.012),row);rough=mix(.62,.3,toe);spec=.035;}
 else if(m>20.5&&m<21.5){b=vec3(.03,.03,.034);rough=.85;cloth=.6;}
 else if(m>21.5&&m<22.5){b=vec3(.022,.022,.024);rough=.6;}
 else {b=vec3(.55,.55,.53);rough=.22;spec=.4;}
 // woven cloth: tiny bumps, only when close enough to see
 if(cloth>0.&&d>0.){vec3 q=R*150.;float h=noise(q);vec3 g=vec3(noise(q+vec3(1.,0.,0.))-h,noise(q+vec3(0.,1.,0.))-h,noise(q+vec3(0.,0.,1.))-h);n=normalize(n+g*.16*d*cloth);b*=1.-.10*d*cloth*(1.-h);}
 if(skin>0.&&d>0.){vec3 q=R*70.;float h=noise(q);n=normalize(n+vec3(noise(q+vec3(1.,0.,0.))-h,noise(q+vec3(0.,1.,0.))-h,noise(q+vec3(0.,0.,1.))-h)*.10*d);}
 // sun, with his own shadow
 float nl=dot(n,sun),bias=.002+.004*(1.-clamp(nl,0.,1.)),lit=0.;for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec2 k=(vec2(float(i),float(j))-1.)*.0011;lit+=step(S.z-bias,un(texture2D(map,S.xy+k)));}lit/=9.;if(S.x<0.||S.x>1.||S.y<0.||S.y>1.)lit=1.;
 float ao=mix(1.,O,.92),dif=max(nl,0.)*lit;vec3 sunC=vec3(3.0,2.82,2.5),sky=vec3(.60,.74,1.02),gr=vec3(.52,.36,.25);
 vec3 amb=mix(gr,sky,smoothstep(-.8,.9,n.z))*.78*ao;vec3 k=vec3(dif);
 if(skin>.5){float wr=clamp((nl+.35)/1.35,0.,1.);k=mix(vec3(dif),vec3(wr,wr*.55+dif*.45,dif)*mix(lit,1.,.12),vec3(.55,.4,.25));}
 vec3 c=b*(amb+sunC*k*.92*mix(1.,ao,.35));
 float nv=max(dot(n,e),0.);vec3 h=normalize(sun+e);float nh=max(dot(n,h),0.),a2=rough*rough;a2*=a2;float den=nh*nh*(a2-1.)+1.,D=a2/(3.1416*den*den),F=spec+(1.-spec)*pow(1.-max(dot(e,h),0.),5.);
 c+=sunC*min(D*F*.25/max(.12,nv),6.)*max(nl,0.)*lit;
 vec3 r=reflect(-e,n);float fr=spec+(1.-spec)*pow(1.-nv,5.);vec3 rf=mix(gr*.55,mix(vec3(1.15,1.2,1.25),sky*.85,smoothstep(.0,.7,r.z)),smoothstep(-.12,.10,r.z));c+=rf*fr*(env+.16)*ao;
 c+=cloth*b*pow(1.-nv,3.)*.35*sky*ao;
 c*=.62;c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);gl_FragColor=vec4(pow(c,vec3(1./2.2)),1.);}`;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
/* unpack the figure once; the browser does the unzipping */
let raw=null,loading=null;const warm=()=>loading||=(async()=>{const z=await fetch(CS.figure);if(!z.ok)throw Error('figure '+z.status);raw=await new Response(z.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();if(ok===null)start();window.__fig&&window.__fig()})().catch(e=>{console.error('[Arm3D]',e);ok=false});
/* the bat, turned like one on a lathe: 34 inches, a rolled knob, a thin handle, a long taper, and a rounded end with a cup cut in it. [inches from the knob, radius in inches] */
const TURN=[[0,.02],[.02,.5],[.12,.78],[.3,.93],[.5,.98],[.7,.93],[.9,.78],[1.15,.6],[1.5,.52],[3,.48],[6,.47],[9,.49],[11,.54],[13,.62],[15,.73],[17,.86],[19,.99],[21,1.11],[23,1.2],[25,1.26],[27,1.29],[29,1.3],[31,1.3],[32,1.29],[32.6,1.26],[33.1,1.19],[33.5,1.08],[33.8,.94],[33.96,.8],[34,.68],[33.94,.6],[33.7,.52],[33.4,.4],[33.2,.22],[33.14,.02]];
function turnBat(){const m=36,P=[];for(let i=0;i<TURN.length-1;i++){const a=TURN[Math.max(0,i-1)],b=TURN[i],c=TURN[i+1],d=TURN[Math.min(TURN.length-1,i+2)],n=Math.abs(c[0]-b[0])>1.5?4:2;for(let k=0;k<n;k++){const t=k/n,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t*t+(3*b[j]-a[j]-3*c[j]+d[j])*t*t*t);P.push(n===4?[mix(b[0],c[0],t),mix(b[1],c[1],t)]:[f(0),Math.max(.02,f(1))])}}P.push(TURN[TURN.length-1]);
  const V_=P.length*m,buf=new ArrayBuffer(V_*20),dv=new DataView(buf),I=[];P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],dz=b[0]-a[0],dr=b[1]-a[1],l=Math.hypot(dz,dr)||1,nr=dz/l,nz=-dr/l,cup=i>P.length-12&&p[0]<33.98&&P[i-1][0]>p[0];for(let j=0;j<m;j++){const w=j/m*TAU,o=(i*m+j)*20,x=Math.cos(w),y=Math.sin(w);[x*p[1]/12,y*p[1]/12,p[0]/12].forEach((q,k)=>dv.setInt16(o+k*2,Math.round(q*5000),true));dv.setUint16(o+6,cup?26000:65535,true);[x*nr,y*nr,nz].forEach((q,k)=>dv.setInt8(o+8+k,Math.round(q*127)));dv.setUint8(o+11,9);dv.setUint8(o+12,BAT);dv.setUint8(o+16,255);if(i<P.length-1){const A=i*m+j,B=i*m+(j+1)%m;I.push(A,B,A+m,B,B+m,A+m)}}});
  const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,buf,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(I),gl.STATIC_DRAW);sets.bat={vb,ib,n:I.length};Arm3D_info.bat=I.length/3}
function start(){try{ok=init()}catch(e){console.error('[Arm3D]',e);ok=false}}
function program(vs,fs){const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o},p=gl.createProgram();gl.attachShader(p,mk(gl.VERTEX_SHADER,vs));gl.attachShader(p,mk(gl.FRAGMENT_SHADER,fs));['p','b','w','n','c','o'].forEach((a,i)=>gl.bindAttribLocation(p,i,a));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(let i=0,n=gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i<n;i++){const q=gl.getActiveUniform(p,i).name;u[q.replace('[0]','')]=gl.getUniformLocation(p,q)}return {p,u}}
const SM=1024;
function init(){
  cvs=cvs||document.createElement('canvas');if(!gl){cvs.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false});cvs.addEventListener('webglcontextrestored',()=>{gl=null;ok=null;if(raw)start()});gl=cvs.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true})}if(!gl)return false;
  P0={main:program(VS,FS),depth:program(VD,FD),ground:program(VG,FG)};
  const n=new DataView(raw).getUint32(0,true),hdr=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,4,n)));let at=4+n+((4-n%4)%4);sets={};
  for(const [name,v,i] of hdr){const vb=gl.createBuffer(),ib=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(raw,at,v*20),gl.STATIC_DRAW);at+=v*20;gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint8Array(raw,at,i*2),gl.STATIC_DRAW);at+=i*2+(i%2?2:0);sets[name]={vb,ib,n:i};Arm3D_info[name]=i/3}
  turnBat();
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,SM,SM,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const rb=gl.createRenderbuffer(),fb=gl.createFramebuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,SM,SM);gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);gl.bindFramebuffer(gl.FRAMEBUFFER,null);smap={tex,fb};tags={};
  gl.enable(gl.DEPTH_TEST);return true;
}
/* name and number for his back, drawn once per player */
let tags={};
function tagOf(name,no){const k=name+'|'+no;if(tags[k])return tags[k];const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,512,512);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';const T=String(name||'').toUpperCase();let s=84;const F=q=>`900 ${q}px "Red Hat Display",sans-serif`;x.font=F(s);const w=x.measureText(T).width;if(w>490)s*=490/w;x.font=F(s);const n=T.length,wd=x.measureText(T).width;let at=-wd/2;for(const ch of T){const q=x.measureText(ch).width,mx=at+q/2;x.save();x.translate(256+mx,62+mx*mx/2600);x.rotate(mx/1300);x.fillText(ch,0,0);x.restore();at+=q}if(no){x.font=F(330);x.fillText(String(no),256,318)}
  const t=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,t);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);const e=Object.keys(tags);if(e.length>24){gl.deleteTexture(tags[e[0]]);delete tags[e[0]]}return tags[k]=t}
const SUN=nrm([-.50,-.56,.80]),SX=nrm(V.x([0,0,1],SUN)),SY=V.x(SUN,SX);
function bind(o){gl.bindBuffer(gl.ARRAY_BUFFER,o.vb);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,o.ib);const A=[[0,3,gl.SHORT,false,0],[1,4,gl.UNSIGNED_BYTE,false,12],[2,4,gl.UNSIGNED_BYTE,true,16],[3,3,gl.BYTE,true,8],[4,1,gl.UNSIGNED_BYTE,false,11],[5,1,gl.UNSIGNED_SHORT,true,6]];for(const [l,n,t,z,at] of A){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,n,t,z,20,at)}gl.drawElements(gl.TRIANGLES,o.n,gl.UNSIGNED_SHORT,0)}
/* one figure: f {M, root, s size, m mirror, yaw, mid centre and half reach in park feet, plane the ground, sets, col, shirt, pants, pin, name, no} */
function figure(g,c,f,dpr,W,H){
  if(ok===null){warm();return true}if(!ok)return false;
  const q=proj(c,f.mid);if(!q||q[2]<(f.near||6))return true;
  const k=c.f/q[2],pl=f.plane,gz=pl[3]-pl[1]*f.mid[1],drop=(f.mid[2]*2-gz)/SUN[2]*.62,far=proj(c,[f.mid[0]-SUN[0]*drop,f.mid[1]-SUN[1]*drop,gz])||q,half=f.half*k,h2=c.f/far[2]*3.4;
  const x0=Math.max(0,Math.floor(Math.min(q[0]-half,far[0]-h2))),y0=Math.max(0,Math.floor(Math.min(q[1]-half,far[1]-h2*.6))),x1=Math.min(W,Math.ceil(Math.max(q[0]+half,far[0]+h2))),y1=Math.min(H,Math.ceil(Math.max(q[1]+half,far[1]+h2*.6))),w=x1-x0,h=y1-y0;if(w<4||h<4)return true;
  const ss_=Math.min(3,dpr*(k*dpr<60?2:k*dpr<110?1.25:1)),pw=Math.min(2400,Math.round(w*ss_)),ph=Math.min(2400,Math.round(h*ss_));if(cvs.width<pw||cvs.height<ph){cvs.width=Math.max(cvs.width,pw);cvs.height=Math.max(cvs.height,ph)}
  const B=new Float32Array(252);f.M.forEach(([R,O],i)=>{const m=mv(R,REST[i]);for(let a=0;a<3;a++)B.set([R[a*3],R[a*3+1],R[a*3+2],O[a]-m[a]],i*12+a*4)});
  const cx=c.cx-x0,cy=c.cy-y0,far_=k*dpr<75,draws=f.sets.map(n=>far_&&sets[n+'L']||sets[n]),use=P=>{const u=P.u;gl.useProgram(P.p);gl.uniform4fv(u.B,B);gl.uniform3fv(u.root,f.root);gl.uniform2f(u.sc,f.s,f.m);gl.uniform2f(u.hd,Math.cos(f.yaw||0),Math.sin(f.yaw||0));if(u.cs){gl.uniform4f(u.cs,Math.sin(c.yaw),Math.cos(c.yaw),Math.sin(c.pitch),Math.cos(c.pitch));gl.uniform3f(u.eye,c.x,c.y,c.z);gl.uniform2f(u.cen,2*cx/w-1,1-2*cy/h);gl.uniform4f(u.pj,2*c.f/w,2*c.f/h,q[2],16)}if(u.sun)gl.uniform3fv(u.sun,SUN);if(u.sx){gl.uniform3fv(u.sx,SX);gl.uniform3fv(u.sy,SY);gl.uniform4f(u.sm,...f.mid,f.half*.86)}return u};
  gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER,smap.fb);gl.viewport(0,0,SM,SM);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);use(P0.depth);draws.forEach(bind);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,cvs.height-ph,pw,ph);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  let u=use(P0.ground);gl.disable(gl.DEPTH_TEST);gl.uniform4fv(u.plane,pl);gl.uniform1f(u.dark,.46);draws.forEach(bind);gl.enable(gl.DEPTH_TEST);
  const tg=f.name||f.no?tagOf(f.name,f.no):null;u=use(P0.main);gl.uniform3fv(u.col,new Float32Array([...hex(f.shirt),...hex(f.pants),...hex(f.col),0,0,0]));gl.uniform1f(u.px,k*ss_);gl.uniform1f(u.mir,f.m);gl.uniform1f(u.pin,f.pin||0);gl.uniform1f(u.named,tg?1:0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,smap.tex);gl.uniform1i(u.map,0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tg||smap.tex);gl.uniform1i(u.tag,1);gl.activeTexture(gl.TEXTURE0);
  draws.forEach(bind);g.drawImage(cvs,0,0,pw,ph,x0,y0,w,h);return true;
}
const kit=o=>({col:o.col,shirt:o.home?'#F7F5F0':'#BDBCBB',pants:o.home?'#F4F1EA':'#BAB9B8',pin:o.pin?1:0,name:o.name,no:o.no});
/* the pitcher. c camera, who {thr, ht, col, fit, name, no}, t seconds from release. Returns the ball's place in the hand, in park feet. */
/* no 3D: the same bones as a flat figure. at() turns a body point into a park point */
const GHOST=[[LTH,LSH,.3],[LSH,LFO,.24],[RTH,RSH,.3],[RSH,RFO,.24],[LUA,LFA,.23],[LFA,LHA,.19],[RUA,RFA,.23],[RFA,RHA,.19]];
function ghost(g,c,M,at,o){const P=i=>proj(c,at(M[i][1])),px=q=>c.f/q[2],a=P(PEL);if(!a)return;g.save();g.lineCap='round';g.lineJoin='round';const f=[LFO,RFO].map(P);for(const q of f)if(q){const s=proj(c,at([M[LFO][1][0],M[LFO][1][1],0]));if(s){g.fillStyle='rgba(12,14,24,.34)';g.beginPath();g.ellipse(q[0],q[1]+px(q)*.18,px(q)*.75,px(q)*.13,0,0,TAU);g.fill()}}
  const seg=(p,q,w,col)=>{if(!p||!q)return;g.strokeStyle=col;g.lineWidth=Math.max(1.5,w*2*px(p));g.beginPath();g.moveTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.stroke()},L=(n)=>GHOST.slice(...n).forEach(([p,q,w])=>seg(P(p),P(q),w,n[0]?o.shirt:o.pants)),add=(i,v)=>proj(c,at(V.add(M[i][1],mv(M[i][0],v))));
  L([0,4]);seg(add(CHE,[0,0,1.05]),a,.56,o.shirt);seg(add(CHE,[-.45,0,1.2]),add(CHE,[.45,0,1.2]),.26,o.shirt);L([4,8]);const h=add(HEA,[0,-.04,.42]);if(h){g.fillStyle='#A9785A';g.beginPath();g.arc(h[0],h[1],px(h)*.36,0,TAU);g.fill();const k=add(HEA,[0,-.04,.6]);g.fillStyle=o.col;g.beginPath();g.ellipse(k[0],k[1],px(k)*.4,px(k)*.3,0,0,TAU);g.fill()}
  if(M[BAT]){const R=M[BAT][0],O=M[BAT][1],b=k=>proj(c,at(V.add(O,V.mul([R[2],R[5],R[8]],k))));seg(b(0),b(1.4),.05,'#B98A55');seg(b(1.4),b(2.75),.1,'#C99A63')}g.restore()}
function draw(g,c,who,t,dpr,W,H,br=0){
  const F=who.fit,ps=pose(t,F.fix,br),toW=p=>[RUB[0]+p[0]*F.s*F.m,RUB[1]+p[1]*F.s,RUB[2]+p[2]*F.s],ball=toW(ps.ball),mid=toW([0,-2.6,3.1]);if(ok===false){ghost(g,c,ps.M,toW,kit(who));return {ball,ok:true}}
  return {ball,ok:figure(g,c,{M:ps.M,root:RUB,s:F.s,m:F.m,mid,half:5.4*F.s,near:8,plane:[0,-1/12,1,.83-60.5/12-.02],sets:t<=0?['body','arms','head','cap','pit','rball','ball']:['body','arms','head','cap','pit','rball'],...kit(who)},dpr,W,H)};
}
const shade=(g,s,r,a=.22)=>{g.fillStyle=`rgba(70,40,20,${a})`;g.beginPath();g.ellipse(s[0],s[1],r,Math.max(2,r*.14),0,0,TAU);g.fill()};
/* ---- hitters and runners. Body feet: x to his left, y the way he faces, z up. Keys are flat lists so any two poses can be mixed ---- */
const flatK=k=>[...k.P,k.hp,k.hc,...k.u,k.hy,...k.rh,...k.re,...k.lh,...k.le,...k.rf,...k.lf,...k.rk,...k.lk,...k.rt,...k.lt];
const mixK=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function track(ks){const n=ks.length,m=ks[0].v.length,sl=ks.map(()=>new Float64Array(m));for(let c=0;c<m;c++){const d=[],h=[];for(let i=0;i<n-1;i++){h[i]=ks[i+1].t-ks[i].t;d[i]=(ks[i+1].v[c]-ks[i].v[c])/h[i]}for(let i=1;i<n-1;i++)if(d[i-1]*d[i]>0){const a=2*h[i]+h[i-1],b=h[i]+2*h[i-1];sl[i][c]=(a+b)/(a/d[i-1]+b/d[i])}}
  return t=>{t=cl(t,ks[0].t,ks[n-1].t);let i=0;while(i<n-2&&t>ks[i+1].t)i++;const a=ks[i],b=ks[i+1],h=b.t-a.t,s=(t-a.t)/h,s2=s*s,s3=s2*s,o=[];for(let c=0;c<m;c++)o[c]=a.v[c]*(2*s3-3*s2+1)+sl[i][c]*h*(s3-2*s2+s)+b.v[c]*(3*s2-2*s3)+sl[i+1][c]*h*(s3-s2);return o}}
/* bones from a flat pose. bat = {H hands, D direction} in body feet, or null for free hands */
function bones(v,bat){
  const G=i=>[v[i],v[i+1],v[i+2]],T=torsoOf({P:G(0),hc:v[4],u:G(5)}),M=[],pr=frame(nrm(lp([0,0,1],T.u,.55)),face(v[3])),mid=frame(nrm(lp([0,0,1],T.u,.8)),face((v[3]+v[4])/2)),loc=q=>mv(T.R,[q[1],-q[0],q[2]]);
  M[PEL]=[pr,T.P];M[ABD]=[mid,T.W];M[CHE]=[T.R,T.W];M[HEA]=[frame(nrm(V.add(lp([0,0,1],T.u,.38),V.mul(face(v[8]),v[45]||0))),face(v[8])),V.add(T.W,mv(T.R,V.sub(REST[HEA],REST[CHE])))];
  const Sh=s=>V.add(T.C,mv(T.R,[s*SHO,0,0])),REACH=(UA+FA+HOLD)*.985;let B=null;
  if(bat){let H=W3(bat.H);const D=nrm(W3(bat.D)),lo=.2,hi=.56;for(let i=0;i<12;i++)for(const [s,o] of [[1,lo-.38],[-1,hi-.38]]){const p=V.add(H,V.mul(D,o)),d=V.sub(p,Sh(s)),L=V.len(d);if(L>REACH)H=V.sub(H,V.mul(d,(L-REACH)/L))}
    const D2=bat.aim?nrm(lp(D,nrm(V.sub(W3(bat.aim),H)),bat.w)):D;B={H,D:D2,knob:V.sub(H,V.mul(D2,.38)),l:V.add(H,V.mul(D2,lo-.38)),r:V.add(H,V.mul(D2,hi-.38))}}
  const arm=(s,U_,F_,H_,UT_,FT_,h,e)=>{const S=Sh(s),goal=B?(s>0?B.l:B.r):V.add(T.C,loc(h)),q=ik(S,goal,UA,FA+(B?HOLD:.2),loc(e)),a=q[0],b=q[1];armBones(M,s,U_,F_,H_,UT_,FT_,S,a,b,T.R,R2=>{const cur=mv(R2,[0,0,1]),want=B?B.D:nrm(V.add(loc([.5,0,1]),[0,0,.2])),p=V.sub(want,V.mul(b,V.dot(want,b)));if(V.len(p)<.05)return 0;const n=nrm(p);return Math.atan2(V.dot(b,V.x(cur,n)),V.dot(cur,n))})};
  arm(-1,RUA,RFA,RHA,RUT,RFT,G(9),G(12));arm(1,LUA,LFA,LHA,LUT,LFT,G(15),G(18));
  const legs=(s,T_,S_,F_,f,pk,to)=>{const H=V.add(T.P,mv(pr,[s*HIPW,0,-.13])),q=ik(H,W3(f),TH,SH,W3(pk)),A2=V.add(q[2],V.mul(q[1],SH));M[T_]=[frame(V.mul(q[0],-1),q[3]),H];M[S_]=[frame(V.mul(q[1],-1),q[3]),q[2]];const tn=nrm(W3(to)),up=Math.abs(tn[2])>.95?[0,1,0]:[0,0,1],sd=nrm(V.x(up,tn));M[F_]=[frame(V.x(tn,sd),tn),A2]};
  legs(-1,RTH,RSH,RFO,G(21),G(27),G(33));legs(1,LTH,LSH,LFO,G(24),G(30),G(36));
  if(B)M[BAT]=[frame(B.D,Math.abs(B.D[2])>.95?[1,0,0]:[0,0,-1]),B.knob];return M}
/* ---- the swing, seconds from contact. Joint positions measured frame by frame from a slow-motion console-game swing seen side-on, depth from the same action seen from behind.
   x to the pitcher, y to the plate. H hands, D where the bat points, re/le which way the elbows point from the chest [ahead, to his left, up], n how far the head tips down ---- */
const HK=[
{t:-1,   P:[-.62,-.12,2.93],hp:86,hc:80, u:[-.02,.2,1],  hy:158,n:.05,H:[-1.36,.5,4.72], D:[-.12,-.42,1],  re:[-.5,-.9,-.35],le:[.3,.6,-1],  rf:[-1.55,-.05,.33],lf:[.62,.06,.33], rk:[-.12,1,0], lk:[.12,1,0],  rt:[-.05,1,0],  lt:[.22,1,0]},
{t:-.78, P:[-.8,-.13,2.9],  hp:80,hc:72, u:[-.03,.21,1], hy:160,n:.05,H:[-1.6,.48,4.55], D:[-.02,-.36,1], re:[-.5,-.9,-.35],le:[.35,.5,-1], rf:[-1.55,-.05,.33],lf:[.42,.16,.72], rk:[-.1,1,0],  lk:[.02,1,.15], rt:[-.05,1,0],  lt:[.12,1,-.5]},
{t:-.6,  P:[-.88,-.13,2.88],hp:74,hc:66, u:[-.04,.21,1], hy:162,n:.05,H:[-1.78,.45,4.44],D:[.06,-.32,1],  re:[-.5,-.9,-.35],le:[.4,.45,-1], rf:[-1.55,-.05,.33],lf:[.3,.28,1.16], rk:[-.08,1,0], lk:[-.02,1,.3], rt:[-.05,1,0],  lt:[.1,1,-.6]},
{t:-.42, P:[-.7,-.13,2.8],  hp:78,hc:64, u:[.0,.21,1],   hy:162,n:.05,H:[-1.86,.42,4.45],D:[.24,-.36,1],  re:[-.55,-.9,-.3],le:[.4,.4,-1],  rf:[-1.55,-.05,.33],lf:[1.12,.2,.74], rk:[-.02,1,0], lk:[.18,1,.1],  rt:[-.03,1,0],  lt:[.3,1,-.42]},
{t:-.28, P:[-.34,-.13,2.63],hp:88,hc:68, u:[.0,.21,1],   hy:161,n:.06,H:[-1.66,.4,4.58], D:[.42,-.46,1],  re:[-.6,-.9,-.2], le:[.4,.4,-1],  rf:[-1.55,-.05,.34],lf:[1.88,.06,.42],rk:[.06,1,0],  lk:[.42,1,0],   rt:[0,1,0],     lt:[.42,1,-.1]},
{t:-.2,  P:[-.2,-.12,2.55], hp:94,hc:71, u:[-.01,.21,1], hy:160,n:.08,H:[-1.5,.4,4.6],   D:[.46,-.52,1],  re:[-.6,-.9,-.2], le:[.4,.4,-1],  rf:[-1.55,-.05,.36],lf:[1.92,.05,.33],rk:[.14,1,0],  lk:[.45,1,0],   rt:[.05,1,-.05],lt:[.46,1,0]},
{t:-.144,P:[-.12,-.1,2.52], hp:98,hc:75,u:[-.05,.21,1], hy:156,n:.12,H:[-1.38,.42,4.5], D:[.34,-.66,1],  re:[-.5,-.9,-.4], le:[.45,.4,-1], rf:[-1.53,-.04,.39], lf:[1.92,.05,.33],rk:[.3,1,0],   lk:[.46,1,0],   rt:[-.02,1,-.15],lt:[.5,1,0]},
{t:-.122,P:[-.02,-.08,2.54],hp:108,hc:90,u:[-.12,.21,1], hy:151,n:.17,H:[-.86,.72,4.05], D:[-.26,-.66,.9],re:[-.1,-.8,-.8], le:[.5,.4,-.9], rf:[-1.49,-.02,.45],lf:[1.92,.05,.33],rk:[.5,1,0],   lk:[.48,1,0],   rt:[-.08,1,-.32],lt:[.54,1,0]},
{t:-.1,  P:[.06,-.05,2.57], hp:118,hc:103,u:[-.16,.21,1],hy:147,n:.22,H:[-.5,.92,3.82],  D:[-.52,-.44,.72],re:[.1,-.65,-1], le:[.5,.45,-.85],rf:[-1.43,0,.51],  lf:[1.92,.05,.33],rk:[.66,.95,0], lk:[.5,1,0],    rt:[-.16,1,-.48],  lt:[.58,1,0]},
{t:-.082,P:[.12,-.03,2.62], hp:133,hc:118,u:[-.19,.21,1],hy:143,n:.27,H:[-.02,1.1,3.62], D:[-.98,-.12,.3],re:[.2,-.5,-1],   le:[.5,.5,-.8], rf:[-1.36,.02,.57], lf:[1.92,.05,.33],rk:[.78,.88,0], lk:[.52,1,0],   rt:[-.24,.95,-.6],lt:[.62,1,0]},
{t:-.06, P:[.16,-.01,2.68], hp:147,hc:132,u:[-.2,.21,1], hy:139,n:.31,H:[.42,1.24,3.56],  D:[-1,.12,.0],   re:[.25,-.4,-1],  le:[.5,.55,-.7],rf:[-1.28,.04,.62],  lf:[1.92,.05,.33],rk:[.86,.8,0],  lk:[.54,1,0],   rt:[-.32,.88,-.7],lt:[.66,1,0]},
{t:-.04, P:[.17,0,2.72],    hp:155,hc:142,u:[-.21,.2,1], hy:136,n:.34,H:[.84,1.34,3.55], D:[-.86,.42,-.22],re:[.3,-.35,-1], le:[.5,.6,-.65],rf:[-1.24,.05,.64], lf:[1.92,.05,.33],rk:[.9,.72,0],  lk:[.55,1,0],   rt:[-.36,.84,-.76],lt:[.68,1,0]},
{t:-.02, P:[.17,.01,2.74],  hp:161,hc:149,u:[-.22,.2,1], hy:134,n:.36,H:[1.12,1.4,3.6],  D:[-.52,.8,-.36],re:[.3,-.3,-1],   le:[.5,.6,-.6], rf:[-1.24,.05,.64], lf:[1.92,.05,.33],rk:[.93,.66,0], lk:[.56,1,0],   rt:[-.36,.84,-.76],lt:[.7,1,0]},
{t:0,    P:[.17,.01,2.75],  hp:164,hc:154,u:[-.23,.19,1],hy:133,n:.37,H:[1.36,1.36,3.66],D:[.02,1,-.44],  re:[.3,-.25,-1],  le:[.5,.6,-.55],rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.95,.6,0],  lk:[.57,1,0],   rt:[-.36,.84,-.76],lt:[.72,1,0]},
{t:.02,  P:[.17,.01,2.75],  hp:166,hc:160,u:[-.24,.18,1],hy:133,n:.37,H:[1.54,1.24,3.68],D:[.5,.84,-.42], re:[.3,-.2,-1],   le:[.5,.6,-.55],rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.96,.57,0], lk:[.58,1,0],   rt:[-.36,.84,-.76],lt:[.73,1,0]},
{t:.042, P:[.16,.01,2.75],  hp:168,hc:168,u:[-.26,.16,1],hy:134,n:.36,H:[1.68,1.04,3.72],D:[.9,.42,-.28], re:[.3,-.15,-1],  le:[.4,.6,-.6], rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.97,.54,0], lk:[.58,1,0],   rt:[-.36,.84,-.76],lt:[.74,1,0]},
{t:.082, P:[.14,.01,2.74],  hp:171,hc:180,u:[-.26,.11,1],hy:138,n:.33,H:[1.8,.62,3.94],  D:[1,-.1,-.02],  re:[.3,-.1,-1],   le:[.3,.6,-.75],rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.97,.5,0],  lk:[.59,1,0],   rt:[-.36,.84,-.76],lt:[.75,1,0]},
{t:.124, P:[.13,.0,2.72],   hp:174,hc:193,u:[-.22,.06,1],hy:145,n:.27,H:[1.8,.16,4.34],  D:[.86,-.4,.42], re:[.35,-.1,-1],  le:[.2,.6,-.9], rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.97,.48,0], lk:[.6,1,0],    rt:[-.36,.84,-.76],lt:[.76,1,0]},
{t:.17,  P:[.12,-.01,2.7],  hp:177,hc:207,u:[-.16,.02,1],hy:153,n:.2, H:[1.58,-.2,4.9],D:[.4,-.76,.68], re:[.45,-.1,-.9], le:[.15,.7,-.9],rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.96,.47,0], lk:[.6,1,0],    rt:[-.36,.84,-.76],lt:[.77,1,0]},
{t:.22,  P:[.11,-.02,2.69], hp:180,hc:221,u:[-.09,-.01,1],hy:162,n:.13,H:[1.1,-.5,5.2],D:[-.12,-.86,.56],re:[.6,-.1,-.7],le:[.15,.8,-.8],rf:[-1.2,.05,.64],   lf:[1.92,.05,.33],rk:[.95,.47,0], lk:[.61,1,0],   rt:[-.36,.84,-.76],lt:[.78,1,0]},
{t:.28,  P:[.1,-.03,2.69],  hp:183,hc:233,u:[-.03,-.02,1],hy:170,n:.07,H:[.5,-.68,5.12], D:[-.66,-.7,.34],re:[.75,-.1,-.6], le:[.1,.9,-.6], rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.94,.47,0], lk:[.61,1,0],   rt:[-.36,.84,-.76],lt:[.79,1,0]},
{t:.36,  P:[.1,-.04,2.7],   hp:186,hc:242,u:[.01,-.03,1],hy:177,n:.03,H:[-.33,-.72,5.14],D:[-1,-.12,.02],re:[1.5,.08,-.01], le:[.72,.58,-.42],  rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.93,.48,0], lk:[.62,1,0],   rt:[-.36,.84,-.76],lt:[.8,1,0]},
{t:.45,  P:[.1,-.04,2.71],  hp:187,hc:247,u:[.02,-.03,1],hy:182,n:0,  H:[-.65,-.67,5.24],D:[-.86,.23,-.3],re:[1.94,.21,.32], le:[1.13,.3,-.43],  rf:[-1.2,.05,.64],  lf:[1.92,.05,.33],rk:[.92,.48,0], lk:[.62,1,0],   rt:[-.36,.84,-.76],lt:[.8,1,0]},
{t:.62,  P:[.12,-.04,2.74], hp:188,hc:248,u:[.03,-.03,1],hy:186,n:-.03,H:[-.7,-.66,5.18], D:[-.6,.51,-.62],re:[1.94,.21,.32], le:[1.13,.3,-.43],  rf:[-1.2,.05,.64],   lf:[1.92,.05,.33],rk:[.92,.5,0],  lk:[.62,1,0],   rt:[-.36,.84,-.76],lt:[.8,1,0]}];
const NO=[0,0,0],hitT=track(HK.map(k=>({t:k.t,v:[...flatK({...k,rh:NO,lh:NO}),...k.H,...k.D,k.n]}))),CONT=HK.find(k=>k.t===0);
const RS=73/74,HX=2.85,HY=-.5,BARREL=1.75;
/* t seconds from contact, null for waiting. at = where the ball is met, in park feet; take = he lets it go */
function hitter(side,t,at,idle,take){
  const m=side==='R'?1:-1,wag=1-ss(-.95,-.78,t);let u=t;if(take)u=Math.min(t,-.2);const v=hitT(u);if(take&&t>.2){const r=hitT(-1),k=ss(.2,.75,t);for(let i=0;i<v.length;i++)v[i]=mix(v[i],r[i],k)}const bat={H:v.slice(39,42),D:v.slice(42,45)};
  if(take&&t>-.2){const k=ss(-.2,0,t)*(1-ss(.25,.75,t));v[45]+=.2*k;v[8]-=20*k}
  if(wag>0){const a=idle*2.1;v[2]+=.03*Math.sin(a)*wag;v[0]+=.05*Math.sin(a*.5)*wag;bat.H[2]+=.05*Math.sin(a)*wag;bat.D[0]+=.16*Math.sin(a*1.4)*wag;bat.D[1]+=.12*Math.cos(a*1.1)*wag}
  if(at&&!take){ // reach this ball: legs and back first, then hands and bat, eased in from the moment he fires
    const g=[(at[1]-HY)/RS,(at[0]*m+HX)/RS,at[2]/RS],body=u<0?ss(-.18,-.02,u):1-ss(.06,.3,u),w=u<0?ss(-.11,0,u):1-ss(0,.17,u),low=cl(g[2]-2.6,-1.4,1.3),far=cl(g[1]-2.85,-1,1);
    v[2]+=cl(low*.26,-.36,.1)*body;v[6]+=(cl(-low*.07,-.06,.1)+far*.07)*body;v[1]+=far*.1*body;
    const H0=V.add(CONT.H,[0,far*.45-Math.max(0,low)*.06,low*.62]),D1=nrm(V.sub(g,H0)),H1=V.sub(g,V.mul(D1,BARREL)),D0=nrm(CONT.D),D=nrm(bat.D);
    bat.H=V.add(bat.H,V.mul(V.sub(H1,CONT.H),w));bat.D=V.add(D,V.mul(V.sub(D1,D0),w));bat.aim=g;bat.w=1-ss(.002,.014,Math.abs(u))}
  return {v,bat,m}}
/* the wrists. Where the bat lines up with a forearm the grip direction has no answer and the hand would snap over, so the roll is worked out for the whole swing once and eased across those moments */
const ROLL=new Map(),RT0=-.26,RDT=.006,RN=106,HANDS=[[LFA,LFT,LHA],[RFA,RFT,RHA]];
const about=(b,A,B)=>{const a=[A[2],A[5],A[8]],c=[B[2],B[5],B[8]];return Math.atan2(V.dot(b,V.x(a,c)),V.dot(a,c))};
function rolls(side,at){const key=side+at.map(v=>v.toFixed(2));if(ROLL.has(key))return ROLL.get(key);if(ROLL.size>24)ROLL.clear();
  const S=[];for(let i=0;i<RN;i++){const q=hitter(side,RT0+i*RDT,at,0,false);S.push(bones(q.v,q.bat))}
  const out=HANDS.map(([F_,,H_])=>{const b=S.map(M=>nrm(V.sub(M[H_][1],M[F_][1]))),T=[S[0][H_][0]];for(let i=1;i<RN;i++)T.push(mm(swing3(b[i-1],b[i]),T[i-1]));
    const th=new Float64Array(RN),okd=S.map((M,i)=>{const R=M[BAT][0];return V.len(V.x(b[i],[R[2],R[5],R[8]]))>.42});okd[0]=okd[RN-1]=true;let l=0;for(let i=1;i<RN;i++){if(!okd[i])continue;let d=about(b[i],T[i],S[i][H_][0])-th[l];d-=TAU*Math.round(d/TAU);th[i]=th[l]+d;for(let j=l+1;j<i;j++)th[j]=th[l]+d*(j-l)/(i-l);l=i}
    const e=th.map((_,i)=>{let a=0,w=0;for(let j=-9;j<=9;j++){const k=cl(i+j,0,RN-1),g=Math.exp(-j*j/18);a+=th[k]*g;w+=g}return a/w});return {b,T,e}});
  ROLL.set(key,out);return out}
function wrists(M,side,at,t){const x=(t-RT0)/RDT;if(x<0||x>RN-2)return M;const i=Math.floor(x),k=x-i,edge=ss(0,8,x)*(1-ss(RN-12,RN-3,x));
  rolls(side,at).forEach((r,n)=>{const [F_,FT_,H_]=HANDS[n],b=nrm(V.sub(M[H_][1],M[F_][1])),th=mix(r.e[i],r.e[i+1],k),R=mm(rotAx(b,th),mm(swing3(r.b[i],b),r.T[i])),d=about(b,M[H_][0],R)*edge,H2=mm(rotAx(b,d),M[H_][0]),q=about(b,M[F_][0],H2);M[H_]=[H2,M[H_][1]];M[FT_]=[mm(rotAx(b,q*.5),M[F_][0]),M[FT_][1]]});return M}
function smear(g,c,o,h,M){
  if(o.take||o.t==null||o.t<-.13||o.t>.3)return null;const at=B=>{const [R,O]=B[BAT],D=[R[2],R[5],R[8]],w=k=>{const p=V.add(O,V.mul(D,k));return [h.m*(-p[1]*RS-HX),p[0]*RS+HY,p[2]*RS]};return [w(1.25),w(2.05),w(2.8)]};
  const P=[at(M)];for(let i=1;i<=7;i++){const q=hitter(o.side,o.t-i*.0021,o.at,0,false);P.push(at(bones(q.v,q.bat)))}
  if(V.len(V.sub(P[0][2],P[7][2]))<.5)return null;const S=P.map(p=>p.map(x=>proj(c,x)));if(S.some(p=>p.some(x=>!x||x[2]<1.5)))return null;
  const depth=(P[0][1][1]-c.y),front=depth<HY-c.y+M[PEL][1][0]*RS;return {front,go(){g.save();g.lineJoin='round';for(let i=6;i>=0;i--){const a=S[i],b=S[i+1];g.fillStyle=`rgba(222,190,140,${(.3*(1-i/7)).toFixed(3)})`;g.beginPath();g.moveTo(a[0][0],a[0][1]);g.lineTo(a[1][0],a[1][1]);g.lineTo(a[2][0],a[2][1]);g.lineTo(b[2][0],b[2][1]);g.lineTo(b[1][0],b[1][1]);g.lineTo(b[0][0],b[0][1]);g.closePath();g.fill()}g.restore()}}}
function drawHitter(g,c,o,dpr,W,H){const h=hitter(o.side,o.t,o.at,o.idle||0,o.take);if(ok===false)return ghost(g,c,bones(h.v,h.bat),p=>[h.m*(-p[1]*RS-HX),p[0]*RS+HY,p[2]*RS],kit(o));const M=o.at&&!o.take?wrists(bones(h.v,h.bat),o.side,o.at,o.t):bones(h.v,h.bat),root=[-h.m*HX,HY,0],sm=smear(g,c,o,h,M);if(sm&&!sm.front)sm.go();
  const r=figure(g,c,{M,root,s:RS,m:h.m,yaw:h.m*Math.PI/2,mid:[root[0]+h.m*.9,HY,3.4],half:5.4,near:o.near||3,plane:[0,0,1,.02],sets:['body','arms','head','helm','rfist','lfist','bat'],...kit(o)},dpr,W,H);if(sm&&sm.front)sm.go();return r}
return {ready:()=>ok!==false,draw,pose,fitTo,warm,info:Arm3D_info,keys:K,drawHitter,hitter,bones,HX,HY};
})();
