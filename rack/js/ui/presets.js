/* @auto-imports */
import { buildIR } from '../audio/engine.js';
import { DEFMOD, PRESETS } from '../core/presets.js';
import { PD, base, mod } from '../core/registry.js';
import { $ } from '../core/util.js';
import { jumpTo } from '../data/feeds.js';
import { syncUI } from './rack-builder.js';
/* @end-auto-imports */
export function applyPreset(name){const pr=PRESETS[name]; Object.keys(PD).forEach(k=>{base[k]=PD[k].def;mod[k]={src:'none',amt:0}});
  Object.entries(DEFMOD).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});
  if(pr.base)Object.assign(base,pr.base); if(pr.mod)Object.entries(pr.mod).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});
  syncUI(); jumpTo(base['data.start']); buildIR();}

export function buildPresets(){const el=$('#presets');Object.keys(PRESETS).forEach(n=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>applyPreset(n);el.appendChild(b)});
  const s=document.createElement('button');s.textContent='save A';s.onclick=()=>{try{localStorage.setItem('rackA',JSON.stringify({base,mod}))}catch(e){}};
  const l=document.createElement('button');l.textContent='load A';l.onclick=()=>{try{const o=JSON.parse(localStorage.getItem('rackA')||'null');if(o){Object.assign(base,o.base);Object.assign(mod,o.mod);syncUI();buildIR()}}catch(e){}};
  el.append(s,l);
  const sg=$('#srcs');['density','darkness','latitude','attention','rate','casualties','lfo1','lfo2'].forEach(n=>{const d=document.createElement('div');d.className='src';d.innerHTML=n+'<div><i data-src="'+n+'"></i></div>';sg.appendChild(d)});}

export function applyPresetNoAudio(){Object.entries(DEFMOD).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});syncUI()}
