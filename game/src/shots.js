// The screenshot scenes behind ?shot=start|play|dusk|breath. Each one plays
// the real rules forward from a fresh world, turning the rings with the same
// slow steps a player uses, so the frame is what a real session looks like
// and the same seed always gives the same frame.
import { SLOTS, STEP } from './config.js';
import { RINGS } from './config.js';
import { PHASE_BREATH } from './world.js';
import { SCREEN_BREATH, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const MAX_STEPS = 60 * 120;

/** Turn ring `index` onto its settled offset, one slow step at a time. */
function settleRing(world, index) {
  const state = world.state;
  const ring = RINGS[index];
  let guard = 0;
  while (!state.rings[index].settled && guard < MAX_STEPS) {
    const current = state.rings[index].offset;
    if (state.rings[index].angle === state.rings[index].targetAngle) {
      const forward = (((ring.solution - current) % SLOTS) + SLOTS) % SLOTS;
      const direction = forward === 0 ? 0 : forward <= 4 ? 1 : -1;
      if (direction === 0) break;
      world.turn(index, direction);
    }
    world.step(STEP);
    guard += 1;
  }
}

/** Turn ring `index` a few steps away from settled, so it stays open. */
function nudgeRing(world, index, steps) {
  const state = world.state;
  const ring = RINGS[index];
  let done = 0;
  let guard = 0;
  while (done < steps && guard < MAX_STEPS) {
    if (state.rings[index].angle === state.rings[index].targetAngle) {
      const forward = (((ring.solution - state.rings[index].offset) % SLOTS) + SLOTS) % SLOTS;
      // Step away from the settled offset, never toward it.
      world.turn(index, forward <= 4 ? -1 : 1);
      done += 1;
    }
    world.step(STEP);
    guard += 1;
  }
}

/**
 * Set `world` to the named scene (start, play, dusk or breath; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.dealRings();
  if (name !== 'play' && name !== 'dusk' && name !== 'breath') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    settleRing(world, 0);
    nudgeRing(world, 1, 1);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'dusk') {
    settleRing(world, 0);
    settleRing(world, 1);
    nudgeRing(world, 2, 1);
    return { screen: SCREEN_PLAY };
  }
  settleRing(world, 0);
  settleRing(world, 1);
  settleRing(world, 2);
  let guard = 0;
  while (world.state.phase !== PHASE_BREATH && guard < MAX_STEPS) {
    world.step(STEP);
    guard += 1;
  }
  // A few seconds into the first breath, the circle half open.
  for (let index = 0; index < 2 / STEP; index += 1) world.step(STEP);
  return { screen: SCREEN_BREATH };
}
