import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: -30, z: -40, lift: 64, turn: -36, lean: 18, roll: 5, w: 380, h: 340 },
  tall: { x: -24, z: -40, lift: 60, turn: -32, lean: 18, roll: 4, w: 250, h: 300 },
} satisfies Record<Frame, Pose>;
