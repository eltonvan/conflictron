/* @auto-imports */
import { env, filt, osc, out } from '../audio/primitives.js';
import { mtof } from '../audio/scale.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
dev('bass','OCCUPATION / BLOCKADE','#b79a6f',[
 ['level','level',0,1,0.5],
 ['beats','length (beats)',2,16,6,{step:1}],
 ['bright','brightness',0,1,0.3],
 ['attack','attack (s)',0.05,2,0.5],
],'Long low notes: double basses (occupation) and tuba (blockade).');

export function bassNote(t,midi,amp,pan,wet,kind){const dur=E('bass.beats')*60/state.curBpm,br=E('bass.bright');const g=out('bass',t,dur,pan*0.4,wet);const e=state.ctx.createGain();env(e,t,E('bass.attack'),dur,amp*0.55,0.6);const f=filt('lowpass',150*Math.pow(2,br*4),0.8,e);e.connect(g);
  osc(kind===1?'sawtooth':'triangle',mtof(midi),t,dur,f,0);osc('sine',mtof(midi-12),t,dur,f,0)}
