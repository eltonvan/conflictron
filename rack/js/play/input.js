/* @auto-imports */
import { base } from '../core/registry.js';
import { state } from '../core/state.js';
import { A, ST, stat } from './shared.js';
import { $ } from '../ui/dom.js';
import { syncUI } from '../ui/rack-builder.js';
/* @end-auto-imports */
/* choices saved under the project's old name move to the new one, once */
try{['playrack.device','playrack.output','midi.input','midi.on'].forEach(k=>{const v=localStorage.getItem('conflictrack.'+k);if(v!==null&&localStorage.getItem('conflictron.'+k)===null)localStorage.setItem('conflictron.'+k,v)})}catch(e){}
export const LS='conflictron.playrack.device';

export async function refreshDevices(){
  const sel=$('#pr-dev');if(!sel||!navigator.mediaDevices||!navigator.mediaDevices.enumerateDevices)return;
  let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput')}catch(e){}
  let saved=null;try{saved=JSON.parse(localStorage.getItem(LS)||'null')}catch(e){}
  const cur=sel.value;sel.innerHTML='';
  list.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('audio input '+(i+1));sel.appendChild(o)});
  if(!list.length){const o=document.createElement('option');o.value='';o.textContent='(no audio inputs found)';sel.appendChild(o)}
  let pick=list.find(d=>d.deviceId&&d.deviceId===cur)||(saved&&(list.find(d=>d.deviceId===saved.id)||list.find(d=>saved.label&&d.label===saved.label)))||list.find(d=>/umc|u-?phoria|behringer/i.test(d.label))||list[0];
  if(pick)sel.value=pick.deviceId;
  refreshOutputs();
}

/* output: AudioContext.setSinkId (Chrome / Edge 110+); '' = the system default */
export const LSO='conflictron.playrack.output';

export async function refreshOutputs(){
  const so=$('#pr-out');if(!so)return;const can=!!(window.AudioContext&&AudioContext.prototype.setSinkId);
  let list=[];try{list=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audiooutput'&&d.deviceId!=='default'&&d.deviceId!=='communications')}catch(e){}
  let saved='';try{saved=localStorage.getItem(LSO)||''}catch(e){}const cur=so.value||saved;so.innerHTML='';
  const d0=document.createElement('option');d0.value='';d0.textContent='system default';so.appendChild(d0);
  list.forEach((d,i)=>{const o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('audio output '+(i+1));so.appendChild(o)});
  so.value=list.some(d=>d.deviceId===cur)?cur:'';so.disabled=!can;so.title=can?'Where the whole rack plays':'This browser cannot choose an output (use Chrome or Edge); the system default is used.';
}

export async function applyOutput(){
  const so=$('#pr-out');if(!so||!state.ctx||!state.ctx.setSinkId)return;
  try{await state.ctx.setSinkId(so.value||'');try{localStorage.setItem(LSO,so.value)}catch(e){}stat('Output: '+(so.value?so.options[so.selectedIndex].textContent:'system default')+'.')}
  catch(e){stat('Could not switch the output: '+(e&&e.message||e),true)}
}

export function stopHW(){if(A.stream){A.stream.getTracks().forEach(t=>t.stop());A.stream=null}if(A.split){try{A.split.disconnect()}catch(e){}A.split=null}}

export async function enableHW(){
  if(!state.ctx||!A.ready){stat('Press POWER ON first: the audio engine has to be running.',true);return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){stat('This browser has no audio capture (needs https or localhost).',true);return}
  stopHW();const id=$('#pr-dev').value,audio={echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:{ideal:2},latency:{ideal:0.01}};if(id)audio.deviceId={exact:id};
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio});A.stream=stream;const tr=stream.getAudioTracks()[0],set=tr.getSettings?tr.getSettings():{};
    A.nch=set.channelCount||2;A.hwLabel=tr.label||'input';const src=state.ctx.createMediaStreamSource(stream);A.split=state.ctx.createChannelSplitter(2);src.connect(A.split);
    [1,2].forEach(n=>{A.split.connect(ST[n].mapL,0);A.split.connect(ST[n].mapR,1)});
    try{localStorage.setItem(LS,JSON.stringify({id:tr.getSettings().deviceId||id,label:tr.label}))}catch(e){}
    await refreshDevices();
    if(A.nch<2){base['in1.map']=0;base['in2.map']=0;syncUI();stat('Input on: '+A.hwLabel+' (mono device: both strips read input 1; CH2 needs a 2-channel interface).',true)}
    else stat('Input on: '+A.hwLabel+', '+A.nch+' channels. CH1 = left, CH2 = right (INST 2).');
  }catch(e){stat('Could not open the input: '+(e&&e.name||'error')+(e&&e.message?' ('+e.message+')':''),true)}
}

export function loadWav(S,file){
  if(!state.ctx)return;file.arrayBuffer().then(ab=>state.ctx.decodeAudioData(ab)).then(buf=>{
    if(S.wavSrc){try{S.wavSrc.stop()}catch(e){}}const s=state.ctx.createBufferSource();s.buffer=buf;s.loop=true;s.connect(S.wavOut);s.start();S.wavSrc=s;
    base[S.id+'.src']=2;syncUI();stat(S.id.toUpperCase()+': loaded '+file.name+' ('+buf.duration.toFixed(1)+' s, looping)')}).catch(e=>stat('Could not read that file as audio: '+e.message,true));
}
