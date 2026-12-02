import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/** the machine's 300 by 222 mm face at 2.2 px to the millimetre, in either frame */
const size = { w: 660, h: 488.4 };

export const pose = {
  wide: { x: -10, z: 0, lift: 44, turn: 26, lean: 6, roll: -2, ...size },
  tall: { x: 34, z: 0, lift: 44, turn: 20, lean: 6, roll: -2, ...size },
} satisfies Record<Frame, Pose>;
