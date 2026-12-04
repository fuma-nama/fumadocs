import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

/**
 * the search dialog as a slab lying face up on the floor, its depth under it, turned on the diagonal;
 * the phone's narrower frame turns it less
 */
const lie = { x: -30, z: 160, lift: 22, turn: -20, lean: 90, w: 360, h: 328 };

export const pose = {
  wide: lie,
  tall: { ...lie, z: 170, turn: -12 },
} satisfies Record<Frame, Pose>;

/**
 * Its parts in px from the face's top left, `depth` into it. The field and the results lie in milled
 * seats, the hotkey's caps side by side in one pocket beside the field, `gap` apart. `light` is the
 * sun's direction, `az` degrees round from the right (270 is the camera's side) and `el` up, and
 * `window` the opening it comes through, in px and degrees square to it, `x` and `y` off the slab's
 * centre. The Blender script mills the slab from it and the page lays the live parts in its seats.
 */
export const device = {
  depth: 22,
  radius: 22,
  field: { x: 16, y: 16, w: 242, h: 52, r: 12, depth: 4 },
  keys: { x: 270, y: 23, size: 30, gap: 36, inset: 4, r: 11, depth: 3 },
  list: { x: 16, y: 80, w: 328, h: 232, r: 12, depth: 3 },
  light: { az: 140, el: 34 },
  window: { w: 520, h: 560, rot: 55, x: -20, y: 0 },
};

export const bodies = {
  wide: [{ ...pose.wide, device }],
  tall: [{ ...pose.tall, device }],
};
