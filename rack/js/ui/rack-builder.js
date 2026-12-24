/* @auto-imports */
import { fmtVal, fromN, toN } from '../core/params.js';
import { DEV, PD, base, mod, muted, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { esc } from '../core/util.js';
import { KCOL, KINDS, kindOn } from '../data/kinds.js';
import { addScrews, makeFader, makeKnob, makeSelect, makeToggle } from './controls.js';
import { $ } from './dom.js';
import { buildPanels, fxRow } from './panel.js';
/* @end-auto-imports */
import './elements.js';
export const FACE={data:'#5d4a1f',mod:'#4f4a2a',drone:'#1d3566',pulse:'#561a1d',shaker:'#8a7650',strings:'#5c3822',wood:'#24503a',weapons:'#7a2222',bass:'#472a69',sev:'#16120b',fx:'#1c595d',in1:'#34373d',in2:'#34373d',bassPlay:'#34373d',pad:'#3a3226',war:'#3b3a26',synth:'#2f3238',keys:'#2f3238',play:'#2d3036',route:'#2d3036',hope:'#3a342c',seq:'#2d3036'};

export const ACC={data:'#f0c15a',mod:'#e5d27a',drone:'#8ec1ff',pulse:'#ff8d84',shaker:'#fff1cf',strings:'#f0b27a',wood:'#8fe0ae',weapons:'#ffb08a',bass:'#c9a3f2',sev:'#ffb347',fx:'#7fe3e8',in1:'#ff9a3c',in2:'#ff9a3c',bassPlay:'#ff9a3c',pad:'#ffb347',war:'#d9c07a',synth:'#ffd9a0',keys:'#ffd9a0',play:'#ff9a3c',route:'#ff9a3c',hope:'#ffb86b',seq:'#ff9a3c'};

export const SECT={fx:'OUTPUT',data:'SOUNDS: PICK ONE, THEN SHAPE IT',keys:'KEYBOARD AND SYNTH',war:'ARMY SOUNDS',pad:'PADS',in1:'INPUTS, ROUTING, HOPE, SEQUENCER'};

export function buildRack(){
  DEV.forEach(d=>{
    const rack=d.id==='fx'?$('#rackOut'):d.play?$('#rackPlay'):$('#rack');
    if(SECT[d.id]){const s=document.createElement('div');s.className='sec';s.textContent=SECT[d.id];rack.appendChild(s)}
    const el=document.createElement('rack-device');el.className='dev';el.id='dev-'+d.id;el.style.setProperty('--face',FACE[d.id]||'#333');el.style.setProperty('--c',ACC[d.id]||d.color);
    const hasLevel=!!PD[d.id+'.level'];
    el.innerHTML=`<div class="dh">${hasLevel?`<button class="pwr on" data-m type="button" aria-pressed="true" aria-label="${esc(d.title)} on (click to mute)" title="on / mute"><i class="led on"></i></button>`:'<span class="led on"></span>'}<b>${d.title}</b><span class="sp"></span>${hasLevel?'<button class="sb" data-s type="button" title="solo">S</button>':''}</div>`;
    if(d.id==='data'){const ch=document.createElement('div');ch.className='chips';
      KINDS.forEach((k,i)=>{const b=document.createElement('button');b.type='button';b.textContent=k;b.className='on';b.style.borderColor=KCOL[i];b.setAttribute('aria-pressed','true');b.onclick=()=>{kindOn[i]=!kindOn[i];b.classList.toggle('on',kindOn[i]);b.setAttribute('aria-pressed',kindOn[i])};ch.appendChild(b)});el.appendChild(ch)}
    const db=document.createElement('div');db.className='db';const cells=document.createElement('div');cells.className='cells';db.appendChild(cells);
    d.params.forEach(p=>{const key=d.id+'.'+p[0],pd=PD[key];let r;
      if(pd.o.sel)r=makeSelect(key,pd);else if(pd.o.tog)r=makeToggle(key,pd);else if(p[0]==='level'&&hasLevel)r=makeFader(key,pd,d.id);else r=makeKnob(key,pd);
      (r.cell.classList.contains('fcol')?db:cells).appendChild(r.cell);ui[key]=r.u;if(r.u.rng)r.u.rng.oninput=()=>{base[key]=fromN(pd,r.u.rng.value/1000);refreshVal(key)}});
    el.appendChild(db);
    if(d.fx)el.appendChild(fxRow(d,refreshVal,syncUI));
    if(d.note){const n=document.createElement('div');n.className='dn';n.textContent=d.note;el.appendChild(n)}
    if(hasLevel){const pw=el.querySelector('[data-m]');pw.onclick=()=>{muted[d.id]=!muted[d.id];const tb=$('#ptab-'+d.id);if(tb)tb.classList.toggle('mute',!!muted[d.id]);el.classList.toggle('mute',!!muted[d.id]);pw.classList.toggle('on',!muted[d.id]);pw.firstChild.classList.toggle('on',!muted[d.id]);pw.setAttribute('aria-pressed',!muted[d.id])};
      el.querySelector('[data-s]').onclick=e=>{state.solo=(state.solo===d.id)?null:d.id;document.querySelectorAll('[data-s]').forEach(b=>b.classList.remove('on'));if(state.solo)e.currentTarget.classList.add('on')}}
    addScrews(el);rack.appendChild(el);
  });
  buildPanels();
  document.querySelectorAll('.toprow .dev,#vid').forEach(addScrews);
  syncUI();
}

export function refreshVal(key){const p=PD[key],u=ui[key];if(u.val)u.val.textContent=fmtVal(p,base[key]);if(u.paint)u.paint()}

export function syncUI(){Object.keys(PD).forEach(key=>{const p=PD[key],u=ui[key];
  if(u.rng)u.rng.value=Math.round(toN(p,base[key])*1000);if(u.sel)u.sel.value=base[key];
  if(u.tog){u.tog.classList.toggle('on',!!base[key]);u.tog.setAttribute('aria-pressed',base[key]?'true':'false')}
  if(u.ms){u.ms.value=mod[key].src;u.ma.value=mod[key].amt/2*100;u.updMod()}
  refreshVal(key)})}
