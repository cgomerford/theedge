/* ---------- PitchCom: a radio beep, then a text-to-speech voice saying the pitch and the spot. The words were made once (Kokoro, Apache 2.0) and are played like any other sound here,
   because the voice built into a browser can stop working without saying so. Beginner mode helps before each pitch; with it off, you hear your own call go out to the pitcher ---------- */
/* where each word sits in voice.mp3: [begins, lasts], in seconds */
const VOICE={FF:[.1,.725],SI:[.985,.625],FC:[1.77,.505],FS:[2.435,.675],ST:[3.27,.675],CU:[4.105,.725],SL:[4.99,.635],CH:[5.785,.745],KC:[6.69,1.025],SV:[7.875,.625],up_and_in:[8.66,.775],up_and_away:[9.595,.835],up_in_the_middle:[10.59,.875],down_and_in:[11.625,.865],down_and_away:[12.65,.935],down_in_the_middle:[13.745,1.005],middle_in:[14.91,.725],middle_away:[15.795,.825],middle_middle:[16.78,.795],likely:[17.735,.935],watch:[18.83,.815],high:[19.805,.665],low:[20.63,.775],inside:[21.565,.735],outside:[22.46,.715],middle:[23.335,.855]};
const PC_ON=()=>S.pc&&S.mode!=='duel'; // two players share one speaker, so it stays off there
/* where a spot is, the way a catcher says it. s: the side the hitter stands on */
const saySpot=(x,z,top,bot,s)=>{const f=(z-bot)/(top-bot),v=f>.66?'up':f<.34?'down':'',h=Math.abs(x)<.28?'':(x<0)===(s==='R')?'in':'away';return v&&h?`${v} and ${h}`:v?`${v} in the middle`:h?`middle ${h}`:'middle-middle'};
const spotNow=c=>{const p=pitch();return saySpot(c.x,c.z,p.top,p.bot,AB().s)}, sayCall=c=>`${NAME[c.t]}, ${spotNow(c)}`, sayKeys=c=>[c.t,spotNow(c).replace(/\W+/g,'_')];
const duck=on=>{if(bed&&ac)bed.g.gain.setTargetAtTime(on?BED*.3:BED,ac.currentTime,.06)};
let onAir=[],sayT;const talking=on=>document.body.toggleAttribute('data-talking',on);
function hush(){clearTimeout(sayT);radio.wait=null;radio.no=(radio.no||0)+1;for(const s of onAir)try{s.onended=null;s.stop()}catch(e){}onAir=[];talking(false);duck(false)}
/* beep, the pitch, the spot. A browser keeps a page silent until the first tap, so a call that comes too early waits and is said on that tap */
function radio(c){say(sayKeys(c))}
async function say(keys){hush();const no=radio.no,a=audio();if(!a)return;if(a.state!=='running'){radio.wait=keys;a.resume().then(()=>{if(radio.wait===keys&&radio.no===no)say(keys)},()=>{});return}
  await unpack();if(no!==radio.no||!S.sound)return;if(!SMP.voice){console.error('[pitchcom] the voice did not load');return}
  buzz(12);duck(true);talking(true);let at=a.currentTime+.04;const put=(k,from,len,v)=>{const s=a.createBufferSource(),g=a.createGain();s.buffer=SMP[k];g.gain.value=v;s.connect(g);out_(g,0);s.start(at,from,len);onAir.push(s);at+=len;return s};
  if(SMP.beep){put('beep',0,SMP.beep.duration,.5);at-=.03}let last;for(const k of keys){if(!k){at+=.16;continue}last=put('voice',Math.max(0,VOICE[k][0]-.03),VOICE[k][1]+.07,1.15);at+=.02}last.onended=()=>{if(no===radio.no){onAir=[];talking(false);duck(false)}}}
radio.bip=()=>{hush();clip('beep',.45)};
for(const e of ['pointerup','keydown'])addEventListener(e,()=>{const k=radio.wait;if(k)setTimeout(()=>{if(radio.wait===k)say(k)},60)});
/* the help, once for each pitch, when it is time to call it: the pitch he is most likely to throw here, one more to watch for, and which part of the zone to look at.
   What he really threw is always one of the two (Rules.hintOf). During today's ten only the server knows it, so it is asked for one pitch at a time */
const pcKey=()=>`${S.i}|${S.who}|${S.g}|${S.log.length}`, LOOK={high:'Up high',low:'Down low',inside:'Inside',outside:'Outside',middle:'Over the middle'};
const heardIt=()=>S.heard===pcKey()&&!!S.hint, helpNow=()=>PC_ON()&&heardIt()?S.hint:null;
const sayHint=h=>say(['likely',h.two[0][0],...(h.two[1]?['','watch',h.two[1][0]]:[]),'',h.look]);
function pcCall(){if(!PC_ON()||S.pcSaid===pcKey())return;const k=S.pcSaid=pcKey();S.hint=null;S.noSignal=false;
  const got=h=>{S.hint=h;S.heard=k;sayHint(h)};if(S.mode!=='daily')return got(Rules.hintOf(G(),AB().s,pitch()));
  fetch('/api/called-shot/hint',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({day:day(),i:S.i}),signal:AbortSignal.timeout?AbortSignal.timeout(9000):undefined}).then(r=>r.ok?r.json():Promise.reject(r.status))
    .then(h=>h,e=>{console.error('[pitchcom] no help came',e);return null}).then(h=>{if(S.pcSaid!==k||pcKey()!==k||!PC_ON()||!['plan','call','aim'].includes(S.phase))return;h?got(h):S.noSignal=true;ui()})}
const EAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9.500a5.500 5.500 0 0 1 11 0c0 4-4 4.500-4 7.800a2.700 2.700 0 0 1-5 1.200M10 10a2.500 2.500 0 0 1 5 0c0 1.500-1.400 2-1.900 3"/><path d="M3.500 6.500a8 8 0 0 0 0 6"/></svg>';
const pcButton=()=>S.mode==='duel'?'':btn('pcom',`${EAR}<span>PitchCom ${S.pc?'on':'off'}</span>`,S.pc?'on':'',`aria-pressed="${S.pc}" title="Beginner mode: two pitches, and where to look" aria-label="PitchCom, beginner mode, ${S.pc?'on':'off'}"`);
/* the briefing asks every time, so nobody plays a round without knowing the help is there */
const pcChoice=()=>`<div class="pcpick">${btn('goplay',`${EAR}<span><b>Play with PitchCom</b><small>It gives you two pitches and where to look. One of the two is right. It has its own leaderboard.</small></span>`,'go','data-pc="1"')}${btn('goplay','<span><b>Call it myself</b><small>No help. You read the hitter.</small></span>','','data-pc="0"')}</div>`;
/* the part of the zone to look at, as a small picture */
const lookPic=l=>{const R=AB().s==='R',b={high:[3,1,34,15],low:[3,29,34,15],inside:R?[1,1,14,43]:[25,1,14,43],outside:R?[25,1,14,43]:[1,1,14,43],middle:[15,16,10,13]}[l];return `<svg class="mz" viewBox="0 0 40 45" aria-hidden="true"><rect x="8" y="6" width="24" height="33" rx="2" fill="#fff" stroke="#231F1B" stroke-width="2"/><path d="M16 6v33M24 6v33M8 17h24M8 28h24" stroke="#E2DDD3"/><rect x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" rx="3" fill="#FF5722" fill-opacity=".5" stroke="#C83B0E" stroke-width="1.5"/></svg>`};
const some=n=>n?n+'%':'rare here';
const pcLine=()=>{const h=helpNow();if(!h)return S.noSignal?`<button data-act="pcretry" class="pcl"><b>PitchCom lost its signal. Try again</b></button>`:'<span class="pcl wait"><i class="talk"><u></u><u></u><u></u></i><b>PitchCom is coming in…</b></span>';const [[a,x],B]=h.two;
  return `<button data-act="sayagain" class="pcl" aria-label="PitchCom. Most likely ${NAME[a]}, ${some(x)}.${B?` Watch for the ${NAME[B[0]]}, ${some(B[1])}.`:''} ${LOOK[h.look]}. Hear it again"><span><span>Most likely <b>${NAME[a].toLowerCase()}</b> <i>${some(x)}</i></span>${B?`<span>Watch for <b>${NAME[B[0]].toLowerCase()}</b> <i>${some(B[1])}</i></span>`:''}</span><em>${lookPic(h.look)}<b>${h.look==='middle'?'Middle':LOOK[h.look]}</b></em></button>`};
/* the same part of the zone, on the field, while the target is being placed */
function lookBox(c,p){const h=helpNow();if(!h)return;const m=(p.top+p.bot)/2,q=(p.top-p.bot)/2,s=AB().s==='R'?1:-1,E=1.7,[u0,u1,v0,v1]={high:[-E,E,1/3,E],low:[-E,E,-E,-1/3],inside:[-E,-1/3,-E,E],outside:[1/3,E,-E,E],middle:[-1/3,1/3,-1/3,1/3]}[h.look],a=proj(c,[Math.min(u0*s,u1*s)*.83,PY,m+v1*q]),b=proj(c,[Math.max(u0*s,u1*s)*.83,PY,m+v0*q]);if(!a||!b)return;
  g.save();g.fillStyle='rgba(255,255,255,.2)';g.beginPath();g.roundRect(a[0],a[1],b[0]-a[0],b[1]-a[1],8);g.fill();g.setLineDash([9,6]);for(const [w,col] of [[5.5,'#fff'],[2.8,'#C83B0E']]){g.lineWidth=w;g.strokeStyle=col;g.stroke()}g.restore();if(!S.aim)label('PitchCom: '+LOOK[h.look].toLowerCase(),(a[0]+b[0])/2,{high:a[1]-13,middle:proj(c,[0,PY,m-1.6*q])[1]}[h.look]||b[1]-14,'#C83B0E',13)}
