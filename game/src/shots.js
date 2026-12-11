// The screenshot scenes behind ?shot=start|encounter|return|end. Each one
// plays the real rules forward from a fresh world — no staged state, no
// hand-placed actors — steered by a simple autopilot, so the frame is what
// a short game really looks like and the same seed always gives the same
// frame.
import { SHOT_TURN_CAP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** The nearest living monster to the player, by Chebyshev distance. */
function nearestMonster(state) {
  const p = state.player;
  let best = null;
  let bestDist = Infinity;
  for (const m of state.monsters) {
    const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
    if (dist < bestDist) {
      bestDist = dist;
      best = m;
    }
  }
  return best;
}

/** Is a monster standing next to the player? */
function adjacentMonster(state) {
  const p = state.player;
  return state.monsters.find((m) => Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y)) === 1) ?? null;
}

/**
 * One autopilot step toward (tx, ty): follow the world's cautious
 * pathfinder one tile, bending around trouble. Returns false when no path
 * exists (a gear-gated tile is in the way).
 */
function stepToward(world, tx, ty) {
  const path = world.findSafePath(tx, ty);
  if (!path || path.length === 0) return false;
  world.step(path[0].dx, path[0].dy);
  return true;
}

/** Drink when hurt and a draught is at hand; never otherwise. */
function maybeDrink(world) {
  const p = world.state.player;
  if (p.hp <= 10 && p.potions > 0) world.drinkPotion();
}

/** The gear this quest's road needs, in the order the autopilot fetches it. */
function gearList(world) {
  const quest = world.state.quest.id;
  if (quest === 'relic') return ['rope', 'cloak'];
  if (quest === 'curse') return ['torch', 'cloak', 'sigil'];
  return ['torch', 'rope', 'cloak', 'sword'];
}

/**
 * Play toward the quest's objective with a goal-seeking autopilot: fetch the
 * gear the road needs, then the target, fighting whatever stands next to
 * the player on the way. Stops once the objective is done and the player
 * has taken a few steps home through the changed pass.
 */
function playToReturn(world) {
  const state = world.state;
  for (let turn = 0; turn < SHOT_TURN_CAP && !state.over; turn += 1) {
    if (state.returning) {
      // The changed pass may force the freezing Shelf on the way home: if
      // the Warm Cloak still lies where it fell, fetch it first.
      if (!state.player.gear.cloak) {
        const cloak = state.items.find((i) => i.kind === 'gear' && i.id === 'cloak' && !i.taken);
        if (cloak && stepToward(world, cloak.x, cloak.y)) continue;
      }
      // A few steps home through the changed pass, then hold the frame.
      for (let n = 0; n < 6 && !state.over; n += 1) {
        maybeDrink(world);
        if (!stepToward(world, state.start.x, state.start.y)) world.step(0, 0);
      }
      return true;
    }
    maybeDrink(world);
    const foe = adjacentMonster(state);
    if (foe) {
      // Badly hurt and no draught: give ground instead of dying on the spot.
      const p = state.player;
      if (p.hp <= 6 && p.potions === 0) {
        const away = { x: p.x + Math.sign(p.x - foe.x), y: p.y + Math.sign(p.y - foe.y) };
        if (world.walkable(away.x, away.y) && !world.monsterAt(away.x, away.y)) {
          world.step(Math.sign(p.x - foe.x), Math.sign(p.y - foe.y));
          continue;
        }
      }
      world.step(Math.sign(foe.x - state.player.x), Math.sign(foe.y - state.player.y));
      continue;
    }
    // Next uncollected gear on this quest's road.
    const wanted = gearList(world).find((id) => !state.player.gear[id]);
    if (wanted) {
      const item = state.items.find((i) => i.kind === 'gear' && i.id === wanted && !i.taken);
      if (item && stepToward(world, item.x, item.y)) continue;
    }
    // The quest's target: the relic's tile, the shrine's side, or the Beast.
    if (state.quest.id === 'relic' && state.target) {
      if (stepToward(world, state.target.x, state.target.y)) continue;
    } else if (state.quest.id === 'curse' && state.target) {
      if (stepToward(world, state.target.x, state.target.y)) continue;
      const near = state.items.find((i) => i.kind === 'shrine');
      if (near && stepToward(world, near.x + 1, near.y)) continue;
    } else if (state.quest.id === 'beast') {
      const beast = state.monsters.find((m) => m.kind === 'beast');
      if (beast) {
        // Path to a walkable tile beside the Beast, then bump-attack it.
        // (The tile straight toward the player can be a wall — try all four.)
        const sides = [
          { x: beast.x - 1, y: beast.y },
          { x: beast.x + 1, y: beast.y },
          { x: beast.x, y: beast.y - 1 },
          { x: beast.x, y: beast.y + 1 },
        ];
        let moved = false;
        for (const side of sides) {
          if (stepToward(world, side.x, side.y)) {
            moved = true;
            break;
          }
        }
        if (moved) continue;
        const foe2 = adjacentMonster(state);
        if (foe2) {
          world.step(Math.sign(foe2.x - state.player.x), Math.sign(foe2.y - state.player.y));
          continue;
        }
      }
    }
    // Nothing reachable: wait a turn and let the mountain come to us.
    world.step(0, 0);
  }
  return state.returning;
}

/**
 * Set `world` to the named scene (start, encounter, return or end; any
 * other name is start) and return the screen to draw over it and the best
 * run to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'encounter' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'encounter') {
    // Hunt the nearest monster, then stand next to it and take one hit, so
    // the frame shows the ordinary encounter with its real choice: fight
    // on, drink, or run — with the potion count and the HP bar in view.
    for (let turn = 0; turn < SHOT_TURN_CAP && !state.over; turn += 1) {
      const foe = adjacentMonster(state);
      if (foe) {
        world.step(0, 0); // wait: the foe hits, the choice is now yours
        return { screen: SCREEN_PLAY, best: 0 };
      }
      const monster = nearestMonster(state);
      if (!monster) break;
      // Step to the tile beside the monster, not onto it.
      const px = monster.x + (monster.x > state.player.x ? -1 : 1);
      const py = monster.y;
      if (!stepToward(world, px, py)) {
        if (!stepToward(world, monster.x, monster.y - 1)) break;
      }
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'return') {
    playToReturn(world);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  // end: a hurried player — charge every foe, never drink, never wait out
  // the cold. The mountain is patient; the run ends.
  for (let turn = 0; turn < SHOT_TURN_CAP && !state.over; turn += 1) {
    const foe = adjacentMonster(state);
    if (foe) {
      world.step(Math.sign(foe.x - state.player.x), Math.sign(foe.y - state.player.y));
      continue;
    }
    const monster = nearestMonster(state);
    if (monster) {
      if (!stepToward(world, monster.x, monster.y)) world.step(0, 0);
      continue;
    }
    // Nothing left to fight: stand in the cold of the Shelf and wait.
    if (!stepToward(world, 53, 17)) world.step(0, 0);
  }
  const over = state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.won ? state.turns : 0 };
}
