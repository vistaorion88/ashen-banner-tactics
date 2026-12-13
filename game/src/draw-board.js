// All drawing: terrain, unit figures, overlays, side panel, title and
// end screens. One function, drawGame(ctx, state, view), renders both the
// live browser canvas and the screenshot renders — same code, same pixels.

import { CLASSES, DIFFICULTIES, GRID_H, GRID_W, TERRAIN } from './classes.js';
import { forecast, living, terrainAt, unitAt } from './battle-state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 92;
export const PANEL_X = 812;
export const PANEL_W = 444;

export const PANEL_BUTTONS = [
  { id: 'end', label: 'END TURN  ⏎', x: PANEL_X, y: 724, w: 214, h: 52 },
  { id: 'wait', label: 'WAIT', x: PANEL_X + 226, y: 724, w: 102, h: 52 },
  { id: 'undo', label: 'UNDO', x: PANEL_X + 340, y: 724, w: 104, h: 52 },
];
export const TITLE_BUTTONS = [
  { id: 'start', label: '▶  BEGIN THE CAMPAIGN', x: 96, y: 596, w: 380, h: 58 },
  { id: 'diff0', label: 'Story', x: 96, y: 512, w: 118, h: 44 },
  { id: 'diff1', label: 'Standard', x: 226, y: 512, w: 118, h: 44 },
  { id: 'diff2', label: 'Hard', x: 356, y: 512, w: 120, h: 44 },
];
export const END_BUTTON = { id: 'next', x: 440, y: 560, w: 400, h: 58 };

const INK = '#f3ead8';
const DIM = '#b8ab90';
const GOLD = '#d9b45c';
const PARTY = '#5aa2e8';
const FOE = '#e05a4a';

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx, text, x, y, maxWidth, lineHeight, maxLines = 4) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return lines;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineHeight); lines++; }
  return lines;
}

export function tileCenter(x, y) {
  return { cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 };
}

// ---------- terrain ----------

function drawTerrainTile(ctx, state, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = state.map.rows[y][x];
  const jitter = hash(x, y) * 10 - 5;
  if (ch === 'W') {
    ctx.fillStyle = '#274b63';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(150,205,235,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(time / 700 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8 + hash(x, y, i) * 14, wy);
      ctx.quadraticCurveTo(px + 30, wy - 5, px + 52, wy);
      ctx.stroke();
    }
    return;
  }
  // Ember-scorched grass, checkerboarded so the grid reads at a glance.
  const base = (x + y) % 2 === 0 ? [86, 104, 62] : [76, 96, 56];
  ctx.fillStyle = `rgb(${base[0] + jitter},${base[1] + jitter},${base[2] + jitter})`;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(30,40,24,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  // Grass tufts and ash flecks.
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hash(x, y, i + 3) * 52;
    const gy = py + 10 + hash(x, y, i + 9) * 46;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(220,210,190,0.5)' : 'rgba(52,74,40,0.8)';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 2, gy - 6);
    ctx.moveTo(gx + 3, gy);
    ctx.lineTo(gx + 5, gy - 7);
    ctx.stroke();
  }
  if (ch === 'F') drawTrees(ctx, px, py, x, y);
  else if (ch === 'H') drawHill(ctx, px, py);
  else if (ch === 'R') drawRuins(ctx, px, py, x, y);
  else if (ch === 'B') drawBridge(ctx, px, py);
  else if (ch === 'S') drawShrine(ctx, px, py, time);
}

function drawTrees(ctx, px, py, x, y) {
  const spots = [[20, 24], [42, 18], [32, 42]];
  for (const [ox, oy] of spots) {
    const s = 0.85 + hash(x, y, ox) * 0.4;
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(px + ox - 2, py + oy + 8 * s, 4, 10 * s);
    for (let layer = 0; layer < 3; layer++) {
      const w = (22 - layer * 5) * s;
      const top = py + oy - 16 * s + layer * 9 * s;
      ctx.fillStyle = ['#2e5233', '#38663f', '#43784a'][layer];
      ctx.beginPath();
      ctx.moveTo(px + ox - w / 2, top + 14 * s);
      ctx.lineTo(px + ox, top);
      ctx.lineTo(px + ox + w / 2, top + 14 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,150,70,0.75)';
    ctx.beginPath();
    ctx.arc(px + ox + 5, py + oy - 4, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHill(ctx, px, py) {
  ctx.fillStyle = '#8a7a52';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 44, 27, 15, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#9c8a5e';
  ctx.beginPath();
  ctx.ellipse(px + 32, py + 40, 19, 11, 0, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,74,44,0.8)';
  ctx.lineWidth = 2;
  for (const r of [24, 16]) {
    ctx.beginPath();
    ctx.ellipse(px + 32, py + 46, r, r * 0.45, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8dcc0';
  ctx.beginPath();
  ctx.moveTo(px + 32, py + 14);
  ctx.lineTo(px + 38, py + 24);
  ctx.lineTo(px + 26, py + 24);
  ctx.closePath();
  ctx.fill();
}

function drawRuins(ctx, px, py, x, y) {
  ctx.fillStyle = '#8d8578';
  const blocks = [[8, 38, 20, 14], [34, 42, 22, 11], [14, 22, 10, 18], [42, 18, 9, 24]];
  for (const [ox, oy, w, h] of blocks) {
    ctx.fillRect(px + ox, py + oy, w, h);
    ctx.fillStyle = '#a39a89';
    ctx.fillRect(px + ox, py + oy, w, 4);
    ctx.fillStyle = '#8d8578';
  }
  ctx.strokeStyle = 'rgba(60,54,44,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(px + 18, py + 22);
  ctx.lineTo(px + 22, py + 34);
  ctx.lineTo(px + 17, py + 44);
  ctx.stroke();
  ctx.fillStyle = 'rgba(120,160,90,0.8)';
  ctx.beginPath();
  ctx.arc(px + 12 + hash(x, y) * 36, py + 52, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#274b63';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = '#9a8d76';
  ctx.fillRect(px, py + 10, TILE, 44);
  ctx.fillStyle = '#b3a487';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 2 + i * 16, py + 12, 13, 40);
  ctx.fillStyle = '#6e6152';
  ctx.fillRect(px, py + 8, TILE, 5);
  ctx.fillRect(px, py + 51, TILE, 5);
}

function drawShrine(ctx, px, py, time) {
  ctx.fillStyle = '#cfc4a4';
  ctx.fillRect(px + 14, py + 46, 36, 8);
  ctx.fillRect(px + 20, py + 38, 24, 8);
  ctx.fillStyle = '#8a6d2f';
  ctx.fillRect(px + 30, py + 8, 4, 32);
  const wave = Math.sin(time / 500) * 3;
  ctx.fillStyle = '#d64545';
  ctx.beginPath();
  ctx.moveTo(px + 34, py + 9);
  ctx.quadraticCurveTo(px + 46, py + 12 + wave, px + 54, py + 10 + wave);
  ctx.quadraticCurveTo(px + 45, py + 20 + wave, px + 34, py + 22);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,220,130,0.9)';
  ctx.beginPath();
  ctx.arc(px + 32, py + 34, 4 + Math.sin(time / 300) * 1.2, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- unit figures ----------

function drawWeapon(ctx, kind, cx, cy, flip, trim) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flip, 1);
  ctx.lineCap = 'round';
  if (kind === 'knight' || kind === 'captain' || kind === 'raider') {
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(12, 2); ctx.lineTo(26, -16); ctx.stroke();
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(8, -2); ctx.lineTo(16, 6); ctx.stroke();
  } else if (kind === 'spear') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(10, 16); ctx.lineTo(20, -30); ctx.stroke();
    ctx.fillStyle = '#dfe6ee';
    ctx.beginPath(); ctx.moveTo(20, -38); ctx.lineTo(24, -27); ctx.lineTo(16, -27); ctx.closePath(); ctx.fill();
  } else if (kind === 'archer' || kind === 'bowman') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(14, -6, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.5;
    const bx = 14 + Math.cos(1.25) * 17, by = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(bx, -6 - by); ctx.lineTo(bx, -6 + by); ctx.stroke();
  } else if (kind === 'mage' || kind === 'hexer' || kind === 'cleric' || kind === 'shaman') {
    ctx.strokeStyle = '#6e4f30'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(13, 18); ctx.lineTo(17, -22); ctx.stroke();
    ctx.fillStyle = kind === 'cleric' ? '#ffe9a8' : kind === 'mage' ? '#ff9a4a' : '#b79ae0';
    ctx.beginPath(); ctx.arc(17, -27, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(15, -29, 2, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'scout') {
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(11, 4); ctx.lineTo(22, -6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-11, 4); ctx.lineTo(-21, 12); ctx.stroke();
  } else if (kind === 'brute') {
    ctx.strokeStyle = '#5e4630'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(14, 8); ctx.lineTo(26, -18); ctx.stroke();
    ctx.fillStyle = '#7d7468';
    ctx.fillRect(18, -30, 17, 14);
  }
  ctx.restore();
}

function drawHat(ctx, kind, cx, cy, cloak, trim) {
  if (kind === 'mage' || kind === 'hexer') {
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 8);
    ctx.lineTo(cx + 3, cy - 34);
    ctx.lineTo(cx + 13, cy - 8);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 16, cy - 10, 32, 5);
    ctx.fillStyle = trim;
    ctx.beginPath(); ctx.arc(cx + 3, cy - 34, 3.5, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'knight' || kind === 'captain') {
    ctx.fillStyle = '#c7d0da';
    ctx.beginPath(); ctx.arc(cx, cy - 6, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 11, cy - 7, 22, 4);
    ctx.fillStyle = kind === 'captain' ? '#d64545' : trim;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 17);
    ctx.quadraticCurveTo(cx - 14, cy - 22, cx - 17, cy - 8);
    ctx.quadraticCurveTo(cx - 7, cy - 12, cx, cy - 11);
    ctx.closePath(); ctx.fill();
    if (kind === 'captain') {
      ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx - 10, cy - 12); ctx.quadraticCurveTo(cx - 20, cy - 20, cx - 18, cy - 28); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 10, cy - 12); ctx.quadraticCurveTo(cx + 20, cy - 20, cx + 18, cy - 28); ctx.stroke();
    }
  } else if (kind === 'scout' || kind === 'archer' || kind === 'bowman') {
    ctx.fillStyle = cloak;
    ctx.beginPath(); ctx.arc(cx, cy - 4, 12.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 4); ctx.lineTo(cx, cy - 20); ctx.lineTo(cx + 12, cy - 4);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'cleric') {
    ctx.strokeStyle = 'rgba(255,225,140,0.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy - 20, 10, 3.5, 0, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'shaman') {
    ctx.strokeStyle = trim; ctx.lineWidth = 3;
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath(); ctx.moveTo(cx + dx, cy - 12); ctx.lineTo(cx + dx * 1.5, cy - 26); ctx.stroke();
    }
  } else if (kind === 'spear') {
    ctx.fillStyle = '#9aa78e';
    ctx.beginPath(); ctx.arc(cx, cy - 6, 11, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 13, cy - 7, 26, 3.5);
  }
}

export function drawUnitFigure(ctx, unit, cx, cy, scale = 1, time = 0) {
  const c = CLASSES[unit.kind];
  const bob = Math.sin(time / 600 + unit.id * 1.7) * 1.2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  // Shadow + team ring.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 24, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'party' ? PARTY : FOE;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 23, 20, 7, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.translate(0, bob);
  if (unit.kind === 'wolf') {
    ctx.fillStyle = c.cloak;
    ctx.beginPath(); ctx.ellipse(0, 6, 21, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(19, -3, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(24, -8); ctx.lineTo(33, -2); ctx.lineTo(24, 2); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(13, -10); ctx.lineTo(16, -19); ctx.lineTo(20, -10); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.cloak; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-19, 2); ctx.quadraticCurveTo(-30, -6, -27, -14); ctx.stroke();
    ctx.lineWidth = 4.5;
    for (const lx of [-13, -5, 9, 16]) { ctx.beginPath(); ctx.moveTo(lx, 13); ctx.lineTo(lx, 24); ctx.stroke(); }
    ctx.fillStyle = '#ffb04a';
    ctx.beginPath(); ctx.arc(21, -5, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,50,0.8)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-10 + i * 7, -4, 2.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    return;
  }
  const wide = unit.kind === 'brute' ? 1.3 : 1;
  // Cloak / body.
  ctx.fillStyle = c.cloak;
  ctx.beginPath();
  ctx.moveTo(-13 * wide, 23);
  ctx.quadraticCurveTo(-15 * wide, -2, -8 * wide, -10);
  ctx.lineTo(8 * wide, -10);
  ctx.quadraticCurveTo(15 * wide, -2, 13 * wide, 23);
  ctx.closePath(); ctx.fill();
  // Trim sash + belt.
  ctx.strokeStyle = c.trim; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-9 * wide, 8); ctx.lineTo(9 * wide, 8); ctx.stroke();
  ctx.fillStyle = c.trim;
  ctx.beginPath(); ctx.arc(0, -4, 3.2, 0, Math.PI * 2); ctx.fill();
  // Shield for the knight line.
  if (unit.kind === 'knight' || unit.kind === 'captain') {
    ctx.fillStyle = unit.kind === 'captain' ? '#3a3a44' : '#54749e';
    ctx.beginPath();
    ctx.moveTo(-20, -6); ctx.lineTo(-9, -6); ctx.lineTo(-9, 10);
    ctx.quadraticCurveTo(-14, 18, -20, 10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c.trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = c.trim;
    ctx.beginPath(); ctx.arc(-14.5, 2, 3, 0, Math.PI * 2); ctx.fill();
  }
  // Head.
  ctx.fillStyle = c.skin;
  ctx.beginPath(); ctx.arc(0, -14, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(-3.4, -14, 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.4, -14, 1.4, 0, Math.PI * 2); ctx.fill();
  drawHat(ctx, unit.kind, 0, -8, c.cloak, c.trim);
  drawWeapon(ctx, unit.kind, 4, 0, unit.side === 'party' ? 1 : -1, c.trim);
  ctx.restore();
}

function drawUnitBadge(ctx, unit, view) {
  const { cx, cy } = tileCenter(unit.x, unit.y);
  const px = BOARD_X + unit.x * TILE, py = BOARD_Y + unit.y * TILE;
  if (unit.acted && view.screen === 'battle') {
    ctx.fillStyle = 'rgba(24,26,34,0.45)';
    ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }
  // HP bar + number.
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,12,16,0.75)';
  roundRect(ctx, px + 5, py + TILE - 13, TILE - 10, 9, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b84a' : '#e05a4a';
  if (frac > 0) { roundRect(ctx, px + 6.5, py + TILE - 11.5, (TILE - 13) * frac, 6, 3); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, py + TILE - 16);
  if (unit.marked) {
    ctx.fillStyle = '#ff5a4a';
    ctx.save();
    ctx.translate(px + TILE - 11, py + 11);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText('!', px + TILE - 11, py + 14);
  }
  if (unit.acted && view.screen === 'battle') {
    ctx.fillStyle = 'rgba(240,240,230,0.9)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('✓', px + 5, py + 16);
  }
}

// ---------- panel pieces ----------

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(28,30,40,0.92)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(217,180,92,0.45)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 20);
  }
}

function drawUnitCard(ctx, state, unit, x, y, w) {
  panelBox(ctx, x, y, w, 196, unit.side === 'party' ? 'YOUR UNIT' : 'ENEMY UNIT');
  const c = CLASSES[unit.kind];
  drawUnitFigure(ctx, unit, x + 52, y + 78, 1.25, 0);
  ctx.fillStyle = INK;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(unit.name, x + 104, y + 52);
  ctx.fillStyle = unit.side === 'party' ? PARTY : FOE;
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(c.title, x + 104, y + 74);
  // HP
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x + 104, y + 86, w - 128, 14, 6); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b84a' : '#e05a4a';
  roundRect(ctx, x + 104, y + 86, (w - 128) * frac, 14, 6); ctx.fill();
  ctx.fillStyle = '#10131a';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`HP ${unit.hp} / ${unit.maxHp}`, x + 104 + (w - 128) / 2, y + 97);
  // Stat chips.
  const stats = [
    ['MOVE', c.move], ['ATK', unit.atk], ['DEF', c.def],
    ['HIT', c.hit + '%'], ['RANGE', c.range[0] === c.range[1] ? c.range[0] : `${c.range[0]}–${c.range[1]}`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 16 + i * ((w - 32) / 5);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, sx, y + 116, (w - 32) / 5 - 6, 40, 8); ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, sx + ((w - 32) / 5 - 6) / 2, y + 130);
    ctx.fillStyle = INK;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(String(value), sx + ((w - 32) / 5 - 6) / 2, y + 150);
  });
  ctx.fillStyle = DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const ground = terrainAt(state, unit.x, unit.y);
  wrap(ctx, `${c.weapon} · ${c.ability}`, x + 16, y + 176, w - 32, 16, 1);
  ctx.fillStyle = 'rgba(184,171,144,0.85)';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText(`Standing on ${ground.name}: ${ground.blurb}`, x + 16, y + 192 - 2);
}

function drawForecastCard(ctx, state, attacker, defender, x, y, w) {
  const f = forecast(state, attacker, defender);
  panelBox(ctx, x, y, w, 150, '⚔  DAMAGE PREVIEW — click again to strike');
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(`${attacker.name}  →  ${defender.name}`, x + 16, y + 48);
  const chips = [
    ['DAMAGE', String(f.damage), '#ff9a6a'],
    ['HIT', f.hit + '%', '#8fd0ff'],
    ['FOE HP', `${defender.hp} → ${Math.max(0, defender.hp - f.damage)}`, INK],
  ];
  chips.forEach(([label, value, color], i) => {
    const sx = x + 16 + i * ((w - 32) / 3);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    roundRect(ctx, sx, y + 60, (w - 32) / 3 - 8, 46, 8); ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, sx + ((w - 32) / 3 - 8) / 2, y + 76);
    ctx.fillStyle = color;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(value, sx + ((w - 32) / 3 - 8) / 2, y + 99);
  });
  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, sans-serif';
  let line = f.kills ? '☠ This blow fells them — no counter.' :
    f.counter ? `Counter: ${f.counter.damage} dmg at ${f.counter.hit}% if they survive.` :
    'No counter — outside their range.';
  if (f.splash) line += ` Splash ${f.splash} to neighbours.`;
  ctx.fillStyle = f.kills ? '#ffb04a' : DIM;
  ctx.fillText(line, x + 16, y + 126);
  if (f.notes.length) {
    ctx.fillStyle = 'rgba(184,171,144,0.9)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(f.notes.join('  ·  '), x + 16, y + 143);
  }
}

function drawTurnOrder(ctx, state) {
  // Chips across the header: party first on your turn, foes on theirs,
  // each dimmed with a check once it has acted.
  const first = state.phase === 'foe' ? 'foe' : 'party';
  const second = first === 'party' ? 'foe' : 'party';
  const order = [...living(state, first), ...living(state, second)];
  let x = 330;
  ctx.font = 'bold 11px system-ui, sans-serif';
  for (const u of order) {
    const label = (u.acted ? '✓ ' : '') + u.name;
    const w = ctx.measureText(label).width + 18;
    if (x + w > VIEW_W - 16) break;
    ctx.fillStyle = u.acted ? 'rgba(70,72,84,0.85)' : u.side === 'party' ? 'rgba(46,92,148,0.92)' : 'rgba(140,52,42,0.92)';
    roundRect(ctx, x, 34, w, 24, 12); ctx.fill();
    ctx.fillStyle = u.acted ? '#9a958a' : '#fff';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, 50);
    x += w + 6;
  }
  ctx.fillStyle = DIM;
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TURN ORDER', 330, 26);
}

function drawButton(ctx, b, opts = {}) {
  ctx.fillStyle = opts.disabled ? 'rgba(60,62,74,0.9)' : opts.primary ? '#a33b2e' : 'rgba(52,56,72,0.95)';
  roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
  ctx.strokeStyle = opts.selected ? GOLD : 'rgba(217,180,92,0.5)';
  ctx.lineWidth = opts.selected ? 3 : 1.5;
  roundRect(ctx, b.x, b.y, b.w, b.h, 12); ctx.stroke();
  ctx.fillStyle = opts.disabled ? '#8a877e' : '#fff';
  ctx.font = `bold ${b.h > 50 ? 17 : 15}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 6);
}

// ---------- screens ----------

function drawBackdrop(ctx, state, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1d2130');
  grad.addColorStop(0.55, '#252233');
  grad.addColorStop(1, '#171a24');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers.
  for (let i = 0; i < 42; i++) {
    const ex = (hash(i, 7) * VIEW_W + time / (30 + i)) % VIEW_W;
    const ey = VIEW_H - ((hash(i, 13) * VIEW_H + time / (14 + i * 0.7)) % VIEW_H);
    ctx.fillStyle = `rgba(255,${140 + (i % 5) * 18},70,${0.25 + hash(i, 3) * 0.5})`;
    ctx.beginPath();
    ctx.arc(ex, ey, 1.4 + hash(i, 5) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Board frame.
  ctx.fillStyle = 'rgba(12,14,20,0.65)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(217,180,92,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, GRID_W * TILE + 16, GRID_H * TILE + 16, 14); ctx.stroke();
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) drawTerrainTile(ctx, state, x, y, time);
}

function drawOverlays(ctx, state, view) {
  const time = view.time || 0;
  if (view.moveTiles) {
    for (const node of view.moveTiles.values()) {
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(80,160,255,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(190,225,255,0.95)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (view.attackTiles) {
    for (const [x, y] of view.attackTiles) {
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      const pulse = 0.44 + Math.sin(time / 240) * 0.1;
      ctx.fillStyle = `rgba(255,70,50,${pulse})`;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,120,90,0.95)';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
    }
  }
  if (view.healTiles) {
    for (const [x, y] of view.healTiles) {
      const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
      ctx.fillStyle = 'rgba(90,230,140,0.32)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = '#bff5d2';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('+', px + TILE / 2, py + 26);
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = 'rgba(255,230,150,0.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    view.path.forEach(([x, y], i) => {
      const { cx, cy } = tileCenter(x, y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (view.selectedId) {
    const u = state.units.find((s) => s.id === view.selectedId);
    if (u && u.alive) {
      const px = BOARD_X + u.x * TILE, py = BOARD_Y + u.y * TILE;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3.5;
      const inset = 3 + Math.sin(time / 200) * 1.5;
      ctx.strokeRect(px + inset, py + inset, TILE - inset * 2, TILE - inset * 2);
    }
  }
  if (view.cursor) {
    const px = BOARD_X + view.cursor.x * TILE, py = BOARD_Y + view.cursor.y * TILE;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    const L = 13;
    for (const [ox, oy, sx, sy] of [[0, 0, 1, 1], [TILE, 0, -1, 1], [0, TILE, 1, -1], [TILE, TILE, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + ox + sx * L, py + oy);
      ctx.lineTo(px + ox, py + oy);
      ctx.lineTo(px + ox, py + oy + sy * L);
      ctx.stroke();
    }
  }
}

function drawHeader(ctx, state, view) {
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('⚑ ASHEN BANNER TACTICS', 24, 26);
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(state.map.name, 24, 54);
  const phaseText = state.phase === 'party' ? 'YOUR TURN' : state.phase === 'foe' ? 'ENEMY TURN' :
    state.phase === 'won' ? 'VICTORY' : 'DEFEAT';
  ctx.fillStyle = state.phase === 'party' ? '#2e5c94' : state.phase === 'foe' ? '#8c342a' : '#6b5a2e';
  roundRect(ctx, 24, 62, 168, 24, 12); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${phaseText} · TURN ${state.turn}/${state.map.turnLimit}`, 108, 78);
  ctx.textAlign = 'left';
  ctx.fillStyle = DIM;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText(`SCORE ${state.score}`, 206, 78);
  drawTurnOrder(ctx, state);
}

function drawPanel(ctx, state, view) {
  const x = PANEL_X, w = PANEL_W;
  panelBox(ctx, x, BOARD_Y, w, 86, 'OBJECTIVE');
  ctx.fillStyle = INK;
  ctx.font = '16px Georgia, serif';
  ctx.textAlign = 'left';
  wrap(ctx, state.map.objective, x + 14, BOARD_Y + 44, w - 28, 20, 2);
  const counts = `Party ${living(state, 'party').length}  ·  Foes ${living(state, 'foe').length}  ·  ${state.difficulty.label}`;
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillText(counts, x + 14, BOARD_Y + 76);

  const focus = view.focusUnit || null;
  if (focus) drawUnitCard(ctx, state, focus, x, BOARD_Y + 98, w);
  else {
    panelBox(ctx, x, BOARD_Y + 98, w, 196, 'YOUR BANNER');
    ctx.fillStyle = INK;
    ctx.font = '15px system-ui, sans-serif';
    const lines = [
      'Click a blue unit (or TAB) to see its',
      'blue move tiles and red attack range.',
      '',
      'Forest & ruins give cover. Hills extend',
      'archers. Mark, guard, splash and mend',
      'combine — the preview shows every number.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, x + 16, BOARD_Y + 140 + i * 22));
  }

  if (view.forecastPair) {
    drawForecastCard(ctx, state, view.forecastPair[0], view.forecastPair[1], x, BOARD_Y + 306, w);
  } else {
    panelBox(ctx, x, BOARD_Y + 306, w, 150, 'BATTLE LOG');
    ctx.font = '13.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    state.log.slice(-6).forEach((line, i) => {
      ctx.fillStyle = i === Math.min(5, state.log.length - 1) ? INK : DIM;
      wrap(ctx, line, x + 14, BOARD_Y + 338 + i * 19, w - 28, 16, 1);
    });
  }

  // Terrain legend / controls.
  panelBox(ctx, x, BOARD_Y + 468, w, 150, 'TERRAIN & KEYS');
  const legend = [
    ['F', 'Cinderwood +2 DEF, +20 avoid'],
    ['H', 'Hill +1 DEF · archer range +1'],
    ['R', 'Ruins +2 DEF, +15 avoid'],
    ['S', 'Shrine heals 4 HP a turn'],
  ];
  legend.forEach(([ch, text], i) => {
    const ly = BOARD_Y + 498 + i * 22;
    ctx.fillStyle = ch === 'F' ? '#38663f' : ch === 'H' ? '#9c8a5e' : ch === 'R' ? '#8d8578' : '#cfc4a4';
    roundRect(ctx, x + 14, ly, 22, 18, 4); ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 46, ly + 14);
  });
  ctx.fillStyle = DIM;
  ctx.font = '12.5px system-ui, sans-serif';
  ctx.fillText('Arrows/WASD cursor · ENTER select · TAB next unit', x + 14, BOARD_Y + 596);
  ctx.fillText('E end turn · SPACE wait · ESC cancel · H help · M sound', x + 14, BOARD_Y + 614);

  for (const b of PANEL_BUTTONS) {
    const disabled = state.phase !== 'party' || (b.id !== 'end' && !view.selectedId);
    drawButton(ctx, b, { primary: b.id === 'end', disabled });
  }
}

function drawFloaters(ctx, view) {
  for (const f of view.floaters || []) {
    const { cx, cy } = tileCenter(f.x, f.y);
    const rise = (f.t || 0) * 34;
    ctx.globalAlpha = Math.max(0, 1 - (f.t || 0));
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,10,14,0.85)';
    ctx.strokeText(f.text, cx, cy - 34 - rise);
    ctx.fillStyle = f.color || '#fff';
    ctx.fillText(f.text, cx, cy - 34 - rise);
    ctx.globalAlpha = 1;
  }
  for (const p of view.particles || []) {
    ctx.globalAlpha = Math.max(0, 1 - p.t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawTitle(ctx, state, view) {
  ctx.fillStyle = 'rgba(14,16,24,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 64, 84, 560, 632, null);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('⚑  A TURN-BASED TACTICS CAMPAIGN', 96, 140);
  ctx.fillStyle = INK;
  ctx.font = 'bold 58px Georgia, serif';
  ctx.fillText('Ashen Banner', 94, 202);
  ctx.fillText('Tactics', 94, 262);
  ctx.fillStyle = DIM;
  ctx.font = '17px Georgia, serif';
  wrap(ctx, 'Lead six banner-sworn heroes across three maps. ' +
    'Blue tiles are movement, red tiles are weapon range, and every ' +
    'blow is previewed — damage, hit chance, counter and cover — before you commit.',
  96, 300, 496, 24, 4);
  const features = [
    '6 classes: guard, brace, high ground, splash, mend, mark',
    'Terrain that matters: wood, hill, ruins, river, shrine',
    'An enemy that heals, focuses the wounded and uses cover',
    'Mouse, keyboard or touch · sound on M · help on H',
  ];
  ctx.font = '15px system-ui, sans-serif';
  features.forEach((line, i) => {
    ctx.fillStyle = GOLD;
    ctx.fillText('◆', 96, 424 + i * 26);
    ctx.fillStyle = INK;
    ctx.fillText(line, 120, 424 + i * 26);
  });
  DIFFICULTIES.forEach((d, i) => {
    drawButton(ctx, TITLE_BUTTONS[i + 1], { selected: (view.difficultyIdx ?? 1) === i });
  });
  ctx.fillStyle = DIM;
  ctx.font = '13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(DIFFICULTIES[view.difficultyIdx ?? 1].blurb + '  (keys 1–3)', 96, 580);
  drawButton(ctx, TITLE_BUTTONS[0], { primary: true });
  // The banner, posed large on the right: six heroes, names and roles.
  panelBox(ctx, 656, 84, 560, 632, null);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('⚑  THE BANNER — SIX HEROES, SIX ROLES', 688, 128);
  living(state, 'party').forEach((u, i) => {
    const cx = 748 + (i % 3) * 178;
    const cy = 228 + Math.floor(i / 3) * 218;
    drawUnitFigure(ctx, u, cx, cy, 1.9, view.time || 0);
    ctx.fillStyle = INK;
    ctx.font = 'bold 19px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(u.name, cx, cy + 78);
    ctx.fillStyle = PARTY;
    ctx.font = 'bold 12.5px system-ui, sans-serif';
    ctx.fillText(CLASSES[u.kind].title.toUpperCase(), cx, cy + 98);
  });
  ctx.fillStyle = DIM;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('“Hold the ford. Mind the wood. Fell Vex before dusk.”', 936, 672);
}

function drawEnd(ctx, state, view) {
  const won = state.phase === 'won';
  ctx.fillStyle = 'rgba(12,14,20,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 340, 150, 600, 470, null);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? GOLD : FOE;
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillText(won ? '⚑ VICTORY' : 'THE BANNER FALLS', 640, 240);
  ctx.fillStyle = INK;
  ctx.font = '19px Georgia, serif';
  ctx.fillText(won ? `${state.map.name} is yours.` : `${state.map.name} is lost — rally and try again.`, 640, 282);
  if (won) {
    const stars = view.stars ?? 1;
    ctx.font = '52px Georgia, serif';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#ffd75e' : 'rgba(255,255,255,0.18)';
      ctx.fillText('★', 570 + i * 70, 352);
    }
  }
  const rows = [
    ['Turns', `${state.turn} / ${state.map.turnLimit}`],
    ['Foes felled', String(state.kills)],
    ['Heroes standing', `${living(state, 'party').length} / 6`],
    ['Healing done', `${state.heals} mends`],
    ['Score', String(state.score)],
  ];
  ctx.font = '17px system-ui, sans-serif';
  rows.forEach(([label, value], i) => {
    const y = 402 + i * 30;
    ctx.fillStyle = DIM;
    ctx.textAlign = 'left';
    ctx.fillText(label, 470, y);
    ctx.fillStyle = INK;
    ctx.textAlign = 'right';
    ctx.fillText(value, 810, y);
  });
  const label = won
    ? (state.mapIndex < 2 ? `▶  MARCH TO MAP ${state.mapIndex + 2}` : '▶  CAMPAIGN COMPLETE — PLAY AGAIN')
    : '↻  RALLY AND RETRY';
  drawButton(ctx, { ...END_BUTTON, label }, { primary: true });
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(12,14,20,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 290, 110, 700, 580, null);
  ctx.textAlign = 'left';
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('How to command', 340, 176);
  const lines = [
    ['Select', 'Click a hero (or TAB). Blue = move, red = attack range, green = mend.'],
    ['Move', 'Click a blue tile. The dotted line is the path. UNDO takes it back.'],
    ['Strike', 'Click a red foe once for the damage preview, again to strike.'],
    ['Preview', 'Damage, hit %, counter and cover are always shown first.'],
    ['Combos', 'Scout marks (+15 HIT) → archer on a hill → mage splash.'],
    ['Guard', 'Stand beside Maren: +2 DEF. Pikes brace vs swift foes.'],
    ['Terrain', 'Wood/ruins: cover. Hill: archer range. Shrine: +4 HP a turn.'],
    ['End turn', 'E or the red button. Every hero acts once, then the foe moves.'],
    ['Dusk', 'Win before the turn limit, or the road is lost.'],
    ['Keys', 'Arrows/WASD cursor · ENTER select · SPACE wait · ESC cancel · M sound.'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 226 + i * 42;
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText(head, 340, y);
    ctx.fillStyle = INK;
    ctx.font = '15.5px system-ui, sans-serif';
    wrap(ctx, body, 470, y, 470, 19, 2);
  });
  ctx.fillStyle = DIM;
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText('Press H or click anywhere to return to the battle.', 340, 660);
}

export function drawGame(ctx, state, view = {}) {
  const time = view.time || 0;
  drawBackdrop(ctx, state, time);
  drawOverlays(ctx, state, view);
  // Units sorted by row so southern figures overlap northern ones.
  const units = state.units.filter((u) => u.alive).sort((a, b) => a.y - b.y || a.id - b.id);
  for (const u of units) {
    const pos = view.unitPos && view.unitPos[u.id];
    const { cx, cy } = pos || tileCenter(u.x, u.y);
    drawUnitFigure(ctx, u, cx, cy, 1, time);
  }
  for (const u of units) drawUnitBadge(ctx, u, view);
  drawFloaters(ctx, view);
  if (view.screen === 'title') { drawTitle(ctx, state, view); return; }
  drawHeader(ctx, state, view);
  drawPanel(ctx, state, view);
  // Bottom strip: latest log line + hint.
  ctx.fillStyle = 'rgba(20,22,32,0.9)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y + GRID_H * TILE + 16, GRID_W * TILE + 16, 52, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(217,180,92,0.35)';
  roundRect(ctx, BOARD_X - 8, BOARD_Y + GRID_H * TILE + 16, GRID_W * TILE + 16, 52, 10); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = '15px Georgia, serif';
  const last = state.log[state.log.length - 1] || '';
  wrap(ctx, last, BOARD_X + 8, BOARD_Y + GRID_H * TILE + 48, GRID_W * TILE - 16, 18, 1);
  if (view.banner) {
    ctx.fillStyle = 'rgba(14,16,24,0.55)';
    ctx.fillRect(BOARD_X, BOARD_Y + 210, GRID_W * TILE, 92);
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(view.banner, BOARD_X + GRID_W * TILE / 2, BOARD_Y + 268);
  }
  if (state.phase === 'won' || state.phase === 'lost') drawEnd(ctx, state, view);
  if (view.screen === 'help') drawHelp(ctx);
}

export { TERRAIN, unitAt };
