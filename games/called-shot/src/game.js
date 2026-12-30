const NAME={FF:'Four-seam',SI:'Sinker',FC:'Cutter',FS:'Splitter',ST:'Sweeper',CU:'Curveball',SL:'Slider',CH:'Changeup',KC:'Knuckle curve',SV:'Slurve'};
const SAY={FF:'straight',SI:'sinks',FC:'cuts late',FS:'dives',ST:'sweeps',CU:'big curve',SL:'breaks late',CH:'fades',KC:'big curve',SV:'big break'};
const COL={FF:'#C8432B',SI:'#A8371F',FC:'#AD5640',SL:'#9A6B00',ST:'#8A5A1E',SV:'#7D5700',CU:'#2F73C0',KC:'#245A99',CH:'#1B8463',FS:'#11674C'};
const SHORT={FF:'4-Seam',SI:'Sinker',FC:'Cutter',FS:'Splitter',ST:'Sweeper',CU:'Curve',SL:'Slider',CH:'Change',KC:'K-Curve',SV:'Slurve'};
const REAL={ball:'Ball',blocked_ball:'Ball in the dirt',called_strike:'Called strike',swinging_strike:'Swing and miss',swinging_strike_blocked:'Swing and miss',foul:'Foul',foul_tip:'Foul tip',foul_bunt:'Foul bunt',hit_into_play:'In play',hit_by_pitch:'Hit by pitch',missed_bunt:'Missed bunt'};
const EVENT={strikeout:'Strikeout',field_out:'Out in play',single:'Single',double:'Double',triple:'Triple',home_run:'Home run',walk:'Walk',force_out:'Force out',grounded_into_double_play:'Double play',hit_by_pitch:'Hit by pitch',sac_fly:'Sacrifice fly',sac_bunt:'Sacrifice bunt',field_error:'Reached on error',strikeout_double_play:'Strikeout, double play',fielders_choice:'Fielder’s choice',fielders_choice_out:'Fielder’s choice',double_play:'Double play',sac_fly_double_play:'Sacrifice fly, double play',catcher_interf:'Catcher’s interference',triple_play:'Triple play'};
const MODES={daily:['Today’s ten','Ten real pitches, about five minutes.'],ab:['Surprise me','One real at-bat, from 2015 to now.'],cage:['Practice','No score. See the clues you missed after every pitch.'],duel:['Pass the phone','Two players, one phone, five pitches.'],guide:['Practice pitch','']};
/* the target, in inches from its middle, and what each ring is worth */
const {KIND,RINGS,RIGHT,SAME,mulberry:_m,seedOf,inches,groupOf,judge}=Rules, RING=9;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), $=id=>document.getElementById(id), num=n=>Math.round(n).toLocaleString('en-US');
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;let SPEED=window.__fast||1;
const store={get(k,d){try{return JSON.parse(localStorage.getItem('calledshot.'+k))??d}catch(e){return d}},set(k,v){try{localStorage.setItem('calledshot.'+k,JSON.stringify(v))}catch(e){}}};
const day=()=>CS.day;
const nice=(iso,y)=>new Date(iso+'T12:00').toLocaleDateString('en-US',{day:'numeric',month:'short',...(y?{year:'numeric'}:{})});
const blankCard=()=>({days:{},seen:{},count:{}});
let card=Object.assign(blankCard(),store.get('card3',{}));for(const d of CS.days||[])card.days[d.day]={p:d.p,data:d.data,badge:d.badge,pc:d.pc}; // days kept with the account win over this browser's copy
let S={screen:'load',mode:CS.mode,g:0,q:[],i:0,phase:'call',who:0,call:null,aim:null,held:null,log:[],names:['Player 1','Player 2'],sound:true,scoutTab:'you',scoutCount:null,scoutPitch:null,side:'R',clock:0,day:'',fresh:'',res:'',runDay:''};S.sound=store.get('sound',true);S.pc=store.get('pitchcom',false);
/* a computer or a tablet on its side gets the wide layout: the field on the left, everything else beside it. Checked live, so turning a tablet or switching a browser's phone view on or off restyles at once */
const wideQ=matchMedia('(min-width:900px) and (min-height:560px) and (min-aspect-ratio:1/1)'),touchQ=matchMedia('(pointer:coarse)');let WIDE=wideQ.matches,TOUCH=touchQ.matches;const relook=()=>{WIDE=wideQ.matches;TOUCH=touchQ.matches;if(S.screen!=='load'){if(S.screen==='share')keepName();size();ui()}};wideQ.addEventListener('change',relook);touchQ.addEventListener('change',relook);

/* ---------- the pitch being played ---------- */
const G=()=>D.games[S.g], cur=()=>S.q[S.i], AB=()=>G().abs[cur()[0]];
const at=()=>S.back??cur()[1]; // while an earlier pitch is being shown again, everything on screen is as it was then
const ST=()=>AB().st[at()], ON=()=>ST()[1].map(v=>v?1:0); // [outs, runners, away runs, home runs] before this pitch
const pitch=()=>{const r=AB().p[at()];return {t:r[0],x:r[1],z:r[2],top:r[3],bot:r[4],v:r[5],d:r[6],b:r[7],k:r[8]}};
const nm=id=>D.names[id]||'Hitter', last=id=>nm(id).replace(/ (Jr\.|Sr\.|II|III)$/,'').split(' ').slice(1).join(' ')||nm(id);
const GROUP={level:'Level',him:'Pitcher ahead',you:'Hitter ahead',two:'Two strikes'};
const mixOf=(side,test)=>Rules.mixOf(G(),side,test);
const known=()=>G().yrs?G().yrs.join(' and '):'2025 and 2026';
const countMix=(side,b,k)=>Rules.countMix(G(),side,b,k);
const dataCall=()=>Rules.dataCall(G(),AB().s,pitch());
const grade=n=>n===50?'Half right':n>=90?'Perfect call':n>=70?'Great call':n>=50?'Good call':n>=20?'Partly right':'He fooled you';
const why=r=>r.right?(r.sp>=40?'Right pitch, right spot.':r.sp?'Right pitch. Your spot was close.':'Right pitch, but nowhere near your spot.'):r.near?`Not quite, but both are ${KIND[r.t]}.`+(r.sp>=40?' Great spot.':''):r.sp>=40?'Wrong pitch, but a great spot.':'Wrong pitch. That’s why he’s in the big leagues.';
/* what really happened on this pitch */
const swung=p=>/swinging|foul|hit_into|missed_bunt/.test(p.d), lastOne=()=>cur()[1]===AB().p.length-1;
const outcome=()=>{const p=pitch(),ev=AB().ev;return !lastOne()?REAL[p.d]:/^strikeout/.test(ev)?`Strikeout ${p.d==='called_strike'?'looking':'swinging'}`:EVENT[ev]||REAL[p.d]};
const seen=()=>S.phase==='flight'?S.log.filter(r=>r.i!==S.i):S.log; // nothing shows the result until the ball lands
/* THE SCORE. A round is its list of pitch scores, nothing else. Every total, rank, table row and card adds up that list when it is needed */
const sum=a=>a.reduce((x,y)=>x+y,0), pitchScores=(w=0,log=seen())=>log.filter(r=>r.who===w).map(r=>r.pts), total=w=>sum(pitchScores(w)), dataTotal=()=>sum(seen().filter(r=>r.who===0).map(r=>r.data.pts));
const dayPts=k=>{const d=card.days[k];return !d?0:d.p&&d.p.length?sum(d.p.flat()):d.pts||0}; // d.pts: days saved before the list was kept
const resDay=()=>S.res&&card.days[S.res]?S.res:day(); // the day whose result is on screen: the day it was begun, even past midnight

/* ---------- stage ---------- */
const cv=$('park'),g=cv.getContext('2d'),bg=document.createElement('canvas'),bgx=bg.getContext('2d');let W=0,H=0,DPR=1,bgKey='',dirty=true;
const bats=()=>S.q[S.i]?AB().s:'R';
const BACK=8.6, PY=1; // the plane the pitch is judged on, front half of the plate
let ease0=1; // under 1 eases the view back, only for a pitch that finished outside the frame
const plateCam=()=>({x:0,y:PY-BACK,z:3,yaw:0,pitch:0,f:Math.min(1.4*H,1.58*W)*ease0,cx:W*(bats()==='R'?.62:.38),cy:H*.43});
/* the scout's look moves in until the zone is big enough to read, in the space the drawer leaves */
let DH=0,ZA=0,ZB=0,ZT=0;const planCam=()=>{const c=plateCam(),room=Math.max(120,H-DH-44),w=1.66*c.f/BACK,f=c.f*clamp(Math.min(132,room*.4)/w,.6,1.9);return {...c,f,cy:44+room*.5-.55*f/BACK}};
const zoom=()=>calm?ZB:mix(ZA,ZB,ease(clamp((performance.now()-ZT)/240,0,1))), zoomTo=v=>{ZA=zoom();ZB=v;ZT=performance.now()}, playCam=()=>{const z=zoom();return z<.002?plateCam():z>.998?planCam():blend(plateCam(),planCam(),z)};
const fitBall=p=>{ease0=1;const c=plateCam(),k=BACK/c.f,m=26*k;return Math.min(1,(c.cx*k-m)/Math.max(.01,-p.x),((W-c.cx)*k-m)/Math.max(.01,p.x),((H-c.cy)*k-m)/Math.max(.01,c.z-p.z),(c.cy*k-m)/Math.max(.01,p.z-c.z))};
const sceneCam=()=>({x:0,y:-62,z:50,yaw:0,pitch:-.33,f:Math.min(W*.8,H*1.05),cx:W/2,cy:H*.5}); // over the plate, all four bases in view
const wideCam=t=>({x:Math.sin(t)*26,y:-95,z:92,yaw:Math.sin(t)*-.05,pitch:-.13,f:Math.max(H*.78,W*.5),cx:W/2,cy:H*.5});
const lookCam=(c,p,aim)=>{const dx=aim[0]-p[0],dy=aim[1]-p[1],dz=aim[2]-p[2];return {...c,x:p[0],y:p[1],z:p[2],yaw:Math.atan2(dx,dy),pitch:Math.atan2(dz,Math.hypot(dx,dy))}};
const blend=(a,b,t)=>{const o={};for(const k in a)o[k]=mix(a[k],b[k],t);return o};
let cam=null,anim=null; const fxBall=document.createElement('canvas');fxBall.width=fxBall.height=72;let ballT='FF';
const toWorld=(sx,sy)=>{const c=plateCam(),d=PY-c.y;return {x:clamp(c.x+(sx-c.cx)*d/c.f,-2.2,2.2),z:clamp(c.z-(sy-c.cy)*d/c.f,.1,5.2)}};
function size(){const r=cv.parentElement.getBoundingClientRect();const w=Math.round(r.width),h=Math.round(r.height);if(!w||!h)return;const d=Math.min(2,window.devicePixelRatio||1);if(w===W&&h===H&&d===DPR)return;W=w;H=h;DPR=d;for(const c of [cv,bg]){c.width=W*DPR;c.height=H*DPR}bgKey='';dirty=true;if(!anim)cam=null;if(lastBalls)draw(performance.now())} // redraw at once, so a resize never shows an empty field
new ResizeObserver(size).observe(cv.parentElement);
function backdrop(c,on){if(window.__hold)return;const key=[c.x,c.y,c.z,c.yaw,c.pitch,c.f,c.cx,c.cy].map(v=>v.toFixed(3)).join()+boardText+on+W+H;if(Park3D.st.state==='on'){g.setTransform(DPR,0,0,DPR,0,0);g.clearRect(0,0,W,H);if(key!==bgKey){bgKey=key;Park3D.render(c,W,H,DPR,on,boardText)}vignette();return}if(key!==bgKey){bgKey=key;bgx.setTransform(DPR,0,0,DPR,0,0);drawPark(bgx,c,W,H,on);night(bgx,c)}g.setTransform(1,0,0,1,0,0);g.drawImage(bg,0,0);g.setTransform(DPR,0,0,DPR,0,0)}
function label(text,x,y,fill,size=13){g.font=`900 ${size}px "Red Hat Display",sans-serif`;const w=g.measureText(text).width+14;x=clamp(x,w/2+6,W-w/2-6);g.fillStyle='#fff';g.strokeStyle=fill;g.lineWidth=1.5;g.beginPath();g.roundRect(x-w/2,y-size*.85,w,size*1.7,6);g.fill();g.stroke();g.fillStyle=fill;g.textAlign='center';g.textBaseline='middle';g.fillText(text,x,y+.5)}
/* the zone: a thin see-through frame, corner ticks and a faint grid, so the ball and the pitcher stay easy to see */
function zoneBox(c,p,live){
  const a=proj(c,[-.83,PY,p.top]),b=proj(c,[.83,PY,p.bot]);if(!a||!b)return;const w=b[0]-a[0],h=b[1]-a[1],t=Math.min(w,h)*.13;
  g.fillStyle=`rgba(255,255,255,${live?.12:.05})`;g.fillRect(a[0],a[1],w,h);g.strokeStyle=`rgba(255,255,255,${live?.6:.34})`;g.lineWidth=1;g.beginPath();for(const k of [1/3,2/3]){g.moveTo(a[0]+w*k,a[1]);g.lineTo(a[0]+w*k,b[1]);g.moveTo(a[0],a[1]+h*k);g.lineTo(b[0],a[1]+h*k)}g.stroke();
  g.strokeStyle='rgba(20,24,30,.34)';g.lineWidth=3.6;g.strokeRect(a[0],a[1],w,h);g.strokeStyle='rgba(255,255,255,.94)';g.lineWidth=1.5;g.strokeRect(a[0],a[1],w,h);
  g.lineCap='round';for(const [q,col] of [[6,'rgba(20,24,30,.4)'],[3.4,'#fff']]){g.lineWidth=q;g.strokeStyle=col;g.beginPath();for(const [x,y,i,j] of [[a[0],a[1],1,1],[b[0],a[1],-1,1],[a[0],b[1],1,-1],[b[0],b[1],-1,-1]]){g.moveTo(x+i*t,y);g.lineTo(x,y);g.lineTo(x,y+j*t)}g.stroke()}g.lineCap='butt';
}
function plate(c){if(Park3D.st.state==='on')return;poly(g,c,[[-.71,1.42,.04],[.71,1.42,.04],[.71,.71,.04],[0,0,.04],[-.71,.71,.04]],'#fff','#5B5347',1.5)}
function target(c,a,col='#FF5722',full){const p=proj(c,[a.x,PY,a.z]);if(!p)return;const k=c.f/p[2]/12,ring=(r,w,cc)=>{g.strokeStyle=cc;g.lineWidth=w;g.beginPath();g.arc(p[0],p[1],r*k,0,TAU);g.stroke()};
  if(full){g.fillStyle=col+'1C';g.beginPath();g.arc(p[0],p[1],RING*k,0,TAU);g.fill();for(const [r] of RINGS)ring(r,r===RING?2:1.2,r>RING?'rgba(255,255,255,.4)':'rgba(255,255,255,.72)');return [p[0],p[1],RING*k]}
  for(const [r] of [...RINGS].reverse()){if(r>RING)continue;g.fillStyle=col+(r===3?'70':r===6?'2C':'1A');g.beginPath();g.arc(p[0],p[1],r*k,0,TAU);g.fill();ring(r,r===RING?5:3,'rgba(255,255,255,.9)');ring(r,r===RING?2.6:1.4,col)}return [p[0],p[1],RING*k]}
function ballAt(x,y,r,w,a,ringCol){paintBall(fxBall,w,a);if(ringCol){g.fillStyle=ringCol;g.beginPath();g.arc(x,y,r+3.5,0,TAU);g.fill()}g.drawImage(fxBall,x-r,y-r,r*2,r*2)}
const pitchPos=(p,h,t)=>{const i=G().info[p.t]||{},hb=(i.hb||0)/12,vb=(i.ivb||0)/12-16.087*(i.T||.4)**2;return [mix(h[0],p.x,t)+hb*(t*t-t),mix(h[1],PY,t),mix(h[2],p.z,t)+vb*(t*t-t)]};
/* the ball on its way: its real path, a fading trail behind it and a shadow on the dirt below it */
function fly(c,p,hand,t,w,trail='#fff'){if(t<=0)return;const [x,y,z]=pitchPos(p,hand,t),s=proj(c,[x,y,y>50?.8:.03]);if(s&&t>.12){const h=Math.max(0,z),r=c.f/s[2]*(.17+h*.035);g.fillStyle=`rgba(30,18,10,${(.42/(1+h*.28)).toFixed(3)})`;g.beginPath();g.ellipse(s[0],s[1],r,Math.max(1.2,r*.3),0,0,TAU);g.fill()}
  if(!calm)for(let i=9;i>0;i--){const u=t-i*.017;if(u<=0)continue;const q=proj(c,pitchPos(p,hand,u));if(!q)continue;g.globalAlpha=.34*(1-i/10);g.fillStyle=trail;g.beginPath();g.arc(q[0],q[1],Math.max(2,c.f/q[2]*.122*(1-i*.055)),0,TAU);g.fill()}g.globalAlpha=1;
  const q=proj(c,[x,y,z]);if(q)ballAt(q[0],q[1],Math.max(3.5,c.f/q[2]*.13),w,t*9)}
/* dust, sparks and a ring where the pitch lands, and a short shake for the big ones */
let FX=[];const impact=(x,y,r,col='#fff',k=1)=>{if(!calm)FX.push({x,y,r,col,k,t0:performance.now(),a:Math.random()*TAU})};
function fxDraw(now){FX=FX.filter(f=>now-f.t0<420);for(const f of FX){const u=Math.max(0,(now-f.t0)/420),o=1-u,e=1-(1-u)**3;g.save();g.setTransform(DPR,0,0,DPR,0,0);g.globalAlpha=.5*o*f.k;g.strokeStyle=f.col;g.lineWidth=4*o+.5;g.beginPath();g.arc(f.x,f.y,f.r*(1+e*1.9),0,TAU);g.stroke();
    for(let i=0;i<5;i++){const a=f.a+i*1.26;g.globalAlpha=.3*o*f.k;g.fillStyle='#D8BE9E';g.beginPath();g.arc(f.x+Math.cos(a)*f.r*(.8+e*1.5),f.y+Math.sin(a)*f.r*(.6+e)-e*6,f.r*(.35+e*.7),0,TAU);g.fill()}
    g.lineCap='round';for(let i=0;i<8;i++){const a=f.a+i*TAU/8,d=f.r*(1.1+e*(1.9+(i%3)*.5)),l=f.r*.55*o;g.globalAlpha=o*f.k;g.strokeStyle=i%2?'#fff':f.col;g.lineWidth=2.6*o+.4;g.beginPath();g.moveTo(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d);g.lineTo(f.x+Math.cos(a)*(d+l),f.y+Math.sin(a)*(d+l));g.stroke()}g.restore()}}
const shake=()=>{if(calm)return;for(const e of [cv,$('park3d')])e&&e.animate([0,3,-2.4,1.6,-.8,0].map((v,i)=>({transform:`translate(${v}px,${(i%2?-1:1)*v*.6}px)`})),{duration:120})};
let vigKey='',vig=null;function vignette(){const k=W+'x'+H;if(k!==vigKey){vigKey=k;vig=g.createRadialGradient(W/2,H*.46,Math.min(W,H)*.42,W/2,H*.46,Math.hypot(W,H)*.62);vig.addColorStop(0,'rgba(16,20,30,0)');vig.addColorStop(1,'rgba(16,20,30,.36)')}if(S.screen!=='play')return;g.fillStyle=vig;g.fillRect(0,0,W,H)}
/* the simple look, for a browser with 3D switched off: the drawn park at night, and the same traced motions as silhouettes */
function night(x,c){x.save();x.globalCompositeOperation='multiply';let l=x.createLinearGradient(0,0,0,H);for(const [k,v] of [[0,'#22305F'],[.34,'#5B5F93'],[.52,'#9C9AB4'],[1,'#B7A79E']])l.addColorStop(k,v);x.fillStyle=l;x.fillRect(0,0,W,H);x.globalCompositeOperation='screen';for(const [a,b] of [[.04,.42],[.96,.58],[.28,.5],[.72,.5]]){l=x.createLinearGradient(W*a,0,W*b,H*.72);l.addColorStop(0,'rgba(255,246,220,.2)');l.addColorStop(1,'rgba(255,246,220,0)');x.fillStyle=l;x.beginPath();x.moveTo(W*a-6,0);x.lineTo(W*a+6,0);x.lineTo(W*b+W*.2,H*.74);x.lineTo(W*b-W*.2,H*.74);x.closePath();x.fill()}x.restore()}
function no3d(){return Park3D.st.state==='failed'||(!!window.__built&&Park3D.st.state==='off')||!Arm3D.ready()}
/* the pitcher: his height, his arm slot and the real release point of that pitch */
const fits={},HAND=t=>G().rel[t]||G().rel[G().types[0]],arm=t=>fits[S.g+t+AB().half]||=({thr:G().thr,ht:G().ht,...kitOf(true),fit:Arm3D.fitTo(HAND(t),G().thr,G().ht)});
const REST_T=-1.75, SLO=.87, SET=1130, flyMs=v=>Math.round(46000/v); let relAt=0; // seconds from release; SLO matches the ball: 46000/mph is about 1.15 times its real travel time
const tau=now=>!relAt?REST_T:calm?1.2:Math.min(1.2,(now-relAt)/1000*SPEED*(now<relAt?1:SLO));
function pit(g,c,t,br=0){if(Park3D.st.state!=='on')drawMound(g,c);const r=Arm3D.draw(g,c,arm(pitch().t),t,DPR,W,H,br);}
/* kits: the home side in white, visitors in grey, both in the club's colour. No logos */
const CLUB={"NYY":"#0C2340","BOS":"#BD3039","TOR":"#134A8E","BAL":"#DF4601","TB":"#092C5C","CLE":"#00385D","DET":"#0C2340","KC":"#004687","MIN":"#002B5C","CWS":"#27251F","HOU":"#002D62","LAA":"#BA0021","ATH":"#003831","SEA":"#0C2C56","TEX":"#003278","ATL":"#CE1141","MIA":"#00A3E0","NYM":"#002D72","PHI":"#E81828","WSH":"#AB0003","CHC":"#0E3386","CIN":"#C6011F","MIL":"#12284B","PIT":"#27251F","STL":"#C41E3A","ARI":"#A71930","COL":"#33006F","LAD":"#005A9C","SD":"#4A3728","SF":"#FD5A1E","AZ":"#A71930","OAK":"#003831"}, PINS={PHI:1,NYY:1,CHC:1,NYM:1};
const kitOf=arm=>{const top=AB().half==='Top',home=arm?top:!top,club=home?G().home:G().away,id=arm?G().pid:AB().id;return {col:CLUB[club]||'#5B5347',home,pin:home&&PINS[club],name:G().last[id],no:G().no[id]}};
let SW=null; // the swing in progress: {at, take, t0}
const swingT=now=>SW?calm?.6:(now-SW.t0)/1000*SPEED:-1;
function bat(c,now,near){Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t:swingT(now),at:SW&&SW.at,take:SW&&SW.take,idle:calm?0:now/1000,near},DPR,W,H)}

function draw(now){
  if(!W)return; const live=S.screen==='play'||S.screen==='scout', c0=plateCam();
  if(window.__film)return;if(anim){anim.step(now);return}
  if(S.screen==='intro')return introArt(now);
  if(!live){const t=calm?0:now/9000;boardText=S.screen==='choose'?'Play ball':num(total(0))+' PTS';backdrop(wideCam(t),null);return}
  if(S.phase!=='reveal'&&S.phase!=='flight'){relAt=0;SW=null;ease0=1}if(!dirty&&!(['call','aim','sent','scene','plan'].includes(S.phase)&&S.screen==='play'||(S.phase==='reveal'&&(tau(now-60)<1.2||swingT(now-60)<1&&SW))))return; dirty=false;
  boardText=S.mode==='guide'?'Practice':num(total(S.who))+' PTS';if(S.phase==='scene')return shots(now);
  const p=pitch(),z=S.phase==='reveal'?0:zoom(),c=z?playCam():c0;backdrop(c,ON());pit(g,c,tau(now),calm?0:Math.sin(now/620));plate(c);
  if(S.screen==='scout')return bat(c,now);
  if(z>.02)heat(c,p,z);zoneBox(c,p,S.phase==='aim');
  // earlier pitches of this at-bat, numbered
  if(S.phase!=='reveal')dots(c,shown(),false,z>.5&&shown().length>4?shown().length-2:0);
  bat(c,now);
  if(S.phase==='aim'||S.phase==='sent'){const a=S.aim||S.hover||{x:0,z:(p.top+p.bot)/2};const o=target(c,a);helpNow()?lookBox(c,p):S.mode==='guide'&&usual(c);if(!S.aim&&!S.hover)nudge(o,now)}
  if(S.phase==='reveal')reveal(c,p);
}
/* the scene: the whole diamond, bases with a man on lit up and named */
const NTH=['first','second','third','home'],BAG=[[63.6,63.6],[0,127.3],[-63.6,63.6]];
function shots(now){const c=sceneCam();backdrop(c,ON());pit(g,c,REST_T);bat(c,now);pins(c)}
function pins(c){ST()[1].forEach((id,i)=>{if(!id)return;const q=proj(c,[...BAG[i],1]);if(q)label(last(id),q[0],q[1]-20,'#C83B0E',14)});const m=proj(c,[0,59,8.5]);if(m)label(last(G().pid),m[0],m[1]-14,INK,12)}
/* until the player touches it, the target shows that it moves */
function nudge(o,now){const w=calm?0:3*Math.sin(now/260);for(let i=0;i<4;i++){g.save();g.translate(o[0],o[1]);g.rotate(i*Math.PI/2);g.translate(o[2]+12+w,0);g.beginPath();g.moveTo(-4,-9);g.lineTo(7,0);g.lineTo(-4,9);g.closePath();g.fillStyle='#FF5722';g.strokeStyle='#fff';g.lineWidth=3;g.lineJoin='round';g.stroke();g.fill();g.restore()}label(TOUCH?'Slide me':'Move me',o[0],o[1]-o[2]-34,'#C83B0E',14)}
function usual(c){const d=usualSpot(AB().s,S.call,pitch().k),p=pitch();if(!d)return;const q=proj(c,[d[0],PY,p.bot+d[1]*(p.top-p.bot)]),r=c.f/q[2]*RING/12;g.setLineDash([5,5]);for(const [w,col] of [[5,'#fff'],[2.5,'#5B5347']]){g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.arc(q[0],q[1],r,0,TAU);g.stroke()}g.setLineDash([]);if(!S.aim)label('His usual spot',q[0],q[1]+r+14,'#5B5347',12)}
/* the three opening pictures */
function introArt(now){const t=calm?0:now/1000;boardText='Play ball';dirty=true;
  if(S.step===0){const c=wideCam(t/7);backdrop(c,null);return}
  if(S.step===1)return shots(now);
  const c=plateCam(),p=pitch(),d=dataCall(),u=calm?3:((now-S.t0)/1000)%8.6,REL=5.2,fly=flyMs(p.v)/1000,e=calm?1:ease(clamp((u-2)/.9,0,1)),z0=(p.top+p.bot)/2,k=clamp((u-REL)/fly,0,1);
  const on=u<.7?0:u<1.9?1:u<3.4?2:3,li=$('how4');let lab=null;if(li&&li.dataset.on!=on){li.dataset.on=on;[...li.children].forEach((x,n)=>x.classList.toggle('now',n===on))}
  backdrop(c,ON());pit(g,c,calm||u<REL+REST_T?REST_T:u<REL?u-REL:Math.min(1.2,(u-REL)*SLO+.0001),u<REL+REST_T?Math.sin(now/620):0);plate(c);zoneBox(c,p,on===2);if(on>1){const o=target(c,{x:d.x*e,z:mix(z0,d.z,e)});lab=o}
  Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t:calm||u<REL-.6?-1:u-REL-fly,take:!swung(p),at:[p.x,PY,p.z],idle:t},DPR,W,H);
  if(on===2&&lab)label('2  Choose your location',clamp(lab[0],100,W-100),lab[1]+lab[2]+16,'#C83B0E',15);
  if(on===1)label(`1  Choose your pitch: ${NAME[d.t].toLowerCase()}`,W/2,H*.2,'#C83B0E',15);
  if(k>0){const q=proj(c,pitchPos(p,HAND(p.t),k));if(q)ballAt(q[0],q[1],Math.max(3.5,c.f/q[2]*.13),spinOf(p.t,G().info[p.t]),k*9)}
  if(k>=1){const v=judge(d,p);label(`He threw: ${NAME[p.t].toLowerCase()}`,W/2,H*.2,INK,15);label(`+${v.pts} points`,W/2,H*.2+34,'#C83B0E',17)}}
function reveal(c,p){
  const rs=S.log.filter(r=>r.i===S.i),b=proj(c,[p.x,PY,p.z]),R=Math.max(9,c.f/b[2]*.13);
  rs.forEach((r,n)=>{const t=target(c,r,n?'#3F7CC4':'#FF5722',true);g.strokeStyle=INK;g.lineWidth=2;g.setLineDash([4,4]);g.beginPath();g.moveTo(t[0],t[1]);g.lineTo(b[0],b[1]);g.stroke();g.setLineDash([])});
  ballAt(b[0],b[1],R,spinOf(p.t,G().info[p.t]),.4,COL[p.t]);
  const tags=rs.map((r,n)=>{const t=proj(c,[r.x,PY,r.z]);return {x:t[0],y:t[1],text:rs.length>1?S.names[n]:'Your target',col:n?'#245A99':'#C83B0E'}}),rr=c.f/b[2]*RING/12+13;
  // the data's spot, drawn lighter than yours, when it is somewhere else
  if(rs.length===1&&S.mode!=='guide'){const d=rs[0].data;if(inches(d,rs[0])>3){const q=proj(c,[d.x,PY,d.z]),k=c.f/q[2]*RING/12;g.setLineDash([7,5]);for(const [w,col] of [[5,'rgba(255,255,255,.9)'],[2.6,'#245A99']]){g.strokeStyle=col;g.lineWidth=w;g.beginPath();g.arc(q[0],q[1],k,0,TAU);g.stroke()}g.setLineDash([]);tags.push({x:q[0],y:q[1],text:'The data’s target',col:'#245A99'})}else tags[0].text='Your target, same as the data'}
  const below=!tags.length||tags[0].y<=b[1],put=[],wide_=s=>{g.font='900 13px "Red Hat Display",sans-serif';return g.measureText(s).width+14};
  const tag=(s,x,y,col,dir)=>{const w=wide_(s);x=clamp(x,w/2+6,W-w/2-6);const hits=()=>put.some(o=>Math.abs(o.x-x)<(o.w+w)/2+4&&Math.abs(o.y-y)<26);for(let i=0;i<6&&hits();i++)y+=dir*27;y=clamp(y,14,H-14);for(let i=0;i<8&&hits();i++)y-=dir*27;put.push({x,y,w});label(s,x,y,col)};
  tag('His pitch',b[0],b[1]+(below?R+17:-R-17),INK,below?1:-1);
  tags.forEach((t,n)=>{const up=n?t.y<=b[1]:below;tag(t.text,t.x,t.y+(up?-rr:rr),t.col,up?-1:1)});
}
/* one animation at a time, always finishes even if the browser stops drawing frames */
let epoch=0,lastF=0;
function run(ms,frame,done){const t0=performance.now(),T=ms/SPEED,mine=epoch;let over=false;lastF=0;const end=()=>{if(over||mine!==epoch)return;over=true;clearTimeout(guard);anim=null;bgKey='';dirty=true;done&&done()};const guard=setTimeout(end,T+500);anim={step:now=>{const k=clamp((now-t0)/T,0,1);frame(k,now);if(lastF)Park3D.pace(now-lastF);lastF=now;if(k>=1)end()}}}

function throwIt(calls){ease0=1;zoomTo(0);ZT=0; // calls: [{t,x,z}] one per player. The pitch, the swing and the result are the real ones
  S.phase='flight';const p=pitch(),s=AB().s,rs=calls.map(c=>judge(c,p)),dj=judge(dataCall(),p);
  rs.forEach((r,w)=>S.log.push({...r,who:w,i:S.i,ab:cur()[0],n:cur()[1],real:p.t,b:p.b,k:p.k,top:p.top,bot:p.bot,data:dj,...(S.pcUsed?{pc:true}:{})}));S.pcUsed=false;
  ui();const hand=HAND(p.t),w=spinOf(p.t,G().info[p.t]),slow=calm?1:flyMs(p.v),set=calm?1:SET,met=/foul|hit_into/.test(p.d)&&p.d!=='foul_tip',best=Math.max(...rs.map(r=>r.pts)),K=lastOne()&&/^strikeout/.test(AB().ev),big=best>=80||K||p.v>=96;let out=false;
  if(S.mode!=='daily')sfx.lock();buzz(8);const under=p.z>(p.top+p.bot)/2?-.34:.34;SW={at:met||!swung(p)?[p.x,PY,p.z]:[clamp(p.x,-1.1,1.1),PY,clamp(p.z+under,1,4)],take:!swung(p),t0:performance.now()+(set+slow)/SPEED};
  const film=(ms,now)=>{const t=clamp((ms-set)/slow,0,1),c=plateCam();backdrop(c,ON());pit(g,c,t>0?Math.max(.0001,tau(now)):Math.min(0,tau(now)));plate(c);zoneBox(c,p,false);rs.forEach((r,n)=>target(c,r,n?'#3F7CC4':'#FF5722'));bat(c,now);fly(c,p,hand,t,w);if(t>0&&!out){out=true;sfx.release()}};
  relAt=performance.now()+set/SPEED;run(set+slow,(k,now)=>film(k*(set+slow),now),()=>{
    const c=plateCam(),q=proj(c,[p.x,PY,p.z]),r=rs[0];impact(q[0],q[1],Math.max(9,c.f/q[2]*.14),met?'#FFE2B8':'#fff',big?1:.75);
    burst(rs.length>1?rs.map((r,n)=>`<span>${esc(S.names[n])}</span> <b>+${r.pts}</b>`).join(' '):`<b>+${r.pts}</b><span>${Math.round(r.inch)} in. away</span><span>${grade(r.pts)}</span>`,best>=70?'great':best>=50?'hit':'miss');$('prompt').textContent='';$('burst').classList.toggle('low',Math.min(q[1],...rs.map(r=>proj(c,[r.x,PY,r.z])[1]-34))<172);
    if(met)p.d==='foul'?sfx.nick():sfx.crack();else{if(swung(p))sfx.whoosh();sfx.mitt(1,p.v)}buzz(best>=80?[20,40,30]:15);if(big)shake();
    setTimeout(()=>{best>=70?sfx.cheer(best>=90?1:.7):best<20?sfx.groan():0;if(best>=80)sfx.great()},260);
    const go=()=>(p.d==='foul'?foulOff:settle)(p,s),at=performance.now();big&&!calm?run(35*SPEED,()=>film(set+slow,at),go):go()});
}
function foulOff(p,s){const w=spinOf('FF',{ivb:16});run(calm?1:450,(k,now)=>{const c=plateCam(),q=proj(c,[p.x,PY,p.z]),d=s==='R'?1:-1;backdrop(c,ON());pit(g,c,tau(now));plate(c);zoneBox(c,p,false);S.log.filter(r=>r.i===S.i).forEach((r,n)=>target(c,r,n?'#3F7CC4':'#FF5722',true));bat(c,now);ballAt(q[0]+d*W*.62*k,q[1]-H*.95*k+H*.35*k*k,Math.max(8,c.f/q[2]*.13)*(1+k*1.6),w,k*20)},show)}
function settle(p){const to=fitBall(p);run(calm?1:450,(k,now)=>{ease0=mix(1,to,ease(k));const c=plateCam();backdrop(c,ON());pit(g,c,tau(now));plate(c);zoneBox(c,p,false);S.log.filter(r=>r.i===S.i).forEach((r,n)=>target(c,r,n?'#3F7CC4':'#FF5722',true));bat(c,now);const q=proj(c,[p.x,PY,p.z]);ballAt(q[0],q[1],Math.max(8,c.f/q[2]*.13),spinOf(p.t,G().info[p.t]),.4)},show)}
function show(){S.phase='reveal';S.shownAt=performance.now();if(S.mode!=='duel'&&S.mode!=='guide')remember(S.log[S.log.length-1],pitch());if(S.mode==='daily')keepRun();ui()}
/* today's ten is one go. The server keeps it call by call, so leaving and coming back carries on. This browser keeps its own copy only when the server can't */
function keepRun(){const k=S.runDay;store.set('run',CS.kept===false&&S.log.length<S.q.length?{day:k,log:S.log}:null);if(S.log.length<S.q.length)return;if(!card.days[k]){card.days[k]={p:groups(),data:dataTotal(),badge:badgeOf(S.log),pc:S.log.some(r=>r.pc)};store.set('card3',card)}S.res=k;if(dayPts(k)!==total(0))console.error('[score] the saved day and the round disagree',dayPts(k),total(0))}
let burstT;function burst(html,kind,ms){const b=$('burst');b.innerHTML=html;b.className='';void b.offsetWidth;b.className='pop '+kind;b.hidden=false;clearTimeout(burstT);if(ms)burstT=setTimeout(()=>{b.hidden=true},ms/SPEED)}
function remember(r,p){const s=card.seen[p.t]||=[0,0],c=card.count[groupOf(p.b,p.k)]||=[0,0];s[1]++;c[1]++;if(r.right){s[0]++;c[0]++}store.set('card3',card)}
/* one counted go a day */
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`, back=n=>{const d=new Date(day()+'T12:00');d.setDate(d.getDate()-n);return iso(d)};
const streak=()=>{let n=0,i=card.days[day()]?0:1;while(card.days[back(i)]){n++;i++}return Math.max(n,CS.streak||0)}, bestDay=()=>Math.max(0,...Object.keys(card.days).map(dayPts));
const nextIn=()=>{const m=Math.max(1,Math.round((CS.next-Date.now())/6e4));return m>=60?`${Math.floor(m/60)}h ${m%60}m`:`${m}m`};

/* ---------- pieces of screen ---------- */
const btn=(act,html,cls='',extra='')=>`<button data-act="${act}" class="${cls}" ${extra}>${html}</button>`;
const bars=(m,hit)=>`<div class="bars">${m.list.filter(([,n])=>n).map(([t,n])=>`<div class="bar${hit===t?' hit':''}"><span>${NAME[t]}</span><i><u style="width:${100*n/m.n}%;background:${COL[t]}"></u></i><b>${Math.round(100*n/m.n)}%</b></div>`).join('')||'<p>Too few pitches to show.</p>'}</div>`;
const pct=a=>a&&a[1]?Math.round(100*a[0]/a[1])+'%':'–';
function hotZone(id,s,view){
  const h=(G().hot?G().hot[id+s]:D.hot[id+s+G().thr])||{},i=view==='hurt'?0:1,lg=(G().lg||D.lg)[i],X=[0,34,92,150,208],WD=[32,56,56,56,32],Y=[0,26,68,110,152],HT=[24,40,40,40,24];
  const cells=[['ut',0,0,1],['u',1,0,3],['uf',4,0,1],['t',0,1,1,3],['f',4,1,1,3],['dt',0,4,1],['d',1,4,3],['df',4,4,1],...[1,2,3,4,5,6,7,8,9].map(n=>['z'+n,1+(n-1)%3,1+Math.floor((n-1)/3),1])];
  return `<svg viewBox="-2 -2 244 180" role="img" aria-label="${view==='hurt'?'Share of swings hit hard':'Share of swings that miss'}, by spot, catcher's view">${cells.map(([z,c,r,cs,rs=1])=>{const v=h[z],w=X[c+cs-1]+WD[c+cs-1]-X[c],ht=Y[r+rs-1]+HT[r+rs-1]-Y[r],ok=v&&v[2]>=5,d=ok?(i?lg-v[1]:v[0]-lg)/(i?.2:.14):0,op=ok?.1+.8*Math.min(1,Math.abs(d)):1,inner=cs===1&&rs===1&&z[0]==='z';
    return `<g><rect x="${X[c]}" y="${Y[r]}" width="${w}" height="${ht}" rx="4" fill="#fff"/><rect x="${X[c]}" y="${Y[r]}" width="${w}" height="${ht}" rx="4" fill="${ok?(d>0?'#FF5722':'#3F7CC4'):'#F5F2EB'}" fill-opacity="${op}"/>${inner?`<text x="${X[c]+w/2}" y="${Y[r]+ht/2+6}" text-anchor="middle" font-size="17" font-weight="800" fill="${op>.65&&ok&&d<0?'#fff':'#231F1B'}">${ok?Math.round(v[i]*100)+'%':'–'}</text>`:''}</g>`}).join('')}<rect x="33" y="25" width="174" height="126" rx="3" fill="none" stroke="#231F1B" stroke-width="2.5"/></svg>`;
}
function spotMap(s,t){const q=G().spots[s+t];if(!q)return `<p>Fewer than 15 of these to ${s==='R'?'righties':'lefties'} that season.</p>`;const X=x=>120+x*62,Y=z=>205-z*118;
  return `<svg viewBox="0 0 240 290" role="img" aria-label="Where he threw it, catcher's view">${q.p.map(([x,z])=>`<circle cx="${clamp(X(x),5,235)}" cy="${clamp(Y(z),5,285)}" r="5" fill="${COL[t]}" fill-opacity=".4"/>`).join('')}<rect x="${X(-.83)}" y="87" width="${X(.83)-X(-.83)}" height="118" fill="none" stroke="#231F1B" stroke-width="2.5" rx="3"/><g transform="translate(${X(q.x)} ${Y(q.z)})"><circle r="13" fill="none" stroke="#fff" stroke-width="7"/><circle r="13" fill="none" stroke="#231F1B" stroke-width="3"/></g></svg>`}
function myZone(){const of=w=>seen().filter(r=>r.who===w&&Number.isFinite(r.x+r.z));return S.mode==='duel'?`<div class="hz2">${[0,1].map(w=>`<div><b>${esc(S.names[w])}</b>${zonePic(of(w),1)}</div>`).join('')}</div>${hzKey()}`:zonePic(of(0))+hzKey()}
function board(){const duel=S.mode==='duel',cage=S.mode==='cage',rows=S.q.map((q,i)=>[q,i]).filter(([,i])=>!cage||i<=S.i).slice(-10),done=new Set(seen().filter(r=>r.who===0).map(r=>r.i)).size;
  return `<h3>${cage?'Last pitches':duel?'Scoreboard':S.mode==='ab'?'This at-bat':S.mode==='guide'?'Practice pitch':'Today’s ten'}</h3><ol class="board">${rows.map(([,i],n)=>{const r=seen().filter(r=>r.i===i),dn=r.length;const cell=x=>!x?'<b class="mute">·</b>':`<b class="${x.ok?'yes':'mute'}">${x.pts}</b>`;
    return `<li class="${i===S.i&&!dn?'now':''}"><span>${cage?i+1:n+1}</span><em>${dn?NAME[r[0].real]:i===S.i?'Your call':''}</em>${cage?(dn?mark(r[0].right):''):cell(r[0])}${duel?cell(r[1]):''}</li>`}).join('')}</ol>${cage?`<div class="tot"><div><span>You got right</span><b>${seen().filter(r=>r.right).length}<small> of ${seen().length}</small></b></div><div><span>The data got right</span><b>${seen().filter(r=>r.data.right).length}<small> of ${seen().length}</small></b></div></div>`:`<div class="tot"><div><span>${duel?esc(S.names[0]):'You'}</span><b>${num(total(0))}<small> of ${num(done*100)}</small></b></div><div><span>${duel?esc(S.names[1]):'The data'}</span><b>${num(duel?total(1):dataTotal())}<small> of ${num(done*100)}</small></b></div></div>`}`}
function eye(){const ts=Object.keys(NAME).filter(t=>card.seen[t]);return ts.length?`<section class="card"><h3>Your eye: how often you got each pitch right</h3><div class="bars">${ts.map(t=>{const a=card.seen[t];return `<div class="bar"><span>${NAME[t]}</span><i><u style="width:${100*a[0]/a[1]}%;background:${COL[t]}"></u></i><b>${a[0]}/${a[1]}</b></div>`}).join('')}</div></section>`:''}
const lights=q=>{const nx=S.back!=null&&S.landed&&AB().p[S.back+1],p=nx?{b:nx[7],k:nx[8]}:q;return `<div class="lights" role="img" aria-label="${p.b} balls, ${p.k} strikes, ${ST()[0]} outs. ${onText()}">${diamond()}<b>${p.b}-${p.k}</b><small>${AB().half==='Top'?'Top':'Bot'} ${AB().inn} · ${ST()[0]} out</small></div>`};
const mark=ok=>`<i class="mk ${ok?'t':'x'}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ok?'M3 8.5l3.4 3.4L13 4.6':'M4 4l8 8M12 4l-8 8'}"/></svg><span class="sr">${ok?'Right: ':'Wrong: '}</span></i>`;
/* the briefing: what you do, in order, beside a moving example of the same thing */
function brief(){const first=!store.get('intro3',0),m=S.then||'daily',end={daily:'Ten pitches a day, the same ten for everyone. One go.',ab:'This is one real at-bat, every pitch of it.',cage:'Practice has no score. You see the clues you missed.',duel:'Two players, one phone, five pitches each.'}[m];
  const EYE='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>',BALL='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M6.3 5q4 7 0 14M17.7 5q-4 7 0 14" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',row=(n,h,d,p,ic)=>`<li>${n?`<b>${n}</b>`:`<b class="no">${ic}</b>`}<div><h3>${h}</h3><p>${d}</p></div>${p?`<em>${p}<small>points</small></em>`:''}</li>`;
  return `<div class="home intro brief"><h2>How it works</h2><p>You’re the catcher. Call the pitch, and score by how close you get to the one <b>he really threw</b>.</p><ol class="how4" id="how4">${row(0,'Read the hitter','The pitches before yours replay first. Then see where he hits it hard.','',EYE)}${row(1,'Choose your pitch','Tap the one you’d call. The % is how often he throws it here.',50)}${row(2,'Choose your location',TOUCH?'Touch the zone, slide to where it will cross, and let go. He throws.':'Click where it will cross, and he throws.',50)}${row(0,'See what he really threw','The pitch, the swing and the result from that day.','',BALL)}</ol><p class="last">${end}</p>${m==='duel'?`<div class="btns">${btn('tryone','Practice pitch')}${btn('goplay','Got it','go')}</div>`:`${pcChoice()}<div class="btns">${btn('tryone','Try one practice pitch first')}</div>`}</div>`}
const years=()=>[CS.holds.from,CS.holds.to];
function scoutBody(){
  const p=pitch(),s=AB().s,one=true,grp=S.scoutCount||(one?groupOf(p.b,p.k):'level'),m=mixOf(s,(b,k)=>groupOf(b,k)===grp),tp=S.scoutPitch&&G().types.includes(S.scoutPitch)?S.scoutPitch:G().types[0],sp=G().spots[s+tp];
  const tabs=[...(one?[['you','His hot zones']]:[]),['mix','What he throws'],['spot','Where he throws it']],tab=tabs.some(t=>t[0]===S.scoutTab)?S.scoutTab:tabs[0][0];
  const seg=(k,o,v)=>`<div class="seg">${o.map(([x,l])=>btn('set',l,x===v?'on':'',`data-k="${k}" data-v="${x}" aria-pressed="${x===v}"`)).join('')}</div>`;
  const side=one?'':seg('side',[['R','To righties'],['L','To lefties']],s);
  return `<div class="tabs">${tabs.map(([k,l])=>btn('set',l,k===tab?'on':'',`data-k="scoutTab" data-v="${k}" aria-pressed="${k===tab}"`)).join('')}</div><div class="cards n${tabs.length}">
  ${one?`<section class="${tab==='you'?'on':''}"><h3>His hot zones</h3><h4>Swings he hits hard</h4><div class="art">${hotZone(AB().id,s,'hurt')}</div><h4>Swings he misses</h4><div class="art">${hotZone(AB().id,s,'miss')}</div><p class="key"><i style="background:#FF5722"></i>Good for the hitter <i style="background:#3F7CC4"></i>Good for the pitcher</p></section>`:''}
  <section class="${tab==='mix'?'on':''}"><h3>What he throws</h3>${side}${seg('scoutCount',Object.entries(GROUP),grp)}${bars(m)}<p class="key">${num(m.n)} earlier pitches to ${s==='R'?'righties':'lefties'}</p></section>
  <section class="${tab==='spot'?'on':''}"><h3>Where he throws it</h3><div class="balls">${G().types.map(t=>btn('set',`<canvas width="56" height="56" data-ball="${t}"></canvas><span>${NAME[t]}</span>`,t===tp?'on':'',`data-k="scoutPitch" data-v="${t}" aria-pressed="${t===tp}"`)).join('')}</div><div class="art">${spotMap(s,tp)}</div><p class="key">Ring: his usual spot${sp?`, from ${num(sp.n)} pitches`:''}</p></section></div>`;
}
/* ---------- the scene ---------- */
const ORD=n=>n+(['th','st','nd','rd'][n%100>10&&n%100<14?0:n%10]||'th');
const onText=()=>{const o=ST()[1].map((v,i)=>v?['first','second','third'][i]:0).filter(Boolean);return !o.length?'Bases empty':o.length===3?'Bases loaded':o.length===1?'Runner on '+o[0]:'Runners on '+o.join(' and ')};
const outText=()=>['nobody out','1 out','2 outs'][ST()[0]];
const diamond=()=>`<svg class="dia" viewBox="0 0 34 26" aria-hidden="true">${[[26,16],[17,7],[8,16]].map(([x,y],i)=>`<rect x="${x-5}" y="${y-5}" width="10" height="10" rx="1.5" transform="rotate(45 ${x} ${y})" fill="${ST()[1][i]?'#FF5722':'#fff'}" stroke="${ST()[1][i]?'#FF5722':'#B5AC9D'}" stroke-width="1.5"/>`).join('')}</svg>`;
const usualSpot=(s,t,k)=>(k===2&&G().two[s+t])||(G().spots[s+t]&&[G().spots[s+t].x,G().spots[s+t].z]);
const miniZone=(s,t,k)=>{const q=usualSpot(s,t,k);return `<svg class="mz" viewBox="0 0 40 46" role="img" aria-label="${q?`Usually ${q[1]>.66?'high':q[1]<.34?'low':'middle height'}, ${Math.abs(q[0])<.28?'over the middle':(q[0]<0)===(s==='R')?'inside':'outside'}`:'Too few to show a spot'}"><rect x="8" y="6" width="24" height="32" rx="2" fill="#fff" stroke="#231F1B" stroke-width="2"/><path d="M16 6v32M24 6v32M8 16.7h24M8 27.3h24" stroke="#E2DDD3"/>${q?`<circle cx="${clamp(20+q[0]*14.5,4,36)}" cy="${clamp(38-q[1]*32,4,42)}" r="5" fill="${COL[t]}" stroke="#fff" stroke-width="1.5"/>`:''}</svg>`};
const tips=()=>{const p=pitch(),s=AB().s,m=countMix(s,p.b,p.k);return {m,top:m.list.slice(0,3).filter(x=>x[1])}};
function tipCard(){const p=pitch(),s=AB().s,{m,top}=tips(),max=top[0][1];return `<div class="tip"><h3>${esc(last(G().pid))} ${m.exact?`at ${p.b}-${p.k}`:{level:'in level counts',him:'when he’s ahead',you:'when he’s behind',two:'with two strikes'}[groupOf(p.b,p.k)]}<span>Usual spot</span></h3>${top.map(([t,n])=>`<div class="tr"><canvas width="56" height="56" data-ball="${t}"></canvas><b>${NAME[t]}</b><i><u style="width:${100*n/max}%;background:${COL[t]}"></u></i><strong>${Math.round(100*n/m.n)}%</strong>${miniZone(s,t,p.k)}</div>`).join('')}<small>His three most common, from ${num(m.n)} earlier pitches to ${s==='R'?'righties':'lefties'}.</small></div>`}
const shown=()=>AB().p.slice(0,cur()[1]);
/* the tray while a new hitter steps in and the pitches before yours replay */
function storyCard(){const a=AB(),st=ST(),n=shown().length,p=pitch(),you=a.p[cur()[1]];
  return `<div class="story"><h2>${onText()}, ${outText()}</h2><p><b>${esc(nm(a.id))}</b> bats ${a.s==='R'?'right':'left'}. ${a.half} ${ORD(a.inn)}, ${G().away} ${st[2]}, ${G().home} ${st[3]}. ${n?`Your call comes at <b class="nw">${you[7]}-${you[8]}</b>.`:'<b>First pitch.</b>'}</p>${n?chips(S.phase==='recap'?S.back+(S.landed?1:0):0):''}${btn('toplan',n?'Skip the replay':'Skip','')}</div>`}
/* this at-bat so far, one chip a pitch, lighting up as each lands */
const chips=lit=>`<ol class="chips" aria-label="This at-bat so far">${shown().map((r,i)=>i<clamp(lit-3,0,Math.max(0,shown().length-4))||i>=clamp(lit-3,0,Math.max(0,shown().length-4))+4?'':`<li class="${i<lit?'':'off'}"><i style="background:${i<lit?COL[r[0]]:'#B5AC9D'}">${i+1}</i>${i<lit?`<b>${SHORT[r[0]]}</b><small>${REAL[r[6]]||'In play'}</small>`:''}</li>`).join('')}</ol>`;
const spotWords=(s,t,k)=>{const q=usualSpot(s,t,k);if(!q)return '';const v=q[1]>.66?'high':q[1]<.34?'low':'',h=Math.abs(q[0])<.28?'':(q[0]<0)===(s==='R')?'inside':'away';return v&&h?`${v} and ${h}`:v||h||'over the middle'};
/* the catcher's note: his most common pitch here and its usual spot, in one line of plain English, from counts only */
function note(){const {m,top}=tips(),p=pitch(),[t,n]=top[0],w=spotWords(AB().s,t,p.k);return `${m.exact?`At ${p.b}-${p.k}`:{level:'In level counts',him:'When he’s ahead',you:'When he’s behind',two:'With two strikes'}[groupOf(p.b,p.k)]}, he throws the ${NAME[t].toLowerCase()} <b>${Math.round(100*n/m.n)}%</b> of the time${w?`, mostly ${w}`:''}.`}
const ICON={ear:EAR,scout:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6z"/><circle cx="12" cy="12" r="2.800"/></svg>',again:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500M7 2.800v4h4"/></svg>',on:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/></svg>',off:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/></svg>',x:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'};
const icon=(act,k,label,cls='')=>btn(act,ICON[k],'ic '+cls,`aria-label="${label}" title="${label}"`), soundBtn=()=>icon('sound',S.sound?'on':'off',S.sound?'Mute':'Unmute');
/* the call: a note, then the pitches as big coloured keys */
function padCard(){const {m}=tips(),pc=helpNow(),two=pc?pc.two.map(q=>q[0]):[],mine=S.phase==='plan'?firstCall():'',share=t=>Math.round(100*(m.list.find(q=>q[0]===t)||[0,0])[1]/m.n),plan=S.phase==='plan',aim=S.phase==='aim';
  return `<div class="note"><p>${aim?`<b class="tag"><u style="background:${COL[S.call]}"></u>${NAME[S.call]}, now where?</b> ${TOUCH?'Touch the zone, slide to the spot, and let go. He throws.':'Click where it will cross, and he throws.'}`:mine?`<b class="tag"><u style="background:${COL[mine]}"></u>Your call: ${NAME[mine].toLowerCase()}.</b> Look at where he hits it, then choose the spot. Or tap another pitch.`:`<b class="tag"><i>1</i>Choose your pitch${pc?' <small>one of two</small>':''}</b> ${PC_ON()?pcLine():note()}`}</p>${pc&&S.call?icon('sayagain','ear','Hear PitchCom again'):''}${shown().length?icon('replay','again','Replay the earlier pitches in full'):''}${icon('scout','scout',plan?'Close the scout report':'Open the scout report',plan?'on':'')}</div>
  <div class="pad n${G().types.length}">${G().types.map((t,n)=>btn('pitch',`<b>${SHORT[t]} <i>${Math.round(G().info[t].v)}</i></b><span>${m.n?share(t)+'% here':''}</span>`,(S.call===t||mine===t?'armed':aim?'dim':'')+(two.includes(t)?' pcx':''),`data-t="${t}" style="--k:${COL[t]}" aria-pressed="${S.call===t||mine===t}" aria-label="${NAME[t]}, ${Math.round(G().info[t].v)} miles an hour, thrown ${share(t)}% of the time here" title="Key ${n+1}"`)).join('')}</div>`}
/* the scout's drawer: where he hurts you, where he misses, and the usual spot for each of the top pitches */
function drawer(){const p=pitch(),s=AB().s,{hot,cold}=danger(),{top,m}=tips(),timed=S.clock>0&&S.phase==='plan';
  return `${timed?`<div class="fuse" role="timer" aria-label="The scout report closes by itself"><i id="fuse"></i></div>`:''}${S.mode==='guide'&&!WIDE?`<p class="coached">${COACH.plan()}</p>`:`<div class="hc"><div class="hotc"><span>Stay away</span><b>${hot?hot.name:'Too few swings'}</b><small>${hot?`${hot.v}% hit hard, ${hot.n} swings`:'to call a hot spot'}</small></div><div class="coldc"><span>Attack</span><b>${cold?cold.name:'Too few swings'}</b><small>${cold?`${cold.v}% missed, ${cold.n} swings`:'to call a weak spot'}</small></div></div>`}
  <div class="spots"><small>Usual spots</small><div class="sp">${top.map(([t,n])=>`<span>${miniZone(s,t,p.k)}<b>${SHORT[t]}</b></span>`).join('')}</div>${S.mode==='guide'?'':btn('report','Report','','aria-label="Full scouting report"')}</div>`}
function moved(){const j=cur()[1];if(!j)return '';const was=AB().st[j-1][1],is=ST()[1],b=was.findIndex((id,i)=>id&&is[i]!==id&&is.indexOf(id)>i);return b<0?'':`<span>${esc(last(was[b]))} moved up to ${NTH[is.indexOf(was[b])]}</span>`}

const COACH={plan:()=>'Your scout’s look at the hitter. <b>Red</b> is where he hits it hard, <b>blue</b> is where he doesn’t. When you’re ready, choose your pitch.',call:()=>{const {m,top}=tips();if(PC_ON())return '<b>Choose your pitch.</b> PitchCom gave you two, and one of them is what he threw. Tap the one you’d call.';return `<b>Choose your pitch.</b> Tap the one you’d call. The scout has the <b>${NAME[top[0][0]].toLowerCase()}</b> at ${Math.round(100*top[0][1]/m.n)}% here. Go with it, or trust your gut.`},aim:()=>`<b>Choose your location.</b> ${TOUCH?'Slide the target to where it will cross and let go.':'Click where it will cross.'} That’s your call, and he throws. The closer you are, the more points. ${helpNow()?'The dashed box is where PitchCom says to look.':`The dashed ring is where he usually puts his <b>${NAME[S.call].toLowerCase()}</b>.`}`};

function clues(r){const p=pitch(),s=AB().s,m=countMix(s,p.b,p.k),prev=cur()[1]?AB().p[cur()[1]-1][0]:null,nx=prev&&G().next[s+prev],N=nx?Object.values(nx).reduce((a,b)=>a+b,0):0,sp=G().spots[s+p.t];
  return `<div class="clues"><h3>The clues</h3><p>His pitches ${m.exact?`at ${p.b}-${p.k}`:GROUP[groupOf(p.b,p.k)].toLowerCase()} to ${s==='R'?'righties':'lefties'} (${num(m.n)})</p>${bars({...m,list:m.list.slice(0,4).some(x=>x[0]===p.t)?m.list.slice(0,4):[...m.list.slice(0,3),m.list.find(x=>x[0]===p.t)]},p.t)}<dl>${N>=20?`<dt>${NAME[p.t]} right after a ${NAME[prev].toLowerCase()}</dt><dd>${Math.round(100*(nx[p.t]||0)/N)}% of ${N}</dd>`:''}${sp?`<dt>From its usual spot</dt><dd>${Math.round(inches({x:sp.x,z:p.bot+sp.z*(p.top-p.bot)},p))} in. away</dd>`:''}</dl></div>`}

/* ---------- screens ---------- */
const pips=()=>{const n=S.q.length,rs=seen().filter(r=>r.who===S.who||S.mode!=='duel'),by=i=>rs.filter(r=>r.i===i).at(-1);return n>12?'':`<ol class="pips" aria-label="Pitch ${S.i+1} of ${n}">${S.q.map((_,i)=>{const r=by(i);return `<li class="${i===S.i&&!r?'now':''}"${r?` style="background:${tier(r.pts)[2]}"`:''}></li>`}).join('')}</ol>`};
function hud(p){const m=S.mode,ln=m==='guide'?'<b>Practice pitch</b>':m==='cage'?`<span>Right <b>${S.log.filter(r=>r.right).length}</b> of ${S.log.length}</span>`:m==='duel'?`<span class="${S.who?'':'me'}"><em>${esc(S.names[0])}</em> <b>${num(total(0))}</b></span><span class="${S.who?'me':''}"><em>${esc(S.names[1])}</em> <b>${num(total(1))}</b></span>`:`<span class="me">You <b id="you">${num(total(0))}</b></span><span>Data <b>${num(dataTotal())}</b></span>`;return `${icon('home','x','Leave')}<div class="bug"><div class="ln">${ln}</div>${m==='guide'?'<small>Doesn’t count</small>':pips()}</div>${lights(p)}${soundBtn()}`}
const NO3D='<div><b>3D isn’t running in this browser</b><p>You’re seeing the simple view. The game plays the same. Closing the browser and opening it again often brings the full view back.</p></div><button data-act="retry">Try again</button>';
function ui(){
  document.body.dataset.screen=S.screen;document.body.dataset.phase=['drop','recap'].includes(S.phase)?'scene':S.phase;document.body.dataset.mode=S.mode;dirty=true;
  const top=$('top'),tray=$('tray'),over=$('over'),dr=$('drawer');dr.classList.remove('up');over.hidden=true;over.innerHTML='';$('prompt').textContent='';$('coach').hidden=true;$('who').innerHTML='';dr.hidden=true;$('past').innerHTML='';if(S.phase!=='flight')tray.classList.remove('busy');$('pcom').innerHTML=S.screen==='play'&&['plan','call','aim'].includes(S.phase)?pcButton():'';if(!['play'].includes(S.screen))hush();sidePanel();
  if(['notes','pro','share','lesson'].includes(S.screen)){top.innerHTML=tray.innerHTML='';over.hidden=false;over.innerHTML=S.screen==='notes'?notebook():S.screen==='pro'?proCard():S.screen==='share'?shareCard():lessonCard();over.scrollTop=0;if(S.screen==='share')requestAnimationFrame(()=>document.fonts.ready.then(drawShare));return}
  if(S.screen==='intro'){
    const st=S.step===STORY;top.innerHTML=`${btn('home','Home','small')}<span class="brand">Called Shot</span>${st?soundBtn():btn('tobrief','Skip story','small')}`;
    tray.innerHTML=st?brief():`<div class="home intro"><div class="dots" role="img" aria-label="Part ${S.step+1} of 3">${[0,1,2].map(i=>`<i class="${i===S.step?'on':''}"></i>`).join('')}</div>${[
      `<h2>These pitches really happened</h2><p>Every one was thrown in a big-league game, some as far back as ${years()[0]}. You call them all from here, at ${PARK.name}.</p>`,
      `<h2>You’re the catcher</h2><p>You see what he saw: the hitter, the runners, the outs and the count. Read the scout’s report, then make the call.</p>`][S.step]}<div class="btns">${S.step?btn('back','Back'):''}${btn('nextintro','Next','go')}</div></div>`;return}
  if(S.screen==='choose'){
    top.innerHTML=btn('home','Back','small')+`<span class="brand">${MODES[S.mode][0]}</span>${soundBtn()}`;
    tray.innerHTML=`<div class="home"><h2>Choose your pitcher</h2><div class="arms">${D.games.slice(0,-1).map((q,i)=>btn('arm',`<b>${esc(nm(q.pid))}</b><span>${q.away} at ${q.home}, ${nice(q.date,1)}</span>`,i===S.g?'on':'',`data-g="${i}" aria-pressed="${i===S.g}"`)).join('')}</div>
      ${S.mode==='duel'?`<h2>Who’s playing?</h2><div class="names"><label>Player 1<input id="n0" maxlength="12" value="${esc(S.names[0])}" autocomplete="off"></label><label>Player 2<input id="n1" maxlength="12" value="${esc(S.names[1])}" autocomplete="off"></label></div>${btn('begin','Play ball','go')}`:btn('begin','Begin practice','go')}</div>`;return}
  if(S.screen==='end'&&S.mode==='daily'){top.innerHTML=tray.innerHTML='';return endCard()}
  const p=pitch(),a=AB(),duel=S.mode==='duel',cage=S.mode==='cage';
  top.innerHTML=hud(p);
  $('who').innerHTML=`<b>${esc(nm(a.id))}</b><span>v ${esc(last(G().pid))}, ${G().date.slice(0,4)}</span>`;
  if(S.screen==='scout'){
    over.hidden=false;over.innerHTML=`<div class="scout"><header><div><h2>Scouting report</h2><p>At the plate: <b>${esc(nm(a.id))}</b>. On the mound: <b>${esc(nm(G().pid))}</b>, ${G().away} at ${G().home}, ${nice(G().date,1)}.</p></div></header><div id="report">${scoutBody()}</div>${btn('ready','Back to the at-bat','go')}</div>`;return}
  if(S.screen==='pass'){over.hidden=false;over.innerHTML=`<div class="scout pass"><h2>Pass it to ${esc(S.names[1])}</h2><p>${esc(S.names[0])}’s call is locked. No peeking.</p>${btn('passed',`I’m ${esc(S.names[1])}`,'go')}</div>`;return}
  if(S.screen==='end'){return endCard()}
  if(['scene','drop','recap'].includes(S.phase)){tray.innerHTML=storyCard();if(S.phase==='recap')$('prompt').textContent=`Earlier in this at-bat: ${S.back+1} of ${shown().length}`;return}
  if(['call','aim','plan'].includes(S.phase)){
    if(S.phase!=='aim')pcCall();tray.innerHTML=padCard();if(WIDE&&S.phase==='plan'){DH=0;if(S.mode==='guide'){$('coach').hidden=false;$('coach').innerHTML=COACH.plan()}}else if(S.phase==='plan'){dr.innerHTML=drawer();dr.hidden=false;DH=dr.offsetHeight}else if(shown().length)$('past').innerHTML=chips(99);
    if(S.phase==='aim')$('prompt').innerHTML=S.oops?esc(S.oops):'<i>2</i>Choose your location';
    if(S.mode==='guide'&&S.phase!=='plan'){$('coach').hidden=false;$('past').innerHTML='';$('coach').innerHTML=COACH[S.phase]()}
    return}
  if(S.phase==='sent'){tray.classList.add('busy');return}
  if(S.phase==='flight'){$('prompt').textContent=duel?'Here it comes…':`You called ${NAME[S.log[S.log.length-1].t].toLowerCase()}. Here it comes…`;tray.classList.add('busy');return}
  if(S.phase==='reveal'){
    const rs=S.log.filter(r=>r.i===S.i),r=rs[0],row=(n,x)=>`<div class="call ${x.ok?'yes':''}"><span>${n}</span><em>${x.pts}</em><b>${mark(x.right)}${SHORT[x.t]}</b><small>${Math.round(x.inch)} in. away</small></div>`,end=S.i===S.q.length-1,newAb=!end&&S.q[S.i+1][0]!==cur()[0];
    tray.innerHTML=`<div class="res"><div class="threw"><canvas width="96" height="96" data-ball="${p.t}"></canvas><div><span>He threw</span><b>${NAME[p.t]}, ${Math.round(p.v)}</b></div><small>What happened<b>${outcome()}</b></small></div>${duel?`<div class="calls">${row(esc(S.names[0])+' called',rs[0])+row(esc(S.names[1])+' called',rs[1])}</div>`:`${versus(r)}<p class="why">${why(r)}</p>`}${btn('next',S.mode==='guide'?'Now play for real':!duel&&lastOfHitter()?'How he set him up':end?'See the score':newAb?'Next hitter':'Next pitch','go')}</div>`;
    if(cage&&!WIDE){dr.innerHTML=clues(r);dr.hidden=false;dr.classList.toggle('up',proj(plateCam(),[p.x,PY,p.z])[1]>H-dr.offsetHeight-50)}return}
}

/* one pitch, both calls, both parts: what was called, points for the pitch, points for the spot, the total */
function versus(r){const cell=v=>`<td><i><u style="width:${v*2}%"></u></i>${v}</td>`,row=(n,x,c)=>`<tr class="${c}"><th>${n}</th><td class="pt"><i class="dot" style="background:${COL[x.t]}"></i>${SHORT[x.t]}</td>${cell(x.pp)}${cell(x.sp)}<td><b>${x.pts}</b></td></tr>`;return `<table class="vs"><thead><tr><th></th><th>Called</th><th>Pitch</th><th>Location</th><th>Total</th></tr></thead><tbody>${row('You',r,'me')}${row('Data',r.data,'')}</tbody></table>`}
/* ---------- the wide layout's side panel: the scout's look, then every pitch so far with both parts of both scores ---------- */
function sheet(){const duel=S.mode==='duel',cage=S.mode==='cage',n=S.q.length,rows=n<=12&&!cage?S.q.map((_,i)=>i):S.log.map(r=>r.i).filter((v,i,a)=>a.indexOf(v)===i).slice(-10),L=seen(),A=duel?S.names.map(esc):['You','The data'];
  const two=x=>x?`<td class="pp">${x.pp}</td><td class="pp">${x.sp}</td><td class="tt" style="background:${tier(x.pts)[2]};color:${tier(x.pts)[3]}">${x.pts}</td>`:'<td class="pp"></td><td class="pp"></td><td class="tt no"></td>';
  if(cage&&!rows.length)return '';const you=L.filter(r=>r.who===0),them=duel?L.filter(r=>r.who===1):you.map(r=>r.data),add=(a,k)=>num(sum(a.map(r=>r[k])));
  return `<section class="sheet"><h3>${duel?'Scoreboard':cage?'Last pitches':S.mode==='ab'?'This at-bat':'Your scorecard'}</h3><table><thead><tr><th></th><th></th><th colspan="3">${A[0]}</th><th colspan="3">${A[1]}</th></tr><tr class="sub"><th></th><th>He threw</th><th>Pitch</th><th>Loc.</th><th></th><th>Pitch</th><th>Loc.</th><th></th></tr></thead><tbody>${rows.map(i=>{const r=you.find(x=>x.i===i),o=duel?L.find(x=>x.i===i&&x.who===1):r&&r.data;return `<tr class="${i===S.i&&!r?'now':''}"><th>${i+1}</th><td class="pt">${r?`<i class="dot" style="background:${COL[r.real]}"></i>${SHORT[r.real]}`:i===S.i?'Now':''}</td>${two(r)}${two(o)}</tr>`}).join('')}${cage?'<tr><th></th><td class="pt"></td><td></td><td></td><td class="tt no"></td><td></td><td></td><td class="tt no"></td></tr>'.repeat(Math.max(0,8-rows.length)):''}</tbody><tfoot><tr><th></th><td>Total</td><td>${add(you,'pp')}</td><td>${add(you,'sp')}</td><td class="tt">${add(you,'pts')}</td><td>${add(them,'pp')}</td><td>${add(them,'sp')}</td><td class="tt">${add(them,'pts')}</td></tr></tfoot></table></section>`}
const worth=()=>`<section class="sheet"><h3>What a call is worth</h3><table class="worth"><tbody>${[['The right pitch',50],['The same kind of pitch',20],...RINGS.map(([q,n])=>[`Within ${q} inches of the spot`,n])].map(([a,b])=>`<tr><td>${a}</td><td><b>${b}</b></td></tr>`).join('')}</tbody></table></section>`;
function sidePanel(){const s=$('side');if(!WIDE||S.screen!=='play'){s.innerHTML='';return}
  const r=S.phase==='reveal'&&S.mode==='cage'?S.log.find(x=>x.i===S.i):null,busy=S.phase==='recap'||S.phase==='drop'||S.phase==='scene';
  s.innerHTML=`<section class="scoutbox"><h3>${r?'':busy?`Next: your scout on ${esc(last(AB().id))}`:`Your scout on ${esc(last(AB().id))}`}</h3>${r?clues(r):drawer()}</section>${S.mode==='guide'?worth():sheet()}`}

function endCard(){
  if(S.mode==='daily'){const o=$('over');o.hidden=false;o.innerHTML=dailyEnd();o.scrollTop=0;document.fonts.ready.then(()=>requestAnimationFrame(showCard));return}
  const over=$('over'),duel=S.mode==='duel',ab=S.mode==='ab',daily=S.mode==='daily',rows=S.log.filter(r=>r.who===0),you=total(0),them=duel?total(1):dataTotal(),top=Math.max(0,...S.log.map(r=>r.pts)),max=rows.length*100;
  const missed={};rows.filter(r=>!r.right).forEach(r=>{(missed[r.real]||=[]).push(r)});const worst=Object.entries(missed).sort((a,b)=>b[1].length-a[1].length)[0];
  const lesson=!duel&&worst?(()=>{const r=worst[1][0],s=G().abs[r.ab].s,q=groupOf(r.b,r.k),m=mixOf(s,(b,k)=>groupOf(b,k)===q);return `<section class="card"><h3>The one that fooled you</h3><p><b>${NAME[worst[0]]}</b>, missed ${worst[1].length} of ${rows.filter(x=>x.real===worst[0]).length}. His mix to ${s==='R'?'righties':'lefties'}, ${{level:'level count',him:'when he’s ahead',you:'when the hitter’s ahead',two:'two strikes'}[q]}:</p>${bars(m,worst[0])}</section>`})():'';
  const vs=you>them?'You beat the data':you<them?'The data had you':'All square',head=ab?`${esc(last(AB().id))}: ${outcome().toLowerCase()}`:duel?(you===them?'All square':esc(S.names[you>them?0:1])+' wins'):vs;
  const table='';
  over.hidden=false;over.innerHTML=`<div class="scout end"><header><div><h2>${head}</h2><p>${ab?`${vs}. ${esc(nm(G().pid))} to ${esc(nm(AB().id))}, ${G().away} at ${G().home}, ${nice(G().date,1)}.`:daily?`${nice(day())}. ${esc(nm(G().pid))}, ${G().away} at ${G().home}, ${nice(G().date,1)}.`:MODES[S.mode][0]}</p></div></header>
   <div class="big"><div><b>${num(you)}</b><span>${duel?esc(S.names[0]):`of ${num(max)}`}</span></div><div><b>${num(them)}</b><span>${duel?esc(S.names[1]):'The data'}</span></div><div><b>${top}</b><span>Best pitch</span></div><div><b>${daily?streak():rows.filter(r=>r.right).length+'/'+rows.length}</b><span>${daily?'Day streak':'Pitches right'}</span></div></div>
   <div class="cards two"><section class="card"><h3>${duel?'Hot zones':'Your hot zone'}: average points where you called it</h3><div class="${lesson?'pair':'solo'}"><div>${myZone()}</div>${lesson?`<div class="boardbox wide">${board()}</div>`:''}</div></section><div class="stack">${table}${lesson||`<section class="card boardbox">${board()}</section>`}</div></div>
   <div class="btns">${ab?btn('mode','Another at-bat','go','data-m="ab"')+btn('home','Home'):btn('again','Play again','go')+btn('choose','Change pitcher')}</div></div>`;
}
/* ---------- flow ---------- */
/* the full report opens over the game; nothing runs while it is up */
function scout(){stopPlan();S.screen='scout';ui()}
function ready(){S.screen='play';S.phase='call';zoomTo(0);ZT=0;ui()}
const PLAN=8;let planT;const BASE=SPEED,stopPlan=()=>{clearTimeout(planT);clearInterval(planT);S.back=null;SPEED=BASE};
/* a new hitter: the wide shot, how he got to this count, eight seconds on where he hurts you, then the call */
function scene(){stopPlan();epoch++;anim=null;S.screen='play';S.phase='scene';S.call=S.aim=S.hover=null;S.fresh='';S.scoutTab='you';S.scoutCount=S.scoutPitch=null;S.clock=PLAN;ZA=ZB=0;$('burst').hidden=true;sfx.page();ambience(true);ui();planT=setTimeout(step,(calm?600:S.mode==='guide'?3200:1700)/SPEED)}
function step(){stopPlan();if(S.phase!=='scene'||S.screen!=='play')return;S.phase='drop';ui();const go=()=>shown().length?replay(true):toplan();if(calm)return toplan();SW=null;run(650,(k,now)=>{const b=plateCam(),c=blend({...b,y:-20,z:9,pitch:-.12},b,ease(k));backdrop(c,ON());pit(g,c,REST_T);plate(c);bat(c,now)},go)}
/* the pitches before yours in full: windup, flight, his real swing or take, the call. One pace, whether it plays by itself before a new hitter (auto) or from the replay button */
function replay(auto){stopPlan();epoch++;anim=null;const rows=shown(),N=rows.length;S.phase='recap';ZA=ZB=0;SPEED=BASE*(N<3?1.15:N<5?1.4:N<7?1.7:2.2);
  const one=i=>{S.back=i;S.landed=false;$('burst').hidden=true;ui();ease0=1;const p=pitch(),s=AB().s,hand=HAND(p.t),w=spinOf(p.t,G().info[p.t]),slow=calm?1:flyMs(p.v),set=calm?1:SET,tip=/foul/.test(p.d)&&p.d!=='foul_tip',met=/foul|hit_into/.test(p.d)&&p.d!=='foul_tip',sw=swung(p),under=p.z>(p.top+p.bot)/2?-.34:.34,done=rows.slice(0,i);
    SW={at:met||!sw?[p.x,PY,p.z]:[clamp(p.x,-1.1,1.1),PY,clamp(p.z+under,1,4)],take:!sw,t0:performance.now()+(set+slow)/SPEED};relAt=performance.now()+set/SPEED;
    const scene_=(c,now,t)=>{backdrop(c,ON());pit(g,c,t);plate(c);zoneBox(c,p,false);dots(c,done);bat(c,now)};
    run(set+slow,(k,now)=>{const ms=k*(set+slow),t=clamp((ms-set)/slow,0,1),c=plateCam();scene_(c,now,t>0?Math.max(.0001,tau(now)):Math.min(0,tau(now)));fly(c,p,hand,t,w);
      if(i&&ms<260&&!calm){g.fillStyle=`rgba(250,248,243,${.75*(1-ms/260)})`;g.fillRect(0,0,W,H)}},
    ()=>{S.landed=true;ui();{const c=plateCam(),q=proj(c,[p.x,PY,p.z]);impact(q[0],q[1],9)}const nx=AB().p[i+1];if(tip)sfx.nick();else{if(sw)sfx.whoosh();sfx.mitt(.8,p.v)}burst(`<b>${nx[7]}-${nx[8]}</b><span>${REAL[p.d]||'In play'}</span>`,sw||p.d==='called_strike'?'hit':'miss');
      const fw=spinOf('FF',{ivb:16}),d=s==='R'?1:-1;run((i===N-1?1300:1100)*(calm?SPEED:1),(k,now)=>{const c=plateCam(),q=proj(c,[p.x,PY,p.z]),R=Math.max(8,c.f/q[2]*.13),u=clamp(k*2.4,0,1);scene_(c,now,tau(now));if(tip&&u<1)ballAt(q[0]+d*W*.62*u,q[1]-H*.95*u+H*.35*u*u,R*(1+u*1.6),fw,u*20);else if(!tip&&k<.3)ballAt(q[0],q[1],R,w,.4,COL[p.t]);if(tip||k>=.3)dots(c,rows.slice(0,i+1));label(`${NAME[p.t]}, ${Math.round(p.v)}`,clamp(q[0],10,W-10),clamp(q[1]+(q[1]>H*.6?-26:26),70,H-14),COL[p.t],14)},()=>i+1<N?one(i+1):auto===true?toplan():plan(0))})};one(0)}
/* your turn: the pitches are live straight away. For a new hitter the scout's drawer is open too, and shuts itself after eight seconds */
function toplan(){if(!['scene','drop','recap'].includes(S.phase))return;stopPlan();epoch++;anim=null;bgKey='';SW=null;relAt=0;ease0=1;plan(['guide','cage'].includes(S.mode)?0:PLAN)}
function plan(sec){stopPlan();S.phase='plan';S.call=S.aim=S.hover=null;S.clock=sec;$('burst').hidden=true;ui();zoomTo(1);if(!sec)return;const f=$('fuse');if(f){f.style.transition='none';f.style.width='100%';f.getBoundingClientRect();f.style.transition=`width ${sec/SPEED}s linear`;f.style.width='0%'}planT=setTimeout(()=>{S.clock=0;gocall()},sec*1000/SPEED)}
function gocall(){stopPlan();if(S.phase!=='plan')return;const f=firstCall();S.phase='call';S.call=S.aim=S.hover=null;zoomTo(0);if(f)return acts.pitch({dataset:{t:f}});ui()}
/* the pitch tapped on the front page waits through the briefing and the look at the hitter, then only needs its spot. With PitchCom on, you choose again from its two */
const firstCall=()=>S.mode==='daily'&&!S.i&&!S.log.length&&!S.pc&&!S.back?CS.call||'':'';
const lastOfHitter=()=>S.i===S.q.length-1||S.q[S.i+1][0]!==cur()[0];

/* the last pitches of a few at-bats, in order, so each one plays through to how it ended. null = every at-bat, shuffled */
const deck=(gi,sizes,seed)=>{const r=mulberry(seed),pool=D.games[gi].abs.map((a,i)=>({i,n:a.p.length,on:a.st.some(q=>q[1].some(Boolean))}));for(let i=pool.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  const tail=(a,n)=>Array.from({length:n},(_,k)=>[a.i,a.n-n+k]);if(!sizes)return pool.flatMap(a=>tail(a,a.n));const got=[];sizes.forEach((n,k)=>{const free=pool.filter(a=>a.n>=n&&!got.some(x=>x[0]===a)),a=(k<2&&free.find(a=>a.on))||free[0];got.push([a,n])});return got.sort((a,b)=>a[0].i-b[0].i).flatMap(([a,n])=>tail(a,n))};
/* the daily ten is chosen on the server; Pass the phone deals its own five the same way */
const FIVE=5, mixDeck=(gi,total,whole,seed)=>Rules.mixDeck(D.games[gi],total,whole,seed);
function begin(q,log=[]){Object.assign(S,{used:{},q,i:log.length,log,held:null,who:0});scene()}
/* any at-bat, not one you had lately */
function surprise(){const was=store.get('seen',[]),all=D.games.slice(0,-1).flatMap((q,gi)=>q.abs.map((a,i)=>[gi,i,q.pk+'-'+i,a.p.length])).filter(a=>a[3]>=3&&!was.includes(a[2])),a=all[Math.floor(Math.random()*all.length)];store.set('seen',[a[2],...was].slice(0,120));S.mode='ab';S.g=a[0];begin(D.games[a[0]].abs[a[1]].p.map((_,n)=>[a[1],n]))}
function lock(){
  if(S.phase!=='aim'||!S.aim)return;const r3=v=>Math.round(v*1000)/1000,c={t:S.call,x:r3(S.aim.x),z:r3(S.aim.z)};S.hover=null;S.pcUsed=!!helpNow();if(S.mode==='daily')return send(c);
  if(S.mode==='duel'&&S.who===0){S.held=c;S.screen='pass';S.phase='wait';sfx.lock();return ui()}
  const calls=S.mode==='duel'?[S.held,c]:[c];S.call=null;S.aim=null;if(S.mode!=='duel')S.pcUsed?radio.bip():radio(c);throwIt(calls);
}
/* today's ten: the call goes to the server, which scores it, keeps it, and only then says what he threw. A lost reply can be sent again: the first call stands */
async function send(c){S.phase='sent';S.oops='';sfx.lock();const pc=S.pcUsed;ui();pc?radio.bip():radio(c);const slow=setTimeout(()=>{if(S.phase==='sent')$('prompt').textContent='Sending your sign…'},350);let r=null,code=0;
  try{const q=await fetch('/api/called-shot/call',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:day(),i:S.i,...c,pc,kept:CS.kept}),signal:AbortSignal.timeout?AbortSignal.timeout(12000):undefined});code=q.status;r=await q.json()}catch(e){}
  clearTimeout(slow);if(S.phase!=='sent')return;if(code===409)return location.reload();
  if(code!==200||!r||!r.entry){S.phase='aim';S.oops=code===410?'This ten has closed. A new one is waiting on the home page.':code===429?r.error:'Your sign didn’t get through. Try that again.';return ui()}
  for(const [k,a] of r.abs)D.games[0].abs[k]=a;CS.kept=r.kept;const e=r.entry,mine=judge({t:e.t,x:e.x,z:e.z},pitch());if(mine.pts!==e.pts)console.error('[score] server and game disagree',e.pts,mine.pts);
  S.call=S.aim=null;S.pcUsed=!!e.pc;throwIt([{t:e.t,x:e.x,z:e.z}])}
function next(){if(S.phase==='reveal'&&S.screen==='play'&&!['guide','duel'].includes(S.mode)&&lastOfHitter()){$('burst').hidden=true;S.screen='lesson';sfx.page();return ui()}S.screen=S.screen==='lesson'?'play':S.screen;$('burst').hidden=true;S.call=S.aim=S.held=null;S.who=0;
  if(S.mode==='guide'){store.set('intro3',1);const m=S.then||'daily';S.then='';return go(m)}
  if(S.i<S.q.length-1){const ab=cur()[0];S.i++;if(cur()[0]!==ab)return scene();S.phase='call';ZA=ZB=0;return ui()}
  if(S.mode==='daily')sfx.done();
  if(S.mode==='cage'){S.q=deck(S.g,null,Date.now());S.i=0;S.log=[];return scene()}
  S.screen='end';ui()}
function go(m){S.mode=m;S.g=0;if(m==='daily'){const k=day();S.runDay=k;S.q=CS.q;if(CS.done&&!card.days[k]){card.days[k]={p:Rules.groupsOf(CS.log),data:sum(CS.log.map(r=>r.data.pts)),badge:badgeOf(CS.log),pc:CS.log.some(r=>r.pc)};store.set('card3',card)}if(card.days[k]&&(CS.done||!CS.log.length)){S.res=k;S.log=CS.log;S.screen='end';return ui()}
  const mine=CS.ok?null:store.get('run',null),log=CS.log.length?CS.log:mine&&mine.day===k?mine.log:[];if(!CS.log.length&&log.length)CS.kept=false;return begin(CS.q,log)}
  if(m==='ab')return surprise();S.screen='choose';ui()}
/* the practice pitch sits at the end of the pack: a real one with a man on first, second pitch, where the scout's own call is right */
const guide=()=>{S.g=D.games.length-1;return S.q=[[0,1]]};
let briefed=false; // the briefing shows once each time the game is opened. A first visit gets two story pages before it and is offered a practice pitch
const STORY=2;
function intro(then,step=0){S.then=then;S.mode='guide';guide();S.log=[];S.who=0;S.step=step;S.t0=performance.now();S.phase='wait';S.screen='intro';ui()}
const enter=m=>m==='daily'&&(CS.done||card.days[day()])?go(m):briefed?go(m):intro(m,store.get('intro3',0)?STORY:0);
const acts={
  back(){S.step--;ui()}, nextintro(){S.step++;S.t0=performance.now();ui()}, tobrief(){S.step=STORY;S.t0=performance.now();ui()}, tryone(){briefed=true;begin(guide())}, goplay(b){briefed=true;if(b&&b.dataset.pc){S.pc=b.dataset.pc==='1';store.set('pitchcom',S.pc);S.pcSaid=''}store.set('intro3',1);const m=S.then||'daily';S.then='';go(m)},
  gocall(){gocall()}, toplan(){toplan()}, step(){step()}, replay(){replay()}, report(){scout()}, scout(){S.phase==='plan'?gocall():plan(0)}, retry(){location.reload()}, onward(){next()}, notes(){S.was=S.screen;S.screen='notes';ui()}, unnotes(){if(CS.open||S.was==='load')return acts.home();S.screen=S.was;ui()},
  pro(){S.was=S.screen;S.screen='pro';ui()}, unpro(){S.want='';S.screen=S.was;ui()}, share(){S.was=S.screen;S.screen='share';ui()}, unshare(){keepName();S.screen=S.was;ui()},
  savepic(b){const w=b.dataset.w,f=PIC[w];if(!f)return;const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=`called-shot-${resDay()}-${w}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);$('sharemsg').textContent='Saved to your downloads.'},
  async sendpic(){const f=PIC.tall;if(!f)return;try{await navigator.share({files:[new File([f],'called-shot.png',{type:'image/png'})],text:shareText()+'\n'+shareLink()})}catch(e){if(e.name!=='AbortError')$('sharemsg').textContent='Sharing was blocked here. Copy the message instead.'}},
  help(){intro(CS.mode,STORY)},
  home(){location.href='/called-shot'},
  sound(b){S.sound=!S.sound;store.set('sound',S.sound);if(!S.sound)hush();ambience(S.sound);b.outerHTML=soundBtn()},
  mode(b){const m=b.dataset.m;if(!CS.pro){S.want=m;return acts.pro()}if(m==='ab'&&CS.mode==='ab')return surprise();location.href='/called-shot/play?mode='+m},
  pcom(){if(!S.pc&&S.mode==='daily'&&S.pcAsk!==S.i&&!S.log.some(r=>r.pc)){S.pcAsk=S.i;$('coach').hidden=false;$('coach').innerHTML='<b>Want some help?</b> PitchCom gives you two pitches and where to look. Today’s round then counts on the PitchCom board. Press it again to turn it on.';return}S.pc=!S.pc;store.set('pitchcom',S.pc);S.pcSaid='';if(S.pc)pcCall();else hush();ui()}, pcretry(){S.pcSaid='';ui()}, sayagain(){if(!S.sound){S.sound=true;store.set('sound',true);ambience(true);ui()}const h=helpNow();if(h)sayHint(h)},
  arm(b){S.g=+b.dataset.g;keepNames();ui()},
  begin(){keepNames();begin(S.mode==='duel'?mixDeck(S.g,FIVE,1,Date.now()):deck(S.g,null,Date.now()))},
  set(b){S[b.dataset.k]=b.dataset.v;$('report').innerHTML=scoutBody();sfx.tap()},
  ready(){ready()},
  pitch(b){if(!['call','aim','plan'].includes(S.phase))return;stopPlan();CS.call='';S.call=b.dataset.t;S.phase='aim';S.aim=S.hover=null;if(ZB)zoomTo(0);sfx.tap();buzz(8);ui()},
  passed(){S.screen='play';S.who=1;S.phase='call';ZA=ZB=0;ui()}, next(){next()}, choose(){S.screen='choose';ui()},
  again(){begin(mixDeck(S.g,FIVE,1,Date.now()))},
  async copy(b){try{await navigator.clipboard.writeText(shareText()+'\n'+shareLink());b.textContent='Copied'}catch(e){b.textContent='Copy was blocked here'}}
};
function keepName(){const e=$('me');if(e){store.set('name',e.value.trim().replace(/[:\n]/g,'').slice(0,16))}}
document.addEventListener('input',e=>{if(e.target.id==='me')keepName()});document.addEventListener('change',e=>{if(e.target.id==='me'&&S.screen==='share')ui()});
document.addEventListener('submit',e=>{if(e.target.id==='post'){e.preventDefault();postName(e.target)}});
function keepNames(){[0,1].forEach(i=>{const e=$('n'+i);if(e&&e.value.trim())S.names[i]=e.value.trim()})}
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled){if(b.dataset.act!=='set'&&b.dataset.act!=='pitch')sfx.tap();acts[b.dataset.act](b);return}if(e.target.closest('a,input,textarea,label,summary'))return;tapOn(e)});
/* a tap anywhere moves things on: past the replay, or past a result once it has been up a moment */
function tapOn(e){if(S.screen!=='play')return;if(S.phase==='scene')return step();if(S.phase==='drop'||S.phase==='recap')return toplan();if(S.phase==='reveal'&&performance.now()-S.shownAt>350)return next();if((S.phase==='call'||S.phase==='plan')&&e.target===cv){const q=document.querySelector('.pad');if(q){q.classList.remove('hey');void q.offsetWidth;q.classList.add('hey')}}}
/* the crowd fades in on the first touch, which is also when a phone lets a page make sound */
addEventListener('pointerdown',()=>ambience(true),{once:true});document.addEventListener('visibilitychange',()=>{if(ac)document.hidden?ac.suspend():S.sound&&ac.resume()});
let down=false;const spot=e=>{const r=cv.getBoundingClientRect();return toWorld(e.clientX-r.left,e.clientY-r.top)},aimAt=e=>{S.aim=spot(e);dirty=true},onField=()=>S.screen==='play'&&S.phase==='aim';
cv.addEventListener('pointerdown',e=>{if(!onField())return;down=true;try{cv.setPointerCapture(e.pointerId)}catch(x){}aimAt(e)});
cv.addEventListener('pointermove',e=>{if(down)aimAt(e);else if(e.pointerType==='mouse'&&onField()&&!S.aim)S.hover=spot(e)});cv.addEventListener('pointerup',()=>{if(down){down=false;lock()}});cv.addEventListener('pointercancel',()=>{down=false;S.aim=null;dirty=true});cv.addEventListener('pointerleave',()=>{S.hover=null});
document.addEventListener('keydown',e=>{const go=e.key==='Enter'||e.key===' ';if(/INPUT|TEXTAREA|SUMMARY/.test(e.target.tagName))return;if(S.screen==='lesson'){if(go&&e.target.tagName!=='BUTTON'){e.preventDefault();next()}return}if(S.screen!=='play')return;const n=+e.key;if(['call','aim','plan'].includes(S.phase)&&n>=1&&n<=G().types.length){const b=document.querySelector(`.pad [data-t="${G().types[n-1]}"]`);b&&acts.pitch(b);S.aim={x:0,z:2.5};dirty=true;return}
  const m={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(m&&S.phase==='aim'){e.preventDefault();const a=S.aim||{x:0,z:2.5};S.aim={x:clamp(a.x+m[0]*.12,-2.2,2.2),z:clamp(a.z+m[1]*.12,.1,5.2)};dirty=true}
  if(go&&(e.target.tagName!=='BUTTON'||!e.target.isConnected)){e.preventDefault();if(S.phase==='aim'&&S.aim)lock();else if(S.phase==='scene')step();else if(S.phase==='drop'||S.phase==='recap')toplan();else if(S.phase==='plan')gocall();else if(S.phase==='reveal')next()}});
/* ---------- loop ---------- */
let lastBalls=0;function loop(now){try{if(FX.length)dirty=true;draw(now);if(FX.length)fxDraw(now);const w=$('no3d'),bad=no3d();if(w.hidden===bad){w.hidden=!bad;bgKey='';dirty=true}if(now-lastBalls>33){lastBalls=now;document.querySelectorAll('canvas[data-ball]').forEach(c=>{if((calm||anim)&&c.dataset.done)return;const t=c.dataset.ball;paintBall(c,spinOf(t,G().info[t]||{}),calm?.4:now/1000*2.2);c.dataset.done=1})}}catch(e){console.error(e)}requestAnimationFrame(loop)}
const boot=()=>{$('no3d').innerHTML=NO3D;readChallenge();size();if(CS.open==='notes'){S.was='load';S.screen='notes';ui()}else enter(CS.mode);$('load').hidden=true;requestAnimationFrame(loop)};
setTimeout(()=>{try{const t=performance.now();Park3D.build($('park3d'));window.__built=Math.round(performance.now()-t)}catch(e){console.error('[Park3D]',e);Park3D.st.state='failed';$('park3d').style.display='none'}bgKey='';dirty=true;0},60);
/* the figure, the font and (for Pro rounds) the games arrive first, then the briefing */
(async()=>{const say=t=>{$('load').querySelector('p').textContent=t};
  try{if(CS.mode!=='daily'&&!CS.open){const r=await fetch('/api/called-shot/pack');if(!r.ok)throw Error('pack '+r.status);const k=await r.json();D.games=[...k.games,D.games[1]];Object.assign(D.names,k.names);Object.assign(D.hot,k.hot)}}catch(e){console.error('[pack]',e);return say('The games didn’t load. Check your connection and reload the page.')}
  await Promise.race([Promise.all([Arm3D.warm(),document.fonts.load('900 20px "Red Hat Display"')]).catch(()=>{}),new Promise(r=>setTimeout(r,20000))]);boot()})();
if(CS.dev)window.__game={snd:()=>({ac,bus,SMP,bed}),radio,VOICE,frame(ms){S.t0=0;window.__film=0;const c=anim;anim=null;draw(ms);anim=c;window.__film=1},begin,sfx,ambience,mixDeck,danger,lessonOf,LESSON,levelOf,shareImage,playerCard,sayCall,saySpot,spoken:()=>S.pcSaid,outcome,judge,grade,why,surprise,streak,fx:()=>FX.length,shareText,shareLink,readChallenge,badgeOf,wideImage,dayPts,total,pitchScores,resDay,card:()=>card,park(){const c=wideCam(.3),t=performance.now();for(let i=0;i<30;i++){Park3D.render({...c,yaw:c.yaw+i*.002},W,H,DPR,null,boardText);Park3D.finish()}bgKey='';return (performance.now()-t)/30},pst:Park3D.st,Park3D,arm(){const c=plateCam(),t=performance.now();for(let i=0;i<40;i++)Arm3D.draw(g,c,arm(pitch().t),-1+i/20,DPR,W,H);g.getImageData(0,0,1,1);bgKey='';return (performance.now()-t)/40},info:Arm3D.info,HAND,bench(){const c=wideCam(.3),t=performance.now();for(let i=0;i<30;i++)drawPark(bgx,c,W,H,null);bgKey='';return (performance.now()-t)/30},S:()=>S,plateCam,proj,pitch,PY,judge,D,CS,ST,ON,AB,G,deck,dataCall,seedOf,NAME,EVENT,REAL,go,guide,sw:()=>SW,film(t,o={}){const c=plateCam(),p=pitch();window.__film=1;backdrop(c,ON());pit(g,c,.35);plate(c);zoneBox(c,p,false);Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t,at:[p.x,PY,p.z],idle:0,...o},DPR,W,H)}};
