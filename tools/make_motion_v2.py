#!/usr/bin/env python3
"""ShweQuiz motion v2 generator.

v1 problem (Yan phone-rejected "motion judders everywhere"): every loop was a
continuous optical-flow morph between two distant poses. Measured per-frame
pixel diff 6-8 (idle) with ghost limbs/double faces in the strips = boiling,
plus 24fps on a 60Hz display gives uneven 2/3-vsync frame holds.

v2: loops are single drawn pose + tiny baked warp (breathing/sway, feet fixed,
no ghost). Cross-pose morphs only as short one-shot transitions (wave in/out,
think in, celebrate) at 20fps (even 3-vsync holds on 60Hz). Loops at 12fps
(even 5-vsync holds). In-between frames are interpolated, not unique drawings.
"""
import base64, io, json, math, re
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parent.parent
FW, FH = 132, 147

def load_v1():
    src = Path("/tmp/motion-v1.js")
    s = (src if src.exists() else ROOT / "assets/js/motion.js").read_text()
    return json.loads(re.search(r"window\.SQ_MOTION=(\{.*\});?\s*$", s, re.S).group(1))

def frames_of(meta, seq):
    img = Image.open(io.BytesIO(base64.b64decode(meta["sheet"].split(",")[1]))).convert("RGBA")
    sm = meta["seqs"][seq]
    return [np.asarray(img.crop((i*FW, sm["row"]*FH, (i+1)*FW, (sm["row"]+1)*FH))).astype(np.float32)
            for i in range(sm["n"])]

def warp(frame, dy_top, dx_top):
    """Sub-pixel displacement field: feet fixed, top of body moves most."""
    h, w = frame.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    weight = (1.0 - yy / h) ** 1.6
    src_y = yy - dy_top * weight
    src_x = xx - dx_top * weight
    premul = frame.copy()
    a = frame[:, :, 3:4] / 255.0
    premul[:, :, :3] *= a
    out = np.stack([map_coordinates(premul[:, :, c], [src_y, src_x], order=1, mode="constant")
                    for c in range(4)], axis=2)
    alpha = np.clip(out[:, :, 3:4] / 255.0, 1e-6, 1)
    out[:, :, :3] = np.clip(out[:, :, :3] / alpha, 0, 255)
    out[:, :, 3] = np.clip(out[:, :, 3], 0, 255)
    return out

def loop_warp(pose, n=24, dy=2.0, dx=0.8, phase=0.0):
    frames = []
    for i in range(n):
        t = 2 * math.pi * i / n
        # raised-cosine breathing: smooth, zero velocity at extremes, no reversal pop
        breathe = 0.5 - 0.5 * math.cos(t + phase)
        frames.append(warp(pose, -dy * breathe, dx * math.sin(t + phase)))
    return frames

def pick(frames, idxs):
    return [frames[i] for i in idxs]

def build():
    v1 = load_v1()
    out = {}
    report = {}
    for cid, meta in v1.items():
        idle_f = frames_of(meta, "idle")
        celeb_f = frames_of(meta, "celebrate")
        seqs, rows = {}, []
        def add(name, frames, fps, loop, then=None):
            seqs[name] = {"row": len(rows), "n": len(frames), "fps": fps, "loop": loop}
            if then: seqs[name]["then"] = then
            rows.append(frames)
        if cid == "host":
            wave_f, talk_f = frames_of(meta, "wave"), frames_of(meta, "talk")
            add("idle", loop_warp(idle_f[0], dy=2.0, dx=0.7), 12, True)
            # wave: morph in (8f) + hold sway (8f) + morph out (8f), 20fps loop
            wave_pose = wave_f[11]
            add("wave", pick(wave_f, [0,2,4,5,7,8,10,11]) + loop_warp(wave_pose, 8, dy=1.6, dx=1.0)
                + pick(wave_f, [11,9,8,6,5,3,2,0]), 20, True)
            add("talk", loop_warp(talk_f[11], dy=2.6, dx=1.1), 12, True)
            add("celebrate", pick(celeb_f, list(range(0, 28, 1))[::1][:28]), 20, False)
        else:
            think_f = frames_of(meta, "think")
            add("idle", loop_warp(idle_f[0], dy=2.0, dx=0.7), 12, True)
            # think: morph in once (10f @20fps) then hand over to thinkhold loop
            add("think", pick(think_f, [0,2,3,5,6,8,9,10,11,11]), 20, False, then="thinkhold")
            add("thinkhold", loop_warp(think_f[11], dy=1.4, dx=0.6), 12, True)
            add("celebrate", celeb_f, 20, False)
        width = max(len(r) for r in rows)
        sheet = Image.new("RGBA", (width * FW, len(rows) * FH), (0, 0, 0, 0))
        for r, frames in enumerate(rows):
            for i, f in enumerate(frames):
                sheet.alpha_composite(Image.fromarray(np.clip(f, 0, 255).astype(np.uint8)), (i*FW, r*FH))
            diffs = [np.abs(frames[i+1]-frames[i]).mean() for i in range(len(frames)-1)]
            name = [k for k, v in seqs.items() if v["row"] == r][0]
            report[f"{cid}:{name}"] = {"n": len(frames), "fps": seqs[name]["fps"],
                "diff_mean": round(float(np.mean(diffs)), 2), "diff_max": round(float(np.max(diffs)), 2)}
        buf = io.BytesIO()
        sheet.save(buf, "WEBP", quality=70, method=6)
        out[cid] = {"fw": FW, "fh": FH, "seqs": seqs,
                    "sheet": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()}
        print(cid, "sheet bytes", len(buf.getvalue()))
    js = ("/* ရွှေဉာဏ်စမ်း motion v2 — single-pose micro-warp loops (no cross-pose morph boiling),\n"
          "   short morph transitions only. Loops 12fps, transitions 20fps (even vsync holds on 60Hz).\n"
          "   In-between frames are interpolated, not unique drawings. Generator: tools/make_motion_v2.py */\n"
          "window.SQ_MOTION=" + json.dumps(out, separators=(",", ":")) + ";\n")
    (ROOT / "assets/js/motion.js").write_text(js)
    print("motion.js bytes", len(js))
    for k, v in report.items(): print(k, v)
    return report

if __name__ == "__main__":
    build()
