/* @auto-imports */
import { hooks } from '../core/hooks.js';
import { fmtVal, toN } from '../core/params.js';
import { PD, eff, mod, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, hhmm } from '../core/util.js';
import { KCOL } from '../data/kinds.js';
import { srcEls } from './controls.js';
import { $ } from './dom.js';
import { updateMeters } from './meters.js';
import { screenDev } from './screen.js';
import { seqUI } from './sequencer-ui.js';
/* @end-auto-imports */
export const mapC=$('#map'),mctx=mapC.getContext('2d'),clkEl=$('#clk'),bpmEl=$('#bpm');

export function fit(c){const r=c.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);if(c.width!==Math.round(r.width*d)){c.width=Math.round(r.width*d);c.height=Math.round(r.height*d)}return d}

export const dots=[];

export function draw(now){
  const d=fit(mapC),W=mapC.width,H=mapC.height;mctx.clearRect(0,0,W,H);mctx.strokeStyle='#1d2530';mctx.lineWidth=1;mctx.fillStyle='#364250';mctx.font=(10*d)+'px monospace';
  for(let lo=-180;lo<=180;lo+=30){const x=(lo+180)/360*W;mctx.beginPath();mctx.moveTo(x,0);mctx.lineTo(x,H);mctx.stroke()}
  for(let la=-60;la<=80;la+=20){const y=(80-la)/140*H;mctx.beginPath();mctx.moveTo(0,y);mctx.lineTo(W,y);mctx.stroke();mctx.fillText(la+'°',3,y-2)}
  if(state.ctx){while(state.vis.length&&state.vis[0].t<=state.ctx.currentTime){dots.push({...state.vis.shift(),born:now})}
    while(state.visLog.length&&state.visLog[0].t<=state.ctx.currentTime){const l=state.visLog.shift();const el=$('#log');el.insertAdjacentHTML('afterbegin','<div>'+l.txt+'</div>');while(el.children.length>7)el.lastChild.remove()}}
  for(let i=dots.length-1;i>=0;i--){const q=dots[i],a=now-q.born;if(a>9){dots.splice(i,1);continue}
    const x=(q.lon+180)/360*W,y=(80-clamp(q.lat,-60,80))/140*H,c=KCOL[q.kind],r=(3+a*7)*d;
    mctx.globalAlpha=Math.max(0,1-a/9);mctx.strokeStyle=c;mctx.lineWidth=1.2*d;mctx.beginPath();mctx.arc(x,y,r,0,7);mctx.stroke();mctx.fillStyle=c;mctx.beginPath();mctx.arc(x,y,2.5*d,0,7);mctx.fill();mctx.globalAlpha=1}
  const dtD=Math.min(0.1,Math.max(0,now-state.lastDraw));state.lastDraw=now;updateMeters(now,dtD);screenDev.tick(now);seqUI.draw(now);hooks.draw(now);
  clkEl.textContent=hhmm(state.dataT)+':'+String(Math.floor((state.dataT%1)*60)).padStart(2,'0');bpmEl.textContent=Math.round(state.curBpm);
  if(!srcEls.length)document.querySelectorAll('[data-src]').forEach(i=>srcEls.push(i));srcEls.forEach(i=>i.style.width=Math.round((state.srcVal[i.dataset.src]||0)*100)+'%');
  for(const k in ui){const u=ui[k];if(!u.setEff)continue;if(mod[k].src!=='none'){u.setEff(toN(PD[k],eff[k]));if(u.val)u.val.textContent=fmtVal(PD[k],eff[k])}else u.setEff(null)}
}
