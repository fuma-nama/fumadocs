# The hero's machine for the sets that build it (`write.py`, `layers.py`), run first in their
# namespace: solids laid on a body's face in mm, the family's finishes with what the hero prints on
# its parts (`job['face']`), and the hero's parts as the page lays them out (`job['parts']`).
mach = job['bodies'][0]['machine']
MW, MH = mach['w'], mach['h']


def frame(p):
    """a body's face in mm, its y down from its top edge"""
    return face_frame(p) @ Matrix.Diagonal((p['mm'], -p['mm'], p['mm'], 1))


def on(face, at):
    """the face's frame moved to `at`, its y up"""
    return face @ Matrix.Translation((at[0], at[1], 0)) @ Matrix.Diagonal((1, -1, 1, 1))


def outline(w, h, r, seg=12):
    """a rounded rect shrunk by an inset, keeping its corners concentric"""
    return lambda inset: rrect(w - 2 * inset, h - 2 * inset, max(r - inset, 1e-3), seg)


def rim(z0, z1, top=0.0, foot=0.0, n=6):
    """(inset, z) up a wall from z0 to z1, its foot and top rounded"""
    pts = [(foot * (1 - math.sin(math.radians(90 * i / n))), z0 + foot * (1 - math.cos(math.radians(90 * i / n)))) for i in range(n + 1)] if foot else [(0, z0)]
    pts += [(top * (1 - math.cos(math.radians(90 * i / n))), z1 - top * (1 - math.sin(math.radians(90 * i / n)))) for i in range(n + 1)] if top else [(0, z1)]
    return pts


def solid(name, shape, profile, face, at, mats=()):
    """a loft round `at` on the face, smooth up to its creases, mapped to the face's prints"""
    bm = bmesh.new()
    loft(bm, shape, profile, on(face, at))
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
    return mesh(name, bm, *mats)


decal = bpy.data.images.load(job['face'])


def printed(color, rough=0.5, grain=0.0, lift=None):
    """the family's stock with what the hero prints on it, its marks no darker than `lift`"""
    m = metal(color, rough, grain)
    nt = m.node_tree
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
    nt.links.new(mix.outputs['Result'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    return m


# the hero's black edition engraves its dial in black, which the set's key loses in the body's dark:
# its marks are lifted to the fader's scale
lift = '#8d8b84' if dark else None
BODY = printed('#2a2a28' if dark else '#f1f0ec', grain=0.18, lift=lift)
CAP = printed('#31312f' if dark else '#f4f3ef', rough=0.48, grain=0.06, lift=lift)
GLASS = printed('#040405', rough=0.08)
HOLE = metal('#0c0c0d' if not dark else '#050505', rough=0.8)
GRAPHITE = metal('#d9d7d0' if dark else '#262627', rough=0.45)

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


def cutter(name, bm):
    """a cut in a body, what it leaves taking the hole's dark"""
    c = mesh(name, bm, HOLE, HOLE)
    for poly in c.data.polygons:
        poly.material_index = 1
    return c


def shell(face, depth):
    """the hero's body, `depth` mm deep, its seats, tracks and slots cut"""
    body = solid('body', outline(MW, MH, mach['radius'], 16), rim(-depth, 0, top=1.1, foot=1.6), face, (MW / 2, MH / 2), [BODY, HOLE])
    bm = bmesh.new()
    for q in parts:
        kind, m = q['kind'], on(face, (q['cx'], q['cy']))
        if 'glass' in kind:
            loft(bm, outline(q['w'] + 0.4, q['h'] + 0.4, q['r'] + 0.2), [(0, -1.4), (0, 1)], m)
        elif 'slot' in kind:
            loft(bm, outline(q['w'], q['h'], q['r']), [(0, -2.2), (0, 1)], m)
        elif 'key' in kind:
            loft(bm, outline(q['w'], q['h'], q['r']), [(0, -2), (0, 1)], m)
    cut(body, cutter('cut', bm))
    return body


def controls(face):
    """the hero's keys, knobs, fader and glass on the face"""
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
            solid('key', outline(w, h, half, 16), prof, face, at, [CAP])
        elif 'boss' in kind:
            top = {'knob': 0.6, 'collar': 0.3, 'encoderCollar': 0.3}
            f = next((v for k, v in top.items() if k in kind), 0.45)
            solid('boss', outline(q['w'], q['h'], q['w'] / 2, 24), rim(q['base'] - 0.1, q['z'], top=f), face, at, [CAP])
        elif 'fader' in kind:
            solid('fader', outline(q['w'], q['h'], q['r']), rim(-2, q['z'], top=0.6), face, at, [CAP])
            solid('line', outline(0.55, 5.2, 0.27), [(0, q['z'] - 0.1), (0, q['z'] + 0.03)], face, at, [GRAPHITE])
        elif 'thumb' in kind:
            solid('thumb', outline(q['w'], q['h'], q['r']), rim(-1.4, q['z'], top=0.45), face, at, [CAP])
        elif 'glass' in kind:
            solid('glass', outline(q['w'], q['h'], q['r']), rim(-1.4, -0.08, top=0.25), face, at, [GLASS])
