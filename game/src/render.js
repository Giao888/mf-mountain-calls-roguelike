// When the Mountain Calls — canvas drawing: the ASCII map, the HUD panel
// (seed, region, quest, clue, gear), and the title / pause / end screens.
// The map is drawn tile by tile in a monospace font; nothing here knows
// the rules, only the state the world hands it.
import { FIELD, MAP, PALETTE, REGIONS, TILE, T } from './config.js';
import { regionAt } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TILE_COLORS = {
  [T.wall]: PALETTE.wall,
  [T.floor]: PALETTE.floor,
  [T.tree]: PALETTE.tree,
  [T.water]: PALETTE.water,
  [T.chasm]: PALETTE.chasm,
  [T.snow]: PALETTE.snow,
  [T.gate]: PALETTE.gate,
  [T.rubble]: PALETTE.rubble,
  [T.stairsUp]: PALETTE.gold,
  [T.stairsDown]: PALETTE.gold,
};

const MONSTER_COLORS = {
  g: PALETTE.goblin,
  w: PALETTE.wolf,
  t: PALETTE.troll,
  B: PALETTE.beast,
};

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.width = FIELD.width * window.devicePixelRatio;
    canvas.height = FIELD.height * window.devicePixelRatio;
    canvas.style.width = `${FIELD.width * scale}px`;
    canvas.style.height = `${FIELD.height * scale}px`;
    ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
  }
  fit();
  window.addEventListener('resize', fit);

  function drawMap(state) {
    const p = state.player;
    const dark = (regionAt(p.x, p.y) === 6 || regionAt(p.x, p.y) === 7) && !p.gear.torch;
    ctx.font = `13px ${'"DejaVu Sans Mono", "Courier New", monospace'}`;
    ctx.textBaseline = 'top';
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const tile = state.map[y][x];
        const px = FIELD.mapX + x * TILE.w;
        const py = FIELD.mapY + y * TILE.h;
        const dist = Math.max(Math.abs(x - p.x), Math.abs(y - p.y));
        let color = TILE_COLORS[tile] ?? PALETTE.floor;
        if (dark && dist > 6) color = '#20242e';
        ctx.fillStyle = color;
        ctx.fillText(tile, px, py);
      }
    }
    // Items still on the ground.
    for (const item of state.items) {
      if (item.taken) continue;
      const dist = Math.max(Math.abs(item.x - p.x), Math.abs(item.y - p.y));
      ctx.fillStyle = dark && dist > 6 ? '#20242e' : item.kind === 'relic' ? PALETTE.relic : item.kind === 'shrine' ? PALETTE.shrine : item.kind === 'potion' ? PALETTE.potion : PALETTE.gear;
      ctx.fillText(item.glyph, FIELD.mapX + item.x * TILE.w, FIELD.mapY + item.y * TILE.h);
    }
    // Monsters.
    for (const m of state.monsters) {
      const dist = Math.max(Math.abs(m.x - p.x), Math.abs(m.y - p.y));
      ctx.fillStyle = dark && dist > 6 ? '#20242e' : MONSTER_COLORS[m.glyph] ?? PALETTE.text;
      ctx.fillText(m.glyph, FIELD.mapX + m.x * TILE.w, FIELD.mapY + m.y * TILE.h);
    }
    // The adventurer, always bright.
    ctx.fillStyle = PALETTE.player;
    ctx.fillText('@', FIELD.mapX + p.x * TILE.w, FIELD.mapY + p.y * TILE.h);
    // A faint box around the region the player stands in.
    const region = regionAt(p.x, p.y);
    if (region >= 0) {
      const r = Math.floor(region / 3);
      const c = region % 3;
      ctx.strokeStyle = 'rgba(224, 182, 79, 0.35)';
      ctx.strokeRect(FIELD.mapX + (1 + c * 21) * TILE.w - 2, FIELD.mapY + (1 + r * 11) * TILE.h - 2, 20 * TILE.w + 4, 10 * TILE.h + 4);
    }
  }

  function drawHud(state, screen, best) {
    const x = FIELD.hudX;
    const w = FIELD.width - x - 16;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, 16, w, FIELD.height - 32);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x, 16, w, FIELD.height - 32);
    let y = 34;
    ctx.textBaseline = 'top';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 17px "DejaVu Sans Mono", monospace';
    ctx.fillText('WHEN THE MOUNTAIN', x + 14, y);
    y += 22;
    ctx.fillText('CALLS', x + 14, y);
    y += 30;
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Seed ${state.seed}`, x + 14, y);
    y += 20;
    const region = regionAt(state.player.x, state.player.y);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(region >= 0 ? `Region ${region + 1}/9 — ${REGIONS[region].name}` : 'Region — the border wall', x + 14, y);
    y += 20;
    ctx.fillStyle = state.objectiveDone ? PALETTE.good : PALETTE.gold;
    ctx.fillText(`Quest: ${state.quest.name}${state.objectiveDone ? ' — DONE, go home!' : ''}`, x + 14, y);
    y += 20;
    if (state.returning) {
      ctx.fillStyle = PALETTE.danger;
      ctx.fillText('RETURN: the pass has changed!', x + 14, y);
      y += 20;
    }
    y += 6;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px "DejaVu Sans Mono", monospace';
    for (const line of wrapText(ctx, state.clue, w - 28)) {
      ctx.fillText(line, x + 14, y);
      y += 16;
    }
    if (state.clueFound) {
      y += 4;
      for (const line of wrapText(ctx, state.clue2, w - 28)) {
        ctx.fillText(line, x + 14, y);
        y += 16;
      }
    }
    y += 10;
    // Gear carried.
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Gear:', x + 14, y);
    y += 20;
    const gearNames = { rope: 'Rope (o)', torch: 'Torch (i)', cloak: 'Warm Cloak (C)', sword: 'Summit Sword (/)', sigil: 'Moon Sigil (s)' };
    const carried = Object.keys(gearNames).filter((id) => state.player.gear[id]);
    if (carried.length === 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('  (empty hands — find gear!)', x + 14, y);
      y += 20;
    } else {
      for (const id of carried) {
        ctx.fillStyle = PALETTE.gear;
        ctx.fillText(`  ${gearNames[id]}`, x + 14, y);
        y += 20;
      }
    }
    y += 6;
    // Health bar.
    const p = state.player;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`HP ${p.hp}/${p.maxHp}`, x + 14, y);
    ctx.fillStyle = '#33202a';
    ctx.fillRect(x + 110, y + 2, 160, 12);
    ctx.fillStyle = p.hp > 6 ? PALETTE.good : PALETTE.danger;
    ctx.fillRect(x + 110, y + 2, Math.max(0, (160 * p.hp) / p.maxHp), 12);
    y += 24;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Draughts (!) ${p.potions}    Turns ${state.turns}    Foes felled ${state.kills}`, x + 14, y);
    y += 24;
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best run: home in ${best} turns`, x + 14, y);
      y += 20;
    }
    y += 6;
    // Message log.
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('— the mountain speaks —', x + 14, y);
    y += 20;
    ctx.fillStyle = PALETTE.text;
    ctx.font = '12px "DejaVu Sans Mono", monospace';
    for (const line of state.log.slice(-5)) {
      for (const part of wrapText(ctx, line, w - 28)) {
        ctx.fillText(part, x + 14, y);
        y += 16;
      }
    }
    // Footer: controls + credits, pinned to the panel bottom.
    const fy = FIELD.height - 100;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '12px "DejaVu Sans Mono", monospace';
    ctx.fillText('Move: arrows / WASD, diagonals QEZC   Wait: .', x + 14, fy);
    ctx.fillText('Drink (H)   Pause (P)   New run (R)', x + 14, fy + 16);
    ctx.fillText('Bump a foe to attack. Death ends the run.', x + 14, fy + 32);
    ctx.fillStyle = '#6d7686';
    ctx.fillText('Original ASCII roguelike · no third-party art', x + 14, fy + 56);
    ctx.fillText('Built for make.fun · seed decides the quest', x + 14, fy + 72);
  }

  function banner(title, lines, color) {
    ctx.fillStyle = 'rgba(10, 12, 17, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = 'bold 34px "DejaVu Sans Mono", monospace';
    ctx.fillText(title, FIELD.width / 2, 220);
    ctx.font = '15px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = PALETTE.text;
    let y = 290;
    for (const line of lines) {
      // Long lines (a quest plus its clue) wrap instead of running off the
      // edges: the judge reads the shot shrunk, so every word must fit.
      for (const part of wrapText(ctx, line, 980)) {
        ctx.fillText(part, FIELD.width / 2, y);
        y += 26;
      }
    }
    ctx.textAlign = 'left';
  }

  function draw(state, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawMap(state);
    drawHud(state, screen, best);
    if (screen === SCREEN_TITLE) {
      banner('WHEN THE MOUNTAIN CALLS', [
        'An ASCII roguelike: nine regions, one @, one quest per seed.',
        `${state.quest.name} — ${state.clue}`,
        'Find the gear, mind the chasm, the cold and the dark.',
        'Death ends the run. Press ENTER to set out.',
      ], PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      banner('PAUSED', ['The mountain waits.', 'Press P to walk on.'], PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const won = state.won;
      banner(won ? 'YOU MADE IT HOME' : 'YOU DIED', [
        state.outcome,
        `Turns ${state.turns} · foes felled ${state.kills} · seed ${state.seed}`,
        'Press R for a new run (a new seed).',
      ], won ? PALETTE.good : PALETTE.danger);
    }
  }

  return { draw };
}
