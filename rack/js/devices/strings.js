/* @auto-imports */
import { env, filt, osc, out } from '../audio/primitives.js';
import { SCALE, lat01, mtof, scaleList } from '../audio/scale.js';
import { E, dev } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, hash } from '../core/util.js';
/* @end-auto-imports */
dev('strings','STRINGS (ARMIES)','#c78bd6',[
 ['level','level',0,1,0.5],
 ['simul','simultaneous chance',0,1,0.3],
 ['phrase','phrase length (notes)',3,8,4,{step:1}],
 ['note','note length (steps)',1,4,2,{step:1}],
 ['attack','attack (s)',0.01,0.5,0.06],
 ['bright','brightness',0,1,0.5],
 ['vib','vibrato',0,1,0.5],
 ['shift','register shift (semi)',-12,12,0,{step:1}],
 ['spread','stereo spread',0,1,0.5],
 ['lvlB','double bass level',0,1.5,1],
 ['lvlC','cello level',0,1.5,1],
 ['lvlVa','viola level',0,1.5,1],
 ['lvlVn','violin level',0,1.5,1],
],'Each named side plays a string instrument by what it is: armed forces = double bass, state/government = cello, rebels/militants = viola, civilians/others = violin. Two sides: one asks (rising), the other answers (falling, resolves on the root), or both play at once (mirrored).');

export const STR=[{lo:28,hi:52,cut:380,vib:0.0025,l:'lvlB',n:'double bass'},{lo:36,hi:64,cut:750,vib:0.004,l:'lvlC',n:'cello'},{lo:48,hi:76,cut:1200,vib:0.005,l:'lvlVa',n:'viola'},{lo:55,hi:91,cut:1900,vib:0.006,l:'lvlVn',n:'violin'}];

export function bow(cls,t,midi,dur,amp,pan,wet){const S=STR[cls];const g=out('strings',t,dur,pan,wet);const e=state.ctx.createGain();env(e,t,Math.min(E('strings.attack'),dur*0.5),dur,amp*0.45*E('strings.'+S.l),Math.min(0.12,dur*0.4));
  const f=filt('lowpass',S.cut*Math.pow(2,(E('strings.bright')-0.5)*3),0.7,e);e.connect(g);const fr=mtof(midi),vib=E('strings.vib');
  [-6,6].forEach(d=>{const o=osc('sawtooth',fr,t,dur,f,d);if(vib>0.01){const l=state.ctx.createOscillator(),lg=state.ctx.createGain();l.frequency.value=5.2;lg.gain.value=fr*S.vib*vib;l.connect(lg);lg.connect(o.frequency);l.start(t);l.stop(t+dur+0.2)}})}

export function playPhrase(cls,t0,idx,sc,amp,pan,wet){const nd=(E('strings.note')|0)*60/state.curBpm/4;idx.forEach((i,k)=>bow(cls,t0+k*nd,sc[i],nd*0.95,amp*(k===0?1:0.85),pan,wet))}

export function stringPhrases(e,t,amp,pan,wet,seed){
  const lat=e[1],a1=e[10],a2=e[11],s1=e[15],s2=e[16]; if(s1<0&&s2<0)return '';
  const len=E('strings.phrase')|0,nd=(E('strings.note')|0)*60/state.curBpm/4,sp=E('strings.spread')*0.7,rp=((SCALE.root%12)+12)%12,sh=E('strings.shift')|0;
  const mk=(cls,al)=>{const sc=scaleList(STR[cls].lo+sh,STR[cls].hi+sh);return{cls,sc,start:Math.round(lat01(al!=null?al:lat)*(sc.length-1))}};
  const rel=[0];for(let k=1;k<len;k++){const r=hash(seed+k*977);rel.push(rel[k-1]+1+(r<0.4?1:0)+(r>0.9?1:0))};
  const shape=(P,sign)=>rel.map(r=>clamp(P.start+sign*r,0,P.sc.length-1));
  const answer=(P)=>{const a=shape(P,1).reverse();const last=a[a.length-1];let best=last,bd=99;P.sc.forEach((m,i)=>{if(((m%12)+12)%12===rp&&Math.abs(i-last)<bd){bd=Math.abs(i-last);best=i}});a[a.length-1]=best;return a};
  const A=s1>=0?mk(s1,a1):null;let c2=s2;if(A&&s2>=0&&s2===s1)c2=s1<3?s1+1:2;const B=s2>=0?mk(c2,a2):null;   // same family on both sides: the second side moves up one instrument
  if(A&&B){
    if(hash(seed+7)<E('strings.simul')){playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);playPhrase(B.cls,t,shape(B,-1),B.sc,amp,pan+sp,wet);return STR[A.cls].n+' + '+STR[B.cls].n+' together (mirrored)'}
    playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);playPhrase(B.cls,t+len*nd,answer(B),B.sc,amp,pan+sp,wet);return STR[A.cls].n+' asks, '+STR[B.cls].n+' answers'}
  if(A){playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);return STR[A.cls].n+' (alone)'}
  playPhrase(B.cls,t,answer(B),B.sc,amp,pan+sp,wet);return STR[B.cls].n+' (alone)'}
