# KAVRAN - zirh parcalari: Blender'da arka planda modellenir, assets/models/armor_kit.glb olarak cikar.
# Calistir: blender --background --python tools/armor_kit.py -- <cikti.glb> [onizleme.png]
# Eksenler: Blender (x, y, z) -> glTF (x, z, -y). Kemik uzayinda glTF Y = kemik boyunca, Z = one/disa.
import bpy, bmesh, sys, math
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, color, metal, rough, emit=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = emit
    return m
M = {'Rust': mat('Rust', (0.2, 0.06, 0.03), 0.8, 0.45), 'Dark': mat('Dark', (0.02, 0.025, 0.03), 0.9, 0.4), 'Bone': mat('Bone', (0.33, 0.31, 0.26), 0.35, 0.55), 'Glow': mat('Glow', (0.3, 0.7, 1.0), 0, 0.3, 4)}

def gl(x, y, z): return Vector((x, -z, y))  # glTF koordinati -> Blender
def finish(o, material, bevel=0.0, subsurf=0, split=40, seg=2):
    o.data.materials.clear(); o.data.materials.append(M[material])
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bevel: m = o.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(35)
    if subsurf: m = o.modifiers.new('sub', 'SUBSURF'); m.levels = subsurf
    for p in o.data.polygons: p.use_smooth = True
    if split: m = o.modifiers.new('split', 'EDGE_SPLIT'); m.split_angle = math.radians(split)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    o.select_set(False); return o
def box(size, at, material, bevel=0.006, rot=(0, 0, 0), subsurf=0, taper=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=gl(*at)); o = bpy.context.object
    o.scale = (size[0], size[2], size[1]); o.rotation_euler = rot
    if taper:  # ust (glTF +Y) yuzunu daralt/genislet
        for v in o.data.vertices:
            if v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
    return finish(o, material, bevel, subsurf)
def cyl(r1, r2, depth, at, material, axis='y', verts=28, bevel=0.004, cap=True, rot=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, end_fill_type='NGON' if cap else 'NOTHING', location=gl(*at)); o = bpy.context.object
    # koni ekseni Blender Z = glTF Y; r1 alt (glTF -Y), r2 ust
    if axis == 'z': o.rotation_euler = (math.radians(90), 0, 0)   # glTF Z boyunca (r2 one)
    if axis == 'x': o.rotation_euler = (0, math.radians(90), 0)
    if rot: o.rotation_euler = rot
    return finish(o, material, bevel)
def sphere(r, scale, at, material, subsurf=1, seg=24, rings=14):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=gl(*at)); o = bpy.context.object
    o.scale = (scale[0], scale[2], scale[1]); return finish(o, material, 0, subsurf, split=0)
def join(name, parts, origin=(0, 0, 0)):
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; o.data.name = name
    bpy.context.scene.cursor.location = gl(*origin); bpy.ops.object.origin_set(type='ORIGIN_CURSOR'); o.location = (0, 0, 0); o.select_set(False); return o
def cut(o, keep):  # keep(v) False olan koseleri sil
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(v.co)], context='VERTS'); bm.to_mesh(o.data); bm.free(); return o
def solid(o, t):
    m = o.modifiers.new('sol', 'SOLIDIFY'); m.thickness = t; m.offset = 1; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='sol'); return o

# ---------- kask: Head kemigi; merkez 0.14 yukarida ----------
hy = 0.145
shell = sphere(0.148, (1.0, 1.06, 1.16), (0, hy, 0.012), 'Bone', subsurf=1)
cut(shell, lambda c: c.z > hy - 0.105 or c.y > 0.02)            # alt on acik: cene boslugu
visor = sphere(0.151, (1.0, 1.0, 1.16), (0, hy, 0.014), 'Glow', subsurf=1)
cut(visor, lambda c: c.y < -0.085 and hy - 0.035 < c.z < hy + 0.035)   # onde ince goz bandi
brow = box((0.25, 0.022, 0.1), (0, hy + 0.05, 0.125), 'Dark', bevel=0.008, rot=(math.radians(-14), 0, 0))
jaw = box((0.17, 0.085, 0.07), (0, hy - 0.085, 0.125), 'Dark', bevel=0.014, rot=(math.radians(16), 0, 0), taper=(1.25, 1.0))
chin = box((0.07, 0.03, 0.03), (0, hy - 0.115, 0.165), 'Rust', bevel=0.008)
crest = box((0.03, 0.05, 0.3), (0, hy + 0.135, -0.02), 'Rust', bevel=0.012, rot=(math.radians(8), 0, 0), taper=(0.5, 0.85))
parts = [shell, visor, brow, jaw, chin, crest]
for s in (1, -1):
    parts.append(cyl(0.05, 0.042, 0.035, (s * 0.15, hy - 0.01, -0.005), 'Dark', axis='x'))
    parts.append(cyl(0.024, 0.024, 0.045, (s * 0.155, hy - 0.01, -0.005), 'Glow', axis='x', bevel=0))
    parts.append(box((0.02, 0.05, 0.16), (s * 0.118, hy + 0.075, -0.03), 'Rust', bevel=0.007, rot=(math.radians(12), 0, s * math.radians(-12))))
    parts.append(cyl(0.011, 0.004, 0.36, (s * 0.13, hy + 0.28, -0.1), 'Dark', bevel=0, rot=(math.radians(-18), s * math.radians(10), 0)))
join('Helmet', parts)

# ---------- gogus plakasi: Chest kemigi (govde merkezi ~0.07 onde) ----------
p = [box((0.31, 0.2, 0.06), (0, 0.0, 0.118), 'Rust', bevel=0.02, rot=(math.radians(6), 0, 0), taper=(1.12, 1.0), subsurf=1),
     box((0.24, 0.13, 0.05), (0, -0.16, 0.105), 'Dark', bevel=0.016, rot=(math.radians(-8), 0, 0), taper=(1.2, 1.0)),
     box((0.1, 0.11, 0.03), (0, 0.0, 0.158), 'Dark', bevel=0.01),
     cyl(0.034, 0.034, 0.02, (0, 0.0, 0.176), 'Glow', axis='z', verts=6, bevel=0),
     box((0.36, 0.05, 0.2), (0, 0.115, 0.02), 'Dark', bevel=0.02, taper=(0.85, 0.85))]
for s in (1, -1):
    p.append(box((0.085, 0.035, 0.05), (s * 0.105, 0.075, 0.135), 'Bone', bevel=0.01, rot=(math.radians(8), 0, s * math.radians(-18))))
    p.append(box((0.012, 0.12, 0.012), (s * 0.085, -0.03, 0.156), 'Glow', bevel=0, rot=(0, 0, s * math.radians(-10))))
    p.append(box((0.05, 0.2, 0.17), (s * 0.168, -0.06, 0.02), 'Dark', bevel=0.014))
join('ChestPlate', p)

# ---------- omuzluk: UpperArm kemigi; kemik Y'si kol boyunca asagi, Z disa ----------
p = [sphere(0.105, (1.0, 0.8, 1.12), (0, -0.01, 0.02), 'Bone', subsurf=1)]
cut(p[0], lambda c: c.z > -0.035)   # glTF Y < 0.035: ustte kubbe
p.append(sphere(0.092, (1.0, 0.75, 1.1), (0, 0.055, 0.03), 'Rust', subsurf=1)); cut(p[1], lambda c: c.z > -0.085 and c.z < -0.02)
p.append(box((0.03, 0.02, 0.2), (0, -0.088, 0.02), 'Rust', bevel=0.008))
p.append(box((0.012, 0.012, 0.15), (0, -0.01, 0.118), 'Glow', bevel=0))
join('Pauldron', p)

# ---------- kolluk: LowerArm kemigi ----------
p = [cyl(0.047, 0.056, 0.17, (0, 0.105, 0), 'Rust', verts=20, bevel=0.006), cyl(0.05, 0.05, 0.03, (0, 0.205, 0), 'Dark', verts=20),
     box((0.035, 0.15, 0.03), (0, 0.105, 0.055), 'Bone', bevel=0.008, taper=(1.0, 1.0)), box((0.01, 0.1, 0.01), (0, 0.105, 0.074), 'Glow', bevel=0),
     box((0.018, 0.05, 0.085), (0, 0.045, 0.085), 'Dark', bevel=0.006, rot=(math.radians(35), 0, 0))]
join('Gauntlet', p)

# ---------- bacak: eksen simetrik halkalar (kemik yonu fark etmesin) ----------
join('Thigh', [cyl(0.08, 0.092, 0.17, (0, 0.2, 0), 'Rust', verts=24, bevel=0.006), cyl(0.084, 0.084, 0.025, (0, 0.3, 0), 'Dark', verts=24), cyl(0.096, 0.096, 0.02, (0, 0.11, 0), 'Dark', verts=24)])
join('Shin', [cyl(0.058, 0.074, 0.26, (0, 0.21, 0), 'Rust', verts=24, bevel=0.006), cyl(0.085, 0.07, 0.07, (0, 0.035, 0), 'Bone', verts=24, bevel=0.012), cyl(0.066, 0.066, 0.02, (0, 0.36, 0), 'Dark', verts=24),
              cyl(0.079, 0.079, 0.012, (0, 0.085, 0), 'Glow', verts=24, bevel=0)])

# ---------- sirt paketi: paket uzayi (govde -Z arkada) ----------
p = [box((0.3, 0.36, 0.13), (0, 0.08, -0.175), 'Dark', bevel=0.022, taper=(0.82, 0.8), subsurf=0),
     box((0.2, 0.24, 0.05), (0, 0.09, -0.25), 'Rust', bevel=0.014, taper=(0.8, 1.0)),
     box((0.12, 0.05, 0.05), (0, 0.255, -0.2), 'Bone', bevel=0.012),
     cyl(0.045, 0.045, 0.022, (0, 0.1, -0.278), 'Glow', axis='z', verts=6, bevel=0),
     box((0.07, 0.3, 0.05), (0, -0.14, -0.13), 'Dark', bevel=0.012, taper=(1.4, 1.0))]
for s in (1, -1):
    for k in range(4): p.append(box((0.05, 0.012, 0.012), (s * 0.085, 0.18 - k * 0.03, -0.279), 'Dark', bevel=0.003))
    p.append(box((0.06, 0.1, 0.12), (s * 0.165, 0.2, -0.19), 'Rust', bevel=0.014))   # kanat mentesesi
join('Pack', p)

# ---------- turbin: itici uzayi; govde Y boyunca, agiz asagida (-Y) ----------
p = [cyl(0.066, 0.058, 0.36, (0, -0.07, 0), 'Rust', verts=28, bevel=0.006), cyl(0.05, 0.062, 0.07, (0, 0.14, 0), 'Bone', verts=28, bevel=0.008),
     cyl(0.03, 0.05, 0.035, (0, 0.19, 0), 'Dark', verts=28), cyl(0.07, 0.07, 0.025, (0, 0.04, 0), 'Dark', verts=28), cyl(0.07, 0.07, 0.02, (0, -0.18, 0), 'Dark', verts=28),
     cyl(0.086, 0.062, 0.12, (0, -0.31, 0), 'Dark', verts=28, bevel=0.004, cap=False), cyl(0.05, 0.05, 0.012, (0, -0.262, 0), 'Glow', verts=28, bevel=0)]
solid(p[5], -0.006)
for k in range(6):
    a = k / 6 * math.tau; p.append(box((0.012, 0.11, 0.02), (math.cos(a) * 0.078, -0.3, math.sin(a) * 0.078), 'Bone', bevel=0.003, rot=(0, 0, 0)))
    p[-1].rotation_euler = (0, 0, 0)
join('Turbine', p)

# ---------- kanat: aciklik +X, veter Y (hucum kenari +Y), kalinlik Z ----------
def wing(name, span, root, tip, sweep, material):
    bm = bmesh.new(); n = 7; rows = []
    for i in range(n + 1):
        u = i / n; x = span * u; chord = root + (tip - root) * (u ** 0.8); le = 0.5 * root - sweep * u
        th = 0.016 * (1 - u * 0.75)
        prof = [(le, 0), (le - chord * 0.3, th), (le - chord * 0.7, th * 0.7), (le - chord, 0), (le - chord * 0.7, -th * 0.6), (le - chord * 0.3, -th)]
        rows.append([bm.verts.new(gl(x, yy, zz)) for yy, zz in prof])
    for i in range(n):
        for j in range(6): bm.faces.new([rows[i][j], rows[i][(j + 1) % 6], rows[i + 1][(j + 1) % 6], rows[i + 1][j]])
    bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[n])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return finish(o, material, 0, 1, split=50)
w = [wing('w', 1.05, 0.26, 0.05, 0.3, 'Dark'), wing('w2', 0.55, 0.2, 0.05, 0.22, 'Rust')]
w[1].location = gl(0, -0.2, -0.012)
w.append(box((0.9, 0.012, 0.012), (0.5, 0.0, 0), 'Glow', bevel=0, rot=(0, 0, 0)))
w[2].rotation_euler = (0, 0, 0); w[2].location = gl(0.52, -0.02, 0.0); w[2].rotation_euler = (0, 0, math.radians(-15.5))
for k in range(3): w.append(box((0.012, 0.16 - k * 0.04, 0.036), (0.22 + k * 0.24, -0.1 - k * 0.07, 0), 'Rust', bevel=0.003))
w.append(box((0.14, 0.2, 0.05), (0.03, 0.03, 0), 'Rust', bevel=0.014))
join('Wing', w)

tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
print('KIT', [o.name for o in bpy.data.objects], 'tris', tris)
bpy.ops.export_scene.gltf(filepath=argv[0], export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT')

if len(argv) > 1:  # onizleme: parcalar yan yana
    xs = 0
    for o in [bpy.data.objects[n] for n in ('Helmet', 'ChestPlate', 'Pauldron', 'Gauntlet', 'Thigh', 'Shin', 'Pack', 'Turbine', 'Wing')]:
        o.location.x = xs; xs += 0.42 if o.name != 'Wing' else 0
    sc = bpy.context.scene; cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (1.9, -3.3, 1.0); cam.rotation_euler = (math.radians(78), 0, math.radians(3)); cam.data.lens = 60
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.5, 1)
    engines = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False
    sc.render.resolution_x = 1400; sc.render.resolution_y = 520; sc.render.filepath = argv[1]; bpy.ops.render.render(write_still=True)
