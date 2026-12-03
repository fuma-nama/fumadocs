# The write set, run by `scene.py` in its namespace: the hero's machine lying on its back on the
# floor, built in 3D from the hero's parts as the page lays them out (`job['parts']`), the prints on
# them (legends, holes, scales) laid from above as the hero draws them (`job['face']`), and a slot in
# its front wall for the page's card, which the page draws.
p = job['bodies'][0]
mach, crd, mm = p['machine'], p['card'], p['mm']
MW, MH, D = mach['w'], mach['h'], mach['depth']
o = face_point(p, 0, 0)
# the face's frame in mm: x right from its left edge, y down from its top edge, z out of it
face = (Matrix.Translation(o) @ Matrix((
    (*(face_point(p, 1, 0) - o), 0), (*(face_point(p, 0, 1) - o), 0),
    (*(face_point({**p, 'push': 1}, 0, 0) - o), 0), (0, 0, 0, 1))).transposed()
    @ Matrix.Translation((-p['w'] / 2, p['h'], 0)) @ Matrix.Diagonal((mm, -mm, mm, 1)))


def rrect(w, h, r, seg=12):
    r = max(min(r, w / 2, h / 2), 1e-3)
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            q = (cx + r * math.cos(a), cy + r * math.sin(a))
            if not pts or (Vector(q) - Vector(pts[-1])).length > 1e-6:
                pts.append(q)
    if (Vector(pts[0]) - Vector(pts[-1])).length < 1e-6:
        pts.pop()
    return pts


def outline(w, h, r, seg=12):
    """a rounded rect shrunk by an inset, keeping its corners concentric"""
    return lambda inset: rrect(w - 2 * inset, h - 2 * inset, max(r - inset, 1e-3), seg)


def rim(z0, z1, top=0.0, foot=0.0, n=6):
    """(inset, z) up a wall from z0 to z1, its foot and top rounded"""
    pts = [(foot * (1 - math.sin(math.radians(90 * i / n))), z0 + foot * (1 - math.cos(math.radians(90 * i / n)))) for i in range(n + 1)] if foot else [(0, z0)]
    pts += [(top * (1 - math.cos(math.radians(90 * i / n))), z1 - top * (1 - math.sin(math.radians(90 * i / n)))) for i in range(n + 1)] if top else [(0, z1)]
    return pts


def loft(bm, shape, profile, at, m=None):
    """rings of `shape(inset)` at each (inset, z) of `profile`, round (x, y) in the face's mm, or in `m`"""
    m = m or face @ Matrix.Translation((at[0], at[1], 0)) @ Matrix.Diagonal((1, -1, 1, 1))
    rings = [[bm.verts.new(m @ Vector((x, y, z))) for x, y in shape(i)] for i, z in profile]
    bm.faces.new(list(reversed(rings[0])))
    for a, b in zip(rings, rings[1:]):
        for k in range(len(a)):
            bm.faces.new((a[k - 1], a[k], b[k], b[k - 1]))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)


def solid(name, shape, profile, at, mats=(), m=None):
    bm = bmesh.new()
    loft(bm, shape, profile, at, m)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = len(e.link_faces) != 2 or e.calc_face_angle() < math.radians(32)
    uv = bm.loops.layers.uv.new()
    inv = face.inverted()
    for f in bm.faces:
        for loop in f.loops:
            q = inv @ loop.vert.co
            loop[uv].uv = (q.x / MW, 1 - q.y / MH)
    ob = mesh(name, bm)
    for m_ in mats:
        ob.data.materials.append(m_)
    return ob


decal = bpy.data.images.load(job['face'])


def finish(name, color, rough=0.5, grain=0.0, printed=True, lift=None):
    """the family's bead-blasted stock, with what the hero prints on it, its marks no darker than `lift`"""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = 0.45
    if printed:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = decal
        tex.interpolation = 'Cubic'
        tex.extension = 'CLIP'
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['A'].default_value = hex_linear(color)
        nt.links.new(tex.outputs['Alpha'], mix.inputs['Factor'])
        ink = tex.outputs['Color']
        if lift:
            up = nt.nodes.new('ShaderNodeMix')
            up.data_type, up.blend_type = 'RGBA', 'LIGHTEN'
            up.inputs['Factor'].default_value = 1
            nt.links.new(ink, up.inputs['A'])
            up.inputs['B'].default_value = hex_linear(lift)
            ink = up.outputs['Result']
        nt.links.new(ink, mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = hex_linear(color)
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


# the hero's black edition engraves its dial in black, which the set's key loses in the body's dark:
# its marks are lifted to the fader's scale
lift = '#8d8b84' if dark else None
BODY = finish('body', '#2a2a28' if dark else '#f1f0ec', grain=0.18, lift=lift)
CAP = finish('cap', '#31312f' if dark else '#f4f3ef', rough=0.48, grain=0.06, lift=lift)
GLASS = finish('glass', '#040405', rough=0.08)
HOLE = finish('hole', '#0c0c0d' if not dark else '#050505', rough=0.8, printed=False)
GRAPHITE = finish('graphite', '#d9d7d0' if dark else '#262627', rough=0.45, printed=False)

parts = job['parts']
# a boss sits on the boss whose box holds it: a cap on its base, a dial on its collar
for q in parts:
    q['cx'], q['cy'] = q['x'] + q['w'] / 2, q['y'] + q['h'] / 2
    q['base'] = 0.0
for q in parts:
    if 'boss' not in q['kind']:
        continue
    for under in parts:
        if under is not q and 'boss' in under['kind'] and under['w'] > q['w'] and abs(under['cx'] - q['cx']) < 0.01 and abs(under['cy'] - q['cy']) < 0.01:
            q['base'] = max(q['base'], under['z'])

body = solid('body', outline(MW, MH, mach['radius'], 16), rim(-D, 0, top=1.1, foot=1.6), (MW / 2, MH / 2), [BODY, HOLE])

# what the body's cut leaves takes the hole's dark: seats, tracks and the card's slot
bm = bmesh.new()
for q in parts:
    kind = q['kind']
    if 'glass' in kind:
        loft(bm, outline(q['w'] + 0.4, q['h'] + 0.4, q['r'] + 0.2), [(0, -1.4), (0, 1)], (q['cx'], q['cy']))
    elif 'slot' in kind:
        loft(bm, outline(q['w'], q['h'], q['r']), [(0, -2.2), (0, 1)], (q['cx'], q['cy']))
    elif 'key' in kind:
        loft(bm, outline(q['w'], q['h'], q['r']), [(0, -2), (0, 1)], (q['cx'], q['cy']))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
cutter = mesh('cut', bm)
cutter.data.materials.append(HOLE)
cutter.data.materials.append(HOLE)
for poly in cutter.data.polygons:
    poly.material_index = 1
cutter.hide_render = True

# the card's slot: a mouth round the connector, chamfered half a millimetre to catch the light
sw, sh = crd['neck'] + 2 * crd['gap'], crd['thick'] + 2 * crd['gap']
sz = -D + crd['lift'] + crd['thick'] / 2
bm = bmesh.new()
m = face @ Matrix.Translation((crd['x'], MH, sz)) @ Matrix.Rotation(math.radians(90), 4, 'X')
rings = [[bm.verts.new(m @ Vector((x, y, z))) for x, y in rrect(sw - 2 * i, sh - 2 * i, 0.4)] for i, z in ((-0.5, -2), (-0.5, 0), (0, 0.5), (0, crd['tongue'] + 4))]
bm.faces.new(list(reversed(rings[0])))
for a, b_ in zip(rings, rings[1:]):
    for k in range(len(a)):
        bm.faces.new((a[k - 1], a[k], b_[k], b_[k - 1]))
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
mouth = mesh('mouth', bm)
mouth.data.materials.append(HOLE)
mouth.data.materials.append(HOLE)
for poly in mouth.data.polygons:
    poly.material_index = 1
mouth.hide_render = True
# the light by the slot: a lens in a hole in the wall, which the page lights
led = p['led']
bm = bmesh.new()
m = face @ Matrix.Translation((led['x'], MH, led['z'] - D)) @ Matrix.Rotation(math.radians(90), 4, 'X')
rings = [[bm.verts.new(m @ Vector((x, y, z))) for x, y in rrect(2 * (led['r'] + 0.15), 2 * (led['r'] + 0.15), led['r'] + 0.15, 8)] for z in (-1, 0.6)]
bm.faces.new(list(reversed(rings[0])))
for a, b_ in zip(rings, rings[1:]):
    for k in range(len(a)):
        bm.faces.new((a[k - 1], a[k], b_[k], b_[k - 1]))
bm.faces.new(rings[-1])
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
hole = mesh('led', bm)
hole.data.materials.append(HOLE)
hole.data.materials.append(HOLE)
for poly in hole.data.polygons:
    poly.material_index = 1
hole.hide_render = True
LENS = finish('lens', '#121110' if dark else '#2c2826', rough=0.2, printed=False)
bm = bmesh.new()
m = face @ Matrix.Translation((led['x'], MH - 0.3, led['z'] - D)) @ Matrix.Rotation(math.radians(90), 4, 'X')
ring = [bm.verts.new(m @ Vector((x, y, 0))) for x, y in rrect(2 * led['r'], 2 * led['r'], led['r'], 8)]
bm.faces.new(ring)
lens = mesh('lens', bm, LENS)

# the key on the face's front margin, in a seat
key = p['eject']
at = (key['x'], key['y'])
bm = bmesh.new()
loft(bm, outline(key['w'] + 0.6, key['h'] + 0.6, (key['h'] + 0.6) / 2), [(0, -1.6), (0, 1)], at)
seat = mesh('seat', bm)
seat.data.materials.append(HOLE)
seat.data.materials.append(HOLE)
for poly in seat.data.polygons:
    poly.material_index = 1
seat.hide_render = True
solid('eject', outline(key['w'], key['h'], key['h'] / 2), rim(-1.6, key['rise'], top=0.8), at, [CAP])

for c in (cutter, mouth, hole, seat):
    mod = body.modifiers.new('cut', 'BOOLEAN')
    mod.operation, mod.solver, mod.object = 'DIFFERENCE', 'EXACT', c

for q in parts:
    kind, at = q['kind'], (q['cx'], q['cy'])
    if 'key' in kind:
        # a cap 0.2 mm in from its seat, its shoulder rounded and its top dished
        w, h = q['w'] - 0.4, q['h'] - 0.4
        half = min(w, h) / 2
        prof = rim(-2, 1, top=0.95)
        for i in range(1, 9):
            t = i / 8
            prof.append((0.95 + (half - 0.95 - 0.05) * t, 1 - 0.28 * (1 - (1 - t) ** 2)))
        solid('key', outline(w, h, half, 16), prof, at, [CAP])
    elif 'boss' in kind:
        top = {'knob': 0.6, 'collar': 0.3, 'encoderCollar': 0.3}
        f = next((v for k, v in top.items() if k in kind), 0.45)
        solid('boss', outline(q['w'], q['h'], q['w'] / 2, 24), rim(q['base'] - 0.1, q['z'], top=f), at, [CAP])
    elif 'fader' in kind:
        solid('fader', outline(q['w'], q['h'], q['r']), rim(-2, q['z'], top=0.6), at, [CAP])
        solid('line', outline(0.55, 5.2, 0.27), [(0, q['z'] - 0.1), (0, q['z'] + 0.03)], at, [GRAPHITE])
    elif 'thumb' in kind:
        solid('thumb', outline(q['w'], q['h'], q['r']), rim(-1.4, q['z'], top=0.45), at, [CAP])
    elif 'glass' in kind:
        solid('glass', outline(q['w'], q['h'], q['r']), rim(-1.4, -0.08, top=0.25), at, [GLASS])

sweep(stock((0.94 if not dark else 0.08, 0.0055, 95), 0.95), wall=60, radius=1, height=1)
L = toward(p['light']['az'] + p.get('turn', 0), p['light']['el'])
# the dark edition's key pools on the card. The light edition's stands far off, its hot spot between
# the card and the log, so the floor under the log lies even and a little lighter than the page, and
# the machine and the frame's edges fall off: the card is the brightest thing, beside the darkest
# shadows at its root
ahead, far, cone, blend, power = (20, 24, 32, 0.6, 3.7) if dark else (100, 60, 18, 1.0, 3.6)
aim = face @ Vector((crd['x'], MH + ahead, -D))
spot = power * 4 * math.pi * far ** 2
world = 0.09 if not dark else 0.03
light('SPOT', aim + far * L, aim, spot, angle=cone, blend=blend, radius=far * math.tan(math.radians(p['light']['angle'] / 2)))
