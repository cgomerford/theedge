// The hitter's motion. Inches: X away from the middle of the plate toward him, Y toward the mound (0 = front of the plate), Z up.
// Clock: milliseconds, 0 = contact. Joint curves: average of 33 Double-A hitters (Fortenbaugh 2011), read off his graphs, -1000 to +200.
// His own numbers: feet, where he stands, contact point, the three bat angles, height. Everything else is the average swing, fitted.
import K from './tables.json'
export const mix=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>t*t*(3-2*t),ss=(a,b,v)=>ease(clamp((v-a)/(b-a),0,1)),rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI
export const V={add:(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k],sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mix:(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)],dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len:a=>Math.hypot(...a),un:a=>{const l=Math.hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]},x:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],k:(a,k)=>[a[0]*k,a[1]*k,a[2]*k]}
const Z=[0,0,1]
// smooth curve through unevenly spaced points
export function curve(T,Y){const n=T.length,m=[];for(let i=0;i<n;i++){const a=Math.max(0,i-1),b=Math.min(n-1,i+1);if(i===0||i===n-1){m.push(0);continue}const d0=(Y[i]-Y[a])/(T[i]-T[a]),d1=(Y[b]-Y[i])/(T[b]-T[i]),h0=T[i]-T[a],h1=T[b]-T[i];m.push((d0*h1+d1*h0)/(h0+h1))}
 return t=>{if(t<=T[0])return Y[0];if(t>=T[n-1])return Y[n-1];let i=0;while(t>T[i+1])i++;const h=T[i+1]-T[i],u=(t-T[i])/h,u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*Y[i]+(u3-2*u2+u)*h*m[i]+(-2*u3+3*u2)*Y[i+1]+(u3-u2)*h*m[i+1]}}
// light smoothing in time (the graphs were read to whole degrees), then a drawn ending after +200 ms
const END={pt:100,tt:146,lk:20,bk:46,le:52,laz:36,be:80,baz:30,lel:86,bel:62,phi:262,off:0,hd:6,lag:80,pf:27,pdrop:20,ptilt:12}
K.off=K.off.map((v,i)=>K.T[i]>=-50&&K.T[i]<=40?0:v)
const S={};for(const k in K)if(k!=='T'){const T=[...K.T],Y=[...K[k]];if(END[k]!==undefined){T.push(280,360);Y.push(mix(Y[Y.length-1],END[k],.72),END[k])}const c=curve(T,Y);S[k]=t=>{let s=0,w=0;for(let i=-3;i<=3;i++){const q=Math.exp(-i*i/4);s+=q*c(t+i*3);w+=q}return s/w}}
{const raw={phi:S.phi,off:S.off};for(const k in raw)S[k]=t=>{const g=26*(1-ss(-120,-35,t));if(g<2)return raw[k](t);let s=0,n=0;for(let i=-4;i<=4;i++){const q=Math.exp(-i*i/5);s+=q*raw[k](t+i*g/3);n+=q}return s/n}}
export{S}
// whole-trunk lean in space, worked out from the pelvis and trunk curves: toward the plate, toward the mound (+)
const LX=curve([-650,-340,-170,-93,-60,-20,0,60,200,360],[19,20,20,27,31,31,30,25,18,13]),LY=curve([-650,-340,-170,-93,-60,-20,0,60,200,360],[-3,-6,-13,-20,-17,-9,-8,-12,-17,-14])
const frame=(turn,up)=>{const l=[Math.sin(rad(turn)),Math.cos(rad(turn)),0],L=V.un(V.add(l,up,-V.dot(l,up))),F=V.un(V.x(up,L));return{L,F,U:up}} // L back->front side, F the way it faces
// F must face the plate (-X) when turn = 0
function trunk(t){const up=V.un([-Math.tan(rad(LX(t))),Math.tan(rad(LY(t))),1]),f=frame(S.tt(t),up);return f}
export function ik(a,c,l1,l2,pole){const w=V.sub(c,a),d=clamp(V.len(w),Math.abs(l1-l2)+.1,(l1+l2)*.9985),u=V.un(w),x=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-x*x)),p=V.un(V.add(pole,u,-V.dot(pole,u)));return V.add(V.add(a,u,x),p,h)}
const HS=.122,UA=.186,FA=.146,FG=.146+.033,TR=.288 // share of height: half shoulder width, upper arm, forearm, hip to shoulder
const hum=(f,el,az)=>{const e=rad(el),a=rad(az);return V.add(V.add(V.k(f.U,-Math.cos(e)),f.F,Math.sin(e)*Math.cos(a)),f.L,Math.sin(e)*Math.sin(a))}
const reach=el=>Math.sqrt(UA*UA+FG*FG+2*UA*FG*Math.cos(rad(el)))
// where the wrists sit against the chest, solved once from the study's arm angles: both reaches, both upper-arm directions and the bat lag
const BA=(az,el)=>{const a=rad(az),e=rad(el);return[-Math.cos(a)*Math.cos(e),Math.sin(a)*Math.cos(e),Math.sin(e)]}
const HT=[],HV=[[],[],[]];let h0=null
for(let t=-700;t<=360;t+=10){const f=trunk(t),SL=V.k(f.L,HS),SB=V.k(f.L,-HS),u1=hum(f,S.le(t),S.laz(t)),u2=hum(f,S.be(t),S.baz(t)),EL=V.add(SL,u1,UA),EB=V.add(SB,u2,UA),rl=reach(S.lel(t)),rb=reach(S.bel(t)),bat=BA(S.baza(Math.min(t,200)),S.bele(Math.min(t,200))),wl=t>200?0:.035;
 let H=h0||V.add(V.add(V.k(f.F,.15),f.L,-.09),f.U,0);
 const cost=H=>{const e=[V.len(V.sub(H,SL))-rl,V.len(V.sub(H,SB))-rb,.3*(V.len(V.sub(H,EL))-FG),.3*(V.len(V.sub(H,EB))-FG),wl*rad(deg(Math.acos(clamp(V.dot(V.un(H),bat),-1,1)))-S.lag(t))];let c=e.reduce((a,b)=>a+b*b,0);if(h0)c+=.002*V.dot(V.sub(H,h0),V.sub(H,h0));return c};
 let st=.03;for(let i=0;i<260;i++){let best=cost(H),b=null;for(const d of[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const q=V.add(H,d,st),c=cost(q);if(c<best){best=c;b=q}}if(b)H=b;else st*=.6;if(st<1e-5)break}
 h0=H;HT.push(t);[f.L,f.F,f.U].forEach((a,i)=>HV[i].push(V.dot(H,a)))}
const smooth=a=>a.map((_,i)=>{let s=0,w=0;for(let j=-3;j<=3;j++){const q=a[clamp(i+j,0,a.length-1)],g=Math.exp(-j*j/4);s+=q*g;w+=g}return s/w})
const HC=HV.map(a=>curve(HT,smooth(a)))
export const handsLocal=t=>HC.map(c=>c(t))
// the bat at contact: it moves along (attack angle, attack direction) in a plane as steep as his swing tilt, square to its own travel
export function batPlane(ad,aa,tilt){const dh=[-Math.sin(rad(ad)),Math.cos(rad(ad)),0],d=V.un([dh[0]*Math.cos(rad(aa)),dh[1]*Math.cos(rad(aa)),Math.sin(rad(aa))]),p=[-Math.cos(rad(ad)),-Math.sin(rad(ad)),0],c=clamp(-Math.tan(rad(aa))/Math.tan(rad(tilt)),-.97,.97),q=V.add(V.k(dh,c),p,Math.sqrt(1-c*c)),N=V.un([Math.sin(rad(tilt))*q[0],Math.sin(rad(tilt))*q[1],Math.cos(rad(tilt))]);let e=V.un(V.x(d,N));if(e[0]>0)e=V.k(e,-1);return{e1:e,e2:d,N}}
const batAt=(B,t)=>{const p=rad(S.phi(t)),o=rad(S.off(t));return V.un(V.add(V.k(V.add(V.k(B.e1,Math.cos(p)),B.e2,Math.sin(p)),Math.cos(o)),B.N,Math.sin(o)))}
export const SWEET=23.5 // middle of the grip to where the ball meets the bat
export function makeSwing(o){ // feet, off, depth (hip midpoint, tracked before the pitch), ball, ad, aa, tilt, H, ref:{ad,aa} his usual contact, U height scale
 const F=o.feet,H=o.H,flen=w=>Math.max(...['release','contact'].map(k=>Math.hypot(F[`${k}_${w}_heel`][0]-F[`${k}_${w}_bigtoe`][0],F[`${k}_${w}_heel`][1]-F[`${k}_${w}_bigtoe`][1])),.125*H)
 const cur=batPlane(o.ad,o.aa,o.tilt),ref=batPlane(o.ref.ad,o.ref.aa,o.tilt),fl={lead:flen('lead'),back:flen('back')}
 function foot(w,t){const lead=w==='lead',m=lead?ss(-430,-225,t):ss(-190,-35,t),A=F[`release_${w}_heel`],B=F[`release_${w}_bigtoe`],A2=F[`release_${w}_smalltoe`],P=F[`contact_${w}_heel`],Q=F[`contact_${w}_bigtoe`],Q2=F[`contact_${w}_smalltoe`],mm=(a,b)=>[mix(a[0],b[0],m),mix(a[1],b[1],m)];let hl=mm(A,P),big=mm(B,Q),sm=mm(A2,Q2);
  const L=fl[w];let up=0;if(lead){up=5.2*ss(-600,-455,t)*(1-ss(-400,-235,t));const op=rad(-13*ss(0,70,t));if(op){const r=q=>{const x=q[0]-hl[0],y=q[1]-hl[1];return[hl[0]+x*Math.cos(op)+y*Math.sin(op),hl[1]-x*Math.sin(op)+y*Math.cos(op)]};big=r(big);sm=r(sm)}}
  // how far the heel is off the ground follows from how short the foot looks from above
  const mid=[(big[0]+sm[0])/2,(big[1]+sm[1])/2],hd=V.un([big[0]-hl[0],big[1]-hl[1],0]),d=Math.hypot(hl[0]-big[0],hl[1]-big[1]);let al=lead?0:Math.acos(clamp(d/L,.05,1))*ss(-190,-60,t);al=Math.min(al,rad(66));if(!lead)al*=1-.18*ss(110,300,t);
  const toe=[...big,.9+up*.82],small=[...sm,.8+up*.82],dir=[hd[0]*Math.cos(al),hd[1]*Math.cos(al),-Math.sin(al)],heel=V.add(toe,dir,-L);heel[2]+=lead?up*.25:0;const dors=[hd[0]*Math.sin(al),hd[1]*Math.sin(al),Math.cos(al)];return{big:toe,small,heel,ank:V.add(V.add(heel,dir,.27*L),dors,.036*H)}}
 const TH=.245*H,SH=.246*H,HW=.082*H,legLen=k=>Math.sqrt(TH*TH+SH*SH+2*TH*SH*Math.cos(rad(k)))
 const cen=w=>['heel','bigtoe'].reduce((a,q)=>[a[0]+F[`contact_${w}_${q}`][0]/2,a[1]+F[`contact_${w}_${q}`][1]/2],[0,0]),cl=cen('lead'),cb=cen('back')
 const pel=t=>{const up=V.un([-Math.sin(rad(-(S.ptilt(t)+10)*.0)),0,1]),l=[Math.sin(rad(S.pt(t))),Math.cos(rad(S.pt(t))),0],dr=rad(S.pdrop(t)),L=[l[0]*Math.cos(dr),l[1]*Math.cos(dr),Math.sin(dr)];return L}
 const hipX=o.off+2.5,hipMid=[mix(hipX,(cl[0]+cb[0])/2+5,.5)]
 function hips(t,ft){const L=pel(t),fwd=(S.pf(t)-24)/184*H, // toward the mound, zero at contact
   y0=mix(cb[1],cl[1],.5)+fwd*.85,x0=mix(hipX,(cl[0]+cb[0])/2+3.5,ss(-200,-20,t));let y=y0,z=.47*H;
   const lt=legLen(S.lk(t)),bt=legLen(S.bk(t));
   for(let i=0;i<14;i++){const j1=[x0+L[0]*HW,y+L[1]*HW,z+L[2]*HW],j2=[x0-L[0]*HW,y-L[1]*HW,z-L[2]*HW],a=V.sub(j1,ft.lead.ank),b=V.sub(j2,ft.back.ank),e1=V.len(a)-lt,e2=V.len(b)-bt,a1=a[1]/V.len(a),a2=a[2]/V.len(a),b1=b[1]/V.len(b),b2=b[2]/V.len(b),pl=ss(-420,-235,t),wl=mix(.04,1,pl),wb=mix(1,.25,pl),wp=.1;
    const A11=wl*a1*a1+wb*b1*b1+wp,A12=wl*a1*a2+wb*b1*b2,A22=wl*a2*a2+wb*b2*b2+1e-3,g1=wl*a1*e1+wb*b1*e2+wp*(y-y0),g2=wl*a2*e1+wb*b2*e2,D=A11*A22-A12*A12;y-=(A22*g1-A12*g2)/D;z-=(A11*g2-A12*g1)/D}
   return{c:[x0,y,z],L}}
 const raw=t=>{const ft={lead:foot('lead',t),back:foot('back',t)},hp=hips(t,ft),f=trunk(t),sc=V.add(hp.c,f.U,TR*H),q=HC.map(c=>c(t)*H),h=V.add(V.add(V.add(sc,f.L,q[0]),f.F,q[1]),f.U,q[2]);return{ft,hp,f,sc,h}}
 const bat=t=>{const w=t<0?ss(-175,-45,t):1-ss(40,190,t);if(w>=1)return batAt(cur,t);const a=batAt(ref,t);if(w<=0)return a;return V.un(V.mix(a,batAt(cur,t),w))}
 const grip=t=>{const r=raw(t);return V.add(r.h,bat(t),0)}
 // hands at contact must put the sweet spot on the ball; the difference is eased in and out
 const want=V.add(o.ball,cur.e1,-SWEET),rc=raw(0),D=V.sub(want,rc.h),vh=V.k(V.sub(raw(4).h,raw(-4).h),1/8),dw=(t)=>t<=0?ss(-150,0,t):1-ss(0,170,t),perp=V.add(vh,cur.e2,-V.dot(vh,cur.e2)),drift=t=>-t*Math.exp(-(t*t)/(2*28*28))
 const g0=t=>V.add(V.add(raw(t).h,D,dw(t)),perp,drift(t)),pw=t=>t<0?ss(-135,-44,t):1-ss(18,130,t)
 // over the last 40 ms the hands travel in his swing plane, so the barrel's path is as steep as his measured tilt
 function pose(t){const r=raw(t),w=dw(t),G=g0(t),H1=V.add(G,cur.N,-V.dot(V.sub(G,want),cur.N)*pw(t)),b=bat(t),f=r.f;
  // the chest takes up part of the difference so the arms keep their shape
  let sc=V.add(r.sc,D,w*.45);const SL=()=>V.add(sc,f.L,HS*H),SB=()=>V.add(sc,f.L,-HS*H),fa=FG*H,bot=V.add(H1,b,-1.7),top=V.add(H1,b,1.8),mx=(UA*H+fa)*.985;
  // the chest gives a little so both elbows bend about as much as the study's hitters do
  {const k=ss(-150,-60,t)*(1-ss(60,190,t)),tl=reach(S.lel(t))*H,tb=reach(S.bel(t))*H;if(k>0){const a=V.sub(bot,SL()),b2=V.sub(top,SB()),q=V.add(V.k(V.un(a),V.len(a)-tl),V.un(b2),(V.len(b2)-tb)*.45),m=V.len(q),lim=3.2*Math.tanh(m*.8/3.2);if(m>1e-6)sc=V.add(sc,q,k*lim/m)}}
  for(let i=0;i<6;i++)for(const[s,h]of[[SL,bot],[SB,top]]){const q=V.sub(h,s()),d=V.len(q);if(d>mx)sc=V.add(sc,V.un(q),(d-mx)*.6)}
  const sl=SL(),sb=SB(),el=ik(sl,bot,UA*H,fa,V.add(hum(f,S.le(t),S.laz(t)),f.U,-.35*ss(-110,-20,t))),eb=ik(sb,top,UA*H,fa,hum(f,S.be(t),S.baz(t)));
  const hj=[V.add(r.hp.c,r.hp.L,HW),V.add(r.hp.c,r.hp.L,-HW)],pf=[-Math.cos(rad(S.pt(t))),Math.sin(rad(S.pt(t))),0],toeDir=w=>V.un([...V.sub(r.ft[w].big,r.ft[w].heel).slice(0,2),0]),kn=(i,w)=>ik(hj[i],r.ft[w].ank,TH,SH,V.add(V.k(pf,.55),toeDir(w),.6));
  const up=V.un(V.mix(f.U,[0,0,1],.45)),neck=V.add(sc,up,.045*H),head=V.add(V.add(sc,up,.118*H),V.un([f.F[0],f.F[1],0]),.012*H),eye=t<0?V.add(o.ball,[0,clamp(-t,0,420)*1.55*.6,8*clamp(-t/420,0,1)]):V.add(o.ball,[0,t*.5,t*.1]),lk=V.un(V.sub(eye,head));
  return{t,foot:r.ft,hip:r.hp.c,hl:r.hp.L,hj,kn:[kn(0,'lead'),kn(1,'back')],sc,f,sj:[sl,sb],el:[el,eb],bot,top,grip:H1,bat:b,neck,head,up,look:lk,H,sweet:V.add(H1,b,SWEET)}}
 return{pose,cur,ref,D}}
