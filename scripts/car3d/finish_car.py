"""
Second half of build_car.py: takes the full car (about 2.5 million triangles) and makes the copy a phone can draw.
It thins every part to a budget, folds the materials together, stores how much light reaches each point, and writes
car.glb and car-shadow.jpg (the shadow on the ground).
"""
import os

import bmesh
import bpy
import numpy as np

# Triangles for a part, and for some of its surfaces on their own (they do not touch the rest). None: leave as built.
WHEEL = (6400, {'mould': 2200, 'band': None})
BUDGET = {
    'driver': (12000, {'piping': 400, 'shoulder': None, 'glove': 3600}), 'monocoque': (28000, {}), 'sidepods': (12000, {}), 'engine_cover': (10000, {}), 'nose': (5000, {}), 'halo': (3000, {}),
    'floor': (6500, {'slab': None}), 'front_wing': (7500, {}), 'front_flap_l': (None, {}), 'front_flap_r': (None, {}), 'rear_wing': (6500, {}), 'rear_flap': (None, {}),
    'power_unit': (8000, {}), 'suspension': (5000, {}), 'wheel_fl': WHEEL, 'wheel_fr': WHEEL, 'wheel_rl': WHEEL, 'wheel_rr': WHEEL,
}
# Surfaces that look alike share one material: every extra one is another draw call.
SAME = {
    'mould': 'lettering', 'machined': 'metal', 'alloy': 'metal', 'nut': 'heat', 'brake': 'disc', 'casing': 'carbon', 'slab': 'carbon', 'cover': 'caliper', 'hose': 'dark', 'plank': 'dark', 'cable': 'battery', 'belt': 'battery',
    'helmet': 'white', 'piping': 'white', 'suit': 'team', 'shoulder': 'pad', 'glove': 'pad', 'boot': 'pad',
}
# name: (colour, roughness, metal, coat)
LOOK = {'lettering': ('55565A', 0.7, 0, 0), 'caliper': ('9C1019', 0.4, 0, 0.4), 'rim': ('3A3F47', 0.36, 0.7, 0), 'seam': ('050607', 0.9, 0, 0)}


def tris(ob): return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def select(*obs):
    for ob in bpy.context.selected_objects: ob.select_set(False)
    for ob in obs: ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def modify(ob, kind, **settings):
    m = ob.modifiers.new('m', kind)
    for k, v in settings.items(): setattr(m, k, v)
    select(ob); bpy.ops.object.modifier_apply(modifier=m.name)


def normals(me):
    n = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', n)
    return n.reshape(-1, 3)


def cut(ob, want):
    """Thins a mesh. Points where two materials meet stay, so paint edges keep their line, and the shading comes from the full mesh."""
    if want is None or tris(ob) <= want: return
    me = ob.data; side, border = {}, set()
    for p in me.polygons:
        for k in p.edge_keys:
            if side.setdefault(k, p.material_index) != p.material_index: border.update(k)
    ob.vertex_groups.new(name='free').add([v.index for v in me.vertices if v.index not in border], 1.0, 'REPLACE')
    full = ob.copy(); full.data = me.copy(); bpy.context.scene.collection.objects.link(full)
    modify(ob, 'DECIMATE', ratio=want / tris(ob), use_collapse_triangulate=True, vertex_group='free' if border else '', vertex_group_factor=10.0)
    own = normals(ob.data)
    modify(ob, 'DATA_TRANSFER', object=full, use_loop_data=True, data_types_loops={'CUSTOM_NORMAL'}, loop_mapping='POLYINTERP_NEAREST')
    new = normals(ob.data); near = (new * own).sum(1, keepdims=True) > 0.90  # beside a sharp edge the closest face can be the wrong one
    ob.data.normals_split_custom_set(np.where(near, new, own).tolist())
    ob.vertex_groups.clear(); old = full.data; bpy.data.objects.remove(full); bpy.data.meshes.remove(old)


def split(ob, name):
    """Takes the faces of one material off into an object of their own."""
    i = [m.name for m in ob.data.materials].index(name); select(ob)
    ob.data.polygons.foreach_set('select', [p.material_index == i for p in ob.data.polygons])
    bpy.context.scene.tool_settings.mesh_select_mode = (False, False, True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    return next(x for x in bpy.context.selected_objects if x != ob)


def join(ob, bits):
    if bits: select(ob, *bits); bpy.ops.object.join()


def thin(ob):
    want, own = BUDGET[ob.name]; was = tris(ob); bits = []
    for name, n in own.items(): bits.append(split(ob, name)); cut(bits[-1], n)
    cut(ob, want); join(ob, bits)
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(ob.data); bm.free()
    print(f'PART {ob.name:13} {was:7} -> {tris(ob):6} triangles')


def fold(ob):
    me = ob.data; new = [SAME.get(m.name, m.name) for m in me.materials]; keep = list(dict.fromkeys(new)); at = np.empty(len(me.polygons), 'i')
    me.polygons.foreach_get('material_index', at); me.materials.clear()
    for n in keep: me.materials.append(bpy.data.materials[n])
    me.polygons.foreach_set('material_index', np.array([keep.index(n) for n in new], 'i')[at])


def srgb(h): return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))] + [1]


def bake(obs, name=None):
    """How open each point is to the light around it, 0 to 1."""
    if name:
        for ob in obs: ob.data.color_attributes.active_color = ob.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    select(*obs); bpy.ops.object.bake(type='AO')


def shade(cars, out):
    """Stores the soft shading per point: red with the car in one piece, green with each part on its own (for the pulled-apart car)."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 64
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e: print('GPU not used, this will take longer:', e)
    sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.7
    bpy.ops.mesh.primitive_plane_add(size=1); ground = bpy.context.object; ground.scale = (7.2, 3.6, 1)  # the same size as in carScene.ts
    obs = [ob for ob in cars if 'number' not in ob.name]
    for ob in cars: ob.hide_render = ob not in obs
    joints = {ob: split(ob, 'seam') for ob in obs if 'seam' in [m.name for m in ob.data.materials]}  # they lie on the paint and would leave smudges beside them
    for j in joints.values(): j.hide_render = True
    sc.render.bake.target = 'VERTEX_COLORS'; bake(obs, 'all')

    w, h = 512, 256; img = bpy.data.images.new('shadow', w, h, is_data=True); mat = bpy.data.materials.new('ground'); mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage'); node.image = img; mat.node_tree.nodes.active = node; ground.data.materials.append(mat)
    sc.render.bake.target = 'IMAGE_TEXTURES'; sc.cycles.samples = 256; bake([ground]); sc.render.bake.target = 'VERTEX_COLORS'; sc.cycles.samples = 64
    px = np.empty(w * h * 4, 'f'); img.pixels.foreach_get(px); px = px.reshape(h, w, 4); edge = lambda n: np.clip(np.minimum(np.arange(n), n - 1 - np.arange(n)) / 40, 0, 1)
    px[..., :3] = (1 - px[..., :3]) * np.minimum(edge(w)[None, :], edge(h)[:, None])[..., None]; img.pixels.foreach_set(px.ravel())  # bright where the shadow is, nothing at the edges
    img.filepath_raw = os.path.join(out, 'car-shadow.jpg'); img.file_format = 'JPEG'; img.save(quality=82)

    ground.hide_render = True
    for i, ob in enumerate(obs): ob.location.x += 40 * i  # far apart, so each part only shades itself
    bake(obs, 'own')
    for i, ob in enumerate(obs):
        ob.location.x -= 40 * i; me = ob.data; c = np.ones((len(me.vertices), 4), 'f')
        for k, name in enumerate(('all', 'own')):
            a = np.empty(c.size, 'f'); me.color_attributes[name].data.foreach_get('color', a); c[:, k] = a.reshape(-1, 4)[:, 0]
        for name in ('all', 'own'): me.color_attributes.remove(me.color_attributes[name])
        lamps = {'light', 'screen', 'red', 'green'} | ({'battery'} if ob.name == 'monocoque' else set())  # these shine by themselves: the lights, the display and the buttons
        for p in me.polygons:
            if me.materials[p.material_index].name in lamps: c[list(p.vertices)] = 1
        paint(me, c)
    for ob, j in joints.items(): paint(j.data, np.ones((len(j.data.vertices), 4), 'f')); j.hide_render = False; join(ob, [j])
    bpy.data.objects.remove(ground)


def paint(me, c):
    a = me.color_attributes.new('Color', 'BYTE_COLOR', 'POINT'); a.data.foreach_set('color', c.ravel())
    me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0  # the exporter takes this one


def run(out):
    cars = list(bpy.context.scene.objects)
    for ob in cars:
        if ob.name not in BUDGET: continue  # the number panels stay as they are
        for uv in list(ob.data.uv_layers): ob.data.uv_layers.remove(uv)  # nothing draws a picture on these, and they cost download size
        thin(ob)
    for name, (colour, rough, metal, coat) in LOOK.items():
        if name not in bpy.data.materials: bpy.data.materials.new(name)
        m = bpy.data.materials[name]; m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF'].inputs
        b['Base Color'].default_value, b['Roughness'].default_value, b['Metallic'].default_value, b['Coat Weight'].default_value = srgb(colour), rough, metal, coat
    for ob in cars: fold(ob)
    print('PART total', sum(tris(ob) for ob in cars), 'triangles')
    shade(cars, out)
    file = os.path.join(out, 'car.glb')
    bpy.ops.export_scene.gltf(filepath=file, export_format='GLB', export_apply=True, export_extras=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    assert open(file, 'rb').read().count(b'COLOR_0') >= len(BUDGET), 'the soft shading did not make it into car.glb'
