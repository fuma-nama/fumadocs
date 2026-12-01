import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const pose = {
  wide: { x: -70, z: 210, lift: 30, turn: -6, lean: 82, w: 680, h: 400 },
  tall: { x: 0, z: 110, lift: 20, turn: -6, lean: 82, w: 330, h: 220 },
} satisfies Record<Frame, Pose>;
