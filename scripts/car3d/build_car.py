"""
Pit Wall's own open-wheel car, built in Blender from code. It is an original design: it follows the general layout
every current car shares (halo, flat floor, two-element wings) and copies no team's shape, paint, logo or number style.
The only words on it are our own, on the tyres.

  blender -b --factory-startup -P scripts/car3d/build_car.py -- <output folder>        (about 40 seconds)
  npx @gltf-transform/cli@4.5.1 meshopt <output folder>/car.glb src/assets/car.glb --level high
  cp <output folder>/car-shadow.jpg src/assets/

This file makes the shapes in full detail; finish_car.py then thins them for phones and stores the soft shading.
Metres; +X is the front of the car, +Y its left, Z up. Every part is one named object, so the site can move, tint and
label each one. Material "team" is the only one tinted per team.
"""
import functools
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
FRONT, REAR = 1.70, -1.70  # axles
SEG = 192  # points around a body section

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
    'team': material('team', 'E10600', 0.32, 0.15, 0.9),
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
for name in ('seam', 'slab', 'plank', 'mould', 'rim', 'machined', 'nut', 'caliper', 'brake', 'alloy', 'casing', 'cover', 'hose', 'cable', 'helmet', 'suit', 'shoulder', 'glove', 'belt', 'boot', 'piping'):
    M[name] = bpy.data.materials.new(name)  # finish_car.py folds these into the ones above or gives them their look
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


def plain_part(name, *obs):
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


def plain_spline(keys, t):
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


def wing(stations, mats, camber=0.09, thick=0.11, paint=None, n=18, steps=40):
    """An upside-down aerofoil through stations (y, leading edge x, z, chord, angle in degrees)."""
    prof = []
    for i in range(n + 1):
        u = 0.5 * (1 - math.cos(math.pi * i / n))
        t = 5 * thick * (0.2969 * math.sqrt(u) - 0.126 * u - 0.3516 * u**2 + 0.2843 * u**3 - 0.1036 * u**4)
        prof.append((u, t, -4 * camber * u * (1 - u)))
    ring = [(u, c + t) for u, t, c in prof] + [(u, c - t) for u, t, c in reversed(prof[1:-1])]
    stations = [spline(stations, i / steps) for i in range(steps + 1)]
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


def plain_rounded(points, r=0.05, n=6):
    """The outline with its corners rounded."""
    out = []
    for i, p in enumerate(points):
        p, a, b = Vector(p), Vector(points[i - 1]), Vector(points[(i + 1) % len(points)])
        d = min(r, (a - p).length / 2, (b - p).length / 2)
        s, e = p + (a - p).normalized() * d, p + (b - p).normalized() * d
        out += [tuple((1 - t)**2 * s + 2 * t * (1 - t) * p + t * t * e) for t in (k / n for k in range(n + 1))]
    return out


def plain_tube(points, radius, mat, flat=1.0, smooth=True, detail=(5, 12), ends=1.0):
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


def plain_lathe(profile, centre, mats, mat_of=None, n=96):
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


# ---------- first shapes: the bodies, the cockpit and the numbers ----------
def plain_nose():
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


def plain_monocoque():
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
    mirrors = []
    for s in (1, -1):
        mirrors += wing_mirror(s)
    return part('monocoque', tub, rim, rest, headrest(), *steering_wheel(), *cockpit(), *mirrors)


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


def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def plain_engine_cover():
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


def flap_part(name, degrees, right, left, *obs):
    """A flap that lies flatter on straights: it turns by `degrees` around the line from its right to its left end."""
    ob = part(name, *obs)
    ob['hinge'] = [*right, *(Vector(left) - Vector(right)).normalized(), degrees]  # read by the site, in Blender's axes
    return ob


def battery():
    bits = [box((-0.47, 0, 0.165), (0.34, 0.40, 0.13), 'battery', 0.02)]
    bits += [box((-0.47 + dx, 0, 0.234), (0.035, 0.36, 0.012), 'dark', 0.004) for dx in (-0.12, -0.04, 0.04, 0.12)]
    return part('battery', *bits)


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


def cubic(xs, ys):
    """A natural cubic through the points: its bend changes evenly, so a light glides over it."""
    n = len(xs); h = np.diff(xs); A, b = np.eye(n), np.zeros((n, ys.shape[1]))
    for i in range(1, n - 1):
        A[i, i - 1:i + 2] = h[i - 1], 2 * (h[i - 1] + h[i]), h[i]
        b[i] = 6 * ((ys[i + 1] - ys[i]) / h[i] - (ys[i] - ys[i - 1]) / h[i - 1])
    k = np.linalg.solve(A, b)

    def at(x):
        i = int(np.clip(np.searchsorted(xs, x) - 1, 0, n - 2)); a, c = xs[i + 1] - x, x - xs[i]
        return (k[i] * a**3 + k[i + 1] * c**3) / (6 * h[i]) + (ys[i] / h[i] - k[i] * h[i] / 6) * a + (ys[i + 1] / h[i] - k[i + 1] * h[i] / 6) * c
    return at


NOSE = [(2.80, 0, 0.205, 0.055, 0.022, 2.4, 0), (2.70, 0, 0.222, 0.092, 0.042, 2.6, 0), (2.45, 0, 0.275, 0.122, 0.070, 2.8, 0.05), (2.10, 0, 0.365, 0.150, 0.110, 3.0, 0.10), (1.80, 0, 0.440, 0.172, 0.145, 3.2, 0.15)]
TUB = [(1.555, 0, 0.478, 0.190, 0.168, 3.3, 0.18), (1.25, 0, 0.485, 0.225, 0.190, 3.2, 0.22), (0.95, 0, 0.445, 0.275, 0.245, 3.1, 0.28), (0.60, 0, 0.385, 0.320, 0.295, 3.2, 0.28),
       (0.20, 0, 0.375, 0.330, 0.305, 3.2, 0.25), (-0.15, 0, 0.370, 0.315, 0.300, 3.0, 0.20), (-0.45, 0, 0.350, 0.250, 0.265, 2.8, 0.10), (-0.78, 0, 0.310, 0.130, 0.190, 2.5, 0)]
CURVES = {}


def eased(keys, reach=0.05):
    """A line through the sections, with the small kinks at each section rubbed out over about `reach` metres."""
    x0, x1, n = keys[0][0], keys[-1][0], 1500
    reach = min(reach, abs(x1 - x0) / 14)
    line = np.array([plain_spline(keys, i / n)[1:] for i in range(n + 1)]); step = abs(x1 - x0) / n; pad = int(4 * reach / step)
    line = np.vstack([2 * line[0] - line[pad:0:-1], line, 2 * line[-1] - line[-2:-pad - 2:-1]])  # turned over at the ends, so they stay where they are
    k = np.exp(-0.5 * (np.arange(-pad, pad + 1) * step / reach) ** 2); k /= k.sum()
    line = np.stack([np.convolve(c, k, 'valid') for c in line.T], 1)

    def at(x):
        u = min(max((x - x0) / (x1 - x0), 0), 1) * n; i = min(int(u), n - 1)
        return line[i] + (line[i + 1] - line[i]) * (u - i)
    return at


def spline(keys, t):
    if len(keys[0]) != 7: return plain_spline(keys, t)
    first, x1 = keys[0][0], keys[-1][0]
    if first == 2.80: x1 = 1.5565  # the nose stops 1.5 mm before the survival cell, and both follow one line
    x, key = first + (x1 - first) * t, tuple(map(tuple, keys))
    if key not in CURVES: CURVES[key] = eased(NOSE + TUB if first in (2.80, 1.555) else keys, 0.05 if len(keys) > 5 else 0.015)
    return [x, *CURVES[key](x)]


def loft(keys, mats, paint=None, rings=60, y=0.0):
    """A closed body through key sections (x, yc, zc, half width, half height, roundness, undercut), nose to tail. `paint` picks a material from x and the angle."""
    rings *= 3
    ts = [r / rings for r in range(rings + 1)]
    nose = keys[0][0] == 2.80
    if nose: ts = [0.032 * (1 - math.cos(math.pi / 2 * i / 24)) for i in range(24)] + [0.032 + 0.968 * i / rings for i in range(rings + 1)]
    rings = len(ts) - 1
    verts, faces, fm = [], [], []
    for t in ts:
        x, yc, zc, hw, hh, n, cut = spline(keys, t)
        if nose and t < 0.032: hw, hh = (v * math.sqrt(max(0.004, 1 - (1 - t / 0.032) ** 2)) for v in (hw, hh))  # a rounded tip
        for k in range(SEG):
            a = 2 * math.pi * k / SEG; c, s = math.cos(a), math.sin(a)
            py, pz = math.copysign(abs(c) ** (2 / n), c) * hw, math.copysign(abs(s) ** (2 / n), s) * hh
            if pz < 0: q = -pz / hh; py *= 1 - cut * 1.07 * q * q / (q + 0.07)  # eased in, so there is no crease along the side
            verts.append((x, y + yc + py, zc + pz))
    x_of = [spline(keys, t)[0] for t in ts]
    for r in range(rings):
        for k in range(SEG):
            faces.append((r * SEG + k, r * SEG + (k + 1) % SEG, (r + 1) * SEG + (k + 1) % SEG, (r + 1) * SEG + k))
            fm.append(paint((x_of[r] + x_of[r + 1]) / 2, 360 * (k + 0.5) / SEG) if paint else 0)
    faces += [tuple(range(SEG)), tuple(rings * SEG + k for k in range(SEG))]; fm += [len(mats) - 1] * 2
    ob = mesh(verts, faces, mats, fm)
    PLACES[id(ob)] = x_of
    name = {(1.555, 8): 'monocoque', (0.04, 7): 'engine_cover'}.get((keys[0][0], len(keys)))
    if name: WAITING.extend(joints(ob, name))
    return ob


PLACES, WAITING = {}, []  # where each body's rings are, and pieces for the next part


def on_body(ob, x, a):
    """The point of a body at (x, angle), and which way is out."""
    x_of, vs = PLACES[id(ob)], ob.data.vertices
    r = min(range(len(x_of) - 1), key=lambda i: abs((x_of[i] + x_of[i + 1]) / 2 - x)); u = (x - x_of[r]) / (x_of[r + 1] - x_of[r]); f = a / 360 * SEG; k = int(f); v = f - k
    p = [vs[(r + i) * SEG + (k + j) % SEG].co for i in (0, 1) for j in (0, 1)]
    at = (p[0] * (1 - v) + p[1] * v) * (1 - u) + (p[2] * (1 - v) + p[3] * v) * u
    out = (p[2] - p[0]).cross(p[1] - p[0]).normalized()
    zc = sum((vs[r * SEG + i].co for i in range(0, SEG, 8)), Vector()) / (SEG / 8)
    return at, out if out.dot(at - zc) > 0 else -out


def tube(points, radius, mat, flat=1.0, smooth=True, detail=(5, 12), ends=1.0): return plain_tube(points, radius, mat, flat, smooth, (max(8, detail[0] * 2), detail[1] * 3 if smooth else 1), ends)
def rounded(points, r=0.05, n=6): return plain_rounded(points, r, n * 3)


# Panel joints. ('x', where, from angle, to angle) runs around a body, ('a', angle, from x, to x) along it.
JOINTS = {
    'monocoque': [('x', 1.42, 52, 128), ('x', 1.14, 52, 128), ('a', 52, 1.14, 1.42), ('a', 128, 1.14, 1.42)],
    'engine_cover': [('x', -0.20, 0, 360), ('x', -1.44, 0, 360), ('a', 8, -1.44, -0.20), ('a', 172, -1.44, -0.20)],
    'sidepods': [('x', 0.20, 14, 200), ('x', -1.06, 14, 200), ('a', 14, -1.06, 0.20)],
}


def joint(body, spots, wide=0.0056, high=0.0014):
    """A dark strip just above a body, where two panels meet: high enough that the thinned body never pokes through. `spots` are (x, angle) on the body."""
    pts, verts = [on_body(body, x, a) for x, a in spots], []
    for i, (at, out) in enumerate(pts):
        way = (pts[min(i + 1, len(pts) - 1)][0] - pts[max(i - 1, 0)][0]).normalized(); side = way.cross(out).normalized() * wide / 2
        verts += [at + side + out * high, at - side + out * high]
    return mesh(verts, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pts) - 1)], ['seam'])


def joints(body, name):
    out = []
    for kind, at, a, b in JOINTS[name]:
        n = int(abs(b - a) / 2) if kind == 'x' else 40; line = [a + (b - a) * i / n for i in range(n + 1)]
        out.append(joint(body, [(at, t % 360) for t in line] if kind == 'x' else [(t, at) for t in line]))
    return out


def part(name, *obs):
    global WAITING
    obs, WAITING = [*obs, *WAITING], []
    return plain_part(name, *obs)


# ---------- halo and sidepods ----------
def halo():
    side = [(0.80, 0.150, 0.893), (0.58, 0.245, 0.893), (0.28, 0.285, 0.870), (0.02, 0.280, 0.800), (-0.16, 0.262, 0.690), (-0.29, 0.235, 0.555)]
    hoop = tube([(x, -y, z) for x, y, z in reversed(side)] + [(0.885, 0, 0.884)] + side, 0.026, 'carbon')  # in one piece, so there is no corner at the front
    pillar = tube([(0.884, 0, 0.880), (0.955, 0, 0.800), (1.040, 0, 0.660)], 0.021, 'carbon', detail=(8, 12))
    collar = tube([(0.900, 0, 0.868), (0.918, 0, 0.846)], 0.0235, 'carbon', detail=(8, 6), ends=0.92)
    return part('halo', hoop, pillar, collar)


def gill(pod, x, y, wide, long=0.046, high=0.012):
    """A cooling slot: the skin rises towards the back over a dark opening, and closes at both ends."""
    tree = BVHTree.FromPolygons([v.co for v in pod.data.vertices], [p.vertices for p in pod.data.polygons])

    def sheet(x0, x1, lift, mat, nx=12, ny=72, inset=0.0):
        vs = []
        for i in range(nx + 1):
            for k in range(ny + 1):
                u, v = i / nx, k / ny
                px, py = x0 + (x1 - x0) * u + 0.030 * (v - 0.5) ** 2, y - inset + (v * (wide - 2 * inset)) - 0.05 + 2 * inset
                ends = smooth(0, 0.34, v) * smooth(1, 0.66, v)
                hit = tree.ray_cast(Vector((px, py, 1.2)), Vector((0, 0, -1)))[0]
                vs.append((px, py, (hit.z if hit else 0.5) + lift(u, ends)))
        w = ny + 1
        return mesh(vs, [(i * w + k, i * w + k + 1, (i + 1) * w + k + 1, (i + 1) * w + k) for i in range(nx) for k in range(ny)], [mat])
    blade = sheet(x, x - long, lambda u, e: -0.0020 + (high + 0.0020) * u * u * (3 - 2 * u) * e, 'team', ny=120)  # its edges start just under the skin, so it grows out of it
    modify(blade, 'SOLIDIFY', thickness=0.0014, offset=1)
    return [blade, sheet(x - long * 0.30, x - long * 1.05, lambda u, e: 0.0009 * smooth(0.10, 0.26, e) - 0.0006, 'dark', ny=120)]


def sidepods():
    keys = [(0.52, 0.505, 0.496, 0.185, 0.088, 4.2, 0), (0.40, 0.510, 0.468, 0.208, 0.128, 3.8, 0), (0.10, 0.505, 0.385, 0.228, 0.225, 3.3, 0), (-0.40, 0.470, 0.335, 0.240, 0.250, 3.0, 0),
            (-0.90, 0.390, 0.285, 0.222, 0.210, 2.8, 0), (-1.35, 0.275, 0.235, 0.165, 0.150, 2.6, 0), (-1.66, 0.190, 0.205, 0.095, 0.095, 2.5, 0)]

    def shape(ob):
        for v in ob.data.vertices:
            x, y, z = v.co; _, yc, zc, hw, hh, *_ = spline(keys, max(0, min(1, (0.52 - x) / 2.18)))
            below = max(0, min(1, (zc + 0.12 * hh - z) / (1.12 * hh))); below = below * below * (1.9 - 0.9 * below)  # eased in: no crease where the scoop starts
            scoop = 0.66 * smooth(0.50, 0.12, x) * smooth(-1.50, -0.45, x) + 0.10; front = smooth(0.05, 0.50, x)
            v.co.x = x + front * (0.050 * (z - zc) / hh - 0.060 * (y - yc) / hw)
            v.co.y = yc - hw + (y - yc + hw) * (1 - scoop * below)
        return ob
    pod = shape(loft(keys, ['team', 'body', 'white', 'carbon'], lambda x, a: 1 if a > 180 or a < 22 else 2 if a < 28 else 0, rings=70))
    lines = joints(pod, 'sidepods')
    finish(pod)
    mouth = finish(shape(loft([(0.60, 0.505, 0.496, 0.170, 0.072, 4.2, 0), (0.50, 0.505, 0.496, 0.168, 0.070, 4.2, 0), (0.20, 0.480, 0.470, 0.130, 0.060, 3.2, 0)], ['dark'], rings=10)))
    modify(pod, 'BOOLEAN', object=mouth, operation='DIFFERENCE', solver='EXACT', material_mode='TRANSFER')
    bpy.data.objects.remove(mouth)
    gills = [o for k in range(5) for o in gill(pod, -0.50 - 0.085 * k, 0.405 - 0.018 * k, 0.185 - 0.012 * k)]
    bits = [pod, *gills, *lines]
    return part('sidepods', *bits, *[mirror(o) for o in bits])


# ---------- tyres ----------
FONT = bpy.data.fonts.load(HERE + '/../../public/fonts/barlow-condensed-latin-800.woff2')


@functools.cache
def tyre_shape(w):
    """Half a tyre from the middle of the tread to the rim, as (offset, radius) at even steps: a slightly rounded tread, a soft shoulder and a wall that bulges a little."""
    pts = [(0, 0.3580), (w - 0.060, 0.3570), (w - 0.036, 0.3532), (w - 0.016, 0.3425), (w - 0.0045, 0.3260), (w - 0.0002, 0.3050), (w - 0.0010, 0.2840), (w - 0.0062, 0.2640), (w - 0.0140, 0.2500), (w - 0.0190, 0.2420), (w - 0.0260, 0.2330)]
    p = np.array(pts); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))]); f = cubic(s, p)
    return [tuple(f(t)) for t in np.linspace(0, s[-1], 120)]


@functools.cache
def wall_table(w): return np.array([p for p in tyre_shape(w) if p[1] < 0.352][::-1]).T


def wall(w, r):
    """How far out the tyre wall is at a radius."""
    out, radius = wall_table(w)
    return float(np.interp(r, radius, out))


def lathe(profile, centre, mats, mat_of=None, n=96):
    """A round piece around the wheel axle; the tyre and its colour band take the shape from `tyre_shape`."""
    if mats == ['rubber']:
        half = tyre_shape(max(o for o, _ in profile)); profile = [(-o, r) for o, r in reversed(half)] + half[1:]
    elif mats == ['band']:
        s = 1 if profile[0][0] > 0 else -1; w = 0.14 if abs(profile[0][0]) < 0.16 else 0.1875
        profile = [(s * (wall(w, r) + d), r) for r, d in [(0.2796, -0.0020), *[(0.2800 + 0.0175 * i / 2, 0.0016) for i in range(3)], (0.2979, -0.0020)]]  # clear of the thinned tyre below it
    return plain_lathe(profile, centre, mats, mat_of, {'rubber': 320, 'band': 128}.get(mats[0], 192))


def lettering(text, size, r0, turn, s, w, c, high=0.0009, wide=1.0):
    """Raised letters that follow the tyre wall, read from outside with their tops towards the tread."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body, cu.font, cu.size, cu.align_x, cu.extrude, cu.resolution_u, cu.space_character = text, FONT, size, 'CENTER', 0.5, 5, wide
    ob = bpy.data.objects.new('o', cu); scene.collection.objects.link(ob); activate(ob); bpy.ops.object.convert(target='MESH'); ob = bpy.context.view_layer.objects.active
    bm = bmesh.new(); bm.from_mesh(ob.data)
    for k in range(1, 8): bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, size * 0.72 * k / 8, 0), plane_no=(0, 1, 0))
    for v in bm.verts:
        u, up, z = v.co; r = r0 + up; a = math.radians(turn) + s * u / (r0 + size * 0.35)
        v.co = (c[0] + r * math.cos(a), c[1] + s * (wall(w, r) + (high if z > 0 else -0.0015)), c[2] + r * math.sin(a))
    bm.to_mesh(ob.data); bm.free(); ob.data.materials.clear(); ob.data.materials.append(M['mould'])
    return ob


# ---------- more ways to make a shape ----------
def small(keys, mat, rings=8, seg=48):
    """A small body: `loft` with fewer points."""
    global SEG
    was, SEG = SEG, seg
    try: return loft(keys, [mat], rings=rings)
    finally: SEG = was


def sweep(points, radii, mat, seg=20, steps=48, closed=True):
    """A smooth pipe whose thickness may change along the way."""
    p = np.array(points, float); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    line, thick = cubic(s, p) if len(p) > 2 else (lambda t: p[0] + (p[1] - p[0]) * t / s[-1]), np.broadcast_to(radii, len(p))
    ts = np.linspace(0, s[-1], steps + 1); at = [Vector(line(t)) for t in ts]; verts, up = [], None
    for i, c in enumerate(at):
        way = (at[min(i + 1, steps)] - at[max(i - 1, 0)]).normalized()
        up = (up - way * up.dot(way)).normalized() if up else way.orthogonal().normalized()
        out, r = way.cross(up), float(np.interp(ts[i], s, thick)); verts += [c + (up * math.cos(a) + out * math.sin(a)) * r for a in (2 * math.pi * k / seg for k in range(seg))]
    return mesh(verts, [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(steps) for k in range(seg)] + ([tuple(range(seg)), tuple(steps * seg + k for k in range(seg))] if closed else []), [mat])


def strut(p1, p2, chord, thick, mat, seg=28):
    """An arm with a flattened, wing-like section, its wide way along the car."""
    a, b = Vector(p1), Vector(p2); way = (b - a).normalized(); along = (Vector((1, 0, 0)) - way * way.x).normalized(); over = way.cross(along); verts = []
    for c in (a, b): verts += [c + along * (chord / 2 * math.cos(t)) + over * (thick / 2 * math.sin(t) * (1 + 0.35 * math.cos(t))) for t in (2 * math.pi * k / seg for k in range(seg))]
    return mesh(verts, [(k, (k + 1) % seg, seg + (k + 1) % seg, seg + k) for k in range(seg)] + [tuple(range(seg)), tuple(range(seg, 2 * seg))], [mat])


def blade(outline, at, thick, mat, inset=0.014, edge=0.0011):
    """An upright panel that thins out towards its edge."""
    pts = [Vector(p) for p in outline]; n = len(pts); turn = 1 if sum(a.x * b.y - b.x * a.y for a, b in zip(pts, pts[1:] + pts[:1])) > 0 else -1; inward = []
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n] - p).normalized() + (p - pts[i - 1]).normalized(); t.normalize(); inward.append(Vector((-t.y, t.x)) * turn)
    rings = [(d, side * h) for side in (1, -1) for d, h in ((0, edge), (inset, thick / 2), (inset + 0.003, thick / 2))]
    verts = [(*(p + q * d)[:1], at + h, (p + q * d).y) for d, h in rings for p, q in zip(pts, inward)]
    quads = [(a * n + k, a * n + (k + 1) % n, b * n + (k + 1) % n, b * n + k) for a, b in ((0, 1), (1, 2), (3, 4), (4, 5), (0, 3)) for k in range(n)]
    ob = mesh(verts, quads + [tuple(2 * n + k for k in range(n)), tuple(5 * n + k for k in range(n))], [mat])
    # Cut the big flat faces into a grid: one long triangle leaves a thin line across the paint.
    bm = bmesh.new(); bm.from_mesh(ob.data); flat = bm.faces.layers.int.new('flat')
    for f in bm.faces: f[flat] = len(f.verts) == n
    for axis in ((1, 0, 0), (0, 0, 1)):
        d = [Vector(axis).dot(v.co) for v in bm.verts]
        for t in np.arange(min(d) + 0.021, max(d), 0.030):
            faces = [f for f in bm.faces if f[flat]]; bmesh.ops.bisect_plane(bm, geom=list({v for f in faces for v in f.verts}) + list({e for f in faces for e in f.edges}) + faces, plane_co=Vector(axis) * float(t), plane_no=axis)
    bm.faces.layers.int.remove(flat); bm.to_mesh(ob.data); bm.free()
    return ob


def lathe_x(at, profile, mats, paint=None, seg=48):
    """A round piece that points along the car, from (place, radius) pairs."""
    n = len(profile); verts = [(at[0] + x, at[1] + r * math.cos(t), at[2] + r * math.sin(t)) for x, r in profile for t in (2 * math.pi * k / seg for k in range(seg))]
    ob = mesh(verts, [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(n - 1) for k in range(seg)], mats)
    if paint: ob.data.polygons.foreach_set('material_index', [paint(i) for i in range(n - 1) for _ in range(seg)])
    return ob


def turned(ob, at, degrees, axis='X'):
    """A piece made around the middle of the car, turned and put in its place."""
    ob.data.transform(Matrix.Translation(at) @ Matrix.Rotation(math.radians(degrees), 4, axis)); ob.data.update()
    return ob


def bolts(points, out, r=0.0045, high=0.004, mat='machined'):
    """Six-sided bolt heads on washers."""
    obs, out = [], Vector(out).normalized(); q = out.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for p in points:
        v = [Vector((k * math.cos(math.pi * i / 3), k * math.sin(math.pi * i / 3), z)) for k, z in ((r, 0), (r, high), (r * 0.86, high * 1.2)) for i in range(6)]
        obs.append(turned_to(mesh(v, [(a * 6 + i, a * 6 + (i + 1) % 6, a * 6 + 6 + (i + 1) % 6, a * 6 + 6 + i) for a in (0, 1) for i in range(6)] + [tuple(range(12, 18))], [mat]), p, q))
    return obs


def turned_to(ob, at, q):
    ob.data.transform(Matrix.Translation(at) @ q); ob.data.update()
    return ob


# ---------- mirrors, small parts and suspension ----------
def headrest():
    """The padding round the driver's head, with rounded ends."""
    end = [((0.5460, 0.1822, 0.6590), 0.004), ((0.5440, 0.1822, 0.6594), 0.015), ((0.5360, 0.1822, 0.6610), 0.0255), ((0.5200, 0.1820, 0.6640), 0.030)]
    way = end + [((0.32, 0.180, 0.684), 0.030), ((0.165, 0.125, 0.700), 0.030), ((0.125, 0, 0.706), 0.030), ((0.165, -0.125, 0.700), 0.030), ((0.32, -0.180, 0.684), 0.030)] + [((x, -y, z), r) for (x, y, z), r in end[::-1]]
    return sweep([p for p, _ in way], [r for _, r in way], 'pad', 40, 260)


def wing_mirror(s):
    """A smooth pod with the glass set into its back, on two thin stays."""
    pod = loft([(0.934, s * 0.490, 0.716, 0.030, 0.006, 2.2, 0), (0.929, s * 0.490, 0.716, 0.052, 0.014, 2.6, 0), (0.915, s * 0.490, 0.716, 0.068, 0.021, 3.2, 0), (0.895, s * 0.490, 0.715, 0.0745, 0.0245, 3.6, 0), (0.876, s * 0.490, 0.715, 0.0750, 0.0250, 3.8, 0)], ['body', 'team', 'carbon'], lambda x, a: 1 if 25 < a < 155 else 0, rings=8)
    return [pod, strut((0.900, s * 0.225, 0.640), (0.905, s * 0.432, 0.712), 0.030, 0.0060, 'carbon'), strut((0.868, s * 0.235, 0.612), (0.888, s * 0.452, 0.698), 0.016, 0.0050, 'carbon')]


def camera_pod(x, y, z, k=1.0, mat='carbon'):
    """A small camera housing with a dark lens."""
    return [small([(x + 0.045 * k, y, z, 0.007 * k, 0.007 * k, 2.2, 0), (x + 0.036 * k, y, z, 0.013 * k, 0.012 * k, 2.6, 0), (x, y, z, 0.017 * k, 0.015 * k, 3, 0), (x - 0.050 * k, y, z, 0.014 * k, 0.011 * k, 2.6, 0), (x - 0.075 * k, y, z, 0.004 * k, 0.003 * k, 2.2, 0)], mat),
            small([(x + 0.0465 * k, y, z, 0.0048 * k, 0.0048 * k, 2, 0), (x + 0.040 * k, y, z, 0.0048 * k, 0.0048 * k, 2, 0)], 'glass', rings=2, seg=32)]


def nose():
    for s in (1, -1): WAITING.extend([*camera_pod(2.13, s * 0.186, 0.372, 0.85), strut((2.12, s * 0.140, 0.368), (2.12, s * 0.180, 0.372), 0.034, 0.005, 'carbon')])
    return plain_nose()


def monocoque():
    # An air speed tube ahead of the driver and two aerials.
    WAITING.extend([strut((1.315, 0, 0.660), (1.320, 0, 0.722), 0.020, 0.0045, 'carbon'), sweep([(1.300, 0, 0.722), (1.345, 0, 0.7225), (1.372, 0, 0.7225)], [0.0036, 0.0036, 0.0022], 'machined', 16, 10)])
    for y in (0.055, -0.055): WAITING.append(strut((1.085, y, 0.670), (1.070, y, 0.712), 0.020, 0.0030, 'dark'))
    return plain_monocoque()


def engine_cover():
    # The camera housing above the driver's head, on its own stalk.
    WAITING.extend([strut((-0.030, 0, 0.930), (-0.030, 0, 0.985), 0.046, 0.013, 'carbon'), *camera_pod(-0.022, 0.050, 0.990, 0.9, 'dark'), *camera_pod(-0.022, -0.050, 0.990, 0.9, 'dark'),
                    loft([(0.022, 0, 0.990, 0.060, 0.006, 2.4, 0), (0.008, 0, 0.990, 0.069, 0.014, 3, 0), (-0.045, 0, 0.990, 0.069, 0.016, 3, 0), (-0.095, 0, 0.990, 0.056, 0.005, 2.4, 0)], ['casing'], rings=6)])
    for x in (-0.36, -0.44): WAITING.append(strut((x, 0, 0.930), (x - 0.018, 0, 0.985), 0.022, 0.0030, 'dark'))
    return plain_engine_cover()


def suspension():
    bits = []
    for s in (1, -1):
        for x, inner, ys, zi, zo in ((FRONT, 0.17, 0.12, (0.500, 0.365), (0.475, 0.235)), (REAR, 0.24, 0.06, (0.440, 0.235), (0.470, 0.225))):
            hub, k = (0.665, 1) if x > 0 else (0.575, 1.15)
            for a, b in zip(zi, zo):
                for dx in (inner, -inner * 0.8): bits.append(strut((x + dx, s * ys, a), (x + dx * 0.10, s * hub, b), 0.034 * k, 0.0115 * k, 'carbon'))
            bits.append(sweep([(x + 0.05, s * ys, zi[0] if x < 0 else zi[1]), (x + 0.02, s * hub, zo[1] if x < 0 else zo[0])], 0.0095, 'machined', 20, 2))
            bits.append(strut((x - 0.12, s * ys, 0.44 if x > 0 else 0.33), (x - 0.10, s * hub, 0.36), 0.026, 0.0095, 'carbon'))
            # The upright the arms end on, the duct that feeds the brake, and the brake line clipped to an arm.
            bits.append(plate(rounded([(x + 0.055, zo[0] + 0.030), (x + 0.040, zo[1] - 0.030), (x - 0.040, zo[1] - 0.030), (x - 0.115, 0.345), (x - 0.115, 0.375), (x - 0.045, zo[0] + 0.030)], 0.02), 'y', s * (hub + 0.001), 0.022, 'casing', 0.005))
            y = s * (hub - 0.048)
            bits += [small([(x + 0.158, y, 0.380, 0.026, 0.050, 4, 0), (x + 0.100, y, 0.376, 0.029, 0.054, 4, 0), (x + 0.020, y + s * 0.018, 0.365, 0.030, 0.060, 3.4, 0), (x - 0.050, y + s * 0.030, 0.358, 0.020, 0.050, 3, 0)], 'carbon', 10, 64),
                     small([(x + 0.1590, y, 0.380, 0.0215, 0.0455, 4, 0), (x + 0.120, y, 0.378, 0.0215, 0.0455, 4, 0)], 'dark', 2, 64)]
            a, b = Vector((x - inner * 0.8, s * ys, zi[0])), Vector((x - inner * 0.08, s * hub, zo[0])); up = Vector((0.006, 0, 0.0085))
            bits.append(sweep([a.lerp(b, t) + up for t in (0.02, 0.35, 0.7, 0.96)], 0.0026, 'hose', 12, 20))
            bits += [box(a.lerp(b, t) + up * 0.7, (0.014, 0.007, 0.010), 'dark', 0.001) for t in (0.2, 0.5, 0.8)]
        for k in range(3):
            bits.append(plate(rounded([(-1.50, s * 0.566), (-1.86, s * 0.566), (-1.88, s * (0.500 + 0.012 * k)), (-1.62, s * (0.505 + 0.012 * k))], 0.03), 'z', 0.200 + 0.085 * k, 0.005, 'carbon', 0.0015))
    return part('suspension', *bits)


# ---------- wings: thin plates, brackets in the gaps, and the motor that turns the flap ----------
def front_wing():
    main = wing(sym([(0, 2.86, 0.135, 0.30, 2), (0.14, 2.86, 0.133, 0.30, 2), (0.30, 2.84, 0.112, 0.32, 3), (0.60, 2.79, 0.108, 0.31, 5), (0.86, 2.72, 0.118, 0.27, 6)]), ['carbon'])
    flap = wing([(0.13, 2.60, 0.165, 0.17, 12), (0.32, 2.575, 0.160, 0.20, 20), (0.60, 2.53, 0.165, 0.20, 24), (0.85, 2.475, 0.175, 0.17, 22)], ['team'], camber=0.07, thick=0.08, n=12, steps=20)
    top = wing([(0.20, 2.45, 0.215, 0.11, 24), (0.34, 2.425, 0.238, 0.14, 34), (0.60, 2.375, 0.255, 0.14, 38), (0.845, 2.335, 0.247, 0.11, 34)], ['body'], camber=0.06, thick=0.08)
    flap_part('front_flap_r', 22, (2.475, -0.85, 0.175), (2.60, -0.13, 0.165), mirror(flap), mirror(top))
    flap_part('front_flap_l', 22, (2.60, 0.13, 0.165), (2.475, 0.85, 0.175), flap, top)
    bits = [main]
    for s in (1, -1):
        def fin(u, v): t, o = (u + 1) / 2, (v + 1) / 2; return (2.64 - 0.27 * t - 0.035 * o * (1 - t), s * (0.872 + 0.036 * o * math.sin(math.pi * (0.15 + 0.75 * t))), 0.150 + 0.055 * t**1.6 + 0.010 * o * o)
        bits += [blade(rounded([(2.78, 0.065), (2.72, 0.165), (2.46, 0.315), (2.20, 0.325), (2.17, 0.065)], 0.045), s * 0.868, 0.011, 'team'),
                 modify(plate(rounded([(2.735, s * 0.862), (2.66, s * 0.913), (2.21, s * 0.917), (2.195, s * 0.862)], 0.02), 'z', 0.0660, 0.0045, 'carbon', 0), 'BEVEL', width=0.0012, segments=2, limit_method='ANGLE'),
                 plate(rounded([(2.52, 0.0660), (2.20, 0.0660), (2.20, 0.0875), (2.30, 0.0875)], 0.012), 'y', s * 0.9145, 0.0035, 'carbon', 0.001),
                 patch(fin, 'body', 60, 8),
                 plate(rounded([(2.76, 0.13), (2.60, 0.13), (2.56, 0.235), (2.69, 0.205)], 0.01), 'y', s * 0.075, 0.009, 'carbon', 0.003),
                 *bolts([(2.70, s * 0.8745, 0.095), (2.30, s * 0.8745, 0.095), (2.26, s * 0.8745, 0.290)], (0, s, 0), 0.0045, 0.002)]
        for y, x in ((0.36, 2.555), (0.63, 2.505)): bits.append(plate(rounded([(x + 0.075, 0.105), (x - 0.045, 0.115), (x - 0.030, 0.178), (x + 0.020, 0.172)], 0.008), 'y', s * y, 0.0030, 'machined', 0.0008))
    return part('front_wing', *bits)


def rear_wing():
    main = wing(sym([(0, -2.02, 0.812, 0.31, 7), (0.25, -2.02, 0.815, 0.31, 7), (0.485, -2.02, 0.835, 0.29, 7)]), ['carbon'], camber=0.11)
    flap = wing(sym([(0, -2.285, 0.885, 0.20, 32), (0.25, -2.285, 0.886, 0.20, 32), (0.485, -2.285, 0.896, 0.18, 30)]), ['team'], camber=0.07, thick=0.095, n=14, steps=24)
    flap_part('rear_flap', 28, (-2.455, -0.485, 0.991), (-2.455, 0.485, 0.991), flap)
    bits = [main]
    for s in (1, -1):
        bits += [blade(rounded([(-1.95, 0.94), (-1.98, 0.74), (-2.10, 0.60), (-2.17, 0.47), (-2.34, 0.47), (-2.39, 0.62), (-2.48, 0.76), (-2.50, 1.000), (-2.22, 1.000)], 0.06), s * 0.492, 0.011, 'team'),
                 plate([(-2.05, 0.955), (-2.44, 0.985), (-2.44, 0.968), (-2.05, 0.938)], 'y', s * 0.4975, 0.003, 'white', 0),
                 plate(rounded([(-2.476, 0.780), (-2.489, 0.780), (-2.502, 0.975), (-2.489, 0.975)], 0.004), 'y', s * 0.4955, 0.018, 'carbon', 0.001),  # a small lip down its back edge
                 cylinder((-2.455, s * 0.484, 0.991), (-2.455, s * 0.5015, 0.991), 0.0105, 'machined', (12, 1)), *bolts([(-2.455, s * 0.5015, 0.991)], (0, s, 0), 0.0050, 0.0025, 'dark'),
                 *bolts([(-2.025, s * 0.4975, 0.800), (-2.430, s * 0.4975, 0.812), (-2.255, s * 0.4975, 0.492)], (0, s, 0), 0.0045, 0.002)]
        bits.append(strut((-1.920, s * 0.047, 0.36), (-2.030, s * 0.070, 0.60), 0.052, 0.013, 'carbon')); bits.append(strut((-2.030, s * 0.070, 0.60), (-2.105, s * 0.085, 0.822), 0.052, 0.013, 'carbon'))
        for y in (0.165, 0.330): bits.append(plate(rounded([(-2.200, 0.838), (-2.325, 0.846), (-2.338, 0.898), (-2.300, 0.888), (-2.240, 0.862)], 0.006), 'y', s * y, 0.0030, 'machined', 0.0008))
    bits.append(loft([(-1.98, 0, 0.350, 0.048, 0.050, 3.5, 0), (-2.29, 0, 0.335, 0.034, 0.058, 3.5, 0)], ['carbon'], rings=4))
    bits += [box((-2.295, 0, 0.335), (0.034, 0.088, 0.142), 'dark', 0.008), *[box((-2.316, 0, 0.335 + dz), (0.012, 0.064, 0.030), 'light', 0.003) for dz in (-0.040, 0, 0.040)]]
    # The motor that turns the flap: a smooth pod with a short arm.
    bits += [small([(-2.105, 0, 0.900, 0.003, 0.004, 2, 0), (-2.125, 0, 0.900, 0.011, 0.014, 2.3, 0), (-2.175, 0, 0.900, 0.016, 0.021, 2.6, 0), (-2.240, 0, 0.900, 0.014, 0.019, 2.6, 0), (-2.285, 0, 0.898, 0.006, 0.009, 2.2, 0)], 'carbon', 10),
             plate(rounded([(-2.140, 0.892), (-2.230, 0.892), (-2.245, 0.835), (-2.125, 0.830)], 0.01), 'y', 0, 0.010, 'carbon', 0.003), sweep([(-2.235, 0, 0.905), (-2.292, 0, 0.914)], 0.0045, 'machined', 16, 2)]
    return part('rear_wing', *bits)


# ---------- the floor ----------
ease = lambda t: (lambda u: u * u * (3 - 2 * u))(min(1, max(0, t)))
SLOTS = (0.560, 0.390)  # two cuts in the edge, 11 cm long, each with a small vane


def lifted(x, y):
    """How far the front edge of the floor rises. The narrow tray in the middle and the outer edge stay low."""
    y = abs(y); ahead = (x - 1.12) * 0.7236 + (y - 0.26) * 0.6908  # metres in front of the slanting front edge
    return 0.045 * ease(1 + ahead / 0.30) * ease((y - 0.15) / 0.13) * ease((0.585 - y) / 0.14)


def climb(x): return 0.055 + 0.235 * max(0, (-1.58 - x) / 0.66) ** 1.5  # the underside of the ramp at the back


def slab():
    """The main panel: thin at its edge, thicker inside, with cuts in the edge."""
    half = rounded([(1.30, 0.10), (1.12, 0.26), (0.92, 0.56), (0.70, 0.70), (0.20, 0.745), (-0.70, 0.745), (-1.10, 0.700), (-1.30, 0.545), (-1.62, 0.50), (-1.62, 0), (1.30, 0)], 0.05)
    line = sorted((p[0], p[1]) for p in half if p[1] > 0.04); lx, ly = [p[0] for p in line], [p[1] for p in line]
    wide = lambda x: float(np.interp(x, lx, ly)) - 0.017 * max(ease(min(a - x, x - a + 0.110) / 0.012) for a in SLOTS)
    xs = sorted([*np.linspace(1.2995, -1.6195, 45), *(a - d for a in SLOTS for d in (0, 0.002, 0.004, 0.006, 0.008, 0.010, 0.012, 0.098, 0.100, 0.102, 0.104, 0.106, 0.108, 0.110))], reverse=True)
    across = [math.sin(math.pi / 2 * v) for v in np.linspace(-1, 1, 13)]; verts = []
    for x in xs:
        w = wide(x); top = lambda y: 0.073 + lifted(x, y)
        under = lambda y: top(y) - 0.0045 - 0.0170 * ease(min(w - abs(y), 1.30 - x) / 0.07)
        verts += [(x, v * (w - 0.0012), top(v * w)) for v in across] + [(x, w, top(w) - 0.0012), (x, w, top(w) - 0.0036)]
        verts += [(x, -v * (w - 0.0012), under(v * (w - 0.0012))) for v in across] + [(x, -w, top(w) - 0.0036), (x, -w, top(w) - 0.0012)]
    n = 2 * len(across) + 4; m = len(xs)
    return mesh(verts, [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(m - 1) for k in range(n)] + [tuple(range(n)), tuple((m - 1) * n + k for k in range(n))], ['slab']), wide


def floor():
    body, wide = slab()
    bits = [body, plate(rounded([(1.20, 0.15), (1.20, -0.15), (-1.55, -0.15), (-1.55, 0.15)], 0.05), 'z', 0.044, 0.016, 'plank', 0.002)]
    for x0, x1 in ((1.165, 1.075), (0.30, 0.21), (-1.40, -1.50)):  # bright rubbing plates let into the plank
        bits += [plate(rounded([(x0, 0.125), (x0, -0.125), (x1, -0.125), (x1, 0.125)], 0.012), 'z', 0.0440, 0.0172, 'machined', 0.001)]
    bits += [cylinder((x, y, 0.0357), (x, y, 0.0400), 0.0075, 'dark', (8, 1)) for x in (0.95, 0.70, 0.45, -0.95, -1.20) for y in (-0.105, 0.105)]
    # The ramp at the back, its dividers, and a small lip along its end.
    bits.append(mesh([(x, y, climb(x) + dz) for x in np.linspace(-1.58, -2.2385, 57) for dz, turn in ((0.014, 1), (0.007, -1)) for y in (turn * (0.50 - 0.02 * (-1.58 - x) / 0.66) * v for v in np.linspace(-1, 1, 13))],
                     [(i * 26 + k, i * 26 + (k + 1) % 26, (i + 1) * 26 + (k + 1) % 26, (i + 1) * 26 + k) for i in range(56) for k in range(26)] + [tuple(range(26)), tuple(56 * 26 + k for k in range(26))], ['carbon']))
    bits.append(plate(rounded([(-2.2405, -0.478), (-2.2355, -0.478), (-2.2355, 0.478), (-2.2405, 0.478)], 0.001), 'z', 0.3065, 0.017, 'carbon', 0.0008))
    for y in (-0.485, -0.29, -0.11, 0.11, 0.29, 0.485):
        low = 0.12 if abs(y) > 0.4 else 0.19; end = [(-2.2385 + 0.035 * (1 - math.cos(a)), low + 0.035 * (1 - math.sin(a))) for a in np.linspace(math.pi / 2, 0, 7)]
        bits.append(blade([(-1.56, 0.047), (-1.70, 0.049), (-1.85, 0.056), *[(x, z) for x, z in end], *[(x, climb(x) + 0.010) for x in np.linspace(-2.2385, -1.60, 26)]], y, 0.0055, 'carbon', 0.007))
    for s in (1, -1):
        for k, (x, y) in enumerate(((0.98, 0.40), (0.93, 0.50), (0.88, 0.60))):  # upright boards, held together by two thin stays
            bits.append(blade(rounded([(x + 0.16, 0.07), (x + 0.10, 0.27 - 0.03 * k), (x - 0.20, 0.30 - 0.04 * k), (x - 0.24, 0.07)], 0.04), s * y, 0.0085, 'team' if k == 2 else 'carbon', 0.012))
        bits += [strut((0.985, s * 0.40, 0.185), (0.935, s * 0.60, 0.165), 0.020, 0.0045, 'machined'), strut((0.800, s * 0.40, 0.235), (0.750, s * 0.60, 0.195), 0.020, 0.0045, 'machined')]
        # The raised strip along the edge, with a capping rod and brackets behind it.
        bits += [plate(rounded([(0.15, 0.07), (0.05, 0.12), (-0.95, 0.12), (-1.05, 0.07)], 0.03), 'y', s * 0.738, 0.009, 'team', 0.002), sweep([(0.030, s * 0.738, 0.1205), (-0.450, s * 0.738, 0.1205), (-0.930, s * 0.738, 0.1205)], 0.0036, 'carbon', 14, 30)]
        for x in (0.02, -0.17, -0.36, -0.55, -0.74, -0.93): bits += [box((x, s * 0.7275, 0.0830), (0.016, 0.013, 0.020), 'machined', 0.002), *bolts([(x, s * 0.7280, 0.0930)], (0, 0, 1), 0.0038, 0.0025, 'dark')]
        for a in SLOTS:  # a small vane on the solid floor along each cut
            def vane(u, v, a=a): t, o = (u + 1) / 2, (v + 1) / 2; x = a - 0.013 - 0.084 * t; return (x, s * (wide(x) - 0.0035 + 0.007 * o * o * t), 0.0725 + lifted(x, 0.70) + 0.024 * o * (1 - 0.7 * (1 - t) ** 2))
            bits.append(patch(vane, 'carbon', 20, 6))
        for q in (0, 1):  # two vanes ahead of the rear tyre
            def guard(u, v, q=q): t, o = (u + 1) / 2, (v + 1) / 2; return (-1.085 - 0.170 * t + 0.03 * q, s * (0.662 - 0.050 * q - 0.118 * t ** 1.5), 0.0725 + 0.062 * o * (1 - 0.7 * (1 - t) ** 2))
            bits.append(patch(guard, 'carbon', 30, 6))
        for x, inner, outer, z in ((-0.880, 0.560, 0.712, 0.262), (-1.050, 0.515, 0.690, 0.252)):  # thin stays that hold the edge up
            bits += [strut((x + 0.02, s * inner, z), (x, s * outer, 0.0790), 0.0130, 0.0042, 'machined'), box((x, s * outer, 0.0760), (0.030, 0.012, 0.007), 'machined', 0.0015), *bolts([(x + d, s * outer, 0.0790) for d in (-0.010, 0.010)], (0, 0, 1), 0.0034, 0.0022, 'dark')]
    return part('floor', *bits)


# ---------- wheels ----------
def bar(keys, wide_way, s, w, c, mat, seg=20, steps=26, n=2.8):
    """A spoke: a rounded bar through (radius, metres in from the outer wall, half width, half depth, angle)."""
    k = np.array(keys, float); f, verts = cubic(k[:, 0], k[:, 1:]), []
    for r in np.linspace(k[0, 0], k[-1, 0], steps + 1):
        d, hw, hd, turn = f(r); a = wide_way + turn
        for t in (2 * math.pi * q / seg for q in range(seg)):
            u, o = math.copysign(abs(math.cos(t)) ** (2 / n), math.cos(t)) * hw, math.copysign(abs(math.sin(t)) ** (2 / n), math.sin(t)) * hd
            verts.append((c[0] + r * math.cos(a) - u * math.sin(a), c[1] + s * (w - d + o), c[2] + r * math.sin(a) + u * math.cos(a)))
    return mesh(verts, [(i * seg + q, i * seg + (q + 1) % seg, (i + 1) * seg + (q + 1) % seg, (i + 1) * seg + q) for i in range(steps) for q in range(seg)] + [tuple(range(seg)), tuple(steps * seg + q for q in range(seg))], [mat])


def wheel_bits(s, w, c):
    o = lambda d: s * (w - d)  # d metres in from the outer wall of the tyre
    on = lambda r, d, deg: Vector((c[0] + r * math.cos(math.radians(deg)), c[1] + o(d), c[2] + r * math.sin(math.radians(deg))))
    bits = [lathe([(w, 0.300), (-w, 0.300)], c, ['rubber']), lathe([(s * w, 0.281), (s * w, 0.297)], c, ['band']), lathe([(-w * 0.80, 0.230), (-w * 0.72, 0.214), (w * 0.72, 0.214), (w * 0.80, 0.230)], c, ['rim'])]
    # The rim: a rolled lip, a thin bright edge, a step for the tyre and a deep barrel closed at the back.
    lip = [(0.0290, 0.2345), (0.0215, 0.2362), (0.0165, 0.2356), (0.0140, 0.2332), (0.0140, 0.2306), (0.0160, 0.2288), (0.0205, 0.2272), (0.0215, 0.2236), (0.0275, 0.2216), (0.0310, 0.2166), (0.0400, 0.2100), (0.0620, 0.2060)]
    bits.append(lathe([(o(d), r) for d, r in lip], c, ['rim', 'machined'], lambda k: 1 if k in (3, 4) else 0))
    bits.append(lathe([(o(0.0620), 0.2060), *[(s * w * q, r) for q, r in ((-0.72, 0.203), (-0.80, 0.192), (-0.80, 0.128), (-0.70, 0.112), (-0.70, 0.064), (-0.82, 0.056), (-0.82, 0.0005))]], c, ['casing']))
    for k in range(7):  # seven spokes that each split in two
        a = 2 * math.pi * k / 7 + math.pi / 2
        for q in (-1, 1): bits.append(bar([(0.036, 0.0640, 0.0135, 0.0170, q * 0.020), (0.070, 0.0580, 0.0085, 0.0135, 0.020 + q * 0.022), (0.105, 0.0540, 0.0074, 0.0118, 0.050 + q * 0.048), (0.140, 0.0510, 0.0066, 0.0104, 0.085 + q * 0.094),
                                              (0.175, 0.0460, 0.0064, 0.0098, 0.120 + q * 0.148), (0.2060, 0.0390, 0.0100, 0.0108, 0.148 + q * 0.188), (0.2200, 0.0370, 0.0185, 0.0118, 0.158 + q * 0.198)], a, s, w, c, 'rim', 28, 48))
    # The middle: a cone, drive pegs, and one big nut with six slots around a hollow axle with its locking pin.
    bits.append(lathe([(o(d), r) for d, r in ((0.080, 0.060), (0.056, 0.0590), (0.0465, 0.0560), (0.0445, 0.0520), (0.0500, 0.0450), (0.0540, 0.0400), (0.0540, 0.0005))], c, ['rim']))
    bits += [cylinder(on(0.0505, 0.052, 36 + 72 * k), on(0.0505, 0.0425, 36 + 72 * k), 0.0036, 'machined', (6, 1)) for k in range(5)]
    bits.append(lathe([(o(d), r) for d, r in ((0.0545, 0.0372), (0.0350, 0.0372), (0.0325, 0.0350), (0.0325, 0.0272), (0.0345, 0.0252), (0.0540, 0.0245))], c, ['nut']))
    for k in range(6):
        a = math.pi * k / 3 + 0.3; bits.append(bar([(0.0268, 0.0300, 0.0052, 0.0036, 0), (0.0310, 0.0296, 0.0056, 0.0040, 0), (0.0366, 0.0310, 0.0060, 0.0036, 0)], a, s, w, c, 'nut', 16, 6, 5))
    bits.append(lathe([(o(d), r) for d, r in ((0.0540, 0.0200), (0.0300, 0.0200), (0.0285, 0.0185), (0.0285, 0.0130), (0.0305, 0.0115), (0.0480, 0.0110), (0.0480, 0.0005))], c, ['machined', 'dark'], lambda k: 1 if k > 3 else 0))
    bits += [cylinder(on(0.0125, 0.0335, 20), on(0.0125, 0.0335, 200), 0.0024, 'nut', (4, 1)), cylinder(on(0.2105, 0.0480, 64), on(0.2105, 0.0240, 64), 0.0042, 'machined', (6, 1)), cylinder(on(0.2105, 0.0250, 64), on(0.2105, 0.0205, 64), 0.0050, 'dark', (6, 1))]
    # The brake: a drilled carbon disc on a bright bell, with a caliper round its back.
    face = s * w * 0.42; f, y = c[1] + face, lambda d: face - s * d
    bits.append(lathe([(y(d), r) for d, r in ((0, 0.092), (0, 0.166), (0.002, 0.168), (0.030, 0.168), (0.032, 0.166), (0.032, 0.092), (0, 0.092))], c, ['brake']))
    bits.append(lathe([(y(d), r) for d, r in ((0.004, 0.100), (-0.0030, 0.098), (-0.0030, 0.088), (0.012, 0.080), (0.022, 0.062), (0.022, 0.050))], c, ['machined']))
    bits += bolts([Vector((c[0] + 0.0935 * math.cos(a), f + s * 0.0030, c[2] + 0.0935 * math.sin(a))) for a in (2 * math.pi * k / 12 for k in range(12))], (0, s, 0), 0.0036, 0.0030, 'nut')
    holes, faces = [], []
    for k in range(72):
        t, rr, m = 2 * math.pi * k / 72, (0.108, 0.120, 0.132, 0.144, 0.156, 0.126)[k % 6], 12; b0 = len(holes)
        holes += [(c[0] + rr * math.cos(t) + 0.0026 * math.cos(q), f + s * 0.0006, c[2] + rr * math.sin(t) + 0.0026 * math.sin(q)) for q in (2 * math.pi * i / m for i in range(m))]; faces.append(tuple(range(b0, b0 + m)))
    bits.append(mesh(holes, faces, ['dark']))
    arc = [math.radians(d) for d in range(148, 213, 4)]; ring = lambda r, q: [(c[0] + r * math.cos(t), c[2] + r * math.sin(t)) for t in q]
    bits.append(plate(ring(0.186, arc) + ring(0.116, arc[::-1]), 'y', f - s * 0.012, 0.064, 'caliper', 0.007))
    for t in (156, 180, 204):
        a = math.radians(t); at = Vector((c[0] + 0.149 * math.cos(a), f + s * 0.019, c[2] + 0.149 * math.sin(a))); bits.append(cylinder(at, at + Vector((0, s * 0.0045, 0)), 0.0125, 'caliper', (10, 1)))
        bits += bolts([Vector((c[0] + 0.178 * math.cos(a + q), f + s * 0.0195, c[2] + 0.178 * math.sin(a + q))) for q in (-0.10, 0.10)], (0, s, 0), 0.0034, 0.003)
    return bits


@functools.cache
# ---------- the driver ----------
def cloth(ob, size, bends=(), hem=9):
    """Creases in a race suit: deepest where a limb bends, none under the cuff. bends and hem are places along the car."""
    from mathutils import noise
    me = ob.data; out = [v.normal.copy() for v in me.vertices]
    for v, n in zip(me.vertices, out):
        q = v.co; near = max([math.exp(-((q.x - b) / 0.055) ** 2) for b in bends] or [0])
        crease = 1 - abs(noise.noise(Vector((q.x * 34 + q.y * 9, q.y * 15, q.z * 15)))) * 2.2; soft = noise.noise(q * 13)
        v.co = q + n * size * min(1, max(0, (hem - q.x) / 0.03)) * ((0.25 + 0.75 * near) * max(0, crease) ** 2 * 1.5 + 0.8 * soft)
    me.update()
    return ob


def seam(ob, line, side, r):
    """Piping sewn along the outside of a sleeve or leg, following its creases."""
    from mathutils.bvhtree import BVHTree
    tree, f = BVHTree.FromPolygons([v.co for v in ob.data.vertices], [p.vertices for p in ob.data.polygons]), cubic(np.linspace(0, 1, len(line)), np.array(line, float))
    hits = [tree.ray_cast(Vector(f(t)) + Vector((0, side * 0.1, 0)), Vector((0, -side, 0)))[0] for t in np.linspace(0.04, 0.96, 36)]
    return sweep([h + Vector((0, side * 0.0006, 0)) for h in hits if h], r, 'piping', 10, 110)


def on_shell(points, mat, k, nu, nv, solid=0.002):
    """A piece lying on the helmet; its corners remember their place on it, for the painted picture."""
    az, el = points; grid = [(az(2 * i / nu - 1, 2 * j / nv - 1), el(2 * i / nu - 1, 2 * j / nv - 1)) for i in range(nu + 1) for j in range(nv + 1)]; w = nv + 1
    faces = [(i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1) for i in range(nu) for j in range(nv)]
    ob = mesh([head(a, e, k) for a, e in grid], faces, [mat])
    return modify(ob, 'SOLIDIFY', thickness=solid, offset=0) if solid else ob


def driver():
    n, r = 180, 110
    verts = [head(360 * i / n, -88 + 176 * k / r) for k in range(r + 1) for i in range(n)]
    shell = mesh(verts, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(r) for i in range(n)] + [tuple(range(n)), tuple(r * n + i for i in range(n))], ['helmet'])
    curve = lambda u: (1 - abs(u) ** 5) ** (1 / 3)
    eye = lambda a, e: (lambda u, v: a * u, lambda u, v: 8 + e * v * curve(u))
    bits = [shell, on_shell(eye(85, 22), 'dark', 1.008, 72, 12), on_shell(eye(81, 18), 'glass', 1.024, 96, 24), on_shell((lambda u, v: 74 * u, lambda u, v: 22.0 + 3.2 * v * (1 - abs(u) ** 9)), 'helmet', 1.034, 72, 4, 0)]
    for s in (1, -1):  # visor hinges, chin vents, and scoops on the crown
        a, b = Vector(head(s * 83, 8, 1.0)), Vector(head(s * 83, 8, 1.055)); bits += [cylinder(a, b, 0.0125, 'dark', (12, 1)), *bolts([b], b - a, 0.0050, 0.0015)]
        for k in range(3): bits.append(on_shell((lambda u, v, k=k: s * (15 + 13 * k) + 4.6 * u, lambda u, v, k=k: -33 + 1.4 * k + 2.6 * v * curve(u) + 1.2 * u * s), 'dark', 1.006, 14, 4))
        bits.append(on_shell((lambda u, v: s * 24 + 7 * u, lambda u, v: 56 + 2.0 * v * curve(u)), 'dark', 1.010, 14, 4)); bits.append(on_shell((lambda u, v: s * 24 + 9 * u, lambda u, v: 60 + 2.2 * v * curve(u)), 'carbon', 1.028, 14, 4, 0.004))
        bits.append(small([(p[0] + dx, p[1], p[2], q, q, 2, 0) for p in [head(s * 118, -28, 1.0)] for dx, q in ((0.012, 0.010), (0, 0.011), (-0.012, 0.010))], 'machined', 3, 28))
    chest = [(0.52, 0, 0.490, 0.090, 0.045, 2.6, 0), (0.45, 0, 0.515, 0.160, 0.082, 2.6, 0), (0.35, 0, 0.525, 0.198, 0.100, 2.6, 0), (0.25, 0, 0.530, 0.192, 0.098, 2.6, 0), (0.195, 0, 0.530, 0.150, 0.080, 2.6, 0), (0.176, 0, 0.530, 0.105, 0.056, 2.5, 0), (0.169, 0, 0.530, 0.035, 0.018, 2.3, 0)]
    bits.append(cloth(finish(loft(chest, ['suit'], rings=26)), 0.0022, (0.40, 0.24)))

    def belt(s):
        def point(u, v):
            t = (u + 1) / 2; y = s * (0.088 - 0.060 * t) + 0.019 * v; x, _, zc, hw, hh, m, _ = spline(chest, (0.52 - (0.182 + 0.323 * t)) / 0.351)
            return (x, y, zc + hh * (1 - min(1, abs(y) / hw) ** m) ** (1 / m) + 0.0055)
        return patch(point, 'belt', 40, 4)
    bits += [cylinder((0.500, 0, 0.532), (0.516, 0, 0.541), 0.025, 'machined', (12, 1)), cylinder((0.515, 0, 0.5405), (0.519, 0, 0.543), 0.013, 'nut', (12, 1))]
    fine = dict(detail=(9, 26))
    for s in (1, -1):
        arm = [(0.29, s * 0.138, 0.556), (0.37, s * 0.165, 0.575), (0.54, s * 0.172, 0.560), (0.655, s * 0.140, 0.600)]; leg = [(0.42, s * 0.085, 0.485), (0.72, s * 0.105, 0.520), (0.95, s * 0.085, 0.475), (1.16, s * 0.070, 0.440)]
        sleeve, trouser = cloth(finish(tube(arm, 0.034, 'suit', **fine)), 0.0011, (0.53,), 0.618), cloth(finish(tube(leg, 0.050, 'suit', **fine)), 0.0013, (0.46, 0.72), 1.108)
        bits += [belt(s), sleeve, trouser, seam(sleeve, arm, s, 0.0026), seam(trouser, leg, s, 0.0030),
                 cloth(finish(small([(0.405, s * 0.150, 0.590, 0.020, 0.010, 2.4, 0), (0.370, s * 0.150, 0.594, 0.040, 0.030, 2.4, 0), (0.300, s * 0.145, 0.598, 0.044, 0.032, 2.4, 0), (0.255, s * 0.138, 0.596, 0.024, 0.014, 2.4, 0)], 'shoulder', 5, 48)), 0.0012),
                 sweep([(0.627, s * 0.1480, 0.5905), (0.641, s * 0.1440, 0.5952), (0.650, s * 0.1414, 0.5983), (0.658, s * 0.1392, 0.6010), (0.664, s * 0.1376, 0.6031), (0.667, s * 0.1367, 0.6041)], [0.0360, 0.0378, 0.0376, 0.0360, 0.0320, 0.0240], 'shoulder', 40, 16), sweep([(1.120, s * 0.0729, 0.4467), (1.140, s * 0.0714, 0.4434), (1.160, s * 0.0700, 0.4400), (1.175, s * 0.0690, 0.4376)], [0.0510, 0.0532, 0.0520, 0.0380], 'shoulder', 32, 8),
                 tube([(0.24, s * 0.075, 0.632), (0.35, s * 0.080, 0.630), (0.47, s * 0.055, 0.590)], 0.012, 'carbon'),
                 cloth(finish(tube([(1.12, s * 0.070, 0.440), (1.20, s * 0.070, 0.445), (1.23, s * 0.070, 0.530)], 0.040, 'boot', detail=(9, 14))), 0.0010), tube([(1.226, s * 0.070, 0.420), (1.256, s * 0.070, 0.452), (1.262, s * 0.070, 0.538)], 0.014, 'dark', detail=(6, 10)),
                 *[tube([(1.158 + 0.012 * k, s * 0.050, 0.4835 + 0.008 * k), (1.160 + 0.012 * k, s * 0.070, 0.4895 + 0.008 * k), (1.158 + 0.012 * k, s * 0.090, 0.4835 + 0.008 * k)], 0.0022, 'suit', detail=(4, 6)) for k in range(4)]]
        glove = [tube([(-0.085, s * 0.134, 0.052), (-0.045, s * 0.140, 0.030), (0.000, s * 0.146, 0.016), (0.026, s * 0.143, 0.011), (0.040, s * 0.138, 0.006)], 0.0215, 'glove', detail=(8, 14), ends=0.45), tube([(-0.040, s * 0.142, 0.030), (-0.010, s * 0.127, 0.031), (0.008, s * 0.110, 0.027), (0.015, s * 0.102, 0.024)], 0.0105, 'glove', detail=(7, 10), ends=0.45)]
        for k in range(4):
            x = 0.031 - 0.0185 * k; glove.append(tube([(x, s * (0.127 + 0.0235 * math.cos(a)), 0.0235 * math.sin(a)) for a in map(math.radians, (50, 0, -60, -120, -180, -215, -240))], 0.0098, 'glove', detail=(6, 5), ends=0.45))
        glove.append(tube([(-0.066, s * 0.1368, 0.0405), (-0.052, s * 0.1390, 0.0335)], 0.0212, 'dark', smooth=False, detail=(9, 3)))  # the wrist strap
        bits += on_wheel(glove)
    bits.append(sweep([(0.466, 0.079, 0.6165), (0.460, 0.080, 0.618), (0.33, 0.092, 0.642), (0.235, 0.055, 0.662), (0.215, 0, 0.668), (0.235, -0.055, 0.662), (0.33, -0.092, 0.642), (0.460, -0.080, 0.618), (0.466, -0.079, 0.6165)], [0.007, 0.014, 0.015, 0.015, 0.015, 0.015, 0.015, 0.014, 0.007], 'carbon', 24, 120))
    bits.append(sweep([(0.450, -0.060, 0.660), (0.462, -0.100, 0.625), (0.420, -0.135, 0.600), (0.300, -0.150, 0.610)], 0.0035, 'hose', 12, 40))  # the drinks and radio line

    def stripe(u, v):  # over the helmet, in the team's colour
        t, y = math.radians(98 + 58 * u), 0.021 * v * (1 - 0.35 * u); c = math.sqrt(1 - (y / 0.108) ** 2)
        return (0.36 + 1.016 * 0.135 * c * math.cos(t), y, 0.735 + 1.016 * 0.128 * c * math.sin(t))
    return part('driver', *bits, patch(stripe, 'team', 40, 6))


# ---------- inside: simplified drawings, because the real parts are not public ----------
def power_unit():
    bits = [small([(-0.720, 0, 0.275, 0.120, 0.080, 4, 0), (-0.760, 0, 0.275, 0.138, 0.088, 4, 0), (-1.200, 0, 0.278, 0.132, 0.090, 4, 0), (-1.245, 0, 0.280, 0.112, 0.090, 4, 0)], 'alloy', 14, 72)]
    bits += [small([(x + 0.007, 0, 0.276, 0.143, 0.093, 4, 0), (x - 0.007, 0, 0.276, 0.143, 0.093, 4, 0)], 'alloy', 2, 72) for x in (-0.80, -0.98, -1.16)]
    bits.append(small([(-0.735, 0, 0.198, 0.080, 0.016, 5, 0), (-1.215, 0, 0.198, 0.080, 0.016, 5, 0)], 'casing', 4, 64))  # the sump
    for s in (1, -1):  # two banks of three cylinders, leaning outwards
        lean = lambda ob: turned(ob, (-0.98, s * 0.030, 0.300), -s * 42)
        bits += [lean(box((0, 0, 0.105), (0.440, 0.108, 0.080), 'alloy', 0.010)), lean(box((0, 0, 0.158), (0.450, 0.104, 0.034), 'cover', 0.013)), lean(box((0, 0, 0.1395), (0.462, 0.118, 0.007), 'machined', 0.002))]
        bits += [lean(box((x, 0, 0.176), (0.012, 0.076, 0.006), 'cover', 0.0025)) for x in (-0.19, -0.115, -0.04, 0.04, 0.115, 0.19)]
        bits += [lean(b) for y in (-0.052, 0.052) for b in bolts([(x, y, 0.143) for x in (-0.215, -0.13, -0.045, 0.045, 0.13, 0.215)], (0, 0, 1), 0.0050, 0.005)]
        for i in range(3):
            x = -0.83 - 0.150 * i
            bits += [lean(sweep([(x + 0.98, 0, 0.170), (x + 0.98, 0, 0.192)], [0.014, 0.011], 'dark', 24, 3)), sweep([(x, s * 0.034, 0.490), (x, s * 0.060, 0.478), (x, s * 0.082, 0.445), (x, s * 0.086, 0.415)], [0.019, 0.018, 0.017, 0.018], 'alloy', 24, 20)]
            bits += [sweep([(x, s * 0.146, 0.348), (x - 0.004, s * 0.178, 0.338), (x - 0.030, s * 0.197, 0.305), (x - 0.080 - 0.02 * (2 - i), s * 0.196, 0.292 - 0.012 * (1 - i)), (-1.255, s * 0.178, 0.318 + 0.012 * (i - 1)), (-1.300, s * 0.150, 0.345)], 0.0158, 'heat', 20, 60),
                     turned(box((0, 0, 0), (0.046, 0.040, 0.007), 'machined', 0.002), (x, s * 0.148, 0.3475), s * 72)]
        bits += [sweep([(-1.285, s * 0.160, 0.335), (-1.320, s * 0.125, 0.372), (-1.340, s * 0.075, 0.425), (-1.352, s * 0.045, 0.448)], [0.027, 0.026, 0.024, 0.022], 'heat', 24, 36), sweep([(-1.290, s * 0.157, 0.339), (-1.300, s * 0.150, 0.347)], 0.0300, 'machined', 24, 2)]
        bits += [small([(-0.735, s * 0.105, 0.500, 0.020, 0.022, 2.4, 0), (-0.750, s * 0.105, 0.500, 0.026, 0.028, 2.4, 0), (-0.850, s * 0.105, 0.500, 0.026, 0.028, 2.4, 0), (-0.865, s * 0.105, 0.500, 0.020, 0.022, 2.4, 0)], 'casing', 6, 36)]
        bits += [sweep([(-0.74, s * 0.10, 0.330), (-0.77, s * 0.150, 0.420), (-0.95, s * 0.165, 0.440), (-1.18, s * 0.140, 0.420), (-1.26, s * 0.080, 0.400)], 0.0075, 'hose', 14, 50)]
    bits += [small([(-0.735, 0, 0.500, 0.050, 0.018, 3, 0), (-0.765, 0, 0.503, 0.070, 0.026, 3, 0), (-1.110, 0, 0.500, 0.066, 0.026, 3, 0), (-1.170, 0, 0.494, 0.040, 0.020, 2.6, 0)], 'carbon', 14, 72), *[small([(x + 0.005, 0, 0.502, 0.0725, 0.0285, 3, 0), (x - 0.005, 0, 0.502, 0.0725, 0.0285, 3, 0)], 'carbon', 2, 72) for x in (-0.86, -0.98, -1.08)]]
    # The turbo: a spiral housing for the exhaust, one for the fresh air, and the shaft between them.
    spiral = lambda x, r0, r1, size, mat, k=1: sweep([(x, k * (r0 + (r1 - r0) * t) * math.sin(6.0 * t), 0.460 + (r0 + (r1 - r0) * t) * math.cos(6.0 * t)) for t in np.linspace(0, 1, 16)], np.linspace(size * 0.45, size, 16), mat, 22, 90)
    bits += [spiral(-1.375, 0.034, 0.047, 0.021, 'heat'), spiral(-1.285, 0.032, 0.044, 0.019, 'machined', -1), small([(-1.270, 0, 0.460, 0.022, 0.022, 2, 0), (-1.300, 0, 0.460, 0.038, 0.038, 2, 0), (-1.330, 0, 0.460, 0.026, 0.026, 2, 0), (-1.360, 0, 0.460, 0.040, 0.040, 2, 0), (-1.400, 0, 0.460, 0.037, 0.037, 2, 0)], 'casing', 16, 48)]
    bits += [sweep([(-1.395, 0, 0.460), (-1.560, 0, 0.452), (-1.780, 0, 0.433), (-1.960, 0, 0.432), (-2.124, 0, 0.441)], [0.036, 0.035, 0.034, 0.034, 0.035], 'heat', 40, 80, False), lathe_x((-2.124, 0, 0.441), [(0, 0.0350), (-0.0015, 0.0342), (-0.0015, 0.0328), (0, 0.0320), (0.055, 0.0305), (0.055, 0.0005)], ['heat', 'dark'], lambda k: 1 if k > 3 else 0), *[sweep([(x, 0, z), (x - 0.010, 0, z - 0.0006)], 0.0385, 'machined', 40, 1) for x, z in ((-1.470, 0.4575), (-1.720, 0.438))]]
    # The gearbox: a tapering case with ribs and a bolted flange.
    case = [(-1.250, 0, 0.300, 0.122, 0.106, 4, 0), (-1.420, 0, 0.306, 0.098, 0.105, 4, 0), (-1.700, 0, 0.318, 0.070, 0.086, 3.8, 0), (-1.960, 0, 0.338, 0.050, 0.058, 3.6, 0)]; box_at = lambda x, grow: (x, *[a + b for a, b in zip(spline(case, (x + 1.250) / -0.710)[1:], (0, 0, grow, grow, 0, 0))])
    bits += [small(case, 'casing', 24, 72), *[small([box_at(x + 0.0045, 0.005), box_at(x - 0.0045, 0.005)], 'casing', 2, 72) for x in (-1.36, -1.44, -1.52, -1.60, -1.68, -1.76, -1.84)], small([box_at(-1.252, 0.014), box_at(-1.266, 0.014)], 'machined', 2, 72)]
    bits += bolts([(-1.267, 0.128 * math.copysign(abs(math.cos(a)) ** 0.5, math.cos(a)), 0.300 + 0.112 * math.copysign(abs(math.sin(a)) ** 0.5, math.sin(a))) for a in (2 * math.pi * (k + 0.5) / 14 for k in range(14))], (-1, 0, 0), 0.0055, 0.006)
    # An electric motor low on the left, with cooling ribs, and its cables.
    bits += [small([(x0, 0.176, 0.232, q, q, 2, 0) for x0, q in ((-0.800, 0.030), (-0.808, 0.036), (-0.965, 0.036), (-0.975, 0.030))], 'casing', 8, 40), *[small([(x + 0.0025, 0.176, 0.232, 0.0395, 0.0395, 2, 0), (x - 0.0025, 0.176, 0.232, 0.0395, 0.0395, 2, 0)], 'casing', 1, 40) for x in np.linspace(-0.825, -0.950, 9)]]
    bits += [sweep([(-0.742, 0.060 + 0.022 * k, 0.330), (-0.752, 0.105 + 0.020 * k, 0.285), (-0.790, 0.150 + 0.016 * k, 0.250 + 0.010 * k)], 0.0070, 'cable', 14, 30) for k in range(3)]
    done = part('power_unit', *bits)
    return done


def wheel(name, x, s, width, r=0.358):
    w = width / 2; c = (x, s * (0.95 - w), r)
    for turn in (90, 270): WAITING.append(lettering('PIT WALL', 0.0335, 0.3010, turn, s, w, c, 0.0011, 1.14))
    for turn, text in ((0, 'SLICK'), (180, 'SLICK')): WAITING.append(lettering(text, 0.0335, 0.3010, turn, s, w, c, 0.0011, 1.14))
    return part(name, *wheel_bits(s, w, c))


def on_the_ground(ob):
    """Presses a tyre flat where it meets the ground."""
    me = ob.data; co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    middle = 0.95 - (0.14 if ob.name[6] == 'f' else 0.1875); half = np.clip((np.abs(co[:, 1]) - middle) * 8, -1, 1) * np.sign(co[:, 1])
    ramp = lambda a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((co[:, 2] - a) / (b - a), 0, 1))
    side = ramp(0, 0.055) * ramp(0.115, 0.055) * half * 0.006  # the wall bulges a little
    low = co[:, 2] - 0.008 * ramp(0.110, 0.008); soft = np.maximum(0.003 - np.abs(low + 0.001), 0) / 0.003
    co[:, 1] += side; co[:, 2] = np.maximum(low, -0.001) + soft ** 3 * 0.003 / 6
    me.vertices.foreach_set('co', co.ravel()); me.update()


def rim_edge(ob):
    """The outer lip of the rim takes the team's trim colour."""
    me = ob.data; names = [m.name for m in me.materials]; me.materials.append(M['team'])
    for p in me.polygons:
        x, y, z = p.center
        if p.material_index == names.index('rim') and math.hypot(x - (FRONT if x > 0 else REAR), z - 0.358) > 0.212 and abs(y) > (0.95 - (0.14 if x > 0 else 0.1875)) + 0.04: p.material_index = len(names)


build()
for name in ('wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'): rim_edge(PARTS[name]), on_the_ground(PARTS[name])
for name, ob in PARTS.items(): ob['explode'] = EXPLODE[name]  # read by the site, still in Blender's axes
PARTS['number_panel'], PARTS['number_side'] = number_panel(), number_side()
for ob in list(scene.objects):
    if ob not in PARTS.values(): bpy.data.objects.remove(ob)

os.makedirs(OUT, exist_ok=True)
sys.path.insert(0, HERE); sys.dont_write_bytecode = True
import finish_car  # noqa: E402
finish_car.run(OUT)
