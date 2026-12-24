/* @auto-imports */
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { heardClips, mixdown } from './mix.js';
import { mp3Bytes } from './mp3.js';
import { addClip, laneAudible, sess, stopT } from './sequencer.js';
import { say } from './shared.js';
import { showClip } from './timeline.js';
import { parseWav, wavBytes } from './wav.js';
import { zipBytes } from './zip.js';
import { $ } from '../ui/dom.js';
/* @end-auto-imports */
export function download(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(a.href)},2000)}

export const stamp=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return d.getFullYear()+p(d.getMonth()+1)+p(d.getDate())+'-'+p(d.getHours())+p(d.getMinutes())+p(d.getSeconds())}

export function exportFiles(){
  const files=[],lanes={ch1:[],ch2:[],master:[]};
  sess.clips.forEach(c=>{const file=c.lane+'-'+String(c.id).padStart(3,'0')+'.wav';files.push({name:file,bytes:wavBytes(c.ch,c.sr)});
    lanes[c.lane].push({id:c.id,file,start:c.start,off:c.off,dur:c.dur,total:c.total,sr:c.sr,channels:c.ch.length,mute:c.mute,loop:c.loop,inMaster:!!c.inMaster})});
  const json={format:'conflictron-take',version:1,created:new Date(sess.created).toISOString(),tempo:{mode:E('seq.mode')===1?'locked':'free',bpm:E('seq.bpm')},lanes,control:{t0:sess.ctl.t0||0,dur:sess.ctl.dur||0,init:sess.ctl.init,ev:sess.ctl.ev},
    note:'Raw takes of the Conflictron Play Rack. WAV files are 32-bit float. Events: b=param, m=modulation, p=data play/pause, dt=data time, f=[H,root,bassLevel,bassPitch,bassOnset].'};
  files.unshift({name:'session.json',bytes:new TextEncoder().encode(JSON.stringify(json))});return files;
}

/* the folder handle is remembered in IndexedDB so the folder is chosen once */
export const idb=()=>new Promise((res,rej)=>{const r=/* the old name is kept, so the chosen takes folder is still known */indexedDB.open('conflictrack-playrack',1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});

export const idbGet=async k=>{const d=await idb();return new Promise(res=>{const q=d.transaction('h').objectStore('h').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})};

export const idbPut=async(k,v)=>{const d=await idb();return new Promise(res=>{const q=d.transaction('h','readwrite').objectStore('h').put(v,k);q.onsuccess=()=>res();q.onerror=()=>res()})};

export async function takesDir(pick){
  let h=await idbGet('dir').catch(()=>null);
  if(h&&!pick){let p=await h.queryPermission({mode:'readwrite'});if(p!=='granted')p=await h.requestPermission({mode:'readwrite'});if(p==='granted')return h}
  h=await window.showDirectoryPicker({id:'conflictron-takes',mode:'readwrite'});
  if(h.name!=='takes')h=await h.getDirectoryHandle('takes',{create:true});
  await idbPut('dir',h);return h;
}

export async function saveTake(opt){
  if(!sess.clips.length&&!sess.ctl.ev.length){say('Nothing to save yet: record something first.');return null}
  const files=exportFiles(),name='take-'+stamp();
  if(!(opt&&opt.zip)&&window.showDirectoryPicker){
    try{const d=await takesDir(false),t=await d.getDirectoryHandle(name,{create:true});
      for(const f of files){const fh=await t.getFileHandle(f.name,{create:true}),w=await fh.createWritable();await w.write(f.bytes);await w.close()}
      say('Saved '+files.length+' files to '+d.name+'/'+name+'/');return {dir:name,files:files.map(f=>f.name)}}
    catch(e){if(e&&e.name==='AbortError'){say('Save cancelled.');return null}say('Folder not available ('+(e&&e.message||e.name)+'): downloading a zip instead.')}
  }
  download(name+'.zip',zipBytes(files));say('Downloaded '+name+'.zip ('+files.length+' files). Unzip it into takes/.');return {zip:name+'.zip',files:files.map(f=>f.name)};
}

/* ---------- the recording as one MP3: a player under the timeline, and a download ---------- */
const P={sig:null,timer:0,blob:null,url:null,job:null};
const sigOf=list=>list.map(c=>[c.id,c.start,c.off,c.dur,c.total].join(':')).join('|');

async function render(list){
  const sr=Math.min(48000,state.ctx.sampleRate),ch=mixdown(list,sr);return ch?mp3Bytes(ch,sr):null;
}

/* the MP3 of what is heard now, encoded once per change */
export function mp3Of(){
  const list=heardClips(sess.clips,laneAudible),sig=sigOf(list);
  if(sig!==P.sig){P.sig=sig;P.blob=null;P.job=(list.length?render(list):Promise.resolve(null)).then(b=>{if(sig===P.sig){P.blob=b;showPlayer(b)}return b})
    .catch(e=>{P.sig=null;say('Could not make the MP3: '+e.message);return null})}
  return P.job;
}

function showPlayer(b){
  const a=$('#tAudio');if(!a.paused)a.pause();if(P.url)URL.revokeObjectURL(P.url);
  P.url=b?URL.createObjectURL(b):null;if(b)a.src=P.url;else a.removeAttribute('src');a.hidden=!b;
}

/* called after every change of the clips (new take, trim, mute, delete, load) */
export function preview(){clearTimeout(P.timer);
  if(sigOf(heardClips(sess.clips,laneAudible))!==P.sig){const a=$('#tAudio');if(!a.paused)a.pause();a.hidden=true}      // never play an old take
  P.timer=setTimeout(()=>{if(state.ctx)mp3Of()},400)}

export async function saveMp3(){
  if(!sess.clips.length){say('Nothing to download yet: record something first.');return null}
  const b=await mp3Of();if(!b){say('Every clip is muted: nothing to download.');return null}
  const name='conflictron-'+stamp()+'.mp3';download(name,b);say('Downloaded '+name+'.');return name;
}

export async function loadFiles(map){ // map: name -> Uint8Array
  const js=map['session.json'];if(!js)throw new Error('session.json missing');const j=JSON.parse(new TextDecoder().decode(js));if(!['conflictron-take','conflict-rack-take'].includes(j.format))throw new Error('not a take');
  stopT();sess.clips=[];sess.nextId=1;sess.sel=null;
  Object.keys(j.lanes).forEach(l=>j.lanes[l].forEach(c=>{const b=map[c.file];if(!b)return;const w=parseWav(b);const k=addClip(l,w.ch,w.sr,c.start,{off:c.off,dur:c.dur,mute:c.mute,loop:c.loop,inMaster:!!c.inMaster});if(c.id>=sess.nextId)sess.nextId=c.id+1;k.id=c.id}));
  sess.ctl={init:j.control.init,ev:j.control.ev||[],t0:j.control.t0||0,dur:j.control.dur||0};sess.sel=null;showClip();say('Loaded take: '+sess.clips.length+' clips, '+sess.ctl.ev.length+' control events.');
}

export async function loadTake(){
  if(window.showDirectoryPicker){try{
    let d=await takesDir(false).catch(()=>null);if(!d)d=await takesDir(true);
    let t=null;try{await d.getFileHandle('session.json');t=d}catch(e){const names=[];for await(const [n,h] of d.entries())if(h.kind==='directory'&&n.startsWith('take-'))names.push(n);names.sort();if(names.length)t=await d.getDirectoryHandle(names[names.length-1])}
    if(!t){say('No take found in '+d.name+'/ . Record and save one first.');return}
    const map={};for await(const [n,h] of t.entries())if(h.kind==='file')map[n]=new Uint8Array(await (await h.getFile()).arrayBuffer());await loadFiles(map);return}
  catch(e){if(e&&e.name==='AbortError')return;say('Could not read the folder ('+e.message+'). Pick the files instead.')}}
  $('#tFiles').click();
}

/* Runs once, after every module is loaded and the rack is built (see main.js). */
export function initTakes(){
  $('#tMp3').onclick=()=>saveMp3();
  /* the player is heard alone: the rack is frozen while it plays */
  const a=$('#tAudio');
  a.onplay=()=>{if(!state.ctx)return;stopT();if(state.ctx.sinkId&&a.setSinkId)a.setSinkId(state.ctx.sinkId).catch(()=>{});state.ctx.suspend()};
  a.onpause=a.onended=()=>{if(state.ctx)state.ctx.resume()};
  $('#tFiles').onchange=async e=>{const map={};for(const f of e.target.files)map[f.name]=new Uint8Array(await f.arrayBuffer());e.target.value='';try{await loadFiles(map)}catch(x){say('Could not load: '+x.message)}};
}
