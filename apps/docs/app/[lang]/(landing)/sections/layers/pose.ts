import type { Frame } from '../../ui/sets';
import type { Pose } from '../../ui/stage';

export const face = { w: 300, h: 242 };

/** in px */
export const DEPTH = 18;
export const GAP = 136;

export const pose = {
  wide: { x: 10, z: 80, lift: 0, turn: 32, lean: 64, w: 390 },
  tall: { x: 4, z: 50, lift: 0, turn: 30, lean: 64, w: 268 },
} satisfies Record<Frame, Omit<Pose, 'h'>>;

export function plate(pose: Omit<Pose, 'h'>): Pose {
  return { ...pose, h: (pose.w / face.w) * face.h };
}

/** the bodies the set is lit for */
function plates(frame: Frame) {
  const out = [];
  for (let i = 0; i < 3; i++) out.push({ ...plate(pose[frame]), push: i * (DEPTH + GAP) });
  return out;
}

export const bodies = { wide: plates('wide'), tall: plates('tall') };
