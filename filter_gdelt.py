#!/usr/bin/env python3
"""Stage 2+3: filter a GDELT 1.0 daily events file down to sonification items.
Usage: python3 filter_gdelt.py EVENTS.CSV [--config filter.json] [--out items.csv]
       [--min-sources N] [--actors MIL,REB,UAF] [--any-actor]
"""
import argparse, csv, json, math, collections, sys
csv.field_size_limit(10**7)

A = ["Code","Name","Country","KnownGroup","Ethnic","Religion1","Religion2","Type1","Type2","Type3"]
G = ["Type","FullName","Country","ADM1","Lat","Long","FeatureID"]
COLS = (["GLOBALEVENTID","SQLDATE","MonthYear","Year","FractionDate"]
        + ["A1_"+a for a in A] + ["A2_"+a for a in A]
        + ["IsRootEvent","EventCode","EventBaseCode","EventRootCode","QuadClass",
           "Goldstein","NumMentions","NumSources","NumArticles","AvgTone"]
        + ["A1Geo_"+g for g in G] + ["A2Geo_"+g for g in G] + ["ActGeo_"+g for g in G]
        + ["DATEADDED","SOURCEURL"])
assert len(COLS) == 58
IX = {c: i for i, c in enumerate(COLS)}
KINDS = {"190":"force","191":"blockade","192":"occupation","193":"smallarms",
         "194":"artillery","195":"air","196":"ceasefire_violation"}
GEO_W = {"3": 1.0, "4": 1.0, "5": 0.6}

def kind_of(code):
    if code[:3] in KINDS: return KINDS[code[:3]]
    if code[:2] == "20": return "mass_violence"
    return None

TERROR_WORDS = ("TERROR","MILITANT","ISLAMIC STATE","HAMAS","HEZBOLLAH","HIZBALLAH","TALIBAN",
                "AL-QAIDA","AL QAIDA","SHABAAB","BOKO HARAM","HOUTHI","REBEL","INSURGENT","JIHAD","SEPARATIST")
def tier_of(r, W):
    """high = military / armed groups / terror / state-vs-state; mid = mass violence, unaligned gunmen; low = rest"""
    types = {r[IX[k]] for k in ("A1_Type1","A1_Type2","A1_Type3","A2_Type1","A2_Type2","A2_Type3")}
    names = (r[IX["A1_Name"]] + " " + r[IX["A2_Name"]]).upper()
    c1, c2 = r[IX["A1_Country"]], r[IX["A2_Country"]]
    if types & {"MIL","REB"} or any(w in names for w in TERROR_WORDS) or (c1 and c2 and c1 != c2):
        return "high", W["high"]
    if r[IX["EventCode"]][:2] == "20" or "UAF" in types or any(w in names for w in ("GUNMAN","GUNMEN","SHOOTER","ATTACKER")):
        return "mid", W["mid"]
    return "low", W["low"]

def num(x, d=0.0):
    try: return float(x)
    except ValueError: return d

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("events"); ap.add_argument("--config", default="filter.json")
    ap.add_argument("--out", default=None); ap.add_argument("--min-sources", type=int)
    ap.add_argument("--actors"); ap.add_argument("--any-actor", action="store_true")
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    if a.min_sources is not None: cfg["min_sources"] = a.min_sources
    if a.actors: cfg["actor_types_any"] = a.actors.split(",")
    if a.any_actor: cfg["actor_types_any"] = []
    codes = set(cfg["include_codes"]); geo_ok = {str(g) for g in cfg["geo_types_allowed"]}
    actors = set(cfg["actor_types_any"])
    stats = collections.OrderedDict()
    rows = []
    with open(a.events, encoding="utf-8", errors="replace", newline="") as fh:
        for r in csv.reader(fh, delimiter="\t"):
            if len(r) == 58: rows.append(r)
    stats["raw events"] = len(rows)
    r1 = [r for r in rows if kind_of(r[IX["EventCode"]]) and (r[IX["EventCode"]][:3] in codes)]
    stats["military-force codes"] = len(r1)
    r2 = [r for r in r1 if r[IX["ActGeo_Type"]] in geo_ok and r[IX["ActGeo_Lat"]] and r[IX["ActGeo_Long"]]]
    stats["with city/province-level location"] = len(r2)
    def has_actor(r):
        if not actors: return True
        t = {r[IX[k]] for k in ("A1_Type1","A1_Type2","A1_Type3","A2_Type1","A2_Type2","A2_Type3")}
        return bool(t & actors)
    excl = set(cfg.get("exclude_actor_types", []))
    def not_excluded(r):
        t = {r[IX[k]] for k in ("A1_Type1","A1_Type2","A1_Type3","A2_Type1","A2_Type2","A2_Type3")}
        return not (t & excl)
    r3 = [r for r in r2 if has_actor(r) and not_excluded(r)]
    stats["actor rule (%s; excl. %d types)" % ("/".join(sorted(actors)) or "any", len(excl))] = len(r3)
    mute = set(cfg.get("mute_countries", []))
    r3 = [r for r in r3 if r[IX["ActGeo_Country"]] not in mute]
    stats["after muting " + ",".join(sorted(mute))] = len(r3)
    r4 = [r for r in r3 if int(r[IX["NumSources"]] or 0) >= cfg["min_sources"]]
    stats["with >= %d sources" % cfg["min_sources"]] = len(r4)
    groups = collections.OrderedDict()
    for r in r4:
        key = (r[IX["ActGeo_FeatureID"]] or (r[IX["ActGeo_Lat"]], r[IX["ActGeo_Long"]]), kind_of(r[IX["EventCode"]])) \
              if cfg["merge_same_place_and_kind"] else r[IX["GLOBALEVENTID"]]
        groups.setdefault(key, []).append(r)
    items = []
    TW = cfg.get("tier_weights", {"high": 1.0, "mid": 0.6, "low": 0.25})
    for key, g in groups.items():
        top = max(g, key=lambda r: int(r[IX["NumMentions"]] or 0))
        ment = sum(int(r[IX["NumMentions"]] or 0) for r in g)
        srcs = max(int(r[IX["NumSources"]] or 0) for r in g)
        tone = sum(num(r[IX["AvgTone"]]) * int(r[IX["NumMentions"]] or 0) for r in g) / max(ment, 1)
        root = any(r[IX["IsRootEvent"]] == "1" for r in g)
        gt = top[IX["ActGeo_Type"]]
        conf = min(1.0, math.log1p(srcs) / math.log1p(20)) * GEO_W.get(gt, 0.5) * (1.0 if root else 0.8)
        tier, w = max((tier_of(r, TW) for r in g), key=lambda t: t[1])
        types = sorted({top[IX[k]] for k in ("A1_Type1","A2_Type1") if top[IX[k]]})
        items.append({
            "id": top[IX["GLOBALEVENTID"]], "date": top[IX["SQLDATE"]], "kind": kind_of(top[IX["EventCode"]]),
            "code": top[IX["EventCode"]], "actor_types": "/".join(types),
            "actor1": top[IX["A1_Name"]], "actor2": top[IX["A2_Name"]],
            "country": top[IX["ActGeo_Country"]], "place": top[IX["ActGeo_FullName"]],
            "lat": top[IX["ActGeo_Lat"]], "lon": top[IX["ActGeo_Long"]], "geo_type": gt,
            "sources": srcs, "mentions": ment, "tone": round(tone, 2), "confidence": round(conf, 3), "tier": tier, "weight": w, "loudness": round(conf * w, 3),
            "n_merged": len(g), "url": top[IX["SOURCEURL"]]})
    stats["items after merging"] = len(items)
    for k, v in stats.items(): print("%-42s %6d" % (k, v))
    print("by tier:", dict(collections.Counter(i["tier"] for i in items)))
    print("by kind:", dict(collections.Counter(i["kind"] for i in items).most_common()))
    cc = collections.Counter(i["country"] for i in items)
    print("top countries (FIPS):", cc.most_common(10))
    if items: print("share US: %.0f%%" % (100 * cc.get("US", 0) / len(items)))
    if a.out and items:
        with open(a.out, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(items[0].keys())); w.writeheader()
            for i in sorted(items, key=lambda i: -i["loudness"]): w.writerow(i)
        print("wrote", len(items), "items to", a.out)
if __name__ == "__main__": main()
