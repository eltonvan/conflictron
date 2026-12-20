/* @auto-imports */
import { devs } from '../audio/engine.js';
import { E, L, dev } from '../core/registry.js';
import { state } from '../core/state.js';
/* @end-auto-imports */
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

export function buildDrone(){state.drone={n:[],lfo:state.ctx.createOscillator(),lfoG:state.ctx.createGain(),amp:state.ctx.createGain(),flt:state.ctx.createBiquadFilter()};
  state.drone.flt.type='lowpass';state.drone.flt.Q.value=0.8;state.drone.amp.gain.value=0.7;state.drone.lfo.type='sine';state.drone.lfo.connect(state.drone.lfoG);state.drone.lfoG.connect(state.drone.amp.gain);state.drone.lfo.start();
  for(let i=0;i<4;i++){const g=state.ctx.createGain();g.gain.value=0.25;const os=[0,1].map(j=>{const o=state.ctx.createOscillator();o.type=j?'sawtooth':'triangle';o.frequency.value=55;o.connect(g);o.start();return o});g.connect(state.drone.flt);state.drone.n.push({g,os})}
  state.drone.flt.connect(state.drone.amp);state.drone.amp.connect(devs.drone.in);}

export function chordInt(){return [[0,7,13],[0,7,15],[0,7,17],[0,7,12]][E('drone.chord')|0]}
