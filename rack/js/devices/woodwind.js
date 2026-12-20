/* @auto-imports */
import { filt, osc, out } from '../audio/primitives.js';
import { lat01, mtof, scaleList } from '../audio/scale.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, hash, lerp } from '../core/util.js';
/* @end-auto-imports */
dev('wood','WOODWIND (CASUALTIES)','#d9c25a',[
 ['level','level',0,1,0.12],
 ['cap','max notes per event',4,96,48,{step:1}],
 ['cum','cumulative above (persons)',50,5000,500,{step:1}],
 ['pmin','loudness at 1 person',0.3,1,0.7],
 ['len','staccato length',0.1,0.9,0.35],
 ['accent','accent every 10th',0,1,0.6],
 ['delay','start delay (steps)',0,8,2,{step:1}],
 ['bright','brightness',0,1,0.5],
 ['shift','register shift (semi)',-12,12,0,{step:1}],
 ['leap','leap size by attention',0,1,0.7],
 ['demo','DEMO persons per event',0,200,0,{step:1}],
],'One staccato note per person killed (counts up to the cumulative limit, 500), bassoon to oboe by register. Larger counts are cumulative totals and play a long brass swell instead. Needs casualty counts in data.json (see fetch_gkg_counts.py). The DEMO slider pretends every event has that many, so you can tune the sound without data. Real counts override it.');

export function wood(t,midi,dur,amp,pan,wet){const g=out('wood',t,dur,pan,wet);const e=state.ctx.createGain(),d=Math.max(0.05,dur);e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(amp*1.6,t+0.008);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);
  const f=mtof(midi),br=E('wood.bright'),cf=midi<52?520:midi<66?950:1500;
  osc('sawtooth',f,t,d,filt('bandpass',cf*Math.pow(2,br-0.5),1.4,e));osc('triangle',f,t,d,filt('lowpass',Math.min(7000,f*(3+br*5)),0.7,e))}

export function woodwinds(e,t,amp,pan,wet,seed){
  const lat=e[1],kind=e[3],art=e[4],tone=e[6];let N=e[17]|0;const real=N>0;if(real&&N>E('wood.cum'))return '';if(!N)N=E('wood.demo')|0;if(!N||E('wood.level')<=0)return '';amp*=lerp(E('wood.pmin'),1,clamp(Math.log(N)/Math.log(E('wood.cum')),0,1));
  const cap=E('wood.cap')|0,n=Math.min(N,cap),per=N/n;state.wwTimes=state.wwTimes.filter(x=>x>state.ctx.currentTime);if(state.wwTimes.length>260)return 'woodwind: skipped (too many pending notes)';
  const dark=clamp(-tone/8,0,1),r=clamp(0.65*lat01(lat)+0.35*(1-dark),0,1),sh=E('wood.shift')|0,sc=scaleList(34+sh,93+sh);let i=Math.round(r*(sc.length-1)),dir=tone<0?-1:1;
  const leapMax=1+Math.round(Math.min(1,Math.log1p(art)/Math.log(100))*2*E('wood.leap')),rate=[1,1,0.5,2,1,1,1,1,1][kind],sd=60/state.curBpm/4/rate,t0=t+E('wood.delay')*60/state.curBpm/4;
  for(let k=0;k<n;k++){if(hash(seed+k*131)<0.3)dir=-dir;i+=dir*(1+Math.floor(hash(seed+k*17+5)*leapMax));
    if(i<0){i=-i;dir=1}if(i>sc.length-1){i=2*(sc.length-1)-i;dir=-1}i=clamp(i,0,sc.length-1);
    const tt=t0+k*sd;wood(tt,sc[i],sd*E('wood.len'),amp*(((k+1)%10===0)?1+E('wood.accent'):1),pan,wet);state.wwTimes.push(tt)}
  return 'woodwind: '+(real?'':'DEMO ')+N+' persons -> '+n+' notes'+(per>1.01?' (x'+per.toFixed(0)+' each)':'')}
