/* Sounds for the MIDI keyboard (device `keys`, parameter `patch`). All synthesised here, no samples.
   Every sound is one-shot per key press (no note-off needed): the key's pitch and velocity shape it.
   tone    the pad voice (triangle + octave, X / Y of the pad shape it)  [default, unchanged]
   bird    a short phrase of 2..5 chirps; higher key = higher bird
   waves   one wave breaking: filtered noise swells, crashes, then foam fizzes out; lower key = bigger, slower wave
   rain    a shower of drops on a soft hiss, 2.5..6 s (longer with velocity); higher key = lighter, brighter rain
   chimes  a bell with inharmonic partials, rings 1.5..3 s
   See docs/SOUND_MAPPING.md, "MIDI keyboard sounds". */
import { out, env, osc, noise, filt } from '../audio/primitives.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { E } from '../core/registry.js';
import { voice } from './pads.js';
import { STR, bow } from '../devices/strings.js';
import { tomHit } from '../devices/weapons.js';
import { kick } from '../devices/pulse.js';
import { swell, brass } from '../devices/severity.js';
import { wood } from '../devices/woodwind.js';
import { synthOn } from './synth.js';

export const PATCHES = ['tone', 'bird', 'waves', 'rain', 'chimes', 'army', 'dread', 'drums', 'brass', 'woods', 'synth'];
export const SYNTH_PATCH = 10;                                  // the keyboard plays the SYNTH device (play/synth.js), with held notes
export const HOPEFUL = 5;                                       // patches 0..4 are the hopeful group, 5.. the conflict group
export const R = (a, b) => a + Math.random() * (b - a);
export const active = { waves: 0, rain: 0 };                        // a cap, so mashing the keys cannot pile up hundreds of nodes
export const claim = (k, max, secs) => { if (active[k] >= max) return false; active[k]++; setTimeout(() => active[k]--, secs * 1000); return true; };

export function bird(midi, vel, t) {
  const base = clamp(1500 + (midi - 48) * 55, 1400, 5200), n = 2 + Math.floor(Math.random() * 4), pan = R(-0.6, 0.6);
  let at = t;
  for (let i = 0; i < n; i++) {
    const f0 = base * R(0.85, 1.15), up = Math.random() < 0.65, f1 = f0 * (up ? R(1.25, 1.7) : R(0.6, 0.8)), d = R(0.05, 0.12);
    const g = out('keys', at, d, pan, 0.35), o = state.ctx.createOscillator(), o2 = state.ctx.createOscillator(), g2 = state.ctx.createGain();
    o.type = 'sine'; o2.type = 'sine'; g2.gain.value = 0.18;
    o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + d);
    o2.frequency.setValueAtTime(f0 * 2, at); o2.frequency.exponentialRampToValueAtTime(f1 * 2, at + d);
    o.connect(g); o2.connect(g2); g2.connect(g);
    const vib = state.ctx.createOscillator(), vg = state.ctx.createGain(); vib.frequency.value = R(25, 40); vg.gain.value = f0 * 0.03; vib.connect(vg); vg.connect(o.frequency);
    env(g, at, 0.006, d, 0.32 * vel, d * 0.6);
    [o, o2, vib].forEach(x => { x.start(at); x.stop(at + d + 0.2); });
    at += d + R(0.04, 0.1);
  }
}

export function waves(midi, vel, t) {
  if (!claim('waves', 4, 4)) return;
  const size = clamp(1.4 - (midi - 36) / 60, 0.6, 1.4), rise = 0.9 * size, len = 3.2 * size + 0.8, pan = R(-0.3, 0.3);
  const g = out('keys', t, len, pan, 0.5), lp = filt('lowpass', 350, 0.6, g);
  lp.frequency.setValueAtTime(350, t); lp.frequency.exponentialRampToValueAtTime(2600 * (0.6 + 0.4 * vel), t + rise); lp.frequency.exponentialRampToValueAtTime(500, t + len);
  noise(t, len, lp);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5 * vel, t + rise); g.gain.exponentialRampToValueAtTime(0.28 * vel, t + rise + 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const g2 = out('keys', t, len, pan, 0.4), hp = filt('highpass', 4200, 0.5, g2);                     // foam
  noise(t, len, hp);
  g2.gain.setValueAtTime(0.0001, t); g2.gain.setValueAtTime(0.0001, t + rise * 0.8); g2.gain.exponentialRampToValueAtTime(0.09 * vel, t + rise + 0.15); g2.gain.exponentialRampToValueAtTime(0.0001, t + len * 1.05);
}

export function rain(midi, vel, t) {
  const dur = 2.5 + vel * 3.5; if (!claim('rain', 3, dur)) return;
  const light = clamp((midi - 36) / 48, 0, 1), dens = 22 + light * 40, bright = 2200 + light * 3500, pan = R(-0.4, 0.4);
  const bed = out('keys', t, dur, pan, 0.45), bp = filt('bandpass', bright, 0.5, bed);
  noise(t, dur, bp); env(bed, t, 0.4, dur, 0.07 + 0.05 * vel, 1.2);
  const n = Math.floor(dens * dur);
  for (let i = 0; i < n; i++) {
    const at = t + Math.random() * dur, f = R(1500, 4200) * (0.8 + 0.4 * light), d = R(0.015, 0.04);
    const g = out('keys', at, d, R(-0.9, 0.9), 0.5), o = osc('sine', f, at, d, g);
    o.frequency.exponentialRampToValueAtTime(f * 0.6, at + d);
    const lvl = R(0.02, 0.09) * vel * (at < t + 0.3 ? (at - t) / 0.3 : 1) * (at > t + dur - 1 ? Math.max(0, (t + dur - at)) : 1);
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(lvl, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
  }
}

export function chimes(midi, vel, t) {
  const f = 440 * Math.pow(2, (midi + 12 - 69) / 12), len = 1.5 + vel * 1.5, pan = R(-0.4, 0.4);
  [[1, 1], [2.76, 0.45], [5.4, 0.22], [8.93, 0.1]].forEach(([r, a]) => {
    if (f * r > 12000) return;
    const g = out('keys', t, len, pan, 0.6); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22 * a * vel, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + len / Math.sqrt(r));
    osc('sine', f * r, t, len, g);
  });
}

/* ---- conflict sounds: the same voices the data plays, here under your fingers. They use the settings of their own device
   (strings level and attack, weapons tune, severity brightness, ...) but sound on the keyboard's bus, so the keyboard's
   effects, level and meter apply to them. ---- */
export const lvl = id => E(id + '.level') / 0.8;                  // the device's level, relative to the keyboard's default level
export const foldInto = (m, lo, hi) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };
export const activeC = { dread: 0 };

/* army: a string section. The key picks the instrument as in the data: double bass, cello, viola, violin from low to high */
export function army(midi, vel, t) {
  const cls = midi < 48 ? 0 : midi < 60 ? 1 : midi < 72 ? 2 : 3, m = foldInto(midi, STR[cls].lo, STR[cls].hi), dur = 1.6 + vel * 1.4;
  bow(cls, t, m, dur, 0.5 * vel * lvl('strings'), -0.3, 0.45);
  bow(cls, t + 0.015, m, dur, 0.4 * vel * lvl('strings'), 0.3, 0.45);                                            // two players: the section
  if (m - 12 >= STR[cls].lo) bow(cls, t + 0.03, m - 12, dur, 0.3 * vel * lvl('strings'), 0, 0.45);               // and the octave below
}
/* dread: a slow brass swell on the key's note with a semitone above it (the phrygian second), very low */
export function dread(midi, vel, t) {
  if (activeC.dread >= 2) return; activeC.dread++; setTimeout(() => activeC.dread--, 8000);
  const m = foldInto(midi, 28, 46);
  swell(t, m, 0.6 * vel * lvl('sev'), 0, 2000); swell(t + 0.05, m + 1, 0.35 * vel * lvl('sev'), 0, 1200);
}
/* drums: artillery. Timpani on the key's pitch, a bass drum under it for hard hits */
export function drums(midi, vel, t) {
  const f = 440 * Math.pow(2, (foldInto(midi, 36, 60) - 12 - 69) / 12);
  tomHit(t, f, 0.7 + vel * 0.9, 0.6 * vel * lvl('weapons'), 0, 0.5); if (vel > 0.65) kick(t, 0.6 * vel * lvl('pulse'));
}
/* brass: one brass note (the mass-violence voice), key folded to the brass range */
export function brassKey(midi, vel, t) { brass(t, foldInto(midi, 34, 58), 0.45 * vel * lvl('sev'), 0, vel); }
/* woods: a staccato woodwind note, as for one person killed (the key's own pitch) */
export function woods(midi, vel, t) { wood(t, foldInto(midi, 46, 84), 0.3, 0.7 * vel * lvl('wood'), R(-0.3, 0.3), 0.4); }

const onKeys = (f, midi, vel, t) => { state.busTo = 'keys'; try { f(midi, vel, t); } finally { state.busTo = null; } };
/* the voice of one key press, by the selected patch */
export function keysVoice(midi, vel, t) {
  switch (E('keys.patch') | 0) {
    case 1: return bird(midi, vel, t);
    case 2: return waves(midi, vel, t);
    case 3: return rain(midi, vel, t);
    case 4: return chimes(midi, vel, t);
    case 5: return onKeys(army, midi, vel, t);
    case 6: return onKeys(dread, midi, vel, t);
    case 7: return onKeys(drums, midi, vel, t);
    case 8: return onKeys(brassKey, midi, vel, t);
    case 9: return onKeys(woods, midi, vel, t);
    case 10: return synthOn(midi, vel, t);
    default: return voice('keys', midi, vel, t);
  }
}
