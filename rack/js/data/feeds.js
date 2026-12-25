/* @auto-imports */
import { E, base } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
/* @end-auto-imports */
export function bsearch(arr,t){let lo=0,hi=arr.length;while(lo<hi){const m=(lo+hi)>>1;if(arr[m][0]<t)lo=m+1;else hi=m}return lo}

export function jumpTo(t){state.dataT=t;state.endT=t+E('data.len')||t+30;state.ci=bsearch(state.DATA.core,state.dataT);state.ti=bsearch(state.DATA.ticks,state.dataT);state.pendC=[];state.pendT=[]}


export function updateSources(now){
  if(!state.DATA)return; const w=E('mod.window'); const a=bsearch(state.DATA.core,state.dataT-w),b=bsearch(state.DATA.core,state.dataT);
  let n=0,sl=0,st=0,sa=0,sw=0,sc=0; for(let i=a;i<b;i++){const e=state.DATA.core[i]; if(e[14]&&base['data.muteUS'])continue; n++; sl+=e[1]*e[4];sw+=e[4];st+=e[6];sa+=Math.log1p(e[4]);sc+=e[17]||0}
  state.srcVal.casualties=clamp(Math.log1p(sc)/Math.log(1000),0,1);
  const mi=clamp(Math.floor(state.dataT),0,1439); state.srcVal.density=clamp(state.DATA.dens[mi],0,1);
  state.srcVal.rate=clamp(n/(w*3),0,1);
  if(n){state.srcVal.latitude=clamp((sl/sw+60)/130,0,1);state.srcVal.darkness=clamp(-(st/n)/8,0,1);state.srcVal.attention=clamp((sa/n)/Math.log(60),0,1)}
  state.srcVal.lfo1=0.5+0.5*Math.sin(2*Math.PI*E('mod.lfo1')*now);state.srcVal.lfo2=0.5+0.5*Math.sin(2*Math.PI*E('mod.lfo2')*now);
}
