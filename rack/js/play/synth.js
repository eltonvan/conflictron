/* The keyboard synthesizer (device `synth`): two oscillators + sub + noise -> drive -> filter (own envelope) -> amp (ADSR) -> bus.
   Poly (16 voices) or mono with glide, shared LFO (pitch, filter or tremolo), pitch bend, mod wheel, aftertouch, sustain pedal,
   sends to the reverb and the delay. Played by the MIDI keyboard when the keyboard sound is SYNTH (patch 10).
   Parameters are read when a note starts; the sends, LFO, bend and the filter cutoff / resonance follow the knobs live. */
import { devs, fx } from '../audio/engine.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { clamp } from '../core/util.js';
import { WAVES, FILTERS, noteHz, keyTrackCutoff, filterEnvPeak, bendCents, lfoDepths, voiceGain, stealIndex, softClipCurve } from './synth-math.js';

export const S = { ready: false, voices: [], stack: [], sus: false, pend: new Set(), mod: 0, bend: 0, press: 0 };
export const MAX = 16, P = k => E('synth.' + k), curves = new Map();
export const curve = a => { const q = Math.round(a * 20); if (!curves.has(q)) curves.set(q, softClipCurve(q / 20)); return curves.get(q); };

export const synthState = S;

/* called once from the engine start-up: bus, sends, LFO */
export function initSynth() {
  const c = state.ctx, g = c.createGain(), an = c.createAnalyser(), lim = c.createDynamicsCompressor(); an.fftSize = 256;
  lim.threshold.value = -10; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.003; lim.release.value = 0.15;      // a full chord of 16 voices must not clip
  g.connect(lim); lim.connect(an); lim.connect(fx.master);
  devs.synth = { in: g, out: lim, an, buf: new Float32Array(256) };
  S.rev = c.createGain(); g.connect(S.rev); S.rev.connect(fx.revIn);
  S.dly = c.createGain(); g.connect(S.dly); S.dly.connect(fx.dly);
  S.lfo = c.createOscillator(); S.lfo.frequency.value = 5; S.lfo.start();
  S.lp = c.createGain(); S.lc = c.createGain(); S.la = c.createGain(); S.lp.gain.value = S.lc.gain.value = S.la.gain.value = 0;
  S.lfo.connect(S.lp); S.lfo.connect(S.lc); S.lfo.connect(S.la);
  S.bendSrc = c.createConstantSource(); S.bendSrc.offset.value = 0; S.bendSrc.start();
  S.pressSrc = c.createConstantSource(); S.pressSrc.offset.value = 0; S.pressSrc.start();
  S.ready = true;
}

export function make(midi, vel, t) {
  const c = state.ctx, f = noteHz(midi), v = { midi, vel, rel: false, born: t, nodes: [], oscs: [], links: [] };
  const link = (a, b) => { a.connect(b); v.links.push([a, b]); };
  const mix = c.createGain(), add = n => { v.nodes.push(n); return n; };
  const o1 = add(c.createOscillator()), o2 = add(c.createOscillator()), os = add(c.createOscillator());
  o1.type = WAVES[P('wave1') | 0]; o1.frequency.value = f;
  o2.type = WAVES[P('wave2') | 0]; o2.frequency.value = f * Math.pow(2, P('oct2') | 0); o2.detune.value = P('det2');
  os.type = 'sine'; os.frequency.value = f / 2;
  [[o1, 1], [o2, P('mix2')], [os, P('sub')]].forEach(([o, lv]) => { const g = add(c.createGain()); g.gain.value = lv; o.connect(g); g.connect(mix); link(S.bendSrc, o.detune); link(S.lp, o.detune); v.oscs.push(o); });
  if (P('noise') > 0.001 && state.noiseBuf) { const n = add(c.createBufferSource()); n.buffer = state.noiseBuf; n.loop = true; const g = add(c.createGain()); g.gain.value = P('noise') * 0.6; n.connect(g); g.connect(mix); n.start(t, Math.random()); v.oscs.push(n); }
  let head = mix;
  if (P('drive') > 0.01) { const ws = add(c.createWaveShaper()); ws.curve = curve(P('drive')); mix.connect(ws); head = ws; }
  const fl = add(c.createBiquadFilter()); fl.type = FILTERS[P('ftype') | 0]; fl.Q.value = P('reso'); head.connect(fl); link(S.lc, fl.detune); link(S.pressSrc, fl.detune);
  const fc = keyTrackCutoff(P('cutoff'), P('track'), midi);
  fl.frequency.setValueAtTime(filterEnvPeak(fc, P('envAmt')), t); fl.frequency.exponentialRampToValueAtTime(fc, t + Math.max(0.01, P('fD')));
  const amp = add(c.createGain()), trem = add(c.createGain()); trem.gain.value = 1; link(S.la, trem.gain);
  const pk = voiceGain(vel), A = Math.max(0.002, P('A')), D = Math.max(0.01, P('D'));
  amp.gain.setValueAtTime(0.0001, t); amp.gain.linearRampToValueAtTime(pk, t + A); amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, pk * P('S')), t + A + D);
  fl.connect(amp); amp.connect(trem); trem.connect(devs.synth.in);
  v.o1 = o1; v.o2 = o2; v.os = os; v.fl = fl; v.amp = amp; v.cut0 = P('cutoff'); v.oct2 = P('oct2') | 0;
  [o1, o2, os].forEach(o => o.start(t));
  return v;
}
export function kill(v) {
  v.oscs.forEach(o => { try { o.stop() } catch (e) {} });
  v.links.forEach(([a, b]) => { try { a.disconnect(b) } catch (e) {} });                     // the shared modulators must let go of this voice
  v.nodes.forEach(n => { try { n.disconnect() } catch (e) {} });
  const i = S.voices.indexOf(v); if (i >= 0) S.voices.splice(i, 1);
}
export function release(v, fast) {
  if (v.rel) return; v.rel = true;
  const c = state.ctx, t = c.currentTime, R = fast ? 0.03 : Math.max(0.02, P('R')), g = v.amp.gain;
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else g.cancelScheduledValues(t);
  g.setTargetAtTime(0, t, R / 4);
  setTimeout(() => kill(v), (R * 2 + 0.15) * 1000);
}
export function glideTo(v, midi, t) {
  const gl = P('glide'), f = noteHz(midi);
  [[v.o1, f], [v.o2, f * Math.pow(2, v.oct2)], [v.os, f / 2]].forEach(([o, hz]) => { o.frequency.cancelScheduledValues(t); o.frequency.setValueAtTime(o.frequency.value, t); gl > 0.001 ? o.frequency.exponentialRampToValueAtTime(hz, t + gl) : o.frequency.setValueAtTime(hz, t); });
  v.midi = midi;
}

export function synthOn(midi, vel, t) {
  if (!S.ready) return;
  const c = state.ctx; t = t || c.currentTime;
  S.pend.delete(midi);
  if ((P('mode') | 0) === 1) {                                                  // mono, legato glide
    S.stack = S.stack.filter(m => m !== midi); S.stack.push(midi);
    const v = S.voices.find(x => !x.rel);
    if (v) { glideTo(v, midi, t); return; }
    S.voices.push(make(midi, vel, t)); return;
  }
  const same = S.voices.find(x => x.midi === midi && !x.rel); if (same) release(same, true);
  const live = S.voices.filter(x => !x.rel);
  if (live.length >= MAX) { const i = stealIndex(live); if (i >= 0) release(live[i], true); }
  S.voices.push(make(midi, vel, t));
}
export function synthOff(midi) {
  if (!S.ready) return;
  if ((P('mode') | 0) === 1) {
    if (S.sus && S.stack.includes(midi)) { S.pend.add(midi); return; }
    S.stack = S.stack.filter(m => m !== midi);
    const v = S.voices.find(x => !x.rel); if (!v) return;
    if (S.stack.length) glideTo(v, S.stack[S.stack.length - 1], state.ctx.currentTime); else release(v);
    return;
  }
  const v = S.voices.find(x => x.midi === midi && !x.rel); if (!v) return;
  if (S.sus) S.pend.add(midi); else release(v);
}
export function synthSustain(on) {
  S.sus = !!on;
  if (!on) { const p = [...S.pend]; S.pend.clear(); p.forEach(m => { if (P('mode') === 1) { S.stack = S.stack.filter(x => x !== m); } else { const v = S.voices.find(x => x.midi === m && !x.rel); if (v) release(v); } });
    if (P('mode') === 1 && !S.stack.length) S.voices.filter(x => !x.rel).forEach(v => release(v)); }
}
export function synthAllOff() { S.stack = []; S.pend.clear(); S.voices.slice().forEach(v => release(v)); }
export function synthBend(lsb, msb) { S.bend = bendCents(lsb, msb, P('bendRange')); }
export function synthMod(x) { S.mod = clamp(x, 0, 1); }
export function synthPress(x) { S.press = clamp(x, 0, 1); }
export const synthActive = () => S.voices.filter(v => !v.rel).length;

/* every frame: the live parts */
export function synthTick() {
  if (!S.ready) return;
  const t = state.ctx.currentTime, tc = 0.03, d = lfoDepths(P('lfoTarget') | 0, clamp(P('lfoDepth') + S.mod, 0, 1));
  S.rev.gain.setTargetAtTime(P('rev'), t, tc); S.dly.gain.setTargetAtTime(P('dly'), t, tc);
  S.lfo.frequency.setTargetAtTime(P('lfoRate'), t, tc);
  S.lp.gain.setTargetAtTime(d.pitch, t, tc); S.lc.gain.setTargetAtTime(d.filter, t, tc); S.la.gain.setTargetAtTime(d.amp, t, tc);
  S.bendSrc.offset.setTargetAtTime(S.bend, t, 0.01);
  S.pressSrc.offset.setTargetAtTime(S.press * 1200, t, 0.05);
  const cut = P('cutoff'), q = P('reso');
  S.voices.forEach(v => { v.fl.detune.setTargetAtTime(1200 * Math.log2(cut / v.cut0), t, tc); v.fl.Q.setTargetAtTime(q, t, tc); });
}
