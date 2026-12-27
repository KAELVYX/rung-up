"""Prints a made-up receipt, creases it in Blender, tapes it to a wall and photographs it. The wall itself is left out,
only the shadow that falls on it is kept, so the page can put it anywhere.

python receipt.py <font.ttf> <width> <height> <samples> <out.png>
"""
import math, sys
import bpy, numpy as np
from mathutils import Matrix, Vector, noise
from PIL import Image, ImageDraw, ImageFont, ImageFilter

FONT, W, H, SPP, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
TILT = -3.5
LINES = """^HARBOUR LANE MARKET
~48 Harbour Lane, Eastwick
~Tel 555-0142
~
12/12/2026  18:42      TILL 3
================================
ORG WHL MLK 2L|2.35
F/RANGE EGGS 12PK|3.80
SOURDOUGH LOAF|3.25
MATURE CHED 400G|4.60
BNLS CHKN BRST|7.90
GALA APPL 6PK|2.40
CARROTS 1KG|0.95
PENNE PASTA 500G|1.10
BSL PESTO 190G|2.75
CHOC DIGESTIVES|1.85
SALTED CRISPS 6PK|2.95
KETTLE CHIPS S/VIN|2.50
ORNG JCE 1L|2.20
COLA ZERO 8PK|4.50
PALE ALE 4X330|6.75
MERLOT 750ML|8.50
GRND COFFEE 250G|4.95
WASHING UP LQD|1.35
TLT TISSUE 9PK|5.40
DOG TREATS|2.25
CARRIER BAG X2|0.40
MULTIBUY CRISPS|-1.00
================================
SUBTOTAL|71.70
TOTAL|GBP 71.70
VISA CONTACTLESS|71.70
~
ITEMS 21
~THANK YOU FOR SHOPPING LOCAL
~PLEASE KEEP YOUR RECEIPT""".split("\n")
if __name__ == "__main__":
    s = 3; cw, lh, pad = 17 * s, 33 * s, 26 * s
    f, big = ImageFont.truetype(FONT, 27.5 * s), ImageFont.truetype(FONT, 38 * s)
    tw = 32 * cw + pad * 2; th = len(LINES) * lh + 130 * s + pad * 2
    im = Image.new("L", (tw, th), 250); d = ImageDraw.Draw(im)
    y = pad + 20 * s
    for l in LINES:
        if l.startswith("^"):
            d.text((tw / 2, y), l[1:], font=big, fill=30, anchor="ma"); y += lh * 0.5
        elif l.startswith("~"):
            d.text((tw / 2, y), l[1:], font=f, fill=45, anchor="ma")
        elif "|" in l:
            a, b = l.split("|"); g = big if a == "TOTAL" else f
            d.text((pad, y), a, font=g, fill=38); d.text((tw - pad, y), b, font=g, fill=38, anchor="ra"); y += lh * 0.4 if g is big else 0
        else:
            d.text((pad, y), l, font=f, fill=60)
        y += lh
    rng = np.random.default_rng(2); a = np.array(im, float)  # heads that print a little unevenly
    a = 250 - (250 - a) * (0.86 + 0.14 * np.repeat(rng.random((1, tw)), th, 0)) * (0.9 + 0.1 * np.repeat(rng.random((th // 7 + 1, 1)), 7, 0)[:th])
    im = Image.fromarray(a.clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(0.9)); im.save("/tmp/receipt_print.png"); print(tw, th)
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    lin = lambda h: tuple((lambda x: x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4)(int(h[i:i + 2], 16) / 255) for i in (1, 3, 5)) + (1,)
    # the paper: a fine grid pushed about by folds and creases
    w, h = 1.0, th / tw; nx, ny = 170, int(170 * h); v, fc, uv = [], [], []
    # creases: (direction, where, how high, how wide). The strong ones are where it was folded into a pocket
    folds = [((0.03, 1.0), 0.30, 0.050, 0.16), ((-0.05, 1.0), -0.42, 0.042, 0.13), ((0.62, 0.78), 0.62, 0.020, 0.07), ((-0.5, 0.86), -0.86, 0.022, 0.08), ((0.86, 0.5), -0.16, 0.012, 0.05), ((-0.8, 0.6), 0.34, 0.012, 0.05), ((0.95, -0.3), 0.33, 0.010, 0.05)]
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, yy = (i / nx - 0.5) * w, (j / ny - 0.5) * h
            p = Vector((x * 1.5, yy * 1.5, 0)); z = 0.03 + 0.05 * abs(noise.noise(p)) + 0.012 * abs(noise.noise(p * 2.7 + Vector((3, 1, 0)))) + 0.0035 * abs(noise.noise(p * 7.0))
            for (a_, b_), c_, hi, wd_ in folds:
                z += hi * max(0, 1 - abs(x * a_ + yy * b_ - c_) / wd_) ** 1.4
            t = yy / h + 0.5  # held at the top, curling off the wall at the bottom
            z += 0.42 * max(0, 0.13 - t) ** 1.5 * 12 + 0.05 * (1 - t); z *= min(1, (1 - t) * 14 + 0.12)
            if j in (0, ny):  # torn off against the till's teeth
                yy += (0.011 if i % 4 < 2 else -0.004) * (1 if j else -1)
            v.append((x + 0.012 * math.sin(yy * 2.1), yy, z)); uv.append((i / nx, j / ny))
    for j in range(ny):
        for i in range(nx):
            k = j * (nx + 1) + i; fc.append((k, k + 1, k + nx + 2, k + nx + 1))
    me = bpy.data.meshes.new("r"); me.from_pydata(v, [], fc); L = me.uv_layers.new()
    for q in me.loops:
        L.data[q.index].uv = uv[q.vertex_index]
    o = bpy.data.objects.new("r", me); sc.collection.objects.link(o); o.rotation_euler = (0, 0, math.radians(TILT))
    for p in me.polygons:
        p.use_smooth = True
    m = bpy.data.materials.new("p"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]; t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load("/tmp/receipt_print.png"); t.extension = "EXTEND"
    nt.links.new(t.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.42; b.inputs["Coat Weight"].default_value = 0.12; me.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=30); bpy.context.object.is_shadow_catcher = True
    tape = bpy.data.materials.new("t"); tape.use_nodes = True; b = tape.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = lin("#ff6a13"); b.inputs["Roughness"].default_value = 0.38; b.inputs["Coat Weight"].default_value = 0.4
    n = 40; tv = [((i / n - 0.5) * 0.46, (k - 0.5) * 0.15 + (0.006 * ((i * 7) % 3 - 1) if i in (0, n) else 0), 0.012 + 0.006 * math.sin(i / n * math.pi) + 0.002 * math.sin(i * 1.3)) for i in range(n + 1) for k in (0, 1)]
    tm = bpy.data.meshes.new("t"); tm.from_pydata(tv, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n)]); tm.materials.append(tape)
    to = bpy.data.objects.new("t", tm); sc.collection.objects.link(to); up = Matrix.Rotation(math.radians(TILT), 4, "Z"); to.matrix_world = up @ Matrix.Translation((0.02, h / 2 - 0.005, 0.004)) @ Matrix.Rotation(math.radians(5), 4, "Z")

    def area(loc, size, power, color="#ffffff"):
        l = bpy.data.lights.new("l", "AREA"); l.energy, l.size, l.color = power, size, lin(color)[:3]; q = bpy.data.objects.new("l", l); sc.collection.objects.link(q); q.location = loc; q.rotation_euler = (-Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    area((-3.4, 3.4, 3.0), 0.8, 230, "#fff6e8"); area((3, -1, 4.4), 3, 70, "#dffff2")
    wd = bpy.data.worlds.new("w"); sc.world = wd; wd.use_nodes = True; wd.node_tree.nodes["Background"].inputs[1].default_value = 0.35; wd.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    cam = bpy.data.cameras.new("c"); c = bpy.data.objects.new("c", cam); sc.collection.objects.link(c); sc.camera = c; cam.lens = 60
    dist = 60 / 36 * h * 1.16; c.location = (0, 0, dist)
    r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y = W, H; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 36
    r.film_transparent = True; r.image_settings.color_mode = "RGBA"; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"; sc.view_settings.view_transform = "Standard"; r.filepath = OUT
    bpy.ops.render.render(write_still=True)
