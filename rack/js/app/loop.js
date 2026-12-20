/* @auto-imports */
import { controlTick } from '../audio/control.js';
import { SCALE } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { computeEff } from '../core/modulation.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { $ } from '../core/util.js';
import { jumpTo, updateSources } from '../data/feeds.js';
import { draw } from '../ui/map.js';
/* @end-auto-imports */
export function loop(ts){
  requestAnimationFrame(loop); if(!state.DATA)return; const now=ts/1000,dt=Math.min(0.1,now-state.lastWall);state.lastWall=now;
  if(state.running&&state.playing){
    state.dataT+=dt*E('data.speed')/60;
    if(state.dataT>=state.endT){if(E('data.loop'))jumpTo(E('data.start')); else {state.dataT=state.endT;state.playing=false;$('#play').textContent='PLAY'}}
    while(state.ci<state.DATA.core.length&&state.DATA.core[state.ci][0]<=state.dataT){state.pendC.push(state.DATA.core[state.ci]);state.ci++}
    while(state.ti<state.DATA.ticks.length&&state.DATA.ticks[state.ti][0]<=state.dataT){state.pendT.push(state.DATA.ticks[state.ti]);state.ti++}
    if(state.pendC.length>40)state.pendC=state.pendC.slice(-40); if(state.pendT.length>60)state.pendT=state.pendT.slice(-60);
  }
  hooks.tick(now,dt); updateSources(now); computeEff(); if(state.running&&state.ctx.state==='running'&&now-state.lastCtl>0.05){state.lastCtl=now;
    // drone root
    const rs=E('drone.rootSrc')|0;let r=state.rootMidi;if(rs===0)r=31+Math.round(state.srcVal.latitude*10);else if(rs===1)r=31+Math.round(state.srcVal.density*10);else r=36;
    state.rootMidi=r+(E('drone.root')|0);hooks.afterRoot();SCALE.root=state.rootMidi;controlTick();}
  draw(now);
}
