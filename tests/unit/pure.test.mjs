/* Node unit tests for the pure modules (no DOM, no audio). Run: cd tests && npm run unit */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const R = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'rack', 'js');
const mod = p => import(path.join(R, p));

const PURE = ['core/util.js', 'core/params.js', 'core/registry.js', 'core/modulation.js', 'core/presets.js', 'core/state.js', 'core/hooks.js',
  'audio/scale.js', 'data/feeds.js', 'data/kinds.js', 'data/ladder.js', 'data/bleed.js', 'audio/chain-math.js', 'play/war-bank.js', 'play/synth-math.js', 'play/notes.js', 'play/yin.js', 'play/wav.js', 'play/zip.js', 'play/mix.js'];

test('pure modules touch neither the DOM nor the audio API', () => {
  for (const f of PURE) {
    const src = fs.readFileSync(path.join(R, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /(^|[^.\w'])(window|document|navigator|localStorage|AudioContext|requestAnimationFrame|AudioWorkletNode)\b/, f);
  }
});

test('every module imports only files that exist', () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') && !d.endsWith('vendor') ? [path.join(d, e.name)] : []);
  for (const f of walk(R)) for (const m of fs.readFileSync(f, 'utf8').matchAll(/from '(\.[^']+)'|import '(\.[^']+)'/g))
    assert.ok(fs.existsSync(path.resolve(path.dirname(f), m[1] || m[2])), `${path.relative(R, f)} imports ${m[1] || m[2]}`);
});

test('util: clamp, lerp, hash', async () => {
  const { clamp, lerp, hash, hhmm } = await mod('core/util.js');
  assert.equal(clamp(5, 0, 1), 1); assert.equal(clamp(-5, 0, 1), 0); assert.equal(clamp(0.3, 0, 1), 0.3);
  assert.equal(lerp(10, 20, 0.25), 12.5);
  assert.equal(hash(12345), hash(12345)); assert.notEqual(hash(1), hash(2)); assert.ok(hash(7) >= 0 && hash(7) < 1);
  assert.equal(hhmm(0), '00:00'); assert.equal(hhmm(754), '12:34'); assert.equal(hhmm(1440 + 5), '00:05');
});

test('params: toN and fromN are inverse, log and linear, with steps', async () => {
  const { toN, fromN } = await mod('core/params.js');
  const lin = { min: 0, max: 10, o: {} }, log = { min: 1, max: 1000, o: { log: true } }, step = { min: 0, max: 8, o: { step: 1 } };
  for (const p of [lin, log]) for (const n of [0, 0.25, 0.5, 1]) assert.ok(Math.abs(toN(p, fromN(p, n)) - n) < 1e-9);
  assert.equal(fromN(lin, 0.5), 5); assert.ok(Math.abs(fromN(log, 0.5) - Math.sqrt(1000)) < 1e-9);
  assert.equal(fromN(step, 0.4), 3); assert.equal(fromN(lin, 2), 10); assert.equal(fromN(lin, -1), 0);
});

test('registry: devices declare parameters once, defaults sit inside their range', async () => {
  const reg = await mod('core/registry.js');
  reg.dev('t1', 'TEST', '#fff', [['a', 'a', 0, 1, 0.5], ['b', 'b', 1, 100, 10, reg.L({ unit: 'x' })]], 'note');
  assert.equal(reg.PD['t1.a'].def, 0.5); assert.equal(reg.base['t1.b'], 10); assert.equal(reg.E('t1.b'), 10);
  assert.deepEqual(reg.mod['t1.a'], { src: 'none', amt: 0 }); assert.equal(reg.PD['t1.b'].o.log, true);
  for (const k of Object.keys(reg.PD)) assert.ok(reg.PD[k].def >= reg.PD[k].min && reg.PD[k].def <= reg.PD[k].max, k);
});

test('modulation: n\' = clamp(n + a*(feed-0.5)), mapped back into the parameter range', async () => {
  const reg = await mod('core/registry.js'), { computeEff } = await mod('core/modulation.js'), { state } = await mod('core/state.js');
  reg.dev('t2', 'TEST', '#fff', [['p', 'p', 0, 10, 5]], '');
  state.srcVal.density = 1;
  reg.mod['t2.p'] = { src: 'density', amt: 0.4 }; computeEff();
  assert.ok(Math.abs(reg.eff['t2.p'] - 7) < 1e-9, String(reg.eff['t2.p']));          // 0.5 + 0.4*0.5 = 0.7
  reg.mod['t2.p'] = { src: 'density', amt: -2 }; computeEff();
  assert.equal(reg.eff['t2.p'], 0);                                                    // clamped
  reg.mod['t2.p'] = { src: 'none', amt: 1 }; computeEff();
  assert.equal(reg.eff['t2.p'], 5);
});

test('scale maths: root, modes, ladder of notes, folding', async () => {
  const sc = await mod('audio/scale.js'), nt = await mod('play/notes.js');
  sc.SCALE.root = 36; sc.SCALE.mode = 'phrygian';
  assert.deepEqual(sc.scaleIvs(), [0, 1, 3, 5, 7, 8, 10]);
  const s = sc.scaleList(36, 60); assert.equal(s[0], 36); assert.ok(s.every(m => [0, 1, 3, 5, 7, 8, 10].includes((m - 36) % 12)));
  sc.SCALE.mode = 'aeolian'; assert.deepEqual(sc.scaleIvs(), [0, 2, 3, 5, 7, 8, 10]);
  const n = nt.scaleNotes(48, 9); assert.deepEqual(n.slice(0, 8), [48, 50, 51, 53, 55, 56, 58, 60]);
  assert.equal(sc.mtof(69), 440); assert.ok(Math.abs(sc.mtof(57) - 220) < 1e-9);
  assert.equal(nt.noteName(60), 'C4'); assert.equal(nt.noteName(61), 'C#4'); assert.equal(nt.noteName(33), 'A1');
  assert.equal(nt.fold(31), 31); assert.equal(nt.fold(43), 31); assert.equal(nt.fold(30), 42); assert.ok(Math.abs(nt.midiOf(440) - 69) < 1e-9);
  assert.equal(nt.median([5, 1, 3]), 3);
});

test('YIN finds the fundamental of synthetic tones within 5 cents', async () => {
  const { yinDetect, trackerSpec } = await mod('play/yin.js');
  const sp = trackerSpec(48000), sr = sp.sd, cents = (a, b) => 1200 * Math.log2(a / b), d = new Float32Array(sp.tauMax + 2);
  const mk = (f, amps) => { const x = new Float32Array(sp.N); for (let i = 0; i < x.length; i++) { let v = 0; amps.forEach((a, k) => { v += a * Math.sin(2 * Math.PI * f * (k + 1) * i / sr); }); x[i] = v; } return x; };
  for (const f of [41.2, 55, 98, 220, 330]) for (const amps of [[0.5], [0.5, 0.25, 0.17], [0.1, 0.5, 0.35]]) {       // sine, saw-like, weak fundamental
    const r = yinDetect(mk(f, amps), sr, 28, 450, 0.15, d);
    assert.ok(Math.abs(cents(r.f, f)) < 5, `${f} Hz ${amps} -> ${r.f}`);
  }
  assert.equal(yinDetect(new Float32Array(sp.N), sr, 28, 450, 0.15, d).f, 0);
});

test('WAV (32-bit float) and zip round trips', async () => {
  const { wavBytes, parseWav } = await mod('play/wav.js'), { zipBytes, crc32 } = await mod('play/zip.js');
  const a = Float32Array.from({ length: 100 }, (_, i) => Math.sin(i / 7)), b = Float32Array.from({ length: 100 }, (_, i) => (i % 10) / 10 - 0.5);
  const w = parseWav(wavBytes([a, b], 48000));
  assert.equal(w.sr, 48000); assert.equal(w.ch.length, 2); assert.deepEqual([...w.ch[0]], [...a]); assert.deepEqual([...w.ch[1]], [...b]);
  assert.throws(() => parseWav(new Uint8Array(64)));
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
  const z = new Uint8Array(await zipBytes([{ name: 'a.txt', bytes: new TextEncoder().encode('hello') }, { name: 'b.bin', bytes: new Uint8Array([1, 2, 3]) }]).arrayBuffer());
  assert.equal(new DataView(z.buffer).getUint32(0, true), 0x04034b50);
  let names = []; for (let i = 0; i + 46 < z.length; i++) if (new DataView(z.buffer).getUint32(i, true) === 0x02014b50) { const n = new DataView(z.buffer).getUint16(i + 28, true); names.push(new TextDecoder().decode(z.slice(i + 46, i + 46 + n))); }
  assert.deepEqual(names, ['a.txt', 'b.bin']);
});

test('feeds: bsearch and updateSources on synthetic events', async () => {
  const { bsearch, updateSources } = await mod('data/feeds.js'), { state } = await mod('core/state.js'), reg = await mod('core/registry.js');
  assert.equal(bsearch([[1], [3], [5]], 3), 1); assert.equal(bsearch([[1], [3], [5]], 6), 3); assert.equal(bsearch([], 1), 0);
  await import(path.join(R, 'devices/data.js')); await import(path.join(R, 'devices/mod.js'));
  const ev = (t, lat, art, tone, killed) => { const e = new Array(19).fill(0); e[0] = t; e[1] = lat; e[4] = art; e[6] = tone; e[17] = killed; return e; };
  state.DATA = { core: [ev(100, 10, 5, -4, 0), ev(101, 50, 20, -8, 30), ev(102, -20, 1, 2, 0)], ticks: [], dens: new Array(1440).fill(0.4) };
  state.dataT = 103; updateSources(0);
  assert.ok(state.srcVal.casualties > 0 && state.srcVal.casualties <= 1); assert.equal(state.srcVal.density, 0.4);
  assert.ok(state.srcVal.darkness >= 0 && state.srcVal.darkness <= 1); assert.ok(state.srcVal.latitude >= 0 && state.srcVal.latitude <= 1);
  state.DATA = null;
});

test('hope ladder: V, smoothing, step hysteresis, seeded picks, manifest grouping', async () => {
  const L = await mod('data/ladder.js');
  assert.equal(L.hopeV(1, 0), 0); assert.equal(L.hopeV(0, 1), 1); assert.ok(Math.abs(L.hopeV(0.5, 0.5) - 0.5) < 1e-9); assert.ok(Math.abs(L.hopeV(0, 0) - 0.6) < 1e-9);
  assert.equal(L.hopeV(5, -3), 0.4 * 0 + 0.6 * 0);                                            // inputs are clamped
  assert.ok(Math.abs(L.smooth(0, 1, 20, 20) - (1 - Math.exp(-1))) < 1e-9); assert.equal(L.smooth(0.3, 0.3, 5, 20), 0.3);
  assert.equal(L.stepFor(0, null), 0); assert.equal(L.stepFor(1, null), 8); assert.equal(L.stepFor(0.5, null), 4);
  assert.equal(L.stepFor(0.5625, 4), 4);                                                       // 4.5 is within 0.7 of step 4: stay
  assert.equal(L.stepFor(0.7, 4), 6);                                                          // 5.6 is further away: move
  const a = L.mulberry32(7), b = L.mulberry32(7), c = L.mulberry32(8);
  const sa = [a(), a(), a()], sb = [b(), b(), b()]; assert.deepEqual(sa, sb); assert.notDeepEqual(sa, [c(), c(), c()]); assert.ok(sa.every(x => x >= 0 && x < 1));
  const by = L.groupBySteps({ images: [{ step: 0, file: 'step_0/00.jpg' }, { step: 2, file: 'step_2/00.jpg' }, { step: 2, file: 'step_2/01.jpg' }, { step: 99, file: 'x' }] });
  assert.equal(by.length, 9); assert.deepEqual(by[2], ['step_2/00.jpg', 'step_2/01.jpg']); assert.deepEqual(L.groupBySteps(null)[0], []);
  assert.equal(L.nearestWithImages(by, 1), 0); assert.equal(L.nearestWithImages(by, 2), 2); assert.equal(L.nearestWithImages(by, 8), 2); assert.equal(L.nearestWithImages([[], []], 0), -1);
});

test('synth maths: key tracking, filter envelope, bend, LFO routing, voice stealing, presets', async () => {
  const M = await mod('play/synth-math.js');
  assert.equal(M.noteHz(69), 440); assert.ok(Math.abs(M.noteHz(57) - 220) < 1e-9);
  assert.equal(M.keyTrackCutoff(1000, 0, 96), 1000); assert.ok(Math.abs(M.keyTrackCutoff(1000, 1, 72) - 2000) < 1e-9);
  assert.ok(Math.abs(M.keyTrackCutoff(1000, 0.5, 72) - 1000 * Math.SQRT2) < 1e-6); assert.equal(M.keyTrackCutoff(1000, 1, 140), 18000); assert.equal(M.keyTrackCutoff(30, 0, 60), 40 > 30 ? 30 : 30);
  assert.ok(Math.abs(M.filterEnvPeak(500, 2) - 2000) < 1e-9); assert.equal(M.filterEnvPeak(500, -1), 250); assert.equal(M.filterEnvPeak(10000, 6), 18000);
  assert.equal(M.bendCents(0, 64, 2), 0); assert.equal(M.bendCents(127, 127, 2) > 199, true); assert.equal(M.bendCents(0, 0, 2), -200); assert.equal(M.bendCents(0, 127, 12) > 1180, true);
  assert.deepEqual(M.lfoDepths(0, 1), { pitch: 50, filter: 0, amp: 0 }); assert.deepEqual(M.lfoDepths(1, 0.5), { pitch: 0, filter: 900, amp: 0 }); assert.deepEqual(M.lfoDepths(2, 2), { pitch: 0, filter: 0, amp: 0.5 });
  assert.ok(M.voiceGain(1) > M.voiceGain(0.3) && M.voiceGain(0) === 0);
  assert.equal(M.stealIndex([{ born: 3, rel: false }, { born: 1, rel: false }, { born: 0, rel: true }]), 1);       // oldest that is not releasing
  assert.equal(M.stealIndex([{ born: 3, rel: true }, { born: 1, rel: true }]), 1);
  const c = M.softClipCurve(0.5, 64); assert.equal(c.length, 64); assert.ok(Math.abs(c[63] - 1) < 1e-9 && Math.abs(c[0] + 1) < 1e-9 && Math.abs(c[32] - c[31] - (c[33] - c[32])) < 0.5);
  assert.deepEqual(M.presetValues('INIT'), M.SYNTH_INIT); assert.equal(M.presetValues('BASS').mode, 1); assert.equal(M.presetValues('BASS').wave1, 2);
  for (const n of Object.keys(M.SYNTH_PRESETS)) for (const k of Object.keys(M.SYNTH_PRESETS[n])) assert.ok(k in M.SYNTH_INIT, `${n}.${k} is a known parameter`);
});

test('effect chain maths: bypass rule, quick settings, curves, pitch shifter; army bank', async () => {
  const C = await mod('audio/chain-math.js'), B = await mod('play/war-bank.js');
  assert.ok(C.isNeutral(C.fxValues('CLEAN'))); assert.ok(C.isNeutral({ ...C.fxValues('CLEAN'), fxCut: 300, fxEchoT: 0.9 }), 'shape knobs alone do not switch the chain on');
  const P = Object.fromEntries(C.FXP.map(p => [p[0], p]));
  for (const n of Object.keys(C.FXPRE)) { if (n !== 'CLEAN') assert.ok(!C.isNeutral(C.fxValues(n)), n); for (const [k, v] of Object.entries(C.FXPRE[n])) assert.ok(P[k] && v >= P[k][2] && v <= P[k][3], `${n}.${k} in range`); }
  for (const c of [C.driveC(0.8), C.crushC(0.8)]) { assert.ok(c.every(v => Math.abs(v) <= 1)); assert.ok(Math.abs(c[(c.length - 1) / 2]) < 1e-9, 'silence stays silent'); }
  assert.ok(Math.abs(C.shiftRate(12, 0.1).hz - 10) < 1e-9 && C.shiftRate(12, 0.1).dir === -1 && C.shiftRate(-12, 0.1).dir === 1);
  assert.equal(B.WAR.length, 16); assert.equal(new Set(B.WAR.map(w => w.id)).size, 16); assert.ok(B.far(1).lp < 400 && B.far(1).g < B.far(0).g && B.sizeOf(0.5).f === 1);
});

test('bleeding keyboard: dread starts it, hope washes it away, in between it stays', async () => {
  const B = await mod('data/bleed.js'), S = B.newBleed(3), run = (s, dark, H) => { for (let i = 0; i < s * 20; i++) B.step(S, 0.05, dark, H); };
  run(5, 0.3, 0); assert.ok(S.drips.length === 0 && S.film === 0, 'calm: no blood');
  run(8, 0.9, 0); assert.ok(S.drips.length > 3 && S.film === 1 && S.drips.every(d => d.len <= d.max));
  const n = S.drips.length; run(3, 0.5, 0); assert.equal(S.drips.length, n); assert.equal(S.wash, 0);
  run(3, 0.9, 1); assert.ok(S.wash > 0.2 && S.wash < 1, 'washing'); run(6, 0.9, 1); assert.ok(S.drips.length === 0 && S.film === 0 && S.wash === 0);
  const P = B.newBleed(4); for (let i = 0; i < 5; i++) B.played(P, 'conflict'); assert.ok(B.dreadOf(0.3, 0, P.push) > B.BLEED_AT);
  for (let i = 0; i < 12; i++) B.played(P, 'hope'); assert.ok(B.dreadOf(0.7, 0, P.push) < B.WASH_AT);
});

test('mixdown: heard clips, no doubling with the master, trim, lead silence, no clipping', async () => {
  const { heardClips, mixdown } = await mod('play/mix.js');
  const clip = (lane, start, v, extra) => Object.assign({ lane, start, off: 0, dur: 1, sr: 10, ch: [new Float32Array(10).fill(v)] }, extra);
  const list = [clip('master', 2, 0.5), clip('ch1', 2, 0.5, { inMaster: true }), clip('ch2', 4, 0.25), clip('ch2', 0, 1, { mute: true })];
  assert.deepEqual(heardClips(list, () => true).map(c => c.lane), ['master', 'ch2']);
  assert.equal(heardClips(list, l => l === 'ch1').length, 1);                 // soloed, the channel is heard again
  const [l, r] = mixdown(heardClips(list, () => true), 10);
  assert.equal(l.length, 30); assert.equal(l[0], 0.5); assert.equal(l[15], 0); assert.equal(r[25], 0.25);
  assert.ok(mixdown([clip('ch1', 0, 0.8), clip('ch2', 0, 0.8)], 10)[0][0] <= 0.991);
});
