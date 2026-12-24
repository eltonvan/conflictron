/* @auto-imports */
import { devs } from './engine.js';
import { hooks } from '../core/hooks.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
/* @end-auto-imports */
/* `state.busTo` sends a data voice to another bus: the keyboard plays the army voices on its own bus */
export function out(devId0,t,dur,pan,wet){const devId=state.busTo||devId0;const g=state.ctx.createGain(),p=state.ctx.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(devs[devId].in);
  const s=state.ctx.createGain();s.gain.value=wet*hooks.hopeScale(devId);p.connect(s);s.connect(devs[devId].send);
  setTimeout(()=>{try{g.disconnect();p.disconnect();s.disconnect()}catch(e){}},Math.max(0,(t-state.ctx.currentTime+dur+0.6)*1000));return g}

export function env(g,t,a,dur,pk,rel){const h=Math.max(t+a,t+dur-rel);g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.setValueAtTime(pk,h);g.gain.exponentialRampToValueAtTime(0.0001,h+rel)}

export function osc(type,f,t,dur,dest,det){const o=state.ctx.createOscillator();o.type=type;o.frequency.value=f;if(det)o.detune.value=det;o.connect(dest);o.start(t);o.stop(t+dur+0.2);return o}

export function noise(t,dur,dest){const s=state.ctx.createBufferSource();s.buffer=state.noiseBuf;s.loop=true;s.connect(dest);s.start(t,Math.random());s.stop(t+dur+0.05);return s}

export function filt(type,f,q,dest){const x=state.ctx.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q||0.7;x.connect(dest);return x}
