# Conflict Rack: what every module does

How the rack works, module by module. For the exact data-to-sound numbers see `SOUND_MAPPING.md` (the spec; this file explains operation and links the pieces). Control names below are generated from the page's parameter registry, so ranges and defaults are the real ones. Every control has an id `device.key`; that id is what presets, the modulation matrix and the CONTROL lane use.

## 1. The big picture

```
 GDELT day (rack/data.json)                         your bass / pads / keys (PLAY tab)
        |                                                      |
   DATA IN: clock + filters                       strips -> tracker -> level, pitch, onset
        |                                                      |
  events queue -> fire on the next 16th step          hope H, root, mode (SCALE object)
        |                                                      |
  voices: drone pulse shaker strings wood weapons bass sev <---+ (fade by H, scale from root+mode)
        |  (each voice has its own bus: fader, meter, mute, solo)
        v
  EFFECTS / MASTER (reverb, delay, low-pass, compressor, master) --> speakers (chosen output)
        ^
  feeds (0..1) -> MODULATION matrix -> knobs
```
Two kinds of signal move through the rack:
1. **Events** (discrete): a conflict event becomes sound when its data time arrives. They go through the voices.
2. **Feeds** (continuous, 0..1): numbers derived from the data (density, darkness, ...) and from your playing (bassLevel, ...). They move knobs through the modulation matrix.

## 2. The modulation operation

Any knob or fader can be driven by a feed. Click the small **mod** button under a control: pick a **feed** and an **amount** (-100..100%).

**Formula.** The knob has a position n in 0..1 (log-scaled for controls marked log). With a feed f in 0..1 and an amount a (the slider value, -100..100, is stored as -2..+2):

    n' = clamp( n + a x (f - 0.5), 0, 1 )

So a feed at 0.5 changes nothing; at 1 it adds half the amount, at 0 it subtracts half. The control then uses the value at n' instead of its set value. The set value (the knob) is the centre; the feed swings it around it. The white dot on the knob ring shows the live, modulated position; the number shows the live value while modulated. Selects and on/off buttons are not modulated.

**When.** Every animation frame (`computeEff`): effective value = base value, or the modulated one. Audio code reads the effective value (`E('device.key')`) when it needs it, so a change is heard at the next event or at the next 50 ms control update, depending on the control.

**Feeds** (all 0..1):
| Feed | Comes from | How |
|---|---|---|
| density | data | conflict events per minute (roots 18/19/20, non-US), 15 min smoothed, divided by the day's 90th percentile |
| darkness | data | clamp(-mean tone / 8, 0, 1) over the look-back window |
| latitude | data | (article-weighted mean latitude + 60) / 130 |
| attention | data | mean ln(1 + articles) / ln(60) |
| rate | data | events in the look-back window / (3 x window minutes) |
| casualties | data | ln(1 + sum of counts in the window) / ln(1000) (all counts, cumulative ones included) |
| lfo1, lfo2 | MODULATION device | sine, rates set on that device (default 0.08 and 0.35 Hz) |
| bassLevel | PLAY, CH2 | smoothed level of the bass (0 silent .. 1 loud) |
| bassPitch | PLAY, CH2 | stable bass note mapped E1..G3 to 0..1 |
| bassOnset | PLAY, CH2 | 1 at each new note or attack, decays in about 0.25 s |
| hope | PLAY | the hope value H |
| padX, padY | PLAY, XY pad | the XY pad position |

**Default routings** (set at load): drone brightness <- density 0.6; strings brightness <- attention 0.4; shaker level <- rate 0.35; reverb mix <- darkness 0.3; kick sweep <- density 0.2. Presets (Default, Dread, March, Ambient, Only drone, Fast replay) reset every control and modulation, then apply theirs. "save A" / "load A" keep one personal setting in the browser.

**Recorded.** Modulation changes, like knob moves, are recorded in the CONTROL lane and replayed.

## 3. The data rack (RACK tab)

Events: each conflict event has a time (`tmin`, a proxy from the file's ID order), a place, a kind (force, blockade, occupation, small arms, artillery, air, ceasefire violation, mass violence, assault), article and source counts, tone, a tier (how serious the actors look), up to two actors with a type class, and optionally a killed / wounded count. An event is queued when the data clock reaches its time and fires on the next 16th step of the music. At most `max events / step` fire per step (the busiest first); each fired event can sound several voices at once and writes a line in the DATA MONITOR log.


### DATA IN
**Role.** The data clock and filters: what part of the day plays, how fast, and which events get through.

**Operation.**
- The clock (shown in the header) starts at `window start`, advances `speed` data-seconds per real second, and after `window length` minutes loops back (if looping) or stops.
- Events whose time has passed are queued. Filters drop an event before it sounds: a kind button switched off, fewer sources than `min sources`, a US event while `mute US events` is on (default on, because domestic crime would dominate).
- The kind buttons in the device switch whole event kinds on and off.

| Control | Range | Default |
|---|---|---|
| speed (data s / s) (`data.speed`) | 1 to 1200x (log) | 30x |
| window start (min) (`data.start`) | 0 to 1440 | 360 |
| window length (min) (`data.len`) | 5 to 180 min | 30 min |
| loop window (`data.loop`) | on / off | on |
| mute US events (`data.muteUS`) | on / off | on |
| min sources (`data.minSrc`) | 1 to 12 | 1 |
| max events / step (`data.maxPer`) | 1 to 8 | 3 |
| tier contrast (`data.tier`) | 0 to 1 | 0.7 |


### MODULATION
**Role.** The two LFOs and the look-back window for the data feeds.

**Operation.**
- LFO 1 and LFO 2 are sine waves (0..1) you can route anywhere as the feeds `lfo1` and `lfo2`.
- `feed look-back` is how many data minutes the density-style feeds average over.

| Control | Range | Default |
|---|---|---|
| LFO 1 rate (Hz) (`mod.lfo1`) | 0.01 to 2Hz (log) | 0.08Hz |
| LFO 2 rate (Hz) (`mod.lfo2`) | 0.01 to 4Hz (log) | 0.35Hz |
| feed look-back (min) (`mod.window`) | 2 to 60 min | 10 min |


### DRONE
**Role.** A continuous low bed that gives the rack its key.

**Operation.**
- Four detuned oscillator pairs (triangle + sawtooth, -/+ detune cents) hold the root, a fifth, a dark second and a sub octave; the chord select changes the intervals.
- The root follows the data (`root follows`: event latitude, density, or fixed) plus the offset; the play rack can replace it with your bass note. Pitch changes glide over `glide time`.
- A low-pass sets the brightness; a slow sine on the level gives the shimmer.

| Control | Range | Default |
|---|---|---|
| level (`drone.level`) | 0 to 1 | 0.5 |
| root follows (`drone.rootSrc`) | event latitude / density / fixed | event latitude |
| root offset (semi) (`drone.root`) | -12 to 12 | 0 |
| chord (`drone.chord`) | root+5th+b2 (dark) / root+5th+m3 / root+5th+sus4 / power | root+5th+b2 (dark) |
| brightness (`drone.bright`) | 0 to 1 | 0.35 |
| detune (cents) (`drone.detune`) | 0 to 40 | 12 |
| sub bass (`drone.sub`) | 0 to 1 | 0.5 |
| shimmer rate (Hz) (`drone.lfoRate`) | 0.02 to 3Hz (log) | 0.15Hz |
| shimmer depth (`drone.lfoDepth`) | 0 to 1 | 0.3 |
| glide time (s) (`drone.glide`) | 0.2 to 8 s | 3 s |


### PULSE (BASS DRUM)
**Role.** The heartbeat and the tempo.

**Operation.**
- The tempo (shown as BPM) follows the day's event density between `tempo min` and `tempo max` (`tempo follows density` sets how much); swing delays every second 16th. In locked tempo (PLAY tab) it is fixed.
- Kick on beat 1 of the bar, a softer one on beat 3, and random ghost hits. Artillery and mass-violence events also hit the kick.

| Control | Range | Default |
|---|---|---|
| level (`pulse.level`) | 0 to 1 | 0.8 |
| tempo min (`pulse.bpmMin`) | 40 to 120 | 54 |
| tempo max (`pulse.bpmMax`) | 50 to 180 | 96 |
| tempo follows density (`pulse.follow`) | 0 to 1 | 0.8 |
| kick pitch (Hz) (`pulse.pitch`) | 30 to 70 | 44 |
| kick sweep (Hz) (`pulse.sweep`) | 20 to 220 | 95 |
| kick decay (s) (`pulse.decay`) | 0.08 to 0.7 | 0.22 |
| click (`pulse.click`) | 0 to 1 | 0.25 |
| beat 3 level (`pulse.beat3`) | 0 to 1 | 0.6 |
| ghost hits (`pulse.ghost`) | 0 to 1 | 0.3 |
| swing (`pulse.swing`) | 0 to 0.5 | 0 |


### SHAKER / TICKS
**Role.** Texture: quieter events become soft ticks.

**Operation.**
- Threat, show-of-force and coercion events (the texture list) or conflict events or a steady 16th (the trigger select) add to a hit count; one noise tick per step, louder on the beat, scaled by the count.

| Control | Range | Default |
|---|---|---|
| level (`shaker.level`) | 0 to 1 | 0.5 |
| trigger from (`shaker.input`) | threat & force events / conflict events / both / steady 16ths | threat & force events |
| keep fraction (`shaker.keep`) | 0 to 1 | 1 |
| decay (s) (`shaker.decay`) | 0.01 to 0.12 | 0.03 |
| brightness (Hz) (`shaker.hp`) | 2000 to 9000 | 5500 |
| accent (`shaker.accent`) | 0 to 1 | 0.5 |


### STRINGS (ARMIES)
**Role.** Each named side of an event plays a string instrument chosen by what it is.

**Operation.**
- Armed forces = double bass, state/government = cello, rebels/militants = viola, civilians/others = violin. If both sides pick the same instrument the second moves up one.
- Pitch starts from the latitude (of the actor, else of the event) inside the current scale (root + mode), then a short phrase climbs; the other side answers falling and resolves on the root, or both play together mirrored (`simultaneous chance`).
- Bowed sawtooth pairs, a low-pass per instrument, vibrato. Pan follows longitude; the two sides spread left and right.

| Control | Range | Default |
|---|---|---|
| level (`strings.level`) | 0 to 1 | 0.5 |
| simultaneous chance (`strings.simul`) | 0 to 1 | 0.3 |
| phrase length (notes) (`strings.phrase`) | 3 to 8 | 4 |
| note length (steps) (`strings.note`) | 1 to 4 | 2 |
| attack (s) (`strings.attack`) | 0.01 to 0.5 | 0.06 |
| brightness (`strings.bright`) | 0 to 1 | 0.5 |
| vibrato (`strings.vib`) | 0 to 1 | 0.5 |
| register shift (semi) (`strings.shift`) | -12 to 12 | 0 |
| stereo spread (`strings.spread`) | 0 to 1 | 0.5 |
| double bass level (`strings.lvlB`) | 0 to 1.5 | 1 |
| cello level (`strings.lvlC`) | 0 to 1.5 | 1 |
| viola level (`strings.lvlVa`) | 0 to 1.5 | 1 |
| violin level (`strings.lvlVn`) | 0 to 1.5 | 1 |


### WOODWIND (CASUALTIES)
**Role.** One short note per person reported killed.

**Operation.**
- Counts come from the articles (see SOUND_MAPPING v3). A count of 1..500 plays that many staccato notes (at most `max notes` = 48; each then stands for count/48 people, shown in the log), as a line of 16ths starting `start delay` steps after the weapon sound. Pitch and direction follow latitude and tone, leaps grow with media attention; bassoon, English horn or oboe by register.
- Counts above `cumulative above` (500) are running totals, not people: no notes, the SEVERITY module plays a long brass swell instead.
- The DEMO slider pretends every event has N persons, for tuning when there is no data (real counts override it). The woodwind bus has its own soft limiter so it can never be louder than 1.0.

| Control | Range | Default |
|---|---|---|
| level (`wood.level`) | 0 to 1 | 0.12 |
| max notes per event (`wood.cap`) | 4 to 96 | 48 |
| cumulative above (persons) (`wood.cum`) | 50 to 5000 | 500 |
| loudness at 1 person (`wood.pmin`) | 0.3 to 1 | 0.7 |
| staccato length (`wood.len`) | 0.1 to 0.9 | 0.35 |
| accent every 10th (`wood.accent`) | 0 to 1 | 0.6 |
| start delay (steps) (`wood.delay`) | 0 to 8 | 2 |
| brightness (`wood.bright`) | 0 to 1 | 0.5 |
| register shift (semi) (`wood.shift`) | -12 to 12 | 0 |
| leap size by attention (`wood.leap`) | 0 to 1 | 0.7 |
| DEMO persons per event (`wood.demo`) | 0 to 200 | 0 |


### WEAPONS
**Role.** The sound of the event kind.

**Operation.**
- Artillery: timpani on the root plus a bass drum. Air: a falling missile whistle. Small arms: a burst of three plucks. Assault: a tom. Force / ceasefire violation / mass violence: a lower tom (mass violence adds a full bass drum).
- Loudness follows the actor tier and the event's confidence; the reverb send is higher when the source is weak (blurred).

| Control | Range | Default |
|---|---|---|
| level (`weapons.level`) | 0 to 1 | 0.7 |
| timpani tune (semi) (`weapons.tune`) | -12 to 12 | 0 |
| timpani decay (s) (`weapons.tdecay`) | 0.2 to 1.6 | 0.5 |
| bass drum with artillery (`weapons.drum`) | 0 to 1 | 0.6 |
| small-arms burst (`weapons.burst`) | 1 to 6 | 3 |
| pizz brightness (`weapons.pbright`) | 0 to 1 | 0.6 |
| missile length (s) (`weapons.mlen`) | 0.3 to 3 | 1 |
| assault tom (Hz) (`weapons.tom`) | 60 to 220 | 130 |


### OCCUPATION / BLOCKADE
**Role.** Long low notes for slow, heavy events.

**Operation.**
- Occupation: double bass (a minor third higher if the tone is positive). Blockade: tuba. The note sits on the current root, one octave down.

| Control | Range | Default |
|---|---|---|
| level (`bass.level`) | 0 to 1 | 0.5 |
| length (beats) (`bass.beats`) | 2 to 16 | 6 |
| brightness (`bass.bright`) | 0 to 1 | 0.3 |
| attack (s) (`bass.attack`) | 0.05 to 2 | 0.5 |


### SEVERITY (BRASS)
**Role.** The weight of an event, as a low brass cluster.

**Operation.**
- Fires for mass violence or when an event has many articles (`article threshold`): three sawtooths on root-12 in the chosen cluster, length growing with coverage.
- For a cumulative casualty count (above 500) it plays a swell instead: 8 to 16 beats by the log of the count, rising and closing the low-pass.

| Control | Range | Default |
|---|---|---|
| level (`sev.level`) | 0 to 1 | 0.5 |
| article threshold (`sev.thresh`) | 3 to 100 | 20 |
| length (beats) (`sev.beats`) | 2 to 16 | 6 |
| brightness (`sev.bright`) | 0 to 1 | 0.3 |
| cluster (`sev.cluster`) | 0 +1 +6 (tense) / 0 +7 (open) / 0 +3 +7 (minor) | 0 +1 +6 (tense) |
| cumulative swell, min (beats) (`sev.cumMin`) | 4 to 32 | 8 |
| cumulative swell, max (beats) (`sev.cumMax`) | 4 to 48 | 16 |


### EFFECTS / MASTER
**Role.** Everything the voices share before the speakers.

**Operation.**
- Reverb (convolution with a generated noise tail; weak sources send more) and delay mix in; a master low-pass, a compressor and the master level close the chain. The video screen's scope shows this output.

| Control | Range | Default |
|---|---|---|
| reverb mix (`fx.revMix`) | 0 to 1 | 0.35 |
| reverb size (s) (`fx.revSize`) | 0.5 to 6 s | 2.5 s |
| uncertainty to reverb (`fx.unc`) | 0 to 1 | 0.6 |
| delay mix (`fx.dlyMix`) | 0 to 1 | 0.15 |
| delay time (s) (`fx.dlyTime`) | 0.1 to 1 s | 0.375 s |
| delay feedback (`fx.dlyFb`) | 0 to 0.9 | 0.4 |
| low-pass (Hz) (`fx.lp`) | 500 to 18000 (log) | 14000 |
| master level (`fx.master`) | 0 to 1 | 0.8 |


## 4. Voice buses, mute, solo, fade

Every voice that has a **level** fader has its own bus: gain, meter with peak hold, a power LED (mute) and an **S** button (solo). Soloing a data voice silences the other data voices (the PLAY strips keep playing); soloing a strip silences the data voices. A bus's gain is `level x hope fade x (not muted)`, updated every 50 ms.

## 5. The Play Rack (PLAY tab)

Your playing steers the data. Signal path of a strip:

    input (hardware / test synth / wav)  ->  channel map  ->  trim  ->  [tap: meter, gate, recorder]
        -> gate -> [tap: pitch tracker] -> drive -> low-pass -> level -> pan -> BASS PLAY MIX -> master
                                                              \-> delay send, reverb send


### INPUT / MONITOR
**Role.** Global input settings and the Direct Monitor switch.

**Operation.**
- The audio devices are chosen in the left column (AUDIO I/O). With the Direct Monitor box ticked (default) a hardware strip's dry signal is muted in the page, so you hear your bass only through the interface; its effect sends still play. Test synth and wav sources are always heard.
- `clarity needed`, `hold time` and `hysteresis` tune the stable-note logic (below).

| Control | Range | Default |
|---|---|---|
| I use the interface's Direct Monitor (`play.direct`) | on / off | on |
| tracker: clarity needed (`play.clarity`) | 0.5 to 0.99 | 0.85 |
| root: hold time (ms) (`play.hold`) | 50 to 600 ms | 150 ms |
| root: hysteresis (cents) (`play.hyst`) | 50 to 150 c | 70 c |


### CH1 · MIC / LINE (strip)
**Role.** Input 1 of the interface (left).

**Operation.**
- Channel map picks L, R or the sum; source picks hardware, the built-in test synth (a held melody) or a looped wav.
- Level analysis runs on the raw signal after trim: RMS, peak, clip light. The noise gate opens above its threshold and closes 150 ms after the level falls 3 dB under it; below the gate there is no pitch and no onset.
- The pitch tracker (YIN in an AudioWorklet) reads the gated signal every 10 ms: a frequency, a clarity, then the median of five estimates. A note becomes stable after `hold time` (150 ms), changes only when more than `hysteresis` (70 cents) away, and octave jumps need twice as long.
- Drive, low-pass and the two sends shape only what you hear; the recorder takes the raw copy.

| Control | Range | Default |
|---|---|---|
| level (`in1.level`) | 0 to 1.5 | 0.9 |
| source (`in1.src`) | hardware input / test synth / wav file | hardware input |
| channel map (`in1.map`) | L (input 1) / R (input 2) / L+R sum | L (input 1) |
| trim (`in1.trim`) | 0.1 to 10x (log) | 1x |
| noise gate (dB) (`in1.gate`) | -80 to -20 dB | -55 dB |
| pan (`in1.pan`) | -1 to 1 | 0 |
| low-pass (Hz) (`in1.lp`) | 200 to 12000 (log) | 12000 |
| drive (`in1.drive`) | 0 to 1 | 0 |
| delay send (`in1.dly`) | 0 to 1 | 0 |
| reverb send (`in1.rev`) | 0 to 1 | 0.15 |


| Control | Range | Default |
|---|---|---|
| level (`in2.level`) | 0 to 1.5 | 0.9 |
| source (`in2.src`) | hardware input / test synth / wav file | hardware input |
| channel map (`in2.map`) | L (input 1) / R (input 2) / L+R sum | R (input 2) |
| trim (`in2.trim`) | 0.1 to 10x (log) | 1x |
| noise gate (dB) (`in2.gate`) | -80 to -20 dB | -55 dB |
| pan (`in2.pan`) | -1 to 1 | 0 |
| low-pass (Hz) (`in2.lp`) | 200 to 12000 (log) | 12000 |
| drive (`in2.drive`) | 0 to 1 | 0 |
| delay send (`in2.dly`) | 0 to 1 | 0 |
| reverb send (`in2.rev`) | 0 to 1 | 0.15 |

**CH2 · INST (BASS)** is the same strip on input 2 (right, the instrument input) with a test bass line as its synth. Its level, pitch and onsets are the `bassLevel`, `bassPitch` and `bassOnset` feeds.

### BASS PLAY MIX
**Role.** The own channel: both strips and the sequencer playback sum here, then go to the master after the data compressor.

**Operation.**
- Its level is one fader; it is not faded by hope.

| Control | Range | Default |
|---|---|---|
| level (`bassPlay.level`) | 0 to 1.5 | 0.9 |


### PATCH BAY
**Role.** Which destinations each strip feeds (several at once).

**Operation.**
- *own channel*: the strip is heard (through its FX) in the BASS PLAY MIX. *harmony*: its stable note may become the root. *hope*: its level raises H. *recorder*: armed for the sequencer. The master and the CONTROL lane have their own recorder arms.
- These are normal controls: modulatable, in presets, recorded in the CONTROL lane. The lane R buttons in the sequencer are the same switches.

| Control | Range | Default |
|---|---|---|
| CH1 > own channel (`route.c1_own`) | on / off | on |
| CH1 > harmony (`route.c1_harm`) | on / off | off |
| CH1 > hope (`route.c1_hope`) | on / off | off |
| CH1 > recorder (`route.c1_rec`) | on / off | on |
| CH2 > own channel (`route.c2_own`) | on / off | on |
| CH2 > harmony (`route.c2_harm`) | on / off | on |
| CH2 > hope (`route.c2_hope`) | on / off | on |
| CH2 > recorder (`route.c2_rec`) | on / off | on |
| master > recorder (`route.m_rec`) | on / off | off |
| control > recorder (`route.ctl_rec`) | on / off | on |


### HOPE & HARMONY
**Role.** Turns your playing into the rack's mood.

**Operation.**
- **H** (0..1): while a hope-routed strip is louder than `playing above` H rises by dt / `rise time` x min(1, level / 0.7); 0.5 s after you stop it falls by dt / `release time`.
- **Root:** while a harmony-routed strip is playing, its stable note (folded into the drone range, MIDI 31-42) replaces the data root in the drone and every melodic voice. It stays while H > 0, then returns to the data root.
- **Mode:** the scale mode follows H: Phrygian, Aeolian, Dorian, Mixolydian, Lydian, switching at H = 0.125 / 0.375 / 0.625 / 0.875 (with a little hysteresis). One scale object `{root, mode}` is used by strings, woodwind, bass, brass and the pads.
- **Fade:** each data voice's gain (and reverb send) is multiplied by 1 - H x share x (1 - `trace`). Shares are the fade knobs; the `trace that always stays` (10%) keeps every voice faintly audible. Woodwind and effects are not faded. At H = 0 everything is exactly as in the data rack.

| Control | Range | Default |
|---|---|---|
| hope on (`hope.on`) | on / off | on |
| playing above (level) (`hope.thresh`) | 0.05 to 0.9 | 0.35 |
| rise time to 1 (s) (`hope.rise`) | 2 to 60 s (log) | 8 s |
| release time (s) (`hope.fall`) | 1 to 60 s (log) | 8 s |
| trace that always stays (`hope.floor`) | 0 to 0.5 | 0.1 |
| root follows the bass (`hope.hroot`) | on / off | on |
| mode morphs with H (`hope.hmode`) | on / off | on |
| drone fade (`hope.kDrone`) | 0 to 1 | 0.4 |
| pulse fade (`hope.kPulse`) | 0 to 1 | 0.6 |
| shaker fade (`hope.kShaker`) | 0 to 1 | 0.5 |
| strings fade (`hope.kStrings`) | 0 to 1 | 0.2 |
| weapons fade (`hope.kWeap`) | 0 to 1 | 1 |
| bass fade (`hope.kBass`) | 0 to 1 | 0.3 |
| severity fade (`hope.kSev`) | 0 to 1 | 1 |


### CLICK PAD
**Role.** A 4x4 pad plus an XY pad, playing the current scale.

**Operation.**
- Pad i plays the i-th note of the scale object (notes) or the triad on that degree (chords) from the root at or below root + 24 + octave x 12. Bottom-left is the lowest. Keys 1 2 3 4 / Q W E R / A S D F / Z X C V. Samples mode is a stub.
- Each hit raises H by `H bump per hit` and counts as playing for 0.5 s. The voice: triangle + octave sine through a low-pass (X = brightness), exponential decay (Y = 0.15-2.55 s), reverb send.
- The XY pad sets `pad.x` / `pad.y`; both are also feeds (padX, padY).

| Control | Range | Default |
|---|---|---|
| level (`pad.level`) | 0 to 1.5 | 0.8 |
| pad mode (`pad.mode`) | notes (scale) / chords (scale) / samples (later) | notes (scale) |
| octave (`pad.oct`) | -2 to 2 | 0 |
| H bump per hit (`pad.bump`) | 0 to 0.2 | 0.05 |
| reverb send (`pad.rev`) | 0 to 1 | 0.3 |
| X: brightness (`pad.x`) | 0 to 1 | 0.5 |
| Y: decay (`pad.y`) | 0 to 1 | 0.4 |


### MIDI KEYBOARD
**Role.** Two octaves (C3-C5) on the same voice, from the mouse or from a hardware MIDI keyboard.

**Operation.**
- ENABLE MIDI opens Web MIDI; note-on plays the key (velocity from the keyboard), voices decay on their own. Pad and keyboard hits are recorded in the CONTROL lane.

| Control | Range | Default |
|---|---|---|
| level (`keys.level`) | 0 to 1.5 | 0.8 |
| octave (`keys.oct`) | -2 to 2 | 0 |
| click velocity (`keys.vel`) | 0.1 to 1 | 0.8 |


### SEQUENCER SETTINGS
**Role.** Tempo, click, count-in, punch and loop for the sequencer in the left column.

**Operation.**
- Locked tempo (default 80 bpm) replaces the density tempo while recording (box `lock tempo while recording`) or always (mode = locked). The ruler's bars are 4 beats at this tempo.
- Count-in clicks before recording; click while playing; punch in/out records only between two times; loop restarts at the session end.

| Control | Range | Default |
|---|---|---|
| tempo mode (`seq.mode`) | free (follows density) / locked | free (follows density) |
| locked tempo (bpm) (`seq.bpm`) | 40 to 180 | 80 |
| lock tempo while recording (`seq.lockRec`) | on / off | on |
| count-in (beats) (`seq.count`) | 0 to 8 | 0 |
| click while playing (`seq.click`) | on / off | off |
| punch-in / out (`seq.punch`) | on / off | off |
| punch in (s) (`seq.pin`) | 0 to 600 s | 4 s |
| punch out (s) (`seq.pout`) | 0 to 600 s | 12 s |
| loop transport (`seq.loop`) | on / off | off |


### Sequencer (left column) and the CONTROL lane
**Lanes.** CH1 and CH2: raw audio from the strips (after trim, before the gate). MASTER: a stereo bounce of everything you hear. CONTROL: the performance data. Arm lanes with their **R** button, then press record.

**Record.** Transport: rewind, play/pause, stop, record, loop; the position shows seconds and bar.beat. Audio is captured in an AudioWorklet as 32-bit float and becomes a clip on the lane. Clips: drag to move, drag an edge to trim, or type start / trim in / length; mute, loop, delete, export a WAV. Clips play back through the BASS PLAY MIX; there is no latency compensation.

**CONTROL lane.** From the start of a recording it stores a full snapshot (every control, every modulation, the data time), then each change: `b` control value, `m` modulation, `p` data play/pause, `dt` the data time once a second, `f` = [H, root, bassLevel, bassPitch, bassOnset] every 100 ms, `n` = a pad or keyboard note. Replay restores the snapshot, jumps the data clock and re-applies each event at its time; H, root and the bass feeds come from the recorded `f` samples, so a performance can be replayed against the data without the instrument.

**Takes.** SAVE TAKE writes `session.json` + one WAV per clip into a folder you choose once (use `takes/`, git-ignored), or downloads a zip. LOAD reads them back.

## 6. How the two racks meet in the code
The PLAY modules (`rack/js/play/`) are separate from the data rack; it touches the data rack only through `hooks` (`hopeScale`, `afterRoot`, `tick`, `draw`, `init`, `bpm`, `seqDraw`), the shared scale object, the shared parameter registry and the feeds. That is why every Play control is modulatable, preset-able and recorded like the rest. Tests: `tests/play_rack.test.js`.

## Added 2026-12-24
| Module | What it does |
|---|---|
| `audio/chain-math.js` (pure), `audio/chain.js` | The effect chain of each sound: parameters, quick settings, curves; the audio nodes, built only when an effect is on |
| `devices/chains.js` | Gives the effect parameters to every sound (`extend` in `core/registry.js`) |
| `devices/audition.js` | HEAR: a short phrase per sound |
| `ui/panel.js` | The tabbed panels and the EFFECTS row |
| `ui/glide.js` | Press and drag over keys or pads, per pointer |
| `play/war-bank.js` (pure), `play/war.js`, `play/war-ui.js` | The army sounds: list, synthesis and loops, buttons |
