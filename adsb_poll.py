#!/usr/bin/env python3
"""Poll adsb.lol military aircraft and append compact snapshots to data/adsb/YYYY-MM-DD.jsonl.
adsb.lol is ODbL; credit it. Be gentle: default every 60 s. Run on the homelab (cron/systemd), not in a sandbox.
Usage: python3 adsb_poll.py [--every 60] [--once]"""
import json, time, argparse, urllib.request, datetime, pathlib
URL = "https://api.adsb.lol/v2/mil"
KEEP = ("hex","flight","t","lat","lon","alt_baro","gs","track","geom_rate","squawk","emergency","nic","nac_p")
ap = argparse.ArgumentParser(); ap.add_argument("--every", type=int, default=60); ap.add_argument("--once", action="store_true")
a = ap.parse_args()
out = pathlib.Path(__file__).parent / "data" / "adsb"; out.mkdir(parents=True, exist_ok=True)
while True:
    try:
        req = urllib.request.Request(URL, headers={"User-Agent": "conflict-sonification-hobby/0.1"})
        d = json.load(urllib.request.urlopen(req, timeout=20))
        now = datetime.datetime.now(datetime.timezone.utc)
        ac = [{k: x.get(k) for k in KEEP if k in x} for x in d.get("ac", []) if "lat" in x and "lon" in x]
        with open(out / (now.strftime("%Y-%m-%d") + ".jsonl"), "a") as f:
            f.write(json.dumps({"ts": now.isoformat(timespec="seconds"), "n": len(ac), "ac": ac}) + "\n")
        print(now.strftime("%H:%M:%S"), "aircraft:", len(ac), flush=True)
    except Exception as e:
        print("poll failed:", e, flush=True)
    if a.once: break
    time.sleep(a.every)
