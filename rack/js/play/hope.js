/* @auto-imports */
import { devs, fx } from '../audio/engine.js';
import { SCALE } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { E, base } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { applyOutput, refreshDevices } from './input.js';
import { MODE_NAMES, fold } from './notes.js';
import { lockedNow } from './sequencer.js';
import { A, RP, ST, stat } from './shared.js';
import { mkStrip } from './strips.js';
import { initSynth } from './synth.js';
import { testSchedule } from './test-source.js';
import { startTracker } from './tracker.js';
import { WORKLET } from './worklet.js';
/* @end-auto-imports */
export const KMAP={drone:'kDrone',pulse:'kPulse',shaker:'kShaker',strings:'kStrings',weapons:'kWeap',bass:'kBass',sev:'kSev'};

// into the drone range 31..42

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

/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initHope(){
  hooks.hopeScale=id=>{const k=KMAP[id];if(!k||!state.H)return 1;return 1-state.H*E('hope.'+k)*(1-E('hope.floor'))};
  hooks.afterRoot=()=>{if(state.rootOverride!=null&&E('hope.hroot')>0&&E('hope.on')>0)state.rootMidi=state.rootOverride};
  hooks.bpm=b=>lockedNow()?E('seq.bpm'):b;
  hooks.init=()=>{
    const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;g.connect(an);g.connect(fx.master);devs.bassPlay={in:g,out:g,an,buf:new Float32Array(256)};
    A.pb=state.ctx.createGain();A.pb.connect(g);A.lane={};['ch1','ch2','master'].forEach(l=>{const x=state.ctx.createGain();x.connect(A.pb);A.lane[l]=x});
    ['pad','keys'].forEach(id=>{const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;g.connect(an);g.connect(fx.master);devs[id]={in:g,out:g,an,buf:new Float32Array(256)}});
    initSynth();
    mkStrip(1);mkStrip(2);A.built=true;
    const url=URL.createObjectURL(new Blob([WORKLET],{type:'text/javascript'}));
    const done=()=>{[1,2].forEach(n=>startTracker(ST[n]));A.ready=true;URL.revokeObjectURL(url);stat('Engine on. Pick the interface and press ENABLE INPUT, or choose "test synth" as the source of a strip.')};
    if(state.ctx.audioWorklet)state.ctx.audioWorklet.addModule(url).then(()=>{A.wk=true;done()}).catch(e=>{A.wk=false;done();stat('AudioWorklet not available ('+e.message+'): tracker runs on the main thread, recording is off.',true)});
    else{A.wk=false;done()}
    setInterval(testSchedule,60);refreshDevices().then(applyOutput);
  };
}
