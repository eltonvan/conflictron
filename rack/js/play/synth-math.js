/* Pure maths of the keyboard synthesizer (no audio, no DOM): unit-tested in tests/unit. */
import { clamp } from '../core/util.js';

export const WAVES = ['sine', 'triangle', 'sawtooth', 'square'];
export const FILTERS = ['lowpass', 'highpass', 'bandpass'];
export const LFO_TARGETS = ['pitch', 'filter', 'amp'];

export const noteHz = m => 440 * Math.pow(2, (m - 69) / 12);

/** filter cutoff (Hz) for a key: `track` 0 = same cutoff for every key, 1 = follows the pitch (one octave per octave), relative to middle C */
export const keyTrackCutoff = (cutoff, track, midi) => clamp(cutoff * Math.pow(2, track * (midi - 60) / 12), 20, 18000);

/** where the filter envelope starts: `amtOct` octaves above (or below, if negative) the resting cutoff `fc` */
export const filterEnvPeak = (fc, amtOct) => clamp(fc * Math.pow(2, amtOct), 20, 18000);

/** MIDI pitch bend (two 7-bit bytes, centre 8192) -> cents, for a bend range in semitones */
export const bendCents = (lsb, msb, rangeSemis) => (((msb & 127) << 7 | (lsb & 127)) - 8192) / 8192 * rangeSemis * 100;

/** LFO routing: one target at a time. pitch in cents, filter in cents, amp as a fraction of the level (tremolo) */
export function lfoDepths(target, depth) {
  const d = clamp(depth, 0, 1);
  return { pitch: target === 0 ? d * 50 : 0, filter: target === 1 ? d * 1800 : 0, amp: target === 2 ? d * 0.5 : 0 };
}

/** gain of one voice: leaves headroom for several voices; velocity shapes it */
export const voiceGain = vel => 0.2 * clamp(vel, 0, 1);

/** which voice to steal when there are too many: the oldest one that is not already releasing, else the oldest */
export function stealIndex(voices) {
  let best = -1;
  voices.forEach((v, i) => { if (!v.rel && (best < 0 || v.born < voices[best].born)) best = i; });
  if (best >= 0) return best;
  voices.forEach((v, i) => { if (best < 0 || v.born < voices[best].born) best = i; });
  return best;
}

/** soft-clip curve for the drive control (0 = clean) */
export function softClipCurve(amount, n = 1024) {
  const k = 1 + clamp(amount, 0, 1) * 9, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
  return c;
}

/** the quick sounds of the SYNTH device: parameter overrides on top of INIT (values as the parameters hold them) */
export const SYNTH_INIT = { wave1: 2, wave2: 2, oct2: 0, det2: 7, mix2: 0.5, sub: 0, noise: 0, ftype: 0, cutoff: 1800, reso: 1.2, envAmt: 2, track: 0.5, fD: 0.4,
  A: 0.01, D: 0.3, S: 0.7, R: 0.4, lfoRate: 5, lfoDepth: 0, lfoTarget: 0, mode: 0, glide: 0, drive: 0, rev: 0.3, dly: 0.15 };
export const SYNTH_PRESETS = {
  INIT: {},
  PAD: { A: 0.9, D: 1.0, S: 0.8, R: 1.6, det2: 12, cutoff: 1100, envAmt: 1, fD: 1.2, lfoDepth: 0.15, lfoRate: 0.3, lfoTarget: 1, rev: 0.5, dly: 0.2 },
  LEAD: { wave2: 3, mode: 1, glide: 0.08, cutoff: 3000, reso: 3, envAmt: 2, A: 0.005, D: 0.2, S: 0.7, R: 0.25, lfoDepth: 0.12, lfoRate: 5.5, dly: 0.3 },
  PLUCK: { wave1: 1, A: 0.002, D: 0.25, S: 0, R: 0.25, cutoff: 900, reso: 2, envAmt: 3.5, fD: 0.22, rev: 0.35 },
  BASS: { wave2: 3, oct2: -1, mix2: 0.4, sub: 0.8, cutoff: 500, reso: 2, envAmt: 2, A: 0.005, D: 0.25, S: 0.6, R: 0.15, mode: 1, glide: 0.05, drive: 0.3, rev: 0.05, dly: 0 },
  ORGAN: { wave1: 0, wave2: 0, oct2: 1, det2: 0, mix2: 0.6, sub: 0.5, cutoff: 5000, envAmt: 0, A: 0.005, D: 0.1, S: 1, R: 0.08, lfoDepth: 0.3, lfoRate: 6, lfoTarget: 2, rev: 0.25 },
};
/** all parameters of a preset: INIT, then the preset's overrides */
export const presetValues = name => ({ ...SYNTH_INIT, ...(SYNTH_PRESETS[name] || {}) });
