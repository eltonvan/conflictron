#!/usr/bin/env python3
"""Pack one GDELT 1.0 daily events file into data.json for the Conflict Rack.
Usage: python3 pack_data.py data/YYYYMMDD.export.CSV [data/casualties_YYYYMMDD.csv]   (writes rack/data.json)
casualties.csv (optional, from fetch_gkg_counts.py): url,killed,wounded"""
import csv, json, sys, os
import filter_gdelt as F
IX = F.IX; csv.field_size_limit(10**7)
EXCL = {"COP","CRM","JUD","MED","LAB","BUS","EDU","ELI","LEG"}
CORE = {"190":0,"191":1,"192":2,"193":3,"194":4,"195":5,"196":6}
KINDS = ["force","blockade","occupation","smallarms","artillery","air","ceasefire","mass_violence","assault"]
TICK = {"13","15","16","17"}
TW = {"high":1.0,"mid":0.6,"low":0.3}; TI = {"high":0,"mid":1,"low":2}
events = sys.argv[1]; cas = {}
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    for r in csv.DictReader(open(sys.argv[2])): cas[r["url"]] = (int(r["killed"] or 0), int(r["wounded"] or 0))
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
dens = [0]*1440; tsum = [0.0]*1440; tn = [0]*1440; matched = 0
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
        k, w = cas.get(r[IX["SOURCEURL"]], (0, 0)); matched += bool(k or w)
        core.append([tmin, lat, lon, kind, art, src, tone, TI[F.tier_of(r, TW)[0]], 1 if r[IX["A1_Name"]] else 0, 1 if r[IX["A2_Name"]] else 0,
                     fn(r[IX["A1Geo_Lat"]]), fn(r[IX["A2Geo_Lat"]]), int(r[IX["ActGeo_Type"]] or 1), pidx[name], 1 if cc == "US" else 0,
                     sclass(r, "A1"), sclass(r, "A2"), k, w])
    elif root in TICK:
        ticks.append([tmin, lon, lat, TI[F.tier_of(r, TW)[0]], 1 if cc == "US" else 0, src])
sm = [sum(dens[(i+j-7) % 1440] for j in range(15))/15 for i in range(1440)]
tone_m = [(tsum[i]/tn[i]) if tn[i] else 0 for i in range(1440)]
tone_m = [sum(tone_m[(i+j-7) % 1440] for j in range(15))/15 for i in range(1440)]
json.dump({"ver":2,"date":rows[0][1][:4]+"-"+rows[0][1][4:6]+"-"+rows[0][1][6:],"kinds":KINDS,"core":sorted(core),"ticks":sorted(ticks),"places":places,
           "density":[round(x,2) for x in sm],"tone":[round(x,2) for x in tone_m]}, open(os.path.join("rack","data.json"),"w"), separators=(",",":"))
print("core", len(core), "ticks", len(ticks), "| events with casualty counts:", matched, "| casualty rows loaded:", len(cas))
