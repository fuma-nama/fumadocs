# Run by `index.ts` with one JSON argument. 1 unit is 100 css px and the floor is at Z = 0: the
# stage's world (x right, y down, z toward the viewer) is Blender's X = x, Y = -z, Z = height.
import json, math, os, sys, tempfile
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

job = json.loads(sys.argv[sys.argv.index('--') + 1])
dark = job['theme'] == 'dark'

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def face_point(p, u, v):
    """through the transforms `.body` applies, so the light lands where the page draws the body"""
    x, y, z = u, -v, p.get('push', 0)
    r = math.radians(p.get('roll', 0))
    x, y = x * math.cos(r) - y * math.sin(r), x * math.sin(r) + y * math.cos(r)
    a = math.radians(p.get('lean', 0))
    y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
    t = math.radians(p.get('turn', 0))
    x, z = x * math.cos(t) + z * math.sin(t), -x * math.sin(t) + z * math.cos(t)
    return Vector(((x + p['x']) / 100, -(z + p['z']) / 100, (p.get('lift', 0) - y) / 100))


corners = [face_point(p, u * p['w'] / 2, v * p['h']) for p in job['bodies'] for u in (-1, 1) for v in (0, 1)]
centre = sum(corners, Vector()) / len(corners)
floor = Vector((centre.x, centre.y, 0))

cam = job['camera']
pitch = math.radians(cam['pitch'])
pivot = Vector((0, 0, cam['floor'] / 100))
eye = pivot + cam['d'] / 100 * Vector((0, -math.cos(pitch), math.sin(pitch)))


def oklch(L, C, h):
    """as linear RGB, so a stock keeps the palette's exact hue"""
    a, b = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    return (4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
            -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
            -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s, 1)


def stock(color, rough, sheen=0.5):
    m = bpy.data.materials.new('stock')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = oklch(*color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = sheen
    return m


def mesh(name, bm, mat=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if mat:
        ob.data.materials.append(mat)
    return ob


def sweep(mat, wall, radius, height):
    prof = [(-60.0, 0.0)]
    for i in range(49):
        a = math.pi / 2 * i / 48
        prof.append((wall - radius + radius * math.sin(a), radius - radius * math.cos(a)))
    prof.append((wall, height))
    bm = bmesh.new()
    rows = [[bm.verts.new((-60, y, z)), bm.verts.new((60, y, z))] for y, z in prof]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new([a[0], a[1], b[1], b[0]])
    ob = mesh('sweep', bm, mat)
    for poly in ob.data.polygons:
        poly.use_smooth = True


def inside(x, y, poly):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def flag(holes, size):
    bm = bmesh.new()
    s = size / 2
    outer = [bm.verts.new(v) for v in ((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0))]
    edges = [bm.edges.new((outer[i], outer[(i + 1) % 4])) for i in range(4)]
    for hole in holes:
        vs = [bm.verts.new((x, y, 0)) for x, y in hole]
        edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    cut = [f for f in bm.faces if any(inside(*f.calc_center_median().xy, hole) for hole in holes)]
    bmesh.ops.delete(bm, geom=cut, context='FACES')
    ob = mesh('flag', bm)
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
    ob.visible_transmission = ob.visible_volume_scatter = False
    return ob


def perforated(pitch, radius, size=40.0):
    """holes drawn by its material, as a mesh with thousands of holes is slow to build"""
    m = bpy.data.materials.new('perforated')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes['Principled BSDF'])
    cell = nt.nodes.new('ShaderNodeVectorMath')
    cell.operation = 'WRAP'
    cell.inputs[1].default_value = (pitch / 2,) * 3
    cell.inputs[2].default_value = (-pitch / 2,) * 3
    nt.links.new(nt.nodes.new('ShaderNodeTexCoord').outputs['Object'], cell.inputs[0])
    length = nt.nodes.new('ShaderNodeVectorMath')
    length.operation = 'LENGTH'
    nt.links.new(cell.outputs[0], length.inputs[0])
    hole = nt.nodes.new('ShaderNodeMath')
    hole.operation = 'LESS_THAN'
    hole.inputs[1].default_value = radius
    nt.links.new(length.outputs['Value'], hole.inputs[0])
    mix = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(hole.outputs[0], mix.inputs['Fac'])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfDiffuse').outputs[0], mix.inputs[1])
    nt.links.new(nt.nodes.new('ShaderNodeBsdfTransparent').outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    bm = bmesh.new()
    s = size / 2
    bm.faces.new([bm.verts.new(v) for v in ((-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0))])
    ob = mesh('screen', bm, m)
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
    ob.visible_transmission = ob.visible_volume_scatter = False
    return ob


def past_frame():
    """a wall past the frame's top edge, so the set shows only floor"""
    return eye.y + eye.z / math.tan(pitch - math.atan(cam['h'] / 2 / cam['d'])) + 2.0


def toward(az, el):
    """`az` degrees round from +X (270 is the camera's side), `el` up"""
    a, e = math.radians(az), math.radians(el)
    return Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))


def light(kind, loc, at, power, color=(1, 1, 1), size=None, angle=None, blend=None, radius=0.0):
    data = bpy.data.lights.new(kind, kind)
    data.energy = power
    data.color = color
    if kind == 'AREA':
        data.size = size
    if kind == 'SUN':
        data.angle = math.radians(angle)
    if kind == 'SPOT':
        data.spot_size = math.radians(angle)
        data.spot_blend = blend
    if kind in ('SPOT', 'POINT'):
        data.shadow_soft_size = radius
    ob = bpy.data.objects.new(kind, data)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(at) - ob.location).to_track_quat('-Z', 'Y').to_euler()
    return ob


# key and fill are the same white, so a shadow only darkens and a highlight goes toward the body's
# white
world = 0.0
fstop = None
quality = 90
if job['set'] == 'details':
    power, halo, halo_k, halo_blend, world = (800, 2.75, 3.0, 0.6, 0.66) if not dark else (340, 0.55, 1.7, 1.0, 0.014)
    sweep(stock((0.958, 0.0054, 95), 0.92), wall=40, radius=2, height=12)
    aim = floor + Vector((-0.3, 0.1, 0))
    src = aim + 14 * toward(222, 56)
    cone = 2 * math.degrees(math.atan(2.95 / 14))
    light('SPOT', src, aim, power, angle=cone, blend=0.035, radius=0.02)
    light('SPOT', src, aim, power * halo, angle=cone * halo_k, blend=halo_blend, radius=0.3)
    # its slow high-key falloff needs the codec's finer chroma: at 90 it steps into blocks
    quality = 95

elif job['set'] == 'write':
    wall, fstop = 5.5, 0.3
    sweep(stock((0.848, 0.0072, 94), 1.0), wall=wall, radius=0.6, height=14)
    L = toward(232, 32)
    on_wall = Vector((2.8, wall, 1.2) if job['frame'] == 'wide' else (1.0, wall, 1.6))
    reach = (wall + 6.0) / -L.y
    # a lamp's beam spreads: by night the window is drawn smaller, so its patch is the day's size
    lamp_d = 30.0
    mag = 1 if not dark else (lamp_d + reach) / lamp_d
    w, h, b = 3.0 / mag, 5.2 / mag, 0.07 / mag
    r = w / 2
    spring = h / 2 - r
    curve = [(r * math.cos(math.pi * i / 48), spring + r * math.sin(math.pi * i / 48)) for i in range(49)]
    panes = []
    for x0, x1 in ((-r, -b), (b, r)):
        panes.append([(x0, -h / 2), (x1, -h / 2), (x1, spring - b), (x0, spring - b)])
        top = [(px, py) for px, py in curve if x0 <= px <= x1 and py >= spring + b]
        panes.append([(x1, spring + b)] + top + [(x0, spring + b)])
    window = flag(panes, 40)
    window.location = on_wall + reach * L
    window.rotation_euler = (math.radians(90), 0, 0)
    if not dark:
        light('SUN', window.location + 10 * L, window.location, 1.0, angle=0.3)
        light('AREA', window.location + 2.5 * L, on_wall, 250, size=8.0)
        light('AREA', Vector((on_wall.x - 1.5, -3.5, 4.0)), on_wall - Vector((1.0, 0, 0.5)), 260, size=5.0)
        world = 0.82
    else:
        # a warm white: the paper's own hue, a little stronger than its chroma
        light('POINT', window.location + lamp_d * L, window.location, 13500, color=(1.0, 0.9835, 0.952), radius=0.12)
        world = 0.022

elif job['set'] == 'generate':
    wall = 4.5
    sweep(stock((0.84, 0.0062, 95), 0.95), wall=wall, radius=1.0, height=12)
    # rising to the right, the shaft is lit past the monitor's top and left edges: the monitor's
    # own shadow falls behind it, out of sight
    L = toward(228, 36)
    tilt = math.radians(-32)
    slit = [(math.cos(tilt) * x - math.sin(tilt) * y, math.sin(tilt) * x + math.cos(tilt) * y) for x, y in ((-1.5, -9), (1.5, -9), (1.5, 9), (-1.5, 9))]
    window = flag([slit], 60)
    on_wall = Vector((0.8, wall, 2.2))
    window.location = on_wall + (wall + 6.0) / -L.y * L
    window.rotation_euler = (math.radians(90), 0, 0)
    sun, world = (2.1, 0.72) if not dark else (0.36, 0.016)
    light('SUN', window.location + 10 * L, window.location, sun, angle=2.0)

elif job['set'] == 'agents':
    power, world = (6400, 0.74) if not dark else (900, 0.02)
    sweep(stock((0.92, 0.0055, 95), 0.95), wall=4.2, radius=1.2, height=12)
    # near the camera's own direction, so the reader's shadow falls behind it, out of sight
    L = toward(242, 52)
    screen = perforated(0.2, 0.06)
    aim = floor + Vector((0.4, 1.4, 0))
    at = aim + 3.0 * L
    xax = Vector((0, 0, 1)).cross(L).normalized()
    yax = L.cross(xax)
    screen.matrix_world = Matrix(((xax.x, yax.x, L.x, at.x), (xax.y, yax.y, L.y, at.y), (xax.z, yax.z, L.z, at.z), (0, 0, 0, 1)))
    cone = 2 * math.degrees(math.atan(4.0 / 16.0))
    light('SPOT', aim + 16.0 * L, aim, power, angle=cone, blend=0.9, radius=0.3)

elif job['set'] == 'features':
    # sized and hung by the console's width, so both frames fall off alike
    sweep(stock((0.72, 0.006, 95), 0.95), wall=past_frame(), radius=1.4, height=12)
    w = job['bodies'][0]['w'] / 100
    rise = 0.9 * w
    power, world = (10 * rise ** 2, 0.2) if not dark else (2.28 * rise ** 2, 0.005)
    at = Vector((centre.x + 0.12 * w, max(c.y for c in corners) + 0.15 * w, 0))
    light('AREA', at + Vector((0, 0, rise)), at, power, size=0.6 * w)

elif job['set'] == 'stack':
    # the cone is the ellipse the floor cuts from a circle round the board's centre as the camera
    # sees it, so on screen the disc is round
    sweep(stock((0.9, 0.0058, 95), 0.95), wall=past_frame(), radius=1.4, height=12)
    power, world = (8000, 0.49) if not dark else (3200, 0.02)
    ray = centre - eye
    dip = math.asin(-ray.z / ray.length)
    spread = math.atan(1.5 * job['bodies'][0]['w'] / 200 / ray.length)
    near, far = (eye.z / math.tan(dip + s) for s in (spread, -spread))
    mid = (near + far) / 2
    side = math.sqrt(((mid * math.cos(dip) + eye.z * math.sin(dip)) / math.cos(spread)) ** 2 - mid ** 2 - eye.z ** 2)
    ground = Vector((ray.x, ray.y, 0)).normalized()
    at = Vector((eye.x, eye.y, 0)) + mid * ground
    rise = 20.0
    spot = light('SPOT', at + Vector((0, 0, rise)), at, power, angle=2 * math.degrees(math.atan(side / rise)), blend=0.75, radius=0.1)
    spot.rotation_euler.z = math.atan2(-ground.x, ground.y)
    spot.scale.y = (far - near) / 2 / side

elif job['set'] == 'proof':
    # a wide cove, so the wall's foot draws no line
    wall = 4.0
    sweep(stock((0.55, 0.005, 98), 0.9), wall=wall, radius=3.0, height=14)
    power, world = (500, 0.3) if not dark else (150, 0.085)
    # each in the middle of the wall the frame shows beside the machine's silhouette, the top of its
    # scallop a little over the frame's, so only its soft skirt falls into the picture
    depth = wall - eye.y
    top = eye.z - depth * math.tan(pitch - math.atan(cam['h'] / 2 / cam['d'])) + 0.12 * depth * cam['h'] / cam['d']
    half = depth * cam['w'] / 2 / cam['d']
    edges = [c.x * depth / (c.y - eye.y) for c in corners]
    for x in ((min(edges) - half) / 2, (max(edges) + half) / 2):
        src = Vector((x, wall - 1.2, top + 1.2 / math.tan(math.radians(30 + 64 / 2))))
        light('SPOT', src, src + Vector((0, math.tan(math.radians(30)), -1.0)), power, angle=64, blend=1.0, radius=0.3)

elif job['set'] == 'showcase':
    wall = 4.4
    sweep(stock((0.9, 0.0058, 95), 0.95), wall=wall, radius=1.3, height=12)
    L = toward(244, 42)
    cols, rows, w, gap = 4, 3, 0.86, 0.12
    # a print's 1.91 to 1
    h = w / 1.91
    holes = []
    for i in range(cols):
        for j in range(rows):
            x0 = (i - cols / 2) * (w + gap) + gap / 2
            y0 = (j - rows / 2) * (h + gap) + gap / 2
            holes.append([(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)])
    sheet = flag(holes, 60)
    aim = floor + Vector((-1.0, 0.7, 0))
    at = aim + 5.0 * L
    xax = Vector((0, 0, 1)).cross(L).normalized()
    yax = L.cross(xax)
    sheet.matrix_world = Matrix(((xax.x, yax.x, L.x, at.x), (xax.y, yax.y, L.y, at.y), (xax.z, yax.z, L.z, at.z), (0, 0, 0, 1)))
    sun, world = (2.4, 0.76) if not dark else (0.42, 0.016)
    light('SUN', at + 10 * L, at, sun, angle=1.4)

elif job['set'] == 'start':
    wall = 4.2
    sweep(stock((0.9, 0.006, 95), 0.95), wall=wall, radius=0.9, height=14)
    L = toward(236, 24)
    r = 1.8
    disc = [(r * math.cos(math.pi * i / 64), r * math.sin(math.pi * i / 64)) for i in range(128)]
    opening = flag([disc], 60)
    on_wall = Vector((-0.7, wall, 3.0) if job['frame'] == 'wide' else (-0.6, wall, 3.2))
    opening.location = on_wall + (wall + 6.0) / -L.y * L
    opening.rotation_euler = (math.radians(90), 0, 0)
    sun, world = (1.9, 0.9) if not dark else (0.6, 0.018)
    light('SUN', opening.location + 10 * L, opening.location, sun, angle=0.4)

else:
    # a spot, not the sun, so the bars fade away from the stack
    power, world = (85000, 0.15) if not dark else (13000, 0.13)
    sweep(stock((0.41, 0.004, 100), 0.62, sheen=0.4), wall=5.0, radius=1.4, height=10)
    L = toward(214, 40)
    slat, gap, count, span = 0.55, 0.42, 9, 16.0
    holes = []
    for i in range(count):
        y0 = (i - (count - 1) / 2) * (slat + gap) - gap / 2
        holes.append([(-span / 2, y0), (span / 2, y0), (span / 2, y0 + gap), (-span / 2, y0 + gap)])
    louvre = flag(holes, 70)
    aim = floor + Vector((0, 0.6, 0))
    at = aim + 4.0 * L
    # the slats run 118 degrees round from X across the floor, the louvre square to the light
    along = Vector((math.cos(math.radians(118)), math.sin(math.radians(118)), 0))
    xax = (along - along.dot(L) * L).normalized()
    yax = L.cross(xax)
    louvre.matrix_world = Matrix(((xax.x, yax.x, L.x, at.x), (xax.y, yax.y, L.y, at.y), (xax.z, yax.z, L.z, at.z), (0, 0, 0, 1)))
    cone = 2 * math.degrees(math.atan(3.6 / 18.0))
    light('SPOT', aim + 18.0 * L, aim, power, angle=cone, blend=0.85, radius=0.012)

scene.world = bpy.data.worlds.new('world')
scene.world.use_nodes = True
background = scene.world.node_tree.nodes['Background']
background.inputs['Color'].default_value = (1, 1, 1, 1)
background.inputs['Strength'].default_value = world

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.location = eye
camera.rotation_euler = (pivot - camera.location).to_track_quat('-Z', 'Y').to_euler()
camera.data.sensor_fit = 'HORIZONTAL'
camera.data.sensor_width = 36
camera.data.lens = 36 * cam['d'] / cam['w']
camera.data.clip_end = 300
if fstop:
    camera.data.dof.use_dof = True
    camera.data.dof.focus_distance = (centre - camera.location).length
    camera.data.dof.aperture_fstop = fstop

# Cycles on the CPU: a GPU sums a pixel's samples in a varying order, so its renders differ in the
# last bit from run to run, and the CPU's are the same file every time.
scene.render.engine = 'CYCLES'
scene.cycles.seed = 0
scene.cycles.samples = job['samples']
scene.cycles.adaptive_threshold = 0.004
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
scene.cycles.denoising_prefilter = 'ACCURATE'
scene.cycles.sample_clamp_indirect = 4.0
scene.cycles.caustics_reflective = scene.cycles.caustics_refractive = False
scene.render.resolution_x, scene.render.resolution_y = cam['w'], cam['h']
scene.render.resolution_percentage = round(job['scale'] * 100)
scene.render.dither_intensity = 0
scene.view_settings.view_transform = 'Standard'
settings = scene.render.image_settings
settings.file_format, settings.color_mode, settings.color_depth = 'PNG', 'RGB', '16'

# A grain shared by the three channels, so it adds no chroma, kept unrounded in a 10-bit AVIF: it
# breaks up the screen's 8-bit rounding, which bands the neutral falloffs into hue-shifted stripes,
# and survives the browser's downscale and the codec.
with tempfile.TemporaryDirectory() as tmp:
    scene.render.filepath = os.path.join(tmp, 'render.png')
    bpy.ops.render.render(write_still=True)
    shot = bpy.data.images.load(scene.render.filepath)
    shot.colorspace_settings.name = 'Non-Color'
    w, h = shot.size
    px = np.empty(w * h * 4, np.float32)
    shot.pixels.foreach_get(px)
px = px.reshape(h, w, 4)
# baked bodies' walls and shadows as the page draws them, blended as the browser blends, in sRGB
if job.get('shell'):
    shell = bpy.data.images.load(job['shell'])
    shell.colorspace_settings.name = 'Non-Color'
    if tuple(shell.size) != (w, h):
        raise ValueError(f'the shell is {tuple(shell.size)}, the render {(w, h)}')
    over = np.empty(w * h * 4, np.float32)
    shell.pixels.foreach_get(over)
    over = over.reshape(h, w, 4)
    px[..., :3] += (over[..., :3] - px[..., :3]) * over[..., 3:]
grain = np.random.default_rng(0).random((h, w), np.float32) - 0.5
for _ in range(2):
    grain = (np.roll(grain, 1, 0) + grain + np.roll(grain, -1, 0)) / 3
    grain = (np.roll(grain, 1, 1) + grain + np.roll(grain, -1, 1)) / 3
px[..., :3] += (grain * (0.9 / 255 / grain.std()))[..., None]
out = bpy.data.images.new('set', w, h, float_buffer=True)
out.colorspace_settings.name = 'Non-Color'
out.pixels.foreach_set(np.clip(px, 0, 1).ravel())
settings.file_format, settings.color_depth, settings.quality = 'AVIF', '10', quality
out.save_render(job['out'], scene=scene)
