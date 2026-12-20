/* @auto-imports */
import { lat01, mtof, pickScale } from './scale.js';
import { hooks } from '../core/hooks.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, hhmm, lerp } from '../core/util.js';
import { KINDS, kindOn } from '../data/kinds.js';
import { bassNote } from '../devices/bass.js';
import { kick } from '../devices/pulse.js';
import { brass, swell } from '../devices/severity.js';
import { shaker } from '../devices/shaker.js';
import { stringPhrases } from '../devices/strings.js';
import { missile, pizz, tomHit } from '../devices/weapons.js';
import { woodwinds } from '../devices/woodwind.js';
/* @end-auto-imports */
export const TW=[1,0.6,0.3];

export const CUM_MAX=10000;

/* largest count kept by pack_data.py */
export function fireEvent(e,t){
  const [tm,lat,lon,kind,art,src,tone,tier,h1,h2,a1,a2,geo,pl]=e,seed=Math.floor(tm*1000)+kind*7919;
  const conf=Math.min(1,Math.log1p(src)/Math.log1p(15))*(geo>=3?1:0.6); const amp=lerp(1,TW[tier],E('data.tier'))*(0.25+0.75*conf);
  const wet=0.08+E('fx.unc')*0.6*(1-conf); const pan=clamp(lon/180,-1,1); const parts=[];
  if(E('strings.level')>0){const p=stringPhrases(e,t,amp,pan,wet,seed);if(p)parts.push(p)}
  switch(kind){
   case 4: tomHit(t,mtof(state.rootMidi+12+(E('weapons.tune')|0)),E('weapons.tdecay'),amp*0.9,pan,wet);kick(t,E('weapons.drum')*amp);parts.push('timpani + bass drum');break;
   case 5: missile(t,amp,pan,wet);parts.push('missile');break;
   case 3: for(let j=0;j<E('weapons.burst');j++)pizz(t+j*(60/state.curBpm/4),pickScale(lat01(lat),72,96),amp*(1-j*0.12),pan,wet);parts.push('small-arms burst');break;
   case 8: tomHit(t,E('weapons.tom'),0.2,amp*0.7,pan,wet);parts.push('tom');break;
   case 2: bassNote(t,state.rootMidi-12+(tone<0?0:3),amp,pan,wet,0);parts.push('double bass');break;
   case 1: bassNote(t,state.rootMidi-12,amp,pan,wet,1);parts.push('tuba');break;
   case 7: tomHit(t,60,0.6,amp,pan,wet);kick(t,amp);parts.push('mass violence: big drum');break;
   default: tomHit(t,90,0.3,amp*0.6,pan,wet);parts.push('tom (force)');}
  const killed=e[17]|0;
  if(killed>E('wood.cum')&&E('sev.level')>0){const b=swell(t,state.rootMidi-12,amp,pan,killed);parts.push('cumulative total '+killed+' -> brass swell '+b.toFixed(1)+' beats')}
  else if(kind===7||art>=E('sev.thresh')){brass(t,state.rootMidi-12,amp,pan,Math.min(1,Math.log1p(art)/Math.log1p(100)));parts.push('severity ('+art+' articles)')}
  {const w=woodwinds(e,t,amp,pan,wet,seed);if(w)parts.push(w)}
  state.vis.push({t,lat,lon,kind});state.visLog.push({t,txt:`<b>${hhmm(tm)}</b> ${state.DATA.places[pl]||''} · ${KINDS[kind]} → ${parts.join(' + ')}`});
}

export function stepFire(idx,t){
  const sub=idx%16,bpm=state.curBpm;
  if(sub===0)kick(t,1.0); else if(sub===8)kick(t,E('pulse.beat3')); else if(sub===14&&Math.random()<E('pulse.ghost')*(bpm>70?1:0.4))kick(t,0.3);
  // events
  let list=state.pendC.filter(e=>kindOn[e[3]]&&e[5]>=E('data.minSrc')&&!(e[14]&&E('data.muteUS')));state.pendC=[];
  list.sort((a,b)=>b[4]-a[4]);list=list.slice(0,E('data.maxPer'));list.forEach(e=>fireEvent(e,t));
  // shaker
  const inp=E('shaker.input')|0;let hit=0;
  if(inp===0||inp===2)hit+=state.pendT.filter(e=>!(e[4]&&E('data.muteUS'))).length; if(inp===1||inp===2)hit+=list.length; if(inp===3)hit=1; state.pendT=[];
  if(hit&&Math.random()<E('shaker.keep')){shaker(t,E('shaker.level')>0?(sub%4===0?1:0.55)*(0.4+0.6*E('shaker.accent')*(sub%4===0?1:0.4))*Math.min(1,0.4+hit*0.15):0)}
}

export function schedule(){
  if(!state.running)return; const look=state.ctx.currentTime+0.14;
  while(state.nextT<look){
    const dens=state.srcVal.density,f=E('pulse.follow');state.curBpm=hooks.bpm(lerp(E('pulse.bpmMin'),E('pulse.bpmMax'),dens*f+(1-f)*0.5));
    const sd=60/state.curBpm/4, sw=(state.stepIdx%2)?E('pulse.swing')*sd:0; if(state.playing)stepFire(state.stepIdx,state.nextT+sw); else if(state.stepIdx%16===0)kick(state.nextT,0);
    state.nextT+=sd;state.stepIdx++;}
}
