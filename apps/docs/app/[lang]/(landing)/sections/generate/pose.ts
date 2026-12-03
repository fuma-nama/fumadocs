import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

// square to the camera: leaning back as far as the camera looks down
export const pose = {
  wide: { x: 0, z: 0, lift: 40, turn: 0, lean: 8, roll: 0, w: 770, h: 505 },
  tall: { x: 0, z: 0, lift: 24, turn: 0, lean: 8, roll: 0, w: 326, h: 470 },
} satisfies Record<Frame, Pose>;
