# Conflict Rack: exact data -> sound conversion

Source: GDELT 1.0 daily events, 2026-12-18 (`20261218.export.CSV`), packed into `data.json`. Source of truth is the code in the rack page (`index.html`); this file describes it.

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
