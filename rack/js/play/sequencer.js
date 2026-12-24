/* @auto-imports */
import { fx } from '../audio/engine.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { replayStart, snapshot } from './control-lane.js';
import { heardClips } from './mix.js';
import { A, RP, ST, say } from './shared.js';
import { showClip } from './timeline.js';
import { btns } from './ui.js';
/* @end-auto-imports */
export const T={state:'stop',pos:0,pos0:0,ctx0:0,countEnd:0,recOn:false,punchDone:false,takeStart:0,srcs:[],clickNext:0};

export const sess={clips:[],ctl:{init:null,ev:[]},sel:null,nextId:1,created:Date.now()};

export const caps={};

// lane -> {node, chunks, first, n}
export const LANES=[['ch1','CH1','route.c1_rec'],['ch2','CH2','route.c2_rec'],['master','MASTER','route.m_rec'],['control','CONTROL','route.ctl_rec']];

export const laneM={ch1:false,ch2:false,master:false,control:false},laneS={ch1:false,ch2:false,master:false,control:false};

export const beatSec=()=>60/E('seq.bpm'),barSec=()=>4*beatSec();

export function lockedNow(){return E('seq.mode')===1||((T.state==='rec'||T.state==='count')&&E('seq.lockRec')>0)}

export function curPos(){return T.state==='stop'||T.state==='count'?T.pos:T.pos0+Math.max(0,state.ctx.currentTime-T.ctx0)}

export function sessLen(){let m=barSec()*4;sess.clips.forEach(c=>{m=Math.max(m,c.start+(c.loop?c.dur:c.dur))});const e=sess.ctl.ev;if(e.length)m=Math.max(m,e[e.length-1].t);return m}

export const armed=l=>E(LANES.find(x=>x[0]===l)[2])>0;

export const anySolo=()=>Object.values(laneS).some(Boolean);

export const laneAudible=l=>!laneM[l]&&(!anySolo()||laneS[l]);

export function peaksOf(ch0,bins){const n=ch0.length,pk=new Float32Array(bins),step=Math.max(1,Math.floor(n/bins));for(let b=0;b<bins;b++){let m=0;const a=b*step,z=Math.min(n,a+step);for(let i=a;i<z;i+=Math.max(1,step>>5)){const v=Math.abs(ch0[i]);if(v>m)m=v}pk[b]=m}return pk}

export function addClip(lane,ch,sr,start,extra){
  const len=ch[0].length,c=Object.assign({id:sess.nextId++,lane,start:Math.max(0,start),off:0,dur:len/sr,total:len/sr,sr,ch,mute:false,loop:false,ab:null},extra||{});
  c.pk=peaksOf(ch[0],512);sess.clips.push(c);sess.sel=c.id;showClip();return c;
}

export const clipById=id=>sess.clips.find(c=>c.id===id);

export function bufOf(c){if(!c.ab){c.ab=state.ctx.createBuffer(c.ch.length,c.ch[0].length,c.sr);c.ch.forEach((a,i)=>c.ab.copyToChannel(a,i))}return c.ab}

export function stopSources(){T.srcs.forEach(s=>{try{s.stop()}catch(e){}try{s.disconnect()}catch(e){}});T.srcs=[]}

export function scheduleClips(p0){
  stopSources();const lenEnd=Math.max(sessLen(),p0+1);
  heardClips(sess.clips,laneAudible).forEach(c=>{const end=c.start+c.dur;if(!c.loop&&end<=p0)return;
    const s=state.ctx.createBufferSource();s.buffer=bufOf(c);s.connect(A.lane[c.lane]);
    let when,off,dur;
    if(c.loop){s.loop=true;s.loopStart=c.off;s.loopEnd=c.off+c.dur;
      if(p0>=c.start){when=T.ctx0;off=c.off+((p0-c.start)%c.dur)}else{when=T.ctx0+(c.start-p0);off=c.off}
      s.start(when,off);s.stop(T.ctx0+Math.max(0.05,lenEnd-p0))}
    else{const skip=Math.max(0,p0-c.start);when=T.ctx0+Math.max(0,c.start-p0);off=c.off+skip;dur=c.dur-skip;s.start(when,off,dur)}
    T.srcs.push(s)});
}

export function click(t,acc){const o=state.ctx.createOscillator(),e=state.ctx.createGain();o.frequency.value=acc?1500:1000;e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(0.25,t+0.002);e.gain.exponentialRampToValueAtTime(0.0001,t+0.05);o.connect(e);e.connect(state.ctx.destination);o.start(t);o.stop(t+0.06)}

export function engineOk(){if(!state.ctx||state.ctx.state!=='running'||!A.ready){say('Press POWER ON first.');return false}return true}

export function startPlay(p0){
  T.pos0=p0;T.pos=p0;T.ctx0=state.ctx.currentTime+0.06;T.state='play';T.clickNext=Math.ceil(p0/beatSec()-1e-6)*beatSec();
  scheduleClips(p0);replayStart(p0);btns();
}

/* the playhead stays at the end of a take (the next one is appended there), so play with nothing ahead goes back to the last take */
export function play(){if(!engineOk())return;if(T.state==='play'||T.state==='rec'){stopT();return}
  const heard=heardClips(sess.clips,laneAudible);
  if(heard.length&&!heard.some(c=>c.loop||c.start+c.dur>T.pos+0.3))T.pos=heard.some(c=>c.start+c.dur>T.takeStart+0.05)?T.takeStart:0;
  startPlay(T.pos)}

export function stopT(){
  if(!state.ctx)return;const wasRec=T.state==='rec'||T.state==='count';
  if(T.recOn)recEnd();T.pos=curPos();T.state='stop';stopSources();RP.on=false;btns();
  if(wasRec)say('Recording stopped.');
}

export function rew(){const was=T.state;if(was==='play'||was==='rec'){if(was==='rec')stopT();else{stopSources()}}T.pos=0;if(was==='play'&&state.ctx)startPlay(0);else btns()}

export function record(){
  if(!engineOk())return;if(T.state==='rec'||T.state==='count'){stopT();return}
  if(!LANES.some(l=>armed(l[0]))){say('Arm a lane first (R on a lane, or the recorder boxes in the patch bay).');return}
  if(T.state==='play')stopT();
  const n=E('seq.count')|0;
  if(n>0){T.state='count';T.countEnd=state.ctx.currentTime+0.1+n*beatSec();for(let i=0;i<n;i++)click(state.ctx.currentTime+0.1+i*beatSec(),i===0);say('Count-in: '+n+' beats at '+E('seq.bpm')+' bpm');btns()}
  else beginRec();
}

export function beginRec(){
  T.pos0=T.pos;T.takeStart=T.pos;T.ctx0=state.ctx.currentTime+0.06;T.state='rec';T.recOn=false;T.punchDone=false;T.clickNext=Math.ceil(T.pos0/beatSec()-1e-6)*beatSec();
  scheduleClips(T.pos0);btns();recCheck();
}

export function recWindow(p){if(E('seq.punch')<=0)return true;return p>=E('seq.pin')&&p<E('seq.pout')}

export function recCheck(){
  if(T.state!=='rec')return;const p=curPos(),inW=recWindow(p);
  if(inW&&!T.recOn&&!T.punchDone)recBegin();
  else if(!inW&&T.recOn){recEnd();T.punchDone=p>=E('seq.pout');if(T.punchDone){T.state='play';btns();say('Punched out: recording done.')}}
}

export function mkCap(lane,srcNode,nch){
  if(!A.wk||!state.ctx.audioWorklet)return null;const n=new AudioWorkletNode(state.ctx,'rec-cap',{numberOfInputs:1,numberOfOutputs:0,channelCount:nch,channelCountMode:'explicit',processorOptions:{ch:nch}});
  srcNode.connect(n);const C={node:n,chunks:[],first:null,n:nch,srcNode};
  n.port.onmessage=e=>{const m=e.data;if(m.first!=null)C.first=m.first;if(m.ch&&m.ch[0].length)C.chunks.push(m.ch);
    if(m.done){const lane2=lane;if(C.chunks.length&&C.first!=null){const ch=[];for(let c=0;c<C.n;c++){let tot=0;C.chunks.forEach(k=>tot+=k[c].length);const a=new Float32Array(tot);let o=0;C.chunks.forEach(k=>{a.set(k[c],o);o+=k[c].length});ch.push(a)}
        const start=C.t0+(C.first/state.ctx.sampleRate-C.c0);if(lane2!=='master'&&ch.every(a=>a.every(v=>Math.abs(v)<1e-4)))say(lane2.toUpperCase()+' was silent: no clip kept.');
        else{const c=addClip(lane2,ch,state.ctx.sampleRate,start,{inMaster:!!C.inMaster});say('Recorded '+lane2.toUpperCase()+': '+c.dur.toFixed(1)+' s')}}
      C.chunks=[];C.first=null;C.busy=false}};
  return C;
}

export function recBegin(){
  T.recOn=true;
  [['ch1',()=>ST[1].trim,1],['ch2',()=>ST[2].trim,1],['master',()=>fx.master,2]].forEach(([l,src,nch])=>{
    if(!armed(l))return;if(!caps[l])caps[l]=mkCap(l,src(),nch);const C=caps[l];if(!C){say('Recording needs AudioWorklet support.');return}
    C.chunks=[];C.first=null;C.inMaster=l!=='master'&&armed('master')&&inMix(l);C.t0=curPos();C.c0=state.ctx.currentTime;C.busy=true;C.node.port.postMessage('start')});
  if(armed('control')){sess.ctl.init=snapshot();sess.ctl.ev=[];state.ctlLast=snapshot();state.ctlT=-1;state.ctlFeedT=-1;sess.ctl.t0=curPos();sess.ctl.rec=true;}
  say('Recording '+LANES.filter(l=>armed(l[0])).map(l=>l[1]).join(' + ')+'…');
}

/* is this channel's own sound part of the master mix? (not with its own channel off, or with the interface's Direct Monitor) */
export function inMix(l){const n=l.slice(2);return E('route.c'+n+'_own')>0&&!((E('in'+n+'.src')|0)===0&&E('play.direct')>0)}

export function recEnd(){
  T.recOn=false;Object.keys(caps).forEach(l=>{const C=caps[l];if(C&&C.busy)C.node.port.postMessage('stop')});
  if(sess.ctl.rec){sess.ctl.rec=false;sess.ctl.dur=curPos()-sess.ctl.t0}
}
