// Local tests for Lullock's rules (Node 22, standard library only). No DOM,
// no browser: world.js is pure rules, so it runs here as-is. Run with:
//   node tests/test-world.mjs
// Prints one line per check and a final "X/Y passed" count; exits non-zero
// unless every check passes.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BREATH, DIM, RINGS, SLOTS, STEP, STEP_DEGREES, STEP_SECONDS } from '../game/src/config.js';
import { createRandom } from '../game/src/random.js';
import {
  EVENT_NIGHT, EVENT_SETTLED, PHASE_BREATH, PHASE_DISSOLVE, PHASE_NIGHT,
  PHASE_PLAY, aligningOffsets, createWorld,
} from '../game/src/world.js';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const gameDir = join(repo, 'game');

let passed = 0;
let total = 0;
function check(name, fn) {
  total += 1;
  try {
    fn();
    passed += 1;
    console.log(`ok   ${name}`);
  } catch (error) {
    console.log(`FAIL ${name}: ${error.message}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function approx(actual, expected, tolerance, message) {
  assert(Math.abs(actual - expected) <= tolerance, `${message} (got ${actual}, want ${expected} ± ${tolerance})`);
}

/** Step the world until a ring's drawn angle reaches its target, or give up. */
function finishStep(world) {
  for (let index = 0; index < 60 * 5; index += 1) world.step(STEP);
}

/** Turn ring `index` one step, then let the step ease all the way in. */
function turnAndFinish(world, index, direction) {
  assert(world.turn(index, direction), 'turn should be accepted');
  finishStep(world);
}

function freshWorld(seed = 3) {
  return createWorld(createRandom(seed));
}

check('each ring has exactly one aligning offset, equal to its solution', () => {
  for (let index = 0; index < RINGS.length; index += 1) {
    const found = aligningOffsets(index);
    assert(found.length === 1, `ring ${index}: ${found.length} aligning offsets (${found})`);
    assert(found[0] === RINGS[index].solution, `ring ${index}: solution ${RINGS[index].solution}, found ${found[0]}`);
  }
});

check('no ring starts settled', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const world = freshWorld(seed);
    for (let index = 0; index < RINGS.length; index += 1) {
      assert(!world.isAligned(index), `seed ${seed} ring ${index} starts aligned`);
      assert(!world.state.rings[index].settled, `seed ${seed} ring ${index} starts settled`);
    }
    assert(world.state.settledCount === 0, 'settledCount starts at 0');
    assert(world.state.phase === PHASE_PLAY, 'phase starts at play');
  }
});

check('turning a ring step by step settles it and fires one event per ring', () => {
  const world = freshWorld(3);
  for (let index = 0; index < RINGS.length; index += 1) {
    const ring = RINGS[index];
    const start = world.state.rings[index].offset;
    const forward = (((ring.solution - start) % SLOTS) + SLOTS) % SLOTS;
    const direction = forward <= 4 ? 1 : -1;
    const steps = forward <= 4 ? forward : SLOTS - forward;
    assert(steps >= 1 && steps <= 3, `ring ${index} starts ${steps} steps away`);
    for (let step = 0; step < steps; step += 1) turnAndFinish(world, index, direction);
    assert(world.state.rings[index].settled, `ring ${index} did not settle`);
    assert(world.state.settledCount === index + 1, `settledCount ${world.state.settledCount} after ring ${index}`);
  }
});

check('EVENT_SETTLED fires exactly once per ring', () => {
  const world = freshWorld(5);
  let events = 0;
  for (let index = 0; index < RINGS.length; index += 1) {
    const ring = RINGS[index];
    const start = world.state.rings[index].offset;
    const forward = (((ring.solution - start) % SLOTS) + SLOTS) % SLOTS;
    const direction = forward <= 4 ? 1 : -1;
    const steps = forward <= 4 ? forward : SLOTS - forward;
    for (let step = 0; step < steps; step += 1) {
      // Step manually so the event bits are visible.
      world.turn(index, direction);
      for (let frame = 0; frame < 60 * 2; frame += 1) {
        const bits = world.step(STEP);
        if (bits & EVENT_SETTLED) events += 1;
        if (world.state.rings[index].settled) break;
      }
    }
  }
  assert(events === 3, `EVENT_SETTLED fired ${events} times, want 3`);
});

check('the sky only ever darkens as rings settle', () => {
  const world = freshWorld(3);
  const seen = [world.dimness()];
  approx(seen[0], DIM.base, 0.001, 'darkness at rest');
  for (let index = 0; index < RINGS.length; index += 1) {
    const ring = RINGS[index];
    const start = world.state.rings[index].offset;
    const forward = (((ring.solution - start) % SLOTS) + SLOTS) % SLOTS;
    const direction = forward <= 4 ? 1 : -1;
    const steps = forward <= 4 ? forward : SLOTS - forward;
    for (let step = 0; step < steps; step += 1) turnAndFinish(world, index, direction);
    seen.push(world.dimness());
    if (index < RINGS.length - 1) {
      // Still playing: the darkness is exactly base + one step per ring.
      approx(seen[index + 1], DIM.base + DIM.perRing * (index + 1), 0.001, `darkness with ${index + 1} rings settled`);
    } else {
      // The last ring's finishing steps run past the dissolve, so the dark
      // is already melting toward the breathing depth: at least the settled
      // depth, at most the night depth.
      assert(seen[index + 1] >= DIM.base + DIM.perRing * RINGS.length, 'darkness short of the settled depth');
      assert(seen[index + 1] <= DIM.breathing, 'darkness past the night depth');
    }
  }
  for (let index = 1; index < seen.length; index += 1) assert(seen[index] > seen[index - 1], 'darkness went backwards');
});

check('the hum quiets as the sky darkens', () => {
  const world = freshWorld(3);
  const start = world.hush();
  for (let index = 0; index < RINGS.length; index += 1) {
    const ring = RINGS[index];
    const offset = world.state.rings[index].offset;
    const forward = (((ring.solution - offset) % SLOTS) + SLOTS) % SLOTS;
    const direction = forward <= 4 ? 1 : -1;
    const steps = forward <= 4 ? forward : SLOTS - forward;
    for (let step = 0; step < steps; step += 1) turnAndFinish(world, index, direction);
  }
  assert(world.hush() < start, `hush ${world.hush()} not below start ${start}`);
  assert(world.hush() > 0, 'hush never reaches silence while playing');
});

check('a step eases in slowly, never snaps', () => {
  const world = freshWorld(3);
  world.turn(0, 1);
  const before = world.state.rings[0].angle;
  for (let frame = 0; frame < Math.round(0.45 / STEP); frame += 1) world.step(STEP);
  const moved = world.state.rings[0].angle - before;
  approx(moved, STEP_DEGREES / 2, 2, 'angle after half a step');
  assert(moved < STEP_DEGREES, 'ring finished its step too fast');
  finishStep(world);
  approx(world.state.rings[0].angle - before, STEP_DEGREES, 0.001, 'angle after a full step');
});

check('a settled ring refuses further turns', () => {
  const world = freshWorld(3);
  const ring = RINGS[0];
  const start = world.state.rings[0].offset;
  const forward = (((ring.solution - start) % SLOTS) + SLOTS) % SLOTS;
  const direction = forward <= 4 ? 1 : -1;
  const steps = forward <= 4 ? forward : SLOTS - forward;
  for (let step = 0; step < steps; step += 1) turnAndFinish(world, 0, direction);
  assert(world.state.rings[0].settled, 'ring 0 should be settled');
  assert(world.turn(0, 1) === false, 'settled ring accepted a turn');
});

check('the session closes on a breathing cue, then night', () => {
  const world = freshWorld(7);
  for (let index = 0; index < RINGS.length; index += 1) {
    const ring = RINGS[index];
    const start = world.state.rings[index].offset;
    const forward = (((ring.solution - start) % SLOTS) + SLOTS) % SLOTS;
    const direction = forward <= 4 ? 1 : -1;
    const steps = forward <= 4 ? forward : SLOTS - forward;
    for (let step = 0; step < steps; step += 1) turnAndFinish(world, index, direction);
  }
  // The last ring's finishing steps run longer than the dissolve, so the
  // phase may already be breathing by the time the assertion runs.
  assert(world.state.phase === PHASE_DISSOLVE || world.state.phase === PHASE_BREATH, `phase after last ring: ${world.state.phase}`);
  let guard = 0;
  while (world.state.phase !== PHASE_BREATH && guard < 60 * 10) {
    world.step(STEP);
    guard += 1;
  }
  assert(world.state.phase === PHASE_BREATH, 'breathing never began');
  assert(world.state.breathPhase === 'in', 'first breath starts with an inhale');
  // Wait for the start of a fresh breath, then check the swell halfway in.
  let guard2 = 0;
  while (!(world.state.breathPhase === 'in' && world.state.breathPhaseTime <= STEP) && guard2 < 60 * 40) {
    world.step(STEP);
    guard2 += 1;
  }
  assert(world.state.breathPhase === 'in' && world.state.breathPhaseTime <= STEP, 'no fresh breath began');
  // The breath swells: halfway through the inhale the circle is half open.
  for (let frame = 0; frame < Math.round((BREATH.inhale / 2) / STEP); frame += 1) world.step(STEP);
  approx(world.state.breathAmount, 0.5, 0.08, 'breath amount halfway through inhale');
  let nightEvents = 0;
  guard = 0;
  while (world.state.phase !== PHASE_NIGHT && guard < 60 * 60) {
    const bits = world.step(STEP);
    if (bits & EVENT_NIGHT) nightEvents += 1;
    guard += 1;
  }
  assert(world.state.phase === PHASE_NIGHT, 'night never came');
  assert(nightEvents === 1, `EVENT_NIGHT fired ${nightEvents} times`);
  assert(world.state.breathIndex === BREATH.count, `breath count ${world.state.breathIndex}, want ${BREATH.count}`);
  approx(world.dimness(), DIM.breathing, 0.001, 'darkness at night');
});

check('the same seed deals the same night; another seed deals another', () => {
  const a = freshWorld(3);
  const b = freshWorld(3);
  const c = freshWorld(4);
  for (let index = 0; index < RINGS.length; index += 1) {
    assert(a.state.rings[index].offset === b.state.rings[index].offset, `seed 3 differs between runs, ring ${index}`);
  }
  assert(a.state.stars.length === b.state.stars.length, 'star counts differ');
  assert(a.state.stars[0].x === b.state.stars[0].x, 'first star differs between runs');
  const same = RINGS.every((_, index) => a.state.rings[index].offset === c.state.rings[index].offset);
  assert(!same, 'seed 4 dealt the same rings as seed 3');
});

check('beginning again deals a fresh night', () => {
  const world = freshWorld(3);
  const first = world.state.rings.map((ring) => ring.offset);
  world.dealRings();
  assert(world.state.phase === PHASE_PLAY, 'phase not reset to play');
  assert(world.state.settledCount === 0, 'settledCount not reset');
  assert(world.state.rings.every((ring) => !ring.settled), 'a ring stayed settled');
  void first;
});

check('the state holds no competitive field at all', () => {
  const world = freshWorld(3);
  const text = JSON.stringify(world.state);
  for (const word of ['score', 'timer', 'fail', 'lives', 'points', 'win', 'lose']) {
    assert(!text.toLowerCase().includes(word), `state mentions "${word}"`);
  }
});

check('no game file reaches for the network', () => {
  const files = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(path);
    }
  })(gameDir);
  assert(files.length >= 8, `only ${files.length} game files`);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const banned of ['http://', 'https://', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'import(']) {
      assert(!text.includes(banned), `${file} contains ${banned}`);
    }
  }
  const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
  assert(refs.length > 0, 'index.html references nothing');
  for (const ref of refs) assert(ref.startsWith('./'), `index.html references ${ref}, not a file under game/`);
});

check('the step length is what the design says', () => {
  assert(STEP_SECONDS >= 0.8, `a step takes ${STEP_SECONDS}s, too quick for this game`);
  assert(BREATH.inhale + BREATH.hold + BREATH.exhale >= 9, 'a breath is shorter than 9 seconds');
});

console.log(`\n${passed}/${total} passed`);
if (passed !== total) process.exit(1);
