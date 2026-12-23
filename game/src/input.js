// Keyboard and touch input, reduced to the few verbs the race needs:
// steer, drift (which loads the tires), lift (which cools them), use an
// item, and open the codex. HOLD versus LIFT is the whole game, so both
// verbs sit under the player's strongest fingers.
export const keys = {
  left: false,
  right: false,
  drift: false,
  lift: false,
  item: false,
  codex: false,
  start: false,
};

const BINDINGS = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'drift',
  KeyW: 'drift',
  Space: 'drift',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
  ArrowDown: 'lift',
  KeyS: 'lift',
  KeyE: 'item',
  KeyC: 'codex',
  Enter: 'start',
};

export function attachInput(target) {
  target.addEventListener('keydown', (event) => {
    const verb = BINDINGS[event.code];
    if (!verb) return;
    keys[verb] = true;
    if (event.code.startsWith('Arrow') || event.code === 'Space') {
      event.preventDefault();
    }
  });
  target.addEventListener('keyup', (event) => {
    const verb = BINDINGS[event.code];
    if (verb) keys[verb] = false;
  });
  target.addEventListener('blur', () => {
    for (const verb of Object.keys(keys)) keys[verb] = false;
  });
}

// Touch halves: left third steers left, right third steers right, and a
// two-finger touch means lift. Kept deliberately crude; the keyboard is
// the intended controller and the HUD says so.
export function attachTouch(canvas) {
  const setFromTouches = (event) => {
    keys.left = false;
    keys.right = false;
    keys.lift = event.touches.length >= 2;
    for (const touch of event.touches) {
      const third = canvas.clientWidth / 3;
      if (touch.clientX < third) keys.left = true;
      if (touch.clientX > third * 2) keys.right = true;
      if (touch.clientX >= third && touch.clientX <= third * 2) {
        keys.drift = true;
      }
    }
    if (event.touches.length === 0) keys.drift = false;
  };
  canvas.addEventListener('touchstart', setFromTouches, { passive: true });
  canvas.addEventListener('touchmove', setFromTouches, { passive: true });
  canvas.addEventListener('touchend', setFromTouches, { passive: true });
}
