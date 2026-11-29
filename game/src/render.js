// Drawing only: the world's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the night colour. Everything is drawn in code on one canvas:
// a gradient sky, twinkling stars, a sleepy moon, three thin rings with
// glowing fireflies and faint ghost outlines, and — over it all — a darkness
// that deepens as the rings settle. Text is Georgia, soft and unhurried.
import { BREATH_CIRCLE, CENTRE, FIELD, FONT, FONT_UI, PALETTE, RINGS, SLOTS, STEP_DEGREES } from './config.js';
import { PHASE_BREATH, PHASE_DISSOLVE, PHASE_NIGHT, PHASE_PLAY } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_BREATH = 'breath';
export const SCREEN_NIGHT = 'night';

const RING_NAMES = ['inner ring', 'middle ring', 'outer ring'];

function angleFor(slot, driftDegrees, ringAngle) {
  return ((slot * STEP_DEGREES + ringAngle + driftDegrees) * Math.PI) / 180 - Math.PI / 2;
}

function slotPoint(radius, angle) {
  return { x: CENTRE.x + radius * Math.cos(angle), y: CENTRE.y + radius * Math.sin(angle) };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font) {
    const key = `${size}|${font}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawSky(state, dim) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Stars fade as the sky dims, and twinkle slowly on their own.
    const starAlpha = Math.max(0.12, 1 - dim * 0.9);
    for (const star of state.stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.elapsed * star.speed + star.phase);
      context.globalAlpha = starAlpha * twinkle;
      context.fillStyle = PALETTE.star;
      context.beginPath();
      context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    // Low hills, darker than the sky, for the moon to rest above.
    context.fillStyle = PALETTE.horizon;
    context.beginPath();
    context.moveTo(0, 720);
    context.lineTo(0, 640);
    context.bezierCurveTo(300, 590, 520, 660, 820, 630);
    context.bezierCurveTo(1020, 612, 1160, 652, 1280, 628);
    context.lineTo(1280, 720);
    context.closePath();
    context.fill();
  }

  function drawMoon(state, dim) {
    const glow = context.createRadialGradient(CENTRE.x, CENTRE.y, 10, CENTRE.x, CENTRE.y, 150);
    glow.addColorStop(0, 'rgba(245, 238, 218, 0.28)');
    glow.addColorStop(1, 'rgba(245, 238, 218, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, 150, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, 52, 0, Math.PI * 2);
    context.fill();
    // Closed eyes and a small, contented mouth: the moon is already half asleep.
    context.strokeStyle = '#8a7f5e';
    context.lineWidth = 3;
    context.lineCap = 'round';
    context.beginPath();
    context.arc(CENTRE.x - 18, CENTRE.y - 4, 8, Math.PI * 1.15, Math.PI * 1.85);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE.x + 18, CENTRE.y - 4, 8, Math.PI * 1.15, Math.PI * 1.85);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y + 14, 10, Math.PI * 0.15, Math.PI * 0.85);
    context.stroke();
  }

  function drawRings(state, dim, chosen) {
    for (let index = 0; index < RINGS.length; index += 1) {
      const ring = RINGS[index];
      const ringState = state.rings[index];
      const settled = ringState.settled;
      const isChosen = index === chosen && state.phase === PHASE_PLAY;
      // The ring itself: a little brighter when chosen, a little warmer when settled.
      context.strokeStyle = settled ? ring.hue : isChosen ? PALETTE.ringChosen : PALETTE.ring;
      context.globalAlpha = settled ? 0.9 : isChosen ? 0.9 : 0.55;
      context.lineWidth = isChosen ? 3 : 2;
      context.beginPath();
      context.arc(CENTRE.x, CENTRE.y, ring.radius, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      // Ghosts: faint hollow circles where the fireflies belong.
      for (const slot of ring.ghosts) {
        const point = slotPoint(ring.radius, angleFor(slot, state.drift, 0));
        context.strokeStyle = PALETTE.ghost;
        context.globalAlpha = settled ? 0.15 : 0.5;
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(point.x, point.y, 11, 0, Math.PI * 2);
        context.stroke();
      }
      context.globalAlpha = 1;
      // Fireflies: warm glowing dots, riding the ring as it turns.
      for (const slot of ring.motes) {
        const point = slotPoint(ring.radius, angleFor(slot, state.drift, ringState.angle));
        const onGhost = settled || ring.ghosts.includes(((slot + ringState.offset) % SLOTS + SLOTS) % SLOTS);
        const glowRadius = onGhost ? 22 : 15;
        const glow = context.createRadialGradient(point.x, point.y, 1, point.x, point.y, glowRadius);
        glow.addColorStop(0, ring.hue);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        context.globalAlpha = settled ? 0.9 : 0.75;
        context.fillStyle = glow;
        context.beginPath();
        context.arc(point.x, point.y, glowRadius, 0, Math.PI * 2);
        context.fill();
        context.globalAlpha = 1;
        context.fillStyle = settled ? '#fff6dd' : ring.hue;
        context.beginPath();
        context.arc(point.x, point.y, onGhost ? 7 : 5.5, 0, Math.PI * 2);
        context.fill();
      }
      // A settled ring keeps a soft halo for a few seconds.
      if (ringState.settleGlow > 0) {
        context.strokeStyle = ring.hue;
        context.globalAlpha = ringState.settleGlow * 0.5;
        context.lineWidth = 6;
        context.beginPath();
        context.arc(CENTRE.x, CENTRE.y, ring.radius, 0, Math.PI * 2);
        context.stroke();
        context.globalAlpha = 1;
      }
    }
  }

  function drawHint(state, chosen, muted) {
    const settled = state.settledCount;
    const line = settled === 0
      ? 'Turn the rings so each firefly rests on its faint outline. There is no hurry.'
      : settled === 1
        ? 'One ring rests. The night grows a little darker.'
        : settled === 2
          ? 'Two rings rest. Almost quiet now.'
          : 'All three rings rest.';
    text(line, FIELD.width / 2, 690, 20, PALETTE.muted, 'center', FONT);
    const ringLine = `the ${RING_NAMES[chosen]} is chosen — click a ring, or press 1 2 3 · turn with ← → · M ${muted ? 'unmute' : 'mute'}`;
    text(ringLine, FIELD.width / 2, 36, 16, PALETTE.muted, 'center', FONT_UI);
  }

  function drawTitle() {
    context.fillStyle = 'rgba(5, 7, 15, 0.35)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('Lullock', FIELD.width / 2, 150, 72, PALETTE.text, 'center', FONT);
    text('a bedtime puzzle that dims you to sleep', FIELD.width / 2, 196, 24, PALETTE.muted, 'center', FONT);
    text('Turn the rings. Settle the fireflies. Let the night grow dark.', FIELD.width / 2, 560, 21, PALETTE.text, 'center', FONT);
    text('Click a ring to choose it, drag gently or press ← → to turn it.', FIELD.width / 2, 594, 18, PALETTE.muted, 'center', FONT_UI);
    text('No hurry. Nothing to win. Nothing to lose.', FIELD.width / 2, 626, 18, PALETTE.muted, 'center', FONT_UI);
    text('press Space or click to begin', FIELD.width / 2, 668, 20, '#ffd9a0', 'center', FONT);
  }

  function drawBreath(state) {
    const radius = BREATH_CIRCLE.min + (BREATH_CIRCLE.max - BREATH_CIRCLE.min) * state.breathAmount;
    const glow = context.createRadialGradient(CENTRE.x, CENTRE.y, radius * 0.2, CENTRE.x, CENTRE.y, radius * 1.6);
    glow.addColorStop(0, 'rgba(183, 200, 245, 0.20)');
    glow.addColorStop(1, 'rgba(183, 200, 245, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, radius * 1.6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(232, 236, 247, 0.85)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(CENTRE.x, CENTRE.y, radius, 0, Math.PI * 2);
    context.stroke();
    const word = state.breathPhase === 'in' ? 'breathe in…' : state.breathPhase === 'hold' ? 'hold…' : 'breathe out…';
    text(word, CENTRE.x, CENTRE.y + 8, 30, PALETTE.text, 'center', FONT);
    const left = 3 - state.breathIndex;
    text(left === 3 ? 'three slow breaths' : left === 2 ? 'two more breaths' : 'one last breath', CENTRE.x, 640, 19, PALETTE.muted, 'center', FONT);
  }

  function drawNight() {
    context.fillStyle = 'rgba(5, 7, 15, 0.25)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('good night.', FIELD.width / 2, 350, 54, PALETTE.text, 'center', FONT);
    text('The fireflies are home. The night is quiet now.', FIELD.width / 2, 400, 21, PALETTE.muted, 'center', FONT);
    text('press R or click to begin again', FIELD.width / 2, 452, 19, '#ffd9a0', 'center', FONT);
  }

  /** Paint one frame: sky, moon, rings, then the deepening dark, then words. */
  function draw(world, screen, ui) {
    const state = world.state;
    const dim = world.dimness();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.dim;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(state, dim);
    drawMoon(state, dim);
    const showPuzzle = screen === SCREEN_TITLE || screen === SCREEN_PLAY || state.phase === PHASE_DISSOLVE;
    if (showPuzzle) drawRings(state, dim, ui.chosen);
    // The deepening dark, over the scene but under the words.
    if (dim > 0) {
      context.fillStyle = PALETTE.dim;
      context.globalAlpha = dim;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_TITLE) drawTitle();
    else if (screen === SCREEN_PLAY) drawHint(state, ui.chosen, ui.muted);
    else if (screen === SCREEN_BREATH && state.phase === PHASE_BREATH) drawBreath(state);
    else if (screen === SCREEN_NIGHT) drawNight();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
