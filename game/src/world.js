// When the Mountain Calls — the pass, the quest, and the turn rules.
//
// No drawing and no browser in here: a seeded tile map of nine connected
// regions, one quest per seed, gear that gates the way, monsters that move
// after every player turn, and permadeath. step() advances one turn and
// returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound.
import { COLD, DENSITY, GEAR, MAP, MONSTERS, PLAYER, QUESTS, REGION, REGIONS, T } from './config.js';
import { pick, shuffle } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_QUEST = 4;
export const EVENT_OVER = 8;
export const EVENT_WIN = 16;
export const EVENT_RETURN = 32;

/** Region index (0-8, row-major) of a tile, or -1 on a border wall. */
export function regionAt(x, y) {
  const c = Math.floor((x - 1) / (REGION.w + 1));
  const r = Math.floor((y - 1) / (REGION.h + 1));
  if (c < 0 || c > 2 || r < 0 || r > 2) return -1;
  const lx = x - (1 + c * (REGION.w + 1));
  const ly = y - (1 + r * (REGION.h + 1));
  if (lx < 0 || lx >= REGION.w || ly < 0 || ly >= REGION.h) return -1;
  return r * 3 + c;
}

/** Top-left tile of a region. */
export function regionOrigin(index) {
  const r = Math.floor(index / 3);
  const c = index % 3;
  return { x: 1 + c * (REGION.w + 1), y: 1 + r * (REGION.h + 1) };
}

/** Centre tile of a region (where its gate sits on each shared border). */
export function regionCentre(index) {
  const o = regionOrigin(index);
  return { x: o.x + Math.floor(REGION.w / 2), y: o.y + Math.floor(REGION.h / 2) };
}

function neighbours(x, y) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

export function createWorld(random, seed) {
  const quest = QUESTS[seed % QUESTS.length];
  const map = [];
  for (let y = 0; y < MAP.rows; y += 1) map.push(new Array(MAP.cols).fill(T.wall));

  // Carve the nine regions out of the wall.
  for (let index = 0; index < 9; index += 1) {
    const o = regionOrigin(index);
    for (let y = o.y; y < o.y + REGION.h; y += 1) {
      for (let x = o.x; x < o.x + REGION.w; x += 1) map[y][x] = T.floor;
    }
  }

  // Gates on every shared border, at each region's centre line.
  const gates = [];
  function gate(x, y) {
    map[y][x] = T.gate;
    gates.push({ x, y, open: true });
  }
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 2; c += 1) {
      const left = r * 3 + c;
      const centre = regionCentre(left);
      gate(1 + (c + 1) * (REGION.w + 1) - 1, centre.y);
    }
  }
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      const above = r * 3 + c;
      const centre = regionCentre(above);
      gate(centre.x, 1 + (r + 1) * (REGION.h + 1) - 1);
    }
  }

  // Scattered terrain, seeded: pines in region 2, water in region 4,
  // snow across region 6, embers (dark floor) left plain in region 7.
  function scatter(region, glyph, count) {
    const o = regionOrigin(region);
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < 400) {
      guard += 1;
      const x = o.x + 1 + Math.floor(random() * (REGION.w - 2));
      const y = o.y + 1 + Math.floor(random() * (REGION.h - 2));
      if (map[y][x] === T.floor) {
        map[y][x] = glyph;
        placed += 1;
      }
    }
  }
  scatter(1, T.tree, 14);
  scatter(2, T.tree, 6);
  scatter(3, T.water, 8);
  scatter(5, T.snow, 26);
  scatter(6, T.tree, 4);
  scatter(7, T.tree, 8);

  // The Chasm (region 5): a band of '=' across the middle. Without rope it
  // cannot be crossed; the way around runs north or south through regions
  // 2 and 8. With rope it is the short road to the Summit.
  const chasm = regionOrigin(4);
  const chasmRow = chasm.y + Math.floor(REGION.h / 2);
  for (let x = chasm.x; x < chasm.x + REGION.w; x += 1) map[chasmRow][x] = T.chasm;

  // The trailhead: stairs down where the run starts, stairs up on the Summit.
  const start = regionCentre(0);
  const summit = regionCentre(8);
  map[start.y][start.x] = T.stairsDown;
  map[summit.y][summit.x] = T.stairsUp;

  // Gear, one piece per region, on a seeded free tile.
  const items = [];
  function freeTile(region, avoid) {
    const o = regionOrigin(region);
    let guard = 0;
    while (guard < 400) {
      guard += 1;
      const x = o.x + 1 + Math.floor(random() * (REGION.w - 2));
      const y = o.y + 1 + Math.floor(random() * (REGION.h - 2));
      if (map[y][x] !== T.floor) continue;
      if (avoid && avoid.x === x && avoid.y === y) continue;
      return { x, y };
    }
    return { x: o.x + 2, y: o.y + 2 };
  }
  function placeGear(id, region) {
    const at = freeTile(region);
    items.push({ kind: 'gear', id, glyph: GEAR[id].glyph, x: at.x, y: at.y, taken: false });
  }
  placeGear('torch', 1);
  placeGear('rope', 2);
  placeGear('cloak', 3);
  placeGear('sword', 4);
  placeGear('sigil', 6);
  // Potions in regions 2, 3, 5, 6 and 8.
  for (const region of [1, 2, 4, 5, 7]) {
    const at = freeTile(region);
    items.push({ kind: 'potion', id: 'potion', glyph: '!', x: at.x, y: at.y, taken: false });
  }
  // A clue stone in region 2: step on it for the second, true clue.
  const clueAt = freeTile(1);
  items.push({ kind: 'clue', id: 'clue', glyph: '?', x: clueAt.x, y: clueAt.y, taken: false });

  // The quest's target.
  let target = null;
  if (quest.id === 'relic') {
    const at = freeTile(8, summit);
    target = { kind: 'relic', id: 'relic', glyph: '*', x: at.x, y: at.y, taken: false };
    items.push(target);
  } else if (quest.id === 'curse') {
    const at = freeTile(7);
    target = { kind: 'shrine', id: 'shrine', glyph: '&', x: at.x, y: at.y, taken: false };
    items.push(target);
  }

  // The true clue: it names the target region and the gear the road needs.
  const clue =
    quest.id === 'relic'
      ? 'CLUE: The Sun Relic waits on the Summit (region 9). Rope crosses the Chasm; a warm cloak braves the Shelf.'
      : quest.id === 'curse'
        ? 'CLUE: The Cursed Shrine stands in the Barrows (region 8). Only the Moon Sigil, glinting in the Ember Caves, can break it.'
        : 'CLUE: The Beast dens on the Summit (region 9). No bare hand hurts it — take the Summit Sword from the Chasm first, and a warm cloak for the freezing Shelf.';
  const clue2 =
    quest.id === 'relic'
      ? 'The stone whispers: the Relic lies past the eastern gate of the Summit, and the way home is the way you came.'
      : quest.id === 'curse'
        ? 'The stone whispers: the Sigil is cold to the touch and warm to the curse — carry it to the Shrine and stand close.'
        : 'The stone whispers: the Beast sleeps until you are close. Strike first, from the doorway, and keep a potion ready.';

  const state = {
    seed,
    quest,
    clue,
    clue2,
    clueFound: false,
    map,
    gates,
    items,
    target,
    monsters: [],
    player: {
      x: start.x,
      y: start.y,
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      potions: PLAYER.startPotions,
      gear: {},
    },
    turns: 0,
    kills: 0,
    log: [],
    objectiveDone: false,
    returning: false,
    over: false,
    won: false,
    outcome: '',
    visited: [true, false, false, false, false, false, false, false, false],
    start,
  };

  function log(message) {
    state.log.push(message);
    if (state.log.length > 6) state.log.shift();
  }

  function monsterAt(x, y) {
    return state.monsters.find((m) => m.x === x && m.y === y) ?? null;
  }

  function tileAt(x, y) {
    if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return T.wall;
    return map[y][x];
  }

  /** Can the player step here right now (gear-gated tiles included)? */
  function walkable(x, y) {
    const tile = tileAt(x, y);
    if (tile === T.wall || tile === T.rubble) return false;
    if (tile === T.chasm && !state.player.gear.rope) return false;
    return true;
  }

  function inDarkRegion() {
    const region = regionAt(state.player.x, state.player.y);
    return region === 6 || region === 7;
  }

  function spawnMonsters() {
    const kinds = ['goblin', 'wolf', 'troll'];
    for (let region = 0; region < 9; region += 1) {
      const count = DENSITY[region] + (random() < 0.3 ? 1 : 0);
      for (let n = 0; n < count; n += 1) {
        // Never spawn on the trailhead's doorstep: the first steps are the
        // player's to take, not a welcoming party's.
        let at = freeTile(region, start);
        let guard = 0;
        while (guard < 60 && Math.max(Math.abs(at.x - start.x), Math.abs(at.y - start.y)) < 4) {
          guard += 1;
          at = freeTile(region, start);
        }
        const kind = pick(random, kinds);
        const def = MONSTERS[kind];
        state.monsters.push({ kind, glyph: def.glyph, name: def.name, x: at.x, y: at.y, hp: def.hp, maxHp: def.hp, attack: def.attack, sight: def.sight });
      }
    }
    if (quest.id === 'beast') {
      const at = freeTile(8, summit);
      const def = MONSTERS.beast;
      state.monsters.push({ kind: 'beast', glyph: def.glyph, name: def.name, x: at.x, y: at.y, hp: def.hp, maxHp: def.hp, attack: def.attack, sight: def.sight });
      state.target = { kind: 'beast', id: 'beast', glyph: 'B', x: at.x, y: at.y, taken: false };
    }
  }

  function reset() {
    state.monsters = [];
    for (const item of state.items) item.taken = false;
    state.player.x = start.x;
    state.player.y = start.y;
    state.player.hp = PLAYER.maxHp;
    state.player.potions = PLAYER.startPotions;
    state.player.gear = {};
    state.turns = 0;
    state.kills = 0;
    state.log = [];
    state.objectiveDone = false;
    state.returning = false;
    state.over = false;
    state.won = false;
    state.outcome = '';
    state.clueFound = false;
    state.visited = [true, false, false, false, false, false, false, false, false];
    for (const g of state.gates) {
      g.open = true;
      map[g.y][g.x] = T.gate;
    }
    spawnMonsters();
    log(`Seed ${seed} — ${quest.name}. ${clue}`);
  }

  function playerAttack() {
    let attack = state.player.gear.sword ? PLAYER.swordAttack : PLAYER.attack;
    if (inDarkRegion() && !state.player.gear.torch) attack = Math.max(1, Math.floor(attack / 2));
    return attack;
  }

  function hurtPlayer(amount, source) {
    state.player.hp -= amount;
    log(`${source} hits you for ${amount}.`);
    if (state.player.hp <= 0) {
      state.player.hp = 0;
      state.over = true;
      state.won = false;
      state.outcome = `You died on turn ${state.turns} in ${REGIONS[regionAt(state.player.x, state.player.y)]?.name ?? 'the pass'} — the mountain keeps you.`;
      log('You died. Death ends the run.');
    }
  }

  function attackMonster(monster) {
    let damage = playerAttack();
    if (monster.kind === 'beast' && !state.player.gear.sword) damage = 1;
    monster.hp -= damage;
    log(`You hit the ${monster.name} for ${damage}.`);
    if (monster.hp <= 0) {
      state.monsters = state.monsters.filter((m) => m !== monster);
      state.kills += 1;
      log(`The ${monster.name} falls.`);
      if (monster.kind === 'beast') completeObjective('The Beast is driven out!');
    }
  }

  function completeObjective(message) {
    if (state.objectiveDone) return;
    state.objectiveDone = true;
    state.returning = true;
    log(`${message} Now get back to the trailhead (region 1).`);
    // The pass changes behind you: two gates on the way home collapse into
    // rubble, and the mountain stirs new monsters into the regions behind.
    const open = state.gates.filter((g) => g.open);
    const fallen = shuffle(random, open).slice(0, 2);
    for (const g of fallen) {
      g.open = false;
      map[g.y][g.x] = T.rubble;
    }
    for (let n = 0; n < 3; n += 1) {
      const region = Math.floor(random() * 9);
      const at = freeTile(region, start);
      const kind = pick(random, ['goblin', 'wolf', 'troll']);
      const def = MONSTERS[kind];
      state.monsters.push({ kind, glyph: def.glyph, name: def.name, x: at.x, y: at.y, hp: def.hp, maxHp: def.hp, attack: def.attack, sight: def.sight });
    }
    log('The pass has changed behind you! Rockfalls block the old road.');
  }

  function pickUp() {
    const p = state.player;
    for (const item of state.items) {
      if (item.taken || item.x !== p.x || item.y !== p.y) continue;
      if (item.kind === 'gear') {
        item.taken = true;
        p.gear[item.id] = true;
        log(`You take the ${GEAR[item.id].name}. ${GEAR[item.id].line}.`);
        return EVENT_PICKUP;
      }
      if (item.kind === 'potion') {
        item.taken = true;
        p.potions += 1;
        log('You pocket a healing draught (!). Press H to drink.');
        return EVENT_PICKUP;
      }
      if (item.kind === 'clue') {
        item.taken = true;
        state.clueFound = true;
        log(clue2);
        return EVENT_PICKUP;
      }
      if (item.kind === 'relic') {
        item.taken = true;
        log('You lift the Sun Relic — it is warm as a coal.');
        completeObjective('The Relic is recovered!');
        return EVENT_PICKUP | EVENT_QUEST;
      }
    }
    // The shrine breaks only beside it, sigil in hand.
    if (quest.id === 'curse' && state.target && !state.target.taken) {
      const near = Math.abs(p.x - state.target.x) + Math.abs(p.y - state.target.y) <= 1;
      if (near) {
        if (p.gear.sigil) {
          state.target.taken = true;
          log('The Moon Sigil flares. The curse lifts like morning fog.');
          completeObjective('The curse is broken!');
          return EVENT_QUEST;
        }
        log('The shrine is sealed. A moon sigil would open it.');
      }
    }
    return 0;
  }

  function moveMonsters() {
    const p = state.player;
    for (const monster of [...state.monsters]) {
      if (state.over) break;
      const dx = p.x - monster.x;
      const dy = p.y - monster.y;
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      if (dist === 1) {
        hurtPlayer(monster.attack, `The ${monster.name}`);
        continue;
      }
      if (dist > monster.sight) {
        if (random() < 0.25) {
          const step = pick(random, neighbours(monster.x, monster.y));
          if (walkable(step.x, step.y) && !monsterAt(step.x, step.y) && !(step.x === p.x && step.y === p.y)) {
            monster.x = step.x;
            monster.y = step.y;
          }
        }
        continue;
      }
      // Step toward the player along the route that closes the distance
      // fastest; if the direct way is walled off, slide along the wall
      // instead of pressing against it forever.
      const options = neighbours(monster.x, monster.y)
        .map((step) => ({ step, dist: Math.max(Math.abs(p.x - step.x), Math.abs(p.y - step.y)) }))
        .sort((a, b) => a.dist - b.dist);
      for (const { step } of options) {
        if (step.x === p.x && step.y === p.y) break;
        if (walkable(step.x, step.y) && !monsterAt(step.x, step.y)) {
          monster.x = step.x;
          monster.y = step.y;
          break;
        }
      }
    }
  }

  /** Breadth-first path from the player to (tx, ty) over walkable tiles. */
  function findPath(tx, ty) {
    const p = state.player;
    const key = (x, y) => `${x},${y}`;
    const prev = new Map([[key(p.x, p.y), null]]);
    const queue = [{ x: p.x, y: p.y }];
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.x === tx && cur.y === ty) {
        const path = [];
        let node = cur;
        while (prev.get(key(node.x, node.y))) {
          const from = prev.get(key(node.x, node.y));
          path.unshift({ dx: node.x - from.x, dy: node.y - from.y });
          node = from;
        }
        return path;
      }
      for (const step of neighbours(cur.x, cur.y)) {
        if (prev.has(key(step.x, step.y))) continue;
        if (!walkable(step.x, step.y)) continue;
        prev.set(key(step.x, step.y), cur);
        queue.push(step);
      }
    }
    return null;
  }

  /**
   * A cautious path from the player to (tx, ty): like findPath, but a tile
   * standing next to a monster costs extra, so the route bends around
   * trouble instead of through it. The destination itself costs the plain
   * rate, so standing beside the Beast to fight it still works.
   */
  function findSafePath(tx, ty) {
    const p = state.player;
    const key = (x, y) => `${x},${y}`;
    const cost = new Map([[key(p.x, p.y), 0]]);
    const prev = new Map([[key(p.x, p.y), null]]);
    const open = [{ x: p.x, y: p.y }];
    const nearFoe = (x, y) =>
      state.monsters.some((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y)) === 1);
    while (open.length > 0) {
      let best = 0;
      for (let i = 1; i < open.length; i += 1) {
        if (cost.get(key(open[i].x, open[i].y)) < cost.get(key(open[best].x, open[best].y))) best = i;
      }
      const cur = open.splice(best, 1)[0];
      if (cur.x === tx && cur.y === ty) {
        const path = [];
        let node = cur;
        while (prev.get(key(node.x, node.y))) {
          const from = prev.get(key(node.x, node.y));
          path.unshift({ dx: node.x - from.x, dy: node.y - from.y });
          node = from;
        }
        return path;
      }
      for (const step of neighbours(cur.x, cur.y)) {
        if (!walkable(step.x, step.y)) continue;
        // A tile next to a foe costs extra, and so does a freezing tile
        // crossed without a cloak: the route bends around trouble and cold.
        const freezing = regionAt(step.x, step.y) === COLD.region - 1 && !state.player.gear.cloak;
        const extra = step.x === tx && step.y === ty ? 0 : (nearFoe(step.x, step.y) ? 4 : 0) + (freezing ? 3 : 0);
        const next = cost.get(key(cur.x, cur.y)) + 1 + extra;
        if (cost.has(key(step.x, step.y)) && cost.get(key(step.x, step.y)) <= next) continue;
        cost.set(key(step.x, step.y), next);
        prev.set(key(step.x, step.y), cur);
        open.push(step);
      }
    }
    return null;
  }

  /**
   * One turn. `dx, dy` moves (or bump-attacks); (0, 0) waits. Returns flags.
   * After the player's action, monsters move, the cold bites, and the win
   * is checked at the trailhead.
   */
  function step(dx, dy) {
    if (state.over) return 0;
    let events = 0;
    state.turns += 1;
    const p = state.player;
    if (dx === 0 && dy === 0) {
      log('You wait, listening to the mountain.');
    } else {
      const nx = p.x + dx;
      const ny = p.y + dy;
      const foe = monsterAt(nx, ny);
      if (foe) {
        attackMonster(foe);
      } else if (!walkable(nx, ny)) {
        const tile = tileAt(nx, ny);
        if (tile === T.chasm) log('A chasm yawns ahead. You need rope to cross.');
        else if (tile === T.rubble) log('Rubble blocks the gate — the pass has changed.');
        else log('The mountain will not let you pass that way.');
      } else {
        p.x = nx;
        p.y = ny;
        const region = regionAt(nx, ny);
        if (region >= 0 && !state.visited[region]) {
          state.visited[region] = true;
          log(`You enter ${REGIONS[region].name} (region ${region + 1}).`);
        }
        events |= pickUp();
      }
    }
    if (!state.over) {
      moveMonsters();
      // The cold of Frostbite Shelf bites the uncloaked, one wound a turn.
      if (!state.over && regionAt(p.x, p.y) === COLD.region - 1 && !p.gear.cloak) {
        hurtPlayer(COLD.damage, 'The cold');
      }
    }
    // Home again, quest done: the run is won at the trailhead.
    if (!state.over && state.objectiveDone && p.x === start.x && p.y === start.y) {
      state.over = true;
      state.won = true;
      state.outcome = `You made it home on turn ${state.turns} — ${quest.name}, ${quest.doneVerb}, and alive to tell it.`;
      log('You reach the trailhead. The mountain lets you go.');
      events |= EVENT_WIN;
    }
    if (state.over) events |= EVENT_OVER;
    if (events & EVENT_PICKUP && state.player.hp <= 0) events |= EVENT_OVER;
    return events;
  }

  /** Drink a potion (its own turn: monsters still move). */
  function drinkPotion() {
    if (state.over) return 0;
    const p = state.player;
    if (p.potions <= 0) {
      log('No draught left.');
      return 0;
    }
    if (p.hp >= p.maxHp) {
      log('You are already hale — save the draught.');
      return 0;
    }
    p.potions -= 1;
    p.hp = Math.min(p.maxHp, p.hp + PLAYER.potionHeal);
    log(`You drink. Warmth spreads. HP ${p.hp}/${p.maxHp}.`);
    state.turns += 1;
    moveMonsters();
    if (state.over) return EVENT_OVER;
    return 0;
  }

  reset();
  return { state, reset, step, drinkPotion, findPath, findSafePath, walkable, tileAt, monsterAt, regionAt, playerAttack };
}
