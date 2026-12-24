/* @auto-imports */
import { devs } from '../audio/engine.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
export const meters={};

export function updateMeters(now,dt){
  if(!state.ctx)return; const ids=Object.keys(meters),pk=[];
  ids.forEach(id=>{const b=devs[id];if(!b){pk.push(0);return}b.an.getFloatTimeDomainData(b.buf);let p=0;for(let i=0;i<b.buf.length;i++){const a=Math.abs(b.buf[i]);if(a>p)p=a}pk.push(Math.min(1,p*2.2))});
  ids.forEach((id,i)=>{const m=meters[id],v=pk[i];m.v=v>m.v?v:Math.max(v,m.v-dt*1.6);
    if(v>=m.hold){m.hold=v;m.ht=now}else if(now-m.ht>0.9)m.hold=Math.max(m.v,m.hold-dt*0.5);
    if(Math.abs(m.v-m.lv)>0.004){m.lv=m.v;m.fill.style.clipPath=`inset(${((1-m.v)*100).toFixed(1)}% 0 0 0)`;if(m.mini)m.mini.style.transform=`scaleX(${m.v.toFixed(3)})`}
    if(Math.abs(m.hold-m.lh)>0.004){m.lh=m.hold;m.peak.style.transform=`translateY(${(-m.hold*98).toFixed(1)}px)`}})}
