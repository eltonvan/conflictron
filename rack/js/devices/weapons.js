/* @auto-imports */
import { filt, noise, osc, out } from '../audio/primitives.js';
import { mtof } from '../audio/scale.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
dev('weapons','WEAPONS','#e0a050',[
 ['level','level',0,1,0.7],
 ['tune','timpani tune (semi)',-12,12,0,{step:1}],
 ['tdecay','timpani decay (s)',0.2,1.6,0.5],
 ['drum','bass drum with artillery',0,1,0.6],
 ['burst','small-arms burst',1,6,3,{step:1}],
 ['pbright','pizz brightness',0,1,0.6],
 ['mlen','missile length (s)',0.3,3,1],
 ['tom','assault tom (Hz)',60,220,130,{step:1}],
],'Artillery: timpani + bass drum. Small arms: pizzicato burst. Air: falling missile. Assault: tom.');

export function tomHit(t,f,dec,v,pan,wet){const g=out('weapons',t,dec,pan,wet);const o=state.ctx.createOscillator();o.frequency.setValueAtTime(f*1.5,t);o.frequency.exponentialRampToValueAtTime(f,t+0.05);const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+dec);o.connect(e);e.connect(g);o.start(t);o.stop(t+dec+0.05)}

export function pizz(t,midi,amp,pan,wet){const g=out('weapons',t,0.5,pan,wet);const e=state.ctx.createGain();e.gain.setValueAtTime(amp*0.5,t);e.gain.exponentialRampToValueAtTime(0.001,t+0.35);
  const f=filt('lowpass',600*Math.pow(2,E('weapons.pbright')*4),0.8,e);e.connect(g);osc('sawtooth',mtof(midi),t,0.4,f)}

export function missile(t,amp,pan,wet){const d=E('weapons.mlen');const g=out('weapons',t,d,pan,wet);const e=state.ctx.createGain();e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(amp*0.35,t+0.05);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);
  const o=state.ctx.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(2200,t);o.frequency.exponentialRampToValueAtTime(180,t+d);const f=filt('lowpass',3000,1,e);o.connect(f);o.start(t);o.stop(t+d+0.1);
  const bp=filt('bandpass',3000,2,e);bp.frequency.setValueAtTime(5000,t);bp.frequency.exponentialRampToValueAtTime(400,t+d);noise(t,d,bp)}
