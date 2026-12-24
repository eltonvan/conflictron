#!/usr/bin/env python3
"""Pack one GDELT 1.0 daily events file into data.json for the Conflictron.
Usage: python3 pack_data.py data/YYYYMMDD.export.CSV [data/casualties_YYYYMMDD.csv]   (writes rack/data.json)
casualties.csv (optional, from fetch_gkg_counts.py): one row per GKG count entry: url,type,n,country,lat,lon,loc,conflict
Count rules (design decisions v3, see docs/SOUND_MAPPING.md): keep a count only if the article carries a conflict theme AND the
count's location country equals the event's country; drop counts above MAX_COUNT; an article's count goes to ONE event: the
one nearest to the count's own location (within LOC_KM), else the event with the most articles. Other events get 0."""
import csv, json, sys, os, math, re, collections
import filter_gdelt as F
IX = F.IX; csv.field_size_limit(10**7)
EXCL = {"COP","CRM","JUD","MED","LAB","BUS","EDU","ELI","LEG"}
CORE = {"190":0,"191":1,"192":2,"193":3,"194":4,"195":5,"196":6}
KINDS = ["force","blockade","occupation","smallarms","artillery","air","ceasefire","mass_violence","assault"]
TICK = {"13","15","16","17"}
TW = {"high":1.0,"mid":0.6,"low":0.3}; TI = {"high":0,"mid":1,"low":2}
MAX_COUNT, LOC_KM, CUMULATIVE = 10000, 100, 500   # CUMULATIVE is applied by the rack page (counts above it do not play per-person notes)
events = sys.argv[1]; cas = collections.defaultdict(list)
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    for r in csv.DictReader(open(sys.argv[2])):
        if r["type"] not in ("KILL", "WOUND"): continue
        cas[r["url"]].append(dict(t=r["type"], n=int(r["n"]), cc=r["country"], lat=float(r["lat"]) if r["lat"] else None,
                                  lon=float(r["lon"]) if r["lon"] else None, conflict=r["conflict"] == "1"))
def km(a, b, c, d):
    p = math.pi/180; x = math.sin((c-a)*p/2)**2 + math.cos(a*p)*math.cos(c*p)*math.sin((d-b)*p/2)**2
    return 12742*math.asin(math.sqrt(x))
def assign(entries, cands, typ, st):
    """one count of type typ for one article -> (candidate, n) or None. Biggest valid count first."""
    es = [e for e in entries if e["t"] == typ]
    if not es: return None
    st["articles_with_"+typ] += 1
    if not any(e["conflict"] for e in es): st["drop_theme_"+typ] += 1; return None
    big = [e for e in es if e["n"] > MAX_COUNT]; st["entries_over_max_"+typ] += len(big)
    es = sorted([e for e in es if 0 < e["n"] <= MAX_COUNT], key=lambda e: -e["n"])
    if not es: st["drop_all_over_max_"+typ] += 1; return None
    for e in es:
        same = [c for c in cands if c["cc"] == e["cc"]]
        if not same: continue
        near = [(km(e["lat"], e["lon"], c["lat"], c["lon"]), i, c) for i, c in enumerate(same)] if e["lat"] is not None else []
        near = sorted(x for x in near if x[0] <= LOC_KM)
        pick = near[0][2] if near else max(same, key=lambda c: c["art"])
        st["by_location_"+typ if near else "by_most_articles_"+typ] += 1
        if len(cands) > 1: st["shared_articles_"+typ] += 1
        return pick, e["n"]
    st["drop_country_"+typ] += 1; return None
def sclass(r, side):
    """string family for a named actor: 0 double bass (armed forces), 1 cello (state/government), 2 viola (rebels, militants), 3 violin (civilians, others); -1 = no actor"""
    name = r[IX[side+"_Name"]]
    if not name: return -1
    types = {r[IX[side+"_Type1"]], r[IX[side+"_Type2"]], r[IX[side+"_Type3"]]}
    up = name.upper()
    if "MIL" in types: return 0
    if types & {"REB","UAF"} or any(w in up for w in F.TERROR_WORDS): return 2
    if "GOV" in types or not r[IX[side+"_Type1"]]: return 1
    return 3
def fn(x):
    try: return round(float(x), 2)
    except ValueError: return None
rows = [r for r in csv.reader(open(events, encoding="utf-8", errors="replace", newline=""), delimiter="\t") if len(r) == 58]
LO, HI = int(rows[0][0]), int(rows[-1][0]); N = HI - LO + 1
places, pidx, core, ticks = [], {}, [], []
dens = [0]*1440; tsum = [0.0]*1440; tn = [0]*1440; byurl = collections.defaultdict(list)
for r in rows:
    if {r[IX[k]] for k in ("A1_Type1","A1_Type2","A2_Type1","A2_Type2")} & EXCL: continue
    root, code, cc = r[IX["EventRootCode"]], r[IX["EventCode"]], r[IX["ActGeo_Country"]]
    tmin = round((int(r[0]) - LO) / N * 1440, 3); m = min(1439, int(tmin))
    if root in ("18","19","20") and cc != "US":
        dens[m] += 1; tsum[m] += float(r[IX["AvgTone"]] or 0); tn[m] += 1
    lat, lon = fn(r[IX["ActGeo_Lat"]]), fn(r[IX["ActGeo_Long"]])
    if lat is None or lon is None: continue
    kind = CORE.get(code[:3], 7 if root == "20" else 8 if root == "18" else None)
    tone = fn(r[IX["AvgTone"]]) or 0; art = int(r[IX["NumArticles"]] or 1); src = int(r[IX["NumSources"]] or 1)
    if kind is not None:
        name = r[IX["ActGeo_FullName"]][:34]
        if name not in pidx: pidx[name] = len(places); places.append(name)
        core.append([tmin, lat, lon, kind, art, src, tone, TI[F.tier_of(r, TW)[0]], 1 if r[IX["A1_Name"]] else 0, 1 if r[IX["A2_Name"]] else 0,
                     fn(r[IX["A1Geo_Lat"]]), fn(r[IX["A2Geo_Lat"]]), int(r[IX["ActGeo_Type"]] or 1), pidx[name], 1 if cc == "US" else 0,
                     sclass(r, "A1"), sclass(r, "A2"), 0, 0])
        byurl[r[IX["SOURCEURL"]]].append(dict(row=core[-1], cc=cc, lat=lat, lon=lon, art=art))
    elif root in TICK:
        ticks.append([tmin, lon, lat, TI[F.tier_of(r, TW)[0]], 1 if cc == "US" else 0, src])
st = collections.Counter(); top = []
for url, cands in byurl.items():
    if url not in cas: continue
    for typ, ix in (("KILL", 17), ("WOUND", 18)):
        a = assign(cas[url], cands, typ, st)
        if a:
            a[0]["row"][ix] = a[1]
            if typ == "KILL": top.append((a[1], places[a[0]["row"][13]], url))
ks = sorted(e[17] for e in core if e[17] > 0); ws = [e[18] for e in core if e[18] > 0]
print("count rules (articles): " + ", ".join("%s=%d" % kv for kv in sorted(st.items())))
if ks:
    pct = lambda p: ks[min(len(ks)-1, round(p/100*(len(ks)-1)))]
    print("KILL events: %d | median %s p90 %s p99 %s max %s | per-person (<=%d): %d | cumulative (>%d): %d | over 48-note cap: %d" % (
        len(ks), pct(50), pct(90), pct(99), ks[-1], CUMULATIVE, sum(k <= CUMULATIVE for k in ks), CUMULATIVE, sum(k > CUMULATIVE for k in ks), sum(48 < k <= CUMULATIVE for k in ks)))
for n, pl, u in sorted(top, reverse=True)[:15]: print("  top KILL %6d | %s | %s" % (n, pl, u[:110]))
matched = len(ks) + sum(1 for e in core if e[18] > 0 and not e[17])
sm = [sum(dens[(i+j-7) % 1440] for j in range(15))/15 for i in range(1440)]
tone_m = [(tsum[i]/tn[i]) if tn[i] else 0 for i in range(1440)]
tone_m = [sum(tone_m[(i+j-7) % 1440] for j in range(15))/15 for i in range(1440)]
# the day of the file (its name); the first row can be an old event that was only reported that day
day = re.match(r"\d{8}", os.path.basename(events)); day = day.group() if day else max(r[1] for r in rows)
os.makedirs("rack", exist_ok=True)
json.dump({"ver":2,"date":day[:4]+"-"+day[4:6]+"-"+day[6:],"kinds":KINDS,"core":sorted(core),"ticks":sorted(ticks),"places":places,
           "density":[round(x,2) for x in sm],"tone":[round(x,2) for x in tone_m]}, open(os.path.join("rack","data.json"),"w"), separators=(",",":"))
print("core", len(core), "ticks", len(ticks), "| events with casualty counts:", matched, "| articles with count entries:", len(cas), "| events with WOUND:", len(ws))
