/* @auto-imports */
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { A, ST, testLog } from './shared.js';
/* @end-auto-imports */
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
