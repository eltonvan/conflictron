/* The SYNTH device's extra controls: a row of quick sounds (they set every knob) and a panic button. */
import { base } from '../core/registry.js';
import { syncUI } from '../ui/rack-builder.js';
import { $, dh } from '../ui/dom.js';
import { SYNTH_PRESETS, presetValues } from './synth-math.js';
import { synthAllOff } from './synth.js';

export function applySynthPreset(name) {
  Object.entries(presetValues(name)).forEach(([k, v]) => { base['synth.' + k] = v; });
  syncUI();
  document.querySelectorAll('.synpre button[data-q]').forEach(b => b.setAttribute('aria-pressed', b.dataset.q === name));
}

/* Runs once, after the rack is built (see main.js). */
export function initSynthUi() {
  const d = dh('synth'); if (!d) return;
  const row = document.createElement('div'); row.className = 'pr-row synpre'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Synth quick sounds');
  row.innerHTML = '<span>QUICK SOUND</span>' + Object.keys(SYNTH_PRESETS).map(n => `<button type="button" data-q="${n}" aria-pressed="false">${n}</button>`).join('') + '<button type="button" id="synpanic" title="release every held note">PANIC</button>';
  row.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'synpanic') synthAllOff(); else applySynthPreset(b.dataset.q); };
  d.querySelector('.dh').after(row);
}
