# Conflict Rack: notes for Claude Code

Art/awareness project by Eitan (Berlin): open GDELT conflict-event data turned into continuous, layered music, played through a Web Audio "rack" with live parameters and a modulation matrix. Read README.md for layout and commands, docs/SOUND_MAPPING.md for the exact data-to-sound rules.

## Principles
- Awareness, not spectacle. Real deaths behind every event: treat as witness. Keep the 24-hour delay and aggregation (nothing operational).
- Free data only, non-commercial (several feeds are CC BY-NC). No paid APIs.
- Never put API keys in code, chat or the repo. Read them from environment variables or `.env` (git-ignored). The FIRMS MAP_KEY was once pasted in chat: treat as exposed and rotate if it matters.
- Be honest about GDELT limits (media attention, no casualty counts, no time of day in the daily file).

## Code facts
- GDELT 1.0 daily layout is 58 columns, 0-indexed: EventCode 26, EventRootCode 28, AvgTone 34, ActionGeo type/name/country/lat/long 49-54, SOURCEURL 57. The 2.0 15-minute layout has 61 columns and different indexes. `filter_gdelt.py` holds the 58-column map (`COLS`, `IX`) used by the other scripts.
- `rack/index.html` is markup only; the code is plain ES modules under `rack/js/` (no build, no framework; see README "Code structure" and "Add a device") and styles under `rack/css/`. Mutable shared values live in `js/core/state.js` (`state.x`), modules cannot reassign imports. Device order = import order in `js/devices/index.js`. Start-up side effects of the Play modules are `init...()` functions called from `js/main.js`. Pure modules (core/, audio/scale, data/, play/notes, yin, wav, zip) must not touch DOM or audio: `tests/unit` checks it. Checks after any refactor: `cd tests && npm run lint && npm run unit && npm run baseline && npm run panel && npm test` (baseline = registry hash, feeds and per-device offline renders identical to `baseline.json`). Parameters are declared once in `dev(...)` calls; the UI, modulation and presets are generated from that registry. Event layout in `data.json` (`core`): `[tmin, lat, lon, kind, articles, sources, tone, tier, hasActor1, hasActor2, actor1Lat, actor2Lat, geoType, placeIdx, isUS, class1, class2, killed, wounded]`. Do not reorder without changing `pack_data.py` and the page together.
- Casualty counts (`killed`, `wounded`) follow the v3 rules in docs/SOUND_MAPPING.md; `killed` above 500 plays a brass swell, not woodwind notes.
- Kinds: 0 force, 1 blockade, 2 occupation, 3 small arms, 4 artillery, 5 air, 6 ceasefire violation, 7 mass violence, 8 assault. String classes: 0 double bass (MIL), 1 cello (state/GOV), 2 viola (rebels, militants), 3 violin (civilians, others), -1 none.
- UI (restyle, visual only): faceplate devices built by `buildRack()` from the `dev(...)` registry. Each knob is a view over a hidden `<input type=range data-k>`; `ui[key]` holds `{row,val,rng,sel,tog,ms,ma,paint,setEff,updMod}` (tests set a value by writing `ui[key].rng.value` and dispatching `input` then `change`). Level params are faders with meters in `meters[id]` (clip-path fill + peak hold, one analyser read pass per frame). `screenDev` (video screen, `setSource(name, renderer)`) and `seqUI` (sequencer column shell, state in `document.body.dataset.seq`: normal/col/full) are separate small modules. Colours per device: `FACE`/`ACC`. No patch-cable view (dropped on purpose); modulation lives in each knob's `mod` popover. Screenshots: `docs/screens/`, made with Playwright at 1440x900.
- Sounds have two parameter lists: `d.params` and `d.fx` (the effect chain, `extend()` in `devices/chains.js`). Devices are shown in tabbed panels (`ui/panel.js` PANELS); a closed tab is `hidden`, so tests must open it (`rack.showDevice(id)`) before clicking. `state.busTo` redirects data voices to another bus.
- The rack must be served over http (fetches data.json). Test headlessly with Playwright + Chrome if needed; audio levels can be read from the page's per-device analysers (`devs[id].an`).
- Environment quirks: the shell for Claude sessions may be blocked from data.gdeltproject.org and api.adsb.lol; data pulls belong on the user's machine or homelab.

- Play Rack (PLAY tab, modules in `rack/js/play/`; the data side exposes `hooks`: hopeScale, afterRoot, tick, draw, init, bpm, seqDraw). Play devices are declared with `dev(...)` like the data devices (`in1`, `in2`, `bassPlay`, `play`, `route`, `hope`, `seq`; flag `d.play`), so knobs, modulation, presets and the CONTROL lane come from the registry. One scale object `SCALE={root,mode}`; `rootMidi` stays the data root and is overridden only by the bass. Feeds: bassLevel, bassPitch, bassOnset, hope. `window.PLAYRACK` is the test API. Worklets (YIN tracker, recorder) are an inline Blob string. Tests: `tests/play_rack.test.js`.

## Open work
- Casualty counts: 2026-12-18 done (layout verified, v3 rules applied). Still noisy: year-like values (1900-2100, e.g. 2014) pass the rules and make up most events flagged cumulative. Design question for the chat.
- Live GDELT 2.0 feed (15-minute files) with real times instead of the ID-order proxy.
- Aircraft (adsb.lol), FIRMS, GPS-interference, outage and displacement layers as new rack devices.
- Better instrument sounds (samples).
- Play Rack stage 1 is built (see below). Click pad, XY pad, MIDI keyboard and the left-column audio I/O are built (devices `pad`, `keys`; feeds padX/padY; pad/keys hits are `n` events in the CONTROL lane). Still to do there: samples, voice, "swap to sample" / "transform" fades, latency compensation, answers to the design questions at the end of the Play Rack section in docs/SOUND_MAPPING.md. Tested only with the test synth and Chrome's fake device; not yet with the real UMC22.

## How we work
- Design and music decisions are made in the claude.ai chat. Execution (code, data, builds, tests) happens here in VS Code.
- When the user pastes a decision from the chat, implement it, and record it in docs/SOUND_MAPPING.md so the spec stays the single source of truth.
- If a request is a design question rather than a task, say so and suggest taking it back to the chat.
