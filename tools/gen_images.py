#!/usr/bin/env python3
"""Generate the hope-ladder images for the video screen with a ComfyUI server (SD 1.5), one file at a time.
Usage:
  python3 tools/gen_images.py                  generate everything that is missing (resumes after an interruption)
  python3 tools/gen_images.py --steps 0,3      only these ladder steps
  python3 tools/gen_images.py --per-step 4     override images_per_step (quick test)
  python3 tools/gen_images.py --dry-run        list what would be generated, touch nothing
  python3 tools/gen_images.py --check          only test the connection and print the server's checkpoints
Needs COMFY_HOST (e.g. http://100.x.y.z:8189) and, if the server wants one, COMFY_TOKEN: environment or the git-ignored .env.
Never changes anything on the server: it submits ordinary image jobs with its own output prefix 'conflictrack_ladder'
(the server keeps PNG copies there) and does not unload models or touch other jobs. Stdlib only.
Output: assets/ladder/step_N/NN.jpg and assets/ladder/manifest.json (prompt, negative, checkpoint, seed, sampler, ...).
Seeds are base_seed + step*1000 + index, so a re-run makes the same image. Each image is written as soon as it is done,
the manifest after every image (atomic), so killing the script loses at most the image in progress."""
import argparse, json, os, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "ladder"); PREFIX = "conflictrack_ladder"

def load_env():
    p = os.path.join(ROOT, ".env")
    if os.path.exists(p):
        for line in open(p):
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1); os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

class Comfy:
    def __init__(self, host, token):
        self.host = host.rstrip("/"); self.h = {"Authorization": "Bearer " + token} if token else {}
    def call(self, path, data=None, raw=False, timeout=60):
        h = dict(self.h); body = None
        if data is not None: body = json.dumps(data).encode(); h["Content-Type"] = "application/json"
        r = urllib.request.urlopen(urllib.request.Request(self.host + path, data=body, headers=h), timeout=timeout)
        b = r.read(); return b if raw else json.loads(b)
    def checkpoints(self):
        return self.call("/object_info/CheckpointLoaderSimple")["CheckpointLoaderSimple"]["input"]["required"]["ckpt_name"][0]
    def run(self, wf, timeout=600):
        pid = self.call("/prompt", {"prompt": wf})["prompt_id"]; t0 = time.time()
        while time.time() - t0 < timeout:
            hist = self.call("/history/" + pid)
            if pid in hist:
                st = hist[pid].get("status", {})
                if st.get("status_str") == "error": raise RuntimeError("ComfyUI reported an error: " + json.dumps(st)[:300])
                imgs = hist[pid]["outputs"]["7"]["images"]; return imgs[0]
            time.sleep(0.5)
        raise TimeoutError("no result after %ds" % timeout)
    def fetch(self, img, jpeg=True):
        q = {"filename": img["filename"], "subfolder": img.get("subfolder", ""), "type": img.get("type", "output")}
        if jpeg: q["preview"] = "jpeg;92"          # the server converts, so no image library is needed here
        return self.call("/view?" + urllib.parse.urlencode(q), raw=True)

def workflow(cfg, prompt, seed):
    w, h = cfg["size"]
    return {"1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": cfg["model"]}},
            "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
            "3": {"class_type": "CLIPTextEncode", "inputs": {"text": cfg["negative"], "clip": ["1", 1]}},
            "4": {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}},
            "5": {"class_type": "KSampler", "inputs": {"seed": seed, "steps": cfg["steps"], "cfg": cfg["cfg"], "sampler_name": cfg["sampler"],
                  "scheduler": cfg["scheduler"], "denoise": 1, "model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0]}},
            "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
            "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": PREFIX}}}

def save_atomic(path, data, mode="wb"):
    tmp = path + ".part"
    with open(tmp, mode) as f: f.write(data)
    os.replace(tmp, path)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--steps"); ap.add_argument("--per-step", type=int)
    ap.add_argument("--dry-run", action="store_true"); ap.add_argument("--check", action="store_true")
    a = ap.parse_args(); load_env()
    cfg = json.load(open(os.path.join(ROOT, "prompts", "ladder.json")))
    n = a.per_step or cfg["images_per_step"]; ladder = cfg["ladder"]
    want = [int(x) for x in a.steps.split(",")] if a.steps else list(range(len(ladder)))
    mpath = os.path.join(OUT, "manifest.json")
    man = json.load(open(mpath)) if os.path.exists(mpath) else {"images": []}
    done = {(m["step"], m["index"]) for m in man["images"] if os.path.exists(os.path.join(OUT, m["file"]))}
    todo = [(s, i) for s in want for i in range(n) if (s, i) not in done]
    print(f"{len(ladder)} steps x {n} images; {len(done)} already done, {len(todo)} to generate")
    if a.dry_run:
        for s, i in todo: print(f"  step_{s} #{i}: seed {cfg['base_seed'] + s*1000 + i}  {ladder[s]['prompts'][i % len(ladder[s]['prompts'])][:60]}")
        return
    host = os.environ.get("COMFY_HOST")
    if not host: sys.exit("COMFY_HOST is not set (environment or .env). Example: COMFY_HOST=http://100.x.y.z:8189")
    c = Comfy(host, os.environ.get("COMFY_TOKEN", ""))
    try: cks = c.checkpoints()
    except urllib.error.HTTPError as e: sys.exit(f"server answered {e.code}: check COMFY_TOKEN")
    except Exception as e: sys.exit(f"cannot reach ComfyUI at {host}: {e}. Is Tailscale up and the PC on?")
    if a.check: print("connected. checkpoints:", cks); return
    if cfg["model"] not in cks: sys.exit(f"checkpoint {cfg['model']} is not on the server (has: {cks}). Nothing was downloaded.")
    os.makedirs(OUT, exist_ok=True); man["checkpoint"] = cfg["model"]
    t_start = time.time()
    for k, (s, i) in enumerate(todo, 1):
        seed = cfg["base_seed"] + s * 1000 + i; base = ladder[s]["prompts"][i % len(ladder[s]["prompts"])]
        prompt = base + ", " + cfg["style"]
        t0 = time.time()
        try: img = c.run(workflow(cfg, prompt, seed)); data = c.fetch(img, True)
        except (urllib.error.URLError, TimeoutError, RuntimeError) as e:
            print(f"  step_{s} #{i}: failed ({e}); fix the connection and run again, it resumes"); sys.exit(1)
        ext = "jpg" if data[:2] == b"\xff\xd8" else "png"
        if ext == "png": print("  note: server did not convert to jpeg, keeping png")
        rel = f"step_{s}/{i:02d}.{ext}"; os.makedirs(os.path.join(OUT, f"step_{s}"), exist_ok=True)
        save_atomic(os.path.join(OUT, rel), data)
        man["images"] = [m for m in man["images"] if (m["step"], m["index"]) != (s, i)] + [{
            "step": s, "name": ladder[s]["name"], "index": i, "file": rel, "prompt": prompt, "negative": cfg["negative"], "checkpoint": cfg["model"],
            "seed": seed, "size": cfg["size"], "steps": cfg["steps"], "cfg": cfg["cfg"], "sampler": cfg["sampler"], "scheduler": cfg["scheduler"],
            "server_file": img["filename"], "created": time.strftime("%Y-%m-%dT%H:%M:%S")}]
        man["images"].sort(key=lambda m: (m["step"], m["index"]))
        save_atomic(mpath, json.dumps(man, indent=1, ensure_ascii=False), "w")
        el = time.time() - t_start; eta = el / k * (len(todo) - k)
        print(f"  [{k}/{len(todo)}] step_{s} #{i} {ladder[s]['name']:<11} {time.time()-t0:4.1f}s  {len(data)//1024} KB  eta {eta/60:.1f} min", flush=True)
    print("done:", OUT)

if __name__ == "__main__": main()
