/* @auto-imports */
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { median, midiOf } from './notes.js';
import { A } from './shared.js';
import { trackerSpec, yinDetect } from './yin.js';
/* @end-auto-imports */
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
