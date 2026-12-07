import type { Frame } from '../ui/sets';
import type { Pose } from '../ui/stage';

/**
 * The timeline's 260 by 146 mm face, at 2.1 px to the millimetre, or 1.2 on a phone: square to the
 * camera, leaning back as far as the camera looks down, as Generate's monitor stands
 */
const wide = { w: 546, h: 307 };
const tall = { w: 312, h: 175 };

export const pose = {
  wide: { x: 0, z: 0, turn: 0, lean: 8, ...wide },
  tall: { x: 0, z: 0, turn: 0, lean: 8, ...tall },
} satisfies Record<Frame, Pose>;
