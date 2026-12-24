/* Draws the bleeding keyboard: a canvas over the keys that lets every click through. Visual only, no sound changes. */
import { hooks } from '../core/hooks.js';
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { newBleed, played, step } from '../data/bleed.js';
import { HITS } from './pads.js';
import { HOPEFUL, SYNTH_PATCH } from './sounds.js';

export const BLEED = newBleed(20261224);
let cv, seen = null, last = 0;

/* what one hit does to the mood: the army bank and the conflict patches darken, the hopeful ones and the pads lighten */
function kindOf(h) {
  if (h.src === 'war') return 'conflict';
  if (h.src === 'pad') return 'hope';
  const p = E('keys.patch') | 0;
  return p === SYNTH_PATCH ? 'neutral' : p >= HOPEFUL ? 'conflict' : 'hope';
}
function readHits() {
  const i = HITS.lastIndexOf(seen);
  for (let k = i + 1; k < HITS.length; k++) played(BLEED, kindOf(HITS[k]));
  seen = HITS[HITS.length - 1] || null;
}

function draw(W, H) {
  const g = cv.getContext('2d'), S = BLEED;
  g.clearRect(0, 0, W, H);
  if (!S.film && !S.drips.length) return;
  const front = S.wash * (H + 40) - 20;                                   // everything above the water front is clean
  g.save(); g.beginPath(); g.rect(0, Math.max(0, front), W, H); g.clip();
  g.globalAlpha = 0.86 * (1 - 0.5 * S.wash);                              // thins as the water dilutes it
  const top = 9 * S.film, red = g.createLinearGradient(0, 0, 0, H);
  red.addColorStop(0, '#4a0206'); red.addColorStop(0.5, '#7d060c'); red.addColorStop(1, '#8e0a10');
  g.fillStyle = red;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, top);
  for (let x = W; x >= 0; x -= 12) g.lineTo(x, top + 3 * S.film * (1 + Math.sin(x * 0.07) * Math.sin(x * 0.023)));
  g.closePath(); g.fill();
  for (const d of S.drips) {
    const x = d.x * W, y = d.len * H, w = d.w;
    g.beginPath(); g.moveTo(x - w, 0); g.quadraticCurveTo(x - w * 0.45, top + 8, x - w * 0.38, y);
    g.lineTo(x + w * 0.38, y); g.quadraticCurveTo(x + w * 0.45, top + 8, x + w, 0); g.fill();
    g.beginPath(); g.arc(x, y, w * 0.62, 0, 7); g.fill();                  // the drop at the end
  }
  g.restore();
  if (S.wash > 0) {                                                        // the water itself
    const a = g.createLinearGradient(0, front - 46, 0, front + 16);
    a.addColorStop(0, 'rgba(190,225,255,0)'); a.addColorStop(0.75, 'rgba(190,225,255,.55)'); a.addColorStop(1, 'rgba(235,248,255,0)');
    g.fillStyle = a; g.beginPath(); g.moveTo(0, front - 46); g.lineTo(W, front - 46);
    for (let x = W; x >= 0; x -= 10) g.lineTo(x, front + 9 + 6 * Math.sin(x * 0.05 + front * 0.09));
    g.closePath(); g.fill();
  }
}

function frame() {
  const now = performance.now() / 1000, dt = Math.min(0.1, last ? now - last : 0); last = now;
  readHits();
  if (!(E('keys.bleed') > 0)) { BLEED.drips = []; BLEED.film = BLEED.wash = 0; }
  else step(BLEED, dt, state.srcVal.darkness, state.H);
  const r = cv.getBoundingClientRect(), W = Math.round(r.width), H = Math.round(r.height);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  draw(W, H);
}

/* Runs once, after the keyboard is built (see main.js). */
export function initBleed() {
  cv = document.createElement('canvas'); cv.className = 'kblood'; cv.setAttribute('aria-hidden', 'true');
  document.querySelector('#dev-keys .kb').appendChild(cv);
  const pad = hooks.padDraw;
  hooks.padDraw = () => { pad(); if (state.tab === 'play') frame(); };
}
