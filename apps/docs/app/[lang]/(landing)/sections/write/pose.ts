import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: -20, z: -40, lift: 40, turn: -28, lean: 18, roll: 5, w: 650, h: 372 },
  tall: { x: -6, z: -40, lift: 44, turn: -10, lean: 12, roll: 3, w: 344, h: 204 },
} satisfies Record<Frame, Pose>;
