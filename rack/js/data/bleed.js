/* Pure logic of the bleeding keyboard (drawn by play/bleed.js). No DOM, no audio.
   dread = darkness of the data + what was just played - hope. Above BLEED_AT blood runs from the top; below WASH_AT
   water comes down and takes it away; in between it stays as it is. All positions are fractions of the keyboard. */
import { clamp } from '../core/util.js';
import { mulberry32 } from './ladder.js';

export const BLEED_AT = 0.6, WASH_AT = 0.4, WASH_S = 7, DECAY_S = 25, MAX_DRIPS = 70;
export const PUSH = { conflict: 0.12, hope: -0.15, neutral: 0 };
export const dreadOf = (darkness, H, push) => clamp(darkness + push - 0.8 * H, 0, 1);

export const newBleed = (seed = 1) => ({ rnd: mulberry32(seed), push: 0, dread: 0, film: 0, wash: 0, next: 0, drips: [] });
export const played = (S, kind) => { S.push = clamp(S.push + (PUSH[kind] || 0), -1, 1); };

function clear(S) { S.drips = []; S.film = 0; S.wash = 0; S.next = 0; }
export function step(S, dt, darkness, H) {
  S.push *= Math.exp(-dt / DECAY_S);
  S.dread = dreadOf(darkness, H, S.push);
  if (S.dread > BLEED_AT) {
    const x = (S.dread - BLEED_AT) / (1 - BLEED_AT);
    if (S.wash > 0) clear(S);                                                     // fresh blood after a wash starts clean
    S.film = Math.min(1, S.film + dt / 6);
    S.next -= dt;
    if (S.next <= 0 && S.drips.length < MAX_DRIPS) {
      S.drips.push({ x: S.rnd(), len: 0, max: 0.25 + S.rnd() * 0.75, v: 0.02 + S.rnd() * 0.05, w: 2.5 + S.rnd() * 5 });
      S.next = 1.4 - 1.15 * x;
    }
    S.drips.forEach(d => { d.len = Math.min(d.max, d.len + d.v * (0.5 + x) * dt * (1 - 0.6 * d.len / d.max)); });   // slows as it runs out
  } else if (S.dread < WASH_AT && (S.film > 0 || S.drips.length)) {
    S.wash += dt / WASH_S * (1 + (WASH_AT - S.dread));
    if (S.wash >= 1) clear(S);
  }
  return S;
}
