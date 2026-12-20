/* @auto-imports */
import { L, dev } from '../core/registry.js';
/* @end-auto-imports */
dev('fx','EFFECTS / MASTER','#8ac4d8',[
 ['revMix','reverb mix',0,1,0.35],
 ['revSize','reverb size (s)',0.5,6,2.5,{unit:' s'}],
 ['unc','uncertainty to reverb',0,1,0.6],
 ['dlyMix','delay mix',0,1,0.15],
 ['dlyTime','delay time (s)',0.1,1,0.375,{unit:' s'}],
 ['dlyFb','delay feedback',0,0.9,0.4],
 ['lp','low-pass (Hz)',500,18000,14000,L({step:10})],
 ['master','master level',0,1,0.8],
],'Weak sources get more reverb (blurred). Strong ones are clear.');
