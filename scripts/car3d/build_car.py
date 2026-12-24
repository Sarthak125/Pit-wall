"""
Pit Wall's own open-wheel car, built in Blender from code. It is an original design: it follows the general layout
every current car shares (halo, flat floor, two-element wings) and copies no team's shape, paint, logo or number style.

  Blender -b --factory-startup -P scripts/car3d/build_car.py -- <output folder> [--colour E10600] [--glb] [--shots a,b]

The site's copy (src/assets/car.glb) is <output folder>/car.glb from --glb, shrunk with:
  npx @gltf-transform/cli@4.5.1 meshopt car.glb src/assets/car.glb --level high

Metres; +X is the front of the car, +Y its left, Z up. Every part is one named object, so the site can move, tint and
label each one. Material "team" is the only one tinted per team.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0]) if argv else os.getcwd()


def opt(name, default):
    return argv[argv.index(name) + 1] if name in argv else default


COLOUR = opt('--colour', 'E10600')
SHOTS = opt('--shots', 'front,side,rear,top,exploded').split(',')
FRONT, REAR = 1.70, -1.70  # axles
SEG = 64  # points around a body section

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- materials ----------
def srgb(hex_):
    c = [int(hex_[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def material(name, hex_, rough, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(hex_)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.08
    m.diffuse_color = srgb(hex_)
    return m


M = {
    'team': material('team', COLOUR, 0.32, 0.15, 0.9),
    'body': material('body', '1B1F26', 0.38, 0.25, 0.6),
    'carbon': material('carbon', '0C0E11', 0.5, 0.2, 0.2),
    'white': material('white', 'E8EBEF', 0.35, 0.0, 0.7),
    'rubber': material('rubber', '111214', 0.85),
    'metal': material('metal', '9AA3AD', 0.28, 1.0),
    'dark': material('dark', '030405', 0.9),
    'glass': material('glass', '10151C', 0.06, 0.4, 1.0),
    'battery': material('battery', 'F5C542', 0.4, 0.1, 0.4),
    'heat': material('heat', '8A5A3A', 0.35, 1.0),
    'pad': material('pad', '2C323B', 0.8),
    'band': material('band', 'F2F2F2', 0.6),
    'disc': material('disc', '6A6F77', 0.45, 0.6),
    'light': material('light', 'FF2A1F', 0.4),
    'number_side': material('number_side', 'FFFFFF', 0.5),
    'screen': material('screen', '6FD3FF', 0.4),
    'red': material('red', 'E5241B', 0.4),
    'green': material('green', '35C759', 0.4),
}
M['dark'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.08  # openings: almost no shine

PARTS = {}


# ---------- mesh helpers ----------
def mesh(verts, faces, mats, face_mat=None, smooth=True):
    """A mesh object; face_mat gives each face's index into mats."""
    me = bpy.data.meshes.new('m')
    me.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats:
        me.materials.append(M[m])
    for i, p in enumerate(me.polygons):
        p.use_smooth = smooth
        if face_mat:
            p.material_index = face_mat[i]
    me.validate()
    ob = bpy.data.objects.new('o', me)
    scene.collection.objects.link(ob)
    return ob


def activate(ob):
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def finish(ob, angle=35):
    """Outward normals, then smooth shading that keeps edges sharper than `angle`."""
    activate(ob)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return ob


def modify(ob, kind, **kw):
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items():
        setattr(m, k, v)
    activate(ob)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def part(name, *obs):
    """Join pieces into the named part."""
    obs = [o for o in obs if o]
    for o in obs:
        finish(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    PARTS[name] = ob
    return ob


def mirror(ob):
    """A copy on the other side of the car."""
    me = ob.data.copy()
    for v in me.vertices:
        v.co.y *= -1
    me.flip_normals()
    o = bpy.data.objects.new('o', me)
    scene.collection.objects.link(o)
    return o


def spline(keys, t):
    """Catmull-Rom through tuples of numbers, t from 0 to 1 along the first number."""
    x = keys[0][0] + (keys[-1][0] - keys[0][0]) * t
    s = 1 if keys[-1][0] > keys[0][0] else -1
    i = next((k for k in range(len(keys) - 1) if s * x <= s * keys[k + 1][0] + 1e-9), len(keys) - 2)
    p0, p1, p2, p3 = keys[max(i - 1, 0)], keys[i], keys[i + 1], keys[min(i + 2, len(keys) - 1)]
    u = (x - p1[0]) / (p2[0] - p1[0])
    out = [x]
    for a, b, c, d, xa, xb, xc, xd in ((p0[j], p1[j], p2[j], p3[j], p0[0], p1[0], p2[0], p3[0]) for j in range(1, len(p1))):
        m1 = (c - a) / (xc - xa) * (xc - xb)
        m2 = (d - b) / (xd - xb) * (xc - xb)
        out.append((2 * u**3 - 3 * u**2 + 1) * b + (u**3 - 2 * u**2 + u) * m1 + (-2 * u**3 + 3 * u**2) * c + (u**3 - u**2) * m2)
    return out


def loft(keys, mats, paint=None, rings=60, y=0.0):
    """
    A smooth body through superellipse sections: (x, y centre, z centre, half width, half height, squareness, undercut).
    paint(x, angle) gives a face's material index; angle is 0 at the left side, 90 on top.
    """
    verts, faces, fm = [], [], []
    for r in range(rings + 1):
        x, yc, zc, hw, hh, n, cut = spline(keys, r / rings)
        for k in range(SEG):
            a = 2 * math.pi * k / SEG
            c, s = math.cos(a), math.sin(a)
            py = math.copysign(abs(c) ** (2 / n), c) * hw
            pz = math.copysign(abs(s) ** (2 / n), s) * hh
            if pz < 0:
                py *= 1 - cut * (-pz / hh)
            verts.append((x, y + yc + py, zc + pz))
    for r in range(rings):
        for k in range(SEG):
            k2 = (k + 1) % SEG
            faces.append((r * SEG + k, r * SEG + k2, (r + 1) * SEG + k2, (r + 1) * SEG + k))
            x = (verts[r * SEG][0] + verts[(r + 1) * SEG][0]) / 2
            fm.append(paint(x, 360 * (k + 0.5) / SEG) if paint else 0)
    faces += [tuple(range(SEG)), tuple(rings * SEG + k for k in range(SEG))]
    fm += [len(mats) - 1] * 2
    return mesh(verts, faces, mats, fm)


def wing(stations, mats, camber=0.09, thick=0.11, paint=None, n=18):
    """An upside-down aerofoil through stations (y, leading edge x, z, chord, angle in degrees)."""
    prof = []
    for i in range(n + 1):
        u = 0.5 * (1 - math.cos(math.pi * i / n))
        t = 5 * thick * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u**2 + 0.2843 * u**3 - 0.1036 * u**4)
        prof.append((u, t, -4 * camber * u * (1 - u)))
    ring = [(u, c + t) for u, t, c in prof] + [(u, c - t) for u, t, c in reversed(prof[1:-1])]
    stations = [spline(stations, i / 40) for i in range(41)]
    m, verts, faces, fm = len(ring), [], [], []
    for y, x, z, chord, deg in stations:
        a = math.radians(deg)
        for u, h in ring:
            verts.append((x - chord * (u * math.cos(a) - h * math.sin(a)), y, z + chord * (u * math.sin(a) + h * math.cos(a))))
    for r in range(len(stations) - 1):
        for k in range(m):
            faces.append((r * m + k, r * m + (k + 1) % m, (r + 1) * m + (k + 1) % m, (r + 1) * m + k))
            fm.append(paint((stations[r][0] + stations[r + 1][0]) / 2) if paint else 0)
    faces += [tuple(range(m)), tuple((len(stations) - 1) * m + k for k in range(m))]
    fm += [fm[0], fm[-1]]
    return mesh(verts, faces, mats, fm)


def sym(stations):
    """Stations for the left half, tip last, mirrored to the full span."""
    return [(-y, *r) for y, *r in reversed(stations) if y > 0] + stations


def plate(outline, axis, at, thick, mat, bevel=0.004):
    """A flat panel: outline points in the other two axes, extruded along `axis`."""
    n = len(outline)

    def at3(p, o):
        return (p[0], o, p[1]) if axis == 'y' else (p[0], p[1], o)
    verts = [at3(p, at - thick / 2) for p in outline] + [at3(p, at + thick / 2) for p in outline]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    ob = finish(mesh(verts, faces, [mat]))
    return modify(ob, 'BEVEL', width=bevel, segments=2, limit_method='ANGLE') if bevel else ob


def rounded(points, r=0.05, n=6):
    """The outline with its corners rounded."""
    out = []
    for i, p in enumerate(points):
        p, a, b = Vector(p), Vector(points[i - 1]), Vector(points[(i + 1) % len(points)])
        d = min(r, (a - p).length / 2, (b - p).length / 2)
        s, e = p + (a - p).normalized() * d, p + (b - p).normalized() * d
        out += [tuple((1 - t)**2 * s + 2 * t * (1 - t) * p + t * t * e) for t in (k / n for k in range(n + 1))]
    return out


def tube(points, radius, mat, flat=1.0, smooth=True, detail=(5, 12), ends=1.0):
    """A round (or flattened) tube along the points; detail is how fine it is around and along, ends how thick its ends are."""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution, cu.resolution_u, cu.use_fill_caps = radius, *detail, True
    sp = cu.splines.new('BEZIER' if smooth else 'POLY')
    pts = sp.bezier_points if smooth else sp.points
    pts.add(len(points) - 1)
    for q, p in zip(pts, points):
        if smooth:
            q.co = p
            q.handle_left_type = q.handle_right_type = 'AUTO'
        else:
            q.co = (*p, 1)
    pts[0].radius = pts[-1].radius = ends
    ob = bpy.data.objects.new('o', cu)
    scene.collection.objects.link(ob)
    activate(ob)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.view_layer.objects.active
    ob.data.materials.clear()
    ob.data.materials.append(M[mat])
    if flat != 1:
        zc = sum(v.co.z for v in ob.data.vertices) / len(ob.data.vertices)
        if abs(points[0][2] - points[-1][2]) < 0.02:
            for v in ob.data.vertices:
                v.co.z = zc + (v.co.z - zc) * flat
    return ob


def lathe(profile, centre, mats, mat_of=None, n=96):
    """A shape turned around a line across the car; profile points are (offset along Y, radius)."""
    m, verts, faces, fm = len(profile), [], [], []
    for i in range(n):
        a = 2 * math.pi * i / n
        for o, r in profile:
            verts.append((centre[0] + r * math.cos(a), centre[1] + o, centre[2] + r * math.sin(a)))
    for i in range(n):
        for k in range(m - 1):
            faces.append((i * m + k, i * m + k + 1, ((i + 1) % n) * m + k + 1, ((i + 1) % n) * m + k))
            fm.append(mat_of(k) if mat_of else 0)
    return mesh(verts, faces, mats, fm)


def box(centre, size, mat, bevel=0.015):
    x, y, z = (s / 2 for s in size)
    o = plate([(centre[0] - x, centre[1] - y), (centre[0] + x, centre[1] - y), (centre[0] + x, centre[1] + y), (centre[0] - x, centre[1] + y)], 'z', centre[2], 2 * z, mat, bevel)
    return o


def cylinder(p1, p2, r, mat, detail=(5, 12)):
    return tube([p1, p2], r, mat, smooth=False, detail=detail)


# ---------- the car ----------
def nose():
    keys = [  # x, y, z, half width, half height, squareness, undercut
        (2.80, 0, 0.205, 0.055, 0.022, 2.4, 0), (2.70, 0, 0.222, 0.092, 0.042, 2.6, 0), (2.45, 0, 0.275, 0.122, 0.070, 2.8, 0.05),
        (2.10, 0, 0.365, 0.150, 0.110, 3.0, 0.10), (1.80, 0, 0.440, 0.172, 0.145, 3.2, 0.15), (1.56, 0, 0.478, 0.190, 0.168, 3.3, 0.18)]
    return part('nose', loft(keys, ['team', 'body', 'white', 'carbon'], lambda x, a: 0 if 34 < a < 146 else 2 if 28 < a < 152 else 1, rings=50))


# The steering wheel's own axes: X up its face, Y to the driver's left, Z towards the driver.
WHEEL = Matrix.Translation((0.735, 0, 0.640)) @ Matrix.Rotation(math.radians(-62), 4, 'Y')


def on_wheel(obs):
    for o in obs:
        o.data.transform(WHEEL)
    return obs


def steering_wheel():
    """Our own layout, not a team's: a display, rev lights, buttons, three dials, grips and paddles."""
    def both(outline):
        return outline + [(x, -y) for x, y in reversed(outline)]

    def block(x, y, z, h, w, mat, turn=0.0):
        """A small flat block on the face, h up and w across."""
        c, s_ = math.cos(turn), math.sin(turn)
        return plate([(x + a * h / 2 * c - b * w / 2 * s_, y + a * h / 2 * s_ + b * w / 2 * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'z', z, 0.002, mat, 0)

    def knob(x, y, z, high, r, mat):
        return cylinder((x, y, z), (x, y, z + high), r, mat, (8, 1))
    obs = [plate(rounded(both([(0.056, 0.055), (0.046, 0.104), (0.028, 0.098), (0.000, 0.084), (-0.034, 0.090), (-0.050, 0.086), (-0.064, 0.048)]), 0.012, 4), 'z', 0, 0.026, 'carbon'),
           plate(rounded(both([(0.051, 0.052), (0.042, 0.096), (0.026, 0.090), (0.000, 0.076), (-0.034, 0.082), (-0.046, 0.079), (-0.059, 0.045)]), 0.010, 4), 'z', 0.0140, 0.003, 'pad', 0.001),
           plate(rounded(both([(0.0395, 0.046), (-0.004, 0.046)]), 0.005, 4), 'z', 0.0165, 0.004, 'dark', 0)]
    # The display: a gear number made of bars, and rows of bars where the readings would be. It shows nothing real.
    top = 0.0190
    obs += [block(0.018 + 0.0115 * k, 0, top, 0.003, 0.0125, 'screen') for k in (-1, 0, 1)]
    obs += [block(0.018 + 0.0058 * i, 0.0070 * k, top, 0.0085, 0.003, 'screen') for i in (-1, 1) for k in (-1, 1)]
    for k, (left, right, tone) in enumerate(((0.016, 0.020, 'green'), (0.020, 0.013, 'screen'), (0.012, 0.017, 'screen'))):
        x = 0.031 - 0.0095 * k
        obs += [block(x, 0.0405 - left / 2, top, 0.0042, left, tone), block(x, -0.0405 + right / 2, top, 0.0042, right, 'screen' if k else 'battery')]
    obs += [block(0.0002, 0.0405 - 0.029, top, 0.003, 0.058, 'battery'), block(0.0002, -0.029, top, 0.003, 0.018, 'pad')]
    obs += [block(0.0445, 0.0420 - 0.006 * k, 0.0165, 0.0040, 0.0042, ('green', 'red', 'screen')[k // 5]) for k in range(15)]
    # Buttons in collars, both sides of the display and in a row below it.
    for x, y, mats in ((0.034, 0.059, ('red', 'green')), (0.031, 0.079, ('battery', 'screen')), (0.013, 0.058, ('screen', 'battery')), (0.012, 0.0725, ('metal', 'metal')), (-0.0140, 0.068, ('green', 'red')), (-0.0135, 0.027, ('battery', 'metal'))):
        for side, mat in zip((1, -1), mats):
            obs += [knob(x, side * y, 0.015, 0.0035, 0.0073, 'dark'), knob(x, side * y, 0.015, 0.0065, 0.0053, mat)]
    # Three dials with marks around them and a pointer.
    for x, y, turn, mat in ((-0.036, 0.052, 0.5, 'red'), (-0.0345, 0, -0.35, 'battery'), (-0.036, -0.052, -0.9, 'screen')):
        obs += [knob(x, y, 0.015, 0.0030, 0.0120, 'dark'), knob(x, y, 0.015, 0.0110, 0.0088, 'disc'), block(x + 0.0035 * math.cos(turn), y + 0.0035 * math.sin(turn), 0.0268, 0.0085, 0.0024, mat, turn)]
        obs += [block(x + 0.0148 * math.cos(t), y + 0.0148 * math.sin(t), 0.0162, 0.0034, 0.0012, 'metal', t) for t in (math.radians(-120 + 30 * k) for k in range(9))]
    for s in (1, -1):
        obs += [tube([(0.040, s * 0.098, 0), (0.036, s * 0.122, 0.001), (0.004, s * 0.129, 0.003), (-0.030, s * 0.122, 0.001), (-0.042, s * 0.088, 0)], 0.0135, 'rubber', detail=(4, 6)),
                plate(rounded([(0.034, s * 0.060), (0.040, s * 0.150), (0.006, s * 0.156), (0.000, s * 0.060)], 0.010, 4), 'z', -0.024, 0.003, 'metal', 0),
                plate(rounded([(-0.012, s * 0.060), (-0.014, s * 0.142), (-0.040, s * 0.136), (-0.040, s * 0.060)], 0.010, 4), 'z', -0.024, 0.003, 'disc', 0)]
    obs += [cylinder((0, 0, -0.010), (0, 0, -0.050), 0.026, 'metal'), cylinder((0, 0, -0.050), (0, 0, -0.300), 0.015, 'disc')]
    return on_wheel(obs)


def cockpit():
    """What is fixed inside the car around the driver: a bucket seat, a switch panel each side and the mirrors' glass."""
    def seat(u, v):
        a = math.radians(45 * (v + 1))  # from the top of the back down and forwards to the front edge
        side = 0.110 * abs(u) ** 4 * (1 - 0.35 * max(0, v))
        return (0.165 + 0.445 * (1 - math.cos(a)) + side * math.cos(a), 0.192 * u, 0.655 - 0.205 * math.sin(a) + side * math.sin(a))
    obs = [modify(patch(seat, 'pad', 24, 20), 'SOLIDIFY', thickness=0.010)]
    for s in (1, -1):
        obs.append(plate(rounded([(0.575, 0.575), (0.690, 0.575), (0.690, 0.645), (0.575, 0.645)], 0.010, 4), 'y', s * 0.2115, 0.010, 'pad', 0.002))
        obs += [cylinder((x, s * 0.207, z), (x, s * 0.198, z), 0.0075, mat, (6, 1)) for x, z, mat in ((0.600, 0.626, 'red'), (0.632, 0.626, 'battery'), (0.664, 0.626, 'metal'), (0.600, 0.596, 'metal'), (0.632, 0.596, 'green'))]
        obs += [cylinder((0.664, s * 0.207, 0.596), (0.664, s * 0.194, 0.596), 0.0115, 'disc', (6, 1)), box((0.8745, s * 0.49, 0.715), (0.002, 0.130, 0.036), 'metal', 0)]
    return obs


def monocoque():
    keys = [
        (1.555, 0, 0.478, 0.190, 0.168, 3.3, 0.18), (1.25, 0, 0.485, 0.225, 0.190, 3.2, 0.22), (0.95, 0, 0.445, 0.275, 0.245, 3.1, 0.28),
        (0.60, 0, 0.385, 0.320, 0.295, 3.2, 0.28), (0.20, 0, 0.375, 0.330, 0.305, 3.2, 0.25), (-0.15, 0, 0.370, 0.315, 0.300, 3.0, 0.20), (-0.45, 0, 0.350, 0.250, 0.265, 2.8, 0.10), (-0.78, 0, 0.310, 0.130, 0.190, 2.5, 0)]
    tub = loft(keys, ['team', 'body', 'white', 'carbon'], lambda x, a: 0 if 34 < a < 146 else 2 if 28 < a < 152 else 1, rings=70)
    hole = loft([(0.95, 0, 0.74, 0.10, 0.16, 2.6, 0), (0.84, 0, 0.72, 0.19, 0.24, 2.8, 0), (0.50, 0, 0.70, 0.225, 0.28, 3, 0), (0.16, 0, 0.72, 0.215, 0.26, 3, 0), (0.06, 0, 0.74, 0.17, 0.20, 2.8, 0)], ['carbon', 'pad'], lambda x, a: 1 if 0.12 < x < 0.90 and (195 < a < 345) else 0, rings=24)
    finish(tub), finish(hole)
    modify(tub, 'BOOLEAN', object=hole, operation='DIFFERENCE', solver='EXACT', material_mode='TRANSFER')
    bpy.data.objects.remove(hole)
    edge = [(0.08, 0.130, 0.690), (0.18, 0.218, 0.680), (0.50, 0.228, 0.676), (0.80, 0.203, 0.683), (0.93, 0.118, 0.688)]
    rim = tube(edge + [(0.957, 0, 0.690)] + [(x, -y, z) for x, y, z in reversed(edge)], 0.013, 'carbon')
    rest = box((0.13, 0, 0.66), (0.10, 0.36, 0.13), 'carbon', 0.03)
    pad = tube([(0.52, 0.182, 0.664), (0.32, 0.180, 0.684), (0.165, 0.125, 0.700), (0.125, 0, 0.706), (0.165, -0.125, 0.700), (0.32, -0.180, 0.684), (0.52, -0.182, 0.664)], 0.030, 'pad')
    mirrors = []
    for s in (1, -1):
        mirrors += [cylinder((0.86, s * 0.25, 0.63), (0.90, s * 0.44, 0.70), 0.007, 'carbon'), box((0.90, s * 0.49, 0.715), (0.05, 0.15, 0.05), 'team', 0.016)]
    return part('monocoque', tub, rim, rest, pad, *steering_wheel(), *cockpit(), *mirrors)


def head(az, el, k=1.0):
    """A point on the helmet: az 0 is the front, el 90 the top, in degrees; k > 1 lies above the shell."""
    a, e = math.radians(az), math.radians(el)
    x, y, z = 0.135 * math.cos(e) * math.cos(a), 0.108 * math.cos(e) * math.sin(a), 0.128 * math.sin(e)
    x += 0.035 * max(0, math.cos(a)) * max(0, -math.sin(e)) * math.cos(e)  # the chin
    return (0.36 + k * x, k * y, 0.735 + k * max(z, -0.100))


def patch(point, mat, nu=36, nv=8):
    """A curved panel: point(u, v) for u and v from -1 to 1."""
    verts = [point(2 * i / nu - 1, 2 * k / nv - 1) for i in range(nu + 1) for k in range(nv + 1)]
    w = nv + 1
    ob = mesh(verts, [(i * w + k, (i + 1) * w + k, (i + 1) * w + k + 1, i * w + k + 1) for i in range(nu) for k in range(nv)], [mat])
    return modify(ob, 'SOLIDIFY', thickness=0.002, offset=0)


def driver():
    # A plain helmet of our own: white, with a visor, a chin vent and one stripe in the team's colour.
    n, r = 56, 34
    shell = mesh([head(360 * i / n, -88 + 176 * k / r) for k in range(r + 1) for i in range(n)],
                 [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(r) for i in range(n)] + [tuple(range(n)), tuple(r * n + i for i in range(n))], ['white'])

    def visor(az, el, k):
        return lambda u, v: head(az * u, 8 + el * v * (1 - abs(u) ** 5) ** (1 / 3), k)

    def stripe(u, v):
        t, y = math.radians(98 + 58 * u), 0.021 * v * (1 - 0.35 * u)
        c = math.sqrt(1 - (y / 0.108) ** 2)
        return (0.36 + 1.012 * 0.135 * c * math.cos(t), y, 0.735 + 1.012 * 0.128 * c * math.sin(t))
    bits = [shell, patch(visor(84, 21, 1.010), 'dark'), patch(visor(80, 17.5, 1.026), 'glass'), patch(stripe, 'team', 24, 4),
            patch(lambda u, v: head(17 * u, -34 + 4 * v, 1.010), 'dark', 8, 2)]
    # Shoulders, belts, arms, legs and gloves, and the neck support the helmet is tethered to.
    chest = [(0.52, 0, 0.490, 0.090, 0.045, 2.6, 0), (0.45, 0, 0.515, 0.160, 0.082, 2.6, 0), (0.35, 0, 0.525, 0.198, 0.100, 2.6, 0), (0.25, 0, 0.530, 0.192, 0.098, 2.6, 0), (0.18, 0, 0.530, 0.140, 0.075, 2.6, 0)]
    bits.append(loft(chest, ['team'], rings=16))

    def belt(s):
        def point(u, v):
            t = (u + 1) / 2
            y = s * (0.088 - 0.060 * t) + 0.017 * v
            x, _, zc, hw, hh, n, _ = spline(chest, (0.52 - (0.182 + 0.323 * t)) / 0.34)
            return (x, y, zc + hh * (1 - min(1, abs(y) / hw) ** n) ** (1 / n) + 0.004)
        return patch(point, 'battery', 16, 2)
    bits.append(cylinder((0.500, 0, 0.532), (0.516, 0, 0.541), 0.024, 'metal', (4, 1)))
    for s in (1, -1):
        bits += [belt(s), tube([(0.37, s * 0.165, 0.575), (0.54, s * 0.172, 0.560), (0.655, s * 0.140, 0.600)], 0.034, 'team'),
                 tube([(0.24, s * 0.075, 0.632), (0.35, s * 0.080, 0.630), (0.47, s * 0.055, 0.590)], 0.012, 'carbon'),
                 tube([(0.42, s * 0.085, 0.485), (0.72, s * 0.105, 0.520), (0.95, s * 0.085, 0.475), (1.16, s * 0.070, 0.440)], 0.050, 'team', detail=(5, 8)),
                 tube([(1.12, s * 0.070, 0.440), (1.20, s * 0.070, 0.445), (1.23, s * 0.070, 0.530)], 0.040, 'pad', detail=(5, 6))]
        # A glove: cuff and palm, four fingers round the front of the grip and a thumb on the wheel's face.
        glove = [tube([(-0.085, s * 0.134, 0.052), (-0.045, s * 0.140, 0.030), (0.000, s * 0.146, 0.016), (0.026, s * 0.143, 0.011), (0.040, s * 0.138, 0.006)], 0.0215, 'white', detail=(5, 5), ends=0.8),
                 tube([(-0.040, s * 0.142, 0.030), (-0.010, s * 0.127, 0.031), (0.008, s * 0.110, 0.027), (0.015, s * 0.102, 0.024)], 0.0105, 'white', detail=(5, 4), ends=0.45)]
        for k in range(4):
            x = 0.031 - 0.0185 * k
            glove.append(tube([(x, s * (0.127 + 0.0235 * math.cos(a)), 0.0235 * math.sin(a)) for a in map(math.radians, (50, 0, -60, -120, -180, -215, -240))], 0.0098, 'white', detail=(5, 3), ends=0.45))
        bits += on_wheel(glove)
    bits.append(tube([(0.46, 0.080, 0.618), (0.33, 0.092, 0.642), (0.235, 0.055, 0.662), (0.215, 0, 0.668), (0.235, -0.055, 0.662), (0.33, -0.092, 0.642), (0.46, -0.080, 0.618)], 0.015, 'carbon'))
    return part('driver', *bits)


def halo():
    hoop = tube([(0.90, 0, 0.880), (0.80, 0.150, 0.893), (0.58, 0.245, 0.893), (0.28, 0.285, 0.870), (0.02, 0.280, 0.800), (-0.16, 0.262, 0.690), (-0.29, 0.235, 0.555)], 0.026, 'carbon')
    other = mirror(hoop)
    pillar = tube([(0.900, 0, 0.885), (0.955, 0, 0.800), (1.040, 0, 0.660)], 0.021, 'carbon')
    return part('halo', hoop, other, pillar)


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def on_surface(target, corner, along, across, lift, mat, n=10):
    """A thin strip lying on the top of a body: lift is its height above it at the front and at the back edge."""
    c, a, b = Vector(corner), Vector(along), Vector(across)
    verts = [(*(c + a * (i / 2) + b * (k / n)), 1.2) for i in range(3) for k in range(n + 1)]
    w = n + 1
    ob = mesh(verts, [(i * w + k, i * w + k + 1, (i + 1) * w + k + 1, (i + 1) * w + k) for i in range(2) for k in range(n)], [mat])
    modify(ob, 'SHRINKWRAP', target=target, wrap_method='PROJECT', use_project_z=True, use_negative_direction=True, use_positive_direction=False)
    for k, v in enumerate(ob.data.vertices):
        v.co.z += lift[0] + (lift[1] - lift[0]) * (k // w) / 2
    return ob


def sidepods():
    keys = [
        (0.52, 0.505, 0.496, 0.185, 0.088, 4.2, 0), (0.40, 0.510, 0.468, 0.208, 0.128, 3.8, 0), (0.10, 0.505, 0.385, 0.228, 0.225, 3.3, 0),
        (-0.40, 0.470, 0.335, 0.240, 0.250, 3.0, 0), (-0.90, 0.390, 0.285, 0.222, 0.210, 2.8, 0), (-1.35, 0.275, 0.235, 0.165, 0.150, 2.6, 0), (-1.66, 0.190, 0.205, 0.095, 0.095, 2.5, 0)]

    def shape(ob):
        """The outer side is scooped in below its widest line, and the front leans: top lip first, outer edge last."""
        for v in ob.data.vertices:
            x, y, z = v.co
            _, yc, zc, hw, hh, *_ = spline(keys, max(0, min(1, (0.52 - x) / 2.18)))
            below = max(0, min(1, (zc + 0.12 * hh - z) / (1.12 * hh))) ** 0.7
            scoop = 0.66 * smooth(0.50, 0.12, x) * smooth(-1.50, -0.45, x) + 0.10
            front = smooth(0.05, 0.50, x)
            v.co.x = x + front * (0.050 * (z - zc) / hh - 0.060 * (y - yc) / hw)
            v.co.y = yc - hw + (y - yc + hw) * (1 - scoop * below)
        return finish(ob)
    pod = shape(loft(keys, ['team', 'body', 'white', 'carbon'], lambda x, a: 1 if a > 180 or a < 22 else 2 if a < 28 else 0, rings=70))
    mouth = shape(loft([(0.60, 0.505, 0.496, 0.170, 0.072, 4.2, 0), (0.50, 0.505, 0.496, 0.168, 0.070, 4.2, 0), (0.20, 0.480, 0.470, 0.130, 0.060, 3.2, 0)], ['dark'], rings=10))
    modify(pod, 'BOOLEAN', object=mouth, operation='DIFFERENCE', solver='EXACT', material_mode='TRANSFER')
    bpy.data.objects.remove(mouth)
    gills = []
    for k in range(5):  # cooling slots: each blade rises towards the back, over a dark gap
        x, y, wide = -0.52 - 0.085 * k, 0.405 - 0.018 * k, 0.185 - 0.012 * k
        gills.append(on_surface(pod, (x, y), (-0.040, 0), (-0.05, wide), (0.0005, 0.011), 'team'))
        gills.append(on_surface(pod, (x - 0.034, y + 0.004), (-0.030, 0), (-0.05, wide - 0.008), (0.002, 0.002), 'dark'))
    return part('sidepods', pod, *gills, *[mirror(o) for o in (pod, *gills)])


def engine_cover():
    keys = [
        (0.04, 0, 0.852, 0.108, 0.092, 2.6, 0.10), (-0.05, 0, 0.800, 0.130, 0.158, 2.5, 0.0), (-0.30, 0, 0.715, 0.175, 0.240, 2.5, -0.35),
        (-0.70, 0, 0.640, 0.200, 0.260, 2.4, -0.45), (-1.15, 0, 0.545, 0.175, 0.230, 2.4, -0.40), (-1.60, 0, 0.450, 0.125, 0.165, 2.4, -0.20), (-2.04, 0, 0.392, 0.058, 0.070, 2.2, 0)]
    cover = loft(keys, ['team', 'body', 'white', 'carbon'], lambda x, a: 0 if 52 < a < 128 else 2 if 46 < a < 134 else 1, rings=70)
    mouth = loft([(0.10, 0, 0.852, 0.084, 0.074, 2.6, 0.1), (-0.10, 0, 0.840, 0.070, 0.062, 2.6, 0)], ['dark'], rings=6)
    finish(cover), finish(mouth)
    modify(cover, 'BOOLEAN', object=mouth, operation='DIFFERENCE', solver='EXACT', material_mode='TRANSFER')
    bpy.data.objects.remove(mouth)
    fin = plate(rounded([(-0.55, 0.86), (-1.05, 0.895), (-1.80, 0.800), (-1.90, 0.50), (-1.60, 0.52)], 0.05), 'y', 0, 0.012, 'team')
    return part('engine_cover', cover, fin)


def floor():
    half = [(1.30, 0.10), (1.12, 0.26), (0.92, 0.56), (0.70, 0.70), (0.20, 0.745), (-0.70, 0.745), (-1.10, 0.700), (-1.30, 0.545), (-1.62, 0.50)]
    base = plate(rounded(half + [(x, -y) for x, y in reversed(half)], 0.05), 'z', 0.062, 0.022, 'carbon')
    plank = plate(rounded([(1.20, 0.15), (1.20, -0.15), (-1.55, -0.15), (-1.55, 0.15)], 0.05), 'z', 0.044, 0.016, 'dark')
    ramp_v, ramp_f, n = [], [], 14
    for i in range(n + 1):
        u = i / n
        for y in (-1, 1):
            for dz in (0, 0.014):
                ramp_v.append((-1.58 - 0.66 * u, y * (0.50 - 0.02 * u), 0.055 + 0.235 * u**1.5 + dz))
    for i in range(n):
        a, b = 4 * i, 4 * i + 4
        ramp_f += [(a, b, b + 2, a + 2), (a + 1, a + 3, b + 3, b + 1), (a, a + 1, b + 1, b), (a + 2, b + 2, b + 3, a + 3)]
    ramp_f += [(0, 2, 3, 1), (4 * n, 4 * n + 1, 4 * n + 3, 4 * n + 2)]
    bits = [base, plank, mesh(ramp_v, ramp_f, ['carbon'])]
    for y in (-0.485, -0.29, -0.11, 0.11, 0.29, 0.485):
        low = 0.12 if abs(y) > 0.4 else 0.19  # the outer two close the sides, the rest only divide the air
        bits.append(plate([(-1.55, 0.045), (-1.85, 0.055), (-2.24, low), (-2.24, 0.292), (-1.95, 0.165), (-1.75, 0.095)], 'y', y, 0.008, 'carbon', 0))
    for s in (1, -1):  # upright boards ahead of the sidepods and a raised floor edge
        for k, (x, y) in enumerate(((0.98, 0.40), (0.93, 0.50), (0.88, 0.60))):
            bits.append(plate(rounded([(x + 0.16, 0.07), (x + 0.10, 0.27 - 0.03 * k), (x - 0.20, 0.30 - 0.04 * k), (x - 0.24, 0.07)], 0.04), 'y', s * y, 0.009, 'team' if k == 2 else 'carbon'))
        bits.append(plate(rounded([(0.15, 0.07), (0.05, 0.12), (-0.95, 0.12), (-1.05, 0.07)], 0.03), 'y', s * 0.738, 0.009, 'team'))
    return part('floor', *bits)


def flap_part(name, degrees, right, left, *obs):
    """A flap that lies flatter on straights: it turns by `degrees` around the line from its right to its left end."""
    ob = part(name, *obs)
    ob['hinge'] = [*right, *(Vector(left) - Vector(right)).normalized(), degrees]  # read by the site, in Blender's axes
    return ob


def front_wing():
    # The outer half of the wing drops towards the middle, where it hangs from the nose.
    main = wing(sym([(0, 2.86, 0.135, 0.30, 2), (0.14, 2.86, 0.133, 0.30, 2), (0.30, 2.84, 0.112, 0.32, 3), (0.60, 2.79, 0.108, 0.31, 5), (0.86, 2.72, 0.118, 0.27, 6)]), ['carbon'])
    flap = wing([(0.13, 2.60, 0.165, 0.17, 12), (0.32, 2.575, 0.160, 0.20, 20), (0.60, 2.53, 0.165, 0.20, 24), (0.85, 2.475, 0.175, 0.17, 22)], ['team'], camber=0.07, thick=0.09)
    top = wing([(0.20, 2.45, 0.215, 0.11, 24), (0.34, 2.425, 0.238, 0.14, 34), (0.60, 2.375, 0.255, 0.14, 38), (0.845, 2.335, 0.247, 0.11, 34)], ['body'], camber=0.06, thick=0.09)
    # The two flaps on each side turn together around the front edge of the lower one.
    flap_part('front_flap_r', 22, (2.475, -0.85, 0.175), (2.60, -0.13, 0.165), mirror(flap), mirror(top))
    flap_part('front_flap_l', 22, (2.60, 0.13, 0.165), (2.475, 0.85, 0.175), flap, top)
    bits = [main]
    for s in (1, -1):
        bits += [
            plate(rounded([(2.78, 0.065), (2.72, 0.165), (2.46, 0.315), (2.20, 0.325), (2.17, 0.065)], 0.045), 'y', s * 0.868, 0.013, 'team'),
            plate(rounded([(2.70, 0.055), (2.20, 0.055), (2.20, 0.085), (2.70, 0.085)], 0.01), 'y', s * 0.895, 0.045, 'carbon'),
            plate([(2.76, 0.13), (2.60, 0.13), (2.56, 0.235), (2.69, 0.205)], 'y', s * 0.075, 0.012, 'carbon')]
    return part('front_wing', *bits)


def rear_wing():
    main = wing(sym([(0, -2.02, 0.812, 0.31, 7), (0.25, -2.02, 0.815, 0.31, 7), (0.485, -2.02, 0.835, 0.29, 7)]), ['carbon'], camber=0.11)
    flap = wing(sym([(0, -2.285, 0.885, 0.20, 32), (0.25, -2.285, 0.886, 0.20, 32), (0.485, -2.285, 0.896, 0.18, 30)]), ['team'], camber=0.07)
    # It turns around its rear edge, so the front edge lifts.
    flap_part('rear_flap', 28, (-2.455, -0.485, 0.991), (-2.455, 0.485, 0.991), flap)
    bits = [main]
    for s in (1, -1):
        bits.append(plate(rounded([(-1.95, 0.94), (-1.98, 0.74), (-2.10, 0.60), (-2.17, 0.47), (-2.34, 0.47), (-2.39, 0.62), (-2.48, 0.76), (-2.50, 1.000), (-2.22, 1.000)], 0.06), 'y', s * 0.492, 0.013, 'team'))
        bits.append(plate([(-2.05, 0.955), (-2.44, 0.985), (-2.44, 0.968), (-2.05, 0.938)], 'y', s * 0.500, 0.004, 'white', 0))
    for s in (1, -1):  # twin supports from the gearbox
        bits.append(tube([(-1.92, s * 0.045, 0.36), (-2.03, s * 0.07, 0.58), (-2.10, s * 0.085, 0.79)], 0.013, 'carbon'))
    # The crash structure behind the gearbox with the rain light on its end, and the motor that opens the flap.
    bits.append(loft([(-1.98, 0, 0.350, 0.048, 0.050, 3.5, 0), (-2.29, 0, 0.335, 0.034, 0.058, 3.5, 0)], ['carbon'], rings=4))
    bits += [box((-2.295, 0, 0.335), (0.034, 0.088, 0.142), 'dark', 0.008), *[box((-2.316, 0, 0.335 + dz), (0.012, 0.064, 0.030), 'light', 0.003) for dz in (-0.040, 0, 0.040)]]
    bits.append(box((-2.20, 0, 0.902), (0.17, 0.028, 0.040), 'carbon', 0.012))
    return part('rear_wing', *bits)


def power_unit():
    bits = [box((-0.98, 0, 0.30), (0.52, 0.30, 0.22), 'metal', 0.03), box((-1.52, 0, 0.30), (0.50, 0.20, 0.22), 'carbon', 0.04)]
    for s in (1, -1):  # two banks of three cylinders
        bits.append(tube([(-0.76, s * 0.115, 0.430), (-1.20, s * 0.115, 0.430)], 0.052, 'metal', smooth=False))
        for i in range(3):
            x = -0.82 - 0.16 * i
            bits += [cylinder((x, s * 0.05, 0.33), (x, s * 0.115, 0.430), 0.052, 'carbon'),
                     tube([(x, s * 0.150, 0.40), (x - 0.03, s * 0.205, 0.33), (x - 0.14, s * 0.185, 0.35), (-1.36, s * 0.07, 0.43)], 0.017, 'heat')]
    bits += [cylinder((-1.28, 0, 0.46), (-1.42, 0, 0.46), 0.070, 'metal'), cylinder((-1.40, 0, 0.46), (-2.12, 0, 0.385), 0.036, 'heat'), cylinder((-2.10, 0, 0.387), (-2.122, 0, 0.3848), 0.029, 'dark'), box((-0.98, 0, 0.49), (0.42, 0.11, 0.06), 'carbon', 0.02)]
    return part('power_unit', *bits)


def battery():
    bits = [box((-0.47, 0, 0.165), (0.34, 0.40, 0.13), 'battery', 0.02)]
    bits += [box((-0.47 + dx, 0, 0.234), (0.035, 0.36, 0.012), 'dark', 0.004) for dx in (-0.12, -0.04, 0.04, 0.12)]
    return part('battery', *bits)


def suspension():
    bits = []
    for s in (1, -1):
        for x, inner, ys, zi, zo in ((FRONT, 0.17, 0.12, (0.500, 0.365), (0.475, 0.235)), (REAR, 0.24, 0.06, (0.440, 0.235), (0.470, 0.225))):
            hub = 0.665 if x > 0 else 0.575
            for a, b in zip(zi, zo):
                for dx in (inner, -inner * 0.8):
                    bits.append(cylinder((x + dx, s * ys, a), (x, s * hub, b), 0.0115, 'carbon'))
            bits.append(cylinder((x + 0.05, s * ys, zi[0] if x < 0 else zi[1]), (x + 0.02, s * hub, zo[1] if x < 0 else zo[0]), 0.010, 'metal'))
            bits.append(cylinder((x - 0.12, s * ys, 0.44 if x > 0 else 0.33), (x - 0.10, s * hub, 0.36), 0.009, 'carbon'))
        for k in range(3):  # small wings on the inside of the rear wheels
            bits.append(plate(rounded([(-1.50, s * 0.566), (-1.86, s * 0.566), (-1.88, s * (0.500 + 0.012 * k)), (-1.62, s * (0.505 + 0.012 * k))], 0.03), 'z', 0.200 + 0.085 * k, 0.008, 'carbon', 0))
    return part('suspension', *bits)


def wheel(name, x, s, width, r=0.358):
    w = width / 2
    c = (x, s * (0.95 - w), r)
    o = s * w
    tyre = [(-w * 0.80, 0.232), (-w * 0.97, 0.262), (-w, 0.300), (-w * 0.955, 0.335), (-w * 0.84, 0.352), (-w * 0.5, r), (0, r), (w * 0.5, r), (w * 0.84, 0.352), (w * 0.955, 0.335), (w, 0.300), (w * 0.97, 0.262), (w * 0.80, 0.232)]
    bits = [lathe(tyre, c, ['rubber'])]
    # A plain band on the tyre wall, coloured by the site for soft, medium or hard. No maker's name.
    bits.append(lathe([(s * (w * 0.986 + 0.002), 0.281), (s * (w * 0.999 + 0.002), 0.297)], c, ['band']))
    bits.append(lathe([(-w * 0.80, 0.230), (-w * 0.72, 0.214), (w * 0.72, 0.214), (w * 0.80, 0.230)], c, ['metal']))
    bits.append(lathe([(o * d, rr) for d, rr in ((0.84, 0.237), (0.92, 0.224), (0.92, 0.208), (0.84, 0.203), (-0.72, 0.203), (-0.74, 0.0005))], c, ['team', 'carbon'], lambda k: 0 if k < 2 else 1))
    # Open spokes, so the brake disc behind them can be seen.
    bits.append(lathe([(o * d, rr) for d, rr in ((0.40, 0.058), (0.80, 0.050), (0.86, 0.040), (0.86, 0.0005))], c, ['body', 'metal'], lambda k: 1 if k > 1 else 0, 48))
    for k in range(10):
        verts, a = [], 2 * math.pi * k / 10
        for rr, d, turn, half in ((0.044, 0.78, 0, 0.013), (0.095, 0.77, 0.05, 0.010), (0.150, 0.80, 0.12, 0.010), (0.206, 0.86, 0.20, 0.017)):
            for side, depth in ((-1, 0), (1, 0), (1, -0.020), (-1, -0.020)):
                t = a + turn + side * half / rr
                verts.append((c[0] + rr * math.cos(t), c[1] + o * d + s * depth, c[2] + rr * math.sin(t)))
        bits.append(mesh(verts, [(4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + 4 + j) for i in range(3) for j in range(4)], ['body']))
    face = c[1] + s * w * 0.42
    bits.append(lathe([(o * 0.42, 0.090), (o * 0.42, 0.168), (o * 0.42 - s * 0.030, 0.168), (o * 0.42 - s * 0.030, 0.090), (o * 0.42, 0.090)], c, ['disc']))
    holes, faces = [], []
    for k in range(36):  # cooling holes in the disc, drawn as small dark marks
        t, rr = 2 * math.pi * k / 36, (0.112, 0.130, 0.148)[k % 3]
        holes += [(c[0] + rr * math.cos(t) + 0.0045 * math.cos(q), face + s * 0.0008, c[2] + rr * math.sin(t) + 0.0045 * math.sin(q)) for q in (math.pi * m / 3 for m in range(6))]
        faces.append(tuple(range(6 * k, 6 * k + 6)))
    bits.append(mesh(holes, faces, ['dark']))
    arc = [math.radians(d) for d in range(150, 211, 10)]  # the caliper holds the back of the disc
    bits.append(plate([(c[0] + 0.182 * math.cos(t), c[2] + 0.182 * math.sin(t)) for t in arc] + [(c[0] + 0.118 * math.cos(t), c[2] + 0.118 * math.sin(t)) for t in reversed(arc)], 'y', face - s * 0.012, 0.062, 'metal', 0.006))
    return part(name, *bits)


def build():
    nose(), monocoque(), driver(), halo(), sidepods(), engine_cover(), floor(), front_wing(), rear_wing(), power_unit(), battery(), suspension()
    for name, x, s, w in (('wheel_fl', FRONT, 1, 0.28), ('wheel_fr', FRONT, -1, 0.28), ('wheel_rl', REAR, 1, 0.375), ('wheel_rr', REAR, -1, 0.375)):
        wheel(name, x, s, w)


# How far each part moves in the exploded view. A flap moves with its wing.
EXPLODE = {
    'nose': (0.50, 0, 0.10), 'front_wing': (0.80, 0, -0.12), 'halo': (0.10, 0, 0.75), 'driver': (0.05, 0, 0.42), 'engine_cover': (-0.25, 0, 0.80),
    'floor': (0, 0, -0.55), 'rear_wing': (-0.80, 0, 0.30), 'power_unit': (-0.35, 0, 0.18), 'battery': (0.05, 0, 0.62), 'suspension': (0, 0, 0),
    'wheel_fl': (0.10, 0.55, 0), 'wheel_fr': (0.10, -0.55, 0), 'wheel_rl': (-0.10, 0.55, 0), 'wheel_rr': (-0.10, -0.55, 0), 'monocoque': (0.10, 0, 0.08), 'sidepods': (0, 0, 0),
}
EXPLODE |= {'front_flap_l': EXPLODE['front_wing'], 'front_flap_r': EXPLODE['front_wing'], 'rear_flap': EXPLODE['rear_wing']}


def number_panel():
    """A clear patch lying on the nose, with its own UVs: the site draws the driver's number on it."""
    w, h, n = 0.24, 0.24, 16
    verts = [(1.95 - h * (r / n - 0.5), w * (c / n - 0.5), 0.9) for r in range(n + 1) for c in range(n + 1)]
    faces = [(r * (n + 1) + c, r * (n + 1) + c + 1, (r + 1) * (n + 1) + c + 1, (r + 1) * (n + 1) + c) for r in range(n) for c in range(n)]
    me = bpy.data.meshes.new('number_panel')
    me.from_pydata(verts, [], faces)
    uv = me.uv_layers.new(name='UVMap')
    for lp in me.loops:
        x, y, _ = verts[lp.vertex_index]
        uv.data[lp.index].uv = (y / w + 0.5, (1.95 - x) / h + 0.5)
    me.materials.append(material('number', 'FFFFFF', 0.5))
    ob = bpy.data.objects.new('number_panel', me)
    scene.collection.objects.link(ob)
    modify(ob, 'SHRINKWRAP', target=PARTS['nose'], wrap_method='PROJECT', use_project_z=True, use_negative_direction=True, use_positive_direction=False, offset=0.003)
    ob['explode'] = EXPLODE['nose']
    return ob


def number_side():
    """The same for both sides of the engine cover. The left half of the drawing is the car's left side."""
    size, n, obs = 0.32, 16, []
    for s in (1, -1):
        verts = [(-0.70 - s * size * (c / n - 0.5), s * 0.5, 0.695 + size * (r / n - 0.5)) for r in range(n + 1) for c in range(n + 1)]
        ob = mesh(verts, [(r * (n + 1) + c, r * (n + 1) + c + 1, (r + 1) * (n + 1) + c + 1, (r + 1) * (n + 1) + c) for r in range(n) for c in range(n)], ['number_side'])
        uv = ob.data.uv_layers.new(name='UVMap')
        for lp in ob.data.loops:
            r, c = divmod(lp.vertex_index, n + 1)
            uv.data[lp.index].uv = ((c / n + (s < 0)) / 2, r / n)
        modify(ob, 'SHRINKWRAP', target=PARTS['engine_cover'], wrap_method='PROJECT', use_project_y=True, use_negative_direction=s > 0, use_positive_direction=s < 0)
        for v in ob.data.vertices:
            v.co.y += s * 0.003
        obs.append(ob)
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = obs[0].data.name = 'number_side'
    obs[0]['explode'] = EXPLODE['engine_cover']
    return obs[0]


def number(text):
    """A sample number for the pictures only. The site draws the real one on number_panel."""
    cu = bpy.data.curves.new('num', 'FONT')
    cu.body, cu.size, cu.align_x, cu.align_y = text, 0.27, 'CENTER', 'CENTER'
    font = opt('--font', '')
    if os.path.exists(font):
        cu.font = bpy.data.fonts.load(font)
    ob = bpy.data.objects.new('number', cu)
    scene.collection.objects.link(ob)
    ob.location, ob.rotation_euler = (1.95, 0, 0.9), (0, 0, math.pi / 2)
    activate(ob)
    bpy.ops.object.convert(target='MESH')
    ob = bpy.context.object
    ob.data.materials.clear()
    ob.data.materials.append(M['white'])
    bpy.ops.object.transform_apply(location=True, rotation=True)
    modify(ob, 'SUBSURF', levels=2, subdivision_type='SIMPLE')
    modify(ob, 'SHRINKWRAP', target=PARTS['nose'], wrap_method='PROJECT', use_project_z=True, use_negative_direction=True, use_positive_direction=False, offset=0.002)
    return ob


# ---------- pictures ----------
def studio():
    scene.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = 'GPU'
    except Exception as e:
        print('GPU not used:', e)
    scene.cycles.samples = int(opt('--samples', '64'))
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = srgb('3A424D')
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.001))
    ground = bpy.context.object
    ground.name = 'ground'
    ground.data.materials.append(material('ground', '15181D', 0.62))
    for loc, size, power in (((2.5, 4.5, 4.5), 4, 420), ((-3.5, -4.5, 4.0), 4, 330), ((0, 0, 6), 5, 260), ((-6, 2, 1.8), 2, 170), ((7, -1.5, 2.2), 2.5, 90)):
        li = bpy.data.lights.new('l', 'AREA')
        li.energy, li.size = power, size
        lo = bpy.data.objects.new('l', li)
        lo.location = loc
        lo.rotation_euler = (Vector((0, 0, 0.3)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(lo)
    return ground


def shoot(name, loc, target, lens):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    co = bpy.data.objects.new(name, cam)
    co.location = loc
    co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(co)
    scene.camera = co
    scene.render.filepath = os.path.join(OUT, f'{name}.png')
    bpy.ops.render.render(write_still=True)


build()
os.makedirs(OUT, exist_ok=True)
for name, ob in PARTS.items():
    d = [max(v.co[i] for v in ob.data.vertices) for i in range(3)], [min(v.co[i] for v in ob.data.vertices) for i in range(3)]
    print(f'PART {name:13} {len(ob.data.polygons):6} faces  x {d[1][0]:.2f}..{d[0][0]:.2f}  y {d[1][1]:.2f}..{d[0][1]:.2f}  z {d[1][2]:.2f}..{d[0][2]:.2f}')

if '--glb' in argv:
    panels = [number_panel(), number_side()]
    bpy.ops.object.select_all(action='DESELECT')
    for panel in panels:
        panel.select_set(True)
    for name, ob in PARTS.items():
        ob['explode'] = EXPLODE[name]  # read by the site, still in Blender's axes
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'car.glb'), export_format='GLB', use_selection=True, export_apply=True, export_extras=True)
    for panel in panels:
        bpy.data.objects.remove(panel)

if SHOTS != ['none']:
    num = number(opt('--number', '26'))
    ground = studio()
    VIEWS = {
        'front': ((6.6, 4.4, 2.2), (0.12, 0, 0.30), 47), 'side': ((0.15, 9.5, 1.0), (0.15, 0, 0.42), 54),
        'rear': ((-6.2, 4.2, 2.4), (0.0, 0, 0.32), 47), 'top': ((0.15, 0.001, 9.5), (0.15, 0, 0), 55), 'nose': ((4.4, 1.6, 1.15), (1.6, 0, 0.35), 50),
    }
    for s in SHOTS:
        if s in VIEWS:
            shoot(s, *VIEWS[s])
    if 'exploded' in SHOTS:
        ground.location.z = -0.75
        for n, d in EXPLODE.items():
            PARTS[n].location = d
        num.location = EXPLODE['nose']
        shoot('exploded', (6.6, 6.6, 3.7), (0.22, 0, 0.26), 46)
