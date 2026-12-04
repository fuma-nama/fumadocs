# The layers set, run by `scene.py` in its namespace: the hero's machine taken apart, its layers
# lying face up, stacked and stepped to the right, seen a little back from straight down, as `pose.ts`
# places them. The front shell is the hero's face; the main board and the back shell leave their
# seats empty for the parts the page draws: the search chip's socket, the content card's bay and the
# lights.
run('machine.py')
board = job['bodies'][1]
depth, chip, bay, crd = board['layers']['depth'], board['chip'], board['bay'], board['card']
F = {b['layer']: frame(b) for b in job['bodies']}
u = board['mm'] / 100


SHELL = metal('#2a2a28' if dark else '#f1f0ec', grain=0.18)
# the board a step darker than the shells, so the floor, board and shells part by value
MASK = metal('#4a4945' if dark else '#a9a7a0', 0.42)
SOCKET = metal('#3b3b38' if dark else '#8f8d86', 0.5)
PACKAGE = metal('#1c1c1b' if dark else '#2a2a28', 0.55)
PASSIVE = metal('#8d8a82' if dark else '#b9b6ad', 0.5)
NICKEL = metal('#c4c1b9', 0.36, metallic=1)
SILKSCREEN = metal('#c9c7c0' if dark else '#3a3935', 0.6)
SINK = metal('#6d6b65' if dark else '#b9b6ae', 0.38, metallic=1)
# the flex's film with a little sheen, and the copper under it a step lighter, so its conductors read as stripes
FILM = metal('#33322f' if dark else '#8f8c84', 0.3)
COPPER = metal('#5c5a54' if dark else '#b4b1a8', 0.35, metallic=0.6)


def boxes(name, mat, face, items, bevel=0.0, tilt=0.0):
    """boxes (x, y, w, h, z0, z1) in a face's mm round their middles, as one mesh, each tipped `tilt`
    radians about its x axis so it rises toward +y"""
    bm = bmesh.new()
    for x, y, w, h, z0, z1 in items:
        bmesh.ops.create_cube(bm, size=1, matrix=on(face, (x, y)) @ Matrix.Translation((0, 0, (z0 + z1) / 2)) @ Matrix.Rotation(-tilt, 4, 'X') @ Matrix.Diagonal((w, h, z1 - z0, 1)))
    ob = mesh(name, bm, mat)
    if bevel:
        mod = ob.modifiers.new('edge', 'BEVEL')
        mod.width, mod.segments, mod.limit_method = bevel * u, 2, 'ANGLE'
    return ob


def part(face, x, y, w, h, z0, z1, r, mats, top=0.0):
    """a rounded block standing on a face, its top edge rounded `top` mm"""
    return solid('part', outline(w, h, r), rim(z0, z1, top=top), face, (x, y), mats)


# the front shell: the hero's face
shell(F['shell'], depth['shell'])
controls(F['shell'])
# the glass's cap flat: the rim's rounding, smoothed into it, tilts its normals across the cap and
# bends the glass's reflection
for ob in scene.objects:
    if ob.name.startswith('glass'):
        for poly in ob.data.polygons:
            poly.use_smooth = len(poly.vertices) == 4

# the main board: the search chip's socket, a frame `rim` mm wide round the chip with contacts on its
# floor, and the core's own parts round it on the board's margin grid
f = F['board']
sx, sy = chip['x'], chip['y']
solid('board', outline(MW, MH, mach['radius'], 16), rim(-depth['board'], 0, top=0.2), f, (MW / 2, MH / 2), [MASK])
inner = chip['size'] + 0.4
solid('socket', outline(inner + 2 * chip['rim'], inner + 2 * chip['rim'], 1.6), rim(-0.5, 2.6, top=0.4) + [(chip['rim'], 2.6), (chip['rim'], 0.3)], f, (sx, sy), [SOCKET])
n = int((chip['size'] - 4) / 2) + 1
boxes('contacts', NICKEL, f, [(sx + 2 * (i - (n - 1) / 2), sy + 2 * (j - (n - 1) / 2), 1.1, 1.1, 0.3, 0.36) for i in range(n) for j in range(n)])
# the page tree's and i18n's packages, and a small one beside them
for x, y, w, h in ((sx - 92, sy - 6, 30, 30), (sx - 92, sy + 34, 22, 22), (sx - 52, sy + 40, 14, 10)):
    part(f, x, y, w, h, 0, 1.4, 0.8, [PACKAGE], top=0.3)
boxes('passives', PASSIVE, f, [(sx - 54 + 5 * i, sy - 20 + 7 * j, 2.2, 1.2, 0, 0.7) for i in range(4) for j in range(4)] + [(sx + 38, sy - 18 + 5 * j, 1.2, 2.4, 0, 0.7) for j in range(6)], bevel=0.1)
# the board-to-board connector along the top edge
part(f, sx - 40, 14, 120, 7, 0, 3.2, 0.8, [SOCKET], top=0.4)
boxes('pins', NICKEL, f, [(sx - 40 + 2.4 * (i - 23), 14, 1.0, 3.6, 3.2, 3.5) for i in range(47)])
for x, y in ((10, 10), (MW - 10, 10), (10, MH - 10), (MW - 10, MH - 10)):
    part(f, x, y, 7, 7, 0, 1.2, 3.5, [NICKEL], top=0.6)
# the core's own parts in the strip the shell leaves open, set out like a real board round its socket:
# decoupling down the socket's right side and under it, the clock's crystal and a column of test pads;
# under the socket the core's heat sink on its column, its fins running up to it; the memory beside the
# sink, the power stage's inductors and capacitors across the board, and the debug header at its foot
boxes('decoupling', PASSIVE, f, [(sx + 44, sy - 18 + 5 * j, 1.2, 2.4, 0, 0.7) for j in range(6)] + [(sx + 22 + 5 * i, sy + 39, 1.4, 2.6, 0, 0.8) for i in range(4)] + [(258 + 5.5 * i, 176, 2.2, 1.2, 0, 0.7) for i in range(6)], bevel=0.1)
part(f, sx + 54, sy - 28, 9, 3.6, 0, 1.1, 1.8, [NICKEL], top=0.4)
for j in range(6):
    part(f, MW - 16, sy - 8 + 9 * j, 2.6, 2.6, 0, 0.06, 1.3, [NICKEL])
part(f, sx, 150, 64, 64, 0, 1.2, 1.5, [SINK], top=0.3)
boxes('fins', SINK, f, [(sx - 28.8 + 3.2 * i, 150, 0.9, 60, 1.2, 6) for i in range(19)], bevel=0.2)
for y in (132, 158):
    part(f, 272, y, 20, 14, 0, 1.2, 0.8, [PACKAGE], top=0.3)
for x in (192, 205, 218, 231):
    part(f, x, 200, 10, 10, 0, 3.6, 1.2, [SOCKET], top=0.8)
for x in (252, 266):
    part(f, x, 200, 9, 9, 0, 5, 4.5, [NICKEL], top=1.2)
part(f, 262, 222, 30, 10, 0, 2.5, 0.6, [SOCKET], top=0.3)
boxes('header', NICKEL, f, [(249.5 + 2.54 * i, 222 + 2.54 * (j - 0.5), 0.9, 0.9, 2.5, 5) for i in range(11) for j in range(2)])

# the back shell: a tray, its floor the face the page lays the card on and its rim `R` mm toward the
# board; rails along the card's sides, open at the top, and the reader under its bottom edge
f = F['back']
R, wall = 8, 2.2
tray = solid('tray', outline(MW, MH, mach['radius'], 16), rim(R - depth['back'], R, top=1.0, foot=1.6) + [(wall - 0.4, R), (wall, R - 0.4), (wall, 0.6), (wall + 0.6, 0)], f, (MW / 2, MH / 2), [SHELL])
x0, x1 = bay['x'] - crd['w'] / 2, bay['x'] + crd['w'] / 2
y0, y1 = bay['y'] - crd['h'] / 2, bay['y'] + crd['h'] / 2
for x in (x0 - 0.3 - bay['rail'] / 2, x1 + 0.3 + bay['rail'] / 2):
    part(f, x, (y0 + 4 + y1) / 2, bay['rail'], y1 - y0 - 4, -0.5, crd['thick'] + 1.2, bay['rail'] / 2, [SHELL], top=0.8)
reader = part(f, bay['x'], y1 + 7, crd['neck'] + 8, 14, -0.5, 7, 1.2, [GRAPHITE, HOLE], top=0.6)
bm = bmesh.new()
bmesh.ops.create_cube(bm, size=1, matrix=on(f, (bay['x'], y1 + 2.5)) @ Matrix.Translation((0, 0, 1.8)) @ Matrix.Diagonal((crd['neck'] + 2, 7, 2.8, 1)))
cut(reader, cutter('mouth', bm))
boxes('shield', NICKEL, f, [(bay['x'], y1 + 7, crd['neck'] + 4, 11, 7, 7.3)], bevel=0.2)
# the content's side of the back shell, in the strip the board leaves open: screw bosses with nickel
# inserts, the reader's flex down a channel between two ribs to the content board, ribs closing the
# cells, the drive and the coin cell in the left one, a grille in the right one, the card's eject spring,
# and the port in the right wall
for x, y in ((MW - 11, 13), (MW - 11, 121), (MW - 11, MH - 13), (150, MH - 13)):
    part(f, x, y, 7, 7, 0, 6, 3.5, [SHELL], top=0.6)
    part(f, x, y, 4.4, 4.4, 6, 6.05, 2.2, [NICKEL])
    part(f, x, y, 2.6, 2.6, 6.05, 6.1, 1.3, [HOLE])
# the reader's flex: a film with twelve conductors down it, a stiffener where it leaves the reader, a
# ramp up onto the content board and a stiffened end in the board's connector, a ZIF with its actuator
# and pins
traces = [247 + 1.6 * (i - 5.5) for i in range(12)]
rise = math.atan2(1.2, 7)
boxes('film', FILM, f, [(247, 156, 22, 70, 0, 0.12), (247, 199, 22, 4, 1.2, 1.32)])
boxes('ramp', FILM, f, [(247, 194.5, 22, 7.1, 0.6, 0.72)], tilt=rise)
boxes('traces', COPPER, f, [(x, 156, 0.7, 70, 0.12, 0.16) for x in traces] + [(x, 199, 0.7, 4, 1.32, 1.36) for x in traces])
boxes('traces-ramp', COPPER, f, [(x, 194.5, 0.7, 7.1, 0.72, 0.76) for x in traces], tilt=rise)
boxes('stiffeners', PACKAGE, f, [(247, 123, 22, 4, 0.12, 0.42), (247, 199.5, 22, 3, 1.36, 1.6)])
part(f, 247, 207, 34, 18, 0, 1.2, 1, [MASK], top=0.2)
part(f, 247, 203, 28, 6, 1.2, 3.4, 0.5, [SOCKET], top=0.3)
boxes('actuator', PACKAGE, f, [(247, 204.6, 26, 2.6, 3.4, 3.9)], bevel=0.2)
boxes('zif-pins', NICKEL, f, [(x, 206.8, 0.6, 1.6, 1.2, 1.5) for x in traces] + [(232, 203, 1.4, 4, 1.2, 2.8), (262, 203, 1.4, 4, 1.2, 2.8)])
boxes('decoupling', PASSIVE, f, [(239 + 4 * i, 211.5, 2.2, 1.2, 1.2, 1.9) for i in range(5)], bevel=0.1)
for x in (233.5, 260.5):
    part(f, x, 212, 4.4, 4.4, 1.2, 2, 2.2, [NICKEL], top=0.4)
boxes('ribs', SHELL, f, [(228, 189, 1.2, 74, 0, 4), (266, 189, 1.2, 74, 0, 4), (194, 152, 68, 1.2, 0, 4), (279, 152, 26, 1.2, 0, 4), (226, 226, 132, 1.2, 0, 4)], bevel=0.3)
# the right cell's grille: 23 slots milled 3 mm into the floor, rounded at their ends and chamfered at
# their lips, so the key lights their lips and far walls and their floors fall into their own shade
bm = bmesh.new()
for j in range(23):
    loft(bm, outline(18, 1.4, 0.7), [(0, -3), (0, -0.3), (-0.3, 0), (-0.3, 1)], on(f, (282.5, 158 + 2.8 * j)))
cut(tray, mesh('grille', bm))
# the card's eject spring along the left rail, its tab by the reader
boxes('spring', NICKEL, f, [(x0 - 6, 62, 1.2, 70, 0, 1.6), (x0 - 4.5, 98, 4, 3, 0, 2.2)], bevel=0.2)
# the content's storage in the left cell: an M.2 2242 drive in its socket, held by a screw on a standoff,
# and under it the clock's coin cell in its holder
part(f, 166.5, 172, 5, 26, 0, 3.4, 0.6, [SOCKET], top=0.4)
boxes('ssd-pins', NICKEL, f, [(163.4, 162 + 2.5 * j, 1.2, 0.8, 0, 0.3) for j in range(9)])
part(f, 189.5, 172, 43, 22, 1.8, 2.6, 0.8, [MASK], top=0.2)
for x, w, h in ((178, 9, 9), (199, 15, 17)):
    part(f, x, 172, w, h, 2.6, 3.6, 0.6, [PACKAGE], top=0.3)
boxes('ssd-passives', PASSIVE, f, [(187.5, 165 + 3.5 * j, 1.2, 2, 2.6, 3.1) for j in range(5)], bevel=0.1)
part(f, 211.5, 172, 7, 7, 0, 1.8, 3.5, [SHELL], top=0.4)
part(f, 211.5, 172, 5.2, 5.2, 2.6, 3.4, 2.6, [NICKEL], top=0.5)
boxes('screw-slot', HOLE, f, [(211.5, 172, 3.4, 0.6, 3.38, 3.45), (211.5, 172, 0.6, 3.4, 3.38, 3.45)])
part(f, 189.5, 206, 24, 24, 0, 1.2, 12, [SOCKET], top=0.3)
part(f, 189.5, 206, 20, 20, 1.2, 4.4, 10, [SINK], top=0.5)
boxes('plus', HOLE, f, [(183, 200, 3, 0.6, 4.38, 4.45), (183, 200, 0.6, 3, 4.38, 4.45)])
boxes('clip', NICKEL, f, [(189.5, 206, 4, 25, 4.4, 4.8), (189.5, 193.4, 4, 1.2, 0, 4.8)], bevel=0.2)
part(f, MW - 4.5, 70, 6, 10, 0.5, 4, 1.4, [NICKEL], top=0.4)
part(f, MW - 4.5, 70, 3, 8, 3.95, 4.05, 1.2, [HOLE])

# the silkscreen in the page's mono: by each seat's light the word naming what the seat takes, and the
# board's reference marks, its parts' designators and its name
mono = bpy.data.fonts.load(os.path.join(here, '../../lib/og/JetBrainsMono-Bold.ttf'))
def mark(layer, x, y, word, size):
    text = bpy.data.curves.new(word, 'FONT')
    text.body, text.font, text.size, text.align_x, text.align_y = word, mono, size, 'LEFT', 'CENTER'
    ob = bpy.data.objects.new(word, text)
    ob.data.materials.append(SILKSCREEN)
    ob.matrix_world = on(F[layer], (x, y)) @ Matrix.Translation((0, 0, 0.05))
    scene.collection.objects.link(ob)
for layer, word in (('board', 'search'), ('back', 'content')):
    mark(layer, board['leds'][layer]['x'] + 4.5, board['leds'][layer]['y'], word, 10)
for word, x, y, size in (('U1', sx + 40, sy - 33, 4), ('Y1', sx + 61, sy - 28, 3), ('TP', MW - 19, sy - 15, 3), ('core', sx - 32, MH - 12, 6), ('U2', 262, 122.5, 3), ('U3', 262, 148.5, 3), ('L1', 187, 192, 3), ('J2', 247, 214, 3)):
    mark('board', x, y, word, size)
# corner marks round the socket
boxes('marks', SILKSCREEN, F['board'], [bar for dx in (-1, 1) for dy in (-1, 1) for bar in ((sx + 34.1 * dx, sy + 37.6 * dy, 7, 0.6, 0, 0.05), (sx + 37.6 * dx, sy + 34.1 * dy, 0.6, 7, 0, 0.05))])

# the wall far out of frame, so only the floor shows
sweep((0.7, 0.005, 95) if not dark else (0.17, 0.004, 95), wall=30, radius=1, height=12)
# the key from the front left: each layer casts a band onto the strip to the right of its step, and
# the stack's shadow falls behind it, away from the spares lying in front. `az` is round the face
# from its right edge, `el` off its plane
X, U, N = (v.normalized() for v in (F['back'].col[0].xyz, -F['back'].col[1].xyz, F['back'].col[2].xyz))
az, el = math.radians(225), math.radians(55)
L = math.cos(el) * (math.cos(az) * X + math.sin(az) * U) + math.sin(el) * N
sun, world = (1.8, 0.4) if not dark else (9.0, 0.5)
light('SUN', centre + 10 * L, centre, sun, angle=3)
# a weak rim from the upper right behind the stack, gridded to the layers so the front shell's bezel
# and the plates' edges keep a highlight
top = Vector((centre.x, centre.y, max(c.z for c in corners)))
rim_at = top + Vector((2.5, 2.0, 0.6))
rim_light = light('AREA', rim_at, top, 0.2 * sun * math.pi * (rim_at - top).length ** 2, size=1.5)
rim_light.data.spread = math.radians(40)
# a black card a little in front of the front shell, seen only in reflections, so its glass reflects
# black rather than the room
bm = bmesh.new()
bm.faces.new([bm.verts.new(F['shell'] @ Vector((x, y, 10))) for x, y in ((-300, -150), (MW + 10, -150), (MW + 10, MH + 20), (-300, MH + 20))])
card = mesh('card', bm, stock(oklch(0.12, 0, 0), 1, sheen=0))
card.visible_camera = card.visible_diffuse = card.visible_shadow = card.visible_transmission = False
