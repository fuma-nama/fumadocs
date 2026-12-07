# Run by `index.ts` with one JSON argument. 1 unit is 100 css px and the floor is at Z = 0: the
# stage's world (x right, y down, z toward the viewer) is Blender's X = x, Y = -z, Z = height.
import json, math, os, sys, tempfile
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector

job = json.loads(sys.argv[sys.argv.index('--') + 1])
dark = job['theme'] == 'dark'
here = os.path.dirname(os.path.abspath(__file__))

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


def face_frame(p):
    """a body's face in px: x right from its left edge, y up from its top edge, z out of it"""
    o = face_point(p, 0, 0)
    return (Matrix.Translation(o) @ Matrix((
        (*(face_point(p, 1, 0) - o), 0), (*(face_point(p, 0, 1) - o), 0),
        (*(face_point({**p, 'push': p.get('push', 0) + 1}, 0, 0) - o), 0), (0, 0, 0, 1))).transposed()
        @ Matrix.Translation((-p['w'] / 2, p['h'], 0)))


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


def hex_linear(h):
    c = [int(h[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1,)


def stock(color, rough, sheen=0.5, grain=0.0, metallic=0.0):
    """a stock of a linear `color`, `grain` bead-blasting it to a fine even grain in its normal"""
    m = bpy.data.materials.new('stock')
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = sheen
    b.inputs['Metallic'].default_value = metallic
    if grain:
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 900
        n.inputs['Detail'].default_value = 2
        bp = nt.nodes.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = grain
        bp.inputs['Distance'].default_value = 0.004
        nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
        nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def metal(color, rough=0.5, grain=0.0, metallic=0.0):
    """the machines' family, in a hex colour"""
    return stock(hex_linear(color), rough, 0.45, grain, metallic)


def mesh(name, bm, *mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    return ob


def rrect(w, h, r, seg=12, at=(0, 0)):
    """a rounded rect's outline round `at`"""
    r = max(min(r, w / 2, h / 2), 1e-3)
    x, y = at
    pts = []
    for cx, cy, a0 in ((x + (w / 2 - r), y + (h / 2 - r), 0), (x + (-w / 2 + r), y + (h / 2 - r), 90), (x + (-w / 2 + r), y + (-h / 2 + r), 180), (x + (w / 2 - r), y + (-h / 2 + r), 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            q = (cx + r * math.cos(a), cy + r * math.sin(a))
            if not pts or (Vector(q) - Vector(pts[-1])).length > 1e-6:
                pts.append(q)
    if (Vector(pts[0]) - Vector(pts[-1])).length < 1e-6:
        pts.pop()
    return pts


def loft(bm, shape, profile, m):
    """rings of `shape(inset)` at each (inset, z) of `profile`, in `m`"""
    rings = [[bm.verts.new(m @ Vector((x, y, z))) for x, y in shape(i)] for i, z in profile]
    bm.faces.new(list(reversed(rings[0])))
    for a, b in zip(rings, rings[1:]):
        for k in range(len(a)):
            bm.faces.new((a[k - 1], a[k], b[k], b[k - 1]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def cut(body, cutter):
    cutter.hide_render = True
    mod = body.modifiers.new('cut', 'BOOLEAN')
    mod.operation, mod.solver, mod.object = 'DIFFERENCE', 'EXACT', cutter


def sweep(paper, wall, radius, height):
    """the seamless room in an oklch `paper`: its floor curving up into a wall `wall` back"""
    span = 60.0
    prof = [(-span, 0.0)]
    for i in range(49):
        a = math.pi / 2 * i / 48
        prof.append((wall - radius + radius * math.sin(a), radius - radius * math.cos(a)))
    prof.append((wall, height))
    bm = bmesh.new()
    rows = [[bm.verts.new((-span, y, z)), bm.verts.new((span, y, z))] for y, z in prof]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new([a[0], a[1], b[1], b[0]])
    ob = mesh('sweep', bm, stock(oklch(*paper), 0.95))
    for poly in ob.data.polygons:
        poly.use_smooth = True
    return ob


def gobo(name, bm, *mats):
    """a sheet only the light sees"""
    ob = mesh(name, bm, *mats)
    ob.visible_camera = ob.visible_diffuse = ob.visible_glossy = False
    ob.visible_transmission = ob.visible_volume_scatter = False
    return ob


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
    return gobo('flag', bm)


def perforated(pitch, radius, size=40.0):
    """holes drawn by its material, as a mesh with thousands of holes is slow to build"""
    m = bpy.data.materials.new('perforated')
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
    return gobo('screen', bm, m)


def across(ob, L, at):
    """`ob` at `at`, square to the light's direction `L`, its x level"""
    xax = Vector((0, 0, 1)).cross(L).normalized()
    yax = L.cross(xax)
    ob.matrix_world = Matrix(((xax.x, yax.x, L.x, at.x), (xax.y, yax.y, L.y, at.y), (xax.z, yax.z, L.z, at.z), (0, 0, 0, 1)))


def past_frame():
    """a wall past the frame's top edge, so the set shows only floor"""
    return eye.y + eye.z / math.tan(pitch - math.atan(cam['h'] / 2 / cam['d'])) + 2.0


def toward(az, el):
    """`az` degrees round from +X (270 is the camera's side), `el` up"""
    a, e = math.radians(az), math.radians(el)
    return Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))


def light(kind, loc, at, power, size=None, angle=None, blend=None, radius=0.0):
    data = bpy.data.lights.new(kind, kind)
    data.energy = power
    if kind == 'AREA':
        data.size = size
    if kind == 'SUN':
        data.angle = math.radians(angle)
    if kind == 'SPOT':
        data.spot_size = math.radians(angle)
        data.spot_blend = blend
        data.shadow_soft_size = radius
    ob = bpy.data.objects.new(kind, data)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(at) - ob.location).to_track_quat('-Z', 'Y').to_euler()
    return ob


def pixels(img):
    """an image's pixels, (h, w, 4) floats as stored"""
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(h, w, 4)


def load(path):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'Non-Color'
    return pixels(img)


def render():
    """the camera's picture"""
    with tempfile.TemporaryDirectory() as tmp:
        scene.render.filepath = os.path.join(tmp, 'render.png')
        bpy.ops.render.render(write_still=True)
        return load(scene.render.filepath)


def save(px, path, file_format, mode, depth, quality=90):
    """(h, w, 4) floats, written as they are"""
    img = bpy.data.images.new(os.path.basename(path), px.shape[1], px.shape[0], alpha=mode == 'RGBA', float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    img.pixels.foreach_set(px.ravel())
    settings = scene.render.image_settings
    settings.file_format, settings.color_mode, settings.color_depth, settings.quality = file_format, mode, depth, quality
    img.save_render(path, scene=scene)


def beside(name):
    """a file the set writes beside its render"""
    return os.path.join(os.path.dirname(job['out']), f"{name}-{job['theme']}.webp")


def run(script):
    """a script beside this one, in this namespace"""
    exec(open(os.path.join(here, script)).read(), globals())


after = None
if job['set'] == 'details':
    # the dialog milled from one slab of the machines' body: its seats and pocket empty, as the page
    # lays the live field, results and caps in them
    p = job['bodies'][0]
    dev = p['device']
    W, H = p['w'], p['h']
    local = face_frame(p)

    def solid(rect, r, z0, z1, *mats):
        """a rounded rect in the page's px, from its top left, y down"""
        x, y, w, h = rect
        bm = bmesh.new()
        loft(bm, lambda i: rrect(w, h, r, 8, (x + w / 2, -y - h / 2)), [(0, z0), (0, z1)], Matrix())
        ob = mesh('part', bm, *mats)
        ob.matrix_world = local
        return ob

    slab = solid((0, 0, W, H), dev['radius'], -dev['depth'], 0, metal('#f1f0ec' if not dark else '#2a2a28', grain=0.18))
    f, ls, k = dev['field'], dev['list'], dev['keys']
    pocket = {'x': k['x'], 'y': k['y'], 'w': k['gap'] + k['size'] + 2 * k['inset'], 'h': k['size'] + 2 * k['inset']}
    for c, r, depth in ((f, f['r'], f['depth']), (ls, ls['r'], ls['depth']), (pocket, k['r'], k['depth'])):
        cut(slab, solid((c['x'], c['y'], c['w'], c['h']), r, -depth, 5))
    # after the cuts, so the seats' lips are milled like the outer edge; without loop slide, as sliding along
    # the cuts' long split of the face folds it at the corner into a flipped triangle, a dark line on the face
    mod = slab.modifiers.new('edge', 'BEVEL')
    mod.width, mod.segments, mod.limit_method, mod.angle_limit, mod.loop_slide = 2.4, 1, 'ANGLE', math.radians(40), False

    # its wall far enough back that the sun clears it
    sweep((0.86, 0.005, 95) if not dark else (0.25, 0.004, 95), wall=20, radius=1.0, height=12)
    # the sun through a window out of frame: its patch lies round the slab, its edges on another
    # diagonal than the slab's, and the slab's shadow falls in it, down and to the right
    win = dev['window']
    L = toward(dev['light']['az'], dev['light']['el'])
    hw, hh, rot = win['w'] / 200, win['h'] / 200, math.radians(win['rot'])
    hole = [(x * math.cos(rot) - y * math.sin(rot), x * math.sin(rot) + y * math.cos(rot)) for x, y in ((hw, hh), (-hw, hh), (-hw, -hh), (hw, -hh))]
    target = local @ Vector((W / 2, -H / 2, 0))
    at = Vector((target.x, target.y, 0)) + Vector((win['x'], win['y'], 0)) / 100 + 4.0 * L
    across(flag([hole], 60), L, at)
    sun, world = (3.2, 0.5) if not dark else (6, 0.02)
    light('SUN', at + 10 * L, at, sun, angle=1.2)

    def bake():
        """
        The light on the seats' floors, where the page lays the live field and results: a map of the
        face that multiplies the parts' colours, in the screen's encoding the page blends in
        """
        for ob in scene.objects:
            ob.select_set(False)
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new()
        face = bm.faces.new([bm.verts.new((u * W, (v - 1) * H, -2.8)) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1))])
        for loop, (u, v) in zip(face.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
            loop[uv].uv = (u, v)
        m = stock(oklch(1, 0, 0), 1, sheen=0)
        img = bpy.data.images.new('face', W * 2, H * 2, float_buffer=True)
        node = m.node_tree.nodes.new('ShaderNodeTexImage')
        node.image = img
        m.node_tree.nodes.active = node
        plane = mesh('face', bm, m)
        plane.matrix_world = local
        plane.select_set(True)
        bpy.context.view_layer.objects.active = plane
        scene.cycles.samples = 256
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0)
        lit = pixels(img)[..., :3].mean(-1)
        lit = (lit + np.roll(lit, 1, 0) + np.roll(lit, -1, 0) + np.roll(lit, 1, 1) + np.roll(lit, -1, 1)) / 5
        gray = np.minimum(np.maximum(lit, 0) ** (1 / 2.2), 1)
        save(np.dstack([gray, gray, gray, np.ones_like(gray)]).astype(np.float32), beside('details-face'), 'WEBP', 'RGB', '8')

    # the sun lights the face evenly, so the wide pose's map serves both frames
    if job['frame'] == 'wide':
        after = bake

elif job['set'] in ('write', 'layers'):
    run(f"{job['set']}.py")

elif job['set'] == 'generate':
    # square on to the monitor, floating before a wall: a soft key from the upper left draws its
    # shadow on the wall, offset down and to the right, so the face reads as a body in space
    sweep((0.82, 0.006, 95), wall=2.6, radius=0.9, height=12)
    for b in job['bodies']:
        corners = [(-1, 0), (1, 0), (1, 1), (-1, 1)]
        front = [face_point(b, u * b['w'] / 2, v * b['h']) for u, v in corners]
        back = [face_point({**b, 'push': -24}, u * b['w'] / 2, v * b['h']) for u, v in corners]
        bm = bmesh.new()
        bmesh.ops.convex_hull(bm, input=[bm.verts.new(c) for c in front + back])
        caster = mesh('monitor', bm, stock(oklch(0.9, 0.006, 95), 0.6))
        caster.visible_camera = caster.visible_glossy = False
    L = toward(222, 34)
    power, world = (1700, 0.2) if not dark else (160, 0.005)
    light('AREA', centre + 12 * L, centre, power, size=1.0)

elif job['set'] == 'agents':
    power, world = (6400, 0.74) if not dark else (900, 0.02)
    sweep((0.92, 0.0055, 95), wall=4.2, radius=1.2, height=12)
    # near the camera's own direction, so the reader's shadow falls behind it, out of sight
    L = toward(242, 52)
    aim = floor + Vector((0.4, 1.4, 0))
    across(perforated(0.2, 0.06), L, aim + 3.0 * L)
    cone = 2 * math.degrees(math.atan(4.0 / 16.0))
    light('SPOT', aim + 16.0 * L, aim, power, angle=cone, blend=0.9, radius=0.3)

elif job['set'] == 'features':
    # sized and hung by the console's width, so both frames fall off alike
    sweep((0.72, 0.006, 95), wall=past_frame(), radius=1.4, height=12)
    w = job['bodies'][0]['w'] / 100
    rise = 0.9 * w
    power, world = (10 * rise ** 2, 0.2) if not dark else (2.28 * rise ** 2, 0.005)
    at = Vector((centre.x + 0.12 * w, max(c.y for c in corners) + 0.15 * w, 0))
    light('AREA', at + Vector((0, 0, rise)), at, power, size=0.6 * w)

elif job['set'] == 'stack':
    # the cone is the ellipse the floor cuts from a circle round the board's centre as the camera
    # sees it, so on screen the disc is round
    sweep((0.9, 0.0058, 95), wall=past_frame(), radius=1.4, height=12)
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
    # a gallery: the sets' seamless room, its floor polished, and the works as prints seated in milled
    # plates of the machines' body standing off the wall, each under an accent at the museum angle
    # (30 degrees off the wall's plane) aimed a little low, so its hot spot lies on the work
    g = job['hang']
    tree = sweep((0.9, 0.005, 95) if not dark else (0.3, 0.004, 95), wall=0, radius=0.9, height=14).active_material.node_tree
    height = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Position'], height.inputs[0])
    gloss = tree.nodes.new('ShaderNodeMapRange')
    gloss.inputs['From Max'].default_value = 0.6
    # glossier, the grazing reflection draws each shadow edge on the wall down the floor as a line
    gloss.inputs['To Min'].default_value = 0.3
    gloss.inputs['To Max'].default_value = 0.95
    tree.links.new(height.outputs['Z'], gloss.inputs['Value'])
    tree.links.new(gloss.outputs['Result'], tree.nodes['Principled BSDF'].inputs['Roughness'])

    body = metal('#f1f0ec' if not dark else '#2a2a28', grain=0.18)
    seat = metal('#e2e0da' if not dark else '#1d1d1c', grain=0.12)

    def slab(cx, cz, w, h, y0, y1, radius, edge, m):
        """a milled plate in the wall's plane: a rounded rectangle, its front edge chamfered"""
        # not a `loft`: its faces' order sums the smoothed normals, and another order moves the render
        bm = bmesh.new()
        pts = []
        for qx, qz, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            ox, oz = cx + qx * (w / 2 - radius), cz + qz * (h / 2 - radius)
            for k in range(9):
                a = math.radians(a0 + 90 * k / 8)
                pts.append((ox + radius * math.cos(a), oz + radius * math.sin(a)))
        back = [bm.verts.new((x, y1, z)) for x, z in pts]
        front = [bm.verts.new((x, y0, z)) for x, z in pts]
        bm.faces.new(list(reversed(back)))
        bm.faces.new(front)
        for k in range(len(pts)):
            bm.faces.new([back[k], back[(k + 1) % len(pts)], front[(k + 1) % len(pts)], front[k]])
        ob = mesh('slab', bm, m)
        if edge:
            mod = ob.modifiers.new('edge', 'BEVEL')
            mod.width, mod.segments, mod.limit_method, mod.angle_limit = edge, 3, 'ANGLE', math.radians(60)
        for poly in ob.data.polygons:
            poly.use_smooth = True
        return ob

    P = 0.01
    prints = []
    for b in job['bodies']:
        cx, cz = b['x'] * P, (b['lift'] + b['h'] / 2) * P
        front, back = -b['z'] * P, -g['standoff'] * P
        slab(cx, cz, b['w'] * P, b['h'] * P, front, back, 0.03, 0.025, body)
        iw, ih = g['print']['w'] * P, g['print']['h'] * P
        slab(cx, cz, iw + 0.016, ih + 0.016, front - 0.002, front + 0.02, 0.006, 0, seat)
        prints.append((cx - iw / 2, cx + iw / 2, cz - ih / 2, cz + ih / 2, front - 0.004))
        # the standoffs' caps, white on white, on the margin grid
        for qx in (-1, 1):
            for qz in (-1, 1):
                r, m_ = g['cap'] * P, g['margin'] * P
                bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=0.04, vertices=32, rotation=(math.pi / 2, 0, 0),
                                                    location=(cx + qx * (b['w'] * P / 2 - m_ / 2), front - 0.02, cz + qz * (b['h'] * P / 2 - m_ / 2)))
                cap = bpy.context.active_object
                cap.data.materials.append(body)
                mod = cap.modifiers.new('edge', 'BEVEL')
                mod.width, mod.segments = r * 0.45, 4
                for poly in cap.data.polygons:
                    poly.use_smooth = True
    # the label's plate, under the front plate's left edge; the page draws its face
    first = job['bodies'][2]
    lb = g['label']
    lx = (first['x'] - first['w'] / 2 + lb['w'] / 2) * P
    lz = (first['lift'] - lb['below'] - lb['h'] / 2) * P
    slab(lx, lz, lb['w'] * P, lb['h'] * P, -(lb['standoff'] + lb['thick']) * P, -lb['standoff'] * P, 0.04, 0.012, body)

    # the front work's accent three times its neighbours', the room under a low wash and the sky; the
    # phone's lamps hang lower, so they burn less
    power, side, wash, world = (4600, 1500, 110, 0.05) if not dark else (8000, 2600, 260, 0.06)
    if job['frame'] == 'tall':
        power, side = power * 0.55, side * 0.55
    for k, b in enumerate(job['bodies']):
        tx = b['x'] * P
        tz = (b['lift'] + b['h'] / 2 - b['h'] * 0.25) * P
        rise = g['ceiling'] * P - tz
        src = Vector((tx - 0.25 * rise, -rise * math.tan(math.radians(30)), g['ceiling'] * P))
        cone = 2 * math.degrees(math.atan(b['w'] * P * 0.6 / (src - Vector((tx, 0, tz))).length))
        light('SPOT', src, (tx, 0, tz), power if k == 2 else side, angle=cone, blend=0.6 if k == 2 else 0.5, radius=0.06)
    strip = light('AREA', (0, -3.8, g['ceiling'] * P - 0.2), (0, 0, g['eye'] * P), wash, size=40).data
    strip.shape, strip.size_y, strip.spread = 'RECTANGLE', 0.3, math.radians(100)

    def overlay():
        """
        The light on the prints as one overlay the page lays over them: the prints rendered white and
        black give the light's falloff and the paper's sheen, so a picture `x` reads as
        x * (1 - a) + c * a with a = 1 - white + black and c = black / a, outside them clear
        """
        shots = []
        for tone in (1, 0):
            # matte paper: a gloss would veil the dark prints under the room's light
            m = stock((tone, tone, tone, 1), 0.8, 0.12)
            planes = []
            for x0, x1, z0, z1, y in prints:
                bm = bmesh.new()
                bm.faces.new([bm.verts.new(v) for v in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))])
                planes.append(mesh('print', bm, m))
            shots.append(render()[..., :3].mean(-1))
            for p_ in planes:
                bpy.data.objects.remove(p_)
        white, black = shots
        lit = white - black
        a = np.where(lit > 0.02, np.clip(1 - lit, 0, 1), 0)
        c = np.where(a > 0, np.clip(black / np.maximum(a, 1e-4), 0, 1), 0)
        rgba = np.dstack([c, c, c, a]).astype(np.float32)
        # the light is smooth, so half the set's size carries it
        hh, ww = rgba.shape[0] // 2 * 2, rgba.shape[1] // 2 * 2
        save(rgba[:hh, :ww].reshape(hh // 2, 2, ww // 2, 2, 4).mean((1, 3)), beside(f"proof-prints-{job['frame']}"), 'WEBP', 'RGBA', '8')

    after = overlay

elif job['set'] == 'showcase':
    sweep((0.9, 0.0058, 95), wall=4.4, radius=1.3, height=12)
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
    at = floor + Vector((-1.0, 0.7, 0)) + 5.0 * L
    across(flag(holes, 60), L, at)
    sun, world = (2.4, 0.76) if not dark else (0.42, 0.016)
    light('SUN', at + 10 * L, at, sun, angle=1.4)

elif job['set'] == 'blog':
    # a sun from the upper left through a window, its blind drawn over the top: the clear pane lights
    # the timeline standing square to the lens, its shadow falls on the wall close behind, down and to
    # the right, and the blind's slats stripe the wall over it
    sweep((0.88, 0.006, 95) if not dark else (0.3, 0.004, 95), wall=1.2, radius=0.6, height=14)
    for b in job['bodies']:
        # a few px inside the page's shell, so the floor it covers stays under the shell
        corners = [(-1, 0.02), (1, 0.02), (1, 0.98), (-1, 0.98)]
        front = [face_point({**b, 'push': -4}, u * (b['w'] / 2 - 6), v * b['h']) for u, v in corners]
        back = [face_point({**b, 'push': -56}, u * (b['w'] / 2 - 6), v * b['h']) for u, v in corners]
        bm = bmesh.new()
        bmesh.ops.convex_hull(bm, input=[bm.verts.new(c) for c in front + back])
        caster = mesh('timeline', bm, stock(oklch(0.9, 0.006, 95), 0.6))
        caster.visible_camera = caster.visible_glossy = False
    L = toward(228, 34)
    # sized by the timeline's width, so both frames show the same slats
    k = job['bodies'][0]['w'] / 546
    tilt = math.radians(-18)
    w, h = 12 * k, 11 * k

    def turned(pts):
        return [(x * math.cos(tilt) - y * math.sin(tilt), x * math.sin(tilt) + y * math.cos(tilt)) for x, y in pts]

    holes = [turned([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)])]
    for i in range(5):
        y = h / 2 + (0.12 + i * 0.3) * k
        holes.append(turned([(-w / 2, y), (w / 2, y), (w / 2, y + 0.17 * k), (-w / 2, y + 0.17 * k)]))
    at = centre + Vector((-2.5 * k, 0, -3 * k)) + 4.0 * L
    across(flag(holes, 60), L, at)
    sun, world = (2.6, 0.4) if not dark else (1.1, 0.016)
    light('SUN', at + 10 * L, at, sun, angle=1.2)

elif job['set'] == 'start':
    wall = 4.2
    sweep((0.9, 0.006, 95), wall=wall, radius=0.9, height=14)
    L = toward(236, 24)
    r = 1.8
    disc = [(r * math.cos(math.pi * i / 64), r * math.sin(math.pi * i / 64)) for i in range(128)]
    opening = flag([disc], 60)
    on_wall = Vector((-0.7, wall, 3.0) if job['frame'] == 'wide' else (-0.6, wall, 3.2))
    opening.location = on_wall + (wall + 6.0) / -L.y * L
    opening.rotation_euler = (math.radians(90), 0, 0)
    sun, world = (1.9, 0.9) if not dark else (0.6, 0.018)
    light('SUN', opening.location + 10 * L, opening.location, sun, angle=0.4)

# key and fill are the same white, so a shadow only darkens and a highlight goes toward the body's
# white
scene.world = bpy.data.worlds.new('world')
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
# in the fitted sensor's width
camera.data.shift_y = cam.get('shift', 0) / cam['w']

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

px = render()
h, w = px.shape[:2]
if after:
    after()
# baked bodies' walls and shadows as the page draws them, blended as the browser blends, in sRGB
if job.get('shell'):
    over = load(job['shell'])
    if over.shape[:2] != (h, w):
        raise ValueError(f'the shell is {over.shape[1::-1]}, the render {(w, h)}')
    px[..., :3] += (over[..., :3] - px[..., :3]) * over[..., 3:]
# A grain shared by the three channels, so it adds no chroma, kept unrounded in a 10-bit AVIF: it
# breaks up the screen's 8-bit rounding, which bands the neutral falloffs into hue-shifted stripes,
# and survives the browser's downscale and the codec, at a quality whose loss is only in its pattern.
grain = np.random.default_rng(0).random((h, w), np.float32) - 0.5
for _ in range(2):
    grain = (np.roll(grain, 1, 0) + grain + np.roll(grain, -1, 0)) / 3
    grain = (np.roll(grain, 1, 1) + grain + np.roll(grain, -1, 1)) / 3
px[..., :3] += (grain * (0.9 / 255 / grain.std()))[..., None]
save(np.clip(px, 0, 1), job['out'], 'AVIF', 'RGB', '10', 85)
