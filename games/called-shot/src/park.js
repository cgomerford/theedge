/* ---------- The park: drawn in real feet. Home plate is 0,0; x to right field, y to centre field, z up.
   The fence line and wall heights are the park's own, so a 3D model of the same park can replace this drawing later. ---------- */
const TAU=Math.PI*2, rad=d=>d*Math.PI/180, mix=(a,b,t)=>a+(b-a)*t, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const mulberry=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}, rnd=mulberry(77);
const wallAt=deg=>Flight.fence(PARK,deg), pol=(deg,r,z=0)=>[r*Math.sin(rad(deg)),r*Math.cos(rad(deg)),z];
const INK='#231F1B', GRASS=['#79AE62','#6CA257'], DIRT='#CC9466', TRACK='#D9AC7E', WALL='#2F6B50', WALLTOP='#F2EEE4', SEAT=['#6F8FB6','#5E7EA6','#88A4C6'], FACE='#EFE6D8', BRICK='#B9604A';
const CROWD=['#FAF8F3','#FF5722','#D4533B','#F0C6A4','#8C5A3C','#FFFFFF','#3F7CC4'];

const stands=[]; // each: pts (4 corners), fill, dots
(function build(){
  const front=[];
  [...PARK.foul].slice(0,5).reverse().forEach(([x,y])=>front.push({x,y,h:4,deg:80,foul:1}));
  for(let d=45;d>=-45;d-=3){const [x,y]=pol(d,wallAt(d));front.push({x,y,h:Flight.fenceHeight(PARK,d),deg:d})}
  [...PARK.foul].slice(-5).reverse().forEach(([x,y])=>front.push({x,y,h:4,deg:-80,foul:1}));
  const out=(p,o,z)=>{const dx=p.x,dy=p.y-120,l=Math.hypot(dx,dy);return [p.x+dx/l*o,p.y+dy/l*o,z]};
  for(let i=0;i<front.length-1;i++){
    const a=front[i],b=front[i+1],d=(a.deg+b.deg)/2,q=(o1,z1,o2,z2,fill,n=0)=>{
      const pts=[out(a,o1,z1),out(b,o1,z1),out(b,o2,z2),out(a,o2,z2)],dots=[];
      for(let k=0;k<n;k++){const u=rnd(),v=rnd(),L=[0,1,2].map(j=>mix(mix(pts[0][j],pts[1][j],u),mix(pts[3][j],pts[2][j],u),v));dots.push([L[0],L[1],L[2]+1.5,CROWD[Math.floor(rnd()*CROWD.length)]])}
      stands.push({pts,fill,dots})};
    const eye=d>-9&&d<9&&!a.foul, h=(a.h+b.h)/2;
    if(eye){q(26,0,26,34,i%2?'#3C7A5C':'#377356');q(26,34,40,34,BRICK);q(6,h-2,26,h,'#4C8A66')}
    else{
      q(4,h-2,74,h+30,i%2?SEAT[0]:SEAT[1],a.foul?90:44);
      q(74,h+30,74,h+42,FACE);
      if(d<-27||d>21){q(66,h+44,66,h+54,BRICK);q(66,h+54,128,h+96,i%2?SEAT[2]:SEAT[0],a.foul?80:40);q(128,h+96,128,h+108,FACE);q(96,h+112,134,h+108,'#F7F2E8')}
    }
    stands.push({pts:[[a.x,a.y,0],[b.x,b.y,0],[b.x,b.y,b.h],[a.x,a.y,a.h]],fill:a.foul?BRICK:WALL,line:[[a.x,a.y,a.h],[b.x,b.y,b.h]],dots:[]});
  }
  // the scoreboard in left-centre
  const p=pol(-24,wallAt(-24)+104),w=46,n=[Math.cos(rad(-24)),-Math.sin(rad(-24))],c=(s,z)=>[p[0]+n[0]*s*w,p[1]+n[1]*s*w,z];
  stands.push({pts:[c(-1,58),c(1,58),c(1,122),c(-1,122)],fill:'#FAF8F3',dots:[],board:[c(0,103),c(0,77)],edge:1});
  for(const s of [-.8,.8]) stands.push({pts:[c(s-.05,0),c(s+.05,0),c(s+.05,58),c(s-.05,58)],fill:'#A9B4BE',dots:[]});
  for(const d of [-50,-33,28,48]){const q=pol(d,(Math.abs(d)>45?350:wallAt(d))+150);stands.push({pts:[[q[0]-2,q[1],0],[q[0]+2,q[1],0],[q[0]+2,q[1],165],[q[0]-2,q[1],165]],fill:'#A9B4BE',dots:[]});stands.push({pts:[[q[0]-20,q[1],160],[q[0]+20,q[1],160],[q[0]+20,q[1],186],[q[0]-20,q[1],186]],fill:'#E4E9ED',dots:[],lamps:1})}
})();
const skyline=[]; for(let i=0;i<46;i++){const mid=Math.exp(-Math.pow((i-22)/7,2));skyline.push({x:-3600+i*160+rnd()*70,w:70+rnd()*90,h:130+rnd()*170+mid*(420+rnd()*420),c:i%3?'#B7C9D8':'#C6D5E1',cap:rnd()<.35})}
const clouds=[[-3800,1750,520],[-1250,2150,380],[1500,1800,600],[3900,2250,460],[300,2900,300]];

/* camera */
function xf(c,p){const dx=p[0]-c.x,dy=p[1]-c.y,dz=p[2]-c.z,sy=Math.sin(c.yaw),cy=Math.cos(c.yaw),sp=Math.sin(c.pitch),cp=Math.cos(c.pitch),f=dx*sy+dy*cy;return [dx*cy-dy*sy, f*cp+dz*sp, -f*sp+dz*cp]}
const scr=(c,v)=>[c.cx+c.f*v[0]/v[1], c.cy-c.f*v[2]/v[1]];
const proj=(c,p)=>{const v=xf(c,p);return v[1]<.5?null:[...scr(c,v),v[1]]};
function poly(g,c,pts,fill,stroke,lw){
  let v=pts.map(p=>xf(c,p)),o=[];
  for(let i=0;i<v.length;i++){const a=v[i],b=v[(i+1)%v.length],ia=a[1]>1,ib=b[1]>1;if(ia)o.push(a);if(ia!==ib){const t=(1-a[1])/(b[1]-a[1]);o.push([mix(a[0],b[0],t),1,mix(a[2],b[2],t)])}}
  if(o.length<3)return; g.beginPath();o.forEach((q,i)=>{const [x,y]=scr(c,q);i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();
  if(fill){g.fillStyle=fill;g.fill();g.strokeStyle=fill;g.lineWidth=.8;g.stroke()} if(stroke){g.strokeStyle=stroke;g.lineWidth=lw||1;g.stroke()}
}
const arc=(x,y,r,a0,a1,n=28)=>Array.from({length:n+1},(_,i)=>{const a=rad(mix(a0,a1,i/n));return [x+r*Math.sin(a),y+r*Math.cos(a),0]});
const ring=(r1,r2,pad)=>{const o=[],n=[];for(let d=-45;d<=45;d+=3){const w=wallAt(d)-pad;o.push(pol(d,Math.min(r2,w)));n.push(pol(d,Math.min(r1,w)))}return [...o,...n.reverse()]};
const B=90, SQ=(a,s)=>[[a[0],a[1]-s],[a[0]+s,a[1]],[a[0],a[1]+s],[a[0]-s,a[1]]].map(p=>[...p,.05]);
const BASES=[[B*Math.SQRT1_2,B*Math.SQRT1_2],[0,B*Math.SQRT2],[-B*Math.SQRT1_2,B*Math.SQRT1_2]];

function drawPark(g,c,W,H,on){
  const hz=c.cy+c.f*Math.tan(c.pitch); // horizon
  const sky=g.createLinearGradient(0,0,0,Math.max(60,hz));sky.addColorStop(0,'#A9D5EE');sky.addColorStop(1,'#FCEFE0');g.fillStyle=sky;g.fillRect(0,0,W,H);
  clouds.forEach(([x,z,s])=>{const p=proj(c,[x,5600,z]);if(!p)return;const k=c.f/p[2]*s;g.fillStyle='#fff';g.beginPath();[[0,0,.5],[-.6,.12,.32],[.62,.1,.36],[.15,-.2,.4]].forEach(([dx,dy,r])=>{g.moveTo(p[0]+dx*k+r*k,p[1]+dy*k);g.ellipse(p[0]+dx*k,p[1]+dy*k,r*k,r*k*.52,0,0,TAU)});g.fill()});
  skyline.forEach(b=>{poly(g,c,[[b.x,4600,0],[b.x+b.w,4600,0],[b.x+b.w,4600,b.h],[b.x,4600,b.h]],b.c);if(b.cap)poly(g,c,[[b.x+b.w*.25,4600,b.h],[b.x+b.w*.75,4600,b.h],[b.x+b.w*.5,4600,b.h+90]],b.c)});
  poly(g,c,[[-900,-90,-.2],[900,-90,-.2],[900,900,-.2],[-900,900,-.2]],'#C9C2B4');
  poly(g,c,[[-9000,600,-3],[9000,600,-3],[9000,9000,-3],[-9000,9000,-3]],'#CFDCC8');
  poly(g,c,[[-3200,1500,-3],[3200,1500,-3],[3200,1500,46],[-3200,1500,46]],'#AECAA2');
  const foul=PARK.foul.map(([x,y])=>[x,y,0]);
  poly(g,c,[...foul.slice(0,5),[60,-60,0],[-60,-60,0],...foul.slice(-5),pol(-45,wallAt(-45)),pol(0,250),pol(45,wallAt(45))],GRASS[0]);
  poly(g,c,ring(0,900,0),TRACK);
  for(let i=0;i<9;i++)poly(g,c,ring(120+i*34,154+i*34,14),GRASS[i%2]);
  poly(g,c,ring(0,121,14),GRASS[1]);
  poly(g,c,[...arc(0,60.5,95,-78,78),[4,2,0],[-4,2,0]],DIRT);
  const s=B*Math.SQRT1_2-7;poly(g,c,[[0,12,0],[s,s+11,0],[0,2*s+9,0],[-s,s+11,0]],GRASS[1]);
  poly(g,c,arc(0,0,13,0,360),DIRT);poly(g,c,arc(0,60.5,9,0,360),DIRT);
  for(const sgn of [-1,1])poly(g,c,[[sgn*1.2,1.4,.03],[sgn*1.6,1.4,.03],[...pol(sgn*45.05,wallAt(sgn*45)).slice(0,2),.03],[...pol(sgn*44.9,wallAt(sgn*45)).slice(0,2),.03]],'#FFFFFF');
  BASES.forEach((b,i)=>poly(g,c,SQ(b,1.6),on&&on[i]?'#FF5722':'#fff'));
  for(const sg of [-1,1]){const x=[1.3,5.1].map(v=>v*sg);poly(g,c,[[x[0],-2,.02],[x[1],-2,.02],[x[1],3.6,.02],[x[0],3.6,.02]],null,'rgba(255,255,255,.75)',2)}
  // stands, far to near
  const list=stands.map(q=>{let d=0;for(const p of q.pts)d+=xf(c,p)[1];return [d/4,q]}).filter(q=>q[0]>-60).sort((a,b)=>b[0]-a[0]);
  for(const [d,q] of list){
    poly(g,c,q.pts,q.fill,q.edge?'#5B5347':null,2);
    if(q.line){const a=proj(c,q.line[0]),b=proj(c,q.line[1]);if(a&&b){g.strokeStyle=WALLTOP;g.lineWidth=Math.max(1,c.f*.5/d);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke()}}
    for(const p of q.dots){const v=proj(c,p);if(!v||v[0]<-4||v[0]>W+4||v[1]<-4||v[1]>H+4)continue;const r=clamp(c.f*1.5/v[2],1.1,16);g.fillStyle=p[3];g.fillRect(v[0]-r/2,v[1]-r/2,r,r*1.15)}
    if(q.lamps){const a=proj(c,q.pts[0]),b=proj(c,q.pts[2]);if(a&&b){g.fillStyle='#fff';for(let i=0;i<4;i++)for(let j=0;j<2;j++){g.beginPath();g.arc(mix(a[0],b[0],(i+.5)/4),mix(a[1],b[1],(j+.5)/2),Math.max(.8,(b[0]-a[0])/14),0,TAU);g.fill()}}}
    if(q.board){const a=proj(c,q.board[0]),b=proj(c,q.board[1]);if(a&&b){const k=c.f/a[2];g.textAlign='center';g.textBaseline='middle';g.fillStyle='#FF5722';g.font=`900 ${13*k}px "Red Hat Display",sans-serif`;g.fillText('CALLED SHOT',a[0],a[1],84*k);g.fillStyle=INK;g.font=`800 ${14*k}px "Red Hat Display",sans-serif`;g.fillText(boardText,b[0],b[1],84*k)}}
  }
}
let boardText='Call it. Hit it.';

/* the pitcher: the site's own traced figure, on the mound, arm drawn from his shoulder */
const TB=new Path2D(TRACE.body),TS=new Path2D(TRACE.shadow),TL=new Path2D(TRACE.limbs);
function drawMound(g,c){for(const [y,r,z,col] of [[59,9,.02,'#C78E60'],[59.6,5.4,.45,'#BF875A'],[60.1,2.9,.8,'#B67E52']])poly(g,c,arc(0,y,r,0,360,36).map(q=>[q[0],q[1],z]),col);poly(g,c,[[-1,60.5,.86],[1,60.5,.86],[1,61,.86],[-1,61,.86]],'#fff')}
function drawPitcher(g,c,thr,arm){ // arm 0 = set, 1 = release
  const y=56,foot=proj(c,[0,y,.85]);if(!foot)return null;const side=thr==='R'?-1:1,k=c.f/foot[2],span=TRACE.FOOT.y-TRACE.SHOULDER.y,ft=4.4/span;
  g.fillStyle='#BF875A';g.beginPath();g.ellipse(foot[0],foot[1]+k*.1,k*4.4,k*.62,0,0,TAU);g.fill();g.fillStyle='#fff';g.fillRect(foot[0]-k,foot[1]-k*.08,k*2,k*.16);
  const S=[side*.25,y,.85+4.4],sp=proj(c,S),sc=ft*k,mir=thr==='R'?-1:1;
  const ang=mix(rad(-70),rad(42),arm),hand=[S[0]+side*2.1*Math.cos(ang),y-arm*2,S[2]+2.1*Math.sin(ang)],hp=proj(c,hand);
  const limb=(w,col)=>{g.strokeStyle=col;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(sp[0],sp[1]);g.lineTo(hp[0],hp[1]);g.stroke()};
  g.save();g.translate(sp[0],sp[1]);g.scale(sc*mir,sc);g.translate(-TRACE.SHOULDER.x,-TRACE.SHOULDER.y);
  g.fillStyle='#FFFDF8';g.fill(TB);g.fillStyle='rgba(181,172,157,.55)';g.fill(TS);g.lineWidth=1/sc;g.strokeStyle='rgba(91,83,71,.5)';g.stroke(TL);g.lineWidth=1.6/sc;g.strokeStyle='#5B5347';g.stroke(TB);g.restore();
  limb(k*.62+2.4,'#5B5347');limb(k*.62,'#FFFDF8');
  return hand;
}

/* the ball: a shaded sphere with the real figure-of-eight seam, turned by that pitch's own break */
const TW=256,TH=128,TEX=(()=>{const K=.29,Z=2*Math.sqrt(K*(1-K)),P=[];for(let i=0;i<200;i++){const t=i/200*TAU;P.push([(1-K)*Math.cos(t)+K*Math.cos(3*t),(1-K)*Math.sin(t)-K*Math.sin(3*t),Z*Math.sin(2*t)])}
  const out=new Uint8Array(TW*TH);for(let y=0;y<TH;y++){const ph=(y+.5)/TH*Math.PI,s=Math.sin(ph),z=Math.cos(ph);for(let x=0;x<TW;x++){const th=(x+.5)/TW*TAU,a=s*Math.cos(th),b=s*Math.sin(th);let m=9,mi=0;for(let i=0;i<200;i++){const p=P[i],d=(a-p[0])**2+(b-p[1])**2+(z-p[2])**2;if(d<m){m=d;mi=i}}m=Math.sqrt(m);out[y*TW+x]=m<.026?1:m<.1&&mi%4<2?2:0}}return out})();
const M3=(a,b)=>{const o=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)o.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return o};
const rot=([x,y,z],a)=>{const c=Math.cos(a),s=Math.sin(a),t=1-c;return [t*x*x+c,t*x*y-s*z,t*x*z+s*y,t*x*y+s*z,t*y*y+c,t*y*z-s*x,t*x*z-s*y,t*y*z+s*x,t*z*z+c]};
function spinOf(t,info){let w=[-(info.ivb||1),info.hb||0,0],l=Math.hypot(...w)||1;w=w.map(v=>v/l);const g=t==='SL'||t==='SV'?.85:.25;return [w[0]*Math.cos(g),w[1]*Math.cos(g),Math.sin(g)]}
const TILT=M3(rot([1,0,0],.5),rot([0,1,0],.4));
function paintBall(cv,w,a){
  const n=cv.width,g=cv.getContext('2d'),im=g.createImageData(n,n),d=im.data,m=M3(rot(w,a),TILT),R=n/2-1;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=(i+.5-n/2)/R,y=-(j+.5-n/2)/R,q=x*x+y*y;if(q>1.04)continue;const z=Math.sqrt(Math.max(0,1-q)),u=m[0]*x+m[3]*y+m[6]*z,v=m[1]*x+m[4]*y+m[7]*z,s=m[2]*x+m[5]*y+m[8]*z;
    const tx=((Math.atan2(v,u)/TAU+1)%1*TW)|0,ty=Math.min(TH-1,(Math.acos(clamp(s,-1,1))/Math.PI*TH)|0),t=TEX[ty*TW+tx],L=.5+.62*Math.max(0,-.45*x+.6*y+.66*z),o=(j*n+i)*4;
    const c=t===2?[214,40,30]:t===1?[190,120,105]:[253,250,244];d[o]=Math.min(255,c[0]*L);d[o+1]=Math.min(255,c[1]*L);d[o+2]=Math.min(255,c[2]*L);d[o+3]=q>1?255*(1.04-q)/.04:255}
  g.putImageData(im,0,0);
}
/* the bat: the traced 34-inch outline used in Read the swing */
const BATP=[[0,.6],[.15,.92],[.75,.92],[1.15,.5],[8,.48],[12,.55],[16,.72],[20,1.02],[23,1.22],[26,1.3],[32.7,1.3],[33.5,1.15],[34,.6]];
function drawBat(g,x,y,k,a,flip){ // k = px per inch, x,y = hands
  g.save();g.translate(x,y);g.scale(flip,1);g.rotate(a);const p=new Path2D();BATP.forEach(([u,r],i)=>i?p.lineTo(u*k,-r*k):p.moveTo(u*k,-r*k));[...BATP].reverse().forEach(([u,r])=>p.lineTo(u*k,r*k));p.closePath();
  g.fillStyle='#E0B074';g.fill(p);g.save();g.clip(p);g.fillStyle='#C68F52';g.fillRect(0,.25*k,34*k,2*k);g.fillStyle='#8C5A3C';g.fillRect(0,-2*k,9*k,4*k);g.restore();g.strokeStyle='#5B3B22';g.lineWidth=1.6;g.stroke(p);g.restore();
}
