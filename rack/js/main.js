/* @auto-imports */
import { state } from './core/state.js';
import { DEFMOD, DEV, E, KINDS, PD, PRESETS, SCALE, SRC, base, boot, computeEff, controlTick, devs, eff, fireEvent, fromN, fx, hooks, initAudio, jumpTo, kick, mod, muted, scaleIvs, shaker, toN, ui, updateSources } from './legacy/data.js';
/* @end-auto-imports */
import './legacy/data.js';
import './legacy/play.js';
window.rack={DEV,PD,base,mod,eff,ui,PRESETS,DEFMOD,SRC,KINDS,hooks,SCALE,scaleIvs,muted,E,toN,fromN,jumpTo,updateSources,computeEff,initAudio,fireEvent,kick,shaker,controlTick,
  get DATA(){return state.DATA},get ctx(){return state.ctx},devs,fx,get srcVal(){return state.srcVal},get rootMidi(){return state.rootMidi},get curBpm(){return state.curBpm},
  setSolo(id){state.solo=id},setBpm(b){state.curBpm=b}};
