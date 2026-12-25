/* Sound panel, effect chain, army bank, keyboard drag, pads: headless Chrome. Run: cd tests && node panel.test.js
   The four parts are independent pages and run at the same time. `--shots` also writes docs/screens/. */
const path = require('path');
const { chromium } = require('playwright-core');
const serve = require('./lib/server');
let pass = 0, fail = 0; const lines = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const { server, url } = await serve();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const part = async (name, tab, fn) => {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(), log = [name], errs = [];
    const ok = (c, m, x) => { c ? pass++ : fail++; log.push((c ? '  ok   ' : '  FAIL ') + m + (c || x === undefined ? '' : '  -> ' + JSON.stringify(x))); };
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (!serve.expected(m) && ['error', 'warning'].includes(m.type()) && !/setTargetAtTime|Nyquist|willReadFrequently/.test(m.text())) errs.push(m.text()); });
    try {
      await page.goto(url); await page.waitForFunction(() => /loaded/.test(document.querySelector('#status').textContent));
      if (tab === 'play') await page.click('#tabPlay');
      await page.click('#power'); await page.waitForFunction(() => PLAYRACK.ready);
      await page.click('#play');                                                       // pause the data: only what the test plays is heard
      const set = (k, v) => page.evaluate(([k, v]) => { const R = rack, u = R.ui[k]; if (u.sel) { u.sel.value = v; u.sel.dispatchEvent(new Event('change')); } else { u.rng.value = Math.round(R.toN(R.PD[k], v) * 1000); u.rng.dispatchEvent(new Event('input')); } }, [k, v]);
      const peak = (id, ms) => page.evaluate(async ([id, ms]) => { const d = rack.devs[id]; let p = 0, e = 0, n = 0; const t0 = performance.now(); while (performance.now() - t0 < ms) { d.an.getFloatTimeDomainData(d.buf); for (const v of d.buf) { p = Math.max(p, Math.abs(v)); e += v * v; n++; } await new Promise(r => setTimeout(r, 12)); } return { p, rms: Math.sqrt(e / n) }; }, [id, ms]);
      await fn({ page, ok, set, peak });
    } catch (e) { ok(false, 'crashed: ' + e.message.split('\n')[0]); }
    ok(errs.length === 0, 'no console errors', errs); lines.push(log.join('\n')); return page;
  };
  const one = part('A. sound panel (RACK)', 'rack', async ({ page, ok, set, peak }) => {
    const l = await page.evaluate(() => ({ y: ['#dev-fx', '#mon', '#panel-sounds'].map(s => document.querySelector(s).getBoundingClientRect().top), vis: [...document.querySelectorAll('#panel-sounds > .dev')].filter(e => e.offsetHeight).map(e => e.id), tabs: document.querySelectorAll('#panel-sounds [role=tab]').length }));
    ok(l.y[0] < l.y[2] && l.y[2] < l.y[1], 'the OUTPUT device is on top, then the sound panel, then the data monitor', l); ok(l.vis.join() === 'dev-drone' && l.tabs === 10, 'one panel, 10 tabs, one device open', l);
    for (const id of ['pulse', 'shaker', 'strings', 'wood', 'weapons', 'bass', 'sev']) {
      await page.click('#ptab-' + id); const pk = peak(id, 1500); await page.click(`#dev-${id} [data-hear]`); const r = await pk;
      ok(r.p > 0.004 && r.p < 1 && await page.evaluate(id => document.querySelector('#dev-' + id).offsetHeight > 0, id), `${id}: its tab opens it and HEAR plays it (peak ${r.p.toFixed(3)})`);
    }
    await sleep(2500); await page.click('#ptab-strings'); await page.click('#dev-strings [data-fx="DEEP"]');
    ok(await page.evaluate(() => rack.base['strings.fxPitch'] === -12 && rack.base['strings.fxFilt'] === 1), 'a quick setting sets the effect knobs');
    await page.click('#dev-strings [data-fx="CLEAN"]'); ok(await page.evaluate(() => rack.base['strings.fxPitch'] === 0), 'CLEAN sets them back');
    await page.click('#ptab-weapons'); await page.click('#dev-weapons [data-m]'); await sleep(900);
    const listen = () => page.evaluate(async () => { const R = rack, d = R.devs.weapons, an = R.ctx.createAnalyser(), b = new Float32Array(2048); let bus = 0, send = 0; d.send.connect(an); R.hear('weapons'); const t0 = performance.now();
      while (performance.now() - t0 < 1500) { an.getFloatTimeDomainData(b); for (const v of b) send = Math.max(send, Math.abs(v)); d.an.getFloatTimeDomainData(d.buf); for (const v of d.buf) bus = Math.max(bus, Math.abs(v)); await new Promise(r => setTimeout(r, 12)); } d.send.disconnect(an); return { bus: +bus.toFixed(4), send: +send.toFixed(4) }; });
    const m0 = await listen(); await page.click('#dev-weapons [data-m]'); await sleep(600); const m1 = await listen();
    ok(m0.bus < 0.002 && m0.send < 0.002 && m1.bus > 0.05 && m1.send > 0.01, 'a muted sound is silent, in the mix and in the reverb', [m0, m1]);
  });
  const two = part('B. army sounds', 'play', async ({ page, ok, set, peak }) => {
    const W = await page.evaluate(() => PLAYRACK.WAR);
    for (let i = 0; i < W.length; i++) {
      const pk = peak('war', W[i].loop ? 1300 : [2, 7].includes(i) ? 2900 : 1500); await page.click(`.wbank [data-w="${i}"]`); const r = await pk;
      if (W[i].loop) { ok(r.p > 0.02 && r.p < 0.98 && (await page.evaluate(() => PLAYRACK.warLoops())).join() === String(i), `${W[i].n} runs (peak ${r.p.toFixed(2)}, rms ${r.rms.toFixed(3)})`, r); await page.click(`.wbank [data-w="${i}"]`); await sleep(500); }
      else { ok(r.p > 0.02 && r.p < 0.98, `${W[i].n} plays (peak ${r.p.toFixed(2)}, rms ${r.rms.toFixed(3)})`, r); await sleep(i === 7 || i === 3 ? 2200 : 700); }
    }
    ok((await page.evaluate(() => PLAYRACK.warLoops().length)) === 0, 'pressing a loop again stops it');
    await page.click('.wbank [data-w="9"]'); await page.click('.wbank [data-w="11"]'); await page.click('.wbank .wstop'); await sleep(1500);
    const q = await peak('war', 300); ok(q.p < 0.003 && !(await page.evaluate(() => document.querySelector('.wbank [aria-pressed=true]'))), 'STOP ALL silences every loop', q);
  });
  const three = part('C. keyboard and pads', 'play', async ({ page, ok, set }) => {
    const kb = () => page.evaluate(() => { const r = document.querySelector('.kb').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }), hits = () => page.evaluate(() => PLAYRACK.HITS.map(h => h.midi)), clr = () => page.evaluate(() => { PLAYRACK.HITS.length = 0; });
    const k = await kb(), cx = i => k.x + k.w * (i + 0.5) / 22, y = k.y + k.h * 0.85; ok(k.h >= 200, 'the keyboard is large (' + Math.round(k.w) + ' x ' + Math.round(k.h) + ' px)');
    const drag = async (a, b, steps) => { await page.mouse.move(cx(a), y); await page.mouse.down(); await page.mouse.move(cx(b), y, { steps }); await sleep(80); };
    const run = [48, 50, 52, 53, 55, 57, 59, 60];
    await clr(); await drag(7, 14, 20); await page.mouse.up(); ok((await hits()).join() === run.join(), 'dragging slides over the keys C3..C4', await hits());
    await clr(); await drag(7, 14, 1); await page.mouse.up(); ok((await hits()).join() === run.join(), 'a very fast drag skips no key', await hits());
    await page.click('.kpatch button[data-p="10"]'); await sleep(150);
    await drag(7, 11, 10); const s1 = await page.evaluate(() => PLAYRACK.synthActive()); await page.mouse.up(); ok(s1 === 1, 'slide: only the last key sounds', s1);
    await set('keys.drag', 2); await sleep(150); await drag(7, 11, 10); const s2 = await page.evaluate(() => PLAYRACK.synthActive()); await page.mouse.up(); await sleep(100); const s3 = await page.evaluate(() => PLAYRACK.synthActive()); ok(s2 === 5 && s3 === 0, 'hold: all touched keys sound until the mouse is released', [s2, s3]);
    await set('keys.drag', 0); await sleep(150); await clr(); await drag(7, 11, 10); await page.mouse.up(); ok((await hits()).length === 1, 'one key only: dragging does nothing');
    await set('keys.chord', 3); await sleep(150); await clr(); await page.mouse.click(cx(7), y); ok((await hits()).join() === '48,51,55' && (await page.evaluate(() => PLAYRACK.synthActive())) === 0, 'one key plays a minor chord, and lets all of it go', await hits());
    await set('pad.rep', 2); await sleep(150); await clr(); await page.keyboard.down('z'); await sleep(1300); await page.keyboard.up('z'); const n = (await hits()).length; await sleep(600); ok(n >= 4 && (await hits()).length === n, 'a held pad repeats in time and stops when released (' + n + ' hits)');
    await set('pad.mode', 2); await set('pad.xy', 2); await sleep(150); const xy = page.locator('.xy'); await xy.scrollIntoViewIfNeeded(); const b = await xy.boundingBox(); await page.mouse.click(b.x + b.width * 0.25, b.y + b.height * 0.2);
    const f = await page.evaluate(() => [rack.base['war.fxPitch'], rack.base['war.fxEcho'], rack.base['pad.fxEcho']]); ok(Math.abs(f[0] + 12) <= 1 && Math.abs(f[1] - 0.8) < 0.03 && f[2] === 0, 'the XY pad moves two effects of the sound the pads play', f);
  });
  const four = part('D. every effect is heard', 'play', async ({ page, ok, set }) => {
    const r = await page.evaluate(async () => {                                        // a steady saw through the pad's bus; compares its spectrum with the clean one
      const R = rack; ['drone', 'pulse'].forEach(k => { R.muted[k] = true; });      // only the test tone feeds the reverb
      const c = R.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 220; g.gain.value = 0.2; o.connect(g); g.connect(R.devs.pad.in); o.start();
      const an = c.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.6; R.devs.pad.out.connect(an); const rv = c.createAnalyser(); rv.fftSize = 2048; R.fx.revG.connect(rv);
      const wait = ms => new Promise(r => setTimeout(r, ms)), spec = async () => { const n = 24, a = new Float64Array(700), b = new Float32Array(2048), t = new Float32Array(1024), lv = [], tb = new Float32Array(2048); let rs = 0; for (let i = 0; i < n; i++) { rv.getFloatTimeDomainData(tb); for (const v of tb) rs += v * v; an.getFloatFrequencyData(b); for (let k = 0; k < 700; k++) a[k] += Math.max(-90, b[k]) / n; an.getFloatTimeDomainData(t); let s = 0; for (const v of t) s += v * v; lv.push(Math.sqrt(s / 1024)); await wait(23); } const m = lv.reduce((x, y) => x + y) / n; return { a, sd: Math.sqrt(lv.reduce((x, y) => x + (y - m) ** 2, 0) / n) / m, pk: Math.max(...lv), rv: Math.sqrt(rs / n / 2048) }; };
      await wait(3500); const clean = await spec(), out = {}, dist = s => { let d = 0; for (let k = 0; k < 700; k++) d += Math.abs(s.a[k] - clean.a[k]); return d / 700; };
      const cases = { fxPitch: { fxPitch: 7 }, fxDrive: { fxDrive: 0.7 }, fxCrush: { fxCrush: 0.7 }, fxFilt: { fxFilt: 1, fxCut: 500 }, fxRing: { fxRing: 1, fxRingHz: 300 }, fxChorus: { fxChorus: 1 }, fxChop: { fxChop: 1 }, fxEcho: { fxEcho: 0.9, fxEchoT: 0.031, fxEchoF: 0.8 }, fxSpace: { fxSpace: 1 } };
      for (const [k, v] of Object.entries(cases)) { Object.entries(v).forEach(([q, x]) => { R.base['pad.' + q] = x; }); await wait(550); const s = await spec(); out[k] = { d: +dist(s).toFixed(1), chop: +s.sd.toFixed(2), room: +(s.rv - clean.rv).toFixed(3), pk: +s.pk.toFixed(2) }; Object.keys(v).forEach(q => { R.base['pad.' + q] = R.PD['pad.' + q].def; }); await wait(500); }
      out.back = +dist(await spec()).toFixed(2); return out;
    });
    for (const k of Object.keys(r)) if (k === 'back') ok(r.back < 1, 'all effects at zero: the clean sound is back (' + r.back + ' dB)'); else if (k === 'fxChop') ok(r[k].chop > 0.25, 'chop makes the level jump', r[k]); else if (k === 'fxSpace') ok(r[k].room > 0.015, `space fills the reverb (level ${r[k].room})`, r[k]); else ok(r[k].d > 2 && r[k].pk < 0.95, `${k.slice(2).toLowerCase()} changes the spectrum by ${r[k].d} dB`, r[k]);
  });
  const five = part('E. bleeding keyboard', 'play', async ({ page, ok, set }) => {
    const red = () => page.evaluate(() => { const c = document.querySelector('.kblood'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && d[i] > 2 * d[i + 2]) n++; return n; });
    const hits = (patch, n) => page.evaluate(async ([p, n]) => { rack.base['keys.patch'] = p; await new Promise(r => setTimeout(r, 150)); for (let i = 0; i < n; i++) PLAYRACK.keyHit(48 + i, 0.6); }, [patch, n]);
    await hits(7, 9); await sleep(6000); const a = await red(); ok(a > 1500, 'conflict sounds make the keys bleed (' + a + ' red pixels)');
    await page.locator('.kb').scrollIntoViewIfNeeded(); if (process.argv.includes('--shots')) await page.locator('.kb').screenshot({ path: path.join(__dirname, '..', 'docs', 'screens', 'keys-bleeding.png') });
    await page.evaluate(() => { PLAYRACK.HITS.length = 0; }); const k = await page.locator('.kb').boundingBox(); await page.mouse.click(k.x + k.width / 44, k.y + 30);
    ok((await page.evaluate(() => PLAYRACK.HITS.length)) > 0, 'the keys still take clicks under the blood');
    await hits(4, 14); await sleep(2500); const w = await page.evaluate(() => PLAYRACK.BLEED.wash); ok(w > 0.1, 'hopeful sounds start the wash (' + w.toFixed(2) + ')');
    await sleep(7000); const b = await red(); ok(b === 0, 'the wash leaves the keys clean', b);
    await set('keys.patch', 7); await page.evaluate(() => { rack.base['keys.bleed'] = 0; }); await hits(7, 9); await sleep(1500); ok((await red()) === 0, 'switched off: no blood');
  });
  const pages = await Promise.all([one, two, three, four, five]); lines.sort().forEach(l => console.log(l));
  if (process.argv.includes('--shots')) {
    const S = path.join(__dirname, '..', 'docs', 'screens'); const top = p => p.evaluate(() => { document.querySelector('#rackcol').scrollTop = 0; });
    await pages[0].click('#ptab-strings'); await top(pages[0]); await pages[0].screenshot({ path: path.join(S, 'rack-1440x900.png') });
    await pages[1].click('.wbank [data-w="9"]'); await sleep(500); await pages[1].evaluate(() => document.querySelector('#dev-war').scrollIntoView()); await pages[1].screenshot({ path: path.join(S, 'army-sounds-1440x900.png') });
    await top(pages[2]); await pages[2].screenshot({ path: path.join(S, 'play-rack-1440x900.png') });
  }
  await browser.close(); server.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
