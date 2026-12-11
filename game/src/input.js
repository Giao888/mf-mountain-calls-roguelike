// Keyboard input for the roguelike. One keypress is one turn: the held
// direction is read each frame, and one-shot presses (confirm, pause,
// drink, new run, wait) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DRINK = 4;
export const ACTION_RESTART = 8;
export const ACTION_WAIT = 16;

const DIRS = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

/** Diagonal steps on QEZC (and YUBN): the pass is a grid, diagonals count. */
const DIAGONALS = {
  KeyQ: [-1, -1],
  KeyE: [1, -1],
  KeyZ: [-1, 1],
  KeyC: [1, 1],
  KeyY: [-1, -1],
  KeyU: [1, -1],
  KeyB: [-1, 1],
  KeyN: [1, 1],
};

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DRINK = new Set(['KeyH']);
const RESTART = new Set(['KeyR']);
const WAIT = new Set(['Period', 'NumpadDecimal']);

export function createInput(target) {
  let held = null;
  let actions = 0;

  function press(event) {
    // H drinks a draught: it is a one-shot, not a movement key, so the
    // movement set stays arrows + WASD (H is not a step key here).
    if (DRINK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DRINK;
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (WAIT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_WAIT;
    } else if (DIRS[event.code] || DIAGONALS[event.code]) {
      held = DIRS[event.code] ?? DIAGONALS[event.code];
    } else {
      return;
    }
    event.preventDefault();
  }

  window.addEventListener('keydown', press);
  window.addEventListener('keyup', (event) => {
    if (held && (DIRS[event.code] ?? DIAGONALS[event.code]) === held) held = null;
  });
  window.addEventListener('blur', () => {
    held = null;
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The held step direction, or null when no movement key is held. */
    heldDirection() {
      return held;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
