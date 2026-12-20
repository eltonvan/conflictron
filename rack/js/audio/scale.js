/* @auto-imports */
import { clamp } from '../core/util.js';
/* @end-auto-imports */
/* scale object: {root (midi), mode}. Stage 1 keeps mode 'phrygian' until the hope value H morphs it. */
export const MODES={phrygian:[0,1,3,5,7,8,10],aeolian:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],lydian:[0,2,4,6,7,9,11]};

export const SCALE={root:36,mode:'phrygian'};

window.SCALE=SCALE;

export const scaleIvs=()=>MODES[SCALE.mode]||MODES.phrygian;

export const mtof=m=>440*Math.pow(2,(m-69)/12);

export function pickScale(x,lo,hi){const s=scaleList(lo,hi);return s[Math.round(clamp(x,0,1)*(s.length-1))]}

export const lat01=l=>clamp((l+60)/130,0,1);

export function scaleList(lo,hi){const pc=((SCALE.root%12)+12)%12,iv=scaleIvs(),s=[];for(let m=lo;m<=hi;m++)if(iv.includes(((m-pc)%12+12)%12))s.push(m);return s}
