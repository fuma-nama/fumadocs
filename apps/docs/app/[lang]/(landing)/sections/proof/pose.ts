import type { Frame } from '../../ui/sets';

/**
 * The works hung on the set's wall, in px at the wall's plane: each a print seated in a milled plate
 * that stands off the wall, the front one at the frame's centre and one each side, `gap` apart.
 * `eye` is the prints' centre height above the floor, and the camera's. The label sits under the
 * front plate's left edge. The Blender script builds the set from it.
 */
export const hang = {
  wide: {
    print: { w: 340, h: 178 },
    margin: 62,
    standoff: 14,
    thick: 6,
    cap: 5,
    gap: 150,
    eye: 300,
    ceiling: 1100,
    label: { w: 200, h: 52, below: 26, standoff: 5, thick: 6 },
  },
  tall: {
    print: { w: 200, h: 105 },
    margin: 36,
    standoff: 10,
    thick: 4,
    cap: 3.4,
    gap: 30,
    eye: 210,
    ceiling: 800,
    label: { w: 176, h: 46, below: 20, standoff: 4, thick: 5 },
  },
} satisfies Record<Frame, unknown>;

/** the plates, as bodies the set's light is aimed at */
function plates(frame: Frame) {
  const g = hang[frame];
  const w = g.print.w + 2 * g.margin;
  const h = g.print.h + 2 * g.margin;
  const out = [];
  for (let k = -2; k <= 2; k++)
    out.push({ x: k * (w + g.gap), z: g.standoff + g.thick, lift: g.eye - h / 2, w, h });
  return out;
}

export const bodies = { wide: plates('wide'), tall: plates('tall') };
