/* Pure: which recorded clips are heard, and their mixdown to one stereo pair. No DOM, no audio. */

/* a CH clip that is already inside the MASTER bounce stays silent while a MASTER clip plays, so nothing is doubled */
export function heardClips(clips, laneAudible) {
  const on = clips.filter(c => !c.mute && laneAudible(c.lane)), master = on.some(c => c.lane === 'master');
  return on.filter(c => !(master && c.inMaster));
}

/* one stereo pair from the clips' trimmed parts, without the silence before the first one; a looped clip is written once.
   Scaled down only if the sum would clip. */
export function mixdown(clips, sr) {
  if (!clips.length) return null;
  const t0 = Math.min(...clips.map(c => c.start)), n = Math.round((Math.max(...clips.map(c => c.start + c.dur)) - t0) * sr);
  if (n <= 0) return null;
  const out = [new Float32Array(n), new Float32Array(n)];
  clips.forEach(c => {
    const at = Math.round((c.start - t0) * sr), len = Math.min(n - at, Math.round(c.dur * sr)), step = c.sr / sr, from = c.off * c.sr;
    out.forEach((o, k) => {
      const a = c.ch[Math.min(k, c.ch.length - 1)], last = a.length - 1;
      for (let i = 0; i < len; i++) { const p = from + i * step, j = Math.floor(p); if (j > last) break; o[at + i] += a[j] + (a[Math.min(j + 1, last)] - a[j]) * (p - j); }
    });
  });
  let pk = 0; out.forEach(o => { for (let i = 0; i < n; i++) { const v = Math.abs(o[i]); if (v > pk) pk = v; } });
  if (pk > 0.99) out.forEach(o => { for (let i = 0; i < n; i++) o[i] *= 0.99 / pk; });
  return out;
}
