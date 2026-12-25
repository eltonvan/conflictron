/* Pure logic of the hope-ladder screen (no DOM, no canvas): which ladder step to show and the seeded randomness.
   Interim rule (the playing analysis of Part A will replace the inputs): V = 0.6*(1 - darkness) + 0.4*H, where darkness is the
   data feed (negative tone of the recent events) and H is the hope value from the Play Rack. See docs/SOUND_MAPPING.md. */
export const clamp01 = x => Math.min(1, Math.max(0, x));

/** target V (0 = darkest ladder step, 1 = most hopeful) */
export const hopeV = (darkness, H) => clamp01(0.6 * (1 - clamp01(darkness)) + 0.4 * clamp01(H));

/** exponential smoothing with time constant tau seconds */
export const smooth = (prev, x, dt, tau) => prev + (x - prev) * (1 - Math.exp(-dt / tau));

/** ladder step for a smoothed V. Switches only when V has moved more than `hyst` steps away from the current step,
 *  so the picture does not flicker between two steps. */
export function stepFor(V, cur, n = 9, hyst = 0.7) {
  const t = clamp01(V) * (n - 1);
  return cur == null || cur < 0 || Math.abs(t - cur) > hyst ? Math.round(t) : cur;
}

/** seeded random numbers (mulberry32), so a session with the same seed shows the same pictures */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** manifest.json -> list of image files per step (index = step) */
export function groupBySteps(manifest, n = 9) {
  const out = Array.from({ length: n }, () => []);
  for (const m of (manifest && manifest.images) || []) if (m.step >= 0 && m.step < n) out[m.step].push(m.file);
  return out;
}

/** nearest step that has images, looking toward the middle of the ladder first */
export function nearestWithImages(byStep, step) {
  for (let d = 0; d < byStep.length; d++) for (const s of [step - d, step + d]) if (byStep[s] && byStep[s].length) return s;
  return -1;
}
