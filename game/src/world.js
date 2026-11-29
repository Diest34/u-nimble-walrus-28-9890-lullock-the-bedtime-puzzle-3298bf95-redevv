// Lullock's rules and state, with no drawing and no browser in it: three
// rings turning around a moon, the fireflies on them, the ghosts they belong
// to, the sky dimming as rings settle, and the breathing cue that closes the
// session. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.

import {
  BREATH, CENTRE, DIM, DISSOLVE_SECONDS, DRIFT_DEGREES_PER_SECOND,
  RINGS, SLOTS, START_DISTANCE, STEP_DEGREES, STEP_SECONDS,
} from './config.js';
import { randomInt } from './random.js';

export const EVENT_SETTLED = 1;
export const EVENT_BREATH_START = 2;
export const EVENT_BREATH_PHASE = 4;
export const EVENT_NIGHT = 8;

export const PHASE_PLAY = 'play';
export const PHASE_DISSOLVE = 'dissolve';
export const PHASE_BREATH = 'breath';
export const PHASE_NIGHT = 'night';

/** Seconds a ring needs to ease one step into place. */
const STEP_TIME = STEP_SECONDS;
/** How gently the ease moves: a smooth sine in and out, never a snap. */
function easeInOut(t) {
  return 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
}

/**
 * The offsets (0..7) that line a ring's fireflies up with its ghosts. A ring
 * is built so exactly one offset aligns; this is the check the tests run.
 */
export function aligningOffsets(ringIndex) {
  const ring = RINGS[ringIndex];
  const found = [];
  for (let offset = 0; offset < SLOTS; offset += 1) {
    const placed = ring.motes.map((slot) => (slot + offset) % SLOTS).sort((a, b) => a - b);
    const wanted = [...ring.ghosts].sort((a, b) => a - b);
    if (placed.every((slot, index) => slot === wanted[index])) found.push(offset);
  }
  return found;
}

export function createWorld(random) {
  // One entry per ring: its offset (steps from home), the angle it is drawn
  // at, the angle it is easing toward, and whether it has settled.
  const rings = RINGS.map((ring) => ({
    offset: 0,
    angle: 0,
    targetAngle: 0,
    settled: false,
    settleGlow: 0,
  }));
  // The night's stars, fixed by the seed: position, size, twinkle phase.
  const stars = [];
  for (let index = 0; index < 90; index += 1) {
    stars.push({
      x: random() * 1280,
      y: random() * 560,
      radius: 0.6 + random() * 1.4,
      phase: random() * Math.PI * 2,
      speed: 0.4 + random() * 0.8,
    });
  }
  const state = {
    rings,
    stars,
    drift: 0,
    settledCount: 0,
    phase: PHASE_PLAY,
    phaseTime: 0,
    breathIndex: 0,
    breathPhase: 'in',
    breathPhaseTime: 0,
    breathAmount: 0,
    elapsed: 0,
  };

  function dealRings() {
    for (let index = 0; index < RINGS.length; index += 1) {
      const ring = RINGS[index];
      const ringState = rings[index];
      // Start a few steps away from settled, either direction, never on it.
      const distance = randomInt(random, START_DISTANCE.min, START_DISTANCE.max);
      const direction = random() < 0.5 ? -1 : 1;
      ringState.offset = (((ring.solution + direction * distance) % SLOTS) + SLOTS) % SLOTS;
      ringState.angle = ringState.offset * STEP_DEGREES;
      ringState.targetAngle = ringState.angle;
      ringState.settled = false;
      ringState.settleGlow = 0;
    }
    state.settledCount = 0;
    state.phase = PHASE_PLAY;
    state.phaseTime = 0;
    state.breathIndex = 0;
    state.breathPhase = 'in';
    state.breathPhaseTime = 0;
    state.breathAmount = 0;
  }

  /** How dark the sky is, 0..1: it only ever deepens as rings settle. */
  function dimness() {
    if (state.phase === PHASE_NIGHT) return DIM.breathing;
    if (state.phase === PHASE_BREATH) {
      return DIM.base + DIM.perRing * RINGS.length + (DIM.breathing - (DIM.base + DIM.perRing * RINGS.length)) * Math.min(1, state.phaseTime / DISSOLVE_SECONDS);
    }
    return DIM.base + DIM.perRing * state.settledCount;
  }

  /** How much of the hum stays: quieter the darker the sky. */
  function hush() {
    return 1 - (1 - 0.45) * (dimness() / DIM.breathing);
  }

  /** Turn ring `index` one step: +1 clockwise, -1 the other way. A settled ring stays put. */
  function turn(index, direction) {
    const ringState = rings[index];
    if (state.phase !== PHASE_PLAY || ringState.settled) return false;
    // A step already easing is finished first in spirit: queue on top of it.
    // The target angle stays continuous (turning back from 0 goes to -45,
    // not all the way around to 315), so every step is the same short ease.
    const current = Math.round(ringState.targetAngle / STEP_DEGREES);
    ringState.offset = (((current + direction) % SLOTS) + SLOTS) % SLOTS;
    ringState.targetAngle = ringState.targetAngle + direction * STEP_DEGREES;
    return true;
  }

  /** True when a ring's fireflies rest on their ghosts. */
  function isAligned(index) {
    return aligningOffsets(index).includes(rings[index].offset);
  }

  function step(dt) {
    let events = 0;
    state.elapsed += dt;
    state.drift += DRIFT_DEGREES_PER_SECOND * dt;

    for (let index = 0; index < rings.length; index += 1) {
      const ringState = rings[index];
      // Ease the drawn angle toward its target, one slow step at a time.
      const diff = ringState.targetAngle - ringState.angle;
      if (diff !== 0) {
        const stepAngle = (STEP_DEGREES / STEP_TIME) * dt;
        ringState.angle += Math.abs(diff) <= stepAngle ? diff : Math.sign(diff) * stepAngle;
      }
      if (ringState.settleGlow > 0) ringState.settleGlow = Math.max(0, ringState.settleGlow - dt / 3);
      // A ring settles the moment its step finishes on the aligning offset.
      if (state.phase === PHASE_PLAY && !ringState.settled && ringState.angle === ringState.targetAngle && isAligned(index)) {
        ringState.settled = true;
        ringState.settleGlow = 1;
        state.settledCount += 1;
        events |= EVENT_SETTLED;
        if (state.settledCount === RINGS.length) {
          state.phase = PHASE_DISSOLVE;
          state.phaseTime = 0;
        }
      }
    }

    if (state.phase === PHASE_DISSOLVE) {
      state.phaseTime += dt;
      if (state.phaseTime >= DISSOLVE_SECONDS) {
        state.phase = PHASE_BREATH;
        state.phaseTime = 0;
        state.breathIndex = 0;
        state.breathPhase = 'in';
        state.breathPhaseTime = 0;
        events |= EVENT_BREATH_START;
      }
      return events;
    }

    if (state.phase === PHASE_BREATH) {
      state.phaseTime += dt;
      state.breathPhaseTime += dt;
      const lengths = { in: BREATH.inhale, hold: BREATH.hold, out: BREATH.exhale };
      if (state.breathPhase === 'in') {
        state.breathAmount = easeInOut(state.breathPhaseTime / BREATH.inhale);
      } else if (state.breathPhase === 'hold') {
        state.breathAmount = 1;
      } else {
        state.breathAmount = 1 - easeInOut(state.breathPhaseTime / BREATH.exhale);
      }
      if (state.breathPhaseTime >= lengths[state.breathPhase]) {
        state.breathPhaseTime = 0;
        if (state.breathPhase === 'in') state.breathPhase = 'hold';
        else if (state.breathPhase === 'hold') state.breathPhase = 'out';
        else {
          state.breathIndex += 1;
          if (state.breathIndex >= BREATH.count) {
            state.phase = PHASE_NIGHT;
            state.phaseTime = 0;
            state.breathAmount = 0;
            events |= EVENT_NIGHT;
            return events;
          }
          state.breathPhase = 'in';
        }
        events |= EVENT_BREATH_PHASE;
      }
      return events;
    }

    if (state.phase === PHASE_NIGHT) state.phaseTime += dt;
    return events;
  }

  dealRings();
  return { state, step, turn, dealRings, dimness, hush, isAligned, centre: CENTRE };
}
