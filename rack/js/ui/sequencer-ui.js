/* @auto-imports */
import { hooks } from '../core/hooks.js';
import { base } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, hhmm } from '../core/util.js';
import { $ } from './dom.js';
import { fit } from './map.js';
/* @end-auto-imports */
export const seqUI=(()=>{
  const body=document.body,tl=$('#tl'),tc=tl.getContext('2d'),lanes=$('#lanes'),LN=['CH1','CH2','MASTER','CONTROL'];let st='normal',prev='normal';
  LN.forEach(n=>{const d=document.createElement('div');d.className='lane';d.innerHTML=`<span>${n}</span><button class="m" aria-pressed="false" title="mute">M</button><button class="s" aria-pressed="false" title="solo">S</button><button class="r" aria-pressed="false" title="arm">R</button>`;
    d.querySelectorAll('button').forEach(b=>b.onclick=()=>b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true'));lanes.appendChild(d)});
  function set(s){if(s!==st){prev=st;st=s}body.dataset.seq=st;$('#seqCol').setAttribute('aria-expanded',st!=='col');$('#seqCol').innerHTML=st==='col'?'&raquo;':'&laquo;';$('#seqCol').title=st==='col'?'Open the sequencer column':'Collapse to a strip';$('#seqExp').innerHTML=st==='full'?'&#x2923;':'&#x2922;'}
  $('#seqCol').onclick=()=>set(st==='col'?'normal':'col');
  $('#seqExp').onclick=()=>set(st==='full'?'normal':'full');
  tl.ondblclick=()=>set(st==='full'?'normal':'full');
  document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const t=e.target,tag=t&&t.tagName;if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||(t&&t.isContentEditable))return;
    if(e.key==='s'||e.key==='S'){e.preventDefault();set(st==='full'?(prev==='full'?'normal':prev):'full')}else if(e.key==='Escape'&&st==='full')set(prev==='full'?'normal':prev)});
  const hd=$('#hdr'),setHdr=()=>document.documentElement.style.setProperty('--hdr',hd.offsetHeight+'px');setHdr();new ResizeObserver(setHdr).observe(hd);
  const mq=matchMedia('(max-width:1100px)');const auto=()=>{if(mq.matches&&st==='normal')set('col');else if(!mq.matches&&st==='col')set('normal')};mq.addEventListener('change',auto);auto();set(st);
  function draw(now){ /* ruler + playhead over the data window */
    if(st==='col')return;const d=fit(tl),w=tl.width,h=tl.height,lh=(st==='full'?46:34)*d,rh=22*d;tc.clearRect(0,0,w,h);if(hooks.seqDraw){hooks.seqDraw(tc,w,h,d,rh,lh);return}
    const t0=base['data.start'],len=Math.max(1,base['data.len']);
    tc.fillStyle='#0f1217';tc.fillRect(0,0,w,rh);tc.font=(10*d)+'px ui-sans-serif,sans-serif';tc.textBaseline='middle';
    for(let i=0;i<=8;i++){const x=Math.round(i/8*(w-1))+0.5,big=i%2===0;tc.strokeStyle=big?'#566':'#334';tc.beginPath();tc.moveTo(x,big?rh*0.35:rh*0.6);tc.lineTo(x,rh);tc.stroke();if(big&&i<8){tc.fillStyle='#8a94a2';tc.fillText(hhmm(t0+len*i/8),x+3*d,rh*0.3)}}
    for(let l=0;l<4;l++){const y=rh+l*lh;tc.fillStyle=l%2?'#0d1015':'#10141a';tc.fillRect(0,y,w,lh);tc.strokeStyle='#000';tc.beginPath();tc.moveTo(0,y+0.5);tc.lineTo(w,y+0.5);tc.stroke();
      tc.strokeStyle='#ffffff0d';for(let i=1;i<8;i++){const x=Math.round(i/8*w)+0.5;tc.beginPath();tc.moveTo(x,y);tc.lineTo(x,y+lh);tc.stroke()}}
    const px=clamp((state.dataT-t0)/len,0,1)*w;tc.strokeStyle='#ffb347';tc.lineWidth=2*d;tc.beginPath();tc.moveTo(px,0);tc.lineTo(px,h);tc.stroke();tc.lineWidth=1}
  return {set,draw,get state(){return st}};
})();
