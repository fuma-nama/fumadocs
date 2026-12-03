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


def hex_linear(h):
    c = [int(h[k:k + 2], 16) / 255 for k in (1, 3, 5)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c) + (1,)


def metal(color, bump):
    """the machines' body, bead-blasted: a fine even grain in the normal"""
    m = bpy.data.materials.new('metal')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hex_linear(color)
    b.inputs['Roughness'].default_value = 0.5
    b.inputs['Specular IOR Level'].default_value = 0.45
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 900
    n.inputs['Detail'].default_value = 2
    bp = nt.nodes.new('ShaderNodeBump')
    bp.inputs['Strength'].default_value = bump
    bp.inputs['Distance'].default_value = 0.004
    nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
    nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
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


def sweep(mat, wall, radius, height, span=60.0):
    prof = [(-span, 0.0)]
    for i in range(49):
        a = math.pi / 2 * i / 48
        prof.append((wall - radius + radius * math.sin(a), radius - radius * math.cos(a)))
    prof.append((wall, height))
    bm = bmesh.new()
    rows = [[bm.verts.new((-span, y, z)), bm.verts.new((span, y, z))] for y, z in prof]
    for a, b in zip(rows, rows[1:]):
        bm.faces.new([a[0], a[1], b[1], b[0]])
    ob = mesh('sweep', bm, mat)
    for poly in ob.data.polygons:
        poly.use_smooth = True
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
after = None
fstop = None
quality = 90
if job['set'] == 'details':
    # the dialog milled from one slab of the machines' body: its seats and pocket empty, as the page
    # lays the live field, results and caps in them
    p = job['bodies'][0]
    dev = p['device']
    W, H = p['w'], p['h']
    o = face_point(p, 0, 0)
    # the face's frame: x right from its left edge, y up from its top edge, z out of it, in px
    local = Matrix.Translation(o) @ Matrix((
        (*(face_point(p, 1, 0) - o), 0), (*(face_point(p, 0, 1) - o), 0),
        (*(face_point({**p, 'push': 1}, 0, 0) - o), 0), (0, 0, 0, 1))).transposed() @ Matrix.Translation((-W / 2, H, 0))

    def solid(rect, r, z0, z1, m=None):
        """a rounded rect in the page's px, from its top left, y down"""
        x, y, w, h = rect
        r = min(r, w / 2, h / 2)
        pts = []
        for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            cx, cy = x + w / 2 + qx * (w / 2 - r), -y - h / 2 + qy * (h / 2 - r)
            pts += [(cx + r * math.cos(math.radians(a0 + 90 * k / 8)), cy + r * math.sin(math.radians(a0 + 90 * k / 8))) for k in range(9)]
        bm = bmesh.new()
        lo = [bm.verts.new((u, v, z0)) for u, v in pts]
        hi = [bm.verts.new((u, v, z1)) for u, v in pts]
        bm.faces.new(list(reversed(lo)))
        bm.faces.new(hi)
        for k in range(len(pts)):
            bm.faces.new([lo[k - 1], lo[k], hi[k], hi[k - 1]])
        ob = mesh('part', bm, m)
        ob.matrix_world = local
        return ob

    slab = solid((0, 0, W, H), dev['radius'], -dev['depth'], 0, metal('#f1f0ec' if not dark else '#2a2a28', 0.18))
    f, ls, k = dev['field'], dev['list'], dev['keys']
    pocket = {'x': k['x'], 'y': k['y'], 'w': k['gap'] + k['size'] + 2 * k['inset'], 'h': k['size'] + 2 * k['inset']}
    for c, r, depth in ((f, f['r'], f['depth']), (ls, ls['r'], ls['depth']), (pocket, k['r'], k['depth'])):
        cutter = solid((c['x'], c['y'], c['w'], c['h']), r, -depth, 5)
        cutter.hide_render = True
        mod = slab.modifiers.new('cut', 'BOOLEAN')
        mod.operation, mod.solver, mod.object = 'DIFFERENCE', 'EXACT', cutter
    # after the cuts, so the seats' lips are milled like the outer edge
    mod = slab.modifiers.new('edge', 'BEVEL')
    mod.width, mod.segments, mod.limit_method, mod.angle_limit = 2.4, 1, 'ANGLE', math.radians(40)

    sweep(stock((0.86, 0.005, 95) if not dark else (0.25, 0.004, 95), 0.95), wall=2.4, radius=1.0, height=12)
    # one key from the upper left, the slab's shadow falling on the room at its right. In the light
    # edition it hangs far off and open, so the face is lit evenly and the room is a lit room; in the
    # dark it hangs nearer, gridded, so the room falls off round the graphite slab and its chamfers
    # catch the light
    far, size, power, spread, world = (30, 2, 8400, 180, 0.3) if not dark else (12, 3, 200, 40, 0.02)
    target = local @ Vector((W / 2, -H / 2, 0))
    key = light('AREA', target + far * toward(dev['light']['az'], dev['light']['el']), target, power, size=size)
    key.data.spread = math.radians(spread)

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
        m = stock((1, 0, 0), 1, sheen=0)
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
        px = np.empty(W * 2 * H * 2 * 4, np.float32)
        img.pixels.foreach_get(px)
        lit = px.reshape(H * 2, W * 2, 4)[..., :3].mean(-1)
        lit = (lit + np.roll(lit, 1, 0) + np.roll(lit, -1, 0) + np.roll(lit, 1, 1) + np.roll(lit, -1, 1)) / 5
        gray = np.minimum(np.maximum(lit, 0) ** (1 / 2.2), 1)
        rgba = np.dstack([gray, gray, gray, np.ones_like(gray)]).astype(np.float32)
        out = bpy.data.images.new('map', W * 2, H * 2, alpha=False, float_buffer=True)
        out.colorspace_settings.name = 'Non-Color'
        out.pixels.foreach_set(rgba.ravel())
        s_ = scene.render.image_settings
        s_.file_format, s_.color_mode, s_.color_depth, s_.quality = 'WEBP', 'RGB', '8', 90
        out.save_render(job['out'].replace(f"details-{job['frame']}", 'details-face').replace('.avif', '.webp'), scene=scene)
        s_.file_format, s_.color_mode, s_.color_depth = 'PNG', 'RGB', '16'

    # both frames see the one pose under the one light
    if job['frame'] == 'wide':
        after = bake

elif job['set'] == 'write':
    exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'write.py')).read())

elif job['set'] == 'generate':
    # square on to the monitor, floating before a wall: a soft key from the upper left draws its
    # shadow on the wall, offset down and to the right, so the face reads as a body in space
    wall = 2.6
    sweep(stock((0.82, 0.006, 95), 0.95), wall=wall, radius=0.9, height=12)
    for b in job['bodies']:
        corners = [(-1, 0), (1, 0), (1, 1), (-1, 1)]
        front = [face_point(b, u * b['w'] / 2, v * b['h']) for u, v in corners]
        back = [face_point({**b, 'push': -24}, u * b['w'] / 2, v * b['h']) for u, v in corners]
        bm = bmesh.new()
        bmesh.ops.convex_hull(bm, input=[bm.verts.new(c) for c in front + back])
        caster = mesh('monitor', bm, stock((0.9, 0.006, 95), 0.6))
        caster.visible_camera = caster.visible_glossy = False
    L = toward(222, 34)
    power, world = (1700, 0.2) if not dark else (160, 0.005)
    light('AREA', centre + 12 * L, centre, power, size=1.0)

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
    # a gallery: the sets' seamless room, its floor polished, and the works as prints seated in milled
    # plates of the machines' body standing off the wall, each under an accent at the museum angle
    # (30 degrees off the wall's plane) aimed a little low, so its hot spot lies on the work
    g = job['hang']
    room = stock((0.9, 0.005, 95) if not dark else (0.3, 0.004, 95), 0.95)
    tree = room.node_tree
    bsdf = tree.nodes['Principled BSDF']
    height = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(tree.nodes.new('ShaderNodeNewGeometry').outputs['Position'], height.inputs[0])
    gloss = tree.nodes.new('ShaderNodeMapRange')
    gloss.inputs['From Max'].default_value = 0.6
    # glossier, the grazing reflection draws each shadow edge on the wall down the floor as a line
    gloss.inputs['To Min'].default_value = 0.3
    gloss.inputs['To Max'].default_value = 0.95
    tree.links.new(height.outputs['Z'], gloss.inputs['Value'])
    tree.links.new(gloss.outputs['Result'], bsdf.inputs['Roughness'])
    sweep(room, wall=0, radius=0.9, height=14)

    body = metal('#f1f0ec' if not dark else '#2a2a28', 0.18)
    seat = metal('#e2e0da' if not dark else '#1d1d1c', 0.12)

    def slab(cx, cz, w, h, y0, y1, radius, edge, m):
        """a milled plate in the wall's plane: a rounded rectangle, its front edge chamfered"""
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
    strip = bpy.data.lights.new('wash', 'AREA')
    strip.shape, strip.size, strip.size_y, strip.energy = 'RECTANGLE', 40, 0.3, wash
    strip.spread = math.radians(100)
    ob = bpy.data.objects.new('wash', strip)
    scene.collection.objects.link(ob)
    ob.location = (0, -3.8, g['ceiling'] * P - 0.2)
    ob.rotation_euler = (Vector((0, 0, g['eye'] * P)) - ob.location).to_track_quat('-Z', 'Y').to_euler()

    def overlay():
        """
        The light on the prints as one overlay the page lays over them: the prints rendered white and
        black give the light's falloff and the paper's sheen, so a picture `x` reads as
        x * (1 - a) + c * a with a = 1 - white + black and c = black / a, outside them clear
        """
        shots = []
        for tone in (1, 0):
            m = bpy.data.materials.new('print')
            m.use_nodes = True
            pb = m.node_tree.nodes['Principled BSDF']
            pb.inputs['Base Color'].default_value = (tone, tone, tone, 1)
            # matte paper: a gloss would veil the dark prints under the room's light
            pb.inputs['Roughness'].default_value = 0.8
            pb.inputs['Specular IOR Level'].default_value = 0.12
            planes = []
            for x0, x1, z0, z1, y in prints:
                bm = bmesh.new()
                bm.faces.new([bm.verts.new(v) for v in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))])
                planes.append(mesh('print', bm, m))
            with tempfile.TemporaryDirectory() as tmp:
                scene.render.filepath = os.path.join(tmp, 'probe.png')
                bpy.ops.render.render(write_still=True)
                img = bpy.data.images.load(scene.render.filepath)
                img.colorspace_settings.name = 'Non-Color'
                px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
                img.pixels.foreach_get(px)
                shots.append(px.reshape(img.size[1], img.size[0], 4)[..., :3].mean(-1))
            for p_ in planes:
                bpy.data.objects.remove(p_)
        white, black = shots
        lit = white - black
        a = np.where(lit > 0.02, np.clip(1 - lit, 0, 1), 0)
        c = np.where(a > 0, np.clip(black / np.maximum(a, 1e-4), 0, 1), 0)
        rgba = np.dstack([c, c, c, a]).astype(np.float32)
        # the light is smooth, so half the set's size carries it
        hh, ww = rgba.shape[0] // 2 * 2, rgba.shape[1] // 2 * 2
        rgba = rgba[:hh, :ww].reshape(hh // 2, 2, ww // 2, 2, 4).mean((1, 3))
        img = bpy.data.images.new('prints', rgba.shape[1], rgba.shape[0], alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(rgba.ravel())
        s_ = scene.render.image_settings
        s_.file_format, s_.color_mode, s_.color_depth, s_.quality = 'WEBP', 'RGBA', '8', 90
        img.save_render(job['out'].replace(f"proof-{job['frame']}", f"proof-prints-{job['frame']}").replace('.avif', '.webp'), scene=scene)
        s_.file_format, s_.color_mode, s_.color_depth = 'PNG', 'RGB', '16'

    after = overlay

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
# in the fitted sensor's width
camera.data.shift_y = cam.get('shift', 0) / cam['w']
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
if after:
    after()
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
