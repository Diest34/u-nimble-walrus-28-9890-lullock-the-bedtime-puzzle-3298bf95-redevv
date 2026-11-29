// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The session moves between four screens:
// title, play, breathing and night. A ring turns only one slow step at a
// time, and never while its last step is still easing in.
//
// ?seed=N fixes the night's arrangement. ?shot=start|play|dusk|breath (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { RINGS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BREATH_PHASE, EVENT_BREATH_START, EVENT_NIGHT, EVENT_SETTLED, PHASE_BREATH, PHASE_NIGHT } from './world.js';
import { ACTION_AGAIN, ACTION_CONFIRM, ACTION_MUTE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_BREATH, SCREEN_NIGHT, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

// Any page error is written into the title, so a headless smoke test can see it.
window.addEventListener('error', (event) => {
  document.title = `page-error: ${event.message}`;
});

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, { chosen: 1, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      document.title = 'shot-ready';
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();
  // Rings that have already had their chime, so a settled ring chimes once.
  const chimed = new Set();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each settling.
  function announce(message) {
    status.textContent = message;
  }

  function begin() {
    world.dealRings();
    chimed.clear();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Turn the rings so each firefly rests on its faint outline. There is no hurry.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE) begin();
      else if (screen === SCREEN_NIGHT) begin();
    }
    if (actions & ACTION_AGAIN && screen === SCREEN_NIGHT) {
      audio.ensure();
      begin();
    }
  }

  function handleTurns() {
    if (screen !== SCREEN_PLAY) return;
    const chosen = input.chosenRing();
    const ringState = world.state.rings[chosen];
    // A new step waits until the last one has eased into place: the puzzle
    // can never be rushed, however fast the keys are pressed.
    const ready = ringState.angle === ringState.targetAngle && !ringState.settled;
    const direction = input.direction();
    if (ready && direction !== 0) {
      audio.ensure();
      if (world.turn(chosen, direction)) audio.tick();
    }
    for (const drag of input.takeDragTurns()) {
      const dragged = world.state.rings[drag.ring];
      if (dragged.angle === dragged.targetAngle && !dragged.settled) {
        audio.ensure();
        if (world.turn(drag.ring, drag.direction)) audio.tick();
      }
    }
  }

  function handleEvents(events) {
    if (events & EVENT_SETTLED) {
      for (let index = 0; index < RINGS.length; index += 1) {
        if (world.state.rings[index].settled && !chimed.has(index)) {
          chimed.add(index);
          audio.chime(RINGS[index].chime);
          announce(`The ${['inner', 'middle', 'outer'][index]} ring rests. The night grows a little darker.`);
        }
      }
    }
    if (events & EVENT_BREATH_START) {
      screen = SCREEN_BREATH;
      announce('All three rings rest. Breathe in… breathe out…');
    }
    if (events & EVENT_BREATH_PHASE) {
      const phase = world.state.breathPhase;
      announce(phase === 'in' ? 'Breathe in.' : phase === 'hold' ? 'Hold.' : 'Breathe out.');
    }
    if (events & EVENT_NIGHT) {
      screen = SCREEN_NIGHT;
      announce('Good night. The fireflies are home.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP);
      return;
    }
    const events = world.step(STEP);
    if (world.state.phase === PHASE_BREATH && screen === SCREEN_PLAY) screen = SCREEN_BREATH;
    if (world.state.phase === PHASE_NIGHT && screen !== SCREEN_NIGHT) screen = SCREEN_NIGHT;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleTurns();
    while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_BREATH || screen === SCREEN_NIGHT)) {
      step();
      accumulator -= STEP;
    }
    audio.setHush(world.hush());
    renderer.draw(world, screen, { chosen: input.chosenRing(), muted: audio.isMuted() });
  }

  announce('Lullock. A bedtime puzzle that dims you to sleep. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
