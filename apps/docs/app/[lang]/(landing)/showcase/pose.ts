import type { Frame } from '../ui/sets';
import type { Pose } from '../ui/stage';

/** the viewer's 220 by 165 mm face at 2 px to the millimetre, or 1.27 on a phone */
const wide = { w: 440, h: 330 };
const tall = { w: 280, h: 210 };

export const pose = {
  wide: { x: -60, z: 150, lift: 16, turn: -16, lean: 26, roll: 3, ...wide },
  tall: { x: -10, z: 70, lift: 30, turn: -14, lean: 26, roll: 3, ...tall },
} satisfies Record<Frame, Pose>;
