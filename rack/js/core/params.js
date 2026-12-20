/* @auto-imports */
import { clamp, lerp } from './util.js';
/* @end-auto-imports */
export function fmtVal(p,v){const o=p.o; if(o.sel) return ''; if(o.tog) return v?'on':'off'; if(o.fmt) return o.fmt(v);
  const r=p.max-p.min; const d=r>=200?0:r>=20?1:r>=2?2:3; const s=(o.step===1)?v.toFixed(0):v.toFixed(d); return s+(o.unit&&!o.unit.startsWith(' ')?o.unit:'')+(o.unit&&o.unit.startsWith(' ')?o.unit:'');}

export function toN(p,v){return p.o.log?(Math.log(v)-Math.log(p.min))/(Math.log(p.max)-Math.log(p.min)):(v-p.min)/(p.max-p.min)}

export function fromN(p,n){n=clamp(n,0,1);let v=p.o.log?Math.exp(lerp(Math.log(p.min),Math.log(p.max),n)):lerp(p.min,p.max,n);if(p.o.step)v=Math.round(v/p.o.step)*p.o.step;return v}
