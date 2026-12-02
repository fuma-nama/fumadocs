import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/** the starter's face, 130 by 200 mm, the same in either frame: the tall frame is shot wider */
const size = { w: 260, h: 400 };

export const pose = {
  wide: { x: 20, z: 40, lift: 70, turn: -24, lean: 6, roll: 3, ...size },
  tall: { x: 0, z: 40, lift: 70, turn: -20, lean: 6, roll: 3, ...size },
} satisfies Record<Frame, Pose>;
