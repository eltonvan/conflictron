/* HEAR: plays a short phrase of one sound right now, with its own settings and effects, so a knob can be judged
   without waiting for an event of the data. The drone is always on, so it is played alone for a moment instead. */
import { mtof, pickScale } from '../audio/scale.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { bassNote } from './bass.js';
import { kick } from './pulse.js';
import { brass } from './severity.js';
import { shaker } from './shaker.js';
import { bow } from './strings.js';
import { missile, pizz, tomHit } from './weapons.js';
import { wood } from './woodwind.js';

let back = 0;
export const PHRASE = {
  drone() { if (!back) { const was = state.solo; state.solo = 'drone'; back = setTimeout(() => { back = 0; if (state.solo === 'drone') state.solo = was; }, 2500); } },
  pulse(t, b) { [0, 1, 2, 3].forEach(i => kick(t + i * b, i % 2 ? E('pulse.beat3') : 1)); },
  shaker(t, b) { for (let i = 0; i < 12; i++) shaker(t + i * b / 4, i % 4 ? 0.5 : 1); },
  strings(t, b) { [0, 1, 2, 3].forEach(c => bow(c, t + c * b * 0.75, pickScale(0.25 + c * 0.1, [36, 48, 57, 67][c], [48, 60, 69, 79][c]), 1.1, 0.9, (c - 1.5) * 0.35, 0.25)); },
  wood(t, b) { for (let i = 0; i < 8; i++) wood(t + i * b / 4, pickScale(((i * 5) % 8) / 8, 48, 82), b / 4 * E('wood.len'), 0.9, 0, 0.2); },
  weapons(t, b) { tomHit(t, mtof(state.rootMidi + 12 + (E('weapons.tune') | 0)), E('weapons.tdecay'), 0.9, 0, 0.2); tomHit(t + b / 2, E('weapons.tom'), 0.2, 0.7, 0.3, 0.2); for (let j = 0; j < E('weapons.burst'); j++) pizz(t + b + j * b / 4, pickScale(0.5, 72, 96), 1, -0.3, 0.2); missile(t + b * 2, 1, 0, 0.2); },
  bass(t) { bassNote(t, state.rootMidi - 12, 1, 0, 0.15, 0); bassNote(t + 0.05, state.rootMidi - 5, 0.6, 0, 0.15, 1); },
  sev(t) { brass(t, state.rootMidi - 12, 1, 0, 0.4); },
};
export function hear(id) { if (!PHRASE[id] || !state.ctx || state.ctx.state !== 'running') return false; PHRASE[id](state.ctx.currentTime + 0.03, 60 / state.curBpm); return true; }
