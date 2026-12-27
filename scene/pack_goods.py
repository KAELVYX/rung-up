"""Crops the renders, packs the turning ones into strips and writes down where each thing touches the floor.

python pack_goods.py <folder of resting renders> <folder of turning renders>
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image

REST, SPIN, OUT = Path(sys.argv[1]), Path(sys.argv[2]), Path(__file__).parent.parent / ("site/goods" if (Path(__file__).parent.parent / "site").exists() else "goods")
OUT.mkdir(exist_ok=True)
DIST, PITCH = math.hypot(7.6, 1.44), math.atan2(1.44, 7.6)  # the camera in goods.py


def frame(size):  # pixels for one unit, and where the middle of the floor lands
    unit = size * 85 / 36 / DIST
    return unit, size / 2, size / 2 + 0.86 * math.cos(PITCH) * unit * DIST / (DIST + 0.86 * math.sin(PITCH))


def bounds(a, cut=20):
    ys, xs = np.where(a > cut)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


info = {}
for f in sorted(REST.glob("*_00.png")):
    name = f.stem[:-3]
    im = Image.open(f); size = im.size[0]; unit, cx, cy = frame(size)
    x0, y0, x1, y1 = bounds(np.array(im)[..., 3], 8); x0, y0, x1, y1 = max(0, x0 - 2), max(0, y0 - 2), min(size, x1 + 2), min(size, y1 + 2)
    im.crop((x0, y0, x1, y1)).save(OUT / f"{name}.webp", quality=86, method=6, alpha_quality=92)
    a, b, c, d = bounds(np.array(im)[..., 3], 120)  # the solid part, which is what it lands on
    g = info[name] = {"w": round((x1 - x0) / unit, 4), "h": round((y1 - y0) / unit, 4), "ox": round((cx - x0) / unit, 4), "oy": round((cy - y0) / unit, 4), "solid": [round((v - o) / unit, 4) for v, o in ((a, cx), (b, cy), (c, cx), (d, cy))]}
    turns = [Image.open(SPIN / f"{name}_{k:02d}.png") for k in range(12) if (SPIN / f"{name}_{k:02d}.png").exists()]
    if len(turns) == 12:
        s = turns[0].size[0]; u, ux, uy = frame(s)
        B = [bounds(np.array(t)[..., 3], 8) for t in turns]; x0, y0, x1, y1 = max(0, min(b[0] for b in B) - 1), max(0, min(b[1] for b in B) - 1), min(s, max(b[2] for b in B) + 1), min(s, max(b[3] for b in B) + 1)
        strip = Image.new("RGBA", ((x1 - x0) * 12, y1 - y0))
        for k, t in enumerate(turns):
            strip.paste(t.crop((x0, y0, x1, y1)), (k * (x1 - x0), 0))
        strip.save(OUT / f"{name}_turn.webp", quality=74, method=6, alpha_quality=80)
        g["turn"] = {"w": round((x1 - x0) / u, 4), "h": round((y1 - y0) / u, 4), "ox": round((ux - x0) / u, 4), "oy": round((uy - y0) / u, 4)}
json.dump(info, open(OUT / "goods.json", "w"))
print(len(info), "things,", sum(f.stat().st_size for f in OUT.glob("*")) // 1000, "KB")
