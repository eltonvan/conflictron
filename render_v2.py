#!/usr/bin/env python3
"""v2: continuous layered rendering of one 30-min window (1/48 of the day).
Layers: DRONE (continuous bed) + PULSE (kick + shaker, tempo follows conflict density) + EVENT STACKS
(each event = several simultaneous voices on a 16-step bar grid).
Usage: python3 render_v2.py EVENTS.CSV SLOT OUT_PREFIX"""
import sys, csv, json, math, bisect, wave, collections
import numpy as np
from scipy.signal import oaconvolve
import filter_gdelt as F
IX = F.IX; csv.field_size_limit(10**7)
SR, WIN, SLOTS = 16000, 1800, 48
BPM_LO, BPM_HI = 54, 96
PHRYGIAN = [0, 1, 3, 5, 7, 8, 10]
EXCL = {"COP","CRM","JUD","MED","LAB","BUS","EDU","ELI","LEG"}
TW = {"high": 1.0, "mid": 0.6, "low": 0.3}
CORE = {"190":"force","191":"blockade","192":"occupation","193":"smallarms","194":"artillery","195":"air","196":"ceasefire"}
TICK_ROOTS = {"13","15","16","17"}           # threats, show of force, reduce relations, coerce -> shaker texture

path, slot, prefix = sys.argv[1], int(sys.argv[2]), sys.argv[3]
rows = []
with open(path, encoding="utf-8", errors="replace", newline="") as fh:
    for r in csv.reader(fh, delimiter="\t"):
        if len(r) == 58: rows.append(r)
LO, HI = int(rows[0][0]), int(rows[-1][0]); span = (HI - LO + 1) / SLOTS
def fnum(x):
    try: return float(x)
    except ValueError: return None
def tsec(r): return (int(r[0]) - LO - slot * span) / span * WIN
core, ticks, density = [], [], []
dens_all = collections.Counter()
for r in rows:
    if r[IX["ActGeo_Country"]] == "US": continue
    if {r[IX[k]] for k in ("A1_Type1","A1_Type2","A2_Type1","A2_Type2")} & EXCL: continue
    code, root = r[IX["EventCode"]], r[IX["EventRootCode"]]
    dens_all[int((int(r[0]) - LO) / (HI - LO + 1) * 1440)] += root in ("18","19","20")      # events per day-minute
    if int((int(r[0]) - LO) // span) != slot: continue
    t = tsec(r); lat, lon = fnum(r[IX["ActGeo_Lat"]]), fnum(r[IX["ActGeo_Long"]])
    if lat is None or lon is None: continue
    kind = CORE.get(code[:3]) or ("mass_violence" if root == "20" else "assault" if root == "18" else None)
    d = dict(t=t, lat=lat, lon=lon, kind=kind, art=int(r[IX["NumArticles"]] or 1), src=int(r[IX["NumSources"]] or 1),
             tone=fnum(r[IX["AvgTone"]]) or 0, a1=r[IX["A1_Name"]], a2=r[IX["A2_Name"]], place=r[IX["ActGeo_FullName"]][:36],
             a1lat=fnum(r[IX["A1Geo_Lat"]]), a2lat=fnum(r[IX["A2Geo_Lat"]]), tier=F.tier_of(r, TW)[1], geo=r[IX["ActGeo_Type"]],
             key=(r[IX["ActGeo_FeatureID"]], kind))
    (core if kind else ticks if root in TICK_ROOTS else []).append(d) if (kind or root in TICK_ROOTS) else None
core.sort(key=lambda e: e["t"]); ticks.sort(key=lambda e: e["t"])
dm = np.array([dens_all[i] for i in range(1440)], float); dm = np.convolve(dm, np.ones(15) / 15, "same"); ref = np.percentile(dm, 90) or 1
def dens_at(t):                                            # 0..1 conflict intensity vs the whole day
    i = int(((slot * span + t / WIN * span)) / (HI - LO + 1) * 1440); return float(min(1, dm[min(max(i, 0), 1439)] / ref))
# ---- bars (tempo follows density) ----
bars, t = [], 0.0
while t < WIN:
    bpm = BPM_LO + (BPM_HI - BPM_LO) * dens_at(t) ** 0.8; dur = 240 / bpm; bars.append((t, dur, bpm)); t += dur
starts = [b[0] for b in bars]
def snap(t):
    i = max(0, bisect.bisect_right(starts, t) - 1); s, d, _ = bars[i]; st = min(15, round((t - s) / d * 16)); return i, st, s + st / 16 * d, d / 4
# ---- drone roots per 5 min ----
seg_len = 300; nseg = WIN // seg_len; roots = []
for k in range(nseg):
    ev = [e for e in core if k * seg_len <= e["t"] < (k + 1) * seg_len]
    lat = np.average([e["lat"] for e in ev], weights=[e["art"] for e in ev]) if ev else 30
    tone = np.mean([e["tone"] for e in ev]) if ev else -2
    roots.append((31 + int(round((min(max(lat, -30), 60) + 30) / 90 * 10)), tone))
def scale_notes(root, lo, hi):
    pc = root % 12; return [m for m in range(lo, hi + 1) if (m - pc) % 12 in PHRYGIAN]
def pick(x, root, lo, hi):
    s = scale_notes(root, lo, hi); return s[int(round(min(max(x, 0), 1) * (len(s) - 1)))]
def root_at(t): return roots[min(int(t // seg_len), nseg - 1)][0]
def lat01(lat): return (min(max(lat, -60), 70) + 60) / 130
n_s = (WIN + 12) * SR; dry = np.zeros((2, n_s), np.float32); wet = np.zeros((2, n_s), np.float32)
rng = np.random.default_rng(slot)
def put(sig, t, pan=0.0, wetamt=0.2, g=1.0):
    th = (min(max(pan, -1), 1) + 1) * math.pi / 4; i0 = int(t * SR); i1 = min(i0 + len(sig), n_s); s = sig[: i1 - i0] * g
    for ch, gg in ((0, math.cos(th)), (1, math.sin(th))):
        dry[ch, i0:i1] += (s * gg * (1 - 0.7 * wetamt)).astype(np.float32); wet[ch, i0:i1] += (s * gg * (0.1 + 1.3 * wetamt)).astype(np.float32)
def osc(midi, dur, att, p=1.3, vib=False, bright=1.0):
    L = int(dur * SR); tt = np.arange(L) / SR; f0 = 440 * 2 ** ((midi - 69) / 12)
    ph = 2 * np.pi * np.cumsum(f0 * (1 + (0.004 * np.sin(2 * np.pi * 5 * tt) if vib else 0)) * np.ones(L)) / SR
    s = sum(np.sin(h * ph) / h ** (p + 1 - bright) for h in range(1, 12) if f0 * h < SR / 2.2)
    return s * np.minimum(tt / att, 1) * np.minimum((dur - tt) / 0.25, 1) * np.exp(-tt / (dur * 0.9))
def kick(v=1.0):
    L = int(0.7 * SR); tt = np.arange(L) / SR; ph = 2 * np.pi * np.cumsum(44 + 95 * np.exp(-tt / 0.04)) / SR
    return (np.sin(ph) * np.exp(-tt / 0.2) + 0.2 * rng.standard_normal(L) * np.exp(-tt / 0.006)) * v
def tom(f=90, dec=0.25):
    L = int(0.9 * SR); tt = np.arange(L) / SR; ph = 2 * np.pi * np.cumsum(f * (1 + 0.5 * np.exp(-tt / 0.05))) / SR
    return np.sin(ph) * np.exp(-tt / dec)
def pizz(m): return osc(m, 0.5, 0.003, 1.1, bright=1.4) * np.exp(-np.arange(int(0.5 * SR)) / SR / 0.1)
def swoosh(m0, m1, dur):                                   # missile: falling glide + noise
    L = int(dur * SR); tt = np.arange(L) / SR; f = 440 * 2 ** (((m0 + (m1 - m0) * (tt / dur) ** 0.7) - 69) / 12)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.6 + 0.3 * rng.standard_normal(L) * (tt / dur)) * np.minimum(tt / 0.05, 1) * np.minimum((dur - tt) / 0.2, 1)
def shaker(v):
    L = int(0.06 * SR); n = rng.standard_normal(L); n = np.diff(n, prepend=0); return n * np.exp(-np.arange(L) / SR / 0.012) * v
# ---- layer 1: drone (continuous) ----
ctl = np.array([dens_at(t) for t in np.arange(0, WIN + 12, 1.0)]); dctl = np.interp(np.arange(n_s) / SR, np.arange(len(ctl)), ctl).astype(np.float32)
for k, (rt, tone) in enumerate(roots):
    t0 = k * seg_len - 6 if k else 0; t1 = (k + 1) * seg_len + 6 if k < nseg - 1 else WIN + 12; L = int((t1 - t0) * SR); tt = np.arange(L) / SR
    dark = sum(np.sin(2 * np.pi * 440 * 2 ** ((rt + o - 69) / 12) * tt) / (1 + j) for j, o in enumerate((0, 7, 12))) 
    bright = sum(np.sin(2 * np.pi * 440 * 2 ** ((rt + o - 69) / 12) * h * tt) / h ** 1.3 * (1 + 0.15 * np.sin(2 * np.pi * (0.1 + 0.03 * j) * tt))
                 for j, o in enumerate((0, 7, 1 if tone < 0 else 3)) for h in range(1, 7))
    fade = np.minimum(np.minimum(tt / 6, 1), np.minimum((t1 - t0 - tt) / 6, 1)) if True else 1
    i0 = int(t0 * SR); i1 = i0 + L; dd = dctl[i0:i1]
    sig = (dark * (1 - dd) + 0.5 * bright * dd) * (0.35 + 0.65 * dd) * fade * 0.25
    for ch in (0, 1): dry[ch, i0:i1] += sig.astype(np.float32) * 0.8; wet[ch, i0:i1] += sig.astype(np.float32) * 0.3
# ---- layer 2: pulse (kick + shaker, on the bar grid) ----
for i, (s, d, bpm) in enumerate(bars):
    dd = dens_at(s)
    put(kick(0.9 + 0.3 * dd), s, 0, 0.1, 0.5); put(kick(0.6), s + d / 2, 0, 0.1, 0.35)
    if bpm > BPM_LO + 6: put(kick(0.3), s + 3 * d / 4, 0, 0.1, 0.25)
seen = set()
for e in ticks:
    i, st, ts, beat = snap(e["t"])
    if (i, st) in seen: continue
    seen.add((i, st)); put(shaker((1.0 if st % 4 == 0 else 0.5) * 0.18 * (0.5 + 0.5 * e["tier"])), ts, e["lon"] / 180, 0.15)
# ---- layer 3: event stacks (all voices at the same grid position) ----
log = []; merged = {}
for e in core:
    i, st, ts, beat = snap(e["t"]); k = (i, e["key"])
    if k not in merged or e["art"] > merged[k][0]["art"]: merged[k] = (e, i, st, ts, beat)
for e, i, st, ts, beat in sorted(merged.values(), key=lambda v: v[3]):
    rt = root_at(e["t"]); pan = e["lon"] / 180; conf = min(1, math.log1p(e["src"]) / math.log1p(15)) * (1.0 if e["geo"] in "345" else 0.6)
    amp = (0.2 + 0.8 * e["tier"] * conf) ; wetamt = 0.1 + 0.6 * (1 - conf); voices = []
    if e["a1"]:                                              # army 1: strings, pitched by its own position
        m = pick(lat01(e["a1lat"] if e["a1lat"] is not None else e["lat"]), rt, 48, 72); put(osc(m, beat * 3, 0.25, 1.3, True), ts, pan - 0.35, wetamt, 0.28 * amp); voices.append("army1 m%d" % m)
    if e["a2"]:                                              # army 2: second section, higher register, opposite side
        m = pick(lat01(e["a2lat"] if e["a2lat"] is not None else e["lat"]) * 0.8 + 0.2, rt, 55, 79); put(osc(m, beat * 3, 0.25, 1.0, True, 1.2), ts, pan + 0.35, wetamt, 0.24 * amp); voices.append("army2 m%d" % m)
    k = e["kind"]                                            # weapon voice
    if k == "artillery": put(tom(60, 0.5), ts, pan, wetamt, 0.9 * amp); put(kick(1), ts, 0, 0.1, 0.6 * amp); voices.append("artillery: timpani+bass drum")
    elif k == "air": put(swoosh(96, 55, beat * 2), ts, pan, wetamt, 0.35 * amp); voices.append("missile/air: falling glide")
    elif k == "smallarms":
        for j in range(3): put(pizz(pick(lat01(e["lat"]), rt, 72, 96)), ts + j * beat / 4, pan, wetamt, 0.5 * amp)
        voices.append("small arms: pizz burst")
    elif k == "assault": put(tom(130, 0.15), ts, pan, wetamt, 0.6 * amp); voices.append("assault: tom")
    elif k == "occupation": put(osc(rt - 12 + 12 * 0, beat * 6, 0.6, 1.8), ts, pan, wetamt, 0.35 * amp); voices.append("occupation: sustained bass")
    elif k == "blockade": put(osc(rt - 12, beat * 6, 0.4, 1.5), ts, 0, wetamt, 0.3 * amp); voices.append("blockade: tuba")
    else: put(tom(75, 0.35), ts, pan, wetamt, 0.7 * amp); voices.append(k)
    if e["kind"] == "mass_violence" or e["art"] >= 20:      # severity / attention (casualty proxy): low brass cluster
        g = min(1, math.log1p(e["art"]) / math.log1p(100))
        for o in (0, 1, 6): put(osc(rt - 12 + o, beat * (3 + 5 * g), 0.5, 1.4), ts, pan * 0.5, 0.4, 0.28 * g * amp)
        voices.append("severity cluster (articles=%d)" % e["art"])
    log.append(dict(bar=i + 1, step=st + 1, time="%02d:%02d" % (ts // 60, ts % 60), place=e["place"], army1=e["a1"], army2=e["a2"], kind=k, voices=" + ".join(voices)))
with open(prefix + "_events.csv", "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(log[0].keys())); w.writeheader(); w.writerows(log)
Lr = int(2.5 * SR); irt = np.arange(Lr) / SR; out = dry.copy()
for ch in (0, 1):
    ir = rng.standard_normal(Lr) * np.exp(-irt / 0.5); ir /= np.sqrt((ir ** 2).sum()); out[ch] += oaconvolve(wet[ch], ir)[:n_s].astype(np.float32) * 0.6
out = out / (np.percentile(np.abs(out), 99.7) or 1); out = np.tanh(out * 1.2) * 0.85
with wave.open(prefix + ".wav", "wb") as wf:
    wf.setnchannels(2); wf.setsampwidth(2); wf.setframerate(SR); wf.writeframes((out.T * 32767).astype("<i2").tobytes())
print(prefix, "bars", len(bars), "bpm %.0f-%.0f" % (min(b[2] for b in bars), max(b[2] for b in bars)), "stacks", len(log), "ticks", len(seen))
