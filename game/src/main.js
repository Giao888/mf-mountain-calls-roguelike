// Boot and the one loop: one keyboard turn at a time. Input is read every
// frame; a held direction steps once per frame while held (with a small
// repeat delay, so a tap is exactly one turn), and one-shot presses are
// taken once. The game moves between four screens: title, play, paused
// and over (death or homecoming).
//
// ?seed=N fixes the pass, the quest and the gear. ?shot=start|encounter|
// return|end (with &seed=N) stages that scene instead of running the loop,
// paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_DRINK, ACTION_PAUSE, ACTION_RESTART, ACTION_WAIT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let lastStep = 0;

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and each turn's news.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. ${world.state.quest.name}. ${world.state.clue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.won && (best === 0 || world.state.turns < best)) {
      best = world.state.turns;
      saveBest(best);
    }
    announce(world.state.won ? `Victory. ${world.state.outcome}` : `You died. ${world.state.outcome}`);
  }

  function newSeed() {
    window.location.search = `?seed=${Math.floor(Math.random() * 4294967296)}`;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_OVER || screen === SCREEN_TITLE)) {
      newSeed();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      if (screen === SCREEN_TITLE) startGame();
      else newSeed();
      return;
    }
    if (screen === SCREEN_PAUSED && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_DRINK) {
      world.drinkPotion();
      if (world.state.over) endGame();
      return;
    }
    if (actions & ACTION_WAIT) {
      world.step(0, 0);
      if (world.state.over) endGame();
    }
  }

  function stepHeld(now) {
    // A held key repeats at ~6 steps a second after a short first delay,
    // so holding a direction walks, and a tap is exactly one turn.
    if (now - lastStep < 150) return;
    const dir = input.heldDirection();
    if (!dir) return;
    lastStep = now;
    world.step(dir[0], dir[1]);
    if (world.state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    handleActions();
    if (screen === SCREEN_PLAY) stepHeld(now);
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the mountain
  // move unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce(`When the Mountain Calls. ${world.state.quest.name}. Press Enter to set out.`);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
