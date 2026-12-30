/* ---------- batting: guess the kind of pitch, then swing or let it go ----------
   Runs on the same ballpark, players, sound and helpers as the catcher's game (build.mjs joins them). Scores come from src/lib/called-shot/batting.ts.
   A pitch is blank here until it has been guessed: the server fills it in then (api/called-shot/bat). */
const {LEVELS,KINDS,KIND_NAME,kindShares,inZone,windowOf,contactOf,onTime,batScore}=Rules;
const KCOL={'fastballs':'#B8391F','breaking balls':'#245A99','slower pitches':'#137959'},kindOf=t=>KIND[t],ORDER=['easy','medium','hard'];
const V={screen:'load',level:CS.level,phase:'idle',guess:null,log:[],look:store.get('batlight','sunset'),t0:0,tap:0,msg:''};
S.screen='play';const L=()=>LEVELS[V.level],waiting=()=>V.phase==='guess'||V.phase==='wait';
/* q lists [at-bat, pitch]. Each at-bat has its own pitcher and ballgame, so the shared code is pointed at the right one as the round moves on */
const go=i=>{S.i=i;S.g=CS.q[i][0];SW=null;relAt=0;bgKey=''};S.q=CS.q.map(([,j])=>[0,j]);go(0);
const newMan=()=>cur()[1]===0;
/* the round, kept in this browser: the scores, and the at-bats as far as they have been seen */
const KEY='bat.'+V.level,save=()=>store.set(KEY,{day:CS.day,pts:sum(V.log.map(r=>r.pts)),n:V.log.length,log:V.log,seen:D.games.slice(0,S.g+1).map(g=>g.abs[0])});
{const k=store.get(KEY,null);if(k&&k.day===CS.day&&Array.isArray(k.log)&&Array.isArray(k.seen)&&k.seen.every((a,i)=>D.games[i]&&a.id===D.games[i].abs[0].id)){V.log=k.log;k.seen.forEach((a,i)=>{D.games[i].abs[0]=a})}}
const TINT={day:null,sunset:'rgba(255,160,95,.1)',night:'rgba(70,95,170,.2)'};
/* colour the figures to match the light, then finish the picture */
const warm=()=>{const t=TINT[V.look];if(t){g.save();g.globalCompositeOperation='source-atop';g.fillStyle=t;g.fillRect(0,0,W,H);g.restore()}};
const setLook=k=>{V.look=k;store.set('batlight',k);if(Park3D.st.state==='on'){Park3D.mood(k);bgKey=''}};

/* ---- the hit. Your guess and your timing decide how well it is struck; the kit's own physics decides where it goes ---- */
const DEG=Math.PI/180;let lastBalls=0;
/* on a wide screen the plate moves left, so the panel never sits over an outside pitch */
const eyeCam=()=>{const c=plateCam();return W>=900&&W>H?{...c,cx:c.cx-W*.085}:c};
function strike(err,p,right,k){
  const a=Math.abs(err)/k,m=AB().s==='R'?1:-1,z=inZone(p),mid=(p.top+p.bot)/2,c=contactOf(err,k);if(c==='miss')return {kind:'miss'};if(c==='foul')return {kind:'foul',ev:78,la:38,deg:m*Math.sign(err)*62};
  const q=1-Math.max(0,a-10)/72,good=right&&z,ev=74+q*(good?35:right?22:z?19:9),la=good?clamp(28+(p.z-mid)*5-(a>50?9:0),16,34):p.z>mid?47:6,deg=m*clamp(err/k/78*36+(p.x*m)*5,-40,40);
  const pts=Flight.path(ev,la,Math.max(1.2,p.z),.33,PARK.elev),fence=Flight.fence(PARK,deg),wall=Flight.fenceHeight(PARK,deg);let over=false,at=-1;for(let i=1;i<pts.length;i++)if(pts[i][1]>=fence){over=pts[i][2]>wall;at=i;break}
  const carry=pts.at(-1)[1];let path=pts;
  if(over){const n=Park3D.landing(pts,deg,at);if(n>0)path=pts.slice(0,n+1)}
  else if(at>0){path=pts.slice(0,at);let [t,s,h]=path.at(-1),v=0;for(let i=0;i<150&&h>.2;i++){t+=1/120;v+=32/120;h=Math.max(.15,h-v/120);s-=.06;path.push([t,s,h])}}
  else{let [t,s]=pts.at(-1),v=(pts.at(-1)[1]-pts.at(-6)[1])/(pts.at(-1)[0]-pts.at(-6)[0])*.62,up=la>40?3:9;path=pts.slice();let h=0,w=up;for(let i=0;i<220&&v>9&&s<fence-3;i++){t+=1/100;v*=.988;s+=v/100;h+=w/100;w-=32/100;if(h<0){h=0;w=Math.abs(w)*.42}path.push([t,s,h+.12])}}
  return {kind:over?'homer':at>0?'wall':la>40?'pop':la<10?'ground':'drive',ev:Math.round(ev),la,deg,path,ft:Math.round(over?carry:Math.min(carry,fence)),over}}
const DID={ball:'let it go for a ball',blocked_ball:'let it go for a ball',called_strike:'let it go for a strike',swinging_strike:'swung and missed',swinging_strike_blocked:'swung and missed',foul:'fouled it off',foul_tip:'fouled it off'};
const HITN={homer:'Home run',wall:'Off the wall',pop:'Fly ball',ground:'Ground ball',drive:'Line drive',foul:'Fouled off',miss:'Swing and miss'};
/* ---- one pitch, start to finish ---- */
function throwPitch(wait=0){
  const p=pitch();V.phase='windup';V.tap=0;V.err=null;V.msg='';V.hit=null;V.rel=performance.now()+SET+wait;V.dur=calm?L().ms*1.6/p.v:L().ms/p.v;V.arr=V.rel+V.dur;relAt=V.rel;SW=null;V.res=null;V.said=false;paint()}
function swing(when){if(!['windup','pitch'].includes(V.phase)||V.tap)return;const now=when&&Math.abs(when-performance.now())<200?when:performance.now();if(now<V.rel+40)return;
  const p=pitch(),k=windowOf(V.level,V.guess===kindOf(p.t)),lag=110;V.tap=now;V.err=now+lag-V.arr;V.hit=strike(V.err,p,V.guess===kindOf(p.t),k);const met=V.hit.kind!=='miss';V.at=met?[p.x,PY,p.z]:[clamp(p.x,-1.1,1.1),PY,clamp(p.z+(p.z>(p.top+p.bot)/2?-.34:.34),1,4)];
  V.con=met?clamp(now+lag,V.arr,V.arr+90):now+lag;SW={at:V.at,take:false,t0:V.con};setTimeout(()=>sfx.whoosh(),Math.max(0,V.con-120-now));buzz(8);paint()}
function settleIt(){const p=pitch(),h=V.hit,r=batScore(p,V.guess,V.tap?V.err:null,V.level);V.res={...r,hit:h?{kind:h.kind,ft:h.ft||0}:null};
  V.log.push({...V.res,i:S.i,guess:V.guess,err:V.err,ok:swung(p)===inZone(p)});save()}
function step(now){
  const p=pitch(),hand=HAND(p.t),w=spinOf(p.t,G().info[p.t]||{ivb:16}); // not known until it is guessed
  if(V.phase==='windup'&&now>=V.rel){V.phase='pitch';sfx.release();paint()}
  const met=V.hit&&V.hit.kind!=='miss';
  if(V.phase==='pitch'){
    if(met&&now>=V.con){V.hit.kind==='foul'?sfx.nick():sfx.crack();buzz(met?[25,30,45]:12);if(V.hit.kind!=='foul')shake();const c=eyeCam(),q=proj(c,V.at);if(q)impact(q[0],q[1],Math.max(9,c.f/q[2]*.14),'#FFE2B8',1);settleIt();V.fly=now+(calm?0:70);V.phase='fly';V.crowd=false;paint()}
    else if(!met&&now>=V.arr){if(!V.said){V.said=true;sfx.mitt(1,p.v);if(!V.tap&&!SW)SW={at:[p.x,PY,p.z],take:true,t0:V.arr}}if(now>=V.arr+(V.tap?420:260)){settleIt();land()}}
  }
  if(V.phase==='fly')return flight(now);
  const c=eyeCam();backdrop(c,ON());pit(g,c,['idle','guess','wait'].includes(V.phase)?REST_T:tau(now),waiting()?Math.sin(now/620):0);zoneBox(c,p,waiting());
  if(waiting())past(c);
  const away=!SW&&!['guess','idle','wait'].includes(V.phase)?clamp((now-V.arr)/1000,-1,-.17):-1;
  Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t:SW?(now-SW.t0)/1000:away,at:SW&&SW.at,take:SW?SW.take:false,idle:calm?0:now/1000},DPR,W,H);
  if(V.phase==='pitch'&&now<V.arr+(met?90:0)){fly(c,p,hand,clamp((now-V.rel)/V.dur,0.001,1),w,V.guess===kindOf(p.t)?'#FFB08F':'#fff')}
  if(V.phase==='result'||V.phase==='pitch'&&now>=V.arr&&!met){const q=proj(c,[p.x,PY,p.z]);if(q)ballAt(q[0],q[1],Math.max(8,c.f/q[2]*.13),w,.4,V.phase==='result'?COL[p.t]:null);if(V.phase==='result'&&q)label(`${inZone(p)?'Strike':'Ball'}: ${NAME[p.t].toLowerCase()}, ${Math.round(p.v)}`,q[0],q[1]+(p.z<(p.top+p.bot)/2?30:-30),INK,14)}
  warm()}
function past(c){AB().p.slice(0,cur()[1]).forEach((r,i)=>{const q=proj(c,[r[1],PY,r[2]]);if(!q)return;g.globalAlpha=.9;g.fillStyle='#fff';g.beginPath();g.arc(q[0],q[1],12,0,TAU);g.fill();g.fillStyle=KCOL[kindOf(r[0])];g.beginPath();g.arc(q[0],q[1],10,0,TAU);g.fill();g.fillStyle='#fff';g.font='900 12px "Red Hat Display",sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(i+1,q[0],q[1]+.5);g.globalAlpha=1})}
/* the ball off the bat: the camera stays behind the plate, turns to follow it, and leans in as it carries */
const spotAt=(h,t)=>{const P=h.path;let i=Math.min(P.length-1,Math.floor(t*(P.length-1)/P.at(-1)[0]));while(i<P.length-1&&P[i+1][0]<t)i++;while(i>0&&P[i][0]>t)i--;const a=P[i],b=P[Math.min(P.length-1,i+1)],u=b[0]>a[0]?clamp((t-a[0])/(b[0]-a[0]),0,1):0,s=mix(a[1],b[1],u),z=mix(a[2],b[2],u),d=h.deg*DEG;return [V.at[0]+s*Math.sin(d),PY+s*Math.cos(d),z,s]};
function flight(now){
  const h=V.hit,p=pitch(),foul=h.kind==='foul';if(foul&&!h.path)h.path=Flight.path(h.ev,h.la,Math.max(1.2,p.z),.33,PARK.elev);
  const rate=h.over?1.45:1.7,t=Math.max(0,(now-V.fly)/1000*rate*SPEED),T=Math.min(h.path.at(-1)[0],foul?1.5:9),b=spotAt(h,Math.min(t,T)),c0=eyeCam();
  const e=ease(clamp(t/1.1,0,1)),pos=[mix(0,h.deg*-.09,e),mix(c0.y,-17,e),mix(3,h.la>12?9:13,e)],lead=spotAt(h,Math.min(t+.08,T)),aim=lookCam({f:0,cx:0,cy:0},pos,[lead[0],Math.max(18,lead[1]),lead[2]]);
  const far=clamp((b[3]-120)/260,0,1),c={...c0,x:pos[0],y:pos[1],z:pos[2],yaw:mix(0,aim.yaw,e),pitch:mix(0,clamp(aim.pitch,-.35,.62),e),f:mix(c0.f,Math.min(H*1.25,W*1.35)*(1+far*1.5),e),cx:mix(c0.cx,W/2,e),cy:mix(c0.cy,H*.46,e)};
  backdrop(c,ON());if(t<1.3){pit(g,c,tau(now));Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t:(now-SW.t0)/1000,at:SW.at,take:false,idle:0},DPR,W,H)}warm();
  // a long white tail, then the ball
  let prev=null;for(let i=26;i>=0;i--){const u=t-i*.028;if(u<0)continue;const q=proj(c,spotAt(h,Math.min(u,T)));if(!q){prev=null;continue}if(prev){g.strokeStyle=`rgba(255,255,255,${(.85*(1-i/27)).toFixed(2)})`;g.lineWidth=Math.max(1.5,6*(1-i/27));g.lineCap='round';g.beginPath();g.moveTo(prev[0],prev[1]);g.lineTo(q[0],q[1]);g.stroke()}prev=q}
  const q=proj(c,b);if(q&&t<T+.05)ballAt(q[0],q[1],Math.max(6,c.f/q[2]*.16),spinOf('FF',{ivb:16}),t*9);
  if(h.over&&!V.crowd&&t>T*.55){V.crowd=true;sfx.cheer(1)}
  const n=$('feet');if(!foul){n.hidden=false;n.innerHTML=`<b>${num(Math.min(b[3]*(h.over?h.ft/h.path.at(-1)[1]:1),h.ft))}</b> ft`}
  if(t>=T&&!V.down){V.down=true;if(q&&!foul)impact(q[0],q[1],h.over?26:12,h.over?'#FF5722':'#E9C9A2',1.3);if(h.over){sfx.great();buzz([30,50,30,50,80])}V.end=now+(h.over?1500:foul?250:750);h.cam=c}
  if(V.down){if(h.over&&!calm)boardText=now%600<300?'HOME RUN':num(h.ft)+' FT';if(h.over)$('shout').hidden=false;if(now>V.end){V.down=false;land()}}}
function land(){V.phase='result';if(V.res.hit&&V.res.hit.kind==='homer')V.res.gone=true;$('feet').hidden=true;$('shout').hidden=true;boardText=num(sum(V.log.map(r=>r.pts)))+' PTS';if(!V.res.hit||V.res.hit.kind!=='homer')V.res.pts>=80?sfx.cheer(.7):V.res.pts<20?sfx.groan():0;V.shown=performance.now();bgKey='';paint()}

/* ---- behind the final score: somebody is taking batting practice ---- */
const homeCam=()=>{const wide=W>H,R=AB().s==='R';return wide?{x:0,y:-15,z:5.6,yaw:0,pitch:.03,f:Math.min(H*1.18,W*.8),cx:W*(R?.66:.6),cy:H*.55}:{x:0,y:-14,z:5.4,yaw:0,pitch:.03,f:Math.min(H*.86,W*1.45),cx:W*(R?.56:.44),cy:H*.37}};
let bp=null;function homeFrame(now){const c=homeCam();boardText='Play ball';backdrop(c,null);const T=8200,u=(now-V.t0)%T,n=Math.floor((now-V.t0)/T),rel=2600,fl=560;
  const p={t:'FF',x:0,z:2.6,v:92,top:3.4,bot:1.6},hot=!calm&&now-V.t0>0,t=(u-rel)/1000;relAt=0;
  pit(g,c,hot&&t>REST_T?Math.min(1.2,t<0?t:t*SLO+.0001):REST_T,Math.sin(now/620));const st=hot?(u-rel-fl)/1000:-1;
  if(!bp||bp.n!==n){const r=mulberry(n+31)();bp={n,deg:-34+r*68,path:Flight.path(105+r*6,25+r*7,2.6,.33,PARK.elev)}}
  Arm3D.drawHitter(g,c,{...kitOf(),side:AB().s,t:st>-1&&st<2.6?st:-1,at:[0,PY,2.6],take:false,idle:calm?0:now/1000},DPR,W,H);warm();
  if(hot&&t>0&&st<0)fly(c,p,HAND('FF')||HAND(G().types[0]),clamp(t*1000/fl,.001,1),spinOf('FF',{ivb:16}));
  if(hot&&st>=0){if(!bp.hit){bp.hit=true;const q=proj(c,[0,PY,2.6]);if(q)impact(q[0],q[1],12,'#FFE2B8',1)}const d=bp.deg*DEG,P=bp.path,at=s=>{const i=Math.min(P.length-1,Math.floor(s*240));return [P[i][1]*Math.sin(d),PY+P[i][1]*Math.cos(d),P[i][2]]},tt=st*1.25;let prev=null;for(let i=30;i>=0;i--){const s=tt-i*.03;if(s<0||s>P.at(-1)[0])continue;const q=proj(c,at(s));if(!q)continue;if(prev){g.strokeStyle=`rgba(255,255,255,${(.9*(1-i/31)).toFixed(2)})`;g.lineWidth=Math.max(1.2,5*(1-i/31));g.lineCap='round';g.beginPath();g.moveTo(prev[0],prev[1]);g.lineTo(q[0],q[1]);g.stroke()}prev=q}if(tt<P.at(-1)[0]){const q=proj(c,at(tt));if(q)ballAt(q[0],q[1],Math.max(3.5,c.f/q[2]*.15),spinOf('FF',{ivb:16}),tt*9)}}}

/* ---- the words and buttons ---- */
const act=(a,h,c='',x='')=>`<button data-a="${a}" class="${c}" ${x}>${h}</button>`,LVN=()=>L().name,HOME='/called-shot';
const X='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',SPK=on=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>${on?'<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>':'<path d="M16 9.500l5 5M21 9.500l-5 5"/>'}</svg>`;
const tone3=n=>n>=80?'#9E3119':n>=40?'#FF5722':'#231F1B',cap=s=>s[0].toUpperCase()+s.slice(1),an=s=>/^[aeiou]/i.test(s)?'an':'a';
const TIMING=r=>r.err==null?0:clamp(r.err/(125*windowOf(V.level,r.right)),-1,1);
function paint(){
  document.body.dataset.s=V.screen;document.body.dataset.p=V.phase;const p=pitch(),tray=$('tray');if(V.screen!=='play')return;
  const tot=sum(V.log.map(r=>r.pts)),men=ON().map((v,i)=>v?['first','second','third'][i]:'').filter(Boolean);
  $('hud').innerHTML=`<a class="ic" href="${HOME}" aria-label="Leave. Your round is saved">${X}</a><div class="who"><b>${esc(nm(AB().id))}</b><span>v ${esc(last(G().pid))}, ${G().date.slice(0,4)}</span></div><div class="ct"><b>${p.b}-${p.k}</b><span>${['nobody out','1 out','2 outs'][ST()[0]]}</span></div><div class="pt"><b>${tot}</b><span>points</span></div>${act('sound',SPK(S.sound),'ic',`aria-label="Sound" aria-pressed="${S.sound}"`)}`;
  const dots=`<ol class="dots" aria-label="Pitch ${S.i+1} of ${S.q.length}">${S.q.map((_,i)=>{const r=V.log[i];return `<li class="${i===S.i?'now':''}" style="${r?`background:${tone3(r.pts)};border-color:transparent`:''}"></li>`}).join('')}</ol>`;
  if(V.phase==='guess'){const k=kindShares(G(),AB().s,p.b,p.k),mx=Math.max(1,...k.list.map(x=>x[1]));
    tray.innerHTML=`<div class="ask"><i>1</i><h2>What’s coming?</h2>${dots}</div><div class="ks n${k.list.length}">${k.list.map(([n,s])=>act('guess',`<b>${KIND_NAME[n]}</b><span>${s}%</span><u><i style="width:${Math.round(100*s/mx)}%"></i></u>`,'',`data-k="${n}" style="--k:${KCOL[n]}"`)).join('')}</div>
    <p class="say">${V.msg?`<span class="err" role="alert">${V.msg}</span> `:''}${newMan()?`<b>You’re ${esc(nm(AB().id))}, facing ${esc(nm(G().pid))}${men.length?`, with a man on ${men.join(' and ')}`:''}.</b> `:''}${S.i?'':'Guess the pitch, then tap to swing if it’s a strike. '}How often ${esc(last(G().pid))} throws each one at ${p.b}-${p.k}, from ${num(k.n)} pitches.</p>`;return}
  if(['wait','windup','pitch'].includes(V.phase)){tray.innerHTML=`<div class="ask"><i>2</i><h2>Swing, or let it go</h2>${dots}</div><button data-a="swing" class="sw ${V.tap?'done':''}" ${V.tap?'disabled':''}>${V.tap?'You swung':'Swing'}</button><p class="say">Waiting for ${an(KIND_NAME[V.guess])} <b>${KIND_NAME[V.guess].toLowerCase()}</b>. If it’s off the plate, don’t touch it.</p>`;return}
  if(V.phase==='fly'){tray.innerHTML=`<div class="ask"><h2>${{foul:'Fouled off',pop:'Up in the air',ground:'On the ground'}[V.hit.kind]||'You got hold of it'}</h2>${dots}</div><p class="say">${V.hit.kind==='foul'?'Straight back.':`${V.hit.ev} mph off the bat`}</p>`;return}
  if(V.phase==='result'){const r=V.log[S.i],h=r.hit||{},end=S.i===S.q.length-1,over=lastOne(),t=onTime(r.err,windowOf(V.level,r.right)),head=!r.swing?(r.z?'You watched a strike':'Good eye'):r.z?(h.kind==='homer'?`Home run, ${h.ft} ft`:HITN[h.kind]+(h.ft&&h.kind!=='ground'?`, ${h.ft} ft`:'')):'You chased it';
    tray.innerHTML=`<div class="res"><div class="sum"><h2>${head}</h2><strong>+${r.pts}</strong></div><table><tbody><tr><th>Your guess</th><td>${KIND_NAME[r.guess]}</td><td class="${r.right?'ok':''}">${r.right?'Right':`It was a ${NAME[p.t].toLowerCase()}`}</td><td><b>${r.gp}</b></td></tr><tr><th>Your swing</th><td>${r.swing?'Swung':'Let it go'}</td><td class="${r.eye>=50?'ok':''}">${r.swing?(t?'On time':r.err<0?'Early':'Late'):r.z?'It was a strike':'It was a ball'}</td><td><b>${r.eye}</b></td></tr></tbody></table>${r.swing?`<div class="tm" role="img" aria-label="Your timing: ${t?'on time':r.err<0?'early':'late'}"><span>Early</span><i><u style="left:${50+TIMING(r)*48}%"></u></i><span>Late</span></div>`:''}<p class="say"><b>What ${esc(last(AB().id))} really did:</b> ${over?`${outcome().toLowerCase()}, and the at-bat was over`:DID[p.d]||REAL[p.d].toLowerCase()}.</p>${act('next',end?'See your score':over?'Next hitter':'Next pitch','go')}</div>`}
}
const RANKS=[[750,'Cleanup hitter'],[600,'Middle of the order'],[450,'Everyday hitter'],[300,'Off the bench'],[0,'Early work in the cage']],rankOf=n=>RANKS.find(r=>n>=r[0])[1];
const shareText=()=>{const n=sum(V.log.map(r=>r.pts)),hr=V.log.filter(r=>r.hit&&r.hit.kind==='homer').length;return `Called Shot · Batting, ${LVN().toLowerCase()} · ${nice(CS.day)}\n${n} of 1,000${hr?` · ${hr} home run${hr===1?'':'s'}`:''}\n${V.log.map(r=>r.pts).sort((a,b)=>b-a).map(n=>n>=80?'🟥':n>=40?'🟧':'⬛').join('')}\n\nSame ten pitches for everyone.\n${CS.site}${HOME}`};
function ending(){V.screen='end';V.t0=performance.now();document.body.dataset.s='end';boardText=num(sum(V.log.map(r=>r.pts)))+' PTS';
  const n=S.q.length,tot=sum(V.log.map(r=>r.pts)),you=V.log.filter(r=>r.swing===r.z).length,he=V.log.filter(r=>r.ok).length,flew=V.log.filter(r=>r.hit&&r.hit.ft&&r.hit.kind!=='ground').map(r=>r.hit.ft),far=Math.max(0,...flew),hr=V.log.filter(r=>r.hit&&r.hit.kind==='homer').length;
  const done=l=>{const k=store.get('bat.'+l,null);return k&&k.day===CS.day&&k.n===n},nx=ORDER.slice(ORDER.indexOf(V.level)+1).concat(ORDER).find(l=>!done(l));
  $('hud').innerHTML='';$('feet').hidden=$('shout').hidden=true;$('tray').innerHTML=`<div class="fin"><h2><b>${tot}</b> of 1,000</h2><p class="duel"><b>${rankOf(tot)}.</b> ${LVN()} level, ${nice(CS.day)}.</p><div class="st"><div><b>${V.log.filter(r=>r.right).length} of ${n}</b><span>guessed right</span></div><div><b>${hr}</b><span>home run${hr===1?'':'s'}</span></div><div><b>${far?far+' ft':'None'}</b><span>longest hit</span></div></div>
  <p class="say"><b>Good decisions: you ${you}, the real hitters ${he}.</b> That’s swinging at a strike or letting a ball go.</p>${act('share','Share your score','go')}<div class="two">${nx?`<a class="plain" href="${HOME}/bat?level=${nx}">Try ${LEVELS[nx].name.toLowerCase()}</a>`:`<a class="plain" href="${HOME}">Home</a>`}<a class="plain" href="${HOME}/play">Now catch</a></div><div class="links">${nx?`<a href="${HOME}">Home</a>`:''}${act('how','How to play')}</div><p class="say" id="msg" role="status">A new ten arrives at midnight in New York.</p></div>`}
const how=()=>`<h2>How to play</h2><p>Say what kind of pitch you’re waiting for. Then swing, or let it go. You get 50 points for the right guess and up to 50 for the swing. Letting a ball go earns the full 50.</p><h3>Levels</h3><p>On easy, the pitchers do what the numbers say. On medium the numbers are right about half the time. On hard they aren’t much help, so think like a hitter.</p><h3>What’s real</h3><p>Every pitch is one he really threw, with its real speed, path and spot, though it reaches you slower on easy and medium. What the hitter did is real too. Your own hits are worked out from your guess and timing, with the ballpark’s real walls. Every game is played at Citizens Bank Park here, wherever it really happened.</p><div class="lk"><span>Light in the ballpark</span>${['day','sunset','night'].map(k=>act('look',cap(k),k===V.look?'on':'',`data-k="${k}" aria-pressed="${k===V.look}"`)).join('')}</div><h3>Credits</h3><p class="say">Pitch data: Baseball Savant and the MLB Stats API. Park scan: City of Philadelphia, 2022, through NOAA. Fence outline: GeomMLBStadiums, © 2018 Ben Dilday, MIT licence. Body shape: MakeHuman, CC0. 3D library: three.js, MIT licence. Sounds: real recordings from Freesound, CC0. Independent, not affiliated with MLB.</p>${act('shut','Close','go')}`;

async function ask(k,wait=0){if(V.phase==='wait')return;V.guess=k;const p=pitch();if(p.t)return throwPitch(wait);
  V.phase='wait';V.tap=0;V.msg='';paint();const t0=performance.now();
  try{const q=await fetch('/api/called-shot/bat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:CS.day,level:V.level,i:S.i,guess:k})}),r=await q.json();if(!q.ok)throw Error(q.status===410||q.status===429?r.error:'');D.games[r.g].abs[0]=r.ab;throwPitch(Math.max(0,wait-(performance.now()-t0)))}
  catch(e){V.phase='guess';V.msg=/ /.test(e.message)&&!/fetch|JSON|network/i.test(e.message)?e.message:'That didn’t go through. Try again.';paint()}}
const acts={look(b){setLook(b.dataset.k);acts.how()},how(){$('sheet').innerHTML=how();if(!$('sheet').open)$('sheet').showModal()},shut(){$('sheet').close()},guess(b){sfx.lock();ambience(true);ask(b.dataset.k)},swing(){},
  next(){if(S.i<S.q.length-1){go(S.i+1);V.phase='guess';V.hit=null;paint()}else ending()},sound(){S.sound=!S.sound;store.set('sound',S.sound);ambience(S.sound);paint()},
  async share(){const t=shareText();if(navigator.share&&TOUCH){try{await navigator.share({text:t});return}catch(e){if(e.name==='AbortError')return}}try{await navigator.clipboard.writeText(t);$('msg').textContent='Copied. Paste it anywhere.'}catch(e){$('msg').textContent='Copying was blocked here.'}}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled){if(!['guess','swing','sound'].includes(b.dataset.a))sfx.tap();acts[b.dataset.a](b)}});
/* a swing counts from the moment the finger lands, anywhere on the field or the button */
document.addEventListener('pointerdown',e=>{if(e.target.closest('a,.ic,dialog'))return;if(['windup','pitch'].includes(V.phase)&&V.screen==='play')swing(e.timeStamp)});
document.addEventListener('keydown',e=>{if(V.screen!=='play'||$('sheet').open)return;if(e.key===' '&&['wait','windup','pitch'].includes(V.phase)){e.preventDefault();if(!e.repeat)swing(e.timeStamp)}else if(V.phase==='guess'&&+e.key>=1){const b=document.querySelectorAll('.ks button')[+e.key-1];b&&b.click()}});
document.addEventListener('visibilitychange',()=>{if(ac)document.hidden?ac.suspend():S.sound&&ac.resume()});
function ui(){paint()}function keepName(){}
function loop(now){try{if(W){if(V.screen==='play')step(now);else if(V.screen==='end')homeFrame(now);if(FX.length)fxDraw(now);if(loop.l)Park3D.pace(now-loop.l);loop.l=now}}catch(e){console.error('[batting]',e)}requestAnimationFrame(loop)}
function begin(){$('load').hidden=true;boardText=num(sum(V.log.map(r=>r.pts)))+' PTS';if(V.log.length>=S.q.length){go(S.q.length-1);return ending()}
  go(V.log.length);V.screen='play';V.phase='guess';ambience(true);
  // the answer given on the front page counts as the first guess
  const first=!V.log.length&&KINDS.includes(CS.guess)?CS.guess:null;history.replaceState(null,'',HOME+'/bat?level='+V.level);if(first)ask(first,1100);else paint()}
setTimeout(async()=>{try{Park3D.build($('park3d'));Park3D.mood(V.look)}catch(e){console.error('[Park3D]',e);Park3D.st.state='failed';$('park3d').style.display='none'}window.__built=true;
  await Promise.race([Promise.all([Arm3D.warm(),document.fonts.load('900 20px "Red Hat Display"')]).catch(e=>console.error('[Arm3D]',e)),new Promise(r=>setTimeout(r,15000))]);size();requestAnimationFrame(loop);begin()},30);
if(CS.dev)window.__bat={V,S,D,pitch,inZone,kindOf,acts,swing,ask,shareText,Park3D,go};
