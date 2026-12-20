#!/usr/bin/env python3
"""Fetch casualty counts for the articles behind your events from GDELT GKG 2.1 (15-min files).
Run on a machine with normal internet. Downloads about 120 zip files for one day (several hundred MB in total).

Usage:
  python3 fetch_gkg_counts.py YYYYMMDD EVENTS.CSV OUT.csv [--hours-after 6] [--sample]   download, cache, write OUT.csv
  python3 fetch_gkg_counts.py YYYYMMDD EVENTS.CSV OUT.csv --from-cache                   skip the download, rebuild OUT.csv
  python3 fetch_gkg_counts.py YYYYMMDD EVENTS.CSV OUT.csv --from-cache --themes          also print the most common themes

GKG 2.1 columns used (0-indexed): 4 DocumentIdentifier (article URL), 5 V1 Counts, 6 V2.1 Counts, 7 V1 Themes, 8 V2 enhanced themes.
Join: event SOURCEURL (events col 57) == DocumentIdentifier. Count entry: TYPE#number#object#loctype#locname#country#adm1#lat#lon#featureid#offset.

OUT.csv has one row per KILL/WOUND count entry: url,type,n,country,lat,lon,loc,conflict
  conflict = 1 if the article carries a conflict theme (CONFLICT_THEMES below). pack_data.py applies the rest of the rules
  (country must match the event, counts > 10,000 dropped, one event per article; see docs/SOUND_MAPPING.md, section v3).
The matched articles are cached in OUT.csv's folder as gkg_DATE.jsonl, so the rules can be tuned without downloading again."""
import sys, io, os, csv, json, zipfile, urllib.request, urllib.error, collections, datetime, time
csv.field_size_limit(10**7)

# Themes (GDELT GKG theme names) that mark an article as conflict-related. Chosen from the themes that actually occur on
# articles with KILL counts (run with --themes to see them). An article needs at least one. Note: theme tags are noisy (a film review
# can carry ARMEDCONFLICT), which is why pack_data.py also requires a country match and drops counts above 10,000.
CONFLICT_THEMES = {"ARMEDCONFLICT", "TERROR", "TAX_TERROR_GROUP", "MILITARY", "REBELLION", "UNREST_BELLIGERENT",
                   "WB_2433_CONFLICT_AND_VIOLENCE", "WB_2462_POLITICAL_VIOLENCE_AND_WAR", "WB_2468_CONVENTIONAL_WAR",
                   "WB_2467_TERRORISM", "WB_2492_COUNTER_TERRORISM", "WB_2445_NON_STATE_SECURITY_ACTORS"}
# Left out on purpose: KILL, WOUND, CRISISLEX_* (every article with a count has them), SECURITY_SERVICES (mostly police),
# WB_2432_* and WB_2470_* (very broad parents), anything about disasters or crime.

def parse_counts(s):
    """V2.1 counts: entries split by ';', fields by '#'. Returns [(type, n, country, lat, lon, locname)] for KILL and WOUND."""
    res = []
    for e in s.split(";"):
        f = e.split("#")
        if len(f) > 6 and f[0] in ("KILL", "WOUND"):
            try: n = int(float(f[1]))
            except ValueError: continue
            try: lat, lon = float(f[7]), float(f[8])
            except (ValueError, IndexError): lat = lon = None
            res.append((f[0], n, f[5], lat, lon, f[4]))
    return res

def theme_names(f):
    out = set(x for x in f[7].split(";") if x) if len(f) > 7 else set()
    if len(f) > 8: out |= set(x.split(",")[0] for x in f[8].split(";") if x)
    return out

def main():
    date, events, out = sys.argv[1:4]
    extra = int(sys.argv[sys.argv.index("--hours-after")+1]) if "--hours-after" in sys.argv else 6
    sample, from_cache, show_themes = "--sample" in sys.argv, "--from-cache" in sys.argv, "--themes" in sys.argv
    cache = os.path.join(os.path.dirname(out) or ".", "gkg_%s.jsonl" % date)
    art = {}   # url -> {"themes": set, "counts": set of tuples}
    if from_cache:
        for line in open(cache, encoding="utf-8"):
            d = json.loads(line); art[d["url"]] = {"themes": set(d["themes"]), "counts": set(tuple(c) for c in d["counts"])}
        print("cache:", len(art), "articles from", cache)
    else:
        want = set()
        with open(events, encoding="utf-8", errors="replace", newline="") as fh:
            for r in csv.reader(fh, delimiter="\t"):
                if len(r) == 58 and r[57]: want.add(r[57])
        print("event URLs:", len(want))
        start = datetime.datetime.strptime(date, "%Y%m%d")
        stamps = [start + datetime.timedelta(minutes=15*i) for i in range(96 + extra*4)]
        files_ok = lines = 0; shown = False
        for ts in stamps:
            u = "http://data.gdeltproject.org/gdeltv2/%s.gkg.csv.zip" % ts.strftime("%Y%m%d%H%M%S")
            try: data = urllib.request.urlopen(u, timeout=60).read()
            except urllib.error.HTTPError as e: print("skip", ts.strftime("%H:%M"), e.code); continue
            except Exception as e: print("failed", ts.strftime("%H:%M"), e); time.sleep(2); continue
            z = zipfile.ZipFile(io.BytesIO(data)); files_ok += 1
            for line in io.TextIOWrapper(z.open(z.namelist()[0]), encoding="utf-8", errors="replace"):
                f = line.rstrip("\n").split("\t"); lines += 1
                if sample and not shown:
                    print("columns in a GKG line:", len(f)); [print(i, repr(x[:70])) for i, x in enumerate(f[:9])]; shown = True
                if len(f) < 7 or f[4] not in want: continue
                c = parse_counts(f[6] or f[5])
                if not c: continue
                a = art.setdefault(f[4], {"themes": set(), "counts": set()})
                a["themes"] |= theme_names(f); a["counts"] |= set(c)
            print(ts.strftime("%H:%M"), "files", files_ok, "| articles with KILL/WOUND counts so far:", len(art), flush=True)
        with open(cache, "w", encoding="utf-8") as fh:
            for u, a in art.items(): fh.write(json.dumps({"url": u, "themes": sorted(a["themes"]), "counts": sorted(a["counts"], key=str)}) + "\n")
        print("cache written:", cache, "| files read:", files_ok, "| GKG lines:", lines)
    if show_themes:
        withkill = [a for a in art.values() if any(c[0] == "KILL" for c in a["counts"])]
        cnt = collections.Counter(t for a in withkill for t in a["themes"])
        print("themes on the %d articles with a KILL count (top 60):" % len(withkill))
        for t, n in cnt.most_common(60): print("  %5d  %s%s" % (n, t, "   <- CONFLICT_THEMES" if t in CONFLICT_THEMES else ""))
    rows = 0
    with open(out, "w", newline="") as fh:
        w = csv.writer(fh); w.writerow(["url", "type", "n", "country", "lat", "lon", "loc", "conflict"])
        for u in sorted(art):
            conflict = int(bool(art[u]["themes"] & CONFLICT_THEMES))
            for t, n, cc, lat, lon, loc in sorted(art[u]["counts"], key=str):
                w.writerow([u, t, n, cc, "" if lat is None else lat, "" if lon is None else lon, loc, conflict]); rows += 1
    print("wrote", rows, "count rows for", len(art), "articles to", out, "| articles with a conflict theme:",
          sum(1 for a in art.values() if a["themes"] & CONFLICT_THEMES))

if __name__ == "__main__": main()
