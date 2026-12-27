"""The till display, the belt's steel edge and the bins.

python shop.py <display|edge|bin_back|bin_front> <width> <samples> <out.png>
"""
import math, sys
import bpy, bmesh
from mathutils import Matrix, Vector

WHAT, W, SPP, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


def mat(color, rough=0.4, metal=0.0, coat=0.0, bump=None, glass=0.0):
    m = bpy.data.materials.new("m"); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    for k, v in (("Base Color", lin(color)), ("Roughness", rough), ("Metallic", metal), ("Coat Weight", coat), ("Coat Roughness", 0.06), ("Transmission Weight", glass)):
        b.inputs[k].default_value = v
    if bump:
        n, bp, tc, mp = (nt.nodes.new("ShaderNode" + x) for x in ("TexNoise", "Bump", "TexCoord", "Mapping"))
        mp.inputs["Scale"].default_value = bump[1]; n.inputs["Scale"].default_value = bump[0]; bp.inputs["Strength"].default_value = bump[2]; bp.inputs["Distance"].default_value = 0.01
        nt.links.new(tc.outputs["Object"], mp.inputs[0]); nt.links.new(mp.outputs[0], n.inputs["Vector"]); nt.links.new(n.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m


def box(size, m, at=(0, 0, 0), rot=(0, 0, 0), r=0.03, seg=6):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=r, segments=seg, profile=0.5, affect="EDGES")
    me = bpy.data.meshes.new("b"); bm.to_mesh(me); bm.free(); me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new("b", me); sc.collection.objects.link(o); o.location = at; o.rotation_euler = [math.radians(a) for a in rot]
    return o


def rod(pts, r, m, square=False):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = 16
    s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4 if len(pts) > 3 else 2
    for i, p in enumerate(pts):
        s.points[i].co = (*p, 1)
    o = bpy.data.objects.new("t", cu); sc.collection.objects.link(o); cu.materials.append(m); return o


def area(loc, size, power, color="#ffffff", at=(0, 0, 0), sy=None):
    l = bpy.data.lights.new("l", "AREA"); l.energy, l.size, l.color = power, size, lin(color)[:3]
    if sy:
        l.shape = "RECTANGLE"; l.size_y = sy
    o = bpy.data.objects.new("l", l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def shoot(h, cam_at, look, wide, ortho=True, strength=0.45):
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = lin("#e8fff6"); bg.inputs[1].default_value = strength
    cam = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", cam); sc.collection.objects.link(o); sc.camera = o; o.location = cam_at; o.rotation_euler = (Vector(look) - Vector(cam_at)).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        cam.type = "ORTHO"; cam.ortho_scale = wide
    else:
        cam.lens = wide
    r = sc.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y = W, h; r.film_transparent = True; r.image_settings.color_mode = "RGBA"
    sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"; sc.view_settings.view_transform = "Khronos PBR Neutral"; r.filepath = OUT
    bpy.ops.render.render(write_still=True)


if WHAT == "display":  # the kind that stands on a pole and shows the shopper each price
    shell, dark, steel = mat("#1b211f", 0.42, 0, 0.15, (90, (1, 1, 1), 0.12)), mat("#04110d", 0.08, 0, 1), mat("#c9ced2", 0.24, 1)
    box((4.5, 0.62, 1.5), shell, (0, 0, 2.1), r=0.17, seg=10); box((4.06, 0.1, 1.02), dark, (0, -0.3, 2.13), r=0.04)
    for z in (1.5,):
        box((0.62, 0.02, 0.05), mat("#ff6a13", 0.4), (-1.68, -0.32, z), r=0.008)
    rod([(0, 0.02, 1.4), (0, 0.02, -2.2)], 0.17, steel); box((0.62, 0.5, 0.24), shell, (0, 0, 1.28), r=0.06)
    area((-4, -5, 6), 2, 420, "#fff6e8", (0, 0, 2)); area((4, -3, 3), 1.2, 150, "#d8fff0", (0, 0, 2), 4); area((0, 4, 5), 3, 220, at=(0, 0, 2))
    shoot(round(W * 3.4 / 4.9), (0, -12, 2.6), (0, 0, 1.3), 4.9)
if WHAT == "edge":  # one stretch of the counter's front, the same at both ends so it can repeat
    steel, rub, o = mat("#d3d8da", 0.27, 1, 0, (6, (0.4, 60, 60), 0.25)), mat("#161a19", 0.7), mat("#ff6a13", 0.35, 0, 0.5)
    box((40, 0.5, 0.42), steel, (0, 0, 0), r=0.07); box((40, 0.1, 0.13), rub, (0, -0.26, -0.02), r=0.045); box((40, 0.3, 2.4), o, (0, 0.16, -1.42), r=0.02); box((40, 0.34, 0.07), mat("#083a2b", 0.5), (0, 0.14, -0.33), r=0.01)
    area((0, -5, 5), 40, 2600, "#fff6e8", sy=1.6); area((0, -4, -1), 40, 260, "#d8fff0", (0, 0, -0.6), 1.5)
    shoot(round(W * 0.8), (0, -12, 2.4), (0, 0, -0.62), 2.2)
if WHAT.startswith("bin"):  # the open bins that shops tip their offers into: low at the front, high at the back
    p, deep = mat("#ff5a0a" if WHAT == "bin_front" else "#0c5a41", 0.34, 0, 0.4), mat("#d94800" if WHAT == "bin_front" else "#0a4a36", 0.5); T, D, BACK, LIP = 1.6, 0.72, 2.15, 0.82
    if WHAT == "bin_back":
        box((T * 2 + 0.1, D * 2, 0.1), deep, (0, 0, 0.05), r=0.03)
        for i in range(12):  # slats
            box((0.13, 0.06, BACK - 0.3), p, (-T + 0.17 + i * (2 * T - 0.34) / 11, D, BACK / 2), r=0.02)
        for z, h in ((BACK - 0.1, 0.22), (BACK * 0.52, 0.12), (0.2, 0.3)):
            box((T * 2 + 0.12, 0.09, h), p, (0, D, z), r=0.03)
        for s in (-1, 1):  # the sides slope down to the front
            v = [(-D, 0), (D, 0), (D, BACK), (D - 0.12, BACK), (-D, LIP)]; n = len(v); x0, x1 = s * T, s * (T + 0.09)
            me = bpy.data.meshes.new("s"); me.from_pydata([(x, y, z) for x in (x0, x1) for y, z in v], [], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]); me.materials.append(p)
            o = bpy.data.objects.new("s", me); sc.collection.objects.link(o); b = o.modifiers.new("b", "BEVEL"); b.width = 0.02; b.segments = 3
        for s in (-1, 1):
            rod([(s * (T + 0.045), -D, LIP + 0.03), (s * (T + 0.045), D - 0.1, BACK + 0.02), (s * (T + 0.045), D + 0.03, BACK + 0.02)], 0.055, p)
    else:
        box((T * 2 + 0.2, 0.1, LIP), p, (0, -D, LIP / 2), r=0.035); box((T * 2 + 0.26, 0.17, 0.1), p, (0, -D, LIP + 0.01), r=0.045); box((T * 2 + 0.22, 0.14, 0.09), deep, (0, -D, 0.05), r=0.03)
    area((-3.2, -4.4, 6.4), 1.8, 620, "#fff6e8", (0, 0, 0.8)); area((4, -3, 2.4), 2.4, 120, "#d8fff0", (0, 0, 0.8)); area((1.4, 4, 4.2), 2.2, 240, "#fff0d8", (0, 0, 0.8))
    CAM, AT = (0, -10.5, 3.4), (0, 0, 1.02); shoot(round(W * 0.72), CAM, AT, 36 * math.dist(CAM, AT) / 4.0, ortho=False)
    from bpy_extras.object_utils import world_to_camera_view as see
    f = lambda *q: [round(v, 4) for v in (lambda c: (c.x, 1 - c.y))(see(sc, sc.camera, Vector(q)))]
    print("PLACES", {"floor": f(0, 0, 0.1), "left": f(-T, 0, 0.1), "top": f(-T, 0, BACK), "lip": [f(-T - 0.1, -D - 0.05, LIP - 0.04), f(T + 0.1, -D - 0.05, 0.1)]})
