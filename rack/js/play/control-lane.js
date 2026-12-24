/* @auto-imports */
import { PD, base, mod } from '../core/registry.js';
import { state } from '../core/state.js';
import { jumpTo } from '../data/feeds.js';
import { heardClips } from './mix.js';
import { noteOn } from './pads.js';
import { T, armed, laneAudible, sess } from './sequencer.js';
import { RP, ST } from './shared.js';
import { $ } from '../ui/dom.js';
import { syncUI } from '../ui/rack-builder.js';
/* @end-auto-imports */
export const KEYS_NO_REC=k=>k.startsWith('seq.');

export function snapshot(){const b={},m={};Object.keys(PD).forEach(k=>{if(KEYS_NO_REC(k))return;b[k]=base[k];m[k]=[mod[k].src,mod[k].amt]});return {b,m,dataT:state.dataT,playing:state.playing,H:state.H}}

export function ctlRecord(pos,now){
  const ev=sess.ctl.ev,L=state.ctlLast;
  Object.keys(PD).forEach(k=>{if(KEYS_NO_REC(k))return;if(base[k]!==L.b[k]){ev.push({t:pos,b:k,v:base[k],d:state.dataT});L.b[k]=base[k]}
    const m=mod[k],lm=L.m[k];if(m.src!==lm[0]||m.amt!==lm[1]){ev.push({t:pos,m:k,s:m.src,a:m.amt,d:state.dataT});L.m[k]=[m.src,m.amt]}});
  if(state.playing!==L.playing){ev.push({t:pos,p:state.playing?1:0,d:state.dataT});L.playing=state.playing}
  if(pos-state.ctlT>=1){state.ctlT=pos;ev.push({t:pos,dt:state.dataT})}
  if(pos-state.ctlFeedT>=0.1){state.ctlFeedT=pos;const S=ST[2];ev.push({t:pos,f:[+state.H.toFixed(4),state.rootOverride,+S.lvl.toFixed(3),+state.srcVal.bassPitch.toFixed(3),+S.onset.toFixed(3)]})}
}

export function applySnapshot(s){Object.keys(s.b).forEach(k=>{if(PD[k]){base[k]=s.b[k]}});Object.keys(s.m).forEach(k=>{if(PD[k])mod[k]={src:s.m[k][0],amt:s.m[k][1]}});
  syncUI();if(state.DATA)jumpTo(s.dataT);state.playing=!!s.playing;$('#play').textContent=state.playing?'PAUSE':'PLAY'}

export function replayStart(p0){
  RP.on=false;if(T.state==='rec'&&armed('control'))return;if(!laneAudible('control')||!sess.ctl.ev.length||!sess.ctl.init)return;
  RP.idx=0;RP.on=true;RP.initDone=false;RP.t0=sess.ctl.t0||0;replayRun(p0);
}

export function replayRun(pos){
  const ev=sess.ctl.ev;let dirty=false;
  if(!RP.initDone){if(pos<RP.t0)return;RP.initDone=true;applySnapshot(sess.ctl.init)}
  while(RP.idx<ev.length&&ev[RP.idx].t<=pos){const e=ev[RP.idx++];
    if(e.b!==undefined&&PD[e.b]){base[e.b]=e.v;dirty=true}
    else if(e.m!==undefined&&PD[e.m]){mod[e.m]={src:e.s,amt:e.a};dirty=true}
    else if(e.n){if(e.n[1]===0||(pos-e.t<0.3&&!heardClips(sess.clips,laneAudible).some(c=>c.lane==='master')))noteOn(e.n[0],e.n[1],e.n[2],{replay:true})}
    else if(e.p!==undefined){state.playing=!!e.p;$('#play').textContent=state.playing?'PAUSE':'PLAY'}
    else if(e.dt!==undefined){if(state.DATA&&Math.abs(state.dataT-e.dt)>0.25)jumpTo(e.dt)}
    else if(e.f){RP.H=e.f[0];RP.root=e.f[1];RP.lvl=e.f[2];RP.pitch=e.f[3];RP.onset=e.f[4]}}
  if(dirty)syncUI();
  if(RP.idx>=ev.length&&pos>(ev.length?ev[ev.length-1].t:0)+0.5)RP.on=false;
}
