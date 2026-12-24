/* @auto-imports */
import { hooks } from '../core/hooks.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { replayStart } from './control-lane.js';
import { LANES, T, armed, barSec, beatSec, caps, clipById, curPos, laneAudible, play, rew, scheduleClips, sess, sessLen } from './sequencer.js';
import { mixdown } from './mix.js';
import { mp3Bytes } from './mp3.js';
import { download, preview } from './takes.js';
import { $ } from '../ui/dom.js';
/* @end-auto-imports */
export const pxS=()=>state.TL.w/state.TL.span, xOf=t=>t*pxS(), tOf=x=>x/pxS();

export function laneIdx(l){return LANES.findIndex(x=>x[0]===l)}

export function seek(t){t=Math.max(0,t);if(T.state==='stop'||T.state==='count'){T.pos=t}else{T.pos0=t;T.ctx0=state.ctx.currentTime+0.06;T.clickNext=Math.ceil(t/beatSec()-1e-6)*beatSec();scheduleClips(t);if(T.state==='play')replayStart(t)}}

export function delClip(c){sess.clips=sess.clips.filter(x=>x!==c);if(sess.sel===c.id)sess.sel=null;showClip();if(T.state==='play')scheduleClips(curPos())}

export function showClip(){
  preview();const c=clipById(sess.sel),bar=$('#clipbar');bar.hidden=!c;if(!c)return;
  const set=(id,v)=>{const e=$(id);if(document.activeElement!==e)e.value=(+v).toFixed(2)};
  $('#cbName').textContent=c.lane.toUpperCase()+' #'+c.id;set('#cbStart',c.start);set('#cbOff',c.off);set('#cbDur',c.dur);
  $('#cbMute').setAttribute('aria-pressed',c.mute);$('#cbLoop').setAttribute('aria-pressed',c.loop);
}

/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initTimeline(){
  hooks.seqDraw=(tc,w,h,d,rh,lh)=>{
    const pos=state.ctx?curPos():T.pos;state.TL={d,rh,lh,w,span:Math.max(24,sessLen()*1.12,pos*1.05)};const px=pxS();
    tc.fillStyle='#0f1217';tc.fillRect(0,0,w,rh);tc.font=(10*d)+'px ui-sans-serif,sans-serif';tc.textBaseline='middle';
    const bs=barSec();let every=1;while(bs*every*px<46*d)every*=2;
    for(let b=0;b*bs<=state.TL.span+bs;b++){const x=Math.round(b*bs*px)+0.5,big=b%every===0;if(x>w)break;tc.strokeStyle=big?'#667':'#334';tc.beginPath();tc.moveTo(x,big?rh*0.4:rh*0.65);tc.lineTo(x,rh);tc.stroke();
      if(big){tc.fillStyle='#8a94a2';tc.fillText(String(b+1),x+3*d,rh*0.32);tc.fillStyle='#5f6875';tc.fillText((b*bs).toFixed(bs*every<8?1:0)+'s',x+3*d,rh*0.72)}}
    if(E('seq.punch')>0){tc.fillStyle='#e0605a55';tc.fillRect(xOf(E('seq.pin')),0,xOf(E('seq.pout'))-xOf(E('seq.pin')),rh)}
    LANES.forEach(([l],i)=>{const y=rh+i*lh;tc.fillStyle=i%2?'#0d1015':'#10141a';tc.fillRect(0,y,w,lh);tc.strokeStyle='#000';tc.beginPath();tc.moveTo(0,y+0.5);tc.lineTo(w,y+0.5);tc.stroke();
      tc.strokeStyle='#ffffff0a';for(let b=1;b*bs<=state.TL.span;b++){const x=Math.round(b*bs*px)+0.5;tc.beginPath();tc.moveTo(x,y);tc.lineTo(x,y+lh);tc.stroke()}
      if(armed(l)){tc.fillStyle='#ff3b3b';tc.fillRect(0,y+2*d,3*d,lh-4*d)}
      if(l==='control'){const c=sess.ctl,t0=c.t0||0;if(c.ev.length||c.rec){const t1=c.rec?pos:t0+(c.dur||0);tc.fillStyle=laneAudible('control')?'#3a5e6a':'#2a3238';tc.fillRect(xOf(t0),y+4*d,Math.max(2,xOf(t1)-xOf(t0)),lh-8*d);
          tc.fillStyle='#9fe3ee';c.ev.forEach(e=>{if(e.b!==undefined||e.m!==undefined){tc.fillRect(Math.round(xOf(e.t)),y+5*d,1*d,lh-10*d)}});
          tc.beginPath();tc.strokeStyle='#ffb347';tc.lineWidth=1*d;let first=true;c.ev.forEach(e=>{if(e.f){const X=xOf(e.t),Y=y+lh-5*d-e.f[0]*(lh-10*d);first?tc.moveTo(X,Y):tc.lineTo(X,Y);first=false}});tc.stroke()}}
    });
    sess.clips.forEach(c=>{const i=laneIdx(c.lane),y=rh+i*lh+3*d,hh=lh-6*d,x0=xOf(c.start),x1=xOf(c.start+c.dur),aud=!c.mute&&laneAudible(c.lane);
      tc.fillStyle=aud?(c.lane==='master'?'#4d5d86':c.lane==='ch1'?'#8a5a2a':'#7a3d8c'):'#333a44';tc.fillRect(x0,y,Math.max(2,x1-x0),hh);
      tc.fillStyle=aud?'#ffffffcc':'#8a94a2aa';const bins=c.pk.length,b0=Math.floor(c.off/c.total*bins),b1=Math.max(b0+1,Math.floor((c.off+c.dur)/c.total*bins)),n=Math.max(1,Math.floor(x1-x0));
      for(let k=0;k<n;k+=Math.max(1,Math.floor(d))){const b=b0+Math.floor(k/n*(b1-b0)),a=Math.min(1,c.pk[b]*1.6)*hh/2;tc.fillRect(x0+k,y+hh/2-a,Math.max(1,d),Math.max(1,a*2))}
      if(c.loop){tc.fillStyle='#fff';tc.fillText('\u221E',x1-12*d,y+8*d)}
      if(c.id===sess.sel){tc.strokeStyle='#ffd27a';tc.lineWidth=2*d;tc.strokeRect(x0,y,Math.max(2,x1-x0),hh);tc.lineWidth=1}});
    if(T.recOn){LANES.forEach(([l],i)=>{if(l==='control'||!armed(l)||!caps[l]||!caps[l].busy)return;const y=rh+i*lh+3*d,x0=xOf(caps[l].t0);tc.fillStyle='#ff3b3b88';tc.fillRect(x0,y,Math.max(2,xOf(pos)-x0),lh-6*d)})}
    const x=xOf(pos);tc.strokeStyle='#ffb347';tc.lineWidth=2*d;tc.beginPath();tc.moveTo(x,0);tc.lineTo(x,h);tc.stroke();tc.lineWidth=1;
  };
  (()=>{
    const tl=$('#tl');let drag=null;
    const pt=e=>{const r=tl.getBoundingClientRect(),k=tl.width/r.width;return {x:(e.clientX-r.left)*k,y:(e.clientY-r.top)*k}};
    const hit=p=>{const i=Math.floor((p.y-state.TL.rh)/state.TL.lh);if(i<0||i>2)return null;const l=LANES[i][0];
      for(let k=sess.clips.length-1;k>=0;k--){const c=sess.clips[k];if(c.lane!==l)continue;const x0=xOf(c.start),x1=xOf(c.start+c.dur);if(p.x>=x0-2&&p.x<=x1+2){const e=6*state.TL.d;return {c,mode:p.x<x0+e?'l':p.x>x1-e?'r':'m'}}}return null};
    tl.addEventListener('pointerdown',e=>{if(e.button)return;const p=pt(e);
      if(p.y<state.TL.rh){seek(tOf(p.x));return}
      const h=hit(p);if(!h){sess.sel=null;showClip();seek(tOf(p.x));return}
      sess.sel=h.c.id;showClip();drag={c:h.c,mode:h.mode,x:p.x,start:h.c.start,off:h.c.off,dur:h.c.dur};tl.setPointerCapture(e.pointerId)});
    tl.addEventListener('pointermove',e=>{const p=pt(e);
      if(!drag){const h=p.y>state.TL.rh?hit(p):null;tl.style.cursor=h?(h.mode==='m'?'grab':'ew-resize'):'pointer';return}
      const dt=tOf(p.x-drag.x),c=drag.c;
      if(drag.mode==='m')c.start=Math.max(0,drag.start+dt);
      else if(drag.mode==='l'){const m=clamp(dt,-drag.off,drag.dur-0.1);c.start=drag.start+m;c.off=drag.off+m;c.dur=drag.dur-m}
      else c.dur=clamp(drag.dur+dt,0.1,c.total-c.off);
      showClip()});
    const end=()=>{if(drag){drag=null;if(T.state==='play')scheduleClips(curPos())}};tl.addEventListener('pointerup',end);tl.addEventListener('pointercancel',end);
    tl.addEventListener('keydown',e=>{const c=clipById(sess.sel);
      if(e.key===' '){e.preventDefault();play()}else if(e.key==='Home'){e.preventDefault();rew()}else if(e.key==='Delete'&&c){delClip(c)}else if((e.key==='m'||e.key==='M')&&c){c.mute=!c.mute;showClip()}
      else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const k=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:0.1);if(c){c.start=Math.max(0,c.start+k);showClip()}else seek(Math.max(0,curPos()+k))}});
  })();
  (()=>{const sel=()=>clipById(sess.sel),re=()=>{if(T.state==='play'||T.state==='rec')scheduleClips(curPos())};
    $('#cbStart').onchange=e=>{const c=sel();if(c){c.start=Math.max(0,+e.target.value||0);showClip();re()}};
    $('#cbOff').onchange=e=>{const c=sel();if(c){c.off=clamp(+e.target.value||0,0,c.total-0.1);c.dur=Math.min(c.dur,c.total-c.off);showClip();re()}};
    $('#cbDur').onchange=e=>{const c=sel();if(c){c.dur=clamp(+e.target.value||0.1,0.1,c.total-c.off);showClip();re()}};
    $('#cbMute').onclick=()=>{const c=sel();if(c){c.mute=!c.mute;showClip();re()}};$('#cbLoop').onclick=()=>{const c=sel();if(c){c.loop=!c.loop;showClip();re()}};
    $('#cbDel').onclick=()=>{const c=sel();if(c)delClip(c)};
    $('#cbMp3').onclick=async()=>{const c=sel();if(!c)return;const sr=Math.min(48000,state.ctx.sampleRate);download(c.lane+'-'+String(c.id).padStart(3,'0')+'.mp3',await mp3Bytes(mixdown([c],sr),sr))};
  })();
}
