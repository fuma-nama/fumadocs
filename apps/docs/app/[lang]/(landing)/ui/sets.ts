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
  /** px the picture moves up in the frame, as a shift lens keeps a wall square on */
  shift?: number;
}

export const sets = {
  // high over the dialog lying on the floor, so its face is nearly square to the lens
  details: {
    wide: { pitch: 62, d: 1400, floor: 0, w: 640, h: 440 },
    tall: { pitch: 62, d: 1400, floor: 0, w: 470, h: 520 },
  },
  // over the page's card plugged into the machine's front wall, the machine lying on the floor beyond it
  write: {
    wide: { pitch: 46, d: 1600, floor: 100, w: 640, h: 600 },
    tall: { pitch: 46, d: 1100, floor: 45, w: 360, h: 530 },
  },
  // a little back from straight down, square to the stack, through a long lens
  layers: {
    wide: { pitch: 68, d: 2000, floor: 100, w: 720, h: 560 },
    tall: { pitch: 68, d: 1000, floor: 65, w: 360, h: 420 },
  },
  // square on to the monitor, a little above it
  generate: {
    wide: { pitch: 8, d: 2200, floor: 290, w: 1200, h: 600 },
    tall: { pitch: 8, d: 1300, floor: 256, w: 336, h: 518 },
  },
  // the reader over the floor, in a frame cropped close round it
  agents: {
    wide: { pitch: 40, d: 1700, floor: 268, w: 690, h: 640 },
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
  // square on to the wall at the prints' height, shifted to take in the floor
  proof: {
    wide: { pitch: 0, d: 2000, floor: 300, w: 1200, h: 600, shift: -70 },
    tall: { pitch: 0, d: 1300, floor: 210, w: 360, h: 400, shift: -60 },
  },
  showcase: {
    wide: { pitch: 36, d: 1500, floor: 150, w: 640, h: 560 },
    tall: { pitch: 36, d: 1100, floor: 110, w: 360, h: 400 },
  },
  // square on to the timeline, a little above it, as Generate's monitor is shot
  blog: {
    wide: { pitch: 8, d: 1600, floor: 180, w: 800, h: 700 },
    tall: { pitch: 8, d: 1200, floor: 120, w: 400, h: 330 },
  },
  // the tall frame shot wider
  start: {
    wide: { pitch: 12, d: 1400, floor: 270, w: 640, h: 480 },
    tall: { pitch: 12, d: 1400, floor: 270, w: 400, h: 578 },
  },
} satisfies Record<string, Record<Frame, Camera>>;
