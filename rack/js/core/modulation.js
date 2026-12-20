/* @auto-imports */
import { fromN, toN } from './params.js';
import { PD, base, eff, mod } from './registry.js';
import { state } from './state.js';
/* @end-auto-imports */
export function computeEff(){Object.keys(PD).forEach(key=>{const p=PD[key],m=mod[key];
  if(p.o.sel||p.o.tog||m.src==='none'||!m.amt){eff[key]=base[key];return}
  const n=toN(p,base[key])+m.amt*((state.srcVal[m.src]||0)-0.5);eff[key]=fromN({...p,o:{...p.o,step:0}},n)})}
