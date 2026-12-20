/* @auto-imports */
import { fx } from '../audio/engine.js';
import { SCALE } from '../audio/scale.js';
import { state } from '../core/state.js';
import { $ } from './dom.js';
import { createLadder } from './ladder.js';
import { dots } from './map.js';
/* @end-auto-imports */
export const screenDev=(()=>{
  const el=$('#vid'),cv=$('#vidc'),c=cv.getContext('2d'),sel=$('#vidsrc'),btn=$('#vidcol'),W=cv.width,H=cv.height;
  const ladder=createLadder(W,H);
  const sources={OFF:null,TEST:testPattern,SCOPE:scopeView,IMAGES:ladder.render};let cur='IMAGES',last=-1,collapsed=false,cleared=false;
  function testPattern(g,f){const bars=['#c8c8c8','#c8c800','#00c8c8','#00c800','#c800c8','#c80000','#0000c8'],bw=W/bars.length;
    bars.forEach((col,i)=>{g.fillStyle=col;g.fillRect(i*bw,0,bw+1,H*0.7)});g.fillStyle='#111';g.fillRect(0,H*0.7,W,H*0.3);
    const x=(f.time*90)%W;g.fillStyle='#ffb347';g.fillRect(x,H*0.7,6,H*0.3);g.fillStyle='#fff';g.font='20px monospace';g.fillText('TEST  '+f.time.toFixed(1)+' s',12,H*0.7+34);
    g.fillStyle='#888';g.font='14px monospace';g.fillText('H '+f.H.toFixed(2)+'  root '+f.scale.root+' '+f.scale.mode+'  events '+f.events.length,12,H*0.7+60)}
  function scopeView(g,f){g.fillStyle='#04090a';g.fillRect(0,0,W,H);g.strokeStyle='#0f2a2c';g.lineWidth=1;g.beginPath();for(let i=1;i<8;i++){g.moveTo(i*W/8,0);g.lineTo(i*W/8,H)}for(let i=1;i<4;i++){g.moveTo(0,i*H/4);g.lineTo(W,i*H/4)}g.stroke();
    g.strokeStyle='#7fe3e8';g.lineWidth=2;g.shadowColor='#3fd0d8';g.shadowBlur=8;g.beginPath();
    if(state.ctx&&fx.an){fx.an.getFloatTimeDomainData(fx.sbuf);for(let i=0;i<fx.sbuf.length;i++){const x=i/fx.sbuf.length*W,y=H/2-fx.sbuf[i]*H*0.45;i?g.lineTo(x,y):g.moveTo(x,y)}}else{g.moveTo(0,H/2);g.lineTo(W,H/2)}
    g.stroke();g.shadowBlur=0}
  const names=['OFF','TEST','SCOPE','IMAGES','MAP','VIDEO','CAMERA'],later=new Set(['MAP','VIDEO','CAMERA']);
  names.forEach(n=>{const o=document.createElement('option');o.value=n;o.textContent=later.has(n)?n+' (later)':n;o.disabled=later.has(n);sel.appendChild(o)});sel.value=cur;
  sel.onchange=()=>api.setSource(sel.value);
  btn.onclick=()=>{collapsed=!collapsed;el.classList.toggle('collapsed',collapsed);btn.setAttribute('aria-expanded',!collapsed);btn.textContent=collapsed?'+':'–'};
  const api={canvas:cv,ladder,
    setSource(name,renderer){if(renderer)sources[name]=renderer;if(!(name in sources))return false;cur=name;cleared=false;
      if(![...sel.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=name;o.textContent=name;sel.appendChild(o)}sel.value=name;return true},
    captureStream(fps=30){return cv.captureStream(fps)}, get source(){return cur}, get collapsed(){return collapsed}, sources:()=>Object.keys(sources),
    tick(now){ /* 30 fps cap; nothing runs while collapsed or the tab is hidden */
      if(collapsed||document.hidden||!el.offsetParent||now-last<1/30)return;last=now;const r=sources[cur];
      if(!r){if(!cleared){c.fillStyle='#000';c.fillRect(0,0,W,H);cleared=true}return}
      c.save();r(c,{time:now,events:dots.map(d=>({lat:d.lat,lon:d.lon,kind:d.kind,age:now-d.born})),H:window.HOPE||0,scale:SCALE,feeds:state.srcVal});c.restore()}};
  return api;
})();
