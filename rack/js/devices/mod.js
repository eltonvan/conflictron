/* @auto-imports */
import { L, dev } from '../core/registry.js';
/* @end-auto-imports */
dev('mod','MODULATION','#c9b458',[
 ['lfo1','LFO 1 rate (Hz)',0.01,2,0.08,L({unit:'Hz'})],
 ['lfo2','LFO 2 rate (Hz)',0.01,4,0.35,L({unit:'Hz'})],
 ['window','feed look-back (min)',2,60,10,{step:1,unit:' min'}],
],'Feeds: density, darkness (negative tone), latitude, attention, rate, 2 LFOs. Pick one under any knob to route it. Amount swings the knob around its set value; the orange tick shows the live value.');
