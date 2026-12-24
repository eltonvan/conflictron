/* @auto-imports */
import { DEV, L, dev } from '../core/registry.js';
/* @end-auto-imports */
/* the MIDI keyboard is first on the Play tab */
dev('keys','MIDI KEYBOARD','#ff9a3c',[
 ['level','level',0,1.5,0.8],
 ['oct','octave',-2,2,0,{step:1}],
 ['vel','click velocity',0.1,1,0.8],
 ['patch','sound',0,10,0,{sel:['tone','bird','waves','rain','chimes','army','dread','drums','brass','woods','synth']}],
 ['drag','dragging the mouse',0,2,1,{sel:['one key only','slide over the keys','hold every key touched']}],
 ['chord','each key plays',0,7,0,{sel:['one note','octave','fifth','minor chord','major chord','sus4 chord','dread (0 +1 +6)','wide (0 +7 +14)']}],
 ['bleed','keys bleed when it gets dark',0,1,1,{tog:1}],
],'Three octaves, for mouse, touch and a hardware MIDI keyboard (ENABLE MIDI). Press and drag to run over the keys, or let every touched key keep sounding until you let go (best with SYNTH). The effects below work on every sound except SYNTH, which has its own.');

/* the keyboard synthesizer, next to the keyboard (play/synth.js) */
dev('synth','SYNTH','#ff9a3c',[
 ['level','level',0,1.5,0.8],
 ['wave1','osc 1 wave',0,3,2,{sel:['sine','triangle','saw','square']}],
 ['wave2','osc 2 wave',0,3,2,{sel:['sine','triangle','saw','square']}],
 ['oct2','osc 2 octave',-2,2,0,{step:1}],
 ['det2','osc 2 detune (cents)',-50,50,7,{step:1}],
 ['mix2','osc 2 level',0,1,0.5],
 ['sub','sub osc (-1 oct)',0,1,0],
 ['noise','noise',0,1,0],
 ['ftype','filter',0,2,0,{sel:['low-pass','high-pass','band-pass']}],
 ['cutoff','cutoff (Hz)',40,12000,1800,L({unit:'Hz'})],
 ['reso','resonance',0.1,18,1.2,L()],
 ['envAmt','filter env (oct)',-4,6,2],
 ['track','key tracking',0,1,0.5],
 ['fD','filter env decay (s)',0.02,3,0.4,L({unit:'s'})],
 ['A','attack (s)',0.002,3,0.01,L({unit:'s'})],
 ['D','decay (s)',0.01,3,0.3,L({unit:'s'})],
 ['S','sustain',0,1,0.7],
 ['R','release (s)',0.02,5,0.4,L({unit:'s'})],
 ['lfoRate','LFO rate (Hz)',0.05,20,5,L({unit:'Hz'})],
 ['lfoDepth','LFO depth (mod wheel adds)',0,1,0],
 ['lfoTarget','LFO to',0,2,0,{sel:['pitch (vibrato)','filter (wah)','amp (tremolo)']}],
 ['mode','voices',0,1,0,{sel:['poly (16)','mono + glide']}],
 ['glide','glide (s)',0,1,0],
 ['bendRange','pitch bend (semitones)',0,12,2,{step:1}],
 ['drive','drive',0,1,0],
 ['rev','reverb send',0,1,0.3],
 ['dly','delay send',0,1,0.15],
],'Two oscillators, sub and noise through a filter with its own envelope, then the amp envelope. Poly or mono with glide. The keyboard plays it when its sound is SYNTH (note-off, sustain pedal, pitch bend, mod wheel = more LFO, aftertouch = cutoff all work from a hardware keyboard). The quick sounds above set all knobs.');

/* the army sounds (play/war.js) */
dev('war','ARMY SOUNDS','#d9c07a',[
 ['level','level',0,1.5,0.8],
 ['size','size (light to heavy)',0,1,0.5],
 ['dist','distance',0,1,0.15],
 ['tune','tune (semi)',-24,24,0,{step:1}],
 ['speed','speed (loops, bursts)',0.3,2.5,1,L({unit:'x'})],
 ['spread','stereo spread',0,1,0.6],
 ['vel','force',0.1,1,0.9],
],'All synthesised, no recordings, not linked to the data. The upper row plays once, the lower row runs until you press it again. Distance makes a sound dull, quiet and roomy. The click pads can play this bank too (pad mode "army sounds").');

dev('pad','CLICK PAD','#ff9a3c',[
 ['level','level',0,1.5,0.8],
 ['mode','pads play',0,3,0,{sel:['notes (scale)','chords (scale)','army sounds','the keyboard sound']}],
 ['rep','while held, repeat',0,4,0,{sel:['off','1/8','1/16','1/16 triplets','1/32']}],
 ['xy','XY pad moves',0,4,0,{sel:['tone: brightness, decay','filter: cutoff, resonance','pitch, echo','chop, ring mod','space, crush']}],
 ['oct','octave',-2,2,0,{step:1}],
 ['bump','H bump per hit',0,0.2,0.05],
 ['rev','reverb send',0,1,0.3],
 ['x','X: brightness',0,1,0.5],
 ['y','Y: decay',0,1,0.4],
],'Click, drag across the pads, or use the keys 1 2 3 4 / Q W E R / A S D F / Z X C V. Notes and chords follow the scale of the data and your bass, and raise H a little (army sounds do not). The XY pad moves two effects of whatever the pads play; X and Y are also feeds (padX, padY).');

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



dev('play','INPUT / MONITOR','#ff9a3c',[
 ['direct',"I use the interface's Direct Monitor",0,1,1,{tog:1}],
 ['clarity','tracker: clarity needed',0.5,0.99,0.85],
 ['hold','root: hold time (ms)',50,600,150,{step:10,unit:' ms'}],
 ['hyst','root: hysteresis (cents)',50,150,70,{step:5,unit:' c'}],
],'Software monitoring of the hardware input is off while the Direct Monitor box is ticked. Never monitor in both places: you would hear the bass twice, a few ms apart.');

dev('route','PATCH BAY','#ff9a3c',[
 ['c1_own','CH1 > own channel',0,1,1,{tog:1}],['c1_harm','CH1 > harmony',0,1,0,{tog:1}],['c1_hope','CH1 > hope',0,1,0,{tog:1}],['c1_rec','CH1 > recorder',0,1,1,{tog:1}],
 ['c2_own','CH2 > own channel',0,1,1,{tog:1}],['c2_harm','CH2 > harmony',0,1,1,{tog:1}],['c2_hope','CH2 > hope',0,1,1,{tog:1}],['c2_rec','CH2 > recorder',0,1,1,{tog:1}],
 ['m_rec','master > recorder',0,1,1,{tog:1}],['ctl_rec','control > recorder',0,1,1,{tog:1}],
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

DEV.forEach(d=>{if(/^(in1|in2|bassPlay|pad|keys|war|synth|play|route|hope|seq)$/.test(d.id))d.play=true});

export const PLAYIDS=new Set(['in1','in2','bassPlay','pad','keys','synth','war']);
