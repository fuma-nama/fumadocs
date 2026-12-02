import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: 70, z: 140, lift: 60, turn: 14, lean: 35, roll: 0, w: 350, h: 490 },
  tall: { x: 24, z: 80, lift: 24, turn: 14, lean: 35, roll: 0, w: 240, h: 340 },
} satisfies Record<Frame, Pose>;
