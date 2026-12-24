/* @auto-imports */
import { SCALE } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { E, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { ctlRecord, replayRun } from './control-lane.js';
import { KMAP, feeds, hopeTick } from './hope.js';
import { applyOutput, enableHW, loadWav, refreshDevices } from './input.js';
import { noteName } from './notes.js';
import { LANES, T, armed, barSec, beatSec, beginRec, click, curPos, laneM, laneS, play, recCheck, record, rew, scheduleClips, sess, sessLen, startPlay, stopSources, stopT } from './sequencer.js';
import { A, RP, ST, say, stat } from './shared.js';
import { stripLevel, stripParams } from './strips.js';
import { synthTick } from './synth.js';
import { loadTake, preview, saveTake } from './takes.js';
import { showClip } from './timeline.js';
import { fallbackTrack } from './tracker.js';
import { $, dh } from '../ui/dom.js';
/* @end-auto-imports */
export function buildExtras(){
  const p=dh('play');
  $('#pr-en').onclick=enableHW;$('#pr-rf').onclick=refreshDevices;$('#pr-out').onchange=applyOutput;
  if(navigator.mediaDevices&&navigator.mediaDevices.addEventListener)navigator.mediaDevices.addEventListener('devicechange',refreshDevices);
  [1,2].forEach(n=>{const el=dh('in'+n),box=document.createElement('div');box.className='tuner';
    box.innerHTML=`<canvas class="tcv" width="600" height="192" role="img" aria-label="Tuner for channel ${n}"></canvas><div class="pmeter" aria-label="Peak and RMS, channel ${n}"><div>RMS <span data-db>-- dB</span></div><div class="bar"><i data-rms></i></div><div>PEAK</div><div class="bar"><i data-pk></i><span class="pk" data-pkm></span></div><span class="clip" data-clip>CLIP</span> <span data-gate style="margin-left:6px">gate</span></div><div class="pr-row" style="padding:0"><button type="button" data-wav>load wav…</button><input type="file" accept="audio/*,.wav" hidden data-file><span data-info class="pr-stat"></span></div>`;
    el.querySelector('.dh').after(box);
    const f=box.querySelector('[data-file]');box.querySelector('[data-wav]').onclick=()=>{if(!state.ctx||!A.ready){stat('Press POWER ON first.',true);return}f.click()};f.onchange=()=>{if(f.files[0])loadWav(ST[n],f.files[0]);f.value=''};
    ST[n+'ui']={cv:box.querySelector('canvas'),rms:box.querySelector('[data-rms]'),pk:box.querySelector('[data-pk]'),pkm:box.querySelector('[data-pkm]'),db:box.querySelector('[data-db]'),clip:box.querySelector('[data-clip]'),t:0,gate:box.querySelector('[data-gate]'),info:box.querySelector('[data-info]'),hold:0};
  });
  const hp=dh('hope'),hv=document.createElement('div');hv.className='hopeview';
  hv.innerHTML=`<div class="hbig"><b style="letter-spacing:.2em">H</b><div class="hm" aria-hidden="true"><i data-h></i></div><span data-hv style="min-width:42px;text-align:right">0.00</span><span class="mode" data-mode>PHRYGIAN</span><span data-root style="min-width:110px">root: data</span></div>`+
    Object.keys(KMAP).map(id=>`<div class="vrow"><span>${id}</span><div class="hm" aria-hidden="true"><i data-v="${id}" style="background:linear-gradient(90deg,#c0302c,#e8a33d);width:100%"></i></div></div>`).join('');
  hp.querySelector('.dh').after(hv);
  const sb=document.createElement('p');sb.id='seqMsg';sb.className='snote';sb.setAttribute('aria-live','polite');$('#seqNote').before(sb);
}

export function setTab(w){state.tab=w;const pl=w==='play';$('#rack').hidden=pl;$('#rackOut').hidden=pl;$('#rackPlay').hidden=!pl;$('#tabRack').setAttribute('aria-selected',!pl);$('#tabPlay').setAttribute('aria-selected',pl);document.body.dataset.tab=w;$('#rackcol').scrollTop=0}

export function btns(){
  const st=T.state;$('#tPlay').classList.toggle('on',st==='play'||st==='rec');$('#tPlay').setAttribute('aria-label',st==='play'||st==='rec'?'pause':'play');
  $('#tRec').setAttribute('aria-pressed',st==='rec'||st==='count');$('#tLoop').setAttribute('aria-pressed',E('seq.loop')>0);
}

export function drawTuner(S,u,now){
  const cv=u.cv,g=cv.getContext('2d'),W=cv.width,Hh=cv.height,P=S.P;g.clearRect(0,0,W,Hh);g.fillStyle='#050608';g.fillRect(0,0,W,Hh);
  const have=P.voiced||P.active,m=P.voiced?P.midiF:(P.lastNote!=null?P.lastNote:null);
  g.textBaseline='middle';
  if(m==null){g.fillStyle='#4a5260';g.font='32px ui-sans-serif,sans-serif';g.fillText(S.gateOpen?'listening…':'no signal',16,Hh*0.38);}
  else{const nm=Math.round(m);g.fillStyle=P.voiced?'#ffd27a':'#7c6a44';g.font='700 74px ui-sans-serif,sans-serif';g.fillText(noteName(nm),16,Hh*0.4);
    g.font='24px ui-monospace,monospace';g.fillStyle='#9aa3af';g.fillText((P.voiced?P.f0.toFixed(1):'--')+' Hz',196,Hh*0.5);g.fillText((P.voiced?(P.cents>=0?'+':'')+P.cents.toFixed(0):'--')+' cents',196,Hh*0.66)}
  // cents needle
  const cx=W/2,y=Hh*0.86;g.strokeStyle='#2a313b';g.lineWidth=3;g.beginPath();g.moveTo(24,y);g.lineTo(W-24,y);g.stroke();
  for(let c=-50;c<=50;c+=10){const x=cx+c/50*(W/2-26);g.beginPath();g.moveTo(x,y-(c%50===0?14:7));g.lineTo(x,y+(c%50===0?14:7));g.stroke()}
  if(P.voiced){const c=clamp(P.cents,-50,50),x=cx+c/50*(W/2-26);g.fillStyle=Math.abs(c)<8?'#6fe39a':'#ffb347';g.beginPath();g.moveTo(x,y-14);g.lineTo(x-10,y-32);g.lineTo(x+10,y-32);g.fill()}
  g.fillStyle='#8a94a2';g.font='22px ui-sans-serif,sans-serif';g.textAlign='right';
  g.fillText(P.note!=null?('root '+noteName(P.note)+(P.active?'':' (held)')):'no root yet',W-14,Hh*0.1+8);g.fillText('clarity '+(P.voiced?P.clarity.toFixed(2):'--'),W-14,Hh*0.1+36);g.textAlign='left';
}

/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initUi(){
  buildExtras();
  $('#tabRack').onclick=()=>setTab('rack');
  $('.tabs').addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const t=state.tab==='rack'?'play':'rack';setTab(t);$('#tab'+(t==='rack'?'Rack':'Play')).focus()}});
  $('#tPlay').onclick=play;
  $('#tLoop').onclick=()=>{ui['seq.loop'].tog.click();btns()};
  $('#tSave').onclick=e=>saveTake({zip:e.shiftKey});
  $('#tClr').onclick=()=>{stopT();T.pos=0;sess.clips=[];sess.ctl={init:null,ev:[]};sess.sel=null;T.takeStart=0;showClip();say('Session cleared.')};
  (()=>{ // lane buttons: M, S, R (R is the recorder box of the patch bay)
    document.querySelectorAll('#lanes .lane').forEach((row,i)=>{const l=LANES[i][0],b=row.querySelectorAll('button');
      b[0].onclick=()=>{laneM[l]=!laneM[l];preview();b[0].setAttribute('aria-pressed',laneM[l]);if(T.state==='play')scheduleClips(curPos())};
      b[1].onclick=()=>{laneS[l]=!laneS[l];preview();b[1].setAttribute('aria-pressed',laneS[l]);if(T.state==='play')scheduleClips(curPos())};
      b[2].onclick=()=>ui[LANES[i][2]].tog.click();b[2].title='arm for recording ('+LANES[i][2]+')';row._r=b[2]});
  })();
  document.addEventListener('keydown',e=>{if(state.tab!=='play'||e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target,tag=t&&t.tagName;if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||tag==='BUTTON'||(t&&t.getAttribute&&t.getAttribute('role')==='slider'))return;
    if(e.key===' '){e.preventDefault();play()}});
  hooks.draw=now=>{
    if(!A.built||state.tab!=='play')return;hooks.padDraw();
    [1,2].forEach(n=>{const S=ST[n],u=ST[n+'ui'];drawTuner(S,u,now);
      const pr=clamp((S.db+60)/60,0,1),pk=clamp((20*Math.log10(S.peak+1e-9)+60)/60,0,1);u.rms.style.width=(pr*100).toFixed(1)+'%';u.pk.style.width=(pk*100).toFixed(1)+'%';
      if(pk>=u.hold||now-u.t>1){u.hold=pk;u.t=now}u.pkm.style.left=(u.hold*100).toFixed(1)+'%';u.db.textContent=(S.db>-100?S.db.toFixed(0):'--')+' dB';
      u.clip.classList.toggle('on',now-S.clipT<1.5);u.gate.textContent=S.gateOpen?'gate open':'gate closed';u.gate.style.color=S.gateOpen?'#6fe39a':'#6b7380';
      u.info.textContent=(E('in'+n+'.src')===0?(A.stream?'hardware: '+A.hwLabel:'hardware: not enabled'):E('in'+n+'.src')===1?'test synth':'wav file')+'  ·  tracker: '+A.trackerMode});
    const hp=dh('hope');hp.querySelector('[data-h]').style.width=(state.H*100).toFixed(1)+'%';hp.querySelector('[data-hv]').textContent=state.H.toFixed(2);
    hp.querySelector('[data-mode]').textContent=SCALE.mode.toUpperCase();hp.querySelector('[data-root]').textContent=state.rootOverride!=null?'root: '+noteName(state.rootOverride)+' (bass)':'root: data';
    Object.keys(KMAP).forEach(id=>{const e=hp.querySelector(`[data-v="${id}"]`);if(e)e.style.width=(hooks.hopeScale(id)*100).toFixed(1)+'%'});
    document.querySelectorAll('#lanes .lane').forEach((row,i)=>row._r&&row._r.setAttribute('aria-pressed',armed(LANES[i][0])));
  };
  hooks.tick=(now,dt)=>{
    if(!A.built)return;synthTick();
    [1,2].forEach(n=>{const S=ST[n];stripParams(S,now);stripLevel(S,now,dt);if(S.fb)fallbackTrack(S,now);
      if(S.P.dirty){S.P.dirty=false}});
    hopeTick(now,dt);feeds();
    if(T.state==='count'&&state.ctx.currentTime>=T.countEnd){beginRec()}
    if(T.state==='play'||T.state==='rec'){
      const pos=curPos();
      if(T.state==='rec'){recCheck();if(T.recOn&&sess.ctl.rec)ctlRecord(pos,now)}
      if(RP.on&&T.state!=='stop')replayRun(pos);
      if(E('seq.click')>0){while(T.clickNext<pos+0.15){const t=T.ctx0+(T.clickNext-T.pos0);if(t>state.ctx.currentTime)click(t,Math.round(T.clickNext/beatSec())%4===0);T.clickNext+=beatSec()}}
      if(T.state==='play'&&E('seq.loop')>0&&pos>=sessLen()){startPlay(0)}
      else if(T.state==='play'&&pos>=sessLen()+0.25&&!sess.clips.some(c=>c.loop)){T.pos=pos;T.state='stop';stopSources();RP.on=false;btns()}
    }
    const p=state.ctx?curPos():0;$('#tPos').textContent=p.toFixed(1)+' s  ·  bar '+(Math.floor(p/barSec())+1)+'.'+(Math.floor((p%barSec())/beatSec())+1);
  };
  $('#tabPlay').onclick=()=>setTab('play');
  $('#tStop').onclick=()=>{if(T.state==='stop')T.pos=0;stopT()};
  $('#tRew').onclick=rew;
  $('#tRec').onclick=record;
  $('#tLoad').onclick=loadTake;
}
