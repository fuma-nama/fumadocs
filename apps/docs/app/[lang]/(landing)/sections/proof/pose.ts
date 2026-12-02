import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/** the machine's 300 by 242 mm face at 1.8 px to the millimetre, in either frame */
const size = { w: 540, h: 435.6 };

export const pose = {
  wide: { x: -10, z: 0, lift: 60, turn: 26, lean: 6, roll: -2, ...size },
  tall: { x: 0, z: 0, lift: 56, turn: 20, lean: 6, roll: -2, ...size },
} satisfies Record<Frame, Pose>;
