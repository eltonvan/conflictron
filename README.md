# Conflictron: open conflict data as a playable instrument

Turns one day of open GDELT conflict events into continuous music, and puts every sound on a "rack" of devices whose knobs you can turn live and route data feeds into. It is a tool for awareness, not a spectacle: the events are real harm to real people, and the 24-hour delay and aggregation keep it from any operational use. Non-commercial.

## Open it in VS Code
1. File > Open Folder... > `conflictron` (this repository). Accept the recommended extensions (Python, Claude Code, Markdown).
2. Optional, only for the audio renderer: `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt` (also needs `ffmpeg` for mp3).
3. Run tasks with Terminal > Run Task... (list below). Nothing needs installing for the rack itself.

## The look: a rack of devices
The page is laid out like a hardware rack in a DAW. Header: power, play/pause, tempo, data clock, RACK / PLAY tabs, presets. Left: the audio I/O and sequencer column (about 22% wide, minimum 280 px; the arrow collapses it to a 48 px strip, and the expand button, a double-click on its timeline or the **S** key (on the RACK tab) opens it full width; **Esc** closes it; below 1100 px wide it starts collapsed). Right: the rack between two rails, scrolling vertically: VIDEO SCREEN and DATA MONITOR (map, event log, feed bars) on top, then INPUT (DATA IN, MODULATION), VOICES (drone ... severity) and OUTPUT (effects).
- **Knobs:** drag up/down (hold Shift for fine), mouse wheel, double click to reset, or focus with Tab and use the arrow keys (Shift = bigger steps, PageUp/PageDown, Home/End, Delete = reset). The value shows on hover or focus. The white dot on the ring is the live, modulated value.
- **mod button under a knob:** opens the feed (density, darkness, ...) and amount (-100..100) for that knob. This is the same modulation matrix as before.
- **Level faders** have a level meter with peak hold. The round LED in a device's title bar mutes it, **S** solos it.
- **Video screen:** OFF, TEST (pattern) or SCOPE (master oscilloscope); MAP, VIDEO and CAMERA are "later". Developers: `screenDev.setSource(name, renderer)` with `renderer(ctx2d, {time, events, H, scale, feeds})`, and `screenDev.captureStream()` for a later recorder. It renders at 30 fps and stops while collapsed or when the tab is hidden.
- The sequencer column is live (see the Play Rack below). There is no patch-cable view: modulation is set per knob.
Screenshots: `docs/screens/`.

## The Play Rack (your playing steers the data)
The PLAY tab next to RACK. Your bass sets the harmony, calms the dire voices and can be recorded. Exact rules and numbers: `docs/SOUND_MAPPING.md` ("Play Rack" sections).

**Set up.** Plug the Behringer U-Phoria UMC22 in (mic/line = CH1 left, INST 2 bass = CH2 right). Press POWER ON, then in the left column (AUDIO I/O) pick the interface as input and ENABLE INPUT; pick it as output too if you want the rack to play through it (Chrome or Edge; otherwise the system default). Tick "I use the interface's Direct Monitor" (default) and use the interface's own monitor knob: the page does not play your dry bass back, so you never hear it twice. No bass at hand: set a strip's source to "test synth" (a synthetic bass line) or load a wav.

**What it does.**
- **Strips and tuner:** per strip trim, noise gate, meters with clip light, FX sends; the tuner shows note, cents and the stable root (a note must be held about 150 ms).
- **Harmony:** the stable note becomes the root of the drone and every melodic voice. The mode morphs with H: Phrygian, Aeolian, Dorian, Mixolydian, Lydian.
- **Hope H:** rises while you play, falls back about 8 s after you stop. Weapons, severity and pulse fade (never below a 10% trace); the data comes back by itself.
- **Click pad:** 4x4 pads on the keys 1234 / QWER / ASDF / ZXCV (Z = lowest), notes or chords from the current scale; each hit nudges H. XY pad: brightness and decay.
- **MIDI keyboard:** two octaves with the mouse, or a hardware MIDI keyboard after ENABLE MIDI.
- **Feeds** you can put under any knob's `mod`: bassLevel, bassPitch, bassOnset, hope, padX, padY.
- **Sequencer:** press the red button (all lanes are armed; R on a lane disarms it). MASTER is everything you hear; a player appears after each take, and DOWNLOAD MP3 gives one mixed stereo file. Locked tempo while recording, optional count-in, click and punch. The CONTROL lane records every knob, modulation and routing change with the data time, plus pad hits, and replays them against the data. Clips can be moved, trimmed, muted and looped. SAVE TAKE writes `session.json` and 32-bit float WAVs to a folder you choose once (use `takes/`, git-ignored), or downloads a zip.

**Tests.** `cd tests && npm install && npm run unit` (pure modules, Node only), `npm run lint` (undefined names, missing imports), `npm run baseline` (registry, feeds and per-device offline renders compared with `baseline.json`), `npm run panel` (sound panel, every effect, army sounds, keyboard drag; about 40 s, `-- --shots` renews the screenshots), `npm test` (Play Rack): headless Chrome with a fake audio device, serves the rack itself, needs `rack/data.json` (80 checks: tracker accuracy, hope and harmony, record/replay, pads). Not yet tested with the real UMC22.

## Code structure (rack/js, plain ES modules, no build)
`index.html` loads `js/main.js` as a module. Nothing is bundled; change a file and reload (serve over http, see below).

| Folder | What |
|---|---|
| `core/` | Parameter registry (`dev()`, `PD`, `base`, `mod`, `eff`, `E`), `toN`/`fromN`, modulation (`computeEff`), presets, shared `state`, `hooks`, small helpers. Pure: no DOM, no audio |
| `data/` | Event kinds and the data feeds (`updateSources`, `jumpTo`) |
| `audio/` | Audio engine (buses, master chain), voice primitives, scale maths, the event scheduler (`fireEvent`, `schedule`) |
| `devices/` | One file per device: its `dev(...)` declaration (the parameters) and the voices it plays. `devices/index.js` lists them in rack order |
| `ui/` | Rack builder, knobs and faders, meters, video screen, sequencer shell, map; the custom elements `<rack-device>`, `<rack-knob>`, `<rack-fader>` (light DOM) |
| `play/` | Play Rack: input strips, YIN tracker, test source, hope and harmony, sequencer, CONTROL lane, WAV and zip, takes, pads and keys |
| `app/` | Frame loop, boot and transport buttons, the `window.rack` debug object |
| `main.js`, `start.js` | Entry point: devices register, the rack is built, the Play modules attach (`initHope()` ... `initApi()`) |

Rules that keep it working: mutable top-level values live in `core/state.js` (`state.x`), because a module cannot reassign an imported variable. Device order is the import order in `devices/index.js` (it is the order on screen and in presets). Modules that need the built rack do their start-up work in an `init...()` function that `main.js` calls at the end.

**Add a device.** 1. Create `devices/mydevice.js` with `dev('mydevice','MY DEVICE','#8ac4d8',[['level','level',0,1,0.5], ...],'one-line note')`; parameters are `[key,label,min,max,default,options]` (options: `log`, `step`, `unit`, `sel:[...]`, `tog:1`). Add its voice function in the same file (use `out()`, `osc()`, `env()` from `audio/primitives.js` and read parameters with `E('mydevice.key')`). 2. Add `import './mydevice.js'` to `devices/index.js` at the place where it should sit in the rack. 3. If it has a bus (a `level` parameter and its own meter), add its id to the list in `initAudio()` in `audio/engine.js`. 4. Call the voice from `audio/events.js`. 5. Add the colours to `FACE`/`ACC` in `ui/rack-builder.js`, its tab to `PANELS` in `ui/panel.js`, its id to `VOICES` in `devices/chains.js` (effects) and a short phrase to `devices/audition.js` (HEAR). 6. `cd tests && npm run lint && npm run unit && npm run baseline:update` (the registry hash changes on purpose), then describe the mapping in `docs/SOUND_MAPPING.md`.

## Folder layout
| Path | What |
|---|---|
| `rack/index.html`, `rack/css/`, `rack/js/`, `rack/data.json` | The web app (page, styles, ES modules; no build step) and its packed day of data |
| `data/` | Raw GDELT files and casualty counts (git-ignored) |
| `filter_gdelt.py`, `filter.json` | Filters a daily file to sonification items (mute US, tiers, merging) |
| `update_day.py` | Download + casualty counts + pack for one day, in one command |
| `pack_data.py` | Packs a day into `rack/data.json` |
| `tools/serve.py` | The local server of the VS Code task: static files of the repo (rack at `/rack/`, never `.env`, `data/`, `takes/`), no browser caching, so edited modules reload |
| `fetch_gkg_counts.py` | Gets casualty counts per article from GDELT GKG |
| `render_v2.py` | Offline render of one 30-min slot to wav (same sound idea as the rack) |
| `adsb_poll.py` | Polls adsb.lol military aircraft once a minute (for the later aircraft layer) |
| `docs/MODULES.md` | What every module does and how modulation works (controls generated from the page) |
| `docs/SOUND_MAPPING.md` | Exact data -> sound conversion, every number (including the Play Rack) |
| `tests/` | Node unit tests of the pure modules, headless Chrome tests of the Play Rack, and the baseline that proves a refactor did not change the sound |
| `takes/` | Your recorded takes (git-ignored) |
| `docs/screens/` | Screenshots at 1440x900 |
| `legacy/` | First, sparser renderer (single notes). Run from inside that folder |
| `out/` | Generated audio and tables (git-ignored) |

## Run the rack
Task **Rack: serve on http://localhost:8000** (it runs `python3 tools/serve.py`, which serves the whole repo so the page can load the ladder pictures from `assets/`), then open that address in Chrome (it forwards to `/rack/`). Opening `index.html` as a file will not work: the page fetches `data.json`, which needs a server.
Press POWER ON (browsers need a click before audio). Then:
- **DATA IN:** `speed` replays the day (30x default; 1x is real time), window start/length pick the part of the day, kind chips switch event types, US is muted by default.
- Every knob has a small `mod` button: pick a data feed (density, darkness, latitude, attention, rate, casualties, 2 LFOs) and an amount to move that knob with the data. The white dot is the live value.
- Devices: DRONE, PULSE (bass drum), SHAKER, STRINGS (armies, groups), WEAPONS, OCCUPATION/BLOCKADE, SEVERITY (brass), WOODWIND (casualties), EFFECTS. M mutes, S solos.
- Presets: Default, Dread, March, Ambient, Only drone, Fast replay. `save A` / `load A` keep a setup in the browser.

## Update to a new day
**One command:** task **Data: update to newest day** (or `python3 update_day.py [YYYYMMDD] [--no-counts] [--force]`). It downloads the GDELT daily file (https, no key), fetches the casualty counts, and packs `rack/data.json`; finished steps are skipped, so an interrupted run continues. Run it each morning (GDELT publishes a day's file the next morning, UTC). The manual steps below do the same one by one.

1. Download a GDELT 1.0 daily events file and unzip it into `data/` as `YYYYMMDD.export.CSV` (the usual address is `http://data.gdeltproject.org/events/YYYYMMDD.export.CSV.zip`; check against how you got your first one).
2. Optional casualty counts, task **Data: fetch casualty counts (GKG)**, or
   `python3 fetch_gkg_counts.py YYYYMMDD data/YYYYMMDD.export.CSV data/casualties_YYYYMMDD.csv --sample`
   It downloads about 120 files of GDELT's 15-minute article data (several hundred MB), keeps the articles behind your events in `data/gkg_YYYYMMDD.jsonl`, and writes one row per KILL/WOUND count entry. To change the theme list without downloading again, add `--from-cache` (and `--themes` to list the themes seen). `--sample` prints the column layout of the first line (checked on 2026-12-20: URL in column 5, V2.1 counts in column 7, counting from 1).
   The count rules (conflict theme, matching country, max 10,000, one event per article, above 500 = cumulative) are in `docs/SOUND_MAPPING.md`, section v3.
3. Task **Data: pack day into rack/data.json**, or
   `python3 pack_data.py data/YYYYMMDD.export.CSV data/casualties_YYYYMMDD.csv`
4. Reload the rack. Without a casualty file the woodwind stays silent unless you set its DEMO slider.

## Other tasks
- **Data: filter to items (CSV)**: the filtered event list with tiers and loudness, in `out/`.
- **Audio: render one 30-min slot**: a wav + mp3 and an event log in `out/` (`slot` 0-47; slot 12 is the richest on 18 Dec).
- **Aircraft: poll adsb.lol**: run this on the homelab, not on a laptop that sleeps. It appends `data/adsb/DATE.jsonl`. The aircraft layer is not in the rack yet. adsb.lol keeps no history, so every day you do not poll is lost. Example cron on the homelab:
  `* * * * * cd /path/to/war && python3 adsb_poll.py --once >> data/adsb/poll.log 2>&1`

## Known limits
- GDELT is media attention, not ground truth. The US is muted because domestic crime dominates it.
- The daily file has no time of day; the day is laid out by event-ID order (a proxy). The 15-minute 2.0 files would give real times.
- No casualty numbers in GDELT events; they come from the articles' own counts, which are noisy (years, ZIP codes and war-wide totals show up as counts). Counts are sanitised (see v3 rules); the rest can still be wrong.
- Actor classes (bass/cello/viola/violin) and tiers use simple type codes and keyword lists. They will misclassify some events.
- The sound is browser synthesis (Web Audio), not samples.
- Play Rack: recorded clips have no latency compensation; MIDI keys are note-on only; the click pad's samples mode is a stub; hardware use is untested so far.

## Data and licences
GDELT (free, cite it as the source), adsb.lol (ODbL, attribute), more feeds planned: NASA FIRMS (free key), USGS earthquakes, Cloudflare Radar (CC BY-NC), UNHCR (CC BY 4.0). Keep the project non-commercial. API keys go in a `.env` file or environment variables, never in code or chat.

## Ideas, next
1. Year-like values (1900-2100) still pass as casualty counts; decide how to drop them.
2. Live feed: poll the 15-minute GDELT files so the rack plays "yesterday" continuously.
3. New devices: military aircraft (adsb.lol), thermal anomalies (FIRMS), GPS interference, internet outages (silence), displacement (slow bass).
4. Real instrument samples instead of synthesis.

## Deploy
GitHub Actions (`.github/workflows/ci.yml`) runs lint, unit, browser and panel tests on every push and pull request; on `main`, when they pass, a self-hosted runner labelled `conflictron` on the web host runs `deploy/deploy.sh` there (user service `conflictron-runner`). The ladder pictures (`assets/`) are not in git: after changing them, deploy once by hand. By hand:
`sh deploy/deploy.sh` uploads `rack/` and `assets/` (nothing else) to the ssh host in `DEPLOY_HOST` (environment or `.env`) and runs them in a read-only nginx container (`deploy/compose.yml`). No port is published: a reverse proxy or tunnel on the Docker network `edge_conflictron` serves `http://conflictron-web:8080`. The deploy also installs a daily data update on the host (`deploy/update.sh`, cron at 02:20, 08:20 and 14:20 host time; it shows the day before yesterday, keeping the 24-hour delay; log in `apps/conflictron/pipeline/update.log`). The host's `data.json` is then newer than yours and a deploy leaves it alone. Optional alert: make a check at a monitor such as healthchecks.io (period 12 hours, grace 7 hours), put its ping address in `.env` as `HEALTHCHECK_URL` and deploy; every successful update pings it, and it emails you when the pings stop.
