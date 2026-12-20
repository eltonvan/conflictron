/* @auto-imports */
import { filt, noise, out } from '../audio/primitives.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
dev('pulse','PULSE (BASS DRUM)','#e0605a',[
 ['level','level',0,1,0.8],
 ['bpmMin','tempo min',40,120,54,{step:1}],
 ['bpmMax','tempo max',50,180,96,{step:1}],
 ['follow','tempo follows density',0,1,0.8],
 ['pitch','kick pitch (Hz)',30,70,44,{step:1}],
 ['sweep','kick sweep (Hz)',20,220,95,{step:1}],
 ['decay','kick decay (s)',0.08,0.7,0.22],
 ['click','click',0,1,0.25],
 ['beat3','beat 3 level',0,1,0.6],
 ['ghost','ghost hits',0,1,0.3],
 ['swing','swing',0,0.5,0],
],'Kick on beats 1 and 3 of every bar. Tempo = event density of the day.');

export function kick(t,v){const f0=E('pulse.pitch'),sw=E('pulse.sweep'),d=E('pulse.decay');const g=out('pulse',t,d,0,0.05);const o=state.ctx.createOscillator();o.frequency.setValueAtTime(f0+sw,t);o.frequency.exponentialRampToValueAtTime(f0,t+0.06);
  const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+d);o.connect(e);e.connect(g);o.start(t);o.stop(t+d+0.05);
  if(E('pulse.click')>0.01){const c=state.ctx.createGain();c.gain.setValueAtTime(v*0.4*E('pulse.click'),t);c.gain.exponentialRampToValueAtTime(0.001,t+0.015);noise(t,0.02,filt('bandpass',2500,1,c));c.connect(g)}}
