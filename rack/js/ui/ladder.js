/* Video screen source IMAGES: the hope-ladder pictures as a background (assets/ladder, made by tools/gen_images.py),
   with the audio waveform drawn on top. No generative AI at run time: only crossfades, wipes, noise dissolves, a slow zoom and
   pan, and film grain. Data motifs: density -> drifting specks, latitude -> colour temperature, new events -> faint rings.
   Reads the page's frame state only; if the pictures are missing it draws a plain gradient, so the wave is always there. */
import { fx } from '../audio/engine.js';
import { state } from '../core/state.js';
import { hopeV, smooth, stepFor, mulberry32, groupBySteps, nearestWithImages } from '../data/ladder.js';

export const NAMES = ['void', 'ash', 'cold', 'rubble-dust', 'thaw', 'dawn', 'green', 'warm', 'open'];
export const SHOW = [12, 20], FADE = 3, ZOOM = 40;                   // seconds on screen (min, max), transition, zoom cycle

export function createLadder(W, H) {
  const base = new URL('../assets/ladder/', location.href).href;
  let byStep = null, V = null, step = -1, shown = -1, cur = null, prev = null, tr = { t0: -99, type: 0 }, nextAt = 0, seed = 20261220, rnd = mulberry32(seed), vis = mulberry32(seed ^ 0x9e3779b9), lastNow = null;      // vis: visual noise only, never Math.random (the sound code owns that)
  const cache = new Map();
  const grain = document.createElement('canvas'); grain.width = grain.height = 96;
  { const g = grain.getContext('2d'), d = g.createImageData(96, 96); for (let i = 0; i < d.data.length; i += 4) { const v = 90 + vis() * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }
  const cells = Array.from({ length: 16 * 9 }, () => vis());                    // dissolve thresholds

  fetch(base + 'manifest.json').then(r => r.ok ? r.json() : null).then(m => { if (m) byStep = groupBySteps(m); }).catch(() => {});
  const load = file => { let e = cache.get(file); if (!e) { e = { img: new Image(), ok: false }; e.img.onload = () => { e.ok = true; }; e.img.src = base + file; cache.set(file, e); } return e; };

  function layer(g, L, now, alpha) {
    const im = L.e.img, s = Math.max(W / im.naturalWidth, H / im.naturalHeight), k = (now - L.born) / ZOOM, z = 1.04 + 0.10 * (L.dir > 0 ? Math.min(1, k) : 1 - Math.min(1, k));
    const w = im.naturalWidth * s * z, h = im.naturalHeight * s * z, px = Math.sin(L.born + k * 0.9) * (w - W) / 2, py = Math.cos(L.born * 1.7 + k * 0.7) * (h - H) / 2;
    g.globalAlpha = alpha; g.drawImage(im, (W - w) / 2 + px, (H - h) / 2 + py, w, h); g.globalAlpha = 1;
  }
  function pick(now) {
    if (!byStep) return;
    const st = nearestWithImages(byStep, step); if (st < 0) return;
    const list = byStep[st].filter(f => !cur || f !== cur.file), f = list[Math.floor(rnd() * list.length)] || byStep[st][0], e = load(f);
    if (!e.ok) return;                                                                      // try again next frame once it has loaded
    prev = cur; cur = { file: f, e, born: now, dir: rnd() < 0.5 ? 1 : -1 }; shown = st; tr = { t0: now, type: Math.floor(rnd() * 3) };
    nextAt = now + SHOW[0] + rnd() * (SHOW[1] - SHOW[0]);
  }

  function render(g, f) {
    const now = f.time, dt = lastNow == null ? 0.033 : Math.min(0.2, Math.max(0, now - lastNow)); lastNow = now;
    const dark = (f.feeds && f.feeds.darkness) || 0, target = hopeV(dark, f.H || 0);
    V = V == null ? target : smooth(V, target, dt, 20); step = stepFor(V, step);
    if (byStep && (now >= nextAt || (step !== shown && now - tr.t0 > FADE + 1 && nearestWithImages(byStep, step) !== shown))) pick(now);

    // background: picture(s), or a plain gradient while there are none
    if (cur && cur.e.ok) {
      const t = Math.min(1, (now - tr.t0) / FADE);
      if (prev && prev.e.ok && t < 1) {
        layer(g, prev, now, 1);
        if (tr.type === 0) layer(g, cur, now, t);
        else if (tr.type === 1) { g.save(); g.beginPath(); g.rect(0, 0, W * t, H); g.clip(); layer(g, cur, now, 1); g.restore(); }
        else { g.save(); g.beginPath(); for (let y = 0; y < 9; y++) for (let x = 0; x < 16; x++) if (cells[y * 16 + x] < t * 1.15) g.rect(x * W / 16, y * H / 9, W / 16 + 1, H / 9 + 1); g.clip(); layer(g, cur, now, 1); g.restore(); }
      } else layer(g, cur, now, 1);
    } else { const k = Math.round(20 + V * 70), gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, `rgb(${k},${k},${k + 8})`); gr.addColorStop(1, `rgb(${k >> 1},${k >> 1},${(k >> 1) + 6})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }

    // data motifs, kept faint: colour temperature from latitude, specks from density, rings for new events
    const lat = (f.feeds && f.feeds.latitude) || 0.5, warm = [255, 170, 95], cool = [95, 150, 255], c = warm.map((w, i) => Math.round(w + (cool[i] - w) * lat));
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},0.35)`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
    const dens = (f.feeds && f.feeds.density) || 0, n = Math.round(dens * 36);
    g.fillStyle = 'rgba(255,255,255,0.28)'; for (let i = 0; i < n; i++) { const a = (Math.sin(i * 12.9898) * 43758.5453) % 1, b = (Math.sin(i * 78.233) * 12345.678) % 1; g.fillRect(((Math.abs(a) * W + now * (6 + i % 7)) % W), ((Math.abs(b) * H - now * (3 + i % 5) + H * 4) % H), 1.5, 1.5); }
    g.lineWidth = 1; (f.events || []).forEach(e => { if (e.age > 8) return; const x = (e.lon + 180) / 360 * W, y = (1 - (e.lat + 90) / 180) * H; g.strokeStyle = `rgba(255,255,255,${0.30 * (1 - e.age / 8)})`; g.beginPath(); g.arc(x, y, 3 + e.age * 4, 0, 6.2832); g.stroke(); });

    // film grain, then a soft vignette so the wave reads
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.16; const ox = Math.floor(vis() * 96), oy = Math.floor(vis() * 96);
    for (let y = -oy; y < H; y += 96) for (let x = -ox; x < W; x += 96) g.drawImage(grain, x, y); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);

    // the wave stays on top
    g.lineJoin = 'round'; g.beginPath();
    if (state.ctx && fx.an) { fx.an.getFloatTimeDomainData(fx.sbuf); for (let i = 0; i < fx.sbuf.length; i++) { const x = i / fx.sbuf.length * W, y = H / 2 - fx.sbuf[i] * H * 0.45; i ? g.lineTo(x, y) : g.moveTo(x, y); } } else { g.moveTo(0, H / 2); g.lineTo(W, H / 2); }
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 5; g.stroke();
    g.strokeStyle = '#8ff0f4'; g.lineWidth = 2; g.shadowColor = '#3fd0d8'; g.shadowBlur = 8; g.stroke(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.font = '11px ui-monospace,monospace'; g.fillText(`V ${V.toFixed(2)}  ${step}  ${NAMES[step] || ''}${byStep ? '' : '  (no pictures)'}`, 10, H - 10);
  }
  return { render, get V() { return V; }, get step() { return step; }, get shown() { return shown; }, get ready() { return !!byStep; }, reseed(s) { seed = s >>> 0; rnd = mulberry32(seed); vis = mulberry32(seed ^ 0x9e3779b9); } };
}
