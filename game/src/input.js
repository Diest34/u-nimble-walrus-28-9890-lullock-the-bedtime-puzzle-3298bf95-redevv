// Keyboard and pointer input. One-shot presses (begin, mute, begin again)
// are queued as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. Turning is a step at a time:
// holding a key down repeats only through the key's own repeat, and every
// step still takes its slow ~0.9 s to ease in.

export const ACTION_CONFIRM = 1;
export const ACTION_MUTE = 2;
export const ACTION_AGAIN = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const MUTE = new Set(['KeyM']);
const AGAIN = new Set(['KeyR']);
const RING_KEYS = new Map([
  ['Digit1', 0],
  ['Digit2', 1],
  ['Digit3', 2],
]);

export function createInput(canvas) {
  let left = false;
  let right = false;
  let actions = 0;
  // The ring the keys turn: 0 inner, 1 middle, 2 outer. Clicking a ring chooses it too.
  let chosen = 1;
  // Pointer drag state: the angle around the moon where the drag began, and
  // how many steps the drag has already turned, so a slow drag turns slowly.
  let dragging = false;
  let dragRing = -1;
  let dragAngle = 0;
  let dragSteps = 0;
  // The newest pointer position, in canvas pixels, for picking a ring.
  let pointerX = 0;
  let pointerY = 0;
  let pointerSeen = false;

  function angleAroundMoon(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 1280;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 720;
    return Math.atan2(y - 360, x - 640);
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) {
      left = true;
      event.preventDefault();
    } else if (RIGHT.has(event.code)) {
      right = true;
      event.preventDefault();
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (AGAIN.has(event.code)) {
      if (!event.repeat) actions |= ACTION_AGAIN;
    } else if (RING_KEYS.has(event.code)) {
      chosen = RING_KEYS.get(event.code);
    } else {
      return;
    }
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    dragging = false;
    dragRing = -1;
  });

  canvas.addEventListener('pointerdown', (event) => {
    pointerSeen = true;
    const rect = canvas.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 1280;
    pointerY = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 720;
    // Which ring is under the pointer? The nearest ring within a touch of it.
    const dx = pointerX - 640;
    const dy = pointerY - 360;
    const distance = Math.hypot(dx, dy);
    const radii = [118, 188, 258];
    let best = -1;
    let bestGap = 34;
    for (let index = 0; index < radii.length; index += 1) {
      const gap = Math.abs(distance - radii[index]);
      if (gap < bestGap) {
        bestGap = gap;
        best = index;
      }
    }
    if (best >= 0) {
      chosen = best;
      dragging = true;
      dragRing = best;
      dragAngle = angleAroundMoon(event.clientX, event.clientY);
      dragSteps = 0;
    }
    actions |= ACTION_CONFIRM;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 1280;
    pointerY = ((event.clientY - rect.top) / Math.max(1, rect.height)) * 720;
    pointerSeen = true;
    if (!dragging || dragRing < 0) return;
    const angle = angleAroundMoon(event.clientX, event.clientY);
    let delta = angle - dragAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    // A drag turns a ring only a step at a time, 45 degrees per step.
    const steps = Math.trunc(delta / (Math.PI / 4));
    if (steps !== dragSteps) {
      dragSteps = steps;
      dragAngle = angle;
      // The loop reads this through pendingDragTurns and turns the ring.
      pendingDrag.push({ ring: dragRing, direction: steps > 0 ? 1 : -1 });
    }
  });
  function endDrag() {
    dragging = false;
    dragRing = -1;
    dragSteps = 0;
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // Drag turns, queued one per step the pointer crossed.
  const pendingDrag = [];

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The ring the keys (and the next drag) turn. */
    chosenRing() {
      return chosen;
    },
    /** Where the pointer last was, in playfield pixels, or null. */
    pointer() {
      return pointerSeen ? { x: pointerX, y: pointerY } : null;
    },
    /** Drag turns queued since the last call, each { ring, direction }. */
    takeDragTurns() {
      return pendingDrag.splice(0, pendingDrag.length);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
