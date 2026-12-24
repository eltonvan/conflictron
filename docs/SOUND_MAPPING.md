# Conflictron: exact data -> sound conversion

Source: GDELT 1.0 daily events, 2026-12-18 (`20261218.export.CSV`), packed into `data.json`. Source of truth is the code in the rack (`rack/js/`); this file describes it.

## 1. What each event carries
| Field | From GDELT column | Used for |
|---|---|---|
| kind | EventCode 190..196, root 20, root 18 | which weapon/bass voice |
| lat, lon | ActionGeo lat/long | pan (lon), fallback pitch (lat) |
| art | NumArticles | severity voice, pick order |
| src | NumSources | confidence |
| tone | AvgTone | occupation pitch (+3 if tone >= 0), darkness feed |
| tier | actor types + names (see 4) | loudness |
| hasA1/hasA2, a1lat/a2lat | Actor names present, Actor1/2 geo lat | army voices and their pitch |
| geo | ActionGeo type (1 country .. 5 state) | confidence |
| us | ActionGeo country == US | mute switch |
| tmin | event-ID rank across the day | position in the day (proxy for clock time) |

Packed out beforehand: events with a COP, CRM, JUD, MED, LAB, BUS, EDU or ELI/LEG actor type, and events without coordinates.
Kinds: 0 force(190), 1 blockade(191), 2 occupation(192), 3 small arms(193), 4 artillery(194), 5 air(195), 6 ceasefire violation(196), 7 mass violence(root 20), 8 assault(root 18).
Texture events (shaker): roots 13 threaten, 15 exhibit force, 16 reduce relations, 17 coerce.

## 2. Shared rules
- **Timing.** Data time advances at `speed` data-seconds per real second. An event is queued when data time passes its tmin and fires on the next 16th step of the music. At most `max events/step` (3) fire per step, highest article count first; the rest are dropped. Also filtered: kind switches, `src >= min sources`, US muted.
- **Tempo.** bpm = lerp(bpmMin 54, bpmMax 96, density*follow + (1-follow)*0.5), follow 0.8. A step is a 16th: 60/bpm/4 s. Swing delays odd steps.
- **Confidence.** conf = min(1, ln(1+src)/ln(16)) * (geo >= 3 ? 1 : 0.6).
- **Loudness.** amp = lerp(1, tierWeight, tierContrast 0.7) * (0.25 + 0.75*conf). tierWeight: high 1.0, mid 0.6, low 0.3.
- **Blur.** reverb send per voice = 0.08 + 0.6 * uncertainty(0.6) * (1 - conf). Weak sources are blurrier.
- **Pan.** lon/180, clamped to -1..1 (armies add -0.35 / +0.35).
- **Scale.** Phrygian above the drone root: semitones {0,1,3,5,7,8,10}. pickScale(x, lo, hi) lists scale notes in [lo,hi] and takes index round(x*(n-1)). lat01 = clamp((lat+60)/130, 0, 1).
- **Drone root.** rootMidi = 31 + round(latitudeFeed*10) + root offset (G1..F2 range). latitudeFeed = article-weighted mean latitude of events in the last 10 data minutes.

## 3. Feeds (0..1) used for modulation and tempo
- density: conflict events (roots 18/19/20, non-US) per minute, 15-min smoothed, divided by the day's 90th percentile, clamped.
- darkness: clamp(-mean tone / 8, 0, 1), last 10 min.
- latitude: (article-weighted mean lat + 60)/130.
- attention: mean ln(1+articles) / ln(60).
- rate: events in the last 10 min / 30, clamped.
- lfo1, lfo2: sine, default 0.08 Hz and 0.35 Hz.
Modulation: n' = clamp(n + amount*(feed - 0.5)), n = knob position 0..1. Amount slider -100..100 maps to -2..+2. Defaults: drone.bright <- density 0.6; army1.bright <- attention 0.4; shaker.level <- rate 0.35; reverb mix <- darkness 0.3; kick sweep <- density 0.2.

## 4. Tier rule
high: actor type MIL or REB, or a keyword (terror, militant, Islamic State, Hamas, Hezbollah, Taliban, al-Qaida, Shabaab, Boko Haram, Houthi, rebel, insurgent, jihad, separatist) in an actor name, or Actor1 and Actor2 from different countries.
mid: root 20, actor type UAF, or gunman/gunmen/shooter/attacker in a name.
low: everything else.

## 5. The sounds
**DRONE** (continuous). 4 oscillator pairs, each a triangle and a sawtooth detuned -/+ 12 cents. Notes: root, root+7, root+13 (dark) with levels 0.28/0.22/0.16, plus root-12 at sub(0.5)*0.5. Chord alternatives: {0,7,15}, {0,7,17}, {0,7,12}. Lowpass at 120*2^(bright*5) Hz (bright 0.35 -> ~380 Hz; density pushes it up). Shimmer: 0.15 Hz sine on amplitude, depth 0.3*0.35. Pitch changes glide with time constant glide/3 (3 s default). Level 0.5.

**BASS DRUM (pulse)**. Step 0 of every bar: full. Step 8: level 0.6. Step 14: ghost hit (0.3), probability ghost(0.3) * (bpm > 70 ? 1 : 0.4). Sine sweeping from pitch+sweep (44+95 Hz) down to pitch in 60 ms, exponential decay 0.22 s. Click: bandpassed noise 2.5 kHz, 15 ms, 0.4*click(0.25). Level 0.8. Also played with artillery and mass violence.

**SHAKER**. Each queued texture event adds to a hit count; one hit per step. Noise through a highpass at 5500 Hz, decay 0.03 s. Velocity = (step%4==0 ? 1 : 0.55) * (0.4 + 0.6*accent*(on-beat ? 1 : 0.4)) * min(1, 0.4 + hits*0.15). Random pan +/-0.3. Level 0.5 (rate feed adds). Trigger modes: threat/force events, conflict events, both, steady 16ths.

**ARMY 1 / ARMY 2** (needs a named actor). Pitch: army 1 = pickScale(lat01(actor1 lat, else event lat), 48..72) + shift; army 2 = pickScale(lat01(actor2 lat)*0.8+0.2, 55..79) + shift. Two sawtooths detuned -/+6 cents, vibrato 5.2 Hz depth freq*0.006*0.4. Lowpass 400*2^(bright*4) Hz (0.5 -> 1600 Hz; army 2 0.6). Attack 0.25 s, length 3 beats, release 0.4 s, peak amp*0.5. Pan = lon/180 -/+ 0.35. Levels 0.5 / 0.45.

**WEAPONS**, chosen by kind:
- artillery: timpani sine at mtof(root+12+tune), from 1.5x down in 50 ms, decay 0.5 s, velocity amp*0.9, plus a bass-drum hit at amp*0.6.
- air: missile. Sawtooth 2200 -> 180 Hz over 1 s through a 3 kHz lowpass plus bandpassed noise sweeping 5000 -> 400 Hz. Peak amp*0.35.
- small arms: burst of 3 sawtooth plucks, one 16th apart, pitch pickScale(lat01, 72..96), each decaying in 0.35 s, amp*(1 - 0.12*j), lowpass 600*2^(0.6*4) Hz.
- assault: tom 130 Hz, decay 0.2 s, amp*0.7.
- force / ceasefire violation: tom 90 Hz, decay 0.3 s, amp*0.6.
- mass violence: tom 60 Hz, decay 0.6 s, plus a bass-drum hit at full amp.

**OCCUPATION / BLOCKADE**. Occupation: triangle at root-12 (+3 if tone >= 0) with a sine an octave below. Blockade: sawtooth at root-12 with sine sub. Lowpass 150*2^(0.3*4) Hz, attack 0.5 s, length 6 beats, release 0.6 s, peak amp*0.55, pan lon/180*0.4.

**SEVERITY (brass cluster)**. Fires if kind is mass violence or articles >= 20. Three sawtooths at root-12 + {0,1,6} (tense), {0,7} or {0,3,7}, each detuned randomly +/-7 cents. Lowpass 200*2^(0.3*4) Hz, attack 0.5 s, length 6 beats * (0.5 + g), g = min(1, ln(1+articles)/ln(101)), peak amp*0.4, pan lon/180*0.5, reverb 0.4. Not casualty counts: GDELT has none.

**EFFECTS**. Reverb: convolution with a noise impulse (decay (1-t)^3.2), 2.5 s. All sound feeds it equally, plus the per-voice blur sends above. Mix 0.35*1.2 (+ darkness). Delay 0.375 s, feedback 0.4, mix 0.15. Master lowpass 14 kHz, compressor, master 0.8.

## 6. Known weak spots
- tmin is a proxy: event-ID order, not real clock time.
- Geo type 5 (world state) counts as precise in the app but 0.6 in the Python filter.
- Tone and article counts describe the media coverage, not the event.
- Tier is keyword-based and can be wrong for merged or mis-geocoded events.

---
## v2 changes (replaces the ARMY 1 / ARMY 2 section above)

**Casualty data.** GDELT's events file has no casualty numbers. They come from GDELT's GKG files (the `KILL` and `WOUND` counts found in each article): `fetch_gkg_counts.py DATE EVENTS.CSV out.csv` downloads the day's 15-minute GKG files and joins them to events by article URL (max per article, never summed). Then `pack_data.py EVENTS.CSV out.csv` rebuilds `data.json` with a `killed` count per event. Weak spots: counts are what an article states (often cumulative totals or estimates), and an event only gets a number if its article URL is in GKG.

**STRINGS (armies, groups).** Each named side plays a string instrument chosen by what it is: armed forces (type MIL) = double bass; state/government (type GOV or no type, e.g. a country name) = cello; rebels/militants (REB, UAF, or a terror keyword in the name) = viola; civilians and others = violin. If both sides land on the same instrument, the second side moves up one (cello -> viola; violin -> viola). Range per instrument: bass 28-52, cello 36-64, viola 48-76, violin 55-91 (MIDI), Phrygian on the drone root. Start note = actor latitude across the range. Phrase: `phrase length` (4) notes, each `note length` (2) steps, rising by 1 scale step (sometimes 2 or 3; deterministic from the event time).
- Question/answer (default): side 1 plays the rising phrase; one phrase later side 2 plays the same shape reversed (falling), last note snapped to the nearest root note, so it resolves.
- Simultaneous (probability `simultaneous chance`, 0.3 by default; a density feed can raise it): both play at once, side 2 as the mirror (falling).
- One named side alone: side 1 asks; side 2 answers.
- Bowed sawtooth pair (+/-6 cents), lowpass per instrument (380/750/1200/1900 Hz * 2^((bright-0.5)*3)), vibrato 5.2 Hz, attack 0.06 s, note length 95% of the step so the line is legato. Pan: lon/180, side 1 left and side 2 right by spread*0.7.

**WOODWIND (casualties).** One staccato note per person killed. If the count exceeds `max notes per event` (48), 48 notes play and each stands for count/48 people (the log shows it). Notes run in a line of 16ths starting `start delay` (2) steps after the weapon hit.
- Register and start note: r = 0.65 * lat01 + 0.35 * (1 - darkness of this event's tone). The start sits at r across MIDI 34-93 (Phrygian scale).
- Contour: the line starts falling if tone < 0, rising if tone >= 0, and flips direction with 30% probability per note (deterministic). Leap size = 1 + round(attention * 2 * leap), where attention = min(1, ln(1+articles)/ln(100)); more coverage means bigger leaps.
- Rhythm: small arms play at double speed, occupation at half speed, everything else 16ths. Every 10th note is accented (+60%) so you can count.
- Loudness and blur: the same amp and reverb-by-uncertainty rules as every other voice; pan lon/180.
- Timbre follows pitch: below MIDI 52 bassoon (formant 520 Hz), 52-65 English horn (950 Hz), 66 and up oboe (1500 Hz). A sawtooth through a bandpass plus a triangle through a lowpass. Staccato: 8 ms attack, decay to silence in 35% of the step.
- DEMO slider: pretends every event has N persons, for tuning without data. Real counts override it. At most about 260 woodwind notes can be pending at once; extra ones are skipped.

---
## v3 changes: casualty count rules and woodwind level (design decisions from the chat)

**1. Count sanitising** (`fetch_gkg_counts.py`, `pack_data.py`). A GKG count is kept only if
- the article carries at least one conflict theme: `ARMEDCONFLICT, TERROR, TAX_TERROR_GROUP, MILITARY, REBELLION, UNREST_BELLIGERENT, WB_2433_CONFLICT_AND_VIOLENCE, WB_2462_POLITICAL_VIOLENCE_AND_WAR, WB_2468_CONVENTIONAL_WAR, WB_2467_TERRORISM, WB_2492_COUNTER_TERRORISM, WB_2445_NON_STATE_SECURITY_ACTORS`. Left out on purpose: `KILL`, `WOUND`, `CRISISLEX_*` (every article with a count has them), `SECURITY_SERVICES` (mostly police), `WB_2432_*` and `WB_2470_*` (very broad). Theme tags are noisy: a film review can carry `ARMEDCONFLICT`, so the other two rules do the real work;
- the count's own location country (FIPS code in the count entry) equals the event's ActionGeo country;
- the count is at most 10,000 (larger entries are dropped, then the next largest valid entry of that article is tried).
The same rules apply to WOUND counts. Per article the largest valid count is used (never summed).

**2. One event per count.** Of the packed conflict events that share the article's URL, only events in the count's country are candidates. The count goes to the candidate nearest to the count's own location if that is within 100 km (haversine), else to the candidate with the most articles. All other events from that article get 0.

**3. Cumulative totals.** A killed count above 500 (`wood.cum`) is flagged cumulative (it is a running total, not people in this event; 500 itself is per-person).
- Woodwind: no per-person notes for those events. Per-person notes only for counts of 1..500 (still capped at `max notes per event`, 48).
- Severity voice: one long low brass swell instead (it replaces the ordinary severity brass for that event). Chord = root-12 + the severity cluster, sawtooth, attack 40% of the length, release min(2.5 s, 30% of the length), lowpass opening from 60 Hz to 200*2^(bright*4) Hz over the first 45% and closing to 90 Hz. Length in beats = 8 + (16-8) * ln(count/500)/ln(10000/500), clamped to 0..1 of that range (so 500 -> 8 beats, 10,000 -> 16). `sev.cumMin` 8 and `sev.cumMax` 16 are my numbers, not from the chat; the log shows "cumulative total N -> brass swell X beats".
- The `casualties` modulation feed still uses all counts (cumulative ones included).

**4. Woodwind loudness.** Default `wood.level` lowered 0.5 -> 0.12. Loudness scales gently with persons: amp * lerp(`wood.pmin` 0.7, 1, ln(persons)/ln(500)). The woodwind bus has a soft limiter: compressor (threshold -16 dB, knee 12, ratio 12, attack 3 ms, release 120 ms) followed by a tanh soft clip (k = 1.6, output can never exceed 1.0).
Measured (true per-sample peaks at each bus output, densest woodwind minute 12:16, data day 2026-12-18, speed 30): woodwind 0.44 (before: 3.25 on a different window), strings 0.62, drone 2.18, weapons 0.63, pulse 0.59, severity 0.55. The pre-master mix peaks at 2.18, all of it the drone (existing behaviour, caught by the master compressor); I did not change the drone level.

---
## Play Rack, stage 1: your playing steers the data music

Page: the PLAY tab (`rack/js/play/`). Everything here is idle until you play: with H = 0 and no stable bass note the data rack sounds exactly as before (same scale, same root, same bus gains, tempo untouched). Samples, voice, "swap to sample" and "transform" are not built (TODO).

**Input.** Two strips: CH1 = left (mic/line), CH2 = right (INST 2). Each has a source (hardware / test synth / wav file), a channel map (L, R, L+R at 0.707 each), trim (0.1-10x), noise gate (-80..-20 dB, default -55), pan, low-pass, drive (tanh, up to 25x), delay and reverb sends. The capture asks for echoCancellation / noiseSuppression / autoGainControl off, channelCount 2, latency 0.01 s; the chosen device is remembered (localStorage) and a name matching UMC / U-Phoria / Behringer is preferred. A 1-channel device sets both strips to input 1 and says so. Software monitoring: the strip's dry signal is muted while the source is hardware and "I use the interface's Direct Monitor" is on (default). The effect sends still play. Test synth and wav sources are always heard. Never monitor in both places.

**Level, gate, onset** (per strip, once per frame, from the raw signal after trim). RMS and peak over 2048 samples; clip light at peak >= 0.985. Gate opens when RMS dB > threshold, closes 150 ms after it falls 3 dB below it. `lvl` = (clamp(dB, -60, 0) + 60)/60 while the gate is open, smoothed (attack 80 ms, release 500 ms). Onset: RMS more than 5 dB above its own 120 ms average, at most one per 120 ms, or a new stable note; the onset value is 1 then decays with a 250 ms time constant.

**Pitch tracker.** YIN (threshold 0.15, 28-450 Hz) in an AudioWorklet, run on a decimated signal (about 12 kHz, 2-pole 1.5 kHz low-pass first), one estimate every 10 ms, window 1.3 x the longest period + the longest period (30 Hz). The best lag is refined by a search on fractional lags (+-1 sample, 0.05 steps). If a worklet cannot load, the same function runs on the main thread. Tested on synthesized E1..G3 (sine, sawtooth, a weak fundamental): within 3 cents (sine/weak: under 1); a decaying note within 1 cent; silence and noise give no pitch.
A frame counts as pitched if the gate is open, clarity >= 0.85 (`play.clarity`) and 28 < f < 450. The note is the median of the last 5 estimates. **Stable note:** a candidate must persist 150 ms (`play.hold`) before it becomes the stable note; it only leaves the current note when more than 70 cents away (`play.hyst`); a jump of whole octaves needs twice the hold (octave-error guard). No pitched frame for 0.6 s: the note is "held" (kept as the last root), not active.

**Feeds** (usable under any knob's `mod`, from CH2): `bassLevel` = CH2 `lvl`; `bassPitch` = (stable note - 28)/27 clamped to 0..1 (E1 = 28 to G3 = 55; the last note is kept in pauses); `bassOnset` = the decaying onset trigger; `hope` = H.

**Harmony.** One scale object `SCALE = {root, mode}` replaces PHRYG/rootMidi in every melodic voice (strings, woodwind, bass, brass/swell, timpani root). Modes by H: Phrygian, Aeolian, Dorian, Mixolydian, Lydian. Mode index = round(4 H) with 0.06 hysteresis (so the mode centres sit at H = 0, 0.25, 0.5, 0.75, 1). Root: while a harmony-routed strip has a stable note, root = that note folded into MIDI 31..42 (the drone range). It stays while H > 0. When playing has stopped and H has decayed to 0, root and mode go back to the data's. "Root follows the bass" and "mode morphs with H" can be switched off.

**Hope H (0..1).** Playing = the level of any hope-routed strip (default CH2) is above 0.35 (`hope.thresh`). While playing: H += dt/`rise` x min(1, lvl/0.7) (`rise` default 8 s: a level of 0.7 or more, about -18 dB RMS, takes 8 s from 0 to 1). When not playing for 0.5 s: H -= dt/`fall` (default 8 s). Hope off holds H at 0.
**Fade.** Per data voice: gain = 1 - H x share x (1 - trace), trace = `hope.floor` 0.10. It multiplies the voice's bus gain and the voice's reverb send, so a faded voice does not keep a full reverb tail. At share 1 and H 1 the voice is at 10%, never silent. Default shares (my numbers, not from the chat): weapons 1, severity 1, pulse 0.6, shaker 0.5, drone 0.4, bass 0.3, strings 0.2; woodwind and the effects are not faded. Fade only: the "swap to sample" and "transform" outcomes are stubs.

**Patch bay** (registry toggles, so they are recorded and modulatable): per strip, own channel (heard through its FX into the BASS PLAY MIX, which goes to the master after the data compressor), harmony, hope, recorder; plus master and control recorder arms. Defaults: both strips own + recorder; CH2 also harmony + hope; CH1 harmony and hope off. The soloing of a data voice does not silence the strips; soloing a strip silences the data voices.

**Sequencer.** Timeline in seconds with a bar ruler (4 beats at the locked tempo, default 80 bpm). Tempo: free (the data rack's density tempo) or locked; locked is forced while recording (`lock tempo while recording`, default on). Transport: record, play/pause, stop, rewind, loop (restarts at the session end, the longer of the last clip, the last event and 4 bars), optional click and count-in (0 beats by default), punch-in/out (seconds). Lanes: CH1 and CH2 raw audio (taken after trim, before the gate), MASTER bounce (stereo, after the master level; includes the BASS PLAY MIX and playback), CONTROL. Capture is an AudioWorklet that records float32 and posts it in chunks. Clips: drag to move, drag the edges to trim, or type start / trim in / length; mute, loop (repeats the region to the session end), delete, export one MP3. No latency compensation: a clip is placed where its first sample arrived.
**CONTROL lane.** From the start of recording it stores a snapshot of every parameter and modulation, then every later change of a parameter, modulation or patch-bay toggle (`b`, `m`), data play/pause (`p`), the data time every second (`dt`) and, every 100 ms, the performance state `f = [H, root, bassLevel, bassPitch, bassOnset]`; each change also stores the data time `d`. Replay restores the snapshot, jumps the data to its time, re-applies the changes at their times and takes H, root and the bass feeds from the recorded `f` instead of the live tracker. (The recorded audio does not pass through the tracker again.) Keys starting with `seq.` are not recorded.
**Recording and MP3.** MASTER, CH1, CH2 and CONTROL are armed by default. MASTER is everything heard. A CH clip that ran silent is not kept; one whose sound is already in the MASTER bounce (own channel on, no Direct Monitor) stays silent while the master clip plays and is left out of the mix, so nothing is doubled (soloing the CH lane plays it). After a take a player under the timeline holds the mix as MP3; while it plays the audio engine is suspended, so only the recording is heard. DOWNLOAD MP3 gives the same file: stereo, 192 kbit/s, every clip that is not muted, trimmed as on the timeline, without the silence before the first one, scaled down only if the sum would clip; a looped clip is written once. Encoder: LAME in JavaScript (`rack/js/vendor/lamejs.js`, LGPL-3.0), loaded on first use. Transport play with nothing ahead of the playhead starts at the last take. While a master clip is audible, replay of the CONTROL lane does not play the recorded pad and key notes again.
**Takes.** Folder chosen once (File System Access API, remembered): `takes/take-YYYYMMDD-HHMMSS/` with `session.json` and one 32-bit float WAV per clip (`ch2-001.wav`). `takes/` is git-ignored. Without the API (or on shift-click) a zip with the same files downloads. LOAD reads a take folder (the newest in `takes/`) or `session.json` + the WAVs.

**Questions for the design chat** (defaults above stand until answered): (1) fade shares per voice, and whether woodwind should fade; (2) mode centres at H = 0 / 0.25 / 0.5 / 0.75 / 1; (3) rise reference level 0.7; (4) CH1 harmony and hope off by default; (5) the control lane replays H and root from recorded values, not from the audio; (6) a master bounce plays on top of the live data music, so mute one when replaying; (7) no latency compensation for recorded clips.

---
## Play Rack: click pad, XY pad, MIDI keyboard, audio I/O

**Pad voice** (shared by the pads and the keyboard, each on its own bus with a fader and meter, straight to the master after the data compressor; not faded by H): a triangle plus a sine one octave up at 0.35, through a low-pass, 4 ms attack, exponential decay to silence, a reverb send (`pad.rev`). X = brightness: cutoff = 250 x 2^(6 X) + f Hz. Y = decay: 0.15 + 2.4 Y seconds. Velocity 0.8 from the pads. All numbers are mine.
**Click pad** (4x4; keys `1 2 3 4 / Q W E R / A S D F / Z X C V`, top row to bottom row; bottom-left, Z, is the lowest). Modes: *notes*: pad i is the i-th note of the current scale object (`SCALE.root`, `SCALE.mode`), starting at the root at or below `root + 24 + 12 x octave`; *chords*: the triad on degree i (scale notes i, i+2, i+4); *samples*: a silent stub for the later sample stage. So the pads follow the data's root and mode, and your bass when it has taken over. The names show on each pad and as its hover text. Each hit raises H by `pad.bump` (0.05, 0 turns it off) and counts as playing for 0.5 s. On the Play tab the pad keys take precedence over other single-key shortcuts (so `S` no longer expands the sequencer there; the button and a double-click on the timeline still do). The record shortcut `R` is gone for the same reason.
**XY pad.** Drag, or arrow keys (0.05 steps). X and Y are the registry parameters `pad.x` and `pad.y` (also knobs, also modulatable) and the feeds `padX`, `padY`.
**Recording.** Pad and keyboard hits go into the CONTROL lane as `n = [midi, velocity, "pad"|"keys"]` with their time and the data time; XY moves are recorded as parameter changes. Replay plays the notes again (a note more than 0.3 s in the past is skipped when you start mid-take). The master bounce also records them as audio.
**MIDI keyboard.** 25 keys, C3-C5, shifted by `keys.oct`; mouse or touch at `keys.vel`; ENABLE MIDI (Web MIDI, Chrome/Edge) lets a hardware keyboard play it (note-on only, voices decay on their own, no sustain pedal, no pitch bend). The computer keys belong to the pads.
**Audio I/O** (left column, top). Input: the device list, ENABLE INPUT, refresh; the choice is remembered. Output: `AudioContext.setSinkId` (Chrome/Edge 110+) lets the whole rack play to any output (for example the UMC22); "system default" otherwise; remembered. Output names appear after the input has been enabled once (the browser hides device names before that).

**Fix:** a stale bass note no longer becomes the root again when a pad hit raises H: a new root override needs a strip that is playing now (it then stays while H > 0, as before).

## MIDI keyboard sounds (patches)
Added on request (not a data-to-sound mapping: no data feed is involved; the existing mappings are unchanged). Device `keys`, parameter `keys.patch` (0..4, a select, so it is in presets and its changes are recorded in the CONTROL lane), buttons TONE / BIRD / WAVES / RAIN / CHIMES above the keyboard. The pad (`pad` device) keeps its own voice. All sounds are synthesised in `rack/js/play/sounds.js`; they go to the `keys` bus (level fader, meter) and send to the reverb. One-shot per key press (no note-off), so the on-screen keys, hardware MIDI, replay from the CONTROL lane and the same code path. `keys.oct` shifts the pitch for all of them; velocity sets the level.

| Patch | What a key press does |
|---|---|
| tone | The pad voice (triangle + octave sine, low-pass; pad X = brightness, pad Y = decay). The default, unchanged |
| bird | 2 to 5 chirps, each 50-120 ms with a rising (65 %) or falling pitch sweep, a 2nd harmonic and a 25-40 Hz vibrato, 40-100 ms apart, random pan. Base pitch 1400..5200 Hz from the key: `1500 + (midi-48)*55` |
| waves | One breaking wave: white noise through a low-pass that opens from 350 Hz to about 2.6 kHz over `rise` and closes again, level swelling and then decaying, plus a high-passed (4.2 kHz) foam layer that fizzes out later. Lower keys give bigger, slower waves: `size = clamp(1.4 - (midi-36)/60, 0.6, 1.4)`, `rise = 0.9*size` s, length `3.2*size + 0.8` s. At most 4 at once |
| rain | A soft band-passed noise bed (2.2-5.7 kHz) plus random drops (short falling sine blips 1.5-4.2 kHz) for `2.5 + 3.5*velocity` s. Higher keys give lighter, brighter, denser rain: `light = clamp((midi-36)/48, 0, 1)`, 22 to 62 drops per second. At most 3 at once |
| chimes | A bell: sine partials at 1, 2.76, 5.4 and 8.93 times the pitch (one octave above the key), decaying faster the higher the partial, ringing 1.5 to 3 s |

**Conflict group** (patches 5 to 9, red buttons): the data's own voices under your fingers. They are played by their own devices, so their level, attack, brightness and tune settings apply, and they go through that device's bus (strings, sev, weapons, wood); `keys.level` scales them (relative to its default 0.8) and the keys meter does not show them.

| Patch | What a key press does |
|---|---|
| army | A string section on the key: the instrument follows the pitch as for the data (below C3 double bass, below C4 cello, below C5 viola, above that violin), the note folded into that instrument's range, 1.6 to 3 s. Two players (panned left and right, 15 ms apart) and the octave below |
| dread | A long low brass swell (the cumulative-count voice, length from `sev.cumMin..cumMax`) on the key folded into MIDI 28..46, plus a second swell a semitone above it (the phrygian second). At most 2 at once |
| drums | Artillery: a timpani hit on the key's pitch (one octave down, folded into 36..60), decay 0.7 to 1.6 s with velocity, and the bass drum under it above velocity 0.65 |
| brass | One brass note (the mass-violence voice), key folded into MIDI 34..58, length from `sev.beats` and velocity |
| woods | One staccato woodwind note (as for one person killed), the key folded into MIDI 46..84. Quiet at the default `wood.level` 0.12 |

Peaks measured on the bus of each sound with 3 notes at velocity 0.9: tone 0.55, bird 0.36, waves 0.29, rain 0.14, chimes 0.33, army 0.41, dread 0.19, drums 0.52, brass 0.57, woods 0.27 (these peaks are before the master chain).

Device order: the MIDI KEYBOARD is now the first device on the PLAY tab, followed by the click pad (section INSTRUMENTS), then the strips. This changes the registry order, so presets and the CONTROL lane keep working (they use keys), but the registry hash in `tests/baseline.json` was updated. Open: whether these should be tied to the data later (for example rain brighter with the latitude feed), and whether the pads should get the same patches. Both are design questions for the chat.


## Video screen: IMAGES source (hope ladder)
New default source of the video screen (`rack/js/ui/ladder.js`, pure logic in `rack/js/data/ladder.js`); SCOPE, TEST and OFF remain. The pictures are `assets/ladder/step_0..8` made by `tools/gen_images.py` (docs/IMAGES.md). They are the background; the audio waveform of the master is drawn on top (dark outline plus cyan line), so it is always visible. Without pictures the background is a plain grey gradient.

- **V (interim formula, not final):** `V = clamp(0.6*(1 - darkness) + 0.4*H)`, `darkness` = the data feed (negative average tone of the recent events), `H` = the Play Rack hope value. V is smoothed with a 20 s time constant. The ladder step is `round(V*8)` and only changes when V has moved more than 0.7 steps away from the current one. So the data alone keeps the screen between ash and dawn (darkness 0.23..0.79 on 2026-12-19 gives V 0.46..0.14), and playing (H up) lifts it toward the open sky. The chat's formula `V = 0.6*(1-T) + 0.4*B` needs the playing analysis (tension T, brightness B) of Part A; when that exists the inputs change, the rest stays.
- **Pictures:** a random picture of the current step (seeded random, `mulberry32`, seed 20261220 until the session seed exists), never the same twice in a row; new one every 12 to 20 s or when the step changes. Transition 3 s, chosen at random: crossfade, left-to-right wipe, or noise dissolve (blocks). Each picture zooms and pans slowly (1.04 to 1.14 over 40 s, direction random).
- **Data motifs, faint:** latitude feed -> colour temperature (soft-light tint from warm orange at 0 to cool blue at 1, alpha 0.35); density feed -> up to 36 drifting white specks; each recent event (first 8 s) -> a thin expanding ring at its place on the equirectangular map, alpha 0.30 fading out. Film grain (overlay, alpha 0.16) and a vignette.
- Runs under the screen's 30 fps cap and pauses when the screen is collapsed or the tab is hidden. Pictures load lazily, one at a time.
- Serving: the page loads `../assets/ladder/`, so the server must serve the repo folder: `tools/serve.py` does (rack at `/rack/`, `/` redirects there; `.env`, `data/`, `takes/`, `.git`, `tests/` are never served).

## SYNTH device (keyboard synthesizer)

A playable subtractive synth, second device in the Play rack (after KEYS), also reachable as keyboard patch `SYNTH`. It is not tied to the data: it only follows the played notes (and the global modulation matrix, like every knob). No existing data-to-sound mapping changes.

Voice: oscillator 1 + oscillator 2 (waves, octave, detune, mix) + sub oscillator + noise, optional soft-clip drive, filter (type, cutoff, resonance, envelope amount, key tracking, filter decay), amplitude ADSR, one shared LFO (rate, depth, target: pitch / filter / amp), reverb and delay sends into the master chain. Poly mode: 16 voices, the oldest non-releasing voice is stolen. Mono mode: one voice, legato with glide, note stack on release. Bus limiter (threshold -10 dB) keeps chords and 40 simultaneous notes below clipping.

MIDI: note on/off, sustain pedal (CC64), mod wheel (CC1, LFO depth), pitch bend (range 0..12 semitones), channel aftertouch (filter). Note-offs are recorded in the CONTROL lane and replayed. Quick sounds: INIT, PAD, LEAD, PLUCK, BASS, ORGAN, plus PANIC (all notes off). Pure maths (key tracking, envelope peak, bend, LFO routing, stealing, presets) is in `play/synth-math.js` and unit tested. Measured preset peaks 0.25-0.44, 40-note cluster 0.77.

## Sound panel, effects per sound, army sounds, larger keyboard (2026-12-24)
Requested by Eitan: the instruments "hardly show any effect"; output on top, everything else in one panel, pick a sound and apply effects to it; larger keyboard that can be played by dragging; extended pad; the other Play devices combined; a bank of army sounds in its own panel. The numbers below are Claude Code's and open to change.

**Why the knobs did so little (measured).** Every knob was rendered at its minimum and maximum in the full mix (9 s, 21 events) and compared per frequency band. Drone, strings and the output changed the mix by about 1 to 8 dB; most knobs of severity, woodwind, weapons, shaker, pulse and occupation changed it by less than 0.5 dB: those sounds are quiet, short, and only play when an event arrives.

**Data-to-sound: what changed and what did not.** With the default settings the full mix is unchanged (offline render within 1e-4). One correction: a sound's reverb send now follows its level fader (1 at the default level) and is 0 when it is muted or another sound is soloed. Before, a muted or quiet sound still filled the reverb. Buses are also kept awake, so a level change on a silent sound applies to its next note.

**RACK tab.** EFFECTS / MASTER on top, then the SOUND PANEL (tabs: the eight sounds, DATA IN, MODULATION; each tab has a small level meter), then the data monitor. HEAR plays a short phrase of the open sound with its current settings without waiting for the data; REPEAT plays it once per bar while you turn knobs. HEAR on the drone, which is always on, solos it for 2.5 s.

**Effects per sound** (`audio/chain.js`; the eight data sounds, KEYBOARD, CLICK PAD, ARMY SOUNDS; keys `<sound>.fx...`; all can be modulated by the data feeds and are recorded in the CONTROL lane). Order: pitch (+-24 semitones, two-tap delay shifter, 90 ms grain) > drive (tanh) > crush (level steps of 1 to 20 dB) > filter (low / high / band-pass, notch) > ring modulator (5 to 2000 Hz) > chop (square, 1 to 12 per beat, follows the tempo) > chorus > echo (20 ms to 1 s, feedback to 0.92) > space (extra reverb send). The sound's reverb send runs through the same effects. With all amounts at 0 the chain is bypassed. Quick settings: CLEAN, DEEP, RADIO, UNDERWATER, METAL, MACHINE, GHOST, SHATTER.

**Keyboard.** Three octaves (C2 to C5), about twice as high. `keys.drag`: one key only / slide over the keys (default) / hold every key touched. `keys.chord`: one note, octave, fifth, minor, major, sus4, dread (0 1 6), wide (0 7 14). The conflict sounds (army, dread, drums, brass, woods) now play on the keyboard's own bus: its level, meter and effects apply, and muting the strings no longer mutes them.

**Click pad.** Larger, can be dragged across, and repeats while held (off, 1/8, 1/16, 1/16 triplets, 1/32, in the current tempo). Pads play: notes, chords, the army sounds, or the keyboard's sound. The XY pad moves tone (as before) or a pair of effects of what the pads play: cutoff + resonance, pitch + echo, chop + ring, space + crush. Army sounds do not raise H.

**Army sounds** (device `war`, `play/war.js`; synthesised, no recordings, not triggered by the data). Once: cannon blast, mortar launch, artillery whistle, whistle + impact, rifle shot, machine gun, rocket salvo, jet flyby, collapse / rubble. Running until pressed again: tank chains, tank engine, helicopter, drone buzz, marching boots, air-raid siren, distant shelling. Knobs: size (lower and longer), distance (low-pass 15 kHz to 310 Hz, quieter, more reverb), tune, speed (loops and bursts), spread, force. Recorded in the CONTROL lane as `n = [number, force, "war"]`, force 0 = stop.

**INPUTS, ROUTING, HOPE, SEQUENCER** are one tabbed panel at the bottom of the PLAY tab. Keyboard, pad, synth and army sounds now also pass the output's low-pass knob (not the data compressor).

**Questions for the design chat:** (1) these sounds are literal where the data sounds are abstract; does that fit "awareness, not spectacle", and should real sirens and shelling be used in a public showing (people who lived through them may hear it)? (2) should any of them be tied to data? (3) which of the effects should the data feeds move by default?

## Bleeding keyboard (visual only, requested by Eitan)
No sound and no data-to-sound mapping changes. `dread = clamp(darkness + played - 0.8 H)`, `darkness` = the data feed, `H` = hope. `played`: each conflict hit (keyboard patches army, dread, drums, brass, woods; any army sound) +0.12, each hopeful hit (tone, bird, waves, rain, chimes; the pads) -0.15, synth 0; it fades with a 25 s time constant. Above 0.6 blood runs down the on-screen keys, faster the higher the dread; below 0.4 water comes down and washes it off in about 7 s; in between it stays. Switch: MIDI KEYBOARD, "keys bleed when it gets dark". The numbers are Claude Code's. Question for the design chat: blood is literal; does it fit "awareness, not spectacle"?
