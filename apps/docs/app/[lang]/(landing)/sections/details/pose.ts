import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/**
 * the search dialog as a slab standing on its foot, leaning back, turned toward the light; the
 * phone's frame moves it right, as its near edge looms larger
 */
const stand = { x: -2, z: 7, lift: 4, turn: 16, lean: 10, w: 360, h: 328 };

export const pose = { wide: stand, tall: { ...stand, x: 16 } } satisfies Record<Frame, Pose>;

/**
 * Its parts in px from the face's top left, `depth` into it. The field and the results lie in milled
 * seats, the hotkey's caps side by side in one pocket beside the field, `gap` apart. `light` is the
 * key's direction, `az` degrees round from the right (270 is the camera's side) and `el` up. The
 * Blender script mills the slab from it and the page lays the live parts in its seats.
 */
export const device = {
  depth: 22,
  radius: 22,
  field: { x: 16, y: 16, w: 242, h: 52, r: 12, depth: 4 },
  keys: { x: 270, y: 23, size: 30, gap: 36, inset: 4, r: 11, depth: 3 },
  list: { x: 16, y: 80, w: 328, h: 232, r: 12, depth: 3 },
  light: { az: 222, el: 40 },
};

export const bodies = {
  wide: [{ ...pose.wide, device }],
  tall: [{ ...pose.tall, device }],
};
