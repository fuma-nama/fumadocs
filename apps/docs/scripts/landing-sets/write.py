# The write set, run by `scene.py` in its namespace: the hero's machine lying on its back on the
# floor, and a slot in its front wall for the page's card, which the page draws.
run('machine.py')
p = job['bodies'][0]
crd = p['card']
D = mach['depth']
face = frame(p)
body = shell(face, D)

# the card's slot: a mouth round the connector, chamfered half a millimetre to catch the light
sw, sh = crd['neck'] + 2 * crd['gap'], crd['thick'] + 2 * crd['gap']
sz = -D + crd['lift'] + crd['thick'] / 2
bm = bmesh.new()
m = face @ Matrix.Translation((crd['x'], MH, sz)) @ Matrix.Rotation(math.radians(90), 4, 'X')
loft(bm, lambda i: rrect(sw - 2 * i, sh - 2 * i, 0.4), ((-0.5, -2), (-0.5, 0), (0, 0.5), (0, crd['tongue'] + 4)), m)
cut(body, cutter('mouth', bm))
# the light by the slot: a lens in a hole in the wall, which the page lights
led = p['led']
bm = bmesh.new()
m = face @ Matrix.Translation((led['x'], MH, led['z'] - D)) @ Matrix.Rotation(math.radians(90), 4, 'X')
loft(bm, lambda i: rrect(2 * (led['r'] + 0.15), 2 * (led['r'] + 0.15), led['r'] + 0.15, 8), ((0, -1), (0, 0.6)), m)
cut(body, cutter('led', bm))
bm = bmesh.new()
m = face @ Matrix.Translation((led['x'], MH - 0.3, led['z'] - D)) @ Matrix.Rotation(math.radians(90), 4, 'X')
bm.faces.new([bm.verts.new(m @ Vector((x, y, 0))) for x, y in rrect(2 * led['r'], 2 * led['r'], led['r'], 8)])
mesh('lens', bm, metal('#121110' if dark else '#2c2826', rough=0.2))

# the key on the face's front margin, in a seat
key = p['eject']
at = (key['x'], key['y'])
bm = bmesh.new()
loft(bm, outline(key['w'] + 0.6, key['h'] + 0.6, (key['h'] + 0.6) / 2), [(0, -1.6), (0, 1)], on(face, at))
cut(body, cutter('seat', bm))
solid('eject', outline(key['w'], key['h'], key['h'] / 2), rim(-1.6, key['rise'], top=0.8), face, at, [CAP])
controls(face)

sweep((0.94 if not dark else 0.08, 0.0055, 95), wall=60, radius=1, height=1)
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
