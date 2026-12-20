/* @auto-imports */
import { fmtVal, toN } from '../core/params.js';
import { SRC, base, mod, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, esc } from '../core/util.js';
import { meters } from './meters.js';
/* @end-auto-imports */
import './elements.js';
export const A0=-135,A1=135;

export const srcEls=[];

export const kpt=(r,a)=>{const t=a*Math.PI/180;return [24+r*Math.sin(t),24-r*Math.cos(t)]};

export function karc(r,a0,a1){if(a1-a0<0.6)return '';const [x0,y0]=kpt(r,a0),[x1,y1]=kpt(r,a1);return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}

export const KTICKS=(()=>{let d='';for(let i=0;i<=10;i++){const a=A0+(A1-A0)*i/10,[x0,y0]=kpt(21.4,a),[x1,y1]=kpt(23.4,a);d+=`M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`}return d})();

export function setN(key,n){const u=ui[key];u.rng.value=Math.round(clamp(n,0,1)*1000);u.rng.dispatchEvent(new Event('input'))}

export const fireChange=key=>ui[key].rng.dispatchEvent(new Event('change'));

export function closeMp(){if(state.openMp){state.openMp.classList.remove('open');state.openMp=null}}

document.addEventListener('pointerdown',e=>{if(state.openMp&&!e.target.closest('.mp,.modb'))closeMp()});

document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMp()});

export function modParts(key,pd){ /* source + amount controls; they live in a small popover under the knob */
  return {btn:`<button class="modb" type="button" data-mb aria-haspopup="true" title="Modulate ${esc(pd.name)} with a data feed">mod</button>`,
    pop:`<div class="mp" role="group" aria-label="Modulation of ${esc(pd.name)}"><label>feed</label><select data-ms="${key}">${SRC.map(s=>`<option>${s}</option>`).join('')}</select><label>amount <b data-mv>0</b></label><input type="range" min="-100" max="100" value="0" data-ma="${key}" aria-label="Modulation amount"></div>`};
}

export function wireMod(key,u,cell){
  u.ms=cell.querySelector('[data-ms]');u.ma=cell.querySelector('[data-ma]');const mb=cell.querySelector('[data-mb]'),mp=cell.querySelector('.mp'),mv=cell.querySelector('[data-mv]');
  u.updMod=()=>{const m=mod[key],on=m.src!=='none';mb.classList.toggle('act',on);mb.textContent=on?m.src.slice(0,4)+' '+Math.round(m.amt/2*100):'mod';mv.textContent=Math.round(m.amt/2*100)+'%'};
  mb.onclick=()=>{if(state.openMp===mp){closeMp();return}closeMp();mp.classList.add('open');state.openMp=mp;mp.style.marginLeft='0';
    const r=mp.getBoundingClientRect(),W=document.documentElement.clientWidth;if(r.right>W-8)mp.style.marginLeft=(W-8-r.right)+'px';else if(r.left<8)mp.style.marginLeft=(8-r.left)+'px'};
  u.ms.onchange=()=>{mod[key].src=u.ms.value;u.updMod()};
  u.ma.oninput=()=>{mod[key].amt=u.ma.value/100*2;u.updMod()};
}

export function makeKnob(key,pd){
  const cell=document.createElement('rack-knob');cell.className='k';cell.key=key;const mp=modParts(key,pd);
  cell.innerHTML=`<div class="kn" role="slider" tabindex="0" aria-label="${esc(pd.name)}" aria-valuemin="0" aria-valuemax="1000"><svg viewBox="0 0 48 48" aria-hidden="true"><path class="tk" d="${KTICKS}"/><path class="tr" d="${karc(18,A0,A1)}"/><path class="va"/><circle class="cap" cx="24" cy="24" r="13.5"/><line class="pt" x1="24" y1="20" x2="24" y2="12.5"/><circle class="ef" r="2.5"/></svg><span class="kv"></span></div><div class="kl" title="${esc(pd.name)}">${esc(pd.name)}</div><input type="range" min="0" max="1000" step="1" data-k="${key}" hidden>${mp.btn}${mp.pop}`;
  const kn=cell.querySelector('.kn'),va=cell.querySelector('.va'),pt=cell.querySelector('.pt'),ef=cell.querySelector('.ef'),u={row:cell,val:cell.querySelector('.kv'),rng:cell.querySelector('input[data-k]')};
  let lastN=-1,lastE=-2;
  u.paint=()=>{const n=clamp(toN(pd,base[key]),0,1);if(n===lastN)return;lastN=n;const a=A0+(A1-A0)*n;va.setAttribute('d',karc(18,A0,a));pt.setAttribute('transform',`rotate(${a.toFixed(1)} 24 24)`);
    kn.setAttribute('aria-valuenow',Math.round(n*1000));kn.setAttribute('aria-valuetext',fmtVal(pd,base[key]))};
  u.setEff=n=>{if(n===lastE)return;lastE=n;if(n==null){ef.style.display='none';return}const [x,y]=kpt(18,A0+(A1-A0)*clamp(n,0,1));ef.setAttribute('cx',x.toFixed(2));ef.setAttribute('cy',y.toFixed(2));ef.style.display='block'};
  /* mouse / touch drag (vertical), wheel, keyboard, double click */
  let drag=null,wt=0;
  kn.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();kn.setPointerCapture(e.pointerId);kn.focus();closeMp();drag={y:e.clientY,n:toN(pd,base[key])};cell.classList.add('drag')});
  kn.addEventListener('pointermove',e=>{if(!drag)return;setN(key,drag.n+(drag.y-e.clientY)/(e.shiftKey?700:170))});
  const end=()=>{if(!drag)return;drag=null;cell.classList.remove('drag');fireChange(key)};
  kn.addEventListener('pointerup',end);kn.addEventListener('pointercancel',end);
  kn.addEventListener('wheel',e=>{e.preventDefault();setN(key,toN(pd,base[key])-Math.sign(e.deltaY)*(e.shiftKey?0.005:0.02));clearTimeout(wt);wt=setTimeout(()=>fireChange(key),150)},{passive:false});
  kn.addEventListener('dblclick',()=>{setN(key,toN(pd,pd.def));fireChange(key)});
  kn.addEventListener('keydown',e=>{const n=toN(pd,base[key]);let m=null;
    if(e.key==='ArrowUp'||e.key==='ArrowRight')m=n+(e.shiftKey?0.1:0.01);else if(e.key==='ArrowDown'||e.key==='ArrowLeft')m=n-(e.shiftKey?0.1:0.01);
    else if(e.key==='PageUp')m=n+0.1;else if(e.key==='PageDown')m=n-0.1;else if(e.key==='Home')m=0;else if(e.key==='End')m=1;else if(e.key==='Delete'||e.key==='Backspace')m=toN(pd,pd.def);
    if(m!==null){e.preventDefault();setN(key,m);fireChange(key)}});
  wireMod(key,u,cell);return {cell,u};
}

export function makeFader(key,pd,id){
  const cell=document.createElement('rack-fader');cell.className='fcol';cell.key=key;const mp=modParts(key,pd);
  cell.innerHTML=`<div class="fw"><input class="fader" type="range" min="0" max="1000" step="1" data-k="${key}" aria-label="${esc(pd.name)}"><i class="fe"></i><div class="meter" aria-hidden="true"><i></i><b></b></div></div><span class="fv"></span><span class="fl">${esc(pd.name)}</span>${mp.btn}${mp.pop}`;
  const u={row:cell,val:cell.querySelector('.fv'),rng:cell.querySelector('input[data-k]')},fe=cell.querySelector('.fe');let lastE=-2;
  u.paint=()=>{};u.setEff=n=>{if(n===lastE)return;lastE=n;if(n==null){fe.style.display='none';return}fe.style.display='block';fe.style.transform=`translateY(${-clamp(n,0,1)*98}px)`};
  u.rng.addEventListener('dblclick',()=>{setN(key,toN(pd,pd.def));fireChange(key)});
  meters[id]={fill:cell.querySelector('.meter i'),peak:cell.querySelector('.meter b'),v:0,hold:0,ht:0,lv:-1,lh:-1};
  wireMod(key,u,cell);return {cell,u};
}

export function makeSelect(key,pd){
  const cell=document.createElement('label');cell.className='s';
  cell.innerHTML=`${esc(pd.name)}<select data-k="${key}">${pd.o.sel.map((s,i)=>`<option value="${i}">${esc(s)}</option>`).join('')}</select>`;
  const u={row:cell,sel:cell.querySelector('select')};u.sel.onchange=()=>{base[key]=+u.sel.value};return {cell,u};
}

export function makeToggle(key,pd){
  const cell=document.createElement('button');cell.type='button';cell.className='lb';cell.dataset.k=key;cell.setAttribute('aria-pressed',pd.def?'true':'false');
  cell.innerHTML=`<i class="led"></i><span>${esc(pd.name)}</span>`;
  const u={row:cell,tog:cell};u.tog.onclick=()=>{base[key]=base[key]?0:1;u.tog.classList.toggle('on',!!base[key]);u.tog.setAttribute('aria-pressed',base[key]?'true':'false')};return {cell,u};
}

export function addScrews(el){['tl','tr','bl','br'].forEach(c=>{const s=document.createElement('i');s.className='sc '+c;el.appendChild(s)})}
