#!/usr/bin/env python3
"""Map items of one 30-min window (1/48 of the day) to notes and render to WAV.
Usage: python3 render_window.py ITEMS.csv SLOT OUT_PREFIX [--mapping mapping.json]"""
import csv, json, sys, math, wave
import numpy as np
from scipy.signal import oaconvolve

items_csv, slot, prefix = sys.argv[1], int(sys.argv[2]), sys.argv[3]
M = json.load(open("mapping.json")); SR = M["sample_rate"]; WIN = M["window_seconds"]
LO, HI = 1338602040, 1338775726           # event-id range of the day file (time proxy)
span = (HI - LO + 1) / M["slots_per_day"]
rows = [r for r in csv.DictReader(open(items_csv))
        if int((int(r["id"]) - LO) // span) == slot or (slot == 47 and int(r["id"]) >= LO + 47 * span)]
rng = np.random.default_rng(slot)
notes = []
for r in rows:
    ins = M["instruments"].get(r["kind"]); 
    if not ins: continue
    lat = float(r["lat"]); lon = float(r["lon"])
    x = min(max((lat - M["lat_range"][0]) / (M["lat_range"][1] - M["lat_range"][0]), 0), 1)
    midi = int(round(ins["midi"][0] + x * (ins["midi"][1] - ins["midi"][0])))
    t = (int(r["id"]) - LO - slot * span) / span * WIN
    notes.append(dict(t=round(max(t, 0), 2), instrument=ins["name"], kind=r["kind"], midi=midi,
                      pan=round(max(-1, min(1, lon / 180)), 2), loud=float(r["loudness"]),
                      conf=float(r["confidence"]), tone=float(r["tone"]), tier=r["tier"], place=r["place"][:40]))
notes.sort(key=lambda n: n["t"])
with open(prefix + "_notes.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(notes[0].keys())) if notes else None
    if w: w.writeheader(); [w.writerow(n) for n in notes]

n_s = WIN * SR + SR * 12
dry = np.zeros((2, n_s), np.float32); wet = np.zeros((2, n_s), np.float32)
for n in notes:
    ins = M["instruments"][n["kind"]]
    offs = ins.get("cluster", [0])
    dur = ins["dur"]; L = int(dur * SR); tt = np.arange(L) / SR
    bright = min(max((n["tone"] + 10) / 15, 0), 1)
    p = ins["rolloff"] + 1.2 * (1 - bright)
    env = np.minimum(tt / ins["attack"], 1) * np.exp(-tt / (dur / 4 if ins["name"] in ("timpani", "violin pizz.") else dur * 0.6))
    env *= np.minimum((dur - tt) / 0.3, 1)
    sig = np.zeros(L)
    for o in offs:
        f0 = 440 * 2 ** ((n["midi"] + o - 69) / 12)
        if ins.get("drop"): ph = 2 * np.pi * np.cumsum(f0 * (1 + 0.35 * np.exp(-tt / 0.06))) / SR
        else:
            vib = 1 + (0.004 * np.sin(2 * np.pi * 5.2 * tt) * np.minimum(tt / 1.0, 1) if ins.get("vibrato") else 0)
            ph = 2 * np.pi * np.cumsum(f0 * vib * np.ones(L)) / SR
        for h in range(1, 14):
            if f0 * h < SR / 2.2: sig += np.sin(h * ph) / h ** p
    if ins.get("breath"): sig += ins["breath"] * rng.standard_normal(L) * env
    sig *= env / max(len(offs), 1)
    if n["kind"] in M.get("bass_drum_kinds", []):
        Ld = min(L, int(0.9 * SR)); td = np.arange(Ld) / SR
        ph = 2 * np.pi * np.cumsum(46 + 90 * np.exp(-td / 0.04)) / SR
        drum = np.sin(ph) * np.exp(-td / 0.22) + 0.25 * rng.standard_normal(Ld) * np.exp(-td / 0.008)
        sig[:Ld] += M["bass_drum_gain"] * drum * (1.0 if n["kind"] != "air" else 0.6)
    amp = 0.04 + 0.96 * n["loud"] ** M["loudness_curve"]
    sig = sig * amp * 0.5
    th = (n["pan"] + 1) * math.pi / 4; gl, gr = math.cos(th), math.sin(th)
    i0 = int(n["t"] * SR); i1 = min(i0 + L, n_s); sl = sig[: i1 - i0]
    wetamt = 1 - n["conf"]                                # low confidence -> blurred
    for ch, g in ((0, gl), (1, gr)):
        dry[ch, i0:i1] += (sl * g * (1 - 0.8 * wetamt)).astype(np.float32)
        wet[ch, i0:i1] += (sl * g * (0.15 + 1.4 * wetamt)).astype(np.float32)
Lr = int(M["reverb_seconds"] * SR); ir_t = np.arange(Lr) / SR
out = dry.copy()
for ch in (0, 1):
    ir = rng.standard_normal(Lr) * np.exp(-ir_t / (M["reverb_seconds"] / 5)); ir /= np.sqrt((ir ** 2).sum())
    out[ch] += oaconvolve(wet[ch], ir)[:n_s].astype(np.float32) * 0.6
pk = np.abs(out).max() or 1; out = out / pk * 0.85
pcm = (out.T * 32767).astype("<i2")
with wave.open(prefix + ".wav", "wb") as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes(pcm.tobytes())
print(prefix, "slot", slot, "notes", len(notes), "peak", round(float(pk), 2))
