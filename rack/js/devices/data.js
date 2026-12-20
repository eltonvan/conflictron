/* @auto-imports */
import { L, dev } from '../core/registry.js';
import { hhmm } from '../core/util.js';
/* @end-auto-imports */
dev('data','DATA IN','#e8a33d',[
 ['speed','speed (data s / s)',1,1200,30,L({unit:'x'})],
 ['start','window start (min)',0,1440,360,{step:1,fmt:v=>hhmm(v)}],
 ['len','window length (min)',5,180,30,{step:1,unit:' min'}],
 ['loop','loop window',0,1,1,{tog:1}],
 ['muteUS','mute US events',0,1,1,{tog:1}],
 ['minSrc','min sources',1,12,1,{step:1}],
 ['maxPer','max events / step',1,8,3,{step:1}],
 ['tier','tier contrast',0,1,0.7,{}],
],'Kinds on/off below. Each event is queued and fires on the next 16th step.');
