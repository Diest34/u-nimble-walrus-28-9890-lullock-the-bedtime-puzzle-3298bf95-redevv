// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. Everything here is slow on purpose:
// a step takes almost a second, the mandala drifts at two degrees a second,
// a breath takes ten seconds. Nothing in this game hurries.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The moon sits at the centre; the rings turn around it. */
export const CENTRE = { x: 640, y: 360 };

/**
 * The three rings, inside out. Each ring has 8 slots. `motes` are the slots
 * holding a firefly, `ghosts` are the slots where the fireflies belong, and
 * `solution` is the number of steps (clockwise, 0..7) that lines them up.
 * Each ring has exactly one aligning offset — the tests prove it.
 */
export const RINGS = [
  { radius: 118, motes: [0, 2, 5], ghosts: [1, 3, 6], solution: 1, chime: 523.25, hue: '#ffd9a0' },
  { radius: 188, motes: [0, 1, 4, 6], ghosts: [2, 3, 6, 0], solution: 2, chime: 659.25, hue: '#a8e6c9' },
  { radius: 258, motes: [1, 4, 7], ghosts: [0, 3, 6], solution: 7, chime: 783.99, hue: '#b7c8f5' },
];

export const SLOTS = 8;
/** Degrees one step turns a ring. */
export const STEP_DEGREES = 360 / SLOTS;
/** Seconds one step takes to ease into place. */
export const STEP_SECONDS = 0.9;
/** Degrees per second the whole mandala drifts, visual only. */
export const DRIFT_DEGREES_PER_SECOND = 2;
/** How far (steps) a fresh ring starts from its settled place, either way. */
export const START_DISTANCE = { min: 1, max: 3 };

/** Darkness at rest, and how much darker each settled ring makes the sky. */
export const DIM = { base: 0.1, perRing: 0.16, breathing: 0.7 };
/** The pad's loudness at rest, and how much of it stays at full dim. */
export const HUSH = { padGain: 0.05, floor: 0.45 };

/** One breath: inhale, hold, exhale, in seconds. Three breaths, then night. */
export const BREATH = { inhale: 4, hold: 1, exhale: 5, count: 3 };
/** Seconds the puzzle takes to melt away before the first breath. */
export const DISSOLVE_SECONDS = 1.2;

/** Breathing circle, small at the end of an exhale, wide at a full inhale. */
export const BREATH_CIRCLE = { min: 62, max: 152 };

export const PALETTE = {
  skyTop: '#0d1226',
  skyBottom: '#1d2440',
  horizon: '#2a3358',
  moon: '#f5eeda',
  moonGlow: '#f5eeda',
  star: '#dfe6ff',
  ring: '#4a5578',
  ringChosen: '#8fa3d9',
  ghost: '#6b76a3',
  text: '#e8ecf7',
  muted: '#9aa5c4',
  dim: '#05070f',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
