#!/usr/bin/env python3
"""Fetch casualty counts for the articles behind your events from GDELT GKG 2.1 (15-min files).
Run on a machine with normal internet. Downloads about 96 zip files for one day (several hundred MB in total).
Usage: python3 fetch_gkg_counts.py YYYYMMDD EVENTS.CSV OUT.csv [--hours-after 6] [--sample]
Join: event SOURCEURL (events col 57) == GKG DocumentIdentifier. Counts used: KILL and WOUND (max per article, no summing)."""
import sys, io, csv, zipfile, urllib.request, urllib.error, collections, datetime, time
csv.field_size_limit(10**7)
date, events, out = sys.argv[1:4]
extra = int(sys.argv[sys.argv.index("--hours-after")+1]) if "--hours-after" in sys.argv else 6
sample = "--sample" in sys.argv
want = set()
with open(events, encoding="utf-8", errors="replace", newline="") as fh:
    for r in csv.reader(fh, delimiter="\t"):
        if len(r) == 58 and r[57]: want.add(r[57])
print("event URLs:", len(want))
def parse_counts(s):
    """V2.1 counts: entries split by ';', fields by '#': type#number#object#loctype#locname#country#adm1#lat#lon#featureid#offset"""
    res = {}
    for e in s.split(";"):
        f = e.split("#")
        if len(f) > 1 and f[0] in ("KILL", "WOUND"):
            try: n = int(float(f[1]))
            except ValueError: continue
            res[f[0]] = max(res.get(f[0], 0), n)
    return res
start = datetime.datetime.strptime(date, "%Y%m%d")
stamps = [start + datetime.timedelta(minutes=15*i) for i in range(96 + extra*4)]
kill, wound, files_ok, lines, shown = collections.defaultdict(int), collections.defaultdict(int), 0, 0, False
for ts in stamps:
    u = "http://data.gdeltproject.org/gdeltv2/%s.gkg.csv.zip" % ts.strftime("%Y%m%d%H%M%S")
    try:
        data = urllib.request.urlopen(u, timeout=60).read()
    except urllib.error.HTTPError as e:
        print("skip", ts.strftime("%H:%M"), e.code); continue
    except Exception as e:
        print("failed", ts.strftime("%H:%M"), e); time.sleep(2); continue
    z = zipfile.ZipFile(io.BytesIO(data)); files_ok += 1
    for line in io.TextIOWrapper(z.open(z.namelist()[0]), encoding="utf-8", errors="replace"):
        f = line.rstrip("\n").split("\t"); lines += 1
        if sample and not shown:
            print("columns in a GKG line:", len(f)); [print(i, repr(x[:70])) for i, x in enumerate(f[:9])]; shown = True
        if len(f) < 7: continue
        url = f[4]
        if url not in want: continue
        c = parse_counts(f[6] or f[5])
        if "KILL" in c: kill[url] = max(kill[url], c["KILL"])
        if "WOUND" in c: wound[url] = max(wound[url], c["WOUND"])
    print(ts.strftime("%H:%M"), "files", files_ok, "| articles with kill counts so far:", len(kill), flush=True)
urls = set(kill) | set(wound)
with open(out, "w", newline="") as fh:
    w = csv.writer(fh); w.writerow(["url", "killed", "wounded"])
    for u in sorted(urls): w.writerow([u, kill.get(u, 0), wound.get(u, 0)])
print("wrote", len(urls), "URLs to", out, "| files read:", files_ok, "| GKG lines:", lines)
