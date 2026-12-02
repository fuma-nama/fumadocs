import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: 40, z: 170, lift: 40, turn: 22, lean: 86, w: 400, h: 300 },
  tall: { x: 14, z: 130, lift: 34, turn: 16, lean: 86, w: 280, h: 300 },
} satisfies Record<Frame, Pose>;
