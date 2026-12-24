/* @auto-imports */
import { SCALE } from '../audio/scale.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { HITS, keyHit, keyRelease, padDown, padHit, padNotes, padUp } from './pads.js';
import { T, curPos, play, record, rew, scheduleClips, sess, stopT } from './sequencer.js';
import { A, RP, ST, say, testLog } from './shared.js';
import { applySynthPreset } from './synth-ui.js';
import { synthActive, synthAllOff, synthBend, synthMod, synthPress, synthSustain } from './synth.js';
import { BLEED } from './bleed.js';
import { LOOPS, warStopAll } from './war.js';
import { WAR } from './war-bank.js';
import { warHit } from './war-ui.js';
import { exportFiles, loadFiles, saveTake } from './takes.js';
import { seek } from './timeline.js';
import { setTab } from './ui.js';
import { parseWav, wavBytes } from './wav.js';
import { trackerSpec, yinDetect } from './yin.js';
import { zipBytes } from './zip.js';
/* @end-auto-imports */
/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initApi(){
  window.PLAYRACK={BLEED,WAR,warHit,warStopAll,warLoops:()=>[...LOOPS.keys()],padDown,padUp,keyRelease,synthActive,synthSustain,synthBend,synthMod,synthPress,synthAllOff,applySynthPreset,yinDetect,HITS,padNotes,padHit,keyHit,trackerSpec,STRIPS:ST,A,T,sess,RP,testLog,
    get H(){return state.H},set H(v){state.H=clamp(v,0,1)},get root(){return state.rootOverride},get mode(){return SCALE.mode},get ready(){return A.ready},
    play,stop:stopT,record,rew,seek,saveTake,loadFiles,exportFiles,zipBytes,wavBytes,parseWav,scheduleClips,curPos,setTab,say,mkWav:wavBytes};
}
