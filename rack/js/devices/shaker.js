/* @auto-imports */
import { filt, noise, out } from '../audio/primitives.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
dev('shaker','SHAKER / TICKS','#8fb87a',[
 ['level','level',0,1,0.5],
 ['input','trigger from',0,3,0,{sel:['threat & force events','conflict events','both','steady 16ths']}],
 ['keep','keep fraction',0,1,1],
 ['decay','decay (s)',0.01,0.12,0.03],
 ['hp','brightness (Hz)',2000,9000,5500,{step:50}],
 ['accent','accent',0,1,0.5],
],'Texture layer. Threats, shows of force and coercion events become soft ticks.');

export function shaker(t,v){const d=E('shaker.decay');const g=out('shaker',t,d,(Math.random()-0.5)*0.6,0.1);const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);noise(t,d,filt('highpass',E('shaker.hp'),0.8,e))}
