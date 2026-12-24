/* @auto-imports */
import { controlTick } from '../audio/control.js';
import { devs, fx, initAudio } from '../audio/engine.js';
import { fireEvent } from '../audio/events.js';
import { SCALE, scaleIvs } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { hear } from '../devices/audition.js';
import { showDevice } from '../ui/panel.js';
import { computeEff } from '../core/modulation.js';
import { fromN, toN } from '../core/params.js';
import { DEFMOD, PRESETS } from '../core/presets.js';
import { DEV, E, PD, SRC, base, eff, mod, muted, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { jumpTo, updateSources } from '../data/feeds.js';
import { KINDS } from '../data/kinds.js';
import { kick } from '../devices/pulse.js';
import { shaker } from '../devices/shaker.js';
/* @end-auto-imports */
/* Test / debug access: the tests and tests/baseline.js use only this object. */
window.SCALE=SCALE; window.HOPE=0;
window.rack={DEV,PD,base,mod,eff,ui,PRESETS,DEFMOD,SRC,KINDS,hooks,SCALE,scaleIvs,muted,E,toN,fromN,jumpTo,updateSources,computeEff,initAudio,fireEvent,kick,shaker,controlTick,
  get DATA(){return state.DATA},get ctx(){return state.ctx},devs,fx,get srcVal(){return state.srcVal},get rootMidi(){return state.rootMidi},get curBpm(){return state.curBpm},
  hear,showDevice,setSolo(id){state.solo=id},setBpm(b){state.curBpm=b}};
