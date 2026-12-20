/* @auto-imports */
import { SCALE, scaleIvs } from '../audio/scale.js';
/* @end-auto-imports */
export const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

export const noteName=m=>NN[((m%12)+12)%12]+(Math.floor(m/12)-1);

export const MODE_NAMES=['phrygian','aeolian','dorian','mixolydian','lydian'];

export const midiOf=f=>69+12*Math.log2(f/440);

export const median=a=>{const b=a.slice().sort((x,y)=>x-y);return b[b.length>>1]};

export const fold=m=>31+(((m-31)%12)+12)%12;

      // bottom-left = 0
export const mtofP=m=>440*Math.pow(2,(m-69)/12);

export function scaleNotes(base,count){const iv=scaleIvs(),out=[],pc=((SCALE.root%12)+12)%12;let o=base-(((base-pc)%12)+12)%12;   // first root at or below base
  for(let k=0;out.length<count;k++){const octv=o+12*Math.floor(k/iv.length);out.push(octv+iv[k%iv.length])}return out}
