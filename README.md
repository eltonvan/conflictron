# Conflict Rack: open conflict data as a playable instrument

Turns one day of open GDELT conflict events into continuous music, and puts every sound on a "rack" of devices whose knobs you can turn live and route data feeds into. It is a tool for awareness, not a spectacle: the events are real harm to real people, and the 24-hour delay and aggregation keep it from any operational use. Non-commercial.

## Open it in VS Code
1. File > Open Folder... > `art/war`. Accept the recommended extensions (Python, Claude Code, Markdown).
2. Optional, only for the audio renderer: `python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt` (also needs `ffmpeg` for mp3).
3. Run tasks with Terminal > Run Task... (list below). Nothing needs installing for the rack itself.

## Folder layout
| Path | What |
|---|---|
| `rack/index.html`, `rack/data.json` | The web app and its packed day of data |
| `data/` | Raw GDELT files and casualty counts (git-ignored) |
| `filter_gdelt.py`, `filter.json` | Filters a daily file to sonification items (mute US, tiers, merging) |
| `pack_data.py` | Packs a day into `rack/data.json` |
| `fetch_gkg_counts.py` | Gets casualty counts per article from GDELT GKG |
| `render_v2.py` | Offline render of one 30-min slot to wav (same sound idea as the rack) |
| `adsb_poll.py` | Polls adsb.lol military aircraft once a minute (for the later aircraft layer) |
| `docs/SOUND_MAPPING.md` | Exact data -> sound conversion, every number |
| `legacy/` | First, sparser renderer (single notes). Run from inside that folder |
| `out/` | Generated audio and tables (git-ignored) |

## Run the rack
Task **Rack: serve on http://localhost:8000**, then open that address in Chrome. Opening `index.html` as a file will not work: the page fetches `data.json`, which needs a server.
Press POWER ON (browsers need a click before audio). Then:
- **DATA IN:** `speed` replays the day (30x default; 1x is real time), window start/length pick the part of the day, kind chips switch event types, US is muted by default.
- Every knob has a row under it: pick a data feed (density, darkness, latitude, attention, rate, casualties, 2 LFOs) and an amount to move that knob with the data. The orange tick is the live value.
- Devices: DRONE, PULSE (bass drum), SHAKER, STRINGS (armies, groups), WEAPONS, OCCUPATION/BLOCKADE, SEVERITY (brass), WOODWIND (casualties), EFFECTS. M mutes, S solos.
- Presets: Default, Dread, March, Ambient, Only drone, Fast replay. `save A` / `load A` keep a setup in the browser.

## Update to a new day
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

## Data and licences
GDELT (free, cite it as the source), adsb.lol (ODbL, attribute), more feeds planned: NASA FIRMS (free key), USGS earthquakes, Cloudflare Radar (CC BY-NC), UNHCR (CC BY 4.0). Keep the project non-commercial. API keys go in a `.env` file or environment variables, never in code or chat.

## Ideas, next
1. Casualty counts from the GKG run, then tune the woodwind.
2. Live feed: poll the 15-minute GDELT files so the rack plays "yesterday" continuously.
3. New devices: military aircraft (adsb.lol), thermal anomalies (FIRMS), GPS interference, internet outages (silence), displacement (slow bass).
4. Real instrument samples instead of synthesis.
