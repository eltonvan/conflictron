/* One panel for many devices: a row of tabs with small meters, one device open at a time. The devices themselves are
   ordinary <rack-device> elements (same ids, same knobs), so presets, modulation and recording do not know about it.
   Also builds the EFFECTS row under a sound (d.fx) with its quick settings. */
import { FXPRE, fxValues } from '../audio/chain-math.js';
import { PHRASE, hear } from '../devices/audition.js';
import { DEV, PD, base, ui } from '../core/registry.js';
import { fromN } from '../core/params.js';
import { state } from '../core/state.js';
import { esc } from '../core/util.js';
import { makeKnob, makeSelect } from './controls.js';
import { $ } from './dom.js';
import { meters } from './meters.js';

export const PANELS = {
  sounds: { title: 'SOUND PANEL', host: '#rack', ids: ['drone', 'pulse', 'shaker', 'strings', 'wood', 'weapons', 'bass', 'sev', 'data', 'mod'], gap: 'data' },
  setup: { title: 'INPUTS, ROUTING, HOPE, SEQUENCER', host: '#rackPlay', ids: ['in1', 'in2', 'bassPlay', 'play', 'route', 'hope', 'seq'] },
};
const SHORT = { pulse: 'BASS DRUM', shaker: 'SHAKER', strings: 'STRINGS', wood: 'WOODWIND', bass: 'OCCUPATION', sev: 'BRASS', data: 'DATA IN', in1: 'CH1 MIC', in2: 'CH2 BASS', bassPlay: 'PLAY MIX', play: 'MONITOR', route: 'PATCH BAY', hope: 'HOPE', seq: 'SEQUENCER' };
export const panelOf = id => Object.keys(PANELS).find(p => PANELS[p].ids.includes(id));

export function showDevice(id) {
  const p = panelOf(id); if (!p) return;
  PANELS[p].ids.forEach(d => { const on = d === id; $('#dev-' + d).hidden = !on; const t = $('#ptab-' + d); t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
}
/* moves the finished devices of a panel into it */
export function buildPanels() {
  Object.entries(PANELS).forEach(([pid, P]) => {
    const box = document.createElement('section'); box.className = 'panel'; box.id = 'panel-' + pid;
    const bar = document.createElement('div'); bar.className = 'ptabs'; bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', P.title);
    P.ids.forEach(id => {
      if (id === P.gap) { const s = document.createElement('span'); s.className = 'pgap'; bar.appendChild(s); }
      const b = document.createElement('button'), d = DEV.find(x => x.id === id); b.type = 'button'; b.id = 'ptab-' + id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'dev-' + id); b.title = d.title;
      b.innerHTML = `<b>${esc(SHORT[id] || d.title)}</b><span class="pm" aria-hidden="true"><i></i></span>`; b.style.setProperty('--c', d.color); b.onclick = () => showDevice(id);
      if (meters[id]) meters[id].mini = b.querySelector('.pm i'); else b.querySelector('.pm').style.visibility = 'hidden';
      bar.appendChild(b);
    });
    bar.addEventListener('keydown', e => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; e.preventDefault(); const i = P.ids.findIndex(d => $('#ptab-' + d).getAttribute('aria-selected') === 'true'), n = P.ids[(i + k + P.ids.length) % P.ids.length]; showDevice(n); $('#ptab-' + n).focus(); });
    $(P.host).appendChild(box); box.appendChild(bar); P.ids.forEach(id => { const el = $('#dev-' + id); el.setAttribute('role', 'tabpanel'); box.appendChild(el); });
    showDevice(P.ids[0]);
  });
}

export function applyFx(id, name, sync) { Object.entries(fxValues(name)).forEach(([k, v]) => { base[id + '.' + k] = v; }); sync(); }

let rep = 0, repId = null;
function repeat(id, btn) {
  const same = repId === id; clearInterval(rep); rep = 0; repId = null; document.querySelectorAll('[data-rep]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  if (same || !hear(id)) { if (!same) $('#status').textContent = 'Press POWER ON first.'; return; }
  repId = id; btn.setAttribute('aria-pressed', 'true'); rep = setInterval(() => { if (state.running) hear(id); }, 60000 / state.curBpm * 4);
}
/* the EFFECTS row of one sound */
export function fxRow(d, refresh, sync) {
  const box = document.createElement('div'); box.className = 'fxr'; const top = document.createElement('div'); top.className = 'fxtop';
  const can = !!PHRASE[d.id];
  top.innerHTML = (can ? '<button type="button" class="hear" data-hear title="play a short phrase of this sound now">&#9654; HEAR</button><button type="button" data-rep aria-pressed="false" title="play it again and again while you turn the knobs">REPEAT</button>' : '')
    + '<span>EFFECTS</span>' + Object.keys(FXPRE).map(n => `<button type="button" data-fx="${n}">${n}</button>`).join('');
  top.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.fx) applyFx(d.id, b.dataset.fx, sync); else if ('rep' in b.dataset) repeat(d.id, b); else if (!hear(d.id)) $('#status').textContent = 'Press POWER ON first.'; };
  const cells = document.createElement('div'); cells.className = 'cells';
  d.fx.forEach(p => { const key = d.id + '.' + p[0], pd = PD[key], r = pd.o.sel ? makeSelect(key, pd) : makeKnob(key, pd); cells.appendChild(r.cell); ui[key] = r.u; if (r.u.rng) r.u.rng.oninput = () => { base[key] = fromN(pd, r.u.rng.value / 1000); refresh(key); }; });
  box.append(top, cells); return box;
}
