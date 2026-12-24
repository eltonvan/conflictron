/* @auto-imports */
import { chainTick, setSend } from './chain.js';
import { devs, fx } from './engine.js';
import { mtof } from './scale.js';
import { hooks } from '../core/hooks.js';
import { E, PD, muted } from '../core/registry.js';
import { state } from '../core/state.js';
import { chordInt } from '../devices/drone.js';
import { PLAYIDS } from '../play/devices.js';
/* @end-auto-imports */
export function controlTick(){
  const now=state.ctx.currentTime, T=0.06;
  // drone
  const ci_=chordInt(); const root=state.rootMidi; const det=E('drone.detune');
  const ints=[ci_[0],ci_[1],ci_[2],-12]; const lv=[0.28,0.22,0.16,E('drone.sub')*0.5];
  state.drone.n.forEach((n,i)=>{const f=mtof(root+ints[i]);n.os[0].frequency.setTargetAtTime(f,now,E('drone.glide')/3);n.os[1].frequency.setTargetAtTime(f,now,E('drone.glide')/3);
    n.os[0].detune.setTargetAtTime(-det,now,0.1);n.os[1].detune.setTargetAtTime(det,now,0.1);n.g.gain.setTargetAtTime(lv[i],now,0.2)});
  state.drone.flt.frequency.setTargetAtTime(120*Math.pow(2,E('drone.bright')*5),now,0.15);
  state.drone.lfo.frequency.setTargetAtTime(E('drone.lfoRate'),now,0.1);state.drone.lfoG.gain.setTargetAtTime(E('drone.lfoDepth')*0.35,now,0.1);
  // buses
  const anySolo=state.solo!==null;
  Object.keys(devs).forEach(id=>{const grp=PLAYIDS.has(id),on=!muted[id]&&(!anySolo||state.solo===id||(grp&&!PLAYIDS.has(state.solo)));devs[id].in.gain.setTargetAtTime(on?E(id+'.level')*hooks.hopeScale(id):0,now,T);setSend(id,on?E(id+'.level')/PD[id+'.level'].def:0,now)});
  chainTick();
  // fx
  fx.revG.gain.setTargetAtTime(E('fx.revMix')*1.2,now,T);fx.dg.gain.setTargetAtTime(E('fx.dlyMix'),now,T);fx.dfb.gain.value=E('fx.dlyFb');fx.dly.delayTime.setTargetAtTime(E('fx.dlyTime'),now,0.1);
  fx.lp.frequency.setTargetAtTime(E('fx.lp'),now,T);fx.lpP.frequency.setTargetAtTime(E('fx.lp'),now,T);fx.master.gain.setTargetAtTime(E('fx.master'),now,T);
}
