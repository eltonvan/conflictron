/* The effect chain that every sound has (pitch, drive, crush, filter, ring, chop, chorus, echo, space).
   A sound's bus and its reverb send each get one, so the effect is heard on the direct sound and on its room.
   While all amounts are 0 nothing is built and the signal passes through untouched. */
import { fx } from './engine.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { FXP, crushC, driveC, isNeutral, shiftRate } from './chain-math.js';

export const CH = {};
const W = 0.09, FT = ['lowpass', 'lowpass', 'highpass', 'bandpass', 'notch'];
let shiftBuf = null;
/* 4 channels, one cycle: ramp A, ramp B (half a cycle later), window A, window B */
function shiftBuffer(c) {
  if (shiftBuf && shiftBuf._c === c) return shiftBuf;
  const n = Math.floor(c.sampleRate), b = c.createBuffer(4, n, c.sampleRate);
  for (let k = 0; k < 2; k++) { const r = b.getChannelData(k), w = b.getChannelData(k + 2); for (let i = 0; i < n; i++) { const p = (i / n + k * 0.5) % 1; r[i] = p - 0.5; w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * p); } }
  b._c = c; shiftBuf = b; return b;
}

function build(isSend) {
  const c = state.ctx, G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; }, n = { in: G(), out: G(0) };
  // pitch
  n.pDry = G(); n.pWet = G(0); n.pOut = G(); n.in.connect(n.pDry); n.pDry.connect(n.pOut);
  n.ps = c.createBufferSource(); n.ps.buffer = shiftBuffer(c); n.ps.loop = true; n.ps.playbackRate.value = 0;
  const sp = c.createChannelSplitter(4); n.ps.connect(sp); n.sweep = [];
  for (let k = 0; k < 2; k++) { const d = c.createDelay(0.3), w = G(0), s = G(W); d.delayTime.value = W / 2 + 0.004; sp.connect(s, k); s.connect(d.delayTime); sp.connect(w.gain, k + 2); n.in.connect(d); d.connect(w); w.connect(n.pWet); n.sweep.push(s); }
  n.pWet.connect(n.pOut); n.ps.start();
  // drive, crush, filter
  n.dr = c.createWaveShaper(); n.cr = c.createWaveShaper(); n.fl = c.createBiquadFilter(); n.fl.frequency.value = c.sampleRate * 0.45;
  n.pOut.connect(n.dr); n.dr.connect(n.cr); n.cr.connect(n.fl);
  // ring modulator and chopper: gains moved by oscillators
  n.rg = G(); n.ro = c.createOscillator(); n.ra = G(0); n.ro.connect(n.ra); n.ra.connect(n.rg.gain); n.ro.start(); n.fl.connect(n.rg);
  n.cg = G(); n.co = c.createOscillator(); n.co.type = 'square'; n.cs = c.createBiquadFilter(); n.cs.frequency.value = 70; n.cs.Q.value = 0.5; n.ca = G(0); n.co.connect(n.cs); n.cs.connect(n.ca); n.ca.connect(n.cg.gain); n.co.start(); n.rg.connect(n.cg);
  // chorus
  n.mix = G(); n.cg.connect(n.mix); n.hw = G(0);
  [[0.013, 0.7], [0.021, 1.1]].forEach(([dt, hz]) => { const d = c.createDelay(0.1), o = c.createOscillator(), a = G(0.0045); d.delayTime.value = dt; o.frequency.value = hz; o.connect(a); a.connect(d.delayTime); o.start(); n.cg.connect(d); d.connect(n.hw); });
  n.hw.connect(n.mix);
  // echo
  n.ed = c.createDelay(1.1); n.ef = G(0); n.ew = G(0); n.mix.connect(n.ed); n.ed.connect(n.ef); n.ef.connect(n.ed); n.ed.connect(n.ew); n.mix.connect(n.out); n.ew.connect(n.out);
  if (!isSend) { n.sp = G(0); n.out.connect(n.sp); n.sp.connect(fx.revIn); }
  return n;
}

function apply(n, v, last) {
  const t = state.ctx.currentTime, T = 0.04, S = (p, x) => p.setTargetAtTime(x, t, T), ch = k => !last || last[k] !== v[k];
  if (ch('fxPitch')) { const on = Math.abs(v.fxPitch) >= 0.005; S(n.pDry.gain, on ? 0 : 1); S(n.pWet.gain, on ? 1 : 0); if (on) { const r = shiftRate(v.fxPitch, W); n.ps.playbackRate.value = r.hz; n.sweep.forEach(s => { s.gain.value = r.dir * W; }); } }
  if (ch('fxDrive')) n.dr.curve = v.fxDrive < 0.005 ? null : driveC(v.fxDrive);
  if (ch('fxCrush')) n.cr.curve = v.fxCrush < 0.005 ? null : crushC(v.fxCrush);
  const f = v.fxFilt | 0; if (ch('fxFilt')) n.fl.type = FT[f];
  S(n.fl.frequency, f ? Math.min(v.fxCut, state.ctx.sampleRate * 0.45) : state.ctx.sampleRate * 0.45); S(n.fl.Q, f ? v.fxReso : 0.0001);
  S(n.rg.gain, 1 - v.fxRing); S(n.ra.gain, v.fxRing * 1.3); S(n.ro.frequency, v.fxRingHz);
  S(n.cg.gain, 1 - v.fxChop / 2); S(n.ca.gain, v.fxChop / 2); S(n.co.frequency, state.curBpm / 60 * v.fxRate);
  S(n.hw.gain, v.fxChorus * 0.8);
  S(n.ed.delayTime, v.fxEchoT); S(n.ef.gain, v.fxEcho > 0.004 ? Math.min(0.92, v.fxEchoF) : 0); S(n.ew.gain, v.fxEcho);
  if (n.sp) S(n.sp.gain, v.fxSpace * 3.5);
}

/* puts the (still empty) chain of sound `id` between `from` and `to`, and makes its reverb send */
export function insertChain(id, from, to) {
  const c = state.ctx, dry = c.createGain(), send = c.createGain(), sdry = c.createGain();
  // a constant 0 keeps the bus awake: Chrome stops moving the gains of a silent bus, and the next note would start at the old level
  const zero = c.createConstantSource(); zero.offset.value = 0; zero.connect(from); zero.connect(send); zero.start();
  from.connect(dry); dry.connect(to); send.connect(sdry); sdry.connect(fx.revIn);
  CH[id] = { from, to, dry, send, sdry, main: null, room: null, on: false, last: null };
  return send;
}

/* 20 times a second (controlTick): reads the knobs (modulation included) */
export function chainTick() {
  for (const id in CH) {
    const C = CH[id], v = {}; FXP.forEach(p => { v[p[0]] = E(id + '.' + p[0]); }); const off = isNeutral(v);
    if (off && !C.on) continue;
    if (!C.main) { C.main = build(false); C.from.connect(C.main.in); C.main.out.connect(C.to); C.room = build(true); C.send.connect(C.room.in); C.room.out.connect(fx.revIn); }
    const t = state.ctx.currentTime;
    if (off === C.on) { C.on = !off; [[C.dry, C.main], [C.sdry, C.room]].forEach(([d, n]) => { d.gain.setTargetAtTime(off ? 1 : 0, t, 0.03); n.out.gain.setTargetAtTime(off ? 0 : 1, t, 0.03); }); }
    if (!off) { apply(C.main, v, C.last); apply(C.room, v, C.last); C.last = v; }
  }
}

/* how much of a sound's own reverb send passes: follows its level fader (1 at the default), 0 when muted */
export const setSend = (id, x, t) => { if (CH[id]) CH[id].send.gain.setTargetAtTime(clamp(x, 0, 10), t, 0.06); };
