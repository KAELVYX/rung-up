"""Models everything that can come off a receipt and renders each on its own, from every side.

python goods.py <size> <samples> <turns> <out folder> [names...]

With 1 turn you get the resting picture. With 12 you get one picture for every 30 degrees, for things in mid-air.
"""
import math, sys, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

SIZE, SPP, TURNS, OUT = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
ONLY = sys.argv[5:]
G, M, O, D, K, Y, P, B, W, S = "#0c5a41", "#8fe0c8", "#ff6a13", "#083a2b", "#fff3dc", "#ffc22e", "#ff8fa3", "#2f6fe0", "#fffdf6", "#c9ced2"


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1,)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


MATS = {}


def mat(color, rough=0.42, metal=0.0, coat=0.25, glass=0.0, sss=0.0, bump=None):
    key = (color, rough, metal, coat, glass, sss, bump)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new("m"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    for k, v in (("Base Color", lin(color)), ("Roughness", rough), ("Metallic", metal), ("Coat Weight", coat), ("Coat Roughness", 0.08), ("Transmission Weight", glass), ("Subsurface Weight", sss), ("Subsurface Scale", 0.06)):
        b.inputs[k].default_value = v
    if bump:
        n, bp, tc = nt.nodes.new("ShaderNodeTexNoise"), nt.nodes.new("ShaderNodeBump"), nt.nodes.new("ShaderNodeTexCoord")
        n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = bump[0], 4
        bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = bump[1], 0.02
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"]); nt.links.new(n.outputs[0], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])
    MATS[key] = m
    return m


def link(o, m, smooth=True):
    bpy.context.scene.collection.objects.link(o); o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def spin(prof, m, at=(0, 0, 0), rot=(0, 0, 0), n=96, squash=(1, 1, 1), wave=None):
    """A shape turned on a lathe from (radius, height) points."""
    v, f = [], []
    for r, z in prof:
        for i in range(n):
            a = 2 * math.pi * i / n; k = max(r, 1e-4) * (1 + (wave(a, z) if wave else 0))
            v.append((k * math.cos(a) * squash[0], k * math.sin(a) * squash[1], z * squash[2]))
    for i in range(len(prof) - 1):
        for j in range(n):
            a, b = i * n + j, i * n + (j + 1) % n; f.append((a, b, b + n, a + n))
    me = bpy.data.meshes.new("s"); me.from_pydata(v, [], f); me.update()
    o = link(bpy.data.objects.new("s", me), m); o.matrix_world = Matrix.Translation(at) @ Euler([math.radians(x) for x in rot]).to_matrix().to_4x4()
    return o


def box(size, m, at=(0, 0, 0), rot=(0, 0, 0), r=0.04, seg=5, taper=1.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        t = taper if v.co.z > 0 else 1
        v.co = Vector((v.co.x * size[0] * t, v.co.y * size[1] * t, v.co.z * size[2]))
    if r:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=r, segments=seg, profile=0.5, affect="EDGES")
    me = bpy.data.meshes.new("b"); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new("b", me), m); o.matrix_world = Matrix.Translation(at) @ Euler([math.radians(x) for x in rot]).to_matrix().to_4x4()
    return o


def ball(r, m, at=(0, 0, 0), squash=(1, 1, 1), rot=(0, 0, 0), lump=0.0, seed=0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=5, radius=r)
    rnd = random.Random(seed); ph = [rnd.uniform(0, 6) for _ in range(6)]
    for v in bm.verts:
        c = v.co / r
        k = 1 + lump * (math.sin(c.x * 3 + ph[0]) * math.sin(c.y * 4 + ph[1]) + 0.6 * math.sin(c.z * 6 + ph[2]) * math.sin(c.x * 5 + ph[3]))
        v.co = Vector((v.co.x * squash[0] * k, v.co.y * squash[1] * k, v.co.z * squash[2] * k))
    me = bpy.data.meshes.new("i"); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new("i", me), m); o.matrix_world = Matrix.Translation(at) @ Euler([math.radians(x) for x in rot]).to_matrix().to_4x4()
    return o


def tube(pts, r, m, radii=None):
    cu = bpy.data.curves.new("t", "CURVE"); cu.dimensions = "3D"; cu.bevel_depth = r; cu.bevel_resolution = 10; cu.use_fill_caps = True; cu.resolution_u = 24
    s = cu.splines.new("NURBS"); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
    for i, p in enumerate(pts):
        s.points[i].co = (*p, 1); s.points[i].radius = radii[i] if radii else 1
    o = bpy.data.objects.new("t", cu); bpy.context.scene.collection.objects.link(o); cu.materials.append(m)
    return o


def curve(pts, closed=False, k=8):
    """A smooth line through a few points."""
    n, out = len(pts), []
    for i in range(n if closed else n - 1):
        a, b, c, d = (pts[(i + j) % n] if closed else pts[min(max(i + j, 0), n - 1)] for j in (-1, 0, 1, 2))
        for q in range(k):
            t = q / k; out.append(tuple(.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3) for x in (0, 1)))
    return out if closed else out + [pts[-1]]


def slab(pts, thick, m, at=(0, 0, 0), rot=(0, 0, 0), r=.03, k=8):
    """A flat shape cut from a smooth outline, with soft edges."""
    bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, y, -thick / 2)) for x, y in curve(pts, True, k)])
    g = bmesh.ops.extrude_face_region(bm, geom=[f]); [setattr(v, "co", v.co + Vector((0, 0, thick))) for v in g["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); caps = [f for f in bm.faces if len(f.verts) > 4]
    bmesh.ops.bevel(bm, geom=list({e for f in caps for e in f.edges}), offset=r, segments=4, profile=.5, affect="EDGES")
    me = bpy.data.meshes.new("f"); bm.to_mesh(me); bm.free()
    o = link(bpy.data.objects.new("f", me), m); o.matrix_world = Matrix.Translation(at) @ Euler([math.radians(x) for x in rot]).to_matrix().to_4x4()
    return o


def rnd(r, z0, z1, e=0.05, k=6):
    """A drum with soft edges."""
    a = [math.pi / 2 * i / k for i in range(k + 1)]
    return [(0, z0)] + [(r - e + e * math.sin(x), z0 + e - e * math.cos(x)) for x in a] + [(r - e + e * math.cos(x), z1 - e + e * math.sin(x)) for x in a] + [(0, z1)]


def bottle(m, cap, h=1.7, r=0.3, neck=0.11, label=None, shoulder=0.62, liquid=None):
    s, t = h * shoulder, h
    p = [(0, 0), (r - 0.05, 0), (r, 0.05), (r, s)] + [(neck + (r - neck) * (math.cos(math.pi * i / 10) + 1) / 2, s + (h * 0.2) * i / 10) for i in range(11)] + [(neck, t - 0.12), (neck + 0.015, t - 0.11), (neck + 0.015, t - 0.06), (neck, t - 0.05), (neck, t), (0, t)]
    spin(p, m); spin(rnd(neck + 0.03, t - 0.05, t + 0.12, 0.02), cap)
    if label:
        spin([(r + 0.004, s * 0.22), (r + 0.006, s * 0.23), (r + 0.006, s * 0.84), (r + 0.004, s * 0.85)], label)


def bread():
    c = mat("#c9803a", 0.6, coat=0.05, bump=(14, .5)); f = mat("#f6ddae", 0.8, coat=0, bump=(40, .8))
    ball(0.62, c, (0, 0, 0.46), (1.55, .74, .74), lump=0.03, seed=2); box((1.7, .84, .55), c, (0, 0, .3), r=.18)
    for i in range(4):
        box((.05, .52, .05), f, (-.54 + i * .36, 0, .9 - .05 * abs(i - 1.5)), (0, 0, 28), r=.02)


def milk():
    w = mat(W, .38); box((.78, .78, 1.25), w, (0, 0, .625), r=.03); box((.785, .785, .4), mat(B, .38), (0, 0, .52), r=.03)
    v = [(-.39, -.39, 1.22), (.39, -.39, 1.22), (.39, .39, 1.22), (-.39, .39, 1.22), (-.39, 0, 1.6), (.39, 0, 1.6)]
    me = bpy.data.meshes.new("r"); me.from_pydata(v, [], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)]); link(bpy.data.objects.new("r", me), w, False)
    box((.8, .05, .2), w, (0, 0, 1.68), r=.015); spin(rnd(.15, 0, .12, .02), mat(O), (0, -.23, 1.4), (45, 0, 0))


def eggs():
    c = mat("#a9b4a6", .85, coat=0, bump=(60, .6)); box((1.7, .8, .34), c, (0, 0, .17), r=.1)
    for i in range(5):
        for j in range(2):
            ball(.17, mat("#e9b98a" if (i + j) % 3 else "#f4dcc0", .5, sss=.2), (-.64 + i * .32, -.18 + j * .36, .42), (1, 1, 1.28))
    box((1.7, .06, .72), c, (0, .47, .62), (-14, 0, 0), r=.03)


def cheese():
    m = mat("#ffb81f", .35, sss=.25); v, f, n = [(0, 0, 0)], [], 24
    for z in (0, .62):
        for i in range(n + 1):
            a = math.radians(-26 + 52 * i / n); v.append((1.5 * math.cos(a), 1.5 * math.sin(a), z))
    v.append((0, 0, .62)); t = len(v) - 1; k = n + 2
    f += [(0, i + 2, i + 1) for i in range(n)] + [(t, k + i, k + i + 1) for i in range(n)] + [(i + 1, i + 2, k + i + 1, k + i) for i in range(n)] + [(0, 1, k, t), (0, t, k + n, n + 1)]
    me = bpy.data.meshes.new("c"); me.from_pydata(v, [], f); me.update(); o = link(bpy.data.objects.new("c", me), m, False); o.matrix_world = Matrix.Translation((-.75, .2, 0)) @ Matrix.Rotation(math.radians(-14), 4, "Z")
    bv = o.modifiers.new("b", "BEVEL"); bv.width = .03; bv.segments = 3
    R = Matrix.Rotation(math.radians(-40), 4, "Z")
    for d, z, r in ((.35, .4, .12), (.72, .2, .09), (.98, .43, .1), (.55, .14, .055), (1.22, .2, .07)):  # holes along the cut face
        p = R @ Vector((d, 0, 0)); ball(r, mat("#b86f00", .6), (p.x - .75, p.y + .2, z), (1, .16, 1), (0, 0, -40))


def yogurt():
    spin([(0, 0), (.36, 0), (.4, .03), (.5, .92), (.54, .94), (.54, .99), (.5, 1.0), (0, 1.0)], mat(W, .35)); spin([(.425, .24), (.432, .25), (.486, .74), (.48, .75)], mat(P, .4)); spin([(.53, 1.0), (.56, 1.005), (.56, 1.02), (0, 1.03)], mat(S, .25, 1))
    ball(.14, mat("#e0263f", .3), (.08, -.44, .52), (1, .5, 1.1))


def meat():
    box((1.8, 1.2, .14), mat("#1d2320", .5), (0, 0, .07), r=.06); box((1.62, 1.02, .05), mat(W, .7), (0, 0, .15), r=.02)
    cut = [(-.7, .02), (-.6, .3), (-.25, .4), (.1, .33), (.42, .38), (.7, .18), (.66, -.14), (.4, -.36), (.05, -.3), (-.3, -.42), (-.62, -.28)]
    small = lambda k, dx=0, dy=0: [(x * k + dx, y * k + dy) for x, y in cut]
    slab(cut, .2, mat("#ffd9cb", .4, sss=.3), (0, 0, .27), (0, 0, 4), r=.06); slab(small(.93, .01, -.03), .22, mat("#c4303d", .28, sss=.3, bump=(11, .4)), (0, 0, .3), (0, 0, 4), r=.05)
    fat = mat("#ffe6da", .4, sss=.2); tube([(-.42, -.2, .41), (-.2, -.02, .44), (.02, -.08, .44), (.2, .1, .43)], .022, fat, [.4, 1, 1, .4]); tube([(.1, -.2, .43), (.3, -.08, .44), (.5, -.1, .43)], .018, fat, [.4, 1, .4]); tube([(-.4, .14, .43), (-.22, .2, .44), (-.02, .16, .43)], .016, fat, [.4, 1, .4])
    spin(rnd(.13, 0, .14, .03), mat("#fff6e6", .5), (.36, .13, .3)); spin(rnd(.065, 0, .15, .02), mat("#d99a86", .6), (.36, .13, .3))


def fish():
    m, fin = mat("#6f9dab", .2, .5, .6), mat("#4f7d8c", .28, .3, .5)
    side = curve([(0, 0), (.13, .05), (.27, .2), (.37, .46), (.39, .72), (.33, 1.06), (.2, 1.4), (.09, 1.66), (.06, 1.76), (0, 1.78)], k=8)
    spin([(max(a, 0), z) for a, z in side], m, (-.98, 0, .42), (0, 90, 0), squash=(1, .46, 1)); spin([(max(a, 0) * .93, z * .9 + .06) for a, z in side], mat("#eef3ee", .25, .2), (-.98, 0, .37), (0, 90, 0), squash=(1, .475, 1))
    slab([(-.1, 0), (.12, .1), (.42, .36), (.5, .36), (.4, 0), (.5, -.34), (.42, -.34), (.12, -.1)], .05, fin, (.76, 0, .42), (90, 0, 0), r=.018)
    slab([(-.36, 0), (-.2, .17), (.02, .24), (.12, .2), (.2, .06), (.32, -.02), (0, -.1)], .045, fin, (0, 0, .76), (90, 0, 0), r=.016)
    for y in (-1, 1):
        slab([(0, 0), (.2, .08), (.34, .02), (.3, -.1), (.14, -.1)], .03, fin, (-.36, y * .185, .32), (90 - y * 14, 18, 0), r=.01); tube([(-.6, y * .115, .64), (-.52, y * .172, .46), (-.58, y * .13, .24)], .012, fin)
        ball(.075, mat("#f7e7a6", .2), (-.75, y * .093, .5), (1, .5, 1)); ball(.046, mat("#0d1512", .1), (-.76, y * .124, .5), (1, .5, 1))


def fruit():
    r = mat("#e3352b", .25, coat=.6, sss=.15)
    side = curve([(0, .16), (.09, .08), (.25, .02), (.42, .1), (.54, .34), (.575, .58), (.51, .82), (.35, .95), (.18, .95), (.07, .86), (0, .8)], k=10)
    def apple(x, y, s, m):
        spin([(max(a, 0), z) for a, z in side], m, (x, y, 0), n=128, squash=(s, s, s), wave=lambda a, z: .012 * math.cos(5 * a) * max(0, 1 - z / .5)); tube([(x, y, .82 * s), (x + .02, y, 1.0 * s), (x + .08, y, 1.14 * s)], .028, mat("#4a2c14", .7), [.8, .8, 1.3])
    apple(-.4, 0, 1, r); apple(.5, -.18, .86, mat("#8cc63f", .28, coat=.6, sss=.15)); slab([(0, 0), (.14, .09), (.34, .08), (.46, -.02), (.3, -.1), (.12, -.09)], .03, mat("#3c9a3c", .4), (-.38, 0, 1.0), (70, -24, 10), r=.012)


def veg():
    for i, (x, a) in enumerate(((-.35, 8), (.05, -4), (.42, -16))):
        spin([(0, 0), (.03, .02), (.1, .4), (.16, .85), (.2, 1.12), (.19, 1.2), (.1, 1.25), (0, 1.25)], mat("#ff7a1a", .5, bump=(30, .3)), (x - .85, -.1 + i * .16, .22 + (i == 1) * .16), (0, 78, a), n=48)
        for k in range(9):
            up, out = .06 * (k % 3), (k - 4) / 4; tube([(x + .36, -.1 + i * .16, .42 + (i == 1) * .16), (x + .58, -.1 + i * .16 + out * .1, .5 + up * 1.4 + (i == 1) * .1), (x + .84 - abs(out) * .1, -.1 + i * .16 + out * .27, .46 + up * 2.6 + (i == 1) * .08)], .036, mat("#2f9a48" if k % 2 else "#43b35c", .5), [.6, 1, .35])


def frozen():
    box((1.25, 1.25, .16), mat(G, .3, coat=.6), (0, 0, .7), (66, 0, 0), r=.02); spin(rnd(.46, 0, .02, .008), mat("#e7a14a", .7), (0, -.09, .67), (66, 0, 0)); spin(rnd(.4, 0, .03, .01), mat("#ffd36b", .5), (0, -.1, .667), (66, 0, 0))
    for a, r in ((20, .24), (100, .22), (170, .26), (250, .2), (310, .26), (0, 0)):
        p = Euler((math.radians(66), 0, 0)).to_matrix() @ Vector((r * math.cos(math.radians(a)), r * math.sin(math.radians(a)), .035)); spin(rnd(.075, 0, .015, .005), mat("#d4342a", .45), (p.x, p.y - .1, p.z + .667), (66, 0, 0), n=32)
    box((1.27, .3, .165), mat(O, .3, coat=.6), (0, .23, 1.19), (66, 0, 0), r=.02)


def bagged(body, band, stuff=None):
    box((.95, .5, 1.3), body, (0, 0, .66), r=.2, seg=8); box((1.0, .07, .16), body, (0, 0, 1.4), r=.02); box((.96, .515, .5), band, (0, 0, .62), r=.2, seg=8)


def grain():
    bagged(mat("#f3cf74", .5, bump=(26, .5)), mat(G, .4))


def cereal():
    box((1.0, .34, 1.5), mat(O, .35, coat=.5), (0, 0, .75), r=.015); spin(rnd(.34, 0, .02, .008), mat(K, .5), (0, -.172, .62), (90, 0, 0))
    r = random.Random(4)
    for i in range(16):
        a, d = r.uniform(0, 6.3), r.uniform(0, .25); ball(.055, mat("#d98f2b", .6), (d * math.cos(a), -.2, .62 + d * math.sin(a)), (1, .5, 1))
    box((.78, .01, .15), mat(W, .5), (0, -.172, 1.22), r=.004); box((.7, .01, .8), mat(K, .5), (0, .172, .82), r=.004); [box((.54, .012, .035), mat(G, .5), (0, .175, 1.08 - i * .1), r=.004) for i in range(6)]


def tin():
    s = mat(S, .16, 1, 0); p = [(0, 0), (.46, 0), (.48, .02), (.48, .07), (.45, .09), (.45, 1.11), (.48, 1.13), (.48, 1.18), (.46, 1.2), (.44, 1.18), (.42, 1.16), (0, 1.16)]
    spin(p, s); spin([(.452, .13), (.458, .14), (.458, 1.06), (.452, 1.07)], mat("#d4342a", .35, coat=.5)); spin([(.46, .42), (.462, .43), (.462, .78), (.46, .79)], mat(K, .45)); ball(.13, mat("#d4342a", .3), (0, -.452, .6), (1, .18, .95)); ball(.05, mat("#3c9a3c", .4), (0, -.475, .72), (2, .3, .5)); tube([(-.05, -.05, 1.19), (-.05, .18, 1.2), (.14, .18, 1.2), (.14, -.05, 1.19), (-.05, -.05, 1.19)], .022, s)


def jar():
    spin([(0, 0), (.4, 0), (.46, .05), (.46, .74), (.4, .86), (.36, .9), (.36, 1.0), (0, 1.0)], mat("#a5162d", .08, coat=1, glass=.15)); spin(rnd(.41, .92, 1.14, .03), mat(Y, .35)); spin([(.464, .2), (.468, .21), (.468, .62), (.464, .63)], mat(K, .5)); ball(.12, mat("#d4342a", .3), (0, -.46, .44), (1, .22, 1)); ball(.05, mat("#3c9a3c", .4), (.06, -.475, .56), (1.6, .3, .5), (0, -30, 0))


def crisps():
    b, n, v, f = mat("#ff4f2e", .2, .3, .9), 40, [], []
    for side in (-1, 1):  # two sheets of foil, puffed apart in the middle and pinched at the ends
        for j in range(n + 1):
            for i in range(n + 1):
                x, z = i / n * 2 - 1, j / n * 2 - 1
                puff = max(0, (1 - abs(x) ** 2.6)) ** .5 * max(0, (1 - abs(z) ** 5)) ** .7
                crease = .018 * math.sin(x * 19 + z * 3) * abs(z) ** 3 + .012 * math.sin(x * 7 - z * 9)
                v.append((x * (.56 - .05 * (1 - z * z)), side * (.27 * puff + .004) + crease, .76 + z * .74))
    for s_ in range(2):
        for j in range(n):
            for i in range(n):
                k = s_ * (n + 1) ** 2 + j * (n + 1) + i; q = (k, k + 1, k + n + 2, k + n + 1); f.append(q if s_ == 0 else q[::-1])
    me = bpy.data.meshes.new("p"); me.from_pydata(v, [], f); me.update(); link(bpy.data.objects.new("p", me), b)
    spin(rnd(.3, 0, .02, .008), mat(Y, .3, .1, .9), (0, -.272, .8), (90, 0, 0)); ball(.17, mat("#e8a33a", .6), (0, -.3, .8), (1, .2, .78), (0, 18, 0)); box((1.14, .02, .07), mat(S, .25, .9), (0, 0, 1.485), r=.006); box((1.14, .02, .07), mat(S, .25, .9), (0, 0, .03), r=.006)


def sweet():
    f = mat("#5b2d17", .35, coat=.4, sss=.05); T = (58, 0, 12); R = Euler([math.radians(a) for a in T]).to_matrix()
    at = lambda x, y, z: tuple(R @ Vector((x, y, z)) + Vector((0, 0, .5)))
    box((1.5, .72, .14), f, at(0, 0, 0), T, r=.02)
    for i in range(3):
        for j in range(3):
            box((.24, .18, .07), f, at(-.58 + i * .29, -.23 + j * .23, .08), T, r=.025, seg=3, taper=.85)
    torn = [(.5, .36), (.3, .38), (.1, .39), (-.1, .36), (-.03, .22), (-.14, .1), (-.05, -.06), (-.13, -.2), (-.02, -.3), (-.08, -.39), (.1, -.39), (.3, -.38), (.5, -.36)]
    slab(torn, .26, mat("#d9dee0", .22, 1, 0, bump=(16, .5)), at(.16, 0, 0), T, r=.03, k=5); box((.76, .83, .3), mat(O, .34, 0, .5), at(.5, 0, 0), T, r=.03)
    box((.77, .2, .305), mat(K, .4), at(.5, 0, 0), T, r=.03); box((.46, .06, .02), mat(D, .4), at(.5, 0, .155), T, r=.01)


def coffee():
    spin([(0, 0), (.32, 0), (.33, .02), (.45, 1.12), (.46, 1.13), (0, 1.13)], mat(W, .4)); spin([(.362, .34), (.372, .345), (.422, .84), (.414, .85)], mat("#8a5430", .8, coat=0, bump=(50, .5))); spin(rnd(.49, 1.1, 1.2, .03) , mat("#1c211e", .35)); spin(rnd(.4, 1.18, 1.27, .03), mat("#1c211e", .35))


def soda():
    s = mat(S, .16, 1, 0); spin([(0, .04), (.3, .04), (.33, .0), (.36, .03), (.42, .14), (.42, 1.1), (.35, 1.24), (.35, 1.28), (.33, 1.28), (.32, 1.24), (0, 1.24)], s); spin([(.422, .16), (.425, .17), (.425, 1.08), (.422, 1.09)], mat(O, .22, .4, .8)); spin([(.427, .5), (.428, .51), (.428, .72), (.427, .73)], mat(W, .3)); ball(.075, mat(Y, .3), (0, -.424, .615), (1, .2, 1)); tube([(0, -.1, 1.27), (.1, 0, 1.28), (0, .12, 1.28), (-.1, 0, 1.28), (0, -.1, 1.27)], .02, s)


def water():
    bottle(mat("#cfeefa", .06, coat=1, glass=.72), mat(B), 1.75, .29, label=mat(B, .3, coat=.6)); box((.3, .02, .06), mat(W, .4), (0, -.292, .62), r=.006); box((.2, .02, .03), mat(M, .4), (0, -.292, .5), r=.004)


def juice():
    box((.72, .72, 1.5), mat(Y, .35, coat=.5), (0, 0, .75), r=.03); ball(.26, mat(O, .4, bump=(40, .3)), (0, -.33, .66), (1, .35, 1)); spin(rnd(.14, 0, .14, .02), mat(G), (.1, -.05, 1.5)); box((.725, .725, .16), mat(G, .35), (0, 0, 1.24), r=.03)


def beer():
    bottle(mat("#7a3d0c", .05, coat=1, glass=.35), mat(Y, .25, .8), 1.65, .27, .095, mat(K, .5), .56); spin(rnd(.1, 0, .012, .005), mat(O, .4), (0, -.268, .52), (90, 0, 0)); box((.2, .02, .025), mat(G, .5), (0, -.27, .34), r=.003)


def wine():
    bottle(mat("#123a24", .05, coat=1, glass=.2), mat("#7d1128", .3, .3), 1.95, .27, .09, mat(K, .55), .64); box((.26, .02, .05), mat("#7d1128", .5), (0, -.272, .92), r=.004); box((.2, .02, .025), mat(G, .5), (0, -.274, .8), r=.003); spin([(.105, 1.62), (.112, 1.63), (.112, 2.02), (.1, 2.03), (0, 2.03)], mat("#7d1128", .3, .3))


def cleaner():
    side = curve([(.38, .05), (.41, .16), (.4, .5), (.35, .78), (.24, .98), (.16, 1.1), (.14, 1.2)], k=8); q = (1, .6, 1)
    spin([(0, 0), (.34, 0)] + side + [(0, 1.2)], mat(B, .25, coat=.7), squash=q); spin(rnd(.17, 1.14, 1.32, .02), mat(W, .35), n=48)
    slab([(.2, -.06), (.24, .1), (.12, .2), (-.3, .2), (-.36, .15), (-.36, .07), (-.12, .04), (-.02, -.08)], .2, mat(O, .3, coat=.5), (0, 0, 1.4), (90, 0, 0), r=.04); box((.09, .12, .1), mat(W, .35), (-.4, 0, 1.51), r=.02)
    slab([(-.1, .1), (-.17, .1), (-.21, -.04), (-.3, -.2), (-.25, -.23), (-.15, -.08)], .11, mat(W, .35), (0, 0, 1.36), (90, 0, 0), r=.02)
    fold = lambda z0, z1, w, k: [spin([(.412 * k, z0), (.414 * k, z0 + .01), (.414 * k, z1 - .01), (.412 * k, z1)], mat(w, .45), squash=q)]
    fold(.2, .62, W, 1.0); fold(.44, .53, O, 1.006); fold(.3, .35, D, 1.006)


def paper():
    w = mat("#fbf8f1", .95, coat=0, bump=(70, .5))
    for x, y, z in ((-.46, .1, 0), (.46, .1, 0), (0, 0, .78)):
        spin([(.14, 0), (.42, 0), (.44, .02), (.44, .74), (.42, .76), (.14, .76), (.14, 0)], w, (x, y, z)); spin([(.13, .0), (.13, .755)], mat("#c79f6c", .9), (x, y, z)); spin([(.12, .76), (.14, .765)], mat("#c79f6c", .9), (x, y, z))


def toiletry():
    m = mat(W, .3, coat=.6); box((1.15, .36, .22), m, (.1, 0, .32), (0, -6, 10), r=.09, seg=8); box((.09, .5, .17), m, (.7, .1, .38), (0, -6, 10), r=.02); spin(rnd(.13, 0, .22, .02), mat(O), (-.48, -.1, .26), (0, -96, 10)); box((.62, .37, .225), mat(P, .3, coat=.6), (.14, .005, .325), (0, -6, 10), r=.09, seg=8)


def medicine():
    box((1.15, .46, .74), mat(W, .4), (0, 0, .37), r=.015); box((.32, .47, .1), mat("#e0263f", .4), (-.3, -.004, .42), r=.004); box((.1, .47, .32), mat("#e0263f", .4), (-.3, -.004, .42), r=.004); box((.4, .47, .06), mat(G, .4), (.26, -.004, .5), r=.004); box((.3, .47, .05), mat(M, .4), (.21, -.004, .36), r=.004)
    for x, a in ((.1, 20), (.42, -35)):
        ball(.09, mat("#ff8fa3", .3), (x, -.5, .09), (1.7, 1, .8), (0, 0, a))


def pet():
    bagged(mat(O, .4), mat(K, .5)); m = mat("#4b2a14", .5)
    ball(.12, m, (0, -.27, .54), (1.1, .4, .9))
    for x, z in ((-.15, .7), (-.05, .78), (.07, .78), (.17, .7)):
        ball(.05, m, (x, -.27, z), (1, .5, 1.2))


def bag():
    c = mat("#c8965a", .85, coat=0, bump=(40, .4)); box((1.05, .6, 1.2), c, (0, 0, .6), r=.012, taper=1.04)
    for y in (-.2, .2):
        tube([(-.2, y, 1.18), (-.22, y, 1.45), (0, y, 1.62), (.22, y, 1.45), (.2, y, 1.18)], .025, mat(G, .6))
    spin(rnd(.24, 0, .01, .004), mat(G, .5), (0, -.31, .62), (90, 0, 0))


def stationery():
    for i, (c, a, x) in enumerate(((O, -14, -.25), (G, 3, .02), (Y, 18, .3))):
        o = [spin([(0, 0), (.02, .02), (.09, .26), (.09, .27)], mat("#e9c08d", .6), n=6), spin([(.09, .26), (.09, 1.3)], mat(c, .3, coat=.6), n=6), spin([(.092, 1.3), (.092, 1.42)], mat(S, .2, 1)), spin(rnd(.088, 1.42, 1.54, .03), mat(P, .7)), spin([(0, 0), (.028, .08)], mat("#20262a", .4))]
        T_ = Matrix.Translation((x, i * .1, 1.62)) @ Euler((0, math.radians(180 + a), 0)).to_matrix().to_4x4()
        for q in o:
            q.matrix_world = T_ @ q.matrix_world


def hardware():
    w = mat("#c98a4b", .5, bump=(18, .2)); tube([(0, 0, .05), (.01, 0, .6), (0, 0, 1.3)], .075, w, [1.25, 1, .85]); s = mat("#8d979c", .28, 1, 0); box((.42, .24, .24), s, (-.2, 0, 1.38), r=.03); box((.18, .26, .26), s, (-.42, 0, 1.38), r=.04); box((.5, .2, .1), s, (.26, 0, 1.4), (0, 16, 0), r=.03, taper=.7); box((.17, .17, .55), mat(O, .5), (0, 0, .3), r=.06)


def meal():
    spin([(0, .02), (.5, .0), (.92, .12), (.95, .15), (.92, .16), (.55, .07), (0, .07)], mat(W, .15, coat=1)); b = mat("#d9923f", .45, coat=.3)
    spin(rnd(.48, .08, .26, .07), b); spin(rnd(.53, .26, .36, .05), mat("#5b2d17", .7, bump=(20, .8))); spin([(0, .37), (.55, .36), (.6, .38), (.55, .41), (0, .41)], mat("#4cae4f", .5), wave=lambda a, z: .05 * math.sin(a * 11)); box((.86, .86, .035), mat("#ffc22e", .4), (0, 0, .43), (0, 0, 20), r=.012); spin(rnd(.44, .44, .52, .03), mat("#e0362c", .3)); spin([(.5, .52)] + [(.52 * math.cos(math.radians(a)), .54 + .36 * math.sin(math.radians(a))) for a in range(0, 91, 9)], b)
    r = random.Random(7)
    for i in range(16):
        a, d = r.uniform(0, 6.3), r.uniform(.03, .34); ball(.024, mat("#fff0cf", .5), (d * math.cos(a), d * math.sin(a), .54 + .36 * math.sqrt(max(0, 1 - (d / .52) ** 2)) + .005), (1.5, 1, .6), (0, 0, math.degrees(a)))


def fuel():
    r = mat("#d8231f", .35, coat=.5); box((1.05, .5, 1.15), r, (0, 0, .58), r=.09); box((.7, .52, .7), mat("#b51a17", .4), (0, 0, .52), r=.05); tube([(-.34, 0, 1.12), (-.34, 0, 1.36), (.12, 0, 1.36), (.12, 0, 1.12)], .06, r); spin(rnd(.12, 0, .2, .03), mat("#1c211e", .4), (.38, 0, 1.1), (0, 20, 0))


def clothes():
    m = mat(B, .85, coat=0, bump=(60, .3)); box((1.15, .86, .15), m, (0, 0, .08), r=.06); box((1.12, .84, .15), mat(O, .85, coat=0, bump=(60, .3)), (.01, 0, .23), r=.06); box((1.14, .85, .16), mat(W, .85, coat=0, bump=(60, .3)), (-.01, 0, .39), r=.06); spin([(.17, 0), (.21, .02), (.21, .05), (.17, .06)], mat("#dfe6e2", .8), (0, .22, .455), squash=(1.2, .8, 1))


def other():
    c = mat("#c8965a", .8, coat=0, bump=(30, .3)); box((1.2, .9, .85), c, (0, 0, .425), r=.015); box((.2, .91, .86), mat("#e4bd86", .4, coat=.4), (0, 0, .426), r=.012); box((.36, .01, .24), mat(W, .6), (-.34, -.455, .55), r=.003)


THINGS = [bread, milk, eggs, cheese, yogurt, meat, fish, fruit, veg, frozen, grain, cereal, tin, jar, crisps, sweet, coffee, soda, water, juice, beer, wine, cleaner, paper, toiletry, medicine, pet, bag, stationery, hardware, meal, fuel, clothes, other]


def area(loc, size, power, color="#ffffff"):
    l = bpy.data.lights.new("l", "AREA"); l.energy, l.size, l.color = power, size, lin(color)[:3]
    o = bpy.data.objects.new("l", l); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, .6)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


def shoot(name):
    sc = bpy.context.scene; r = sc.render
    things = [(o, o.matrix_world.copy()) for o in sc.collection.objects]
    area((-3.4, -3.4, 5.0), 1.8, 640); area((4, -2, 2.2), 2.2, 110, "#c8ffe8"); area((1.4, 4, 3.2), 2.2, 420, "#fff0d8")
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = lin("#e8fff6"); w.node_tree.nodes["Background"].inputs[1].default_value = .4
    cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); sc.collection.objects.link(co); sc.camera = co
    cam.lens = 85; co.location = (0, -7.6, 2.3); co.rotation_euler = (Vector((0, 0, .86)) - co.location).to_track_quat("-Z", "Y").to_euler()
    r.engine = "CYCLES"; r.resolution_x = r.resolution_y = SIZE; r.film_transparent = True
    sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.cycles.denoiser = "OPENIMAGEDENOISE"; sc.cycles.max_bounces = 6; sc.cycles.film_transparent_glass = True
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    r.image_settings.file_format = "PNG"; r.image_settings.color_mode = "RGBA"; r.use_persistent_data = True
    for k in range(TURNS):
        for o, home in things:
            o.matrix_world = Matrix.Rotation(math.radians(-24 + 360 * k / TURNS), 4, "Z") @ home
        r.filepath = f"{OUT}/{name}_{k:02d}.png"
        bpy.ops.render.render(write_still=True)


for t in THINGS:
    if ONLY and t.__name__ not in ONLY:
        continue
    reset(); t(); shoot(t.__name__)
