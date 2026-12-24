/* @auto-imports */
import { devs } from '../audio/engine.js';
import { SCALE } from '../audio/scale.js';
import { hooks } from '../core/hooks.js';
import { toN } from '../core/params.js';
import { E, PD, base, ui } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp, esc } from '../core/util.js';
import { mtofP, noteName, scaleNotes } from './notes.js';
import { T, curPos, sess } from './sequencer.js';
import { A, RP, say } from './shared.js';
import { HOPEFUL, PATCHES, SYNTH_PATCH, keysVoice } from './sounds.js';
import { synthAllOff, synthBend, synthMod, synthOff, synthPress, synthSustain } from './synth.js';
import { fireChange } from '../ui/controls.js';
import { $, dh } from '../ui/dom.js';
import { glide } from '../ui/glide.js';
import { warPlay } from './war.js';
import { WAR } from './war-bank.js';
import { warHit } from './war-ui.js';
/* @end-auto-imports */
// test log of notes played by pad / keys / replay
export const PADKEYS=['1','2','3','4','q','w','e','r','a','s','d','f','z','x','c','v'];

// rows top to bottom
export const padIndex=k=>{const r=PADKEYS.indexOf(k);return r<0?-1:(3-Math.floor(r/4))*4+(r%4)};

export const HITS=[];

export function voice(bus,midi,vel,t){
  const x=E('pad.x'),y=E('pad.y'),dec=0.15+y*2.4,f=mtofP(midi),B=devs[bus];if(!B)return;
  const g=state.ctx.createGain(),lp=state.ctx.createBiquadFilter(),o1=state.ctx.createOscillator(),o2=state.ctx.createOscillator(),g2=state.ctx.createGain(),send=state.ctx.createGain();
  o1.type='triangle';o1.frequency.value=f;o2.type='sine';o2.frequency.value=f*2;g2.gain.value=0.35;o2.connect(g2);g2.connect(lp);o1.connect(lp);
  lp.type='lowpass';lp.frequency.value=Math.min(state.ctx.sampleRate*0.45,Math.max(200,250*Math.pow(2,x*6)+f));lp.Q.value=0.8;lp.connect(g);
  g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(0.5*vel,t+0.004);g.gain.exponentialRampToValueAtTime(0.0001,t+dec);
  g.connect(B.in);send.gain.value=E('pad.rev')*0.8;g.connect(send);send.connect(B.send);
  o1.start(t);o2.start(t);o1.stop(t+dec+0.05);o2.stop(t+dec+0.05);
  setTimeout(()=>{try{g.disconnect();send.disconnect()}catch(e){}},(dec+0.5)*1000);
}

export function bumpH(a){if(E('hope.on')>0&&a>0){state.H=Math.min(1,state.H+a);state.hopeLast=performance.now()/1000}}

export function noteOn(midi,vel,src,opt){
  if(vel<=0){if(src==='keys')synthOff(midi);else if(src==='war'){warPlay(midi,0);logNote(midi,0,src,opt)}return true}                            // a recorded note-off (CONTROL lane)
  if(!state.ctx||!A.built||state.ctx.state!=='running'){say('Press POWER ON first.');return false}
  if(src==='war')warPlay(midi,vel,state.ctx.currentTime+0.01);else if(src==='keys')keysVoice(midi,vel,state.ctx.currentTime+0.005);else voice('pad',midi,vel,state.ctx.currentTime+0.005);
  HITS.push({src,midi,vel,t:state.ctx.currentTime,replay:!!(opt&&opt.replay)});if(HITS.length>300)HITS.shift();
  logNote(midi,vel,src,opt);
  return true;
}
/* into the CONTROL lane, while recording */
export function logNote(midi,vel,src,opt){if(!(opt&&opt.replay)&&state.ctx&&T.recOn&&sess.ctl.rec)sess.ctl.ev.push({t:curPos(),n:[midi,+vel.toFixed(2),src],d:state.dataT})}

export function padHit(i,fromKey){
  const el=PADS[i];el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),170);
  const mode=E('pad.mode')|0;if(mode===2){warHit(i,E('war.vel'));return}
  const src=mode===3?'keys':'pad',ns=padNotes(i);let n=0;ns.forEach(m=>{if(noteOn(m,0.8,src))n++});if(n&&!RP.on)bumpH(E('pad.bump'));
}
/* a pad is pressed and held: repeats in time with the music if asked to, until padUp */
export const PADHOLD=new Map(),REPS=[0,2,4,6,8];
export function padDown(i,fromKey){
  padUp(i);const n=padNotes(i),mode=E('pad.mode')|0;padHit(i,fromKey);const h={mode,n,tm:0};PADHOLD.set(i,h);
  const again=()=>{const r=REPS[E('pad.rep')|0];h.tm=setTimeout(()=>{if(E('pad.rep')>0&&!(mode===2&&WAR[i].loop)){letGo(h);padHit(i,fromKey)}again()},r?60000/state.curBpm/r:120)};again();
}
const letGo=h=>{if(h.mode===3)h.n.forEach(m=>{synthOff(m);logNote(m,0,'keys')})};
export function padUp(i){const h=PADHOLD.get(i);if(!h)return;PADHOLD.delete(i);clearTimeout(h.tm);letGo(h)}
/* what the XY pad moves besides pad.x / pad.y: [effect for X, effect for Y] of the sound the pads play */
export const XYFX=[null,['fxCut','fxReso'],['fxPitch','fxEcho'],['fxChop','fxRing'],['fxSpace','fxCrush']];
export const padBus=()=>['pad','pad','war','keys'][E('pad.mode')|0];

export const PADS=[];

/* the buttons follow the parameter (presets, CONTROL-lane replay and the select in the cells can change it too) */
export function paintPatch(){const v=base['keys.patch']|0;document.querySelectorAll('.kpatch button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.p===v))}
export function buildInstruments(){
  const pd=dh('pad'),box=document.createElement('div');box.className='pads';
  const grid=document.createElement('div');grid.className='pgrid';grid.setAttribute('role','group');grid.setAttribute('aria-label','Click pad, 4 by 4');
  for(let r=3;r>=0;r--)for(let c=0;c<4;c++){const i=r*4+c,b=document.createElement('button');b.type='button';b.className='pad';b.dataset.i=i;
    b.innerHTML=`<b data-n>--</b><small>${PADKEYS[(3-r)*4+c].toUpperCase()}</small>`;b.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!e.repeat)padHit(i)}};PADS[i]=b;grid.appendChild(b)}
  glide(grid,'.pad',{press:b=>padDown(+b.dataset.i),release:b=>padUp(+b.dataset.i),mode:()=>1});
  const xy=document.createElement('div');xy.className='xy';xy.tabIndex=0;xy.setAttribute('role','group');xy.setAttribute('aria-label','XY pad: X brightness, Y decay (arrow keys move it)');
  xy.innerHTML='<i></i><span class="ly">Y decay</span><span class="lx">X bright</span>';
  const dot=xy.querySelector('i'),setXY=(x,y)=>{setN2('pad.x',x);setN2('pad.y',y);const f=XYFX[E('pad.xy')|0];if(!f)return;const id=padBus();
    if(f[0]==='fxCut'&&!base[id+'.fxFilt']){const u=ui[id+'.fxFilt'];u.sel.value=1;u.sel.dispatchEvent(new Event('change'))}
    [[f[0],x],[f[1],y]].forEach(([k,n])=>{const u=ui[id+'.'+k];u.rng.value=Math.round(n*1000);u.rng.dispatchEvent(new Event('input'))})};
  const mv=e=>{const r=xy.getBoundingClientRect();setXY(clamp((e.clientX-r.left)/r.width,0,1),clamp(1-(e.clientY-r.top)/r.height,0,1))};
  let dr=false;xy.onpointerdown=e=>{dr=true;xy.setPointerCapture(e.pointerId);mv(e)};xy.onpointermove=e=>{if(dr)mv(e)};xy.onpointerup=xy.onpointercancel=()=>{dr=false;fireChange('pad.x');fireChange('pad.y')};
  xy.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(d){e.preventDefault();setXY(clamp(base['pad.x']+d[0]*0.05,0,1),clamp(base['pad.y']+d[1]*0.05,0,1))}};
  box.append(grid,xy);pd.querySelector('.dh').after(box);box._dot=dot;PADS.box=box;PADS.dot=dot;
  // keyboard
  const kd=dh('keys'),kb=document.createElement('div');kb.className='kb';kb.setAttribute('role','group');kb.setAttribute('aria-label','Keyboard, three octaves. Drag to play several keys');
  const WH=[0,2,4,5,7,9,11],BL={1:0,3:1,6:3,8:4,10:5};     // semitone -> white index it follows
  const keys=[];for(let m=0;m<=36;m++){const pc=m%12,black=[1,3,6,8,10].includes(pc);
    const b=document.createElement('button');b.type='button';b.className=black?'b':'w';b.dataset.m=m;b.setAttribute('aria-label','key '+noteName(KEY0+m));keys.push(b);
    if(!black){b.innerHTML=pc===0?'C'+(Math.floor((KEY0+m)/12)-1):''}}
  const whites=keys.filter(k=>k.className==='w');whites.forEach(k=>kb.appendChild(k));
  keys.filter(k=>k.className==='b').forEach(k=>{const m=+k.dataset.m,wi=whites.findIndex(w=>+w.dataset.m===m-1);k.style.left=((wi+1)/whites.length*100)+'%';kb.appendChild(k)});
  KEYS.el=keys;
  glide(kb,'button',{press:b=>{b.classList.add('down');keyHit(KEY0+(+b.dataset.m),E('keys.vel'))},release:b=>{b.classList.remove('down');keyRelease(KEY0+(+b.dataset.m))},mode:()=>E('keys.drag')|0});
  keys.forEach(b=>{b.onkeydown=e=>{if(e.key==='Enter'&&!e.repeat){e.preventDefault();keyHit(KEY0+(+b.dataset.m),E('keys.vel'))}};b.onkeyup=e=>{if(e.key==='Enter')keyRelease(KEY0+(+b.dataset.m))}});
  ui['keys.patch'].row.style.display='none';                                       // the buttons above the keys choose the sound
  const row=document.createElement('div');row.className='pr-row';row.innerHTML='<i id="pr-midiled" class="midiled" title="MIDI signal: grey = no device, amber = device connected, green flash = a message arrived" aria-hidden="true"></i><button id="pr-midi" type="button">ENABLE MIDI</button><select id="pr-midisel" aria-label="MIDI input device" hidden></select><span class="pr-vel" title="velocity of the last note" aria-hidden="true"><i id="pr-midivel"></i></span><span id="pr-midistat" class="pr-stat" role="status">Optional: play it from a hardware MIDI keyboard (note-on only; voices decay on their own).</span>';
  const pr=document.createElement('div');pr.className='pr-row kpatch';pr.setAttribute('role','group');pr.setAttribute('aria-label','Keyboard sound');
  pr.innerHTML='<span>SOUND</span>'+PATCHES.map((n,i)=>`${i===HOPEFUL||i===SYNTH_PATCH?'<span class="kp-sep" aria-hidden="true">|</span>':''}<button type="button" data-p="${i}" class="${i===SYNTH_PATCH?'syn':i>=HOPEFUL?'conf':''}" aria-pressed="${i===0}">${n.toUpperCase()}</button>`).join('');
  pr.onclick=e=>{const b=e.target.closest('button[data-p]');if(!b)return;const u=ui['keys.patch'];u.sel.value=b.dataset.p;u.sel.dispatchEvent(new Event('change'));u.sel.dispatchEvent(new Event('input'));paintPatch()};
  kd.querySelector('.dh').after(row,pr,kb);$('#pr-midi').onclick=enableMidi;
}

export const KEYS={el:[]},KEY0=36;                                                // the lowest on-screen key is C2
/* keys.chord: the notes one key plays (semitones), and which notes each held key started */
export const CHORDS=[[0],[0,12],[0,7],[0,3,7],[0,4,7],[0,5,7],[0,1,6],[0,7,14]],DOWN=new Map();

/* a key (or MIDI note) goes up: ends held synth notes, and is recorded in the CONTROL lane so a replay lets go too */
export function keyRelease(midi){
  const ns=DOWN.get(midi)||[midi+12*(E('keys.oct')|0)];DOWN.delete(midi);
  ns.forEach(m=>{synthOff(m);logNote(m,0,'keys')});
}
export function keyHit(midi,vel,fromMidi){
  const m=midi+12*(E('keys.oct')|0),ns=CHORDS[E('keys.chord')|0].map(i=>m+i);if(DOWN.has(midi))keyRelease(midi);DOWN.set(midi,ns);const el=KEYS.el[midi-KEY0];if(el){el.classList.add('on');setTimeout(()=>el.classList.remove('on'),180)}
  ns.forEach(n=>noteOn(n,vel,'keys'));
}

export function setN2(key,v){const u=ui[key];u.rng.value=Math.round(toN(PD[key],v)*1000);u.rng.dispatchEvent(new Event('input'))}

/* one incoming MIDI message. Chrome only lets audio start after a click on the page, so a note that arrives
   before POWER ON starts the engine by itself when the page has had a click before, and otherwise says so on the status line. */
export let powering=false,ledT=0;
export function midiFlash(d){
  const leds=[$('#pr-midiled'),$('#hd-midiled')].filter(Boolean);if(!leds.length)return;const s=d[0];if(s===0xF8||s===0xFE)return;        // clock and active sensing are not played signal
  leds.forEach(l=>l.classList.add('hit'));clearTimeout(ledT);ledT=setTimeout(()=>leds.forEach(l=>l.classList.remove('hit')),140);
  if((s&0xF0)===0x90&&d[2]>0){const v=$('#pr-midivel');if(v){v.style.transition='none';v.style.width=(d[2]/127*100)+'%';void v.offsetWidth;v.style.transition='width .9s ease-out';v.style.width='0%'}}
}
export function midiLed(n){[$('#pr-midiled'),$('#hd-midiled')].forEach(l=>{if(l)l.dataset.state=n?'ready':'off'})}
export function midiIn(d,name,st){
  midiFlash(d);const [s,n,v]=d,k=s&0xF0;
  if(k===0x80||(k===0x90&&v===0)){keyRelease(n);return}                           // note off
  if(k===0xB0){if(n===64)synthSustain(v>=64);else if(n===1)synthMod(v/127);else if(n===123||n===120)synthAllOff();return}
  if(k===0xE0){synthBend(n,v);return}                                               // pitch bend (two 7-bit bytes)
  if(k===0xD0){synthPress(n/127);return}                                            // channel aftertouch
  if(k!==0x90||v<=0)return;
  const lbl=`${name}: ${noteName(n)} vel ${v}`;
  if(state.ctx&&state.ctx.state==='running'&&A.built){st.textContent=lbl;st.className='pr-stat';keyHit(n,v/127,true);return}
  if(navigator.userActivation&&navigator.userActivation.hasBeenActive){
    if(!powering){powering=true;$('#power').click();setTimeout(()=>{powering=false;keyHit(n,v/127,true)},400)}
    st.textContent=lbl+' (starting the audio engine)';st.className='pr-stat';return}
  st.textContent=lbl+': received, but the audio engine is off. Click POWER ON at the top, then play.';st.className='pr-warn';
}
export const LSMIDI='conflictrack.midi.input',LSMIDI_ON='conflictrack.midi.on';
export const lsGet=k=>{try{return localStorage.getItem(k)||''}catch(e){return ''}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
/* connects by itself when the keyboard was enabled before (or the browser already granted MIDI), so no click is needed on a later visit */
export async function autoMidi(){
  if(!navigator.requestMIDIAccess)return;
  let granted=false;try{granted=(await navigator.permissions.query({name:'midi'})).state==='granted'}catch(e){}
  if(granted||lsGet(LSMIDI_ON)==='1')enableMidi();
}
export async function enableMidi(){
  const st=$('#pr-midistat');
  if(!navigator.requestMIDIAccess){st.textContent='This browser has no Web MIDI (use Chrome or Edge).';st.className='pr-warn';return}
  try{state.midiAcc=await navigator.requestMIDIAccess();const sel=$('#pr-midisel');
    const fill=()=>{const ins=[...state.midiAcc.inputs.values()];const keep=sel.value||ins.find(i=>i.name===lsGet(LSMIDI))?.id||'';sel.innerHTML='<option value="">all MIDI inputs</option>'+ins.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('');sel.value=ins.some(i=>i.id===keep)?keep:'';sel.hidden=!ins.length;midiLed(ins.length);
      st.textContent=ins.length?ins.map(i=>i.name).join(', ')+' connected. Play your keyboard.':'No MIDI input found: plug the keyboard in (it appears here by itself).';st.className='pr-stat';ins.forEach(i=>{i.onmidimessage=e=>{if(sel.value&&sel.value!==i.id)return;midiIn(e.data,i.name,st)}})};
    state.midiAcc.onstatechange=fill;fill();
    sel.onchange=()=>{const i=state.midiAcc.inputs.get(sel.value);lsSet(LSMIDI,i?i.name:'')};
    lsSet(LSMIDI_ON,'1');
  }catch(e){st.textContent='MIDI access refused: '+(e&&e.message||e.name);st.className='pr-warn'}
}

/* pad keys win over the other single-key shortcuts on the Play tab */

export function padNotes(i){
  const mode=E('pad.mode')|0;if(mode===2)return [];
  const base=SCALE.root+24+12*(E('pad.oct')|0),sn=scaleNotes(base,24);
  return mode!==1?[sn[i]]:[sn[i],sn[i+2],sn[i+4]];
}

/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initPads(){
  buildInstruments();autoMidi();
  document.addEventListener('keydown',e=>{
    if(state.tab!=='play'||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;const t=e.target,tag=t&&t.tagName;
    if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||(t&&t.isContentEditable))return;
    const i=padIndex(e.key.toLowerCase());if(i<0)return;e.preventDefault();e.stopImmediatePropagation();padDown(i,true);
  },true);
  document.addEventListener('keyup',e=>{const i=padIndex((e.key||'').toLowerCase());if(i>=0)padUp(i)},true);
  addEventListener('blur',()=>[...PADHOLD.keys()].forEach(padUp));
  hooks.padDraw=()=>{
    if(state.tab!=='play')return;paintPatch();
    const ns=[0,1].map(()=>0);const mode=E('pad.mode')|0;let lab=mode+'|'+SCALE.root+'|'+SCALE.mode+'|'+E('pad.oct');
    if(lab!==state.padLabel){state.padLabel=lab;for(let i=0;i<16;i++){const n=padNotes(i),el=PADS[i],w=mode===2;if(w)el.dataset.w=i;else{delete el.dataset.w;el.removeAttribute('aria-pressed')}el.classList.toggle('warp',w);el.querySelector('[data-n]').textContent=w?WAR[i].n:n.length>1?noteName(n[0])+'+':noteName(n[0]);
      el.title=w?WAR[i].n.toLowerCase():n.map(noteName).join(' ');}}
    const xl='xy'+E('pad.xy');if(xl!==state.xyLabel){state.xyLabel=xl;const t=[['X brightness','Y decay'],['X cutoff','Y resonance'],['X pitch','Y echo'],['X chop','Y ring mod'],['X space','Y crush']][E('pad.xy')|0];PADS.box.querySelector('.lx').textContent=t[0];PADS.box.querySelector('.ly').textContent=t[1]}
    PADS.dot.style.left=(base['pad.x']*100)+'%';PADS.dot.style.top=((1-base['pad.y'])*100)+'%';
  };
}
