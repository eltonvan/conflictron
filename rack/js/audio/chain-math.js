/* Pure part of the per-sound effect chain: parameters, bypass rule, curves, quick settings. No DOM, no audio. */
import { L } from '../core/registry.js';
import { clamp } from '../core/util.js';

/* added to every sound by `extend(id, FXP)`; the keys are `<sound>.fxDrive` and so on */
export const FXP = [
  ['fxPitch', 'pitch (semi)', -24, 24, 0, { step: 1 }],
  ['fxDrive', 'drive', 0, 1, 0],
  ['fxCrush', 'crush', 0, 1, 0],
  ['fxCut', 'filter cutoff (Hz)', 60, 12000, 1200, L({ unit: 'Hz' })],
  ['fxReso', 'filter resonance', 0.3, 20, 1, L()],
  ['fxRing', 'ring mod', 0, 1, 0],
  ['fxRingHz', 'ring pitch (Hz)', 5, 2000, 90, L({ unit: 'Hz' })],
  ['fxChorus', 'chorus', 0, 1, 0],
  ['fxChop', 'chop', 0, 1, 0],
  ['fxRate', 'chops per beat', 1, 12, 4, { step: 1 }],
  ['fxEcho', 'echo', 0, 1, 0],
  ['fxEchoT', 'echo time (s)', 0.02, 1, 0.3, L({ unit: 's' })],
  ['fxEchoF', 'echo feedback', 0, 0.92, 0.45],
  ['fxSpace', 'space (reverb)', 0, 1, 0],
  ['fxFilt', 'filter', 0, 4, 0, { sel: ['off', 'low-pass', 'high-pass', 'band-pass', 'notch'] }],
];
/* these switch the chain on; the others only shape an effect that is on */
export const FXAMT = ['fxPitch', 'fxDrive', 'fxCrush', 'fxRing', 'fxChorus', 'fxChop', 'fxEcho', 'fxSpace', 'fxFilt'];
export const isNeutral = v => FXAMT.every(k => Math.abs(v[k]) < 0.005);

export const FXPRE = {
  CLEAN: {},
  DEEP: { fxPitch: -12, fxDrive: 0.25, fxFilt: 1, fxCut: 1100 },
  RADIO: { fxFilt: 3, fxCut: 1400, fxReso: 1.6, fxDrive: 0.35, fxCrush: 0.3 },
  UNDERWATER: { fxFilt: 1, fxCut: 420, fxReso: 5, fxChorus: 0.8, fxSpace: 0.35 },
  METAL: { fxRing: 0.85, fxRingHz: 310, fxSpace: 0.25 },
  MACHINE: { fxChop: 0.95, fxRate: 4, fxDrive: 0.4, fxCrush: 0.4 },
  GHOST: { fxPitch: 12, fxEcho: 0.55, fxEchoT: 0.36, fxEchoF: 0.65, fxSpace: 0.7 },
  SHATTER: { fxPitch: 7, fxCrush: 0.6, fxEcho: 0.7, fxEchoT: 0.05, fxEchoF: 0.8 },
};
export const fxValues = name => Object.assign(Object.fromEntries(FXP.map(p => [p[0], p[4]])), FXPRE[name]);

/* saturation; the output is turned down as the drive goes up, so it gets denser more than louder */
export function driveC(a, n = 2049) { const k = 1 + a * 24, c = new Float32Array(n), g = 1 / (1 + a * 1.6); for (let i = 0; i < n; i++) { const x = i / ((n - 1) / 2) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k) * g; } return c; }
/* quantises the level in dB steps (1..20 dB), so quiet sounds are crushed as much as loud ones; below -66 dB is silence */
export function crushC(a, n = 8193) {
  const st = 1 + a * 19, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / ((n - 1) / 2) - 1, m = Math.abs(x), db = 20 * Math.log10(m + 1e-12); c[i] = db < -66 ? 0 : Math.sign(x) * Math.min(1, Math.pow(10, Math.round(db / st) * st / 20)); }
  return c;
}
/* two-tap delay-line pitch shifter: how fast the taps sweep (Hz) and in which direction, for a grain of W seconds */
export function shiftRate(semi, W) { const r = Math.pow(2, clamp(semi, -24, 24) / 12); return { hz: Math.abs(1 - r) / W, dir: r > 1 ? -1 : 1 }; }
