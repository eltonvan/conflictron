/* @auto-imports */
import { devs, fx } from '../audio/engine.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { ST } from './shared.js';
/* @end-auto-imports */
export function mkStrip(n){
  const id='in'+n,g=()=>state.ctx.createGain(),S={n,id};
  S.mapL=g();S.mapR=g();S.selHW=g();S.selTest=g();S.selWav=g();S.testOut=g();S.wavOut=g();
  S.trim=g();S.pre=state.ctx.createAnalyser();S.pre.fftSize=2048;S.buf=new Float32Array(2048);
  S.gateG=g();S.tapIn=g();S.drv=state.ctx.createWaveShaper();S.lpf=state.ctx.createBiquadFilter();S.lpf.type='lowpass';
  const inG=g(),an=state.ctx.createAnalyser();an.fftSize=256;
  S.dry=g();S.pan=state.ctx.createStereoPanner();S.revS=g();S.dlyS=g();
  S.mapL.connect(S.selHW);S.mapR.connect(S.selHW);S.selHW.connect(S.trim);S.testOut.connect(S.selTest);S.selTest.connect(S.trim);S.wavOut.connect(S.selWav);S.selWav.connect(S.trim);
  S.trim.connect(S.pre);S.trim.connect(S.gateG);S.gateG.connect(S.tapIn);S.gateG.connect(S.drv);S.drv.connect(S.lpf);S.lpf.connect(inG);
  inG.connect(an);inG.connect(S.dry);S.dry.connect(S.pan);S.pan.connect(devs.bassPlay.in);
  inG.connect(S.revS);S.revS.connect(fx.revIn);inG.connect(S.dlyS);S.dlyS.connect(fx.dly);
  devs[id]={in:inG,out:inG,an,buf:new Float32Array(256)};
  Object.assign(S,{peak:0,rms:0,db:-120,slowDb:-90,lvl:0,onset:0,lastOn:-9,clipT:-9,gateOpen:false,gateT:-9,lastDrive:-1,lastMap:-1,lastSrc:-1,
    P:{f0:0,midiF:0,cents:0,clarity:0,voiced:false,miss:0,lastVoiced:-9,hist:[],note:null,candN:null,candT:0,noteT:-9,active:false,lastNote:null,dirty:false}});
  S.canvas=null;ST[n]=S;return S;
}

export function driveCurve(S,amt){
  if(amt<0.01){S.drv.curve=null;return}
  const k=1+amt*24,c=new Float32Array(1025),norm=Math.tanh(k);for(let i=0;i<1025;i++){const x=i/512-1;c[i]=Math.tanh(k*x)/norm}S.drv.curve=c;S.drv.oversample='2x';
}

export function stripParams(S,now){
  const t=state.ctx.currentTime,id=S.id,sm=0.03;
  const map=E(id+'.map')|0;if(map!==S.lastMap){S.lastMap=map;S.mapL.gain.value=map===0?1:map===2?0.7071:0;S.mapR.gain.value=map===1?1:map===2?0.7071:0}
  const src=E(id+'.src')|0;if(src!==S.lastSrc){S.lastSrc=src;S.selHW.gain.setTargetAtTime(src===0?1:0,t,0.01);S.selTest.gain.setTargetAtTime(src===1?1:0,t,0.01);S.selWav.gain.setTargetAtTime(src===2?1:0,t,0.01)}
  S.trim.gain.setTargetAtTime(E(id+'.trim'),t,sm);S.pan.pan.setTargetAtTime(clamp(E(id+'.pan'),-1,1),t,sm);S.lpf.frequency.setTargetAtTime(Math.min(E(id+'.lp'),state.ctx.sampleRate*0.45),t,sm);
  const dr=E(id+'.drive');if(Math.abs(dr-S.lastDrive)>0.01){S.lastDrive=dr;driveCurve(S,dr)}
  const own=E('route.c'+S.n+'_own')>0,hwMonOff=src===0&&E('play.direct')>0;
  S.dry.gain.setTargetAtTime(own&&!hwMonOff?1:0,t,sm);S.revS.gain.setTargetAtTime(own?E(id+'.rev'):0,t,sm);S.dlyS.gain.setTargetAtTime(own?E(id+'.dly'):0,t,sm);
}

/* metering, gate, onset: one analyser read per strip per frame */
export function stripLevel(S,now,dt){
  S.pre.getFloatTimeDomainData(S.buf);let pk=0,sq=0;const b=S.buf;for(let i=0;i<b.length;i++){const a=b[i],ab=a<0?-a:a;if(ab>pk)pk=ab;sq+=a*a}
  S.peak=pk;S.rms=Math.sqrt(sq/b.length);S.db=20*Math.log10(S.rms+1e-9);if(pk>=0.985)S.clipT=now;
  const thr=E(S.id+'.gate');
  if(S.db>thr){S.gateOpen=true;S.gateT=now}else if(now-S.gateT>0.15&&S.db<thr-3)S.gateOpen=false;
  S.gateG.gain.setTargetAtTime(S.gateOpen?1:0,state.ctx.currentTime,0.008);
  const x=S.gateOpen?clamp((S.db+60)/60,0,1):0;S.lvl+=(x-S.lvl)*(1-Math.exp(-dt/(x>S.lvl?0.08:0.5)));
  S.slowDb+=(S.db-S.slowDb)*(1-Math.exp(-dt/0.12));
  if(S.gateOpen&&S.db-S.slowDb>5&&now-S.lastOn>0.12){S.onset=1;S.lastOn=now}
  S.onset*=Math.exp(-dt/0.25);
}
