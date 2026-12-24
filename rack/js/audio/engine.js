/* @auto-imports */
import { insertChain } from './chain.js';
import { hooks } from '../core/hooks.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { buildDrone } from '../devices/drone.js';
/* @end-auto-imports */
export const devs={}, fx={};

export function mkBus(id,color){const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;let o=state.ctx.createGain();const send=insertChain(id,g,o),head=o;
  if(id==='wood'){/* soft limiter: compressor, then a tanh soft clip that can never exceed 1.0 */
    const c=state.ctx.createDynamicsCompressor();c.threshold.value=-16;c.knee.value=12;c.ratio.value=12;c.attack.value=0.003;c.release.value=0.12;
    const sh=state.ctx.createWaveShaper(),cv=new Float32Array(2049),k=1.6;for(let i=0;i<cv.length;i++){const x=i/1024-1;cv[i]=Math.tanh(k*x)/Math.tanh(k)}sh.curve=cv;head.connect(c);c.connect(sh);o=sh}
  o.connect(an);o.connect(fx.mix);devs[id]={in:g,out:o,an,send,buf:new Float32Array(256)};}

/* a bus of the Play tab: its own effect chain and a limiter, then the output low-pass and the master (not the data compressor).
   The compressor node adds make-up gain by itself; `post` takes it back, so quiet sounds pass at their own level. */
export function mkPlayBus(id){const c=state.ctx,g=c.createGain(),lim=c.createDynamicsCompressor(),post=c.createGain(),an=c.createAnalyser();an.fftSize=256;
  lim.threshold.value=-8;lim.knee.value=6;lim.ratio.value=12;lim.attack.value=0.003;lim.release.value=0.15;post.gain.value=0.6;
  const send=insertChain(id,g,lim);lim.connect(post);post.connect(an);post.connect(fx.play);devs[id]={in:g,out:post,an,send,buf:new Float32Array(256)}}

export function buildIR(){if(!state.ctx||!fx.conv)return;const len=Math.floor(state.ctx.sampleRate*E('fx.revSize')),ir=state.ctx.createBuffer(2,len,state.ctx.sampleRate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}fx.conv.buffer=ir}

export function initAudio(){
  state.ctx=new (window.AudioContext||window.webkitAudioContext)();
  fx.mix=state.ctx.createGain(); fx.revIn=state.ctx.createGain(); fx.conv=state.ctx.createConvolver(); fx.revG=state.ctx.createGain();
  fx.dly=state.ctx.createDelay(1.2); fx.dfb=state.ctx.createGain(); fx.dg=state.ctx.createGain();
  fx.lp=state.ctx.createBiquadFilter(); fx.lp.type='lowpass'; fx.comp=state.ctx.createDynamicsCompressor(); fx.master=state.ctx.createGain(); fx.an=state.ctx.createAnalyser(); fx.an.fftSize=1024; fx.sbuf=new Float32Array(1024);
  fx.mix.connect(fx.lp); fx.revIn.connect(fx.conv); fx.conv.connect(fx.revG); fx.revG.connect(fx.lp);
  fx.mix.connect(fx.dly); fx.dly.connect(fx.dfb); fx.dfb.connect(fx.dly); fx.dly.connect(fx.dg); fx.dg.connect(fx.lp);
  fx.mix.connect(fx.revIn); /* base send of everything */
  fx.lp.connect(fx.comp); fx.comp.connect(fx.master); fx.master.connect(fx.an); fx.master.connect(state.ctx.destination);
  fx.play=state.ctx.createGain();fx.lpP=state.ctx.createBiquadFilter();fx.lpP.type='lowpass';fx.lpP.frequency.value=14000;fx.play.connect(fx.lpP);fx.lpP.connect(fx.master);
  ['drone','pulse','shaker','strings','wood','weapons','bass','sev'].forEach(id=>mkBus(id));
  const nb=state.ctx.createBuffer(1,state.ctx.sampleRate,state.ctx.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;state.noiseBuf=nb;
  buildIR(); buildDrone(); state.nextT=state.ctx.currentTime+0.1; state.stepIdx=0; hooks.init();
}
