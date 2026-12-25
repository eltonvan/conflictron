/* Play Rack stage 1: headless Chrome tests (Playwright + fake audio capture).
   Run:  cd tests && npm install playwright-core && node play_rack.test.js
   Needs Google Chrome installed (channel "chrome") and rack/data.json (python3 pack_data.py).
   No keys, no network: it serves ../rack on a local port itself. */
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');

const serve = require('./lib/server.js');
let server;

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = await serve(); server = srv.server; const url = srv.url;
  const browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctxB = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const page = await ctxB.newPage();
  const errors = [];
  page.on('console', m => { if (!serve.expected(m) && ['error', 'warning'].includes(m.type()) && !/setTargetAtTime|Nyquist/.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => /loaded/.test(document.querySelector('#status').textContent), null, { timeout: 15000 });

  // the page keeps no globals any more: alias everything on window.rack (live getters) so the checks below can use bare names
  await page.evaluate(() => { for (const k of Object.keys(Object.getOwnPropertyDescriptors(window.rack))) if (!(k in window)) Object.defineProperty(window, k, { configurable: true, get: () => window.rack[k], set: v => { window.rack[k] = v; } }); });
  console.log('1. pitch tracker (YIN), synthesized tones');
  const yin = await page.evaluate(() => {
    const sp = PLAYRACK.trackerSpec(48000), sr = sp.sd, N = sp.N, d = new Float32Array(sp.tauMax + 2), out = { tones: [], weak: [], saw: [] };
    const gen = (f, fn) => { const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = fn(2 * Math.PI * f * i / sr, i / sr); return x; };
    for (let m = 28; m <= 55; m++) {                // E1 .. G3
      const f = 440 * Math.pow(2, (m - 69) / 12);
      const sine = PLAYRACK.yinDetect(gen(f, p => 0.5 * Math.sin(p)), sr, 28, 450, 0.15, d);
      const saw = PLAYRACK.yinDetect(gen(f, p => 0.5 * (2 * ((p / 2 / Math.PI) % 1) - 1)), sr, 28, 450, 0.15, d);
      const weak = PLAYRACK.yinDetect(gen(f, p => 0.1 * Math.sin(p) + 0.5 * Math.sin(2 * p) + 0.35 * Math.sin(3 * p)), sr, 28, 450, 0.15, d);  // fundamental much weaker than the harmonics
      const c = r => r.f ? 1200 * Math.log2(r.f / f) : null;
      out.tones.push([m, c(sine)]); out.saw.push([m, c(saw)]); out.weak.push([m, c(weak)]);
    }
    const sil = PLAYRACK.yinDetect(new Float32Array(N), sr, 28, 450, 0.15, d);
    const f55 = 440 * Math.pow(2, (33 - 69) / 12), dec = PLAYRACK.yinDetect(gen(f55, (p, t) => 0.6 * Math.exp(-t * 18) * Math.sin(p) + 0.3 * Math.exp(-t * 18) * Math.sin(2 * p)), sr, 28, 450, 0.15, d);
    let s = 1; const noise = new Float32Array(N); for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; noise[i] = (s / 2147483647 - 0.5) * 0.5; }
    const nz = PLAYRACK.yinDetect(noise, sr, 28, 450, 0.15, d);
    return { out, sil, dec: { c: dec.f ? 1200 * Math.log2(dec.f / f55) : null, cl: dec.clarity }, nz };
  });
  const worst = a => Math.max(...a.map(x => x[1] === null ? 999 : Math.abs(x[1])));
  ok(worst(yin.out.tones) <= 5, 'sine E1..G3 within +-5 cents (worst ' + worst(yin.out.tones).toFixed(2) + ')');
  ok(worst(yin.out.saw) <= 5, 'sawtooth E1..G3 within +-5 cents (worst ' + worst(yin.out.saw).toFixed(2) + ')');
  ok(worst(yin.out.weak) <= 5, 'weak fundamental (strong 2nd/3rd harmonic): no octave error, within +-5 cents (worst ' + worst(yin.out.weak).toFixed(2) + ')');
  ok(yin.sil.f === 0, 'silence: no pitch', yin.sil);
  ok(yin.dec.c !== null && Math.abs(yin.dec.c) <= 5, 'decaying note A1 within +-5 cents (' + (yin.dec.c === null ? 'none' : yin.dec.c.toFixed(2)) + ')');
  ok(yin.nz.f === 0 || yin.nz.clarity < 0.7, 'noise: no confident pitch', yin.nz);

  console.log('2. engine, strips, test source, harmony, hope');
  await page.click('#tabPlay');
  await page.click('#power');
  await page.waitForFunction(() => PLAYRACK.ready, null, { timeout: 8000 });
  ok(await page.evaluate(() => PLAYRACK.A.trackerMode) === 'worklet', 'tracker runs in an AudioWorklet');
  ok(await page.evaluate(() => !!document.querySelector('#dev-in1') && !!document.querySelector('#dev-in2') && !!document.querySelector('#dev-hope') && !!document.querySelector('#dev-route')), 'strips, patch bay and hope devices are in the page');
  const setP = (k, v) => page.evaluate(([k, v]) => { const u = ui[k]; if (u.sel) { u.sel.value = v; u.sel.dispatchEvent(new Event('change')); } else { const p = PD[k]; u.rng.value = Math.round(toN(p, v) * 1000); u.rng.dispatchEvent(new Event('input')); u.rng.dispatchEvent(new Event('change')); } }, [k, v]);
  await setP('hope.fall', 3); await setP('hope.rise', 6);
  const base0 = await page.evaluate(() => ({ H: PLAYRACK.H, mode: PLAYRACK.mode, root: PLAYRACK.root, gW: devs.weapons.in.gain.value, mix: 1 }));
  ok(base0.H === 0 && base0.mode === 'phrygian' && base0.root === null, 'idle: H=0, Phrygian, data root (existing mapping untouched)', base0);
  await setP('in2.src', 1); await setP('in1.src', 1);
  const seen = { modes: new Set(), roots: new Set(), maxH: 0, minGain: 9 };
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    const s = await page.evaluate(() => ({ H: PLAYRACK.H, mode: PLAYRACK.mode, root: PLAYRACK.root, rm: rootMidi, gW: hooks.hopeScale('weapons'), gS: hooks.hopeScale('sev'), tune: PLAYRACK.STRIPS[2].P.note }));
    seen.modes.add(s.mode); if (s.root !== null) seen.roots.add(s.root); seen.maxH = Math.max(seen.maxH, s.H); seen.minGain = Math.min(seen.minGain, s.gW);
    if (s.H >= 1) break;
  }
  const expectedRoots = await page.evaluate(() => [...new Set(PLAYRACK.testLog.filter(x => x.strip === 2).map(x => 31 + (((x.midi - 31) % 12) + 12) % 12))]);
  ok(seen.maxH > 0.95, 'test source drives H up to ~1 (max ' + seen.maxH.toFixed(2) + ')');
  ok(seen.modes.size >= 4 && seen.modes.has('phrygian') && seen.modes.has('lydian'), 'mode morphs Phrygian -> ... -> Lydian: ' + [...seen.modes].join(', '));
  ok(seen.roots.size >= 3 && [...seen.roots].every(r => expectedRoots.includes(r)), 'root follows the notes played (folded to the drone range): roots ' + [...seen.roots].join(','), { expectedRoots });
  const floor = await page.evaluate(() => E('hope.floor'));
  ok(Math.abs(seen.minGain - floor) < 0.03, 'dire voice (weapons) fades to the trace floor ' + floor + ' (min ' + seen.minGain.toFixed(3) + ')');
  const trace = await page.evaluate(() => devs.weapons.in.gain.value);
  await page.waitForTimeout(400);
  ok(await page.evaluate(() => devs.weapons.in.gain.value) > 0.02, 'never fully silent: weapons bus gain stays above 0 at H=1 (' + trace.toFixed(3) + ')');
  // stop playing: both strips back to silence -> H falls back, voices recover
  await setP('in2.src', 0); await setP('in1.src', 0);
  const t0 = Date.now(); let recovered = false, hMid = null;
  for (let i = 0; i < 60; i++) { await sleep(250); const s = await page.evaluate(() => ({ H: PLAYRACK.H, g: hooks.hopeScale('weapons'), mode: PLAYRACK.mode, root: PLAYRACK.root })); if (hMid === null && s.H < 0.6) hMid = s.H; if (s.H <= 0.001) { recovered = s; break; } }
  ok(recovered && (Date.now() - t0) < 9000, 'H falls back to 0 on its own after playing stops (release 3 s here) in ' + (Date.now() - t0) + ' ms');
  ok(recovered && recovered.g === 1 && recovered.mode === 'phrygian' && recovered.root === null, 'dire voices recover to full, mode back to Phrygian, root back to the data root', recovered);

  console.log('3. recorder and playback');
  await setP('seq.count', 0); await setP('seq.bpm', 80); await setP('in2.src', 1);
  await page.evaluate(() => { for (const k of ['route.c1_rec', 'route.m_rec', 'route.ctl_rec']) { if (base[k]) ui[k].tog.click(); } });   // arm CH2 only
  await page.click('#tRec'); await sleep(250);
  ok(await page.evaluate(() => PLAYRACK.T.state) === 'rec', 'record starts');
  ok(await page.evaluate(() => (rootMidi, E('seq.mode') === 0 && PLAYRACK.T.state === 'rec')), 'recording locks the tempo (box ticked)');
  const bpmRec = await page.evaluate(() => curBpm); ok(bpmRec === 80, 'tempo locked to 80 bpm while recording (' + bpmRec + ')');
  await sleep(5000); await page.click('#tStop');
  await page.waitForFunction(() => PLAYRACK.sess.clips.length >= 1, null, { timeout: 5000 });
  const clip = await page.evaluate(() => { const c = PLAYRACK.sess.clips[0]; let pk = 0; for (const v of c.ch[0]) if (Math.abs(v) > pk) pk = Math.abs(v); return { lane: c.lane, dur: c.dur, pk, sr: c.sr, n: c.ch[0].length }; });
  ok(clip.lane === 'ch2' && Math.abs(clip.dur - 5.25) < 0.45, 'CH2 clip of about 5 s captured (' + clip.dur.toFixed(2) + ' s)', clip);
  ok(clip.pk > 0.1, 'clip holds the signal (peak ' + clip.pk.toFixed(2) + ')');
  const files = await page.evaluate(() => PLAYRACK.exportFiles().map(f => ({ name: f.name, head: String.fromCharCode(...f.bytes.slice(0, 4)), fmt: new DataView(f.bytes.buffer, f.bytes.byteOffset).getUint16(20, true), size: f.bytes.length })));
  const wav = files.find(f => f.name.endsWith('.wav'));
  ok(wav && wav.head === 'RIFF' && wav.fmt === 3 && wav.size > 4 * clip.n, 'WAV file is 32-bit float RIFF, ' + (wav && wav.size) + ' bytes', files);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => PLAYRACK.saveTake({ zip: true }))]);
  const zp = path.join(require('os').tmpdir(), 'rack-test-take.zip'); await dl.saveAs(zp);
  const zb = fs.readFileSync(zp), names = []; for (let i = 0; i + 4 < zb.length; i++) if (zb.readUInt32LE(i) === 0x02014b50) { const n = zb.readUInt16LE(i + 28); names.push(zb.slice(i + 46, i + 46 + n).toString()); }
  ok(names.includes('session.json') && names.some(n => /^ch2-.*\.wav$/.test(n)), 'take downloads as a zip with session.json and the WAV: ' + names.join(', '));
  fs.unlinkSync(zp);
  // round trip through the file format
  const rt = await page.evaluate(() => { const f = PLAYRACK.exportFiles(), m = {}; f.forEach(x => m[x.name] = x.bytes); const n0 = PLAYRACK.sess.clips[0].ch[0].length; return PLAYRACK.loadFiles(m).then(() => ({ n: PLAYRACK.sess.clips.length, same: PLAYRACK.sess.clips[0].ch[0].length === n0 })); });
  ok(rt.n === 1 && rt.same, 'take loads back from its files', rt);
  // playback: strips silent, only the sequencer plays
  await setP('in2.src', 0);
  await page.evaluate(() => PLAYRACK.seek(0)); await page.click('#tPlay'); await sleep(900);
  const pk = await page.evaluate(async () => { const b = devs.bassPlay; let m = 0; for (let i = 0; i < 20; i++) { b.an.getFloatTimeDomainData(b.buf); for (const v of b.buf) m = Math.max(m, Math.abs(v)); await new Promise(r => setTimeout(r, 40)); } return m; });
  ok(pk > 0.02, 'playback is audible on the bass play mix (peak ' + pk.toFixed(3) + ')');
  ok(await page.evaluate(() => PLAYRACK.T.state) === 'play', 'transport is playing');
  await page.click('#tStop');

  console.log('3b. a take with the default arming: heard, listened to, downloaded as one MP3');
  await page.evaluate(() => { document.querySelector('#tClr').click(); for (const k of ['route.c1_rec', 'route.c2_rec', 'route.m_rec', 'route.ctl_rec']) if (!base[k]) ui[k].tog.click(); });
  await setP('in2.src', 1);
  await page.click('#tRec'); await sleep(2500); await page.click('#tStop');
  await page.waitForFunction(() => PLAYRACK.sess.clips.some(c => c.lane === 'master'), null, { timeout: 5000 });
  await page.waitForFunction(() => { const a = document.querySelector('#tAudio'); return !a.hidden && a.duration > 0; }, null, { timeout: 15000 });
  const au = await page.evaluate(() => ({ d: document.querySelector('#tAudio').duration, lanes: PLAYRACK.sess.clips.map(c => c.lane) }));
  ok(au.d > 2 && au.d < 3.5, 'a player with the take appears (' + au.d.toFixed(2) + ' s; clips ' + au.lanes.join(', ') + ')');
  await page.evaluate(() => document.querySelector('#tAudio').play()); await sleep(900);
  const pl = await page.evaluate(() => ({ t: document.querySelector('#tAudio').currentTime, st: devs.bassPlay.an.context.state }));
  ok(pl.t > 0.4 && pl.st === 'suspended', 'the player plays it and the rack is frozen meanwhile', pl);
  await page.evaluate(() => document.querySelector('#tAudio').pause()); await sleep(300);
  ok(await page.evaluate(() => devs.bassPlay.an.context.state) === 'running', 'the rack carries on after pause');
  const [mp] = await Promise.all([page.waitForEvent('download'), page.click('#tMp3')]);
  const mpPath = path.join(require('os').tmpdir(), 'rack-test-take.mp3'); await mp.saveAs(mpPath);
  const mb = fs.readFileSync(mpPath);
  ok(/\.mp3$/.test(mp.suggestedFilename()) && mb[0] === 0xff && (mb[1] & 0xe0) === 0xe0 && ((mb[3] >> 6) & 3) !== 3 && mb.length > 40000, 'one stereo MP3 downloads: ' + mp.suggestedFilename() + ', ' + mb.length + ' bytes');
  fs.unlinkSync(mpPath);
  await page.click('#tPlay'); await sleep(300);
  ok(await page.evaluate(() => PLAYRACK.T.state === 'play' && PLAYRACK.T.pos0 < 0.2), 'transport play after a take starts at the take, not at its end');
  await page.click('#tStop'); await page.evaluate(() => { PLAYRACK.sess.clips = []; PLAYRACK.T.pos = 0; });

  console.log('4. CONTROL lane: record and replay');
  await page.click('#tClr');
  await page.evaluate(() => { for (const k of ['route.c2_rec', 'route.c1_rec', 'route.m_rec']) if (base[k]) ui[k].tog.click(); if (!base['route.ctl_rec']) ui['route.ctl_rec'].tog.click(); });
  await setP('drone.bright', 0.2);
  await page.click('#tRec'); await sleep(600);
  await setP('drone.bright', 0.8); await sleep(900);
  await page.evaluate(() => { ui['fx.revMix'].ms.value = 'attention'; ui['fx.revMix'].ms.dispatchEvent(new Event('change')); }); await sleep(900);
  await page.evaluate(() => ui['route.c2_hope'].tog.click()); await sleep(700);
  await page.click('#tStop'); await sleep(200);
  const ctl = await page.evaluate(() => { const e = PLAYRACK.sess.ctl.ev; return { n: e.length, params: e.filter(x => x.b).map(x => [x.b, x.v, +x.t.toFixed(2), +x.d.toFixed(2)]), mods: e.filter(x => x.m).map(x => [x.m, x.s]), feeds: e.filter(x => x.f).length, dts: e.filter(x => x.dt !== undefined).length, init: !!PLAYRACK.sess.ctl.init }; });
  const bright = ctl.params.filter(p => p[0] === 'drone.bright');
  ok(ctl.init && bright.length >= 1 && Math.abs(bright[bright.length - 1][1] - 0.8) < 0.02, 'control lane recorded the knob move with a timestamp and data time', bright);
  ok(ctl.mods.some(m => m[0] === 'fx.revMix' && m[1] === 'attention'), 'control lane recorded the modulation routing change', ctl.mods);
  ok(ctl.params.some(p => p[0] === 'route.c2_hope'), 'control lane recorded the patch bay change', ctl.params.map(p => p[0]));
  ok(ctl.dts >= 2 && ctl.feeds >= 20, 'control lane holds data-time positions (' + ctl.dts + ') and H / root / level feed samples (' + ctl.feeds + ')');
  // reset the world, replay, and see the performance come back
  await setP('drone.bright', 0.5); await page.evaluate(() => { ui['fx.revMix'].ms.value = 'none'; ui['fx.revMix'].ms.dispatchEvent(new Event('change')); });
  await page.evaluate(() => PLAYRACK.seek(0)); await page.click('#tPlay');
  await sleep(300); const b1 = await page.evaluate(() => base['drone.bright']);
  await sleep(1400); const b2 = await page.evaluate(() => ({ b: base['drone.bright'], m: mod['fx.revMix'].src, on: PLAYRACK.RP.on }));
  ok(Math.abs(b1 - 0.2) < 0.02, 'replay starts from the recorded initial state (drone.bright ' + b1.toFixed(2) + ')');
  ok(Math.abs(b2.b - 0.8) < 0.02, 'replay applies the knob move at its time (drone.bright ' + b2.b.toFixed(2) + ')', b2);
  await sleep(1200); ok(await page.evaluate(() => mod['fx.revMix'].src) === 'attention', 'replay applies the modulation change');
  await page.click('#tStop');

  console.log('5. click pad, MIDI keyboard, audio I/O panel');
  ok(await page.evaluate(() => !!document.querySelector('#seq #io #pr-dev') && !!document.querySelector('#seq #io #pr-out') && !!document.querySelector('#seq #io #pr-en')), 'audio input / output pickers sit in the left column');
  ok(await page.evaluate(() => [...document.querySelectorAll('#pr-out option')].some(o => o.value === '' && /default/.test(o.textContent))), 'output list offers the system default');
  const grid = await page.evaluate(() => ({ pads: document.querySelectorAll('.pad').length, keys: document.querySelectorAll('.kb button').length, xy: !!document.querySelector('.xy') }));
  ok(grid.pads === 16 && grid.keys === 37 && grid.xy, '4x4 pads, 37-key keyboard and the XY pad are built', grid);
  await setP('drone.rootSrc', 2); await sleep(400);   // fixed data root, so the scale does not move under the test
  await page.evaluate(() => { PLAYRACK.H = 0; PLAYRACK.HITS.length = 0; });
  const padNames = await page.evaluate(() => [...document.querySelectorAll('.pad')].map(p => p.title));
  ok(padNames.every(n => /^[A-G]#?\d/.test(n)), 'pads show note names on hover (' + padNames.slice(0, 3).join(' | ') + ' ...)');
  await page.keyboard.press('z'); await sleep(80);
  const h1 = await page.evaluate(() => ({ hit: PLAYRACK.HITS.slice(-1)[0], n0: PLAYRACK.padNotes(0), H: PLAYRACK.H, pc: SCALE.root % 12, iv: scaleIvs() }));
  ok(h1.hit && h1.hit.src === 'pad' && h1.hit.midi === h1.n0[0], 'key Z plays the lowest pad note of the current scale (' + (h1.hit && h1.hit.midi) + ')', h1);
  ok(h1.iv.includes(((h1.hit.midi - h1.pc) % 12 + 12) % 12), 'the pad note belongs to the current scale object');
  ok(h1.H >= 0.045 && h1.H < 0.12, 'a pad hit bumps H by about 0.05 (' + h1.H.toFixed(3) + ')');
  await page.keyboard.press('4'); await sleep(50);
  ok(await page.evaluate(() => PLAYRACK.HITS.slice(-1)[0].midi === PLAYRACK.padNotes(15)[0]), 'key 4 is the top-right pad (highest)');
  await setP('pad.mode', 1); await sleep(120); await page.evaluate(() => PLAYRACK.HITS.length = 0); await page.keyboard.press('a'); await sleep(60);
  ok(await page.evaluate(() => PLAYRACK.HITS.length) === 3, 'chords mode: one pad hit plays a triad');
  await setP('pad.mode', 2); await sleep(120); await page.evaluate(() => { PLAYRACK.HITS.length = 0; PLAYRACK.H = 0; }); await page.keyboard.press('x'); await sleep(60);
  ok(await page.evaluate(() => PLAYRACK.HITS.length === 1 && PLAYRACK.HITS[0].src === 'war' && PLAYRACK.H === 0), 'army mode: a pad plays the army bank and does not raise H');
  await setP('pad.mode', 0); await sleep(120);
  await page.evaluate(() => document.querySelector('.kb button[data-m="12"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  ok(await page.evaluate(() => PLAYRACK.HITS.slice(-1)[0].src === 'keys' && PLAYRACK.HITS.slice(-1)[0].midi === 48), 'clicking the keyboard plays C3 on the keys voice');
  ok(await page.evaluate(() => document.body.dataset.seq) !== 'full', 'pad key S does not expand the sequencer on the Play tab');
  // pads and XY recorded in the CONTROL lane, then replayed
  await page.click('#tClr');
  await page.evaluate(() => { for (const k of ['route.c1_rec', 'route.c2_rec', 'route.m_rec']) if (base[k]) ui[k].tog.click(); if (!base['route.ctl_rec']) ui['route.ctl_rec'].tog.click(); });
  await page.click('#tRec'); await sleep(500);
  await page.keyboard.press('d'); await sleep(400); await page.keyboard.press('e'); await sleep(300);
  await page.locator('.xy').scrollIntoViewIfNeeded();
  const bx = await page.evaluate(() => { const r = document.querySelector('.xy').getBoundingClientRect(); return { x: r.left + r.width * 0.9, y: r.top + r.height * 0.2 }; });
  await page.mouse.click(bx.x, bx.y); await sleep(400); await page.click('#tStop'); await sleep(200);
  const rec = await page.evaluate(() => ({ notes: PLAYRACK.sess.ctl.ev.filter(e => e.n).map(e => e.n[0]), xy: PLAYRACK.sess.ctl.ev.filter(e => e.b === 'pad.x').length, x: base['pad.x'] }));
  ok(rec.notes.length === 2 && rec.xy >= 1 && rec.x > 0.8, 'pad hits and the XY move are in the control lane', rec);
  await page.evaluate(() => { PLAYRACK.HITS.length = 0; PLAYRACK.seek(0); }); await page.click('#tPlay'); await sleep(1900); await page.click('#tStop');
  const rp = await page.evaluate(() => PLAYRACK.HITS.filter(h => h.replay).map(h => h.midi));
  ok(rp.length === 2 && rp[0] === rec.notes[0] && rp[1] === rec.notes[1], 'replay plays the recorded pad notes again', { rp, rec: rec.notes });

  console.log('5b. keyboard sounds (patches)');
  await page.click('#tabPlay');
  await page.evaluate(() => { if (document.querySelector('#play').textContent === 'PAUSE') document.querySelector('#play').click(); });   // pause the data so only the keys are heard
  await sleep(1500);
  const BUS = ['keys', 'keys', 'keys', 'keys', 'keys', 'keys', 'keys', 'keys', 'keys', 'keys'];   // the conflict sounds use the data voices, on the keyboard's bus
  for (const [i, name] of ['tone', 'bird', 'waves', 'rain', 'chimes', 'army', 'dread', 'drums', 'brass', 'woods'].entries()) {
    await page.click(`.kpatch button[data-p="${i}"]`);
    const r = await page.evaluate(async (bus) => {
      const d = devs[bus]; let peak = 0; const iv = setInterval(() => { d.an.getFloatTimeDomainData(d.buf); for (const v of d.buf) peak = Math.max(peak, Math.abs(v)); }, 25);
      [48, 60, 72].forEach((m, k) => setTimeout(() => PLAYRACK.keyHit(m, 0.9), k * 120)); await new Promise(r => setTimeout(r, 2200)); clearInterval(iv);
      return { peak, lit: [...document.querySelectorAll('.kpatch button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent), sel: eff['keys.patch'] };
    }, BUS[i]);
    ok(r.peak > 0.01 && r.peak < 0.95, `patch ${name}: signal on the ${BUS[i]} bus, peak ${r.peak.toFixed(2)}`);
    ok(r.lit.length === 1 && r.lit[0] === name.toUpperCase() && r.sel === i, `patch ${name}: its button is the one lit, parameter = ${i}`);
  }
  await page.click('.kpatch button[data-p="0"]');
  await page.evaluate(() => { if (document.querySelector('#play').textContent === 'PLAY') document.querySelector('#play').click(); });
  ok(await page.evaluate(() => document.querySelector('#rackPlay .dev').id === 'dev-keys'), 'the MIDI keyboard is the first device on the Play tab');
  const scr = await page.evaluate(() => { const c = document.querySelector('#vidc'); return { src: document.querySelector('#vidsrc').value, w: c.width }; });
  ok(scr.src === 'IMAGES', 'the video screen shows the picture source by default');

  console.log('5c. synthesizer');
  await page.click('.kpatch button[data-p="10"]'); await sleep(200);
  ok(await page.evaluate(() => [...document.querySelectorAll('#rackPlay .dev')].slice(0, 2).map(e => e.id).join() === 'dev-keys,dev-synth'), 'the SYNTH device is next to the keyboard (second on the Play tab)');
  ok(await page.evaluate(() => document.querySelectorAll('#dev-synth [data-k]').length >= 27 && document.querySelectorAll('.synpre button').length === 7), 'synth knobs and the quick sounds are there');
  const sm = (ms) => page.evaluate(async (ms) => { const d = devs.synth; let pk = 0; const t0 = performance.now(); while (performance.now() - t0 < ms) { d.an.getFloatTimeDomainData(d.buf); for (const v of d.buf) pk = Math.max(pk, Math.abs(v)); await new Promise(r => setTimeout(r, 20)); } return pk; }, ms);
  await page.evaluate(() => [48, 52, 55].forEach(m => PLAYRACK.keyHit(m, 0.9)));
  const held = await sm(700), nv = await page.evaluate(() => PLAYRACK.synthActive());
  ok(held > 0.05 && held < 0.95 && nv === 3, `a held chord sounds (3 voices, peak ${held.toFixed(2)})`);
  await page.evaluate(() => [48, 52, 55].forEach(m => PLAYRACK.keyRelease(m))); await sleep(2200);
  ok((await sm(300)) < 0.005 && (await page.evaluate(() => PLAYRACK.synthActive())) === 0, 'releasing the keys ends the sound');
  await page.evaluate(() => { PLAYRACK.keyHit(60, 0.9); PLAYRACK.synthSustain(true); PLAYRACK.keyRelease(60); }); await sleep(900);
  ok((await sm(300)) > 0.03, 'sustain pedal keeps a released note ringing');
  await page.evaluate(() => PLAYRACK.synthSustain(false)); await sleep(2200);
  ok((await sm(300)) < 0.005, 'pedal up lets it go');
  await page.evaluate(() => { PLAYRACK.applySynthPreset('BASS'); }); await sleep(200);
  ok(await page.evaluate(() => eff['synth.mode'] === 1 && eff['synth.sub'] > 0.5), 'a quick sound sets the knobs (BASS: mono, sub osc)');
  await page.evaluate(() => { PLAYRACK.keyHit(40, 0.9); PLAYRACK.keyHit(47, 0.9); }); await sleep(250);
  ok((await page.evaluate(() => PLAYRACK.synthActive())) === 1, 'mono mode plays one voice for two keys');
  await page.evaluate(() => { PLAYRACK.keyRelease(40); PLAYRACK.keyRelease(47); PLAYRACK.applySynthPreset('INIT'); }); await sleep(400);
  await page.evaluate(() => { for (let i = 0; i < 40; i++) PLAYRACK.keyHit(36 + i, 0.8); }); await sleep(250);
  const cap = await page.evaluate(() => PLAYRACK.synthActive()), pkc = await sm(400);
  ok(cap === 16 && pkc < 0.95, `40 notes at once stay at 16 voices and do not clip (peak ${pkc.toFixed(2)})`);
  await page.evaluate(() => PLAYRACK.synthAllOff()); await sleep(1200);
  ok((await page.evaluate(() => PLAYRACK.synthActive())) === 0, 'panic releases everything');
  await page.click('.kpatch button[data-p="0"]');

  console.log('6. page health');
  ok(errors.length === 0, 'no console errors or warnings during the whole run', errors);
  await browser.close(); server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); server.close(); process.exit(2); });
