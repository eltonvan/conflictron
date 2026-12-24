/* The army sounds (device `war`), all synthesised: no recordings. One-shots are scheduled whole; loops keep running nodes
   and schedule their hits a little ahead until they are stopped. Knobs: size, distance, tune, loop speed, spread. */
import { devs } from '../audio/engine.js';
import { out } from '../audio/primitives.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { WAR, far, sizeOf } from './war-bank.js';

const R = (a, b) => a + Math.random() * (b - a), c_ = () => state.ctx;
const P = k => E('war.' + k), tune = () => Math.pow(2, P('tune') / 12);
export const LOOPS = new Map();
let bufs = null, timer = 0, shots = 0, cur = null;

function noiseBufs() {
  const c = c_(); if (bufs && bufs.c === c) return bufs;
  const n = c.sampleRate * 5, w = c.createBuffer(1, n, c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), W = w.getChannelData(0), B = b.getChannelData(0); let y = 0;
  for (let i = 0; i < n; i++) { W[i] = Math.random() * 2 - 1; y = (y + 0.02 * W[i]) / 1.02; B[i] = y * 3.5; }
  bufs = { c, w, b }; return bufs;
}
/* ---- small tools ---- */
function gain(v, to) { const g = c_().createGain(); g.gain.value = v; g.connect(to); return g; }
function filt(type, f, q, to) { const x = c_().createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.connect(to); return x; }
function nz(kind, t, d, to, rate = 1) { const s = c_().createBufferSource(); s.buffer = noiseBufs()[kind]; s.loop = true; s.playbackRate.value = rate; s.connect(to); s.start(t, Math.random() * 4); if (d) s.stop(t + d); else if (cur) cur.src.push(s); return s; }
function osc(type, f, t, d, to) { const o = c_().createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(t); if (d) o.stop(t + d); else if (cur) cur.src.push(o); return o; }
function hit(t, a, v, d, to) { const g = gain(0, to); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; }
const sweep = (p, t, a, b, d) => { p.setValueAtTime(a, t); p.exponentialRampToValueAtTime(b, t + d); };
/* entry of one shot: distance filter -> pan -> war bus and its reverb send */
function place(t, dur, pan, wet = 0) { const f = far(P('dist')), o = out('war', t, dur, clamp(pan * P('spread') * 2, -1, 1), f.wet + wet); o.gain.value = f.g; return filt('lowpass', f.lp, 0.5, o); }

/* ---- one-shots ---- */
function blast(t, v, pan = R(-0.3, 0.3), big = 1) {
  const s = sizeOf(P('size')), k = s.f * tune() / big, L = s.l * big, D = 2.6 * L, o = place(t, D, pan, 0.15);
  nz('w', t, 0.06, filt('highpass', 1800, 0.5, hit(t, 0.001, 0.7 * v, 0.045, o)));                           // the crack
  const body = filt('lowpass', 2400, 0.7, hit(t, 0.004, 1.5 * v, 1.1 * L, o)); sweep(body.frequency, t, 2600 * k, 90 * k, 0.8 * L); nz('w', t, 1.3 * L, body);
  const sub = osc('sine', 60, t, 1.2 * L, hit(t, 0.003, 1.0 * v, 0.95 * L, o)); sweep(sub.frequency, t, 115 * k, 27 * k, 0.45 * L);
  nz('b', t, D, filt('lowpass', 300 * k, 0.6, hit(t + 0.08, 0.15, 0.7 * v, 2 * L, o)));                      // rolling tail
  for (let i = 0; i < 14; i++) { const at = t + 0.25 + Math.random() * 1.5 * L; nz('w', at, 0.05, filt('bandpass', R(700, 3800), 3, hit(at, 0.001, R(0.03, 0.16) * v, 0.035, o))); }   // debris
}
function mortar(t, v) {
  const s = sizeOf(P('size')), k = s.f * tune(), o = place(t, 0.9, R(-0.3, 0.3), 0.1);
  const a = osc('sine', 100, t, 0.5, hit(t, 0.004, 1.0 * v, 0.32 * s.l, o)); sweep(a.frequency, t, 230 * k, 62 * k, 0.14);
  nz('w', t, 0.4, filt('bandpass', 480 * k, 1.6, hit(t, 0.006, 1.1 * v, 0.26 * s.l, o))); nz('w', t, 0.7, filt('highpass', 2500, 0.5, hit(t + 0.03, 0.03, 0.12 * v, 0.5, o)));
}
function whistle(t, v, pan = R(-0.5, 0.5)) {
  const s = sizeOf(P('size')), k = s.f * tune(), D = 1.5 + 0.9 * s.l, o = place(t, D, pan, 0.1), g = gain(0, o);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * v, t + D * 0.45); g.gain.exponentialRampToValueAtTime(0.42 * v, t + D * 0.95); g.gain.linearRampToValueAtTime(0, t + D);
  const f = p => { p.setValueAtTime(2300 * k, t); p.exponentialRampToValueAtTime(1500 * k, t + D * 0.6); p.exponentialRampToValueAtTime(520 * k, t + D); };
  const a = osc('triangle', 2000, t, D, g), b = osc('sine', 2000, t, D, gain(0.5, g)), vib = c_().createGain(); f(a.frequency); f(b.frequency); b.detune.value = 22; vib.gain.value = 26; vib.connect(a.detune); osc('sine', 9, t, D, vib);
  const bp = filt('bandpass', 2000, 5, gain(1.5, g)); f(bp.frequency); nz('w', t, D, bp); return D;
}
function incoming(t, v) { const p = R(-0.5, 0.5), D = whistle(t, v, p); blast(t + D + 0.02, v, p, 1.15); }
function shot(t, v, o, k) {
  nz('w', t, 0.09, filt('highpass', 900 * k, 0.6, hit(t, 0.0008, 0.95 * v, 0.055, o)));
  nz('w', t, 0.2, filt('bandpass', 520 * k, 0.9, hit(t, 0.001, 1.0 * v, 0.12, o)));
  const a = osc('triangle', 100, t, 0.12, hit(t, 0.001, 0.6 * v, 0.07, o)); sweep(a.frequency, t, 240 * k, 60 * k, 0.05);
}
function rifle(t, v) { const k = sizeOf(P('size')).f * tune(), o = place(t, 1.2, R(-0.6, 0.6), 0.2); shot(t, v, o, k); [0.17, 0.31, 0.52].forEach((d, i) => shot(t + d, v * [0.16, 0.09, 0.05][i], filt('lowpass', 1500, 0.5, o), k)); }
function mg(t, v) { const n = 7 + Math.floor(v * 7), k = sizeOf(P('size')).f * tune(), gap = 0.088 / clamp(P('speed'), 0.4, 2.5), o = place(t, n * gap + 0.6, R(-0.6, 0.6), 0.12); for (let i = 0; i < n; i++) shot(t + i * gap + R(0, 0.006), v * R(0.55, 0.75), o, k * R(0.96, 1.04)); }
function rockets(t, v) {
  const s = sizeOf(P('size')), k = s.f * tune(), n = 6, gap = 0.34 / clamp(P('speed'), 0.4, 2.5), o = place(t, n * gap + 2, 0, 0.15);
  for (let i = 0; i < n; i++) { const at = t + i * gap, p = c_().createStereoPanner(); p.pan.value = (i / (n - 1) - 0.5) * 1.6 * P('spread'); p.connect(o);
    const bp = filt('bandpass', 500, 1.1, hit(at, 0.05, 1.5 * v, 1.2 * s.l, p)); sweep(bp.frequency, at, 420 * k, 3000 * k, 0.8 * s.l); nz('w', at, 1.5 * s.l, bp);
    nz('b', at, 0.9, filt('lowpass', 260 * k, 0.7, hit(at, 0.01, 1.1 * v, 0.7, p))); }
}
function jet(t, v) {
  const s = sizeOf(P('size')), k = s.f * tune(), D = 4.2 * s.l, m = t + D * 0.45, f = far(P('dist')), o = out('war', t, D, 0, f.wet), p = c_().createStereoPanner(); o.gain.value = f.g; p.connect(o);
  const d = (Math.random() < 0.5 ? -1 : 1) * Math.min(1, P('spread') * 2); p.pan.setValueAtTime(-d, t); p.pan.linearRampToValueAtTime(d, t + D);
  const g = gain(0, filt('lowpass', f.lp, 0.5, p)); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.95 * v, m); g.gain.exponentialRampToValueAtTime(0.0001, t + D);
  const bp = filt('lowpass', 600, 1.2, g); sweep(bp.frequency, t, 500 * k, 5200 * k, D * 0.45); bp.frequency.exponentialRampToValueAtTime(260 * k, t + D); nz('w', t, D, bp);
  nz('b', t, D, gain(0.7, g)); const a = osc('sawtooth', 900, t, D, filt('bandpass', 1500 * k, 2, gain(0.14, g))); a.frequency.setValueAtTime(1150 * k, t); a.frequency.setValueAtTime(1150 * k, m - 0.25); a.frequency.exponentialRampToValueAtTime(620 * k, m + 0.5);
}
function rubble(t, v) {
  const s = sizeOf(P('size')), k = s.f * tune(), D = 2.8 * s.l, o = place(t, D, 0, 0.15);
  nz('b', t, D, filt('lowpass', 340 * k, 0.6, hit(t, 0.12, 1.1 * v, D * 0.8, o)));
  for (let i = 0; i < 46; i++) { const at = t + Math.pow(Math.random(), 1.5) * D * 0.85, big = Math.random() < 0.25, d = big ? 0.12 : R(0.02, 0.06), p = c_().createStereoPanner(); p.pan.value = R(-1, 1) * P('spread'); p.connect(o);
    nz('w', at, d + 0.02, filt('bandpass', (big ? R(160, 500) : R(700, 3400)) * k, 2.2, hit(at, 0.001, (big ? 0.7 : R(0.1, 0.35)) * v * (1 - (at - t) / D * 0.7), d, p))); }
}

/* ---- loops: make(o, L) builds the steady part and returns a function that schedules the hits between two times ---- */
function every(L, gapOf, fn) { L.next = c_().currentTime + 0.05; return until => { while (L.next < until) { fn(L.next); L.next += Math.max(0.02, gapOf()); } }; }
const mk = {
  chains(o, L) {                                     // steel links over the sprocket, a dry squeal, the hull under it
    const k = () => sizeOf(P('size')).f * tune(), t = c_().currentTime; let n = 0;
    nz('b', t, 0, filt('lowpass', 170, 0.8, gain(0.75, o)));
    const sq = gain(0, o), bp = filt('bandpass', 1750, 14, sq); nz('w', t, 0, bp); const so = osc('sawtooth', 640, t, 0, filt('bandpass', 1900, 9, sq));
    return every(L, () => 0.105 / P('speed') * R(0.93, 1.07), at => { n++; const f = k(), a = n % 2 ? 1 : 0.65;
      nz('w', at, 0.07, filt('bandpass', R(1900, 2700) * f, 4, hit(at, 0.001, 0.75 * a, 0.045, o)));
      [417, 733, 1187, 1910].forEach((h, i) => osc('square', h * f * R(0.98, 1.02), at, 0.13, hit(at, 0.001, 0.075 * a / (i * 0.6 + 1), 0.09, o)));
      nz('b', at, 0.09, filt('lowpass', 420 * f, 1, hit(at, 0.002, 0.8 * a, 0.07, o)));
      if (n % 9 === 0) { const d = R(0.25, 0.7), v = Math.random() < 0.75 ? R(0.1, 0.3) : 0.0001; sq.gain.setTargetAtTime(v, at, 0.06); sq.gain.setTargetAtTime(0.0001, at + d, 0.12); bp.frequency.setTargetAtTime(R(1300, 2500) * f, at, 0.15); so.frequency.setTargetAtTime(R(480, 830) * f, at, 0.2); } });
  },
  engine(o, L) {
    const t = c_().currentTime, am = gain(0.55, o), a = osc('sawtooth', 34, t, 0, filt('lowpass', 210, 1.5, gain(0.55, am))), b = osc('square', 17, t, 0, filt('lowpass', 150, 1, gain(0.4, am))), m = c_().createGain(); m.gain.value = 0.4; m.connect(am.gain); const x = osc('sine', 17, t, 0, m);
    nz('b', t, 0, filt('lowpass', 420, 0.8, gain(1.0, am))); nz('w', t, 0, filt('bandpass', 1500, 0.8, gain(0.035, am)));
    return every(L, () => 0.25, at => { const f = sizeOf(P('size')).f * tune() * P('speed') * (1 + 0.05 * Math.sin(at * 0.9) + R(-0.012, 0.012)); a.frequency.setTargetAtTime(34 * f, at, 0.15); b.frequency.setTargetAtTime(17 * f, at, 0.15); x.frequency.setTargetAtTime(17 * f, at, 0.15); });
  },
  heli(o, L) {
    const t = c_().currentTime; nz('b', t, 0, filt('lowpass', 260, 0.7, gain(0.35, o))); osc('sawtooth', 930, t, 0, filt('bandpass', 1900, 3, gain(0.02, o)));
    return every(L, () => 1 / (11 * P('speed')), at => { const f = sizeOf(P('size')).f * tune(), v = 0.8 + 0.2 * Math.sin(at * 0.7);
      const bp = filt('lowpass', 900, 1.5, hit(at, 0.012, 1.0 * v, 0.06, o)); sweep(bp.frequency, at, 1500 * f, 190 * f, 0.07); nz('w', at, 0.09, bp);
      const s = osc('sine', 60, at, 0.09, hit(at, 0.006, 0.75 * v, 0.06, o)); sweep(s.frequency, at, 88 * f, 46 * f, 0.06); });
  },
  uav(o, L) {
    const t = c_().currentTime, lp = filt('lowpass', 2600, 0.8, gain(0.2, o)), os = [1, 1.013, 1.502, 1.991].map((r, i) => { const x = osc('sawtooth', 190 * r, t, 0, gain([1, 1, 0.55, 0.35][i], lp)); x._r = r; return x; });
    return every(L, () => 0.18, at => { const f = sizeOf(P('size')).f * tune() * P('speed') * (1 + 0.05 * Math.sin(at * 0.55) + 0.02 * Math.sin(at * 2.3)); os.forEach(x => x.frequency.setTargetAtTime(190 * x._r * f * R(0.992, 1.008), at, 0.08)); });
  },
  boots(o, L) {                                      // about twelve people who are almost together
    return every(L, () => 0.52 / P('speed'), at => { const f = sizeOf(P('size')).f * tune(), a = R(0.85, 1);
      for (let i = 0; i < 12; i++) { const x = at + Math.abs(R(0, 0.045)), p = c_().createStereoPanner(); p.pan.value = R(-1, 1) * P('spread'); p.connect(o);
        nz('b', x, 0.12, filt('lowpass', R(230, 420) * f, 1.2, hit(x, 0.002, 1.0 * a, 0.08, p))); nz('w', x, 0.07, filt('bandpass', R(1300, 3300) * f, 1.2, hit(x, 0.004, 0.24 * a, 0.045, p))); }
      nz('w', at + 0.09, 0.12, filt('bandpass', 2600 * f, 0.8, hit(at + 0.09, 0.03, 0.16, 0.08, o))); });
  },
  siren(o, L) {
    const t = c_().currentTime, lp = filt('lowpass', 1900, 0.9, gain(0.3, o)), a = osc('sawtooth', 200, t, 0, lp), b = osc('square', 300, t, 0, gain(0.4, lp)); let up = false;
    const go = (at, f, tc) => { a.frequency.setTargetAtTime(f, at, tc); b.frequency.setTargetAtTime(f * 1.2, at, tc); };
    return every(L, () => (up ? 4 : 3.6) / P('speed'), at => { up = !up; const f = sizeOf(P('size')).f * tune(); go(at, (up ? 470 : 190) * f, (up ? 1.1 : 1.3) / P('speed')); });
  },
  shelling(o, L) {                                   // far guns: always behind a wall of air, whatever the distance knob says
    const far_ = filt('lowpass', 330, 0.5, o);
    return every(L, () => (Math.random() < 0.4 ? R(0.18, 0.4) : R(0.7, 2.4)) / P('speed'), at => { const f = sizeOf(P('size')).f * tune(), v = R(0.35, 1), p = c_().createStereoPanner(); p.pan.value = R(-1, 1) * P('spread'); p.connect(far_);
      nz('b', at, 1.8, hit(at, 0.02, 2.8 * v, 1.3, p)); const s = osc('sine', 50, at, 0.9, hit(at, 0.01, 1.3 * v, 0.6, p)); sweep(s.frequency, at, 72 * f, 30 * f, 0.4); });
  },
};
const ONE = { blast, mortar, whistle, incoming, rifle, mg, rockets, jet, rubble };

export function warStop(i) {
  const L = LOOPS.get(i); if (!L) return; LOOPS.delete(i); const t = c_().currentTime;
  L.g.gain.cancelScheduledValues(t); L.g.gain.setTargetAtTime(0, t, 0.08);
  setTimeout(() => { L.src.forEach(s => { try { s.stop(); } catch (e) { /* already over */ } }); [L.g, L.lp, L.pan, L.wet].forEach(n => n.disconnect()); }, 700);
  if (!LOOPS.size) { clearInterval(timer); timer = 0; }
}
export function warStopAll() { [...LOOPS.keys()].forEach(warStop); }
function warTick() {
  if (c_().state !== 'running') return; const t = c_().currentTime, f = far(P('dist'));
  LOOPS.forEach(L => { if (L.next < t - 0.5) L.next = t; L.lp.frequency.setTargetAtTime(f.lp, t, 0.08); L.wet.gain.setTargetAtTime(f.wet, t, 0.08); L.level.gain.setTargetAtTime(f.g, t, 0.08); L.run(t + 0.22); });
}
function warLoop(i, vel) {
  const c = c_(), t = c.currentTime, f = far(P('dist')), L = { next: t, src: [] };
  L.pan = c.createStereoPanner(); L.wet = c.createGain(); L.wet.gain.value = f.wet; L.pan.connect(devs.war.in); L.pan.connect(L.wet); L.wet.connect(devs.war.send);
  L.level = c.createGain(); L.level.gain.value = f.g; L.level.connect(L.pan); L.lp = filt('lowpass', f.lp, 0.5, L.level); L.g = gain(0, L.lp); L.g.gain.setTargetAtTime(vel, t, 0.12);
  cur = L; try { L.run = mk[WAR[i].id](L.g, L); } finally { cur = null; }                     // nodes with no end time are collected in L.src
  LOOPS.set(i, L); L.run(t + 0.22); if (!timer) timer = setInterval(warTick, 60);
}
/* plays sound i of the bank; velocity 0 stops it (loops) */
export function warPlay(i, vel, t) {
  const w = WAR[i]; if (!w || !devs.war) return;
  if (w.loop) { if (vel <= 0) warStop(i); else if (!LOOPS.has(i)) warLoop(i, vel); return; }
  if (vel <= 0 || shots >= 10) return; shots++; setTimeout(() => shots--, 900);                              // a cap for wild clicking
  ONE[w.id](t, vel);
}
