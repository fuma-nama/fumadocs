import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/** the starter's face, 150 by 187 mm, the same in either frame: the tall frame is shot wider */
const size = { w: 300, h: 374 };

export const pose = {
  wide: { x: 20, z: 0, lift: 82, turn: -24, lean: 10, roll: 3, ...size },
  tall: { x: -25, z: 40, lift: 94, turn: -20, lean: 6, roll: 3, ...size },
} satisfies Record<Frame, Pose>;
