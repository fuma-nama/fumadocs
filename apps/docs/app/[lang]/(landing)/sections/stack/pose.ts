import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: 24, z: 63, lift: 44, turn: 12, lean: 25, roll: 0, w: 440, h: 290 },
  tall: { x: 10, z: 42, lift: 36, turn: 12, lean: 25, roll: 0, w: 290, h: 196 },
} satisfies Record<Frame, Pose>;
