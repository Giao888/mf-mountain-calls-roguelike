// When the Mountain Calls — tuning, layout and palette in one place.
//
// The pass is a 3x3 grid of regions on one tile map. The renderer draws the
// map on a fixed 1280x720 logical canvas and scales it to the window, so no
// rule below depends on the screen size.

export const TILE = { w: 12, h: 18 };

/** Region size in tiles, and the one-tile wall frame around the whole pass. */
export const REGION = { w: 20, h: 10 };
export const MAP = {
  cols: REGION.w * 3 + 4,
  rows: REGION.h * 3 + 4,
};

/** Pixel box the map is drawn in; the HUD panel lives to its right. */
export const FIELD = { width: 1280, height: 720, mapX: 16, mapY: 16, hudX: 836 };

/** One keyboard press is one turn. */
export const STEP = 1;

export const PLAYER = {
  maxHp: 24,
  attack: 4,
  swordAttack: 9,
  startPotions: 2,
  potionHeal: 10,
};

/** Monsters: glyph, hp, attack, and how far away they notice the adventurer. */
export const MONSTERS = {
  goblin: { glyph: 'g', name: 'goblin', hp: 6, attack: 1, sight: 4 },
  wolf: { glyph: 'w', name: 'wolf', hp: 8, attack: 2, sight: 5 },
  troll: { glyph: 't', name: 'troll', hp: 12, attack: 3, sight: 4 },
  beast: { glyph: 'B', name: 'the Beast', hp: 30, attack: 4, sight: 7 },
};

/** The three quests, one per seed (seed % 3). */
export const QUESTS = [
  {
    id: 'relic',
    name: 'Recover the Relic',
    targetRegion: 9,
    targetGlyph: '*',
    targetName: 'the Sun Relic',
    doneVerb: 'recovered',
  },
  {
    id: 'curse',
    name: 'Break the Curse',
    targetRegion: 8,
    targetGlyph: '&',
    targetName: 'the Cursed Shrine',
    doneVerb: 'broken',
  },
  {
    id: 'beast',
    name: 'Drive Out the Beast',
    targetRegion: 9,
    targetGlyph: 'B',
    targetName: 'the Beast of the Summit',
    doneVerb: 'driven out',
  },
];

/** The nine regions, row-major: name, flavour, and what gates its far side. */
export const REGIONS = [
  { name: 'Greenfoot Vale', note: 'the trailhead; safe ground' },
  { name: 'Whispering Pines', note: 'torch-light among the trees' },
  { name: 'Ashen Hollow', note: 'rope hangs in the old watch hut' },
  { name: 'Sunken Steps', note: 'a cloak dries by the cold spring' },
  { name: 'The Chasm', note: 'rope or a long way around' },
  { name: 'Frostbite Shelf', note: 'the cold bites the uncloaked' },
  { name: 'Ember Caves', note: 'the sigil glints in the dark' },
  { name: 'Haunted Barrows', note: 'the shrine waits, patient' },
  { name: 'The Summit', note: 'the mountain answers' },
];

/** Gear: glyph on the map, and the short line the HUD shows once carried. */
export const GEAR = {
  rope: { glyph: 'o', name: 'Rope', line: 'Rope — cross the chasm' },
  torch: { glyph: 'i', name: 'Torch', line: 'Torch — light the dark' },
  cloak: { glyph: 'C', name: 'Warm Cloak', line: 'Warm Cloak — brave the cold' },
  sword: { glyph: '/', name: 'Summit Sword', line: 'Summit Sword — hurt the Beast' },
  sigil: { glyph: 's', name: 'Moon Sigil', line: 'Moon Sigil — break the curse' },
};

/** Tile glyphs. */
export const T = {
  wall: '#',
  floor: '.',
  tree: 'T',
  water: '~',
  chasm: '=',
  snow: '*',
  gate: '+',
  rubble: 'x',
  stairsUp: '<',
  stairsDown: '>',
};

/** Where the cold bites, and how hard, each turn spent uncloaked there. */
export const COLD = { region: 6, damage: 1 };

/** How many ordinary monsters each region starts with (seeded jitter added). */
export const DENSITY = [1, 1, 1, 1, 2, 1, 2, 2, 1];

/** How many turns the autopilot may spend staging a screenshot scene. */
export const SHOT_TURN_CAP = 900;

export const PALETTE = {
  backdrop: '#0d0f14',
  mapBg: '#10131a',
  wall: '#5a6272',
  floor: '#9aa3b2',
  tree: '#5f9e6a',
  water: '#4f8fbf',
  chasm: '#c98a3d',
  snow: '#cfe4ef',
  gate: '#e0b64f',
  rubble: '#7a6a55',
  player: '#ffd75e',
  goblin: '#8fd07a',
  wolf: '#b9c4d6',
  troll: '#d08a4f',
  beast: '#e5534b',
  gear: '#7fe3d0',
  relic: '#ffe066',
  shrine: '#c99df2',
  potion: '#ef7fb0',
  panel: '#181d27',
  panelEdge: '#2e3644',
  text: '#e8ecf1',
  muted: '#8b93a3',
  gold: '#e0b64f',
  danger: '#e5534b',
  good: '#7fd08a',
};

export const FONT = '"DejaVu Sans Mono", "Courier New", monospace';

/** Best (victorious) run kept between visits, this browser only. */
export const BEST_KEY = 'mountain-calls.best';
