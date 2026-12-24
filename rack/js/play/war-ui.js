/* The ARMY SOUNDS panel: one button per sound, STOP ALL, and the lights of the running loops. */
import { E } from '../core/registry.js';
import { state } from '../core/state.js';
import { $, dh } from '../ui/dom.js';
import { noteOn } from './pads.js';
import { LOOPS, warStopAll } from './war.js';
import { WAR } from './war-bank.js';

/* one press: plays a one-shot, or switches a loop on / off */
export function warHit(i, vel) {
  const w = WAR[i]; if (!w) return false;
  const ok = noteOn(i, w.loop && LOOPS.has(i) ? 0 : vel, 'war');
  if (!ok) $('#status').textContent = 'Press POWER ON first.';
  if (ok && !w.loop) document.querySelectorAll(`[data-w="${i}"]`).forEach(b => { b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 180); });
  paintWar(); return ok;
}
export function paintWar() { document.querySelectorAll('[data-w]').forEach(b => { const on = LOOPS.has(+b.dataset.w); if ((b.getAttribute('aria-pressed') === 'true') !== on && WAR[b.dataset.w].loop) b.setAttribute('aria-pressed', on); }); }

export function initWar() {
  const box = document.createElement('div'); box.className = 'wbank'; const row = (t, lo) => `<div class="wrow" role="group" aria-label="${t}"><span>${t}</span>` + WAR.map((w, i) => !!w.loop === lo ? `<button type="button" data-w="${i}" class="${lo ? 'loop' : ''}"${lo ? ' aria-pressed="false"' : ''}>${w.n}</button>` : '').join('') + (lo ? '<button type="button" class="wstop">STOP ALL</button>' : '') + '</div>';
  box.innerHTML = row('ONCE', false) + row('RUNNING', true);
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.w) warHit(+b.dataset.w, E('war.vel')); else { [...LOOPS.keys()].forEach(i => noteOn(i, 0, 'war')); warStopAll(); paintWar(); } };
  dh('war').querySelector('.dh').after(box);
  setInterval(() => { if (state.tab === 'play') paintWar(); }, 200);
}
