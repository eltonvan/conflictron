/* @auto-imports */
import { CUM_MAX } from '../audio/events.js';
import { env, filt, osc, out } from '../audio/primitives.js';
import { mtof } from '../audio/scale.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
/* @end-auto-imports */
dev('sev','SEVERITY (BRASS)','#ff6b6b',[
 ['level','level',0,1,0.5],
 ['thresh','article threshold',3,100,20,{step:1}],
 ['beats','length (beats)',2,16,6,{step:1}],
 ['bright','brightness',0,1,0.3],
 ['cluster','cluster',0,2,0,{sel:['0 +1 +6 (tense)','0 +7 (open)','0 +3 +7 (minor)']}],
 ['cumMin','cumulative swell, min (beats)',4,32,8,{step:1}],
 ['cumMax','cumulative swell, max (beats)',4,48,16,{step:1}],
],'Casualty proxy: media attention and the mass-violence code. Counts above the woodwind cumulative limit (500) play one long low swell here instead of per-person notes.');

export function swell(t,midi,amp,pan,count){const lo=E('sev.cumMin'),hi=Math.max(lo,E('sev.cumMax')),cum=E('wood.cum'),x=clamp(Math.log(count/cum)/Math.log(CUM_MAX/cum),0,1),beats=lo+(hi-lo)*x,dur=beats*60/state.curBpm;
  const o=out('sev',t,dur,pan*0.5,0.5),e=state.ctx.createGain();env(e,t,dur*0.4,dur,amp*0.5,Math.min(2.5,dur*0.3));const top=200*Math.pow(2,E('sev.bright')*4),f=filt('lowpass',60,0.7,e);
  f.frequency.setValueAtTime(60,t);f.frequency.exponentialRampToValueAtTime(top,t+dur*0.45);f.frequency.exponentialRampToValueAtTime(90,t+dur);e.connect(o);
  [[0,1,6],[0,7],[0,3,7]][E('sev.cluster')|0].forEach(i=>osc('sawtooth',mtof(midi+i),t,dur,f,(Math.random()-0.5)*14));return beats}

export function brass(t,midi,amp,pan,g_){const dur=E('sev.beats')*60/state.curBpm*(0.5+g_),br=E('sev.bright');const o=out('sev',t,dur,pan*0.5,0.4);const e=state.ctx.createGain();env(e,t,0.5,dur,amp*0.4,0.8);const f=filt('lowpass',200*Math.pow(2,br*4),0.7,e);e.connect(o);
  const set=[[0,1,6],[0,7],[0,3,7]][E('sev.cluster')|0];set.forEach(i=>osc('sawtooth',mtof(midi+i),t,dur,f,(Math.random()-0.5)*14))}
