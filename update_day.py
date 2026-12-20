#!/usr/bin/env python3
"""One command: download a GDELT 1.0 daily events file, fetch its casualty counts (GKG) and pack it into rack/data.json.
Usage:
  python3 update_day.py                 newest day that is published (tries yesterday, then the day before; UTC)
  python3 update_day.py 20261219        a given day
  python3 update_day.py 20261219 --no-counts     skip the GKG download (about 120 files); woodwind stays silent
  python3 update_day.py --force         redo steps even if their files exist
Each step is skipped when its file already exists, so a run that was interrupted continues where it stopped.
Free data only; GDELT is CC BY-NC. Needs only the standard library."""
import datetime, os, subprocess, sys, urllib.request, urllib.error, zipfile

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, "data")
URL = "https://data.gdeltproject.org/events/{d}.export.CSV.zip"

def have(d):
    try:
        urllib.request.urlopen(urllib.request.Request(URL.format(d=d), method="HEAD"), timeout=30); return True
    except urllib.error.HTTPError as e:
        if e.code in (403, 404): return False
        raise

def download(d, force):
    csv_path = os.path.join(DATA, f"{d}.export.CSV")
    if os.path.exists(csv_path) and not force: print(f"[1/3] events file present: {csv_path}"); return csv_path
    print(f"[1/3] downloading {URL.format(d=d)}"); os.makedirs(DATA, exist_ok=True); zp = csv_path + ".zip.part"
    urllib.request.urlretrieve(URL.format(d=d), zp)
    with zipfile.ZipFile(zp) as z: z.extract(f"{d}.export.CSV", DATA)
    os.remove(zp); print(f"      {os.path.getsize(csv_path)/1e6:.1f} MB"); return csv_path

def run(args):
    print("      $", " ".join(args)); subprocess.run([sys.executable] + args, cwd=HERE, check=True)

def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]; force = "--force" in sys.argv; counts = "--no-counts" not in sys.argv
    if a: day = a[0]
    else:
        today = datetime.datetime.now(datetime.timezone.utc).date(); day = None
        for back in (1, 2, 3):
            d = (today - datetime.timedelta(days=back)).strftime("%Y%m%d")
            if have(d): day = d; break
        if not day: sys.exit("no daily file found for the last 3 days; try again later or give a day")
    print("day:", day)
    ev = download(day, force); cas = os.path.join(DATA, f"casualties_{day}.csv")
    if counts:
        if os.path.exists(cas) and not force: print(f"[2/3] casualty counts present: {cas}")
        else: print("[2/3] casualty counts (GKG, several hundred MB, takes a while)"); run(["fetch_gkg_counts.py", day, ev, cas])
    else: print("[2/3] skipped (--no-counts)")
    print("[3/3] packing into rack/data.json"); run(["pack_data.py", ev] + ([cas] if counts and os.path.exists(cas) else []))
    print("done. Reload the rack.")

if __name__ == "__main__": main()
