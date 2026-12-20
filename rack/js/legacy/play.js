/* @auto-imports */
import { devs, fx } from '../audio/engine.js';
import { SCALE, scaleIvs } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { toN } from '../core/params.js';
import { E, PD, base, mod, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { $, clamp, esc } from '../core/util.js';
import { jumpTo } from '../data/feeds.js';
import { fireChange } from '../ui/controls.js';
import { syncUI } from '../ui/rack-builder.js';
/* @end-auto-imports */
export const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
export const noteName=m=>NN[((m%12)+12)%12]+(Math.floor(m/12)-1);
export const MODE_NAMES=['phrygian','aeolian','dorian','mixolydian','lydian'];
export const midiOf=f=>69+12*Math.log2(f/440);
export const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b[b.length>>1]};
export const KEYS_NO_REC=k=>k.startsWith('seq.');

/* ---------- YIN pitch detector (pure function: also used inside the worklet and by the tests) ----------
   x: Float32Array window, sr: its sample rate, d: scratch Float32Array(>= tauMax+2)
   returns {f (Hz, 0 if unvoiced), clarity (0..1)} */
export function yinDetect(x,sr,fmin,fmax,thr,d){
  const tauMax=Math.min(Math.floor(sr/fmin),x.length>>1),tauMin=Math.max(2,Math.floor(sr/fmax)),W=x.length-tauMax;
  d[0]=1;
  for(let t=1;t<=tauMax;t++){let s=0;for(let j=0;j<W;j++){const v=x[j]-x[j+t];s+=v*v}d[t]=s}
  let run=0;for(let t=1;t<=tauMax;t++){run+=d[t];d[t]=run>0?d[t]*t/run:1}
  let tau=-1;
  for(let t=tauMin;t<tauMax;t++){if(d[t]<thr){while(t+1<tauMax&&d[t+1]<d[t])t++;tau=t;break}}
  if(tau<0){let m=1e9,mi=-1;for(let t=tauMin;t<tauMax;t++)if(d[t]<m){m=d[t];mi=t}if(mi<0||m>0.45)return {f:0,clarity:Math.max(0,1-m)};tau=mi}
  /* fine search: the squared difference at fractional lags (linear interpolation), +-1 sample in 0.05 steps */
  let tr=tau,bv=1e99;const Wf=W-2;
  for(let q=-1;q<=1.0001;q+=0.05){const tt=tau+q;if(tt<tauMin||tt>=tauMax)continue;const ti=Math.floor(tt),fr=tt-ti;let sum=0;
    for(let j=0;j<Wf;j++){const v=x[j]-(x[j+ti]*(1-fr)+x[j+ti+1]*fr);sum+=v*v}if(sum<bv){bv=sum;tr=tt}}
  return {f:sr/tr,clarity:Math.max(0,1-d[tau])};
}
/* decimation target ~12 kHz: bass fundamentals stay far below Nyquist, the work stays small */
export const trackerSpec=sr=>{const dec=Math.max(1,Math.round(sr/12000)),sd=sr/dec,tauMax=Math.floor(sd/30),W=Math.ceil(tauMax*1.3);return {dec,sd,tauMax,W,N:W+tauMax}};

export const WORKLET=`
${yinDetect.toString()}
${trackerSpec.toString().replace(/^/,'const trackerSpec=')}
class Tracker extends AudioWorkletProcessor{
 constructor(){super();const s=trackerSpec(sampleRate);this.s=s;this.ring=new Float32Array(s.N);this.lin=new Float32Array(s.N);this.d=new Float32Array(s.tauMax+2);
  this.pos=0;this.cnt=0;this.y1=0;this.y2=0;this.a=1-Math.exp(-2*Math.PI*1500/sampleRate);this.hop=Math.round(s.sd*0.01);this.since=0}
 process(inputs){const x=inputs[0]&&inputs[0][0];if(!x)return true;const s=this.s;
  for(let i=0;i<x.length;i++){this.y1+=this.a*(x[i]-this.y1);this.y2+=this.a*(this.y1-this.y2);
   if(++this.cnt>=s.dec){this.cnt=0;this.ring[this.pos]=this.y2;this.pos=(this.pos+1)%s.N;
    if(++this.since>=this.hop){this.since=0;for(let k=0;k<s.N;k++)this.lin[k]=this.ring[(this.pos+k)%s.N];
     const r=yinDetect(this.lin,s.sd,28,450,0.15,this.d);this.port.postMessage({f:r.f,c:r.clarity})}}}
  return true}}
registerProcessor('yin-tracker',Tracker);
class Cap extends AudioWorkletProcessor{
 constructor(o){super();this.n=o.processorOptions.ch;this.on=false;this.buf=[];this.cnt=0;this.sent=false;
  this.port.onmessage=e=>{if(e.data==='start'){this.on=true;this.buf=[];this.cnt=0;this.sent=false}else if(e.data==='stop'){this.flush(true);this.on=false}}}
 flush(done){const out=[];for(let c=0;c<this.n;c++){const a=new Float32Array(this.cnt);let o=0;for(const b of this.buf){a.set(b[c],o);o+=b[c].length}out.push(a)}
  this.port.postMessage({ch:out,done},out.map(a=>a.buffer));this.buf=[];this.cnt=0}
 process(inp){if(!this.on)return true;const x=inp[0];if(!x||!x.length)return true;
  if(!this.sent){this.sent=true;this.port.postMessage({first:currentFrame})}
  const blk=[];for(let c=0;c<this.n;c++)blk.push(new Float32Array(x[Math.min(c,x.length-1)]));this.buf.push(blk);this.cnt+=x[0].length;if(this.cnt>=8192)this.flush(false);return true}}
registerProcessor('rec-cap',Cap);
`;

/* ---------- state ---------- */
export const A={ready:false,wk:null,nch:0,stream:null,split:null,hwLabel:'',trackerMode:'none'};
export const ST={};            // strips by number

export const RP={on:false,idx:0,H:0,root:null,lvl:0,pitch:0,onset:0};   // control replay
export const testLog=[];

export const say=(m)=>{const e=$('#seqMsg');if(e)e.textContent=m};
export const stat=(m,warn)=>{const e=$('#pr-stat');if(e){e.textContent=m;e.className=warn?'pr-warn':'pr-stat'}};

/* ---------- strips ---------- */
export function mkStrip(n){
  const id='in'+n,g=()=>state.ctx.createGain(),S={n,id};
  S.mapL=g();S.mapR=g();S.selHW=g();S.selTest=g();S.selWav=g();S.testOut=g();S.wavOut=g();
  S.trim=g();S.pre=state.ctx.createAnalyser();S.pre.fftSize=2048;S.buf=new Float32Array(2048);
  S.gateG=g();S.tapIn=g();S.drv=state.ctx.createWaveShaper();S.lpf=state.ctx.createBiquadFilter();S.lpf.type='lowpass';
  const inG=g(),an=state.ctx.createAnalyser();an.fftSize=256;
  S.dry=g();S.pan=state.ctx.createStereoPanner();S.revS=g();S.dlyS=g();
  S.mapL.connect(S.selHW);S.mapR.connect(S.selHW);S.selHW.connect(S.trim);S.testOut.connect(S.selTest);S.selTest.connect(S.trim);S.wavOut.connect(S.selWav);S.selWav.connect(S.trim);
  S.trim.connect(S.pre);S.trim.connect(S.gateG);S.gateG.connect(S.tapIn);S.gateG.connect(S.drv);S.drv.connect(S.lpf);S.lpf.connect(inG);
  inG.connect(an);inG.connect(S.dry);S.dry.connect(S.pan);S.pan.connect(devs.bassPlay.in);
  inG.connect(S.revS);S.revS.connect(fx.revIn);inG.connect(S.dlyS);S.dlyS.connect(fx.dly);
  devs[id]={in:inG,out:inG,an,buf:new Float32Array(256)};
  Object.assign(S,{peak:0,rms:0,db:-120,slowDb:-90,lvl:0,onset:0,lastOn:-9,clipT:-9,gateOpen:false,gateT:-9,lastDrive:-1,lastMap:-1,lastSrc:-1,
    P:{f0:0,midiF:0,cents:0,clarity:0,voiced:false,miss:0,lastVoiced:-9,hist:[],note:null,candN:null,candT:0,noteT:-9,active:false,lastNote:null,dirty:false}});
  S.canvas=null;ST[n]=S;return S;
}
export function driveCurve(S,amt){
  if(amt<0.01){S.drv.curve=null;return}
  const k=1+amt*24,c=new Float32Array(1025),norm=Math.tanh(k);for(let i=0;i<1025;i++){const x=i/512-1;c[i]=Math.tanh(k*x)/norm}S.drv.curve=c;S.drv.oversample='2x';
}
export function stripParams(S,now){
  const t=state.ctx.currentTime,id=S.id,sm=0.03;
  const map=E(id+'.map')|0;if(map!==S.lastMap){S.lastMap=map;S.mapL.gain.value=map===0?1:map===2?0.7071:0;S.mapR.gain.value=map===1?1:map===2?0.7071:0}
  const src=E(id+'.src')|0;if(src!==S.lastSrc){S.lastSrc=src;S.selHW.gain.setTargetAtTime(src===0?1:0,t,0.01);S.selTest.gain.setTargetAtTime(src===1?1:0,t,0.01);S.selWav.gain.setTargetAtTime(src===2?1:0,t,0.01)}
  S.trim.gain.setTargetAtTime(E(id+'.trim'),t,sm);S.pan.pan.setTargetAtTime(clamp(E(id+'.pan'),-1,1),t,sm);S.lpf.frequency.setTargetAtTime(Math.min(E(id+'.lp'),state.ctx.sampleRate*0.45),t,sm);
  const dr=E(id+'.drive');if(Math.abs(dr-S.lastDrive)>0.01){S.lastDrive=dr;driveCurve(S,dr)}
  const own=E('route.c'+S.n+'_own')>0,hwMonOff=src===0&&E('play.direct')>0;
  S.dry.gain.setTargetAtTime(own&&!hwMonOff?1:0,t,sm);S.revS.gain.setTargetAtTime(own?E(id+'.rev'):0,t,sm);S.dlyS.gain.setTargetAtTime(own?E(id+'.dly'):0,t,sm);
}
/* metering, gate, onset: one analyser read per strip per frame */
export function stripLevel(S,now,dt){
  S.pre.getFloatTimeDomainData(S.buf);let pk=0,sq=0;const b=S.buf;for(let i=0;i<b.length;i++){const a=b[i],ab=a<0?-a:a;if(ab>pk)pk=ab;sq+=a*a}
  S.peak=pk;S.rms=Math.sqrt(sq/b.length);S.db=20*Math.log10(S.rms+1e-9);if(pk>=0.985)S.clipT=now;
  const thr=E(S.id+'.gate');
  if(S.db>thr){S.gateOpen=true;S.gateT=now}else if(now-S.gateT>0.15&&S.db<thr-3)S.gateOpen=false;
  S.gateG.gain.setTargetAtTime(S.gateOpen?1:0,state.ctx.currentTime,0.008);
  const x=S.gateOpen?clamp((S.db+60)/60,0,1):0;S.lvl+=(x-S.lvl)*(1-Math.exp(-dt/(x>S.lvl?0.08:0.5)));
  S.slowDb+=(S.db-S.slowDb)*(1-Math.exp(-dt/0.12));
  if(S.gateOpen&&S.db-S.slowDb>5&&now-S.lastOn>0.12){S.onset=1;S.lastOn=now}
  S.onset*=Math.exp(-dt/0.25);
}
/* ---------- tracker: worklet (fallback: same YIN on the main thread) ---------- */
export function startTracker(S){
  const spec=trackerSpec(state.ctx.sampleRate);
  if(A.wk){try{const n=new AudioWorkletNode(state.ctx,'yin-tracker',{numberOfInputs:1,numberOfOutputs:0});S.tapIn.connect(n);n.port.onmessage=e=>pitchFrame(S,performance.now()/1000,e.data.f,e.data.c);S.trk=n;A.trackerMode='worklet';return}catch(e){}}
  A.trackerMode='main thread';S.fb={spec,an:state.ctx.createAnalyser(),lin:new Float32Array(spec.N),d:new Float32Array(spec.tauMax+2),last:0};
  let fft=256;while(fft<spec.N*spec.dec)fft*=2;S.fb.an.fftSize=Math.min(32768,fft);S.fb.raw=new Float32Array(S.fb.an.fftSize);S.tapIn.connect(S.fb.an);
}
export function fallbackTrack(S,now){
  const f=S.fb;if(now-f.last<0.02)return;f.last=now;f.an.getFloatTimeDomainData(f.raw);const sp=f.spec,raw=f.raw,off=raw.length-sp.N*sp.dec;
  for(let i=0;i<sp.N;i++){let s=0;for(let k=0;k<sp.dec;k++)s+=raw[off+i*sp.dec+k];f.lin[i]=s/sp.dec}
  const r=yinDetect(f.lin,sp.sd,28,450,0.15,f.d);pitchFrame(S,now,r.f,r.c);
}
/* stable note: held >= hold ms, changes only past the hysteresis, octave jumps need twice the hold */
export function pitchFrame(S,t,f,c){
  const P=S.P;
  if(!S.gateOpen||c<E('play.clarity')||f<28||f>450){if(++P.miss>=5)P.voiced=false;if(t-P.lastVoiced>0.6&&P.active){P.active=false}if(t-P.lastVoiced>0.25)P.hist.length=0;return}
  P.miss=0;P.voiced=true;P.lastVoiced=t;P.f0=f;P.clarity=c;P.hist.push(midiOf(f));if(P.hist.length>5)P.hist.shift();
  const m=median(P.hist);P.midiF=m;
  const hyst=E('play.hyst')/100,hold=E('play.hold')/1000;let cand=Math.round(m);if(P.note!=null&&Math.abs(m-P.note)<hyst)cand=P.note;
  P.cents=(m-(P.note!=null&&Math.abs(m-P.note)<hyst?P.note:Math.round(m)))*100;
  if(cand===P.note){P.candN=null;P.active=true;return}
  if(cand!==P.candN){P.candN=cand;P.candT=t}
  const oct=P.note!=null&&Math.abs(cand-P.note)%12===0;
  if(t-P.candT>=hold*(oct?2:1)){P.note=cand;P.lastNote=cand;P.noteT=t;P.candN=null;P.active=true;P.dirty=true;S.onset=1;S.lastOn=t}
}

/* ---------- test source: a synthetic bass line (CH2) and a held melody (CH1), scheduled with a look-ahead ---------- */
export const TEST={bpm:96,bass:[28,28,31,33,33,36,38,38,35,35,33,31],mel:[57,60,64,62],next:[0,0,0],idx:[0,0,0]};
export function testNote(S,t,midi,dur,kind){
  const f=440*Math.pow(2,(midi-69)/12),o=state.ctx.createOscillator(),e=state.ctx.createGain(),lp=state.ctx.createBiquadFilter();
  o.type=kind==='bass'?'sawtooth':'triangle';o.frequency.value=f;lp.type='lowpass';lp.frequency.setValueAtTime(kind==='bass'?900:2500,t);if(kind==='bass')lp.frequency.exponentialRampToValueAtTime(260,t+dur);
  e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(kind==='bass'?0.55:0.35,t+0.012);e.gain.exponentialRampToValueAtTime(kind==='bass'?0.22:0.3,t+dur*0.9);e.gain.linearRampToValueAtTime(0.0001,t+dur);
  o.connect(lp);lp.connect(e);e.connect(S.testOut);o.start(t);o.stop(t+dur+0.05);
  testLog.push({strip:S.n,t,midi});if(testLog.length>400)testLog.shift();
}
export function testSchedule(){
  if(!A.ready||!state.ctx||state.ctx.state!=='running')return;const beat=60/TEST.bpm,look=state.ctx.currentTime+0.35;
  [1,2].forEach(n=>{const S=ST[n];if(E(S.id+'.src')!==1){TEST.next[n]=Math.max(TEST.next[n],state.ctx.currentTime+0.05);return}
    if(!TEST.next[n]||TEST.next[n]<state.ctx.currentTime)TEST.next[n]=state.ctx.currentTime+0.05;
    while(TEST.next[n]<look){const t=TEST.next[n];
      if(n===2){const m=TEST.bass[TEST.idx[n]++%TEST.bass.length];testNote(S,t,m,beat*0.88,'bass');TEST.next[n]+=beat}
      else{const m=TEST.mel[TEST.idx[n]++%TEST.mel.length];testNote(S,t,m,beat*1.9,'mel');TEST.next[n]+=beat*2}}});
}

/* ---------- hardware input ---------- */
export const LS='conflictrack.playrack.device';
export async function refreshDevices(){
  const sel=$('#pr-dev');if(!sel||!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;
  let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput')}catch(e){}
  let saved=null;try{saved=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  const cur=sel.value;sel.innerHTML='';
  list.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('audio input '+(i+1));sel.appendChild(o)});
  if(!list.length){const o=document.createElement('option');o.value='';o.textContent='(no audio inputs found)';sel.appendChild(o)}
  let pick=list.find(d=>d.deviceId&&d.deviceId===cur)||(saved&&(list.find(d=>d.deviceId===saved.id)||list.find(d=>saved.label&&d.label===saved.label)))||list.find(d=>/umc|u-?phoria|behringer/i.test(d.label))||list[0];
  if(pick)sel.value=pick.deviceId;
  refreshOutputs();
}
/* output: AudioContext.setSinkId (Chrome / Edge 110+); '' = the system default */
export const LSO='conflictrack.playrack.output';
export async function refreshOutputs(){
  const so=$('#pr-out');if(!so)return;const can=!!(window.AudioContext&&AudioContext.prototype.setSinkId);
  let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId!=='default'&&d.deviceId!=='communications')}catch(e){}
  let saved='';try{saved=localStorage.getItem(LSO)||''}catch(e){}const cur=so.value||saved;so.innerHTML='';
  const d0=document.createElement('option');d0.value='';d0.textContent='system default';so.appendChild(d0);
  list.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('audio output '+(i+1));so.appendChild(o)});
  so.value=list.some(d=>d.deviceId===cur)?cur:'';so.disabled=!can;so.title=can?'Where the whole rack plays':'This browser cannot choose an output (use Chrome or Edge); the system default is used.';
}
export async function applyOutput(){
  const so=$('#pr-out');if(!so||!state.ctx||!state.ctx.setSinkId)return;
  try{await state.ctx.setSinkId(so.value||'');try{localStorage.setItem(LSO,so.value)}catch(e){}stat('Output: '+(so.value?so.options[so.selectedIndex].textContent:'system default')+'.')}
  catch(e){stat('Could not switch the output: '+(e&&e.message||e),true)}
}
export function stopHW(){if(A.stream){A.stream.getTracks().forEach(t=>t.stop());A.stream=null}if(A.split){try{A.split.disconnect()}catch(e){}A.split=null}}
export async function enableHW(){
  if(!state.ctx||!A.ready){stat('Press POWER ON first: the audio engine has to be running.',true);return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){stat('This browser has no audio capture (needs https or localhost).',true);return}
  stopHW();const id=$('#pr-dev').value,audio={echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2},latency:{ideal:0.01}};if(id)audio.deviceId={exact:id};
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio});A.stream=stream;const tr=stream.getAudioTracks()[0],set=tr.getSettings?tr.getSettings():{};
    A.nch=set.channelCount||2;A.hwLabel=tr.label||'input';const src=state.ctx.createMediaStreamSource(stream);A.split=state.ctx.createChannelSplitter(2);src.connect(A.split);
    [1,2].forEach(n=>{A.split.connect(ST[n].mapL,0);A.split.connect(ST[n].mapR,1)});
    try{localStorage.setItem(LS,JSON.stringify({id:tr.getSettings().deviceId||id,label:tr.label}))}catch(e){}
    await refreshDevices();
    if(A.nch<2){base['in1.map']=0;base['in2.map']=0;syncUI();stat('Input on: '+A.hwLabel+' (mono device: both strips read input 1; CH2 needs a 2-channel interface).',true)}
    else stat('Input on: '+A.hwLabel+', '+A.nch+' channels. CH1 = left, CH2 = right (INST 2).');
  }catch(e){stat('Could not open the input: '+(e&&e.name||'error')+(e&&e.message?' ('+e.message+')':''),true)}
}
export function loadWav(S,file){
  if(!state.ctx)return;file.arrayBuffer().then(ab=>state.ctx.decodeAudioData(ab)).then(buf=>{
    if(S.wavSrc){try{S.wavSrc.stop()}catch(e){}}const s=state.ctx.createBufferSource();s.buffer=buf;s.loop=true;s.connect(S.wavOut);s.start();S.wavSrc=s;
    base[S.id+'.src']=2;syncUI();stat(S.id.toUpperCase()+': loaded '+file.name+' ('+buf.duration.toFixed(1)+' s, looping)')}).catch(e=>stat('Could not read that file as audio: '+e.message,true));
}

/* ---------- hope, harmony, feeds ---------- */
export const KMAP={drone:'kDrone',pulse:'kPulse',shaker:'kShaker',strings:'kStrings',weapons:'kWeap',bass:'kBass',sev:'kSev'};
export const fold=m=>31+(((m-31)%12)+12)%12;           // into the drone range 31..42
hooks.hopeScale=id=>{const k=KMAP[id];if(!k||!state.H)return 1;return 1-state.H*E('hope.'+k)*(1-E('hope.floor'))};
hooks.afterRoot=()=>{if(state.rootOverride!=null&&E('hope.hroot')>0&&E('hope.on')>0)state.rootMidi=state.rootOverride};
hooks.bpm=b=>lockedNow()?E('seq.bpm'):b;
export function hopeTick(now,dt){
  const on=E('hope.on')>0;
  if(RP.on&&E('hope.on')>0){state.H=RP.H;state.rootOverride=RP.root;modeSet();return}
  let L=0,harm=null,harmT=-9,anyAct=false;
  [1,2].forEach(n=>{const S=ST[n],P=S.P;if(E('route.c'+n+'_hope')>0)L=Math.max(L,S.lvl);
    if(E('route.c'+n+'_harm')>0&&P.note!=null){if(P.active)anyAct=true;if(P.noteT>harmT){harmT=P.noteT;harm=P.note}}});
  if(!on){state.H=0}
  else if(L>E('hope.thresh')){state.H=Math.min(1,state.H+dt/E('hope.rise')*Math.min(1,L/0.7));state.hopeLast=now}
  else if(now-state.hopeLast>0.5)state.H=Math.max(0,state.H-dt/E('hope.fall'));
  if(harm!=null&&anyAct)state.rootOverride=fold(harm);else if(state.rootOverride!=null&&state.H<=0.001&&!anyAct)state.rootOverride=null;   // a new override needs a strip that is playing now; it then stays while H>0
  modeSet();
}
export function modeSet(){
  const tgt=state.H*4;while(tgt>state.modeIdx+0.5+0.06&&state.modeIdx<4)state.modeIdx++;while(tgt<state.modeIdx-0.5-0.06&&state.modeIdx>0)state.modeIdx--;
  SCALE.mode=(E('hope.hmode')>0&&E('hope.on')>0)?MODE_NAMES[state.modeIdx]:'phrygian';
}
export function feeds(){
  const S=ST[2],P=S.P;
  if(RP.on){state.srcVal.bassLevel=RP.lvl;state.srcVal.bassPitch=RP.pitch;state.srcVal.bassOnset=RP.onset}
  else{state.srcVal.bassLevel=S.lvl;state.srcVal.bassOnset=S.onset;const m=P.note!=null?P.note:(P.lastNote!=null?P.lastNote:28);state.srcVal.bassPitch=clamp((m-28)/27,0,1)}
  state.srcVal.hope=state.H;window.HOPE=state.H;state.srcVal.padX=base['pad.x'];state.srcVal.padY=base['pad.y'];
}

/* ---------- init: runs once when the audio engine starts ---------- */
hooks.init=()=>{
  const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;g.connect(an);g.connect(fx.master);devs.bassPlay={in:g,out:g,an,buf:new Float32Array(256)};
  A.pb=state.ctx.createGain();A.pb.connect(g);A.lane={};['ch1','ch2','master'].forEach(l=>{const x=state.ctx.createGain();x.connect(A.pb);A.lane[l]=x});
  ['pad','keys'].forEach(id=>{const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;g.connect(an);g.connect(fx.master);devs[id]={in:g,out:g,an,buf:new Float32Array(256)}});
  mkStrip(1);mkStrip(2);A.built=true;
  const url=URL.createObjectURL(new Blob([WORKLET],{type:'text/javascript'}));
  const done=()=>{[1,2].forEach(n=>startTracker(ST[n]));A.ready=true;URL.revokeObjectURL(url);stat('Engine on. Pick the interface and press ENABLE INPUT, or choose "test synth" as the source of a strip.')};
  if(state.ctx.audioWorklet)state.ctx.audioWorklet.addModule(url).then(()=>{A.wk=true;done()}).catch(e=>{A.wk=false;done();stat('AudioWorklet not available ('+e.message+'): tracker runs on the main thread, recording is off.',true)});
  else{A.wk=false;done()}
  setInterval(testSchedule,60);refreshDevices().then(applyOutput);
};

/* ---------- sequencer: session, transport, record, play, control lane ---------- */
export const T={state:'stop',pos:0,pos0:0,ctx0:0,countEnd:0,recOn:false,punchDone:false,srcs:[],clickNext:0};
export const sess={clips:[],ctl:{init:null,ev:[]},sel:null,nextId:1,created:Date.now()};
export const caps={};                 // lane -> {node, chunks, first, n}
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
  sess.clips.forEach(c=>{if(c.mute||!laneAudible(c.lane))return;const end=c.start+c.dur;if(!c.loop&&end<=p0)return;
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
export function play(){if(!engineOk())return;if(T.state==='play'||T.state==='rec'){stopT();return}startPlay(T.pos)}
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
  T.pos0=T.pos;T.ctx0=state.ctx.currentTime+0.06;T.state='rec';T.recOn=false;T.punchDone=false;T.clickNext=Math.ceil(T.pos0/beatSec()-1e-6)*beatSec();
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
        const start=C.t0+(C.first/state.ctx.sampleRate-C.c0);const c=addClip(lane2,ch,state.ctx.sampleRate,start);say('Recorded '+lane2.toUpperCase()+': '+c.dur.toFixed(1)+' s');}
      C.chunks=[];C.first=null;C.busy=false}};
  return C;
}
export function recBegin(){
  T.recOn=true;
  [['ch1',()=>ST[1].trim,1],['ch2',()=>ST[2].trim,1],['master',()=>fx.master,2]].forEach(([l,src,nch])=>{
    if(!armed(l))return;if(!caps[l])caps[l]=mkCap(l,src(),nch);const C=caps[l];if(!C){say('Recording needs AudioWorklet support.');return}
    C.chunks=[];C.first=null;C.t0=curPos();C.c0=state.ctx.currentTime;C.busy=true;C.node.port.postMessage('start')});
  if(armed('control')){sess.ctl.init=snapshot();sess.ctl.ev=[];state.ctlLast=snapshot();state.ctlT=-1;sess.ctl.t0=curPos();sess.ctl.rec=true;}
  say('Recording '+LANES.filter(l=>armed(l[0])).map(l=>l[1]).join(' + ')+'…');
}
export function recEnd(){
  T.recOn=false;Object.keys(caps).forEach(l=>{const C=caps[l];if(C&&C.busy)C.node.port.postMessage('stop')});
  if(sess.ctl.rec){sess.ctl.rec=false;sess.ctl.dur=curPos()-sess.ctl.t0}
}

/* ---------- CONTROL lane: every parameter and routing change, with the data time ---------- */

export function snapshot(){const b={},m={};Object.keys(PD).forEach(k=>{if(KEYS_NO_REC(k))return;b[k]=base[k];m[k]=[mod[k].src,mod[k].amt]});return {b,m,dataT:state.dataT,playing:state.playing,H:state.H}}
export function ctlRecord(pos,now){
  const ev=sess.ctl.ev,L=state.ctlLast;
  Object.keys(PD).forEach(k=>{if(KEYS_NO_REC(k))return;if(base[k]!==L.b[k]){ev.push({t:pos,b:k,v:base[k],d:state.dataT});L.b[k]=base[k]}
    const m=mod[k],lm=L.m[k];if(m.src!==lm[0]||m.amt!==lm[1]){ev.push({t:pos,m:k,s:m.src,a:m.amt,d:state.dataT});L.m[k]=[m.src,m.amt]}});
  if(state.playing!==L.playing){ev.push({t:pos,p:state.playing?1:0,d:state.dataT});L.playing=state.playing}
  if(pos-state.ctlT>=1){state.ctlT=pos;ev.push({t:pos,dt:state.dataT})}
  if(pos-state.ctlFeedT>=0.1){state.ctlFeedT=pos;const S=ST[2];ev.push({t:pos,f:[+state.H.toFixed(4),state.rootOverride,+S.lvl.toFixed(3),+state.srcVal.bassPitch.toFixed(3),+S.onset.toFixed(3)]})}
}
export function applySnapshot(s){Object.keys(s.b).forEach(k=>{if(PD[k]){base[k]=s.b[k]}});Object.keys(s.m).forEach(k=>{if(PD[k])mod[k]={src:s.m[k][0],amt:s.m[k][1]}});
  syncUI();if(state.DATA)jumpTo(s.dataT);state.playing=!!s.playing;$('#play').textContent=state.playing?'PAUSE':'PLAY'}
export function replayStart(p0){
  RP.on=false;if(T.state==='rec'&&armed('control'))return;if(!laneAudible('control')||!sess.ctl.ev.length||!sess.ctl.init)return;
  RP.idx=0;RP.on=true;RP.initDone=false;RP.t0=sess.ctl.t0||0;replayRun(p0);
}
export function replayRun(pos){
  const ev=sess.ctl.ev;let dirty=false;
  if(!RP.initDone){if(pos<RP.t0)return;RP.initDone=true;applySnapshot(sess.ctl.init)}
  while(RP.idx<ev.length&&ev[RP.idx].t<=pos){const e=ev[RP.idx++];
    if(e.b!==undefined&&PD[e.b]){base[e.b]=e.v;dirty=true}
    else if(e.m!==undefined&&PD[e.m]){mod[e.m]={src:e.s,amt:e.a};dirty=true}
    else if(e.n){if(pos-e.t<0.3)noteOn(e.n[0],e.n[1],e.n[2],{replay:true})}
    else if(e.p!==undefined){state.playing=!!e.p;$('#play').textContent=state.playing?'PAUSE':'PLAY'}
    else if(e.dt!==undefined){if(state.DATA&&Math.abs(state.dataT-e.dt)>0.25)jumpTo(e.dt)}
    else if(e.f){RP.H=e.f[0];RP.root=e.f[1];RP.lvl=e.f[2];RP.pitch=e.f[3];RP.onset=e.f[4]}}
  if(dirty)syncUI();
  if(RP.idx>=ev.length&&pos>(ev.length?ev[ev.length-1].t:0)+0.5)RP.on=false;
}

/* ---------- WAV (32-bit float), zip (store), takes on disk ---------- */
export function wavBytes(ch,sr){
  const n=ch[0].length,nc=ch.length,buf=new ArrayBuffer(44+n*nc*4),v=new DataView(buf),w=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i))};
  w(0,'RIFF');v.setUint32(4,36+n*nc*4,true);w(8,'WAVE');w(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,3,true);v.setUint16(22,nc,true);v.setUint32(24,sr,true);v.setUint32(28,sr*nc*4,true);v.setUint16(32,nc*4,true);v.setUint16(34,32,true);
  w(36,'data');v.setUint32(40,n*nc*4,true);let o=44;for(let i=0;i<n;i++)for(let c=0;c<nc;c++){v.setFloat32(o,ch[c][i],true);o+=4}return new Uint8Array(buf);
}
export function parseWav(u8){
  const v=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);if(String.fromCharCode(...u8.slice(0,4))!=='RIFF')throw new Error('not a WAV');
  let o=12,fmt=null,data=null;while(o+8<=u8.length){const id=String.fromCharCode(...u8.slice(o,o+4)),sz=v.getUint32(o+4,true);
    if(id==='fmt ')fmt={tag:v.getUint16(o+8,true),nc:v.getUint16(o+10,true),sr:v.getUint32(o+12,true),bits:v.getUint16(o+22,true)};else if(id==='data'){data=[o+8,sz]}o+=8+sz+(sz&1)}
  if(!fmt||!data)throw new Error('bad WAV');const bps=fmt.bits/8,n=Math.floor(data[1]/(bps*fmt.nc)),ch=[];for(let c=0;c<fmt.nc;c++)ch.push(new Float32Array(n));
  let p=data[0];for(let i=0;i<n;i++)for(let c=0;c<fmt.nc;c++){ch[c][i]=fmt.tag===3?v.getFloat32(p,true):v.getInt16(p,true)/32768;p+=bps}
  return {ch,sr:fmt.sr};
}
export const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
export const crc32=u8=>{let c=0xFFFFFFFF;for(let i=0;i<u8.length;i++)c=CRC[(c^u8[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
export function zipBytes(files){
  const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  files.forEach(f=>{const nm=enc.encode(f.name),crc=crc32(f.bytes),h=new DataView(new ArrayBuffer(30));
    h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint32(14,crc,true);h.setUint32(18,f.bytes.length,true);h.setUint32(22,f.bytes.length,true);h.setUint16(26,nm.length,true);
    parts.push(new Uint8Array(h.buffer),nm,f.bytes);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,f.bytes.length,true);c.setUint32(24,f.bytes.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
    cen.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+f.bytes.length});
  const cl=cen.reduce((a,b)=>a+b.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cl,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/zip'});
}
export function download(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(a.href)},2000)}
export const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())}
export function exportFiles(){
  const files=[],lanes={ch1:[],ch2:[],master:[]};
  sess.clips.forEach(c=>{const file=c.lane+'-'+String(c.id).padStart(3,'0')+'.wav';files.push({name:file,bytes:wavBytes(c.ch,c.sr)});
    lanes[c.lane].push({id:c.id,file,start:c.start,off:c.off,dur:c.dur,total:c.total,sr:c.sr,channels:c.ch.length,mute:c.mute,loop:c.loop})});
  const json={format:'conflict-rack-take',version:1,created:new Date(sess.created).toISOString(),tempo:{mode:E('seq.mode')===1?'locked':'free',bpm:E('seq.bpm')},lanes,control:{t0:sess.ctl.t0||0,dur:sess.ctl.dur||0,init:sess.ctl.init,ev:sess.ctl.ev},
    note:'Raw takes of the Conflict Rack Play Rack. WAV files are 32-bit float. Events: b=param, m=modulation, p=data play/pause, dt=data time, f=[H,root,bassLevel,bassPitch,bassOnset].'};
  files.unshift({name:'session.json',bytes:new TextEncoder().encode(JSON.stringify(json))});return files;
}
/* the folder handle is remembered in IndexedDB so the folder is chosen once */
export const idb=()=>new Promise((res,rej)=>{const r=indexedDB.open('conflictrack-playrack',1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
export const idbGet=async k=>{const d=await idb();return new Promise(res=>{const q=d.transaction('h').objectStore('h').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})};
export const idbPut=async(k,v)=>{const d=await idb();return new Promise(res=>{const q=d.transaction('h','readwrite').objectStore('h').put(v,k);q.onsuccess=()=>res();q.onerror=()=>res()})};
export async function takesDir(pick){
  let h=await idbGet('dir').catch(()=>null);
  if(h&&!pick){let p=await h.queryPermission({mode:'readwrite'});if(p!=='granted')p=await h.requestPermission({mode:'readwrite'});if(p==='granted')return h}
  h=await window.showDirectoryPicker({id:'conflict-rack-takes',mode:'readwrite'});
  if(h.name!=='takes')h=await h.getDirectoryHandle('takes',{create:true});
  await idbPut('dir',h);return h;
}
export async function saveTake(opt){
  if(!sess.clips.length&&!sess.ctl.ev.length){say('Nothing to save yet: record something first.');return null}
  const files=exportFiles(),name='take-'+stamp();
  if(!(opt&&opt.zip)&&window.showDirectoryPicker){
    try{const d=await takesDir(false),t=await d.getDirectoryHandle(name,{create:true});
      for(const f of files){const fh=await t.getFileHandle(f.name,{create:true}),w=await fh.createWritable();await w.write(f.bytes);await w.close()}
      say('Saved '+files.length+' files to '+d.name+'/'+name+'/');return {dir:name,files:files.map(f=>f.name)}}
    catch(e){if(e&&e.name==='AbortError'){say('Save cancelled.');return null}say('Folder not available ('+(e&&e.message||e.name)+'): downloading a zip instead.')}
  }
  download(name+'.zip',zipBytes(files));say('Downloaded '+name+'.zip ('+files.length+' files). Unzip it into takes/.');return {zip:name+'.zip',files:files.map(f=>f.name)};
}
export async function loadFiles(map){ // map: name -> Uint8Array
  const js=map['session.json'];if(!js)throw new Error('session.json missing');const j=JSON.parse(new TextDecoder().decode(js));if(j.format!=='conflict-rack-take')throw new Error('not a take');
  stopT();sess.clips=[];sess.nextId=1;sess.sel=null;
  Object.keys(j.lanes).forEach(l=>j.lanes[l].forEach(c=>{const b=map[c.file];if(!b)return;const w=parseWav(b);const k=addClip(l,w.ch,w.sr,c.start,{off:c.off,dur:c.dur,mute:c.mute,loop:c.loop});if(c.id>=sess.nextId)sess.nextId=c.id+1;k.id=c.id}));
  sess.ctl={init:j.control.init,ev:j.control.ev||[],t0:j.control.t0||0,dur:j.control.dur||0};sess.sel=null;showClip();say('Loaded take: '+sess.clips.length+' clips, '+sess.ctl.ev.length+' control events.');
}
export async function loadTake(){
  if(window.showDirectoryPicker){try{
    let d=await takesDir(false).catch(()=>null);if(!d)d=await takesDir(true);
    let t=null;try{await d.getFileHandle('session.json');t=d}catch(e){const names=[];for await(const [n,h] of d.entries())if(h.kind==='directory'&&n.startsWith('take-'))names.push(n);names.sort();if(names.length)t=await d.getDirectoryHandle(names[names.length-1])}
    if(!t){say('No take found in '+d.name+'/ . Record and save one first.');return}
    const map={};for await(const [n,h] of t.entries())if(h.kind==='file')map[n]=new Uint8Array(await (await h.getFile()).arrayBuffer());await loadFiles(map);return}
  catch(e){if(e&&e.name==='AbortError')return;say('Could not read the folder ('+e.message+'). Pick the files instead.')}}
  $('#tFiles').click();
}
$('#tFiles').onchange=async e=>{const map={};for(const f of e.target.files)map[f.name]=new Uint8Array(await f.arrayBuffer());e.target.value='';try{await loadFiles(map)}catch(x){say('Could not load: '+x.message)}};

/* ---------- timeline drawing + mouse ---------- */

export const pxS=()=>state.TL.w/state.TL.span, xOf=t=>t*pxS(), tOf=x=>x/pxS();
export function laneIdx(l){return LANES.findIndex(x=>x[0]===l)}
hooks.seqDraw=(tc,w,h,d,rh,lh)=>{
  const pos=state.ctx?curPos():T.pos;state.TL={d,rh,lh,w,span:Math.max(24,sessLen()*1.12,pos*1.05)};const px=pxS();
  tc.fillStyle='#0f1217';tc.fillRect(0,0,w,rh);tc.font=(10*d)+'px ui-sans-serif,sans-serif';tc.textBaseline='middle';
  const bs=barSec();let every=1;while(bs*every*px<46*d)every*=2;
  for(let b=0;b*bs<=state.TL.span+bs;b++){const x=Math.round(b*bs*px)+0.5,big=b%every===0;if(x>w)break;tc.strokeStyle=big?'#667':'#334';tc.beginPath();tc.moveTo(x,big?rh*0.4:rh*0.65);tc.lineTo(x,rh);tc.stroke();
    if(big){tc.fillStyle='#8a94a2';tc.fillText(String(b+1),x+3*d,rh*0.32);tc.fillStyle='#5f6875';tc.fillText((b*bs).toFixed(bs*every<8?1:0)+'s',x+3*d,rh*0.72)}}
  if(E('seq.punch')>0){tc.fillStyle='#e0605a55';tc.fillRect(xOf(E('seq.pin')),0,xOf(E('seq.pout'))-xOf(E('seq.pin')),rh)}
  LANES.forEach(([l],i)=>{const y=rh+i*lh;tc.fillStyle=i%2?'#0d1015':'#10141a';tc.fillRect(0,y,w,lh);tc.strokeStyle='#000';tc.beginPath();tc.moveTo(0,y+0.5);tc.lineTo(w,y+0.5);tc.stroke();
    tc.strokeStyle='#ffffff0a';for(let b=1;b*bs<=state.TL.span;b++){const x=Math.round(b*bs*px)+0.5;tc.beginPath();tc.moveTo(x,y);tc.lineTo(x,y+lh);tc.stroke()}
    if(armed(l)){tc.fillStyle='#ff3b3b';tc.fillRect(0,y+2*d,3*d,lh-4*d)}
    if(l==='control'){const c=sess.ctl,t0=c.t0||0;if(c.ev.length||c.rec){const t1=c.rec?pos:t0+(c.dur||0);tc.fillStyle=laneAudible('control')?'#3a5e6a':'#2a3238';tc.fillRect(xOf(t0),y+4*d,Math.max(2,xOf(t1)-xOf(t0)),lh-8*d);
        tc.fillStyle='#9fe3ee';c.ev.forEach(e=>{if(e.b!==undefined||e.m!==undefined){tc.fillRect(Math.round(xOf(e.t)),y+5*d,1*d,lh-10*d)}});
        tc.beginPath();tc.strokeStyle='#ffb347';tc.lineWidth=1*d;let first=true;c.ev.forEach(e=>{if(e.f){const X=xOf(e.t),Y=y+lh-5*d-e.f[0]*(lh-10*d);first?tc.moveTo(X,Y):tc.lineTo(X,Y);first=false}});tc.stroke()}}
  });
  sess.clips.forEach(c=>{const i=laneIdx(c.lane),y=rh+i*lh+3*d,hh=lh-6*d,x0=xOf(c.start),x1=xOf(c.start+c.dur),aud=!c.mute&&laneAudible(c.lane);
    tc.fillStyle=aud?(c.lane==='master'?'#4d5d86':c.lane==='ch1'?'#8a5a2a':'#7a3d8c'):'#333a44';tc.fillRect(x0,y,Math.max(2,x1-x0),hh);
    tc.fillStyle=aud?'#ffffffcc':'#8a94a2aa';const bins=c.pk.length,b0=Math.floor(c.off/c.total*bins),b1=Math.max(b0+1,Math.floor((c.off+c.dur)/c.total*bins)),n=Math.max(1,Math.floor(x1-x0));
    for(let k=0;k<n;k+=Math.max(1,Math.floor(d))){const b=b0+Math.floor(k/n*(b1-b0)),a=Math.min(1,c.pk[b]*1.6)*hh/2;tc.fillRect(x0+k,y+hh/2-a,Math.max(1,d),Math.max(1,a*2))}
    if(c.loop){tc.fillStyle='#fff';tc.fillText('\u221E',x1-12*d,y+8*d)}
    if(c.id===sess.sel){tc.strokeStyle='#ffd27a';tc.lineWidth=2*d;tc.strokeRect(x0,y,Math.max(2,x1-x0),hh);tc.lineWidth=1}});
  if(T.recOn){LANES.forEach(([l],i)=>{if(l==='control'||!armed(l)||!caps[l]||!caps[l].busy)return;const y=rh+i*lh+3*d,x0=xOf(caps[l].t0);tc.fillStyle='#ff3b3b88';tc.fillRect(x0,y,Math.max(2,xOf(pos)-x0),lh-6*d)})}
  const x=xOf(pos);tc.strokeStyle='#ffb347';tc.lineWidth=2*d;tc.beginPath();tc.moveTo(x,0);tc.lineTo(x,h);tc.stroke();tc.lineWidth=1;
};
(()=>{
  const tl=$('#tl');let drag=null;
  const pt=e=>{const r=tl.getBoundingClientRect(),k=tl.width/r.width;return {x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k}};
  const hit=p=>{const i=Math.floor((p.y-state.TL.rh)/state.TL.lh);if(i<0||i>2)return null;const l=LANES[i][0];
    for(let k=sess.clips.length-1;k>=0;k--){const c=sess.clips[k];if(c.lane!==l)continue;const x0=xOf(c.start),x1=xOf(c.start+c.dur);if(p.x>=x0-2&&p.x<=x1+2){const e=6*state.TL.d;return {c,mode:p.x<x0+e?'l':p.x>x1-e?'r':'m'}}}return null};
  tl.addEventListener('pointerdown',e=>{if(e.button)return;const p=pt(e);
    if(p.y<state.TL.rh){seek(tOf(p.x));return}
    const h=hit(p);if(!h){sess.sel=null;showClip();seek(tOf(p.x));return}
    sess.sel=h.c.id;showClip();drag={c:h.c,mode:h.mode,x:p.x,start:h.c.start,off:h.c.off,dur:h.c.dur};tl.setPointerCapture(e.pointerId)});
  tl.addEventListener('pointermove',e=>{const p=pt(e);
    if(!drag){const h=p.y>state.TL.rh?hit(p):null;tl.style.cursor=h?(h.mode==='m'?'grab':'ew-resize'):'pointer';return}
    const dt=tOf(p.x-drag.x),c=drag.c;
    if(drag.mode==='m')c.start=Math.max(0,drag.start+dt);
    else if(drag.mode==='l'){const m=clamp(dt,-drag.off,drag.dur-0.1);c.start=drag.start+m;c.off=drag.off+m;c.dur=drag.dur-m}
    else c.dur=clamp(drag.dur+dt,0.1,c.total-c.off);
    showClip()});
  const end=()=>{if(drag){drag=null;if(T.state==='play')scheduleClips(curPos())}};tl.addEventListener('pointerup',end);tl.addEventListener('pointercancel',end);
  tl.addEventListener('keydown',e=>{const c=clipById(sess.sel);
    if(e.key===' '){e.preventDefault();play()}else if(e.key==='Home'){e.preventDefault();rew()}else if(e.key==='Delete'&&c){delClip(c)}else if((e.key==='m'||e.key==='M')&&c){c.mute=!c.mute;showClip()}
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const k=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:0.1);if(c){c.start=Math.max(0,c.start+k);showClip()}else seek(Math.max(0,curPos()+k))}});
})();
export function seek(t){t=Math.max(0,t);if(T.state==='stop'||T.state==='count'){T.pos=t}else{T.pos0=t;T.ctx0=state.ctx.currentTime+0.06;T.clickNext=Math.ceil(t/beatSec()-1e-6)*beatSec();scheduleClips(t);if(T.state==='play')replayStart(t)}}
export function delClip(c){sess.clips=sess.clips.filter(x=>x!==c);if(sess.sel===c.id)sess.sel=null;showClip();if(T.state==='play')scheduleClips(curPos())}
export function showClip(){
  const c=clipById(sess.sel),bar=$('#clipbar');bar.hidden=!c;if(!c)return;
  const set=(id,v)=>{const e=$(id);if(document.activeElement!==e)e.value=(+v).toFixed(2)};
  $('#cbName').textContent=c.lane.toUpperCase()+' #'+c.id;set('#cbStart',c.start);set('#cbOff',c.off);set('#cbDur',c.dur);
  $('#cbMute').setAttribute('aria-pressed',c.mute);$('#cbLoop').setAttribute('aria-pressed',c.loop);
}
(()=>{const sel=()=>clipById(sess.sel),re=()=>{if(T.state==='play'||T.state==='rec')scheduleClips(curPos())};
  $('#cbStart').onchange=e=>{const c=sel();if(c){c.start=Math.max(0,+e.target.value||0);showClip();re()}};
  $('#cbOff').onchange=e=>{const c=sel();if(c){c.off=clamp(+e.target.value||0,0,c.total-0.1);c.dur=Math.min(c.dur,c.total-c.off);showClip();re()}};
  $('#cbDur').onchange=e=>{const c=sel();if(c){c.dur=clamp(+e.target.value||0.1,0.1,c.total-c.off);showClip();re()}};
  $('#cbMute').onclick=()=>{const c=sel();if(c){c.mute=!c.mute;showClip();re()}};$('#cbLoop').onclick=()=>{const c=sel();if(c){c.loop=!c.loop;showClip();re()}};
  $('#cbDel').onclick=()=>{const c=sel();if(c)delClip(c)};
  $('#cbWav').onclick=()=>{const c=sel();if(c)download(c.lane+'-'+String(c.id).padStart(3,'0')+'.wav',new Blob([wavBytes(c.ch,c.sr)],{type:'audio/wav'}))};
})();

/* ---------- UI: tabs, transport, lanes, strip extras, tuner, hope view ---------- */
export const dh=id=>$('#dev-'+id);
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
buildExtras();
export function setTab(w){state.tab=w;const pl=w==='play';$('#rack').hidden=pl;$('#rackPlay').hidden=!pl;$('#tabRack').setAttribute('aria-selected',!pl);$('#tabPlay').setAttribute('aria-selected',pl);document.body.dataset.tab=w;$('#rackcol').scrollTop=0}
$('#tabRack').onclick=()=>setTab('rack');$('#tabPlay').onclick=()=>setTab('play');
$('.tabs').addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();const t=state.tab==='rack'?'play':'rack';setTab(t);$('#tab'+(t==='rack'?'Rack':'Play')).focus()}});
export function btns(){
  const st=T.state;$('#tPlay').classList.toggle('on',st==='play'||st==='rec');$('#tPlay').setAttribute('aria-label',st==='play'||st==='rec'?'pause':'play');
  $('#tRec').setAttribute('aria-pressed',st==='rec'||st==='count');$('#tLoop').setAttribute('aria-pressed',E('seq.loop')>0);
}
$('#tPlay').onclick=play;$('#tStop').onclick=()=>{if(T.state==='stop')T.pos=0;stopT()};$('#tRew').onclick=rew;$('#tRec').onclick=record;
$('#tLoop').onclick=()=>{ui['seq.loop'].tog.click();btns()};
$('#tSave').onclick=e=>saveTake({zip:e.shiftKey});$('#tLoad').onclick=loadTake;
$('#tClr').onclick=()=>{stopT();T.pos=0;sess.clips=[];sess.ctl={init:null,ev:[]};sess.sel=null;showClip();say('Session cleared.')};
(()=>{ // lane buttons: M, S, R (R is the recorder box of the patch bay)
  document.querySelectorAll('#lanes .lane').forEach((row,i)=>{const l=LANES[i][0],b=row.querySelectorAll('button');
    b[0].onclick=()=>{laneM[l]=!laneM[l];b[0].setAttribute('aria-pressed',laneM[l]);if(T.state==='play')scheduleClips(curPos())};
    b[1].onclick=()=>{laneS[l]=!laneS[l];b[1].setAttribute('aria-pressed',laneS[l]);if(T.state==='play')scheduleClips(curPos())};
    b[2].onclick=()=>ui[LANES[i][2]].tog.click();b[2].title='arm for recording ('+LANES[i][2]+')';row._r=b[2]});
})();
document.addEventListener('keydown',e=>{if(state.tab!=='play'||e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target,tag=t&&t.tagName;if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||tag==='BUTTON'||(t&&t.getAttribute&&t.getAttribute('role')==='slider'))return;
  if(e.key===' '){e.preventDefault();play()}});

/* ---------- drawing the Play tab ---------- */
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

/* ---------- per-frame work ---------- */

hooks.tick=(now,dt)=>{
  if(!A.built)return;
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
/* ---------- click pad, XY pad, MIDI keyboard ---------- */
export const HITS=[];                                   // test log of notes played by pad / keys / replay
export const PADKEYS=['1','2','3','4','q','w','e','r','a','s','d','f','z','x','c','v'];   // rows top to bottom
export const padIndex=k=>{const r=PADKEYS.indexOf(k);return r<0?-1:(3-Math.floor(r/4))*4+(r%4)};   // bottom-left = 0
export const mtofP=m=>440*Math.pow(2,(m-69)/12);
export function scaleNotes(base,count){const iv=scaleIvs(),out=[],pc=((SCALE.root%12)+12)%12;let o=base-(((base-pc)%12)+12)%12;   // first root at or below base
  for(let k=0;out.length<count;k++){const octv=o+12*Math.floor(k/iv.length);out.push(octv+iv[k%iv.length])}return out}
export function padNotes(i){
  const mode=E('pad.mode')|0;if(mode===2)return null;
  const base=SCALE.root+24+12*(E('pad.oct')|0),sn=scaleNotes(base,24);
  return mode===0?[sn[i]]:[sn[i],sn[i+2],sn[i+4]];
}
export function voice(bus,midi,vel,t){
  const x=E('pad.x'),y=E('pad.y'),dec=0.15+y*2.4,f=mtofP(midi),B=devs[bus];if(!B)return;
  const g=state.ctx.createGain(),lp=state.ctx.createBiquadFilter(),o1=state.ctx.createOscillator(),o2=state.ctx.createOscillator(),g2=state.ctx.createGain(),send=state.ctx.createGain();
  o1.type='triangle';o1.frequency.value=f;o2.type='sine';o2.frequency.value=f*2;g2.gain.value=0.35;o2.connect(g2);g2.connect(lp);o1.connect(lp);
  lp.type='lowpass';lp.frequency.value=Math.min(state.ctx.sampleRate*0.45,Math.max(200,250*Math.pow(2,x*6)+f));lp.Q.value=0.8;lp.connect(g);
  g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(0.5*vel,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+dec);
  g.connect(B.in);send.gain.value=E('pad.rev')*0.8;g.connect(send);send.connect(fx.revIn);
  o1.start(t);o2.start(t);o1.stop(t+dec+0.05);o2.stop(t+dec+0.05);
  setTimeout(()=>{try{g.disconnect();send.disconnect()}catch(e){}},(dec+0.5)*1000);
}
export function bumpH(a){if(E('hope.on')>0&&a>0){state.H=Math.min(1,state.H+a);state.hopeLast=performance.now()/1000}}
export function noteOn(midi,vel,src,opt){
  if(!state.ctx||!A.built||state.ctx.state!=='running'){say('Press POWER ON first.');return false}
  voice(src==='keys'?'keys':'pad',midi,vel,state.ctx.currentTime+0.005);
  HITS.push({src,midi,vel,t:state.ctx.currentTime,replay:!!(opt&&opt.replay)});if(HITS.length>300)HITS.shift();
  if(!(opt&&opt.replay)&&T.recOn&&sess.ctl.rec)sess.ctl.ev.push({t:curPos(),n:[midi,+vel.toFixed(2),src],d:state.dataT});
  return true;
}
export function padHit(i,fromKey){
  const el=PADS[i];el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),170);
  const ns=padNotes(i);if(!ns){say('Samples are a later stage: the pad is silent in this mode.');return}
  let n=0;ns.forEach(m=>{if(noteOn(m,0.8,'pad'))n++});if(n&&!RP.on)bumpH(E('pad.bump'));
}
export const PADS=[];
export function buildInstruments(){
  const pd=dh('pad'),box=document.createElement('div');box.className='pads';
  const grid=document.createElement('div');grid.className='pgrid';grid.setAttribute('role','group');grid.setAttribute('aria-label','Click pad, 4 by 4');
  for(let r=3;r>=0;r--)for(let c=0;c<4;c++){const i=r*4+c,b=document.createElement('button');b.type='button';b.className='pad';b.dataset.i=i;
    b.innerHTML=`<b data-n>--</b><small>${PADKEYS[(3-r)*4+c].toUpperCase()}</small>`;b.onpointerdown=e=>{e.preventDefault();padHit(i)};b.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();padHit(i)}};PADS[i]=b;grid.appendChild(b)}
  const xy=document.createElement('div');xy.className='xy';xy.tabIndex=0;xy.setAttribute('role','group');xy.setAttribute('aria-label','XY pad: X brightness, Y decay (arrow keys move it)');
  xy.innerHTML='<i></i><span class="ly">Y decay</span><span class="lx">X bright</span>';
  const dot=xy.querySelector('i'),setXY=(x,y)=>{setN2('pad.x',x);setN2('pad.y',y)};
  const mv=e=>{const r=xy.getBoundingClientRect();setXY(clamp((e.clientX-r.left)/r.width,0,1),clamp(1-(e.clientY-r.top)/r.height,0,1))};
  let dr=false;xy.onpointerdown=e=>{dr=true;xy.setPointerCapture(e.pointerId);mv(e)};xy.onpointermove=e=>{if(dr)mv(e)};xy.onpointerup=xy.onpointercancel=()=>{dr=false;fireChange('pad.x');fireChange('pad.y')};
  xy.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(d){e.preventDefault();setXY(clamp(base['pad.x']+d[0]*0.05,0,1),clamp(base['pad.y']+d[1]*0.05,0,1))}};
  box.append(grid,xy);pd.querySelector('.dh').after(box);box._dot=dot;PADS.box=box;PADS.dot=dot;
  // keyboard
  const kd=dh('keys'),kb=document.createElement('div');kb.className='kb';kb.setAttribute('role','group');kb.setAttribute('aria-label','Small MIDI keyboard, two octaves');
  const WH=[0,2,4,5,7,9,11],BL={1:0,3:1,6:3,8:4,10:5};     // semitone -> white index it follows
  const keys=[];for(let m=0;m<=24;m++){const pc=m%12,black=[1,3,6,8,10].includes(pc);
    const b=document.createElement('button');b.type='button';b.className=black?'b':'w';b.dataset.m=m;b.setAttribute('aria-label','key '+noteName(48+m));keys.push(b);
    if(!black){b.innerHTML=pc===0?'C'+(Math.floor((48+m)/12)-1):''}}
  const whites=keys.filter(k=>k.className==='w');whites.forEach(k=>kb.appendChild(k));
  keys.filter(k=>k.className==='b').forEach(k=>{const m=+k.dataset.m,wi=whites.findIndex(w=>+w.dataset.m===m-1);k.style.left=((wi+1)/whites.length*100)+'%';kb.appendChild(k)});
  KEYS.el=keys;keys.forEach(b=>{b.onpointerdown=e=>{e.preventDefault();keyHit(48+(+b.dataset.m),E('keys.vel'))}});
  const row=document.createElement('div');row.className='pr-row';row.innerHTML='<button id="pr-midi" type="button">ENABLE MIDI</button><select id="pr-midisel" aria-label="MIDI input device" hidden></select><span id="pr-midistat" class="pr-stat">Optional: play it from a hardware MIDI keyboard (note-on only; voices decay on their own).</span>';
  kd.querySelector('.dh').after(row,kb);$('#pr-midi').onclick=enableMidi;
}
export const KEYS={el:[]};
export function keyHit(midi,vel,fromMidi){
  const m=midi+12*(E('keys.oct')|0);const el=KEYS.el[midi-48];if(el){el.classList.add('on');setTimeout(()=>el.classList.remove('on'),180)}
  noteOn(m,vel,'keys');
}
export function setN2(key,v){const u=ui[key];u.rng.value=Math.round(toN(PD[key],v)*1000);u.rng.dispatchEvent(new Event('input'))}

export async function enableMidi(){
  const st=$('#pr-midistat');
  if(!navigator.requestMIDIAccess){st.textContent='This browser has no Web MIDI (use Chrome or Edge).';st.className='pr-warn';return}
  try{state.midiAcc=await navigator.requestMIDIAccess();const sel=$('#pr-midisel');
    const fill=()=>{const ins=[...state.midiAcc.inputs.values()];sel.innerHTML='<option value="">all MIDI inputs</option>'+ins.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');sel.hidden=!ins.length;
      st.textContent=ins.length?ins.length+' MIDI input(s). Play your keyboard.':'No MIDI input found: plug the keyboard in (it appears here by itself).';st.className='pr-stat';ins.forEach(i=>{i.onmidimessage=e=>{if(sel.value&&sel.value!==i.id)return;const [s,n,v]=e.data;if((s&0xF0)===0x90&&v>0)keyHit(n,v/127,true)}})};
    state.midiAcc.onstatechange=fill;fill();
  }catch(e){st.textContent='MIDI access refused: '+(e&&e.message||e.name);st.className='pr-warn'}
}
buildInstruments();
/* pad keys win over the other single-key shortcuts on the Play tab */
document.addEventListener('keydown',e=>{
  if(state.tab!=='play'||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;const t=e.target,tag=t&&t.tagName;
  if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||(t&&t.isContentEditable))return;
  const i=padIndex(e.key.toLowerCase());if(i<0)return;e.preventDefault();e.stopImmediatePropagation();padHit(i,true);
},true);
hooks.padDraw=()=>{
  if(state.tab!=='play')return;
  const ns=[0,1].map(()=>0);const mode=E('pad.mode')|0;let lab=mode+'|'+SCALE.root+'|'+SCALE.mode+'|'+E('pad.oct');
  if(lab!==state.padLabel){state.padLabel=lab;for(let i=0;i<16;i++){const n=padNotes(i),el=PADS[i];el.querySelector('[data-n]').textContent=n?(n.length>1?noteName(n[0])+'+':noteName(n[0])):'—';
    el.title=n?n.map(noteName).join(' '):'samples: later';}}
  PADS.dot.style.left=(base['pad.x']*100)+'%';PADS.dot.style.top=((1-base['pad.y'])*100)+'%';
};

window.PLAYRACK={yinDetect,HITS,padNotes,padHit,keyHit,trackerSpec,STRIPS:ST,A,T,sess,RP,testLog,
  get H(){return state.H},set H(v){state.H=clamp(v,0,1)},get root(){return state.rootOverride},get mode(){return SCALE.mode},get ready(){return A.ready},
  play,stop:stopT,record,rew,seek,saveTake,loadFiles,exportFiles,zipBytes,wavBytes,parseWav,scheduleClips,curPos,setTab,say,mkWav:wavBytes};
