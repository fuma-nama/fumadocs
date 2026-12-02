import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: -20, z: 30, lift: 60, turn: -20, lean: 10, roll: 0, w: 866, h: 390 },
  tall: { x: -12, z: 20, lift: 32, turn: -18, lean: 10, roll: 0, w: 300, h: 296 },
} satisfies Record<Frame, Pose>;
