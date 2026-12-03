import type { Frame } from '../../ui/sets';

/**
 * The hero's machine, 300 by 242 mm and `depth` mm thick, lying on its back on the floor, its front
 * wall (under the controls) to the camera. The set builds it in 3D from the hero's parts as the page
 * lays them out (`face`), so the set's light shades its caps and knobs.
 */
export const machine = { w: 300, h: 242, depth: 20, radius: 8 };

/**
 * The page as a card plugged into the front wall: `w` by `h` mm of stock `thick` thick, its middle
 * `x` mm from the face's left edge, its underside `lift` mm over the floor. Its connector, a tongue
 * `neck` mm wide and `tongue` mm long, goes into a slot `gap` mm round it; seated, the card's body
 * meets the wall. It comes `travel` mm out on the scroll-in. The page on it is laid out at `print` px to
 * its millimetre.
 */
export const card = {
  x: 230,
  w: 88,
  h: 82,
  thick: 2.2,
  lift: 3.6,
  neck: 72,
  tongue: 16,
  gap: 0.7,
  travel: 34,
  print: 4.2,
};

/** the light over the slot, its lens `r` mm across, `x` mm from the face's left edge and `z` up the wall */
export const led = { x: 262, z: 13, r: 1.2 };

/**
 * The key that takes the card out and puts it back, on the face's front margin over the slot's other
 * end: centred `x` and `y` mm from the face's left and top edges, `w` by `h` mm, standing `rise` mm
 * out of the face. The front wall stands in the machine's shade, where the key would be lost in dark.
 */
export const eject = { x: 200, y: 233.6, w: 9, h: 4.6, rise: 1.4 };

/**
 * The key, `az` degrees round the face from its right edge and `el` up: the hero's own, from the
 * face's top left, so knobs cast down and to the right as the hero draws them, and the front wall
 * stands in its own shade round the card's root
 */
export const light = { az: 128.7, el: 49, angle: 9 };

/** px to the machine's millimetre, the middle of its front wall's foot from the camera's aim, and its turn */
export const pose = {
  wide: { x: -345, z: -330, turn: -8, mm: 4.2 },
  tall: { x: -228, z: -280, turn: -8, mm: 3.5 },
} satisfies Record<Frame, { x: number; z: number; turn: number; mm: number }>;

function body(frame: Frame) {
  const { x, z, turn, mm } = pose[frame];
  return {
    x,
    z,
    turn,
    lean: 90,
    lift: machine.depth * mm,
    w: machine.w * mm,
    h: machine.h * mm,
    mm,
    machine,
    card,
    led,
    eject,
    light,
  };
}

/** the machine and its card, for the set's script to build and light */
export const bodies = { wide: [body('wide')], tall: [body('tall')] };

/**
 * The hero, for the set to build the machine from: its parts' boxes (`parts`), and what is printed
 * on them (`shown`: legends, holes, scales), captured flat at `mm` px to the millimetre and laid on
 * the parts from above
 */
const prints =
  '[data-stage="hero"] :is([class*="__cap"] svg, [class*="__hole"], [class*="__engrave"], [class*="__knob"] > svg, [class*="__thumb"] svg, [class*="__glass"] > span, [class*="__glass"] > svg, [class*="__lens"])';
export const face = {
  stage: 'hero',
  mm: 4,
  shown: `${prints}, ${prints} *`,
  parts:
    '[class*="__key"], [class*="__boss"], [class*="__fader"], [class*="__thumb"], [class*="__glass"], [class*="__slot"], [class*="__switch"]',
};
