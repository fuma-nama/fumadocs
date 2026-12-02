/** in px; the tall frame is the phone's */
export const frames = { wide: { w: 800, h: 600 }, tall: { w: 360, h: 520 } };

export type Frame = keyof typeof frames;

/** looks down `pitch` degrees from `d` px at a point `floor` px up; the Blender script reads it too */
export interface Camera {
  pitch: number;
  d: number;
  floor: number;
  w?: number;
  h?: number;
}

export const sets = {
  // the wide frame shot closer, so the results read at the card's size
  details: {
    wide: { pitch: 64, d: 1050, floor: 40, w: 672, h: 504 },
    tall: { pitch: 64, d: 760, floor: 40 },
  },
  write: {
    wide: { pitch: 6, d: 1900, floor: 190 },
    tall: { pitch: 6, d: 1300, floor: 185, w: 360, h: 420 },
  },
  layers: { wide: { pitch: 34, d: 2600, floor: 180 }, tall: { pitch: 34, d: 1800, floor: 170 } },
  generate: {
    wide: { pitch: 10, d: 2200, floor: 255, w: 1200, h: 500 },
    tall: { pitch: 10, d: 1300, floor: 180, w: 360, h: 360 },
  },
  agents: {
    wide: { pitch: 40, d: 1700, floor: 225, w: 640, h: 800 },
    tall: { pitch: 40, d: 1200, floor: 170, w: 360, h: 450 },
  },
  features: {
    wide: { pitch: 48, d: 2400, floor: 135, w: 1200, h: 600 },
    tall: { pitch: 48, d: 1500, floor: 64, w: 360, h: 420 },
  },
  stack: {
    wide: { pitch: 30, d: 1800, floor: 180, w: 600, h: 480 },
    tall: { pitch: 30, d: 1300, floor: 127, w: 360, h: 300 },
  },
  // the tall frame at the wide one's scale
  proof: {
    wide: { pitch: 8, d: 2400, floor: 276, w: 1200, h: 600 },
    tall: { pitch: 8, d: 2400, floor: 276, w: 780, h: 640 },
  },
  showcase: {
    wide: { pitch: 36, d: 1500, floor: 150, w: 640, h: 560 },
    tall: { pitch: 36, d: 1100, floor: 110, w: 360, h: 400 },
  },
  // the tall frame shot wider
  start: {
    wide: { pitch: 12, d: 1400, floor: 270, w: 640, h: 480 },
    tall: { pitch: 12, d: 1400, floor: 270, w: 400, h: 578 },
  },
} satisfies Record<string, Record<Frame, Camera>>;
