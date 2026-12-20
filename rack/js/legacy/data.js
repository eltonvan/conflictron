/* @auto-imports */
import { state } from '../core/state.js';
/* @end-auto-imports */
export const devs={}, fx={};
"use strict";
export const $=(s,r=document)=>r.querySelector(s);
export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
export const SRC=['none','density','darkness','latitude','attention','rate','casualties','lfo1','lfo2','bassLevel','bassPitch','bassOnset','hope','padX','padY'];
export const KINDS=['force','blockade','occupation','small arms','artillery','air','ceasefire','mass violence','assault'];
export const KCOL=['#8aa4c8','#6fb7b0','#b79a6f','#e0a050','#e0605a','#b58be0','#7d8896','#ff3b3b','#d98c5f'];
/* scale object: {root (midi), mode}. Stage 1 keeps mode 'phrygian' until the hope value H morphs it. */
export const MODES={phrygian:[0,1,3,5,7,8,10],aeolian:[0,2,3,5,7,8,10],dorian:[0,2,3,5,7,9,10],mixolydian:[0,2,4,5,7,9,10],lydian:[0,2,4,6,7,9,11]};
export const SCALE={root:36,mode:'phrygian'}; window.SCALE=SCALE;
export const scaleIvs=()=>MODES[SCALE.mode]||MODES.phrygian;

/* ---------- parameter registry ---------- */
export const DEV=[]; export const PD={}; export const base={}; export const mod={}; export const eff={};
export function dev(id,title,color,params,note){DEV.push({id,title,color,params,note});
  params.forEach(p=>{const [k,name,min,max,def,o]=p; const key=id+'.'+k; PD[key]={key,dev:id,name,min,max,def,o:o||{}}; base[key]=def; mod[key]={src:'none',amt:0}; eff[key]=def;});}
export const E=k=>eff[k];
export const L=(o)=>Object.assign({log:true},o||{});
dev('data','DATA IN','#e8a33d',[
 ['speed','speed (data s / s)',1,1200,30,L({unit:'x'})],
 ['start','window start (min)',0,1440,360,{step:1,fmt:v=>hhmm(v)}],
 ['len','window length (min)',5,180,30,{step:1,unit:' min'}],
 ['loop','loop window',0,1,1,{tog:1}],
 ['muteUS','mute US events',0,1,1,{tog:1}],
 ['minSrc','min sources',1,12,1,{step:1}],
 ['maxPer','max events / step',1,8,3,{step:1}],
 ['tier','tier contrast',0,1,0.7,{}],
],'Kinds on/off below. Each event is queued and fires on the next 16th step.');
dev('mod','MODULATION','#c9b458',[
 ['lfo1','LFO 1 rate (Hz)',0.01,2,0.08,L({unit:'Hz'})],
 ['lfo2','LFO 2 rate (Hz)',0.01,4,0.35,L({unit:'Hz'})],
 ['window','feed look-back (min)',2,60,10,{step:1,unit:' min'}],
],'Feeds: density, darkness (negative tone), latitude, attention, rate, 2 LFOs. Pick one under any knob to route it. Amount swings the knob around its set value; the orange tick shows the live value.');
dev('drone','DRONE','#6aa3e8',[
 ['level','level',0,1,0.5],
 ['rootSrc','root follows',0,2,0,{sel:['event latitude','density','fixed']}],
 ['root','root offset (semi)',-12,12,0,{step:1}],
 ['chord','chord',0,3,0,{sel:['root+5th+b2 (dark)','root+5th+m3','root+5th+sus4','power']}],
 ['bright','brightness',0,1,0.35],
 ['detune','detune (cents)',0,40,12,{step:1}],
 ['sub','sub bass',0,1,0.5],
 ['lfoRate','shimmer rate (Hz)',0.02,3,0.15,L({unit:'Hz'})],
 ['lfoDepth','shimmer depth',0,1,0.3],
 ['glide','glide time (s)',0.2,8,3,{unit:' s'}],
],'Continuous bed. Root and brightness follow the data feed.');
dev('pulse','PULSE (BASS DRUM)','#e0605a',[
 ['level','level',0,1,0.8],
 ['bpmMin','tempo min',40,120,54,{step:1}],
 ['bpmMax','tempo max',50,180,96,{step:1}],
 ['follow','tempo follows density',0,1,0.8],
 ['pitch','kick pitch (Hz)',30,70,44,{step:1}],
 ['sweep','kick sweep (Hz)',20,220,95,{step:1}],
 ['decay','kick decay (s)',0.08,0.7,0.22],
 ['click','click',0,1,0.25],
 ['beat3','beat 3 level',0,1,0.6],
 ['ghost','ghost hits',0,1,0.3],
 ['swing','swing',0,0.5,0],
],'Kick on beats 1 and 3 of every bar. Tempo = event density of the day.');
dev('shaker','SHAKER / TICKS','#8fb87a',[
 ['level','level',0,1,0.5],
 ['input','trigger from',0,3,0,{sel:['threat & force events','conflict events','both','steady 16ths']}],
 ['keep','keep fraction',0,1,1],
 ['decay','decay (s)',0.01,0.12,0.03],
 ['hp','brightness (Hz)',2000,9000,5500,{step:50}],
 ['accent','accent',0,1,0.5],
],'Texture layer. Threats, shows of force and coercion events become soft ticks.');
dev('strings','STRINGS (ARMIES)','#c78bd6',[
 ['level','level',0,1,0.5],
 ['simul','simultaneous chance',0,1,0.3],
 ['phrase','phrase length (notes)',3,8,4,{step:1}],
 ['note','note length (steps)',1,4,2,{step:1}],
 ['attack','attack (s)',0.01,0.5,0.06],
 ['bright','brightness',0,1,0.5],
 ['vib','vibrato',0,1,0.5],
 ['shift','register shift (semi)',-12,12,0,{step:1}],
 ['spread','stereo spread',0,1,0.5],
 ['lvlB','double bass level',0,1.5,1],
 ['lvlC','cello level',0,1.5,1],
 ['lvlVa','viola level',0,1.5,1],
 ['lvlVn','violin level',0,1.5,1],
],'Each named side plays a string instrument by what it is: armed forces = double bass, state/government = cello, rebels/militants = viola, civilians/others = violin. Two sides: one asks (rising), the other answers (falling, resolves on the root), or both play at once (mirrored).');
dev('wood','WOODWIND (CASUALTIES)','#d9c25a',[
 ['level','level',0,1,0.12],
 ['cap','max notes per event',4,96,48,{step:1}],
 ['cum','cumulative above (persons)',50,5000,500,{step:1}],
 ['pmin','loudness at 1 person',0.3,1,0.7],
 ['len','staccato length',0.1,0.9,0.35],
 ['accent','accent every 10th',0,1,0.6],
 ['delay','start delay (steps)',0,8,2,{step:1}],
 ['bright','brightness',0,1,0.5],
 ['shift','register shift (semi)',-12,12,0,{step:1}],
 ['leap','leap size by attention',0,1,0.7],
 ['demo','DEMO persons per event',0,200,0,{step:1}],
],'One staccato note per person killed (counts up to the cumulative limit, 500), bassoon to oboe by register. Larger counts are cumulative totals and play a long brass swell instead. Needs casualty counts in data.json (see fetch_gkg_counts.py). The DEMO slider pretends every event has that many, so you can tune the sound without data. Real counts override it.');
dev('weapons','WEAPONS','#e0a050',[
 ['level','level',0,1,0.7],
 ['tune','timpani tune (semi)',-12,12,0,{step:1}],
 ['tdecay','timpani decay (s)',0.2,1.6,0.5],
 ['drum','bass drum with artillery',0,1,0.6],
 ['burst','small-arms burst',1,6,3,{step:1}],
 ['pbright','pizz brightness',0,1,0.6],
 ['mlen','missile length (s)',0.3,3,1],
 ['tom','assault tom (Hz)',60,220,130,{step:1}],
],'Artillery: timpani + bass drum. Small arms: pizzicato burst. Air: falling missile. Assault: tom.');
dev('bass','OCCUPATION / BLOCKADE','#b79a6f',[
 ['level','level',0,1,0.5],
 ['beats','length (beats)',2,16,6,{step:1}],
 ['bright','brightness',0,1,0.3],
 ['attack','attack (s)',0.05,2,0.5],
],'Long low notes: double basses (occupation) and tuba (blockade).');
dev('sev','SEVERITY (BRASS)','#ff6b6b',[
 ['level','level',0,1,0.5],
 ['thresh','article threshold',3,100,20,{step:1}],
 ['beats','length (beats)',2,16,6,{step:1}],
 ['bright','brightness',0,1,0.3],
 ['cluster','cluster',0,2,0,{sel:['0 +1 +6 (tense)','0 +7 (open)','0 +3 +7 (minor)']}],
 ['cumMin','cumulative swell, min (beats)',4,32,8,{step:1}],
 ['cumMax','cumulative swell, max (beats)',4,48,16,{step:1}],
],'Casualty proxy: media attention and the mass-violence code. Counts above the woodwind cumulative limit (500) play one long low swell here instead of per-person notes.');
dev('fx','EFFECTS / MASTER','#8ac4d8',[
 ['revMix','reverb mix',0,1,0.35],
 ['revSize','reverb size (s)',0.5,6,2.5,{unit:' s'}],
 ['unc','uncertainty to reverb',0,1,0.6],
 ['dlyMix','delay mix',0,1,0.15],
 ['dlyTime','delay time (s)',0.1,1,0.375,{unit:' s'}],
 ['dlyFb','delay feedback',0,0.9,0.4],
 ['lp','low-pass (Hz)',500,18000,14000,L({step:10})],
 ['master','master level',0,1,0.8],
],'Weak sources get more reverb (blurred). Strong ones are clear.');

/* ---------- PLAY RACK devices (registered like the data devices, so modulation, presets, UI and the CONTROL lane come for free) ---------- */
export const strip=ch=>[
 ['level','level',0,1.5,0.9],
 ['src','source',0,2,0,{sel:['hardware input','test synth','wav file']}],
 ['map','channel map',0,2,ch===1?0:1,{sel:['L (input 1)','R (input 2)','L+R sum']}],
 ['trim','trim',0.1,10,1,L({unit:'x'})],
 ['gate','noise gate (dB)',-80,-20,-55,{step:1,unit:' dB'}],
 ['pan','pan',-1,1,0],
 ['lp','low-pass (Hz)',200,12000,12000,L({step:10})],
 ['drive','drive',0,1,0],
 ['dly','delay send',0,1,0],
 ['rev','reverb send',0,1,0.15],
];
dev('in1','CH1 · MIC / LINE','#ff9a3c',strip(1),'Input 1 of the interface (left). Raw signal feeds the tracker and the recorder; the knobs here shape only the copy you hear.');
dev('in2','CH2 · INST (BASS)','#ff9a3c',strip(2),'Input 2 of the interface (right, INST). The bass: its level, pitch and onsets are the feeds bassLevel / bassPitch / bassOnset.');
dev('bassPlay','BASS PLAY MIX','#ff9a3c',[
 ['level','level',0,1.5,0.9],
],'Own channel: both strips and the sequencer playback sum here, then go to the master (not through the data voices).');
dev('pad','CLICK PAD','#ff9a3c',[
 ['level','level',0,1.5,0.8],
 ['mode','pad mode',0,2,0,{sel:['notes (scale)','chords (scale)','samples (later)']}],
 ['oct','octave',-2,2,0,{step:1}],
 ['bump','H bump per hit',0,0.2,0.05],
 ['rev','reverb send',0,1,0.3],
 ['x','X: brightness',0,1,0.5],
 ['y','Y: decay',0,1,0.4],
],'4x4 pads, also on the keys 1 2 3 4 / Q W E R / A S D F / Z X C V (bottom-left is the lowest). Notes and chords come from the current scale object, so they follow the root and mode the data and your bass set. Each hit raises H a little. X and Y are also feeds (padX, padY) and are recorded in the CONTROL lane, with the hits.');
dev('keys','MIDI KEYBOARD','#ff9a3c',[
 ['level','level',0,1.5,0.8],
 ['oct','octave',-2,2,0,{step:1}],
 ['vel','click velocity',0.1,1,0.8],
],'Two octaves, played with the mouse or touch, and from a hardware MIDI keyboard (ENABLE MIDI). It uses the pad voice (X / Y of the pad shape it). Hits are recorded in the CONTROL lane.');
dev('play','INPUT / MONITOR','#ff9a3c',[
 ['direct',"I use the interface's Direct Monitor",0,1,1,{tog:1}],
 ['clarity','tracker: clarity needed',0.5,0.99,0.85],
 ['hold','root: hold time (ms)',50,600,150,{step:10,unit:' ms'}],
 ['hyst','root: hysteresis (cents)',50,150,70,{step:5,unit:' c'}],
],'Software monitoring of the hardware input is off while the Direct Monitor box is ticked. Never monitor in both places: you would hear the bass twice, a few ms apart.');
dev('route','PATCH BAY','#ff9a3c',[
 ['c1_own','CH1 > own channel',0,1,1,{tog:1}],['c1_harm','CH1 > harmony',0,1,0,{tog:1}],['c1_hope','CH1 > hope',0,1,0,{tog:1}],['c1_rec','CH1 > recorder',0,1,1,{tog:1}],
 ['c2_own','CH2 > own channel',0,1,1,{tog:1}],['c2_harm','CH2 > harmony',0,1,1,{tog:1}],['c2_hope','CH2 > hope',0,1,1,{tog:1}],['c2_rec','CH2 > recorder',0,1,1,{tog:1}],
 ['m_rec','master > recorder',0,1,0,{tog:1}],['ctl_rec','control > recorder',0,1,1,{tog:1}],
],'Several destinations at once per strip. Own channel: the strip is heard through its FX. Harmony: its stable note becomes the root. Hope: its level raises H. Recorder: armed for the sequencer.');
dev('hope','HOPE & HARMONY','#ff9a3c',[
 ['on','hope on',0,1,1,{tog:1}],
 ['thresh','playing above (level)',0.05,0.9,0.35],
 ['rise','rise time to 1 (s)',2,60,8,L({unit:' s'})],
 ['fall','release time (s)',1,60,8,L({unit:' s'})],
 ['floor','trace that always stays',0,0.5,0.10],
 ['hroot','root follows the bass',0,1,1,{tog:1}],
 ['hmode','mode morphs with H',0,1,1,{tog:1}],
 ['kDrone','drone fade',0,1,0.4],['kPulse','pulse fade',0,1,0.6],['kShaker','shaker fade',0,1,0.5],['kStrings','strings fade',0,1,0.2],
 ['kWeap','weapons fade',0,1,1],['kBass','bass fade',0,1,0.3],['kSev','severity fade',0,1,1],
],'H rises while you play and falls back by itself. Each fade knob is that voice\'s share of H: gain = 1 - H x share x (1 - trace). Fade only; "swap to sample" and "transform" come later (TODO).');
dev('seq','SEQUENCER SETTINGS','#ff9a3c',[
 ['mode','tempo mode',0,1,0,{sel:['free (follows density)','locked']}],
 ['bpm','locked tempo (bpm)',40,180,80,{step:1}],
 ['lockRec','lock tempo while recording',0,1,1,{tog:1}],
 ['count','count-in (beats)',0,8,0,{step:1}],
 ['click','click while playing',0,1,0,{tog:1}],
 ['punch','punch-in / out',0,1,0,{tog:1}],
 ['pin','punch in (s)',0,600,4,{step:0.5,unit:' s'}],
 ['pout','punch out (s)',0,600,12,{step:0.5,unit:' s'}],
 ['loop','loop transport',0,1,0,{tog:1}],
],'Locked tempo is on while recording (box above) so the bar ruler and click stay steady. Free follows the data density, as in the data rack.');

DEV.forEach(d=>{if(/^(in1|in2|bassPlay|pad|keys|play|route|hope|seq)$/.test(d.id))d.play=true});
export const PRESETS={
 'Default':{},
 'Dread':{base:{'pulse.bpmMin':44,'pulse.bpmMax':66,'drone.bright':0.15,'fx.revMix':0.55,'shaker.level':0.2,'drone.level':0.7,'strings.attack':0.3}},
 'March':{base:{'pulse.bpmMin':84,'pulse.bpmMax':120,'pulse.level':1,'shaker.level':0.8,'shaker.input':2,'drone.level':0.3,'pulse.ghost':0.7,'weapons.level':0.9}},
 'Ambient':{base:{'pulse.level':0,'shaker.level':0,'drone.level':0.85,'drone.bright':0.5,'fx.revMix':0.6,'fx.revSize':4.5,'strings.attack':0.4,'sev.level':0.7}},
 'Only drone':{base:{'pulse.level':0,'shaker.level':0,'strings.level':0,'wood.level':0,'weapons.level':0,'bass.level':0,'sev.level':0,'drone.level':0.9}},
 'Fast replay':{base:{'data.speed':300,'data.maxPer':4,'pulse.bpmMin':70,'pulse.bpmMax':110}}
};
export const DEFMOD={'drone.bright':['density',0.6],'strings.bright':['attention',0.4],'shaker.level':['rate',0.35],'fx.revMix':['darkness',0.3],'pulse.sweep':['density',0.2]};

/* ---------- state ---------- */

 export const muted={}; export const kindOn=KINDS.map(()=>true);

/* extension points for the Play Rack module (second script). Defaults leave the data rack exactly as it was. */
export const hooks={hopeScale:()=>1,afterRoot:()=>{},tick:()=>{},draw:()=>{},init:()=>{},bpm:b=>b,seqDraw:null};
export const PLAYIDS=new Set(['in1','in2','bassPlay','pad','keys']); window.HOPE=0;

export function hhmm(v){v=Math.round(v);return String(Math.floor(v/60)%24).padStart(2,'0')+':'+String(v%60).padStart(2,'0')}
export const ui={};

/* ---------- UI ---------- */
export function fmtVal(p,v){const o=p.o; if(o.sel) return ''; if(o.tog) return v?'on':'off'; if(o.fmt) return o.fmt(v);
  const r=p.max-p.min; const d=r>=200?0:r>=20?1:r>=2?2:3; const s=(o.step===1)?v.toFixed(0):v.toFixed(d); return s+(o.unit&&!o.unit.startsWith(' ')?o.unit:'')+(o.unit&&o.unit.startsWith(' ')?o.unit:'');}
export function toN(p,v){return p.o.log?(Math.log(v)-Math.log(p.min))/(Math.log(p.max)-Math.log(p.min)):(v-p.min)/(p.max-p.min)}
export function fromN(p,n){n=clamp(n,0,1);let v=p.o.log?Math.exp(lerp(Math.log(p.min),Math.log(p.max),n)):lerp(p.min,p.max,n);if(p.o.step)v=Math.round(v/p.o.step)*p.o.step;return v}
/* ---------- hardware-style UI: faceplates, knobs, faders, meters ---------- */
export const FACE={data:'#5d4a1f',mod:'#4f4a2a',drone:'#1d3566',pulse:'#561a1d',shaker:'#8a7650',strings:'#5c3822',wood:'#24503a',weapons:'#7a2222',bass:'#472a69',sev:'#16120b',fx:'#1c595d',in1:'#34373d',in2:'#34373d',bassPlay:'#34373d',pad:'#3a3226',keys:'#2f3238',play:'#2d3036',route:'#2d3036',hope:'#3a342c',seq:'#2d3036'};
export const ACC={data:'#f0c15a',mod:'#e5d27a',drone:'#8ec1ff',pulse:'#ff8d84',shaker:'#fff1cf',strings:'#f0b27a',wood:'#8fe0ae',weapons:'#ffb08a',bass:'#c9a3f2',sev:'#ffb347',fx:'#7fe3e8',in1:'#ff9a3c',in2:'#ff9a3c',bassPlay:'#ff9a3c',pad:'#ffb347',keys:'#ffd9a0',play:'#ff9a3c',route:'#ff9a3c',hope:'#ffb86b',seq:'#ff9a3c'};
export const SECT={data:'INPUT',drone:'VOICES',fx:'OUTPUT',play:'AUDIO IN',in1:'STRIPS',pad:'INSTRUMENTS',route:'ROUTING',hope:'HOPE',seq:'SEQUENCER'};
export const A0=-135,A1=135, meters={}, srcEls=[];
export const kpt=(r,a)=>{const t=a*Math.PI/180;return [24+r*Math.sin(t),24-r*Math.cos(t)]};
export function karc(r,a0,a1){if(a1-a0<0.6)return '';const [x0,y0]=kpt(r,a0),[x1,y1]=kpt(r,a1);return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1-a0>180?1:0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`}
export const KTICKS=(()=>{let d='';for(let i=0;i<=10;i++){const a=A0+(A1-A0)*i/10,[x0,y0]=kpt(21.4,a),[x1,y1]=kpt(23.4,a);d+=`M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}`}return d})();
export const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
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
  const cell=document.createElement('div');cell.className='k';const mp=modParts(key,pd);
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
  const cell=document.createElement('div');cell.className='fcol';const mp=modParts(key,pd);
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
export function buildRack(){
  DEV.forEach(d=>{
    const rack=d.play?$('#rackPlay'):$('#rack');
    if(SECT[d.id]){const s=document.createElement('div');s.className='sec';s.textContent=SECT[d.id];rack.appendChild(s)}
    const el=document.createElement('section');el.className='dev';el.id='dev-'+d.id;el.style.setProperty('--face',FACE[d.id]||'#333');el.style.setProperty('--c',ACC[d.id]||d.color);
    const hasLevel=!!PD[d.id+'.level'];
    el.innerHTML=`<div class="dh">${hasLevel?`<button class="pwr on" data-m type="button" aria-pressed="true" aria-label="${esc(d.title)} on (click to mute)" title="on / mute"><i class="led on"></i></button>`:'<span class="led on"></span>'}<b>${d.title}</b><span class="sp"></span>${hasLevel?'<button class="sb" data-s type="button" title="solo">S</button>':''}</div>`;
    if(d.id==='data'){const ch=document.createElement('div');ch.className='chips';
      KINDS.forEach((k,i)=>{const b=document.createElement('button');b.type='button';b.textContent=k;b.className='on';b.style.borderColor=KCOL[i];b.setAttribute('aria-pressed','true');b.onclick=()=>{kindOn[i]=!kindOn[i];b.classList.toggle('on',kindOn[i]);b.setAttribute('aria-pressed',kindOn[i])};ch.appendChild(b)});el.appendChild(ch)}
    const db=document.createElement('div');db.className='db';const cells=document.createElement('div');cells.className='cells';db.appendChild(cells);
    d.params.forEach(p=>{const key=d.id+'.'+p[0],pd=PD[key];let r;
      if(pd.o.sel)r=makeSelect(key,pd);else if(pd.o.tog)r=makeToggle(key,pd);else if(p[0]==='level'&&hasLevel)r=makeFader(key,pd,d.id);else r=makeKnob(key,pd);
      (r.cell.classList.contains('fcol')?db:cells).appendChild(r.cell);ui[key]=r.u;if(r.u.rng)r.u.rng.oninput=()=>{base[key]=fromN(pd,r.u.rng.value/1000);refreshVal(key)}});
    el.appendChild(db);
    if(d.note){const n=document.createElement('div');n.className='dn';n.textContent=d.note;el.appendChild(n)}
    if(hasLevel){const pw=el.querySelector('[data-m]');pw.onclick=()=>{muted[d.id]=!muted[d.id];el.classList.toggle('mute',!!muted[d.id]);pw.classList.toggle('on',!muted[d.id]);pw.firstChild.classList.toggle('on',!muted[d.id]);pw.setAttribute('aria-pressed',!muted[d.id])};
      el.querySelector('[data-s]').onclick=e=>{state.solo=(state.solo===d.id)?null:d.id;document.querySelectorAll('[data-s]').forEach(b=>b.classList.remove('on'));if(state.solo)e.currentTarget.classList.add('on')}}
    addScrews(el);rack.appendChild(el);
  });
  document.querySelectorAll('.toprow .dev,#vid').forEach(addScrews);
  syncUI();
}
export function refreshVal(key){const p=PD[key],u=ui[key];if(u.val)u.val.textContent=fmtVal(p,base[key]);if(u.paint)u.paint()}
export function syncUI(){Object.keys(PD).forEach(key=>{const p=PD[key],u=ui[key];
  if(u.rng)u.rng.value=Math.round(toN(p,base[key])*1000);if(u.sel)u.sel.value=base[key];
  if(u.tog){u.tog.classList.toggle('on',!!base[key]);u.tog.setAttribute('aria-pressed',base[key]?'true':'false')}
  if(u.ms){u.ms.value=mod[key].src;u.ma.value=mod[key].amt/2*100;u.updMod()}
  refreshVal(key)})}

/* ---------- meters with peak hold (one read phase, one write phase per frame) ---------- */
export function updateMeters(now,dt){
  if(!state.ctx)return; const ids=Object.keys(meters),pk=[];
  ids.forEach(id=>{const b=devs[id];if(!b){pk.push(0);return}b.an.getFloatTimeDomainData(b.buf);let p=0;for(let i=0;i<b.buf.length;i++){const a=Math.abs(b.buf[i]);if(a>p)p=a}pk.push(Math.min(1,p*2.2))});
  ids.forEach((id,i)=>{const m=meters[id],v=pk[i];m.v=v>m.v?v:Math.max(v,m.v-dt*1.6);
    if(v>=m.hold){m.hold=v;m.ht=now}else if(now-m.ht>0.9)m.hold=Math.max(m.v,m.hold-dt*0.5);
    if(Math.abs(m.v-m.lv)>0.004){m.lv=m.v;m.fill.style.clipPath=`inset(${((1-m.v)*100).toFixed(1)}% 0 0 0)`}
    if(Math.abs(m.hold-m.lh)>0.004){m.lh=m.hold;m.peak.style.transform=`translateY(${(-m.hold*98).toFixed(1)}px)`}})}

/* ---------- video screen: setSource(name, renderer), renderer(ctx2d, frameState) ---------- */
export const screenDev=(()=>{
  const el=$('#vid'),cv=$('#vidc'),c=cv.getContext('2d'),sel=$('#vidsrc'),btn=$('#vidcol'),W=cv.width,H=cv.height;
  const sources={OFF:null,TEST:testPattern,SCOPE:scopeView};let cur='SCOPE',last=-1,collapsed=false,cleared=false;
  function testPattern(g,f){const bars=['#c8c8c8','#c8c800','#00c8c8','#00c800','#c800c8','#c80000','#0000c8'],bw=W/bars.length;
    bars.forEach((col,i)=>{g.fillStyle=col;g.fillRect(i*bw,0,bw+1,H*0.7)});g.fillStyle='#111';g.fillRect(0,H*0.7,W,H*0.3);
    const x=(f.time*90)%W;g.fillStyle='#ffb347';g.fillRect(x,H*0.7,6,H*0.3);g.fillStyle='#fff';g.font='20px monospace';g.fillText('TEST  '+f.time.toFixed(1)+' s',12,H*0.7+34);
    g.fillStyle='#888';g.font='14px monospace';g.fillText('H '+f.H.toFixed(2)+'  root '+f.scale.root+' '+f.scale.mode+'  events '+f.events.length,12,H*0.7+60)}
  function scopeView(g,f){g.fillStyle='#04090a';g.fillRect(0,0,W,H);g.strokeStyle='#0f2a2c';g.lineWidth=1;g.beginPath();for(let i=1;i<8;i++){g.moveTo(i*W/8,0);g.lineTo(i*W/8,H)}for(let i=1;i<4;i++){g.moveTo(0,i*H/4);g.lineTo(W,i*H/4)}g.stroke();
    g.strokeStyle='#7fe3e8';g.lineWidth=2;g.shadowColor='#3fd0d8';g.shadowBlur=8;g.beginPath();
    if(state.ctx&&fx.an){fx.an.getFloatTimeDomainData(fx.sbuf);for(let i=0;i<fx.sbuf.length;i++){const x=i/fx.sbuf.length*W,y=H/2-fx.sbuf[i]*H*0.45;i?g.lineTo(x,y):g.moveTo(x,y)}}else{g.moveTo(0,H/2);g.lineTo(W,H/2)}
    g.stroke();g.shadowBlur=0}
  const names=['OFF','TEST','SCOPE','MAP','VIDEO','CAMERA'],later=new Set(['MAP','VIDEO','CAMERA']);
  names.forEach(n=>{const o=document.createElement('option');o.value=n;o.textContent=later.has(n)?n+' (later)':n;o.disabled=later.has(n);sel.appendChild(o)});sel.value=cur;
  sel.onchange=()=>api.setSource(sel.value);
  btn.onclick=()=>{collapsed=!collapsed;el.classList.toggle('collapsed',collapsed);btn.setAttribute('aria-expanded',!collapsed);btn.textContent=collapsed?'+':'–'};
  const api={canvas:cv,
    setSource(name,renderer){if(renderer)sources[name]=renderer;if(!(name in sources))return false;cur=name;cleared=false;
      if(![...sel.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=name;o.textContent=name;sel.appendChild(o)}sel.value=name;return true},
    captureStream(fps=30){return cv.captureStream(fps)}, get source(){return cur}, get collapsed(){return collapsed}, sources:()=>Object.keys(sources),
    tick(now){ /* 30 fps cap; nothing runs while collapsed or the tab is hidden */
      if(collapsed||document.hidden||!el.offsetParent||now-last<1/30)return;last=now;const r=sources[cur];
      if(!r){if(!cleared){c.fillStyle='#000';c.fillRect(0,0,W,H);cleared=true}return}
      c.save();r(c,{time:now,events:dots.map(d=>({lat:d.lat,lon:d.lon,kind:d.kind,age:now-d.born})),H:window.HOPE||0,scale:SCALE,feeds:state.srcVal});c.restore()}};
  return api;
})();

/* ---------- sequencer column (visual shell; lanes become live with the sequencer stage) ---------- */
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
export function applyPreset(name){const pr=PRESETS[name]; Object.keys(PD).forEach(k=>{base[k]=PD[k].def;mod[k]={src:'none',amt:0}});
  Object.entries(DEFMOD).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});
  if(pr.base)Object.assign(base,pr.base); if(pr.mod)Object.entries(pr.mod).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});
  syncUI(); jumpTo(base['data.start']); buildIR();}
export function buildPresets(){const el=$('#presets');Object.keys(PRESETS).forEach(n=>{const b=document.createElement('button');b.textContent=n;b.onclick=()=>applyPreset(n);el.appendChild(b)});
  const s=document.createElement('button');s.textContent='save A';s.onclick=()=>{try{localStorage.setItem('rackA',JSON.stringify({base,mod}))}catch(e){}};
  const l=document.createElement('button');l.textContent='load A';l.onclick=()=>{try{const o=JSON.parse(localStorage.getItem('rackA')||'null');if(o){Object.assign(base,o.base);Object.assign(mod,o.mod);syncUI();buildIR()}}catch(e){}};
  el.append(s,l);
  const sg=$('#srcs');['density','darkness','latitude','attention','rate','casualties','lfo1','lfo2'].forEach(n=>{const d=document.createElement('div');d.className='src';d.innerHTML=n+'<div><i data-src="'+n+'"></i></div>';sg.appendChild(d)});}

/* ---------- data feeds ---------- */
export function bsearch(arr,t){let lo=0,hi=arr.length;while(lo<hi){const m=(lo+hi)>>1;if(arr[m][0]<t)lo=m+1;else hi=m}return lo}
export function jumpTo(t){state.dataT=t;state.endT=t+E('data.len')||t+30;state.ci=bsearch(state.DATA.core,state.dataT);state.ti=bsearch(state.DATA.ticks,state.dataT);state.pendC=[];state.pendT=[]}
export function computeEff(){Object.keys(PD).forEach(key=>{const p=PD[key],m=mod[key];
  if(p.o.sel||p.o.tog||m.src==='none'||!m.amt){eff[key]=base[key];return}
  const n=toN(p,base[key])+m.amt*((state.srcVal[m.src]||0)-0.5);eff[key]=fromN({...p,o:{...p.o,step:0}},n)})}
export function updateSources(now){
  if(!state.DATA)return; const w=E('mod.window'); const a=bsearch(state.DATA.core,state.dataT-w),b=bsearch(state.DATA.core,state.dataT);
  let n=0,sl=0,st=0,sa=0,sw=0,sc=0; for(let i=a;i<b;i++){const e=state.DATA.core[i]; if(e[14]&&base['data.muteUS'])continue; n++; sl+=e[1]*e[4];sw+=e[4];st+=e[6];sa+=Math.log1p(e[4]);sc+=e[17]||0}
  state.srcVal.casualties=clamp(Math.log1p(sc)/Math.log(1000),0,1);
  const mi=clamp(Math.floor(state.dataT),0,1439); state.srcVal.density=clamp(state.DATA.dens[mi],0,1);
  state.srcVal.rate=clamp(n/(w*3),0,1);
  if(n){state.srcVal.latitude=clamp((sl/sw+60)/130,0,1);state.srcVal.darkness=clamp(-(st/n)/8,0,1);state.srcVal.attention=clamp((sa/n)/Math.log(60),0,1)}
  state.srcVal.lfo1=0.5+0.5*Math.sin(2*Math.PI*E('mod.lfo1')*now);state.srcVal.lfo2=0.5+0.5*Math.sin(2*Math.PI*E('mod.lfo2')*now);
}

/* ---------- audio graph ---------- */
export function mkBus(id,color){const g=state.ctx.createGain(),an=state.ctx.createAnalyser();an.fftSize=256;let o=g;
  if(id==='wood'){/* soft limiter: compressor, then a tanh soft clip that can never exceed 1.0 */
    const c=state.ctx.createDynamicsCompressor();c.threshold.value=-16;c.knee.value=12;c.ratio.value=12;c.attack.value=0.003;c.release.value=0.12;
    const sh=state.ctx.createWaveShaper(),cv=new Float32Array(2049),k=1.6;for(let i=0;i<cv.length;i++){const x=i/1024-1;cv[i]=Math.tanh(k*x)/Math.tanh(k)}sh.curve=cv;g.connect(c);c.connect(sh);o=sh}
  o.connect(an);o.connect(fx.mix);devs[id]={in:g,out:o,an,buf:new Float32Array(256)};}
export function buildIR(){if(!state.ctx||!fx.conv)return;const len=Math.floor(state.ctx.sampleRate*E('fx.revSize')),ir=state.ctx.createBuffer(2,len,state.ctx.sampleRate);
  for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,3.2)}fx.conv.buffer=ir}
export function initAudio(){
  state.ctx=new (window.AudioContext||window.webkitAudioContext)();
  fx.mix=state.ctx.createGain(); fx.revIn=state.ctx.createGain(); fx.conv=state.ctx.createConvolver(); fx.revG=state.ctx.createGain();
  fx.dly=state.ctx.createDelay(1.2); fx.dfb=state.ctx.createGain(); fx.dg=state.ctx.createGain();
  fx.lp=state.ctx.createBiquadFilter(); fx.lp.type='lowpass'; fx.comp=state.ctx.createDynamicsCompressor(); fx.master=state.ctx.createGain(); fx.an=state.ctx.createAnalyser(); fx.an.fftSize=1024; fx.sbuf=new Float32Array(1024);
  fx.mix.connect(fx.lp); fx.revIn.connect(fx.conv); fx.conv.connect(fx.revG); fx.revG.connect(fx.lp);
  fx.mix.connect(fx.dly); fx.dly.connect(fx.dfb); fx.dfb.connect(fx.dly); fx.dly.connect(fx.dg); fx.dg.connect(fx.lp);
  fx.mix.connect(fx.revIn); /* base send of everything */
  fx.lp.connect(fx.comp); fx.comp.connect(fx.master); fx.master.connect(fx.an); fx.master.connect(state.ctx.destination);
  ['drone','pulse','shaker','strings','wood','weapons','bass','sev'].forEach(id=>mkBus(id));
  const nb=state.ctx.createBuffer(1,state.ctx.sampleRate,state.ctx.sampleRate),nd=nb.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;state.noiseBuf=nb;
  buildIR(); buildDrone(); state.nextT=state.ctx.currentTime+0.1; state.stepIdx=0; hooks.init();
}

export function buildDrone(){state.drone={n:[],lfo:state.ctx.createOscillator(),lfoG:state.ctx.createGain(),amp:state.ctx.createGain(),flt:state.ctx.createBiquadFilter()};
  state.drone.flt.type='lowpass';state.drone.flt.Q.value=0.8;state.drone.amp.gain.value=0.7;state.drone.lfo.type='sine';state.drone.lfo.connect(state.drone.lfoG);state.drone.lfoG.connect(state.drone.amp.gain);state.drone.lfo.start();
  for(let i=0;i<4;i++){const g=state.ctx.createGain();g.gain.value=0.25;const os=[0,1].map(j=>{const o=state.ctx.createOscillator();o.type=j?'sawtooth':'triangle';o.frequency.value=55;o.connect(g);o.start();return o});g.connect(state.drone.flt);state.drone.n.push({g,os})}
  state.drone.flt.connect(state.drone.amp);state.drone.amp.connect(devs.drone.in);}
export const mtof=m=>440*Math.pow(2,(m-69)/12);
export function chordInt(){return [[0,7,13],[0,7,15],[0,7,17],[0,7,12]][E('drone.chord')|0]}
export function controlTick(){
  const now=state.ctx.currentTime, T=0.06;
  // drone
  const ci_=chordInt(); const root=state.rootMidi; const det=E('drone.detune');
  const ints=[ci_[0],ci_[1],ci_[2],-12]; const lv=[0.28,0.22,0.16,E('drone.sub')*0.5];
  state.drone.n.forEach((n,i)=>{const f=mtof(root+ints[i]);n.os[0].frequency.setTargetAtTime(f,now,E('drone.glide')/3);n.os[1].frequency.setTargetAtTime(f,now,E('drone.glide')/3);
    n.os[0].detune.setTargetAtTime(-det,now,0.1);n.os[1].detune.setTargetAtTime(det,now,0.1);n.g.gain.setTargetAtTime(lv[i],now,0.2)});
  state.drone.flt.frequency.setTargetAtTime(120*Math.pow(2,E('drone.bright')*5),now,0.15);
  state.drone.lfo.frequency.setTargetAtTime(E('drone.lfoRate'),now,0.1);state.drone.lfoG.gain.setTargetAtTime(E('drone.lfoDepth')*0.35,now,0.1);
  // buses
  const anySolo=state.solo!==null;
  Object.keys(devs).forEach(id=>{const grp=PLAYIDS.has(id),on=!muted[id]&&(!anySolo||state.solo===id||(grp&&!PLAYIDS.has(state.solo)));devs[id].in.gain.setTargetAtTime(on?E(id+'.level')*hooks.hopeScale(id):0,now,T)});
  // fx
  fx.revG.gain.setTargetAtTime(E('fx.revMix')*1.2,now,T);fx.dg.gain.setTargetAtTime(E('fx.dlyMix'),now,T);fx.dfb.gain.value=E('fx.dlyFb');fx.dly.delayTime.setTargetAtTime(E('fx.dlyTime'),now,0.1);
  fx.lp.frequency.setTargetAtTime(E('fx.lp'),now,T);fx.master.gain.setTargetAtTime(E('fx.master'),now,T);
}
export function pickScale(x,lo,hi){const s=scaleList(lo,hi);return s[Math.round(clamp(x,0,1)*(s.length-1))]}
export const lat01=l=>clamp((l+60)/130,0,1);
export function out(devId,t,dur,pan,wet){const g=state.ctx.createGain(),p=state.ctx.createStereoPanner();p.pan.value=clamp(pan,-1,1);g.connect(p);p.connect(devs[devId].in);
  const s=state.ctx.createGain();s.gain.value=wet*hooks.hopeScale(devId);p.connect(s);s.connect(fx.revIn);
  setTimeout(()=>{try{g.disconnect();p.disconnect();s.disconnect()}catch(e){}},Math.max(0,(t-state.ctx.currentTime+dur+0.6)*1000));return g}
export function env(g,t,a,dur,pk,rel){const h=Math.max(t+a,t+dur-rel);g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.setValueAtTime(pk,h);g.gain.exponentialRampToValueAtTime(0.0001,h+rel)}
export function osc(type,f,t,dur,dest,det){const o=state.ctx.createOscillator();o.type=type;o.frequency.value=f;if(det)o.detune.value=det;o.connect(dest);o.start(t);o.stop(t+dur+0.2);return o}
export function noise(t,dur,dest){const s=state.ctx.createBufferSource();s.buffer=state.noiseBuf;s.loop=true;s.connect(dest);s.start(t,Math.random());s.stop(t+dur+0.05);return s}
export function filt(type,f,q,dest){const x=state.ctx.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q||0.7;x.connect(dest);return x}
export function kick(t,v){const f0=E('pulse.pitch'),sw=E('pulse.sweep'),d=E('pulse.decay');const g=out('pulse',t,d,0,0.05);const o=state.ctx.createOscillator();o.frequency.setValueAtTime(f0+sw,t);o.frequency.exponentialRampToValueAtTime(f0,t+0.06);
  const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+d);o.connect(e);e.connect(g);o.start(t);o.stop(t+d+0.05);
  if(E('pulse.click')>0.01){const c=state.ctx.createGain();c.gain.setValueAtTime(v*0.4*E('pulse.click'),t);c.gain.exponentialRampToValueAtTime(0.001,t+0.015);noise(t,0.02,filt('bandpass',2500,1,c));c.connect(g)}}
export function shaker(t,v){const d=E('shaker.decay');const g=out('shaker',t,d,(Math.random()-0.5)*0.6,0.1);const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);noise(t,d,filt('highpass',E('shaker.hp'),0.8,e))}
export function tomHit(t,f,dec,v,pan,wet){const g=out('weapons',t,dec,pan,wet);const o=state.ctx.createOscillator();o.frequency.setValueAtTime(f*1.5,t);o.frequency.exponentialRampToValueAtTime(f,t+0.05);const e=state.ctx.createGain();e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(0.001,t+dec);o.connect(e);e.connect(g);o.start(t);o.stop(t+dec+0.05)}
export const STR=[{lo:28,hi:52,cut:380,vib:0.0025,l:'lvlB',n:'double bass'},{lo:36,hi:64,cut:750,vib:0.004,l:'lvlC',n:'cello'},{lo:48,hi:76,cut:1200,vib:0.005,l:'lvlVa',n:'viola'},{lo:55,hi:91,cut:1900,vib:0.006,l:'lvlVn',n:'violin'}];
export function hash(x){x=Math.imul(x^(x>>>15),2246822507);x=Math.imul(x^(x>>>13),3266489909);return((x^(x>>>16))>>>0)/4294967296}
export function scaleList(lo,hi){const pc=((SCALE.root%12)+12)%12,iv=scaleIvs(),s=[];for(let m=lo;m<=hi;m++)if(iv.includes(((m-pc)%12+12)%12))s.push(m);return s}
export function bow(cls,t,midi,dur,amp,pan,wet){const S=STR[cls];const g=out('strings',t,dur,pan,wet);const e=state.ctx.createGain();env(e,t,Math.min(E('strings.attack'),dur*0.5),dur,amp*0.45*E('strings.'+S.l),Math.min(0.12,dur*0.4));
  const f=filt('lowpass',S.cut*Math.pow(2,(E('strings.bright')-0.5)*3),0.7,e);e.connect(g);const fr=mtof(midi),vib=E('strings.vib');
  [-6,6].forEach(d=>{const o=osc('sawtooth',fr,t,dur,f,d);if(vib>0.01){const l=state.ctx.createOscillator(),lg=state.ctx.createGain();l.frequency.value=5.2;lg.gain.value=fr*S.vib*vib;l.connect(lg);lg.connect(o.frequency);l.start(t);l.stop(t+dur+0.2)}})}
export function playPhrase(cls,t0,idx,sc,amp,pan,wet){const nd=(E('strings.note')|0)*60/state.curBpm/4;idx.forEach((i,k)=>bow(cls,t0+k*nd,sc[i],nd*0.95,amp*(k===0?1:0.85),pan,wet))}
export function stringPhrases(e,t,amp,pan,wet,seed){
  const lat=e[1],a1=e[10],a2=e[11],s1=e[15],s2=e[16]; if(s1<0&&s2<0)return '';
  const len=E('strings.phrase')|0,nd=(E('strings.note')|0)*60/state.curBpm/4,sp=E('strings.spread')*0.7,rp=((SCALE.root%12)+12)%12,sh=E('strings.shift')|0;
  const mk=(cls,al)=>{const sc=scaleList(STR[cls].lo+sh,STR[cls].hi+sh);return{cls,sc,start:Math.round(lat01(al!=null?al:lat)*(sc.length-1))}};
  const rel=[0];for(let k=1;k<len;k++){const r=hash(seed+k*977);rel.push(rel[k-1]+1+(r<0.4?1:0)+(r>0.9?1:0))};
  const shape=(P,sign)=>rel.map(r=>clamp(P.start+sign*r,0,P.sc.length-1));
  const answer=(P)=>{const a=shape(P,1).reverse();const last=a[a.length-1];let best=last,bd=99;P.sc.forEach((m,i)=>{if(((m%12)+12)%12===rp&&Math.abs(i-last)<bd){bd=Math.abs(i-last);best=i}});a[a.length-1]=best;return a};
  const A=s1>=0?mk(s1,a1):null;let c2=s2;if(A&&s2>=0&&s2===s1)c2=s1<3?s1+1:2;const B=s2>=0?mk(c2,a2):null;   // same family on both sides: the second side moves up one instrument
  if(A&&B){
    if(hash(seed+7)<E('strings.simul')){playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);playPhrase(B.cls,t,shape(B,-1),B.sc,amp,pan+sp,wet);return STR[A.cls].n+' + '+STR[B.cls].n+' together (mirrored)'}
    playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);playPhrase(B.cls,t+len*nd,answer(B),B.sc,amp,pan+sp,wet);return STR[A.cls].n+' asks, '+STR[B.cls].n+' answers'}
  if(A){playPhrase(A.cls,t,shape(A,1),A.sc,amp,pan-sp,wet);return STR[A.cls].n+' (alone)'}
  playPhrase(B.cls,t,answer(B),B.sc,amp,pan+sp,wet);return STR[B.cls].n+' (alone)'}

export function wood(t,midi,dur,amp,pan,wet){const g=out('wood',t,dur,pan,wet);const e=state.ctx.createGain(),d=Math.max(0.05,dur);e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(amp*1.6,t+0.008);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);
  const f=mtof(midi),br=E('wood.bright'),cf=midi<52?520:midi<66?950:1500;
  osc('sawtooth',f,t,d,filt('bandpass',cf*Math.pow(2,br-0.5),1.4,e));osc('triangle',f,t,d,filt('lowpass',Math.min(7000,f*(3+br*5)),0.7,e))}
export function woodwinds(e,t,amp,pan,wet,seed){
  const lat=e[1],kind=e[3],art=e[4],tone=e[6];let N=e[17]|0;const real=N>0;if(real&&N>E('wood.cum'))return '';if(!N)N=E('wood.demo')|0;if(!N||E('wood.level')<=0)return '';amp*=lerp(E('wood.pmin'),1,clamp(Math.log(N)/Math.log(E('wood.cum')),0,1));
  const cap=E('wood.cap')|0,n=Math.min(N,cap),per=N/n;state.wwTimes=state.wwTimes.filter(x=>x>state.ctx.currentTime);if(state.wwTimes.length>260)return 'woodwind: skipped (too many pending notes)';
  const dark=clamp(-tone/8,0,1),r=clamp(0.65*lat01(lat)+0.35*(1-dark),0,1),sh=E('wood.shift')|0,sc=scaleList(34+sh,93+sh);let i=Math.round(r*(sc.length-1)),dir=tone<0?-1:1;
  const leapMax=1+Math.round(Math.min(1,Math.log1p(art)/Math.log(100))*2*E('wood.leap')),rate=[1,1,0.5,2,1,1,1,1,1][kind],sd=60/state.curBpm/4/rate,t0=t+E('wood.delay')*60/state.curBpm/4;
  for(let k=0;k<n;k++){if(hash(seed+k*131)<0.3)dir=-dir;i+=dir*(1+Math.floor(hash(seed+k*17+5)*leapMax));
    if(i<0){i=-i;dir=1}if(i>sc.length-1){i=2*(sc.length-1)-i;dir=-1}i=clamp(i,0,sc.length-1);
    const tt=t0+k*sd;wood(tt,sc[i],sd*E('wood.len'),amp*(((k+1)%10===0)?1+E('wood.accent'):1),pan,wet);state.wwTimes.push(tt)}
  return 'woodwind: '+(real?'':'DEMO ')+N+' persons -> '+n+' notes'+(per>1.01?' (x'+per.toFixed(0)+' each)':'')}
export function pizz(t,midi,amp,pan,wet){const g=out('weapons',t,0.5,pan,wet);const e=state.ctx.createGain();e.gain.setValueAtTime(amp*0.5,t);e.gain.exponentialRampToValueAtTime(0.001,t+0.35);
  const f=filt('lowpass',600*Math.pow(2,E('weapons.pbright')*4),0.8,e);e.connect(g);osc('sawtooth',mtof(midi),t,0.4,f)}
export function missile(t,amp,pan,wet){const d=E('weapons.mlen');const g=out('weapons',t,d,pan,wet);const e=state.ctx.createGain();e.gain.setValueAtTime(0.0001,t);e.gain.linearRampToValueAtTime(amp*0.35,t+0.05);e.gain.exponentialRampToValueAtTime(0.001,t+d);e.connect(g);
  const o=state.ctx.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(2200,t);o.frequency.exponentialRampToValueAtTime(180,t+d);const f=filt('lowpass',3000,1,e);o.connect(f);o.start(t);o.stop(t+d+0.1);
  const bp=filt('bandpass',3000,2,e);bp.frequency.setValueAtTime(5000,t);bp.frequency.exponentialRampToValueAtTime(400,t+d);noise(t,d,bp)}
export function bassNote(t,midi,amp,pan,wet,kind){const dur=E('bass.beats')*60/state.curBpm,br=E('bass.bright');const g=out('bass',t,dur,pan*0.4,wet);const e=state.ctx.createGain();env(e,t,E('bass.attack'),dur,amp*0.55,0.6);const f=filt('lowpass',150*Math.pow(2,br*4),0.8,e);e.connect(g);
  osc(kind===1?'sawtooth':'triangle',mtof(midi),t,dur,f,0);osc('sine',mtof(midi-12),t,dur,f,0)}
export function swell(t,midi,amp,pan,count){const lo=E('sev.cumMin'),hi=Math.max(lo,E('sev.cumMax')),cum=E('wood.cum'),x=clamp(Math.log(count/cum)/Math.log(CUM_MAX/cum),0,1),beats=lo+(hi-lo)*x,dur=beats*60/state.curBpm;
  const o=out('sev',t,dur,pan*0.5,0.5),e=state.ctx.createGain();env(e,t,dur*0.4,dur,amp*0.5,Math.min(2.5,dur*0.3));const top=200*Math.pow(2,E('sev.bright')*4),f=filt('lowpass',60,0.7,e);
  f.frequency.setValueAtTime(60,t);f.frequency.exponentialRampToValueAtTime(top,t+dur*0.45);f.frequency.exponentialRampToValueAtTime(90,t+dur);e.connect(o);
  [[0,1,6],[0,7],[0,3,7]][E('sev.cluster')|0].forEach(i=>osc('sawtooth',mtof(midi+i),t,dur,f,(Math.random()-0.5)*14));return beats}
export function brass(t,midi,amp,pan,g_){const dur=E('sev.beats')*60/state.curBpm*(0.5+g_),br=E('sev.bright');const o=out('sev',t,dur,pan*0.5,0.4);const e=state.ctx.createGain();env(e,t,0.5,dur,amp*0.4,0.8);const f=filt('lowpass',200*Math.pow(2,br*4),0.7,e);e.connect(o);
  const set=[[0,1,6],[0,7],[0,3,7]][E('sev.cluster')|0];set.forEach(i=>osc('sawtooth',mtof(midi+i),t,dur,f,(Math.random()-0.5)*14))}

/* ---------- event firing ---------- */
export const TW=[1,0.6,0.3];  export const CUM_MAX=10000; /* largest count kept by pack_data.py */
export function fireEvent(e,t){
  const [tm,lat,lon,kind,art,src,tone,tier,h1,h2,a1,a2,geo,pl]=e,seed=Math.floor(tm*1000)+kind*7919;
  const conf=Math.min(1,Math.log1p(src)/Math.log1p(15))*(geo>=3?1:0.6); const amp=lerp(1,TW[tier],E('data.tier'))*(0.25+0.75*conf);
  const wet=0.08+E('fx.unc')*0.6*(1-conf); const pan=clamp(lon/180,-1,1); const parts=[];
  if(E('strings.level')>0){const p=stringPhrases(e,t,amp,pan,wet,seed);if(p)parts.push(p)}
  switch(kind){
   case 4: tomHit(t,mtof(state.rootMidi+12+(E('weapons.tune')|0)),E('weapons.tdecay'),amp*0.9,pan,wet);kick(t,E('weapons.drum')*amp);parts.push('timpani + bass drum');break;
   case 5: missile(t,amp,pan,wet);parts.push('missile');break;
   case 3: for(let j=0;j<E('weapons.burst');j++)pizz(t+j*(60/state.curBpm/4),pickScale(lat01(lat),72,96),amp*(1-j*0.12),pan,wet);parts.push('small-arms burst');break;
   case 8: tomHit(t,E('weapons.tom'),0.2,amp*0.7,pan,wet);parts.push('tom');break;
   case 2: bassNote(t,state.rootMidi-12+(tone<0?0:3),amp,pan,wet,0);parts.push('double bass');break;
   case 1: bassNote(t,state.rootMidi-12,amp,pan,wet,1);parts.push('tuba');break;
   case 7: tomHit(t,60,0.6,amp,pan,wet);kick(t,amp);parts.push('mass violence: big drum');break;
   default: tomHit(t,90,0.3,amp*0.6,pan,wet);parts.push('tom (force)');}
  const killed=e[17]|0;
  if(killed>E('wood.cum')&&E('sev.level')>0){const b=swell(t,state.rootMidi-12,amp,pan,killed);parts.push('cumulative total '+killed+' -> brass swell '+b.toFixed(1)+' beats')}
  else if(kind===7||art>=E('sev.thresh')){brass(t,state.rootMidi-12,amp,pan,Math.min(1,Math.log1p(art)/Math.log1p(100)));parts.push('severity ('+art+' articles)')}
  {const w=woodwinds(e,t,amp,pan,wet,seed);if(w)parts.push(w)}
  state.vis.push({t,lat,lon,kind});state.visLog.push({t,txt:`<b>${hhmm(tm)}</b> ${state.DATA.places[pl]||''} · ${KINDS[kind]} → ${parts.join(' + ')}`});
}
export function stepFire(idx,t){
  const sub=idx%16,bpm=state.curBpm;
  if(sub===0)kick(t,1.0); else if(sub===8)kick(t,E('pulse.beat3')); else if(sub===14&&Math.random()<E('pulse.ghost')*(bpm>70?1:0.4))kick(t,0.3);
  // events
  let list=state.pendC.filter(e=>kindOn[e[3]]&&e[5]>=E('data.minSrc')&&!(e[14]&&E('data.muteUS')));state.pendC=[];
  list.sort((a,b)=>b[4]-a[4]);list=list.slice(0,E('data.maxPer'));list.forEach(e=>fireEvent(e,t));
  // shaker
  const inp=E('shaker.input')|0;let hit=0;
  if(inp===0||inp===2)hit+=state.pendT.filter(e=>!(e[4]&&E('data.muteUS'))).length; if(inp===1||inp===2)hit+=list.length; if(inp===3)hit=1; state.pendT=[];
  if(hit&&Math.random()<E('shaker.keep')){shaker(t,E('shaker.level')>0?(sub%4===0?1:0.55)*(0.4+0.6*E('shaker.accent')*(sub%4===0?1:0.4))*Math.min(1,0.4+hit*0.15):0)}
}
export function schedule(){
  if(!state.running)return; const look=state.ctx.currentTime+0.14;
  while(state.nextT<look){
    const dens=state.srcVal.density,f=E('pulse.follow');state.curBpm=hooks.bpm(lerp(E('pulse.bpmMin'),E('pulse.bpmMax'),dens*f+(1-f)*0.5));
    const sd=60/state.curBpm/4, sw=(state.stepIdx%2)?E('pulse.swing')*sd:0; if(state.playing)stepFire(state.stepIdx,state.nextT+sw); else if(state.stepIdx%16===0)kick(state.nextT,0);
    state.nextT+=sd;state.stepIdx++;}
}

export function loop(ts){
  requestAnimationFrame(loop); if(!state.DATA)return; const now=ts/1000,dt=Math.min(0.1,now-state.lastWall);state.lastWall=now;
  if(state.running&&state.playing){
    state.dataT+=dt*E('data.speed')/60;
    if(state.dataT>=state.endT){if(E('data.loop'))jumpTo(E('data.start')); else {state.dataT=state.endT;state.playing=false;$('#play').textContent='PLAY'}}
    while(state.ci<state.DATA.core.length&&state.DATA.core[state.ci][0]<=state.dataT){state.pendC.push(state.DATA.core[state.ci]);state.ci++}
    while(state.ti<state.DATA.ticks.length&&state.DATA.ticks[state.ti][0]<=state.dataT){state.pendT.push(state.DATA.ticks[state.ti]);state.ti++}
    if(state.pendC.length>40)state.pendC=state.pendC.slice(-40); if(state.pendT.length>60)state.pendT=state.pendT.slice(-60);
  }
  hooks.tick(now,dt); updateSources(now); computeEff(); if(state.running&&state.ctx.state==='running'&&now-state.lastCtl>0.05){state.lastCtl=now;
    // drone root
    const rs=E('drone.rootSrc')|0;let r=state.rootMidi;if(rs===0)r=31+Math.round(state.srcVal.latitude*10);else if(rs===1)r=31+Math.round(state.srcVal.density*10);else r=36;
    state.rootMidi=r+(E('drone.root')|0);hooks.afterRoot();SCALE.root=state.rootMidi;controlTick();}
  draw(now);
}

/* ---------- drawing ---------- */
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

/* ---------- start ---------- */
export async function boot(){
  buildRack();buildPresets();applyPresetNoAudio();
  ['data.start','data.len'].forEach(k=>ui[k].rng.addEventListener('change',()=>{if(state.DATA)jumpTo(base['data.start'])}));
  ui['fx.revSize'].rng.addEventListener('change',buildIR);
  try{const r=await fetch('data.json');const j=await r.json();const sorted=[...j.density].sort((a,b)=>a-b),p90=sorted[Math.floor(sorted.length*0.9)]||1;
    state.DATA={core:j.core,ticks:j.ticks,places:j.places,dens:j.density.map(x=>x/p90),tone:j.tone};
    $('#status').textContent=`${state.DATA.core.length} events + ${state.DATA.ticks.length} texture events loaded. Press POWER ON.`;$('#status').style.color='var(--ok)';jumpTo(E('data.start'))}
  catch(e){$('#status').textContent='data failed to load';$('#status').style.color='var(--bad)'}
  requestAnimationFrame(loop);
}
export function applyPresetNoAudio(){Object.entries(DEFMOD).forEach(([k,[s,a]])=>mod[k]={src:s,amt:a});syncUI()}
$('#power').onclick=async()=>{if(!state.DATA)return;try{if(!state.ctx)initAudio();await state.ctx.resume();state.running=true;$('#power').textContent='POWER OFF';$('#power').classList.add('on');$('#play').disabled=false;
  $('#power').onclick=async()=>{if(state.ctx.state==='running'){await state.ctx.suspend();state.running=false;$('#power').textContent='POWER ON';$('#power').classList.remove('on')}else{await state.ctx.resume();state.running=true;state.nextT=state.ctx.currentTime+0.1;$('#power').textContent='POWER OFF';$('#power').classList.add('on')}};
  }catch(e){$('#status').textContent='audio could not start: '+e.message}};
$('#play').onclick=()=>{state.playing=!state.playing;$('#play').textContent=state.playing?'PAUSE':'PLAY'};
setInterval(()=>{if(state.running&&state.ctx&&state.ctx.state==='running')schedule()},25);
/* test / debug access (the tests and tests/baseline.js use only this object) */
boot();
