import type { Frame } from '../../ui/sets';
import { card, machine } from '../write/pose.ts';

/** the hero, for the set to build the front shell from, as Write builds the machine */
export { face } from '../write/pose.ts';

/**
 * The hero's machine taken apart, its layers lying face up and stacked, each lower one moved `step` mm
 * right so the one above covers all of it but the strip that holds its seat: the front shell with the
 * hero's face (UI) on top, the main board (Core) and the back shell (Content), each of the machine's
 * outline. `depth` is each one's in mm, `gap` the mm between their faces, and `float` the back shell's
 * face over the floor, where the spares lie. The set builds and lights them, and the page lays the
 * parts you swap on their faces, in mm from a face's top left.
 */
export const layers = {
  depth: { shell: 8, board: 1.6, back: 14 },
  gap: { front: 38, back: 39.6 },
  step: { board: 140, back: 304 },
  float: 60,
};

/**
 * The search chip, `size` mm square and `thick` mm high, centred at `x` and `y` in the board's
 * socket, a frame `rim` mm wide round it
 */
export const chip = {
  size: 56,
  thick: 3.2,
  rim: 3,
  x: 214,
  y: 60,
};

/**
 * Write's card, centred at `x` and `y` in the bay on the back shell's face: rails `rail` mm wide
 * along its sides, open at the top, and the reader its edge goes in under it
 */
export const bay = {
  x: 222,
  y: 66,
  rail: 3,
};

/** each module's light, `r` mm, by its socket and by its reader */
export const leds = { board: { x: 187.5, y: 101 }, back: { x: 179.5, y: 140 }, r: 2 };

const chips = [
  { x: chip.x - 63, y: machine.h + 10 },
  { x: chip.x + 7, y: machine.h + 10 },
];

/**
 * Where the spares of each layer's seat lie on the floor, their top left corners in its face's mm and
 * `z` mm off it: one row 10 mm in front of the stack, each family centred on its seat's column, and
 * on the phone the cards in a second row in front of the chips
 */
export const spares = {
  wide: {
    board: chips,
    back: [
      { x: bay.x - 95, y: machine.h + 10 },
      { x: bay.x + 7, y: machine.h + 10 },
    ],
  },
  tall: {
    board: chips,
    back: [
      { x: bay.x - 146, y: machine.h + 80 },
      { x: bay.x - 44, y: machine.h + 80 },
    ],
  },
  z: { board: -(layers.float + layers.gap.back), back: -layers.float },
};

/**
 * px to the millimetre, and the back shell's place: the middle of its face's bottom edge, `lift` px
 * over the floor
 */
export const pose = {
  wide: { x: -253, z: 88, lift: 75, mm: 1.25 },
  tall: { x: -207, z: 27, lift: 49.2, mm: 0.82 },
} satisfies Record<Frame, { x: number; z: number; lift: number; mm: number }>;

/** each layer's push from the back shell's face, in mm */
const push = { back: 0, board: layers.gap.back, shell: layers.gap.back + layers.gap.front };

/** each layer lying flat, moved right by its step */
function plates(frame: Frame) {
  const { mm, ...at } = pose[frame];
  const plate = {
    ...at,
    w: machine.w * mm,
    h: machine.h * mm,
    mm,
    machine,
    layers,
    chip,
    bay,
    leds,
    card,
  };
  const out = [];
  for (const layer of ['back', 'board', 'shell'] as const)
    out.push({
      ...plate,
      layer,
      lean: 90,
      x: at.x + (layer === 'shell' ? 0 : layers.step[layer]) * mm,
      push: push[layer] * mm,
    });
  return out;
}

/** the layers, for the set's script to build and light and the page to lay the parts on */
export const bodies = { wide: plates('wide'), tall: plates('tall') };
