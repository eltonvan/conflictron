/* @auto-imports */
import { trackerSpec, yinDetect } from './yin.js';
/* @end-auto-imports */
export const WORKLET=`
${yinDetect.toString()}
${trackerSpec.toString().replace(/^/,'const trackerSpec=')}
class Tracker extends AudioWorkletProcessor{
 constructor(){super();const s=trackerSpec(sampleRate);this.s=s;this.ring=new Float32Array(s.N);this.lin=new Float32Array(s.N);this.d=new Float32Array(s.tauMax+2);
  this.pos=0;this.cnt=0;this.y1=0;this.y2=0;this.a=1-Math.exp(-2*Math.PI*1500/sampleRate);this.hop=Math.round(s.sd*0.01);this.since=0}
 process(inputs){const x=inputs[0]&&inputs[0][0];if(!x)return true;const s=this.s;
  for(let i=0;i<x.length;i++){this.y1+=this.a*(x[i]-this.y1);this.y2+=this.a*(this.y1-this.y2);
   if(++this.cnt>=s.dec){this.cnt=0;this.ring[this.pos]=this.y2;this.pos=(this.pos+1)%s.N;
    if(++this.since>=this.hop){this.since=0;for(let k=0;k<s.N;k++)this.lin[k]=this.ring[(this.pos+k)%s.N];
     const r=yinDetect(this.lin,s.sd,28,450,0.15,this.d);this.port.postMessage({f:r.f,c:r.clarity})}}}
  return true}}
registerProcessor('yin-tracker',Tracker);
class Cap extends AudioWorkletProcessor{
 constructor(o){super();this.n=o.processorOptions.ch;this.on=false;this.buf=[];this.cnt=0;this.sent=false;
  this.port.onmessage=e=>{if(e.data==='start'){this.on=true;this.buf=[];this.cnt=0;this.sent=false}else if(e.data==='stop'){this.flush(true);this.on=false}}}
 flush(done){const out=[];for(let c=0;c<this.n;c++){const a=new Float32Array(this.cnt);let o=0;for(const b of this.buf){a.set(b[c],o);o+=b[c].length}out.push(a)}
  this.port.postMessage({ch:out,done},out.map(a=>a.buffer));this.buf=[];this.cnt=0}
 process(inp){if(!this.on)return true;const x=inp[0];if(!x||!x.length)return true;
  if(!this.sent){this.sent=true;this.port.postMessage({first:currentFrame})}
  const blk=[];for(let c=0;c<this.n;c++)blk.push(new Float32Array(x[Math.min(c,x.length-1)]));this.buf.push(blk);this.cnt+=x[0].length;if(this.cnt>=8192)this.flush(false);return true}}
registerProcessor('rec-cap',Cap);
`;
