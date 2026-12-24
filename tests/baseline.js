/* Identity check for the module refactor (Step 0). Run:  node baseline.js          (compare with baseline.json)
                                                         node baseline.js --update (write baseline.json)
   What it proves, with no real audio device and no real time:
   1. the parameter registry (every id, range, default, order, formatter), presets, default routings, feed list;
   2. the feeds computed from the data at fixed data times;
   3. every voice rendered offline (OfflineAudioContext) with a seeded Math.random: per-device peak, RMS and the RMS envelope
      (0.1 s steps), compared with a tolerance of 1e-4, so any change in the data-to-sound path shows up;
   4. the structure of the built UI (device order, control counts).
   Uses tests/fixtures/data_20261218.json (pinned), not rack/data.json. */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { chromium } = require('playwright-core');
const serve = require('./lib/server');
const FILE = path.join(__dirname, 'baseline.json');
const sha = b => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);

const INIT = `(() => {
  let s = 123456789; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const SECS = 9, SR = 44100;
  window.AudioContext = class extends OfflineAudioContext { constructor() { super(2, SR * SECS, SR); } resume() { return Promise.resolve(); } };
})();`;

/* the feeds are measured on a pinned day (2026-12-18), not on whatever rack/data.json holds today */
const FIXTURE = require('path').join(__dirname, 'fixtures', 'data_20261218.json');

async function cases(url, browser) {
  const out = {}, ids = [null, 'drone', 'pulse', 'shaker', 'strings', 'wood', 'weapons', 'bass', 'sev'];
  ids.forEach(id => { out[id || 'all'] = null; });                      // keeps the order in the file
  const one = async id => {
    const page = await browser.newPage();
    await page.addInitScript(INIT);
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.route('**/data.json', r => r.fulfill({ path: FIXTURE }));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => /loaded/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
    const r = await page.evaluate(async (id) => {
      const R = window.rack, D = R.DATA.core;
      R.hooks.init = () => {}; R.initAudio(); R.setSolo(id);   // the Play Rack graph is covered by play_rack.test.js
       R.setBpm(70);
      const pick = [];
      for (let k = 0; k <= 8; k++) pick.push(...D.filter(e => e[3] === k && !e[14] && !(e[17] > 0)).slice(40, 44));      // 4 events of every kind
      pick.push(...D.filter(e => !e[14] && e[17] > 2 && e[17] <= 12).slice(0, 3));                                      // per-person woodwinds
      pick.push(...D.filter(e => !e[14] && e[17] > 500).slice(0, 1));                                                  // a cumulative swell
      R.controlTick();
      // controlTick glides bus gains from their start value; set the targets at once so a solo case contains only its device
      Object.keys(R.devs).forEach(k => { const g = R.devs[k].in.gain, v = (!id || id === k) ? R.E(k + '.level') : 0; g.cancelScheduledValues(0); g.value = v;
        const s = R.devs[k].send.gain; s.cancelScheduledValues(0); s.value = v / R.PD[k + '.level'].def; });   // the reverb send follows the level
      pick.forEach((e, i) => R.fireEvent(e, 0.3 + i * 0.3));
      for (let i = 0; i < 16; i++) { R.kick(0.3 + i * 0.5, i % 4 ? 0.6 : 1); R.shaker(0.3 + i * 0.5 + 0.25, 0.8); }
      R.controlTick();
      const b = await R.ctx.startRendering(), L = b.getChannelData(0), Rr = b.getChannelData(1);
      let pk = 0, sq = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(Rr[i])); sq += L[i] * L[i] + Rr[i] * Rr[i]; }
      const env = [], W = 4410;      // RMS of every 0.1 s: a fingerprint of the whole render that ignores float noise
      for (let w = 0; w + W <= L.length; w += W) { let s = 0; for (let i = w; i < w + W; i++) s += L[i] * L[i] + Rr[i] * Rr[i]; env.push(+Math.sqrt(s / (2 * W)).toFixed(5)); }
      return { events: pick.length, peak: +pk.toFixed(6), rms: +Math.sqrt(sq / (2 * L.length)).toFixed(6), env };
    }, id);
    out[id || 'all'] = r;
    if (errs.length) out[id || 'all'].errors = errs;
    await page.close();
  };
  for (let i = 0; i < ids.length; i += 3) await Promise.all(ids.slice(i, i + 3).map(one));   // three offline renders at a time
  return out;
}

const TOL = 1e-4;
function renderDiff(a, b) {            // compares two render result sets; returns a list of differences
  const d = [];
  Object.keys(a).forEach(k => {
    if (!b[k]) { d.push(k + ' missing'); return; }
    if (a[k].events !== b[k].events) d.push(k + ' events ' + a[k].events + ' vs ' + b[k].events);
    if (Math.abs(a[k].peak - b[k].peak) > TOL) d.push(k + ' peak ' + a[k].peak + ' vs ' + b[k].peak);
    if (Math.abs(a[k].rms - b[k].rms) > TOL) d.push(k + ' rms ' + a[k].rms + ' vs ' + b[k].rms);
    if (a[k].env.length !== b[k].env.length) d.push(k + ' length');
    else { const m = Math.max(...a[k].env.map((v, i) => Math.abs(v - b[k].env[i]))); if (m > TOL) d.push(k + ' envelope differs by up to ' + m.toFixed(5)); }
  });
  return d;
}

(async () => {
  const { server, url } = await serve();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/data.json', r => r.fulfill({ path: FIXTURE }));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /loaded/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });
  const res = { };
  const reg = await page.evaluate(() => { const R = window.rack; return JSON.stringify({
    dev: R.DEV.map(d => ({ id: d.id, title: d.title, play: !!d.play, note: d.note, params: d.params.concat(d.fx || []).map(p => [p[0], p[1], p[2], p[3], p[4], Object.fromEntries(Object.entries(p[5] || {}).map(([k, v]) => [k, typeof v === 'function' ? v.toString() : v]))]) })),
    presets: R.PRESETS, defmod: R.DEFMOD, src: R.SRC, kinds: R.KINDS }); });
  res.registry = { hash: sha(reg), devices: JSON.parse(reg).dev.map(d => d.id + ':' + d.params.length).join(' ') };
  res.feeds = await page.evaluate(() => { const R = window.rack, o = {}; for (const t of [400, 736, 900, 1200]) { R.jumpTo(t); R.updateSources(0); o[t] = Object.fromEntries(Object.entries(R.srcVal).map(([k, v]) => [k, +v.toFixed(6)])); } return o; });
  res.ui = await page.evaluate(() => ({
    out: [...document.querySelectorAll('#rackOut > *')].map(e => e.id || e.className).join(' '), panels: [...document.querySelectorAll('.panel > .dev')].map(e => e.id).join(' '),
    rack: [...document.querySelectorAll('#rack > *')].map(e => e.id || e.className).join(' '),
    play: [...document.querySelectorAll('#rackPlay > *')].map(e => e.id || e.className).join(' '),
    knobs: document.querySelectorAll('.k').length, faders: document.querySelectorAll('.fcol').length, selects: document.querySelectorAll('.s').length, toggles: document.querySelectorAll('.lb').length,
    inputs: document.querySelectorAll('input[data-k]').length, tabs: document.querySelectorAll('[role=tab]').length }));
  res.render = await cases(url, browser);
  const again = await cases(url, browser);
  res.deterministic = renderDiff(res.render, again).length === 0;
  renderDiff(res.render, again).forEach(d => console.log('  differs between runs:', d));
  res.pageErrors = errs;
  await browser.close(); server.close();
  if (process.argv.includes('--update')) { fs.writeFileSync(FILE, JSON.stringify(res, null, 1) + '\n'); console.log('baseline written'); }
  const base = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : null;
  console.log('registry', res.registry.hash, '| deterministic render:', res.deterministic);
  Object.entries(res.render).forEach(([k, v]) => console.log(' ', k.padEnd(8), 'events', v.events, 'peak', v.peak, 'rms', v.rms));
  let bad = 0; const cmp = (name, a, b) => { const same = JSON.stringify(a) === JSON.stringify(b); if (!same) { bad++; console.log('DIFF', name); } return same; };
  if (base && !process.argv.includes('--update')) {
    cmp('registry', res.registry, base.registry); cmp('feeds', res.feeds, base.feeds); { const d = renderDiff(res.render, base.render); if (d.length) { bad++; d.forEach(x => console.log('DIFF render:', x)); } }
    cmp('panels', [res.ui.out, res.ui.panels], [base.ui.out, base.ui.panels]);
    const { knobs, faders, selects, toggles, inputs, tabs, rack, play } = res.ui; const b = base.ui;
    cmp('ui structure', { knobs, faders, selects, toggles, inputs, tabs, rack, play }, { knobs: b.knobs, faders: b.faders, selects: b.selects, toggles: b.toggles, inputs: b.inputs, tabs: b.tabs, rack: b.rack, play: b.play });
    console.log(bad ? bad + ' difference(s) from baseline.json' : 'identical to baseline.json');
  }
  if (!res.deterministic) console.log('WARNING: two renders differ, the hash comparison is not reliable');
  if (res.pageErrors.length) { console.log('page errors:', res.pageErrors); bad++; }
  process.exit(bad || !res.deterministic ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
