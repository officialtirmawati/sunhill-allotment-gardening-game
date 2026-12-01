// Everything Sunhill Allotment draws: the sky and hills, the top bar, the
// seed and harvest panels, the garden beds, the season calendar, the gardener
// with the watering can, and the title / pause / season-end / game-over screens.
// Canvas 2D vector art only — no images, no external files.

import { CROPS, cropById, growthStage, starCropForSeason } from './crops.js';
import { DAYS_PER_SEASON, SEASONS, SEASON_GOAL, seasonName } from './world.js';
import { makeRng } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const PANEL = '#fff6df';
const PANEL_EDGE = '#d9b380';
const INK = '#3b2a1a';
const GREEN = '#2f7d32';
const GOLD = '#f2b705';
const SOIL = '#8b5a33';
const SOIL_WET = '#5d3a1e';

const TOOL_DEFS = [
  { id: 'plant', label: 'Plant', key: '1' },
  { id: 'water', label: 'Water', key: '2' },
  { id: 'harvest', label: 'Harvest', key: '3' },
  { id: 'clear', label: 'Clear weeds', key: '4' },
];

// Every clickable rectangle, so input.js can hit-test the same layout the
// player sees. One function, one source of truth for positions.
export function computeLayout(game) {
  const plots = [];
  for (let bed = 0; bed < 3; bed++) {
    for (let col = 0; col < 4; col++) {
      plots.push({ x: 236 + col * 192, y: 84 + bed * 172, w: 180, h: 156 });
    }
  }
  return {
    plots,
    tools: TOOL_DEFS.map((tool, i) => ({ ...tool, x: 16, y: 100 + i * 40, w: 192, h: 38 })),
    seeds: CROPS.map((crop, i) => ({
      id: crop.id,
      x: 16, y: 300 + i * 30, w: 192, h: 26,
      buy: { x: 172, y: 302 + i * 30, w: 36, h: 22 },
    })),
    endDay: { x: 1060, y: 664, w: 200, h: 40 },
    sound: { x: 1090, y: 16, w: 56, h: 32 },
    pause: { x: 1154, y: 16, w: 56, h: 32 },
    restart: { x: 1218, y: 16, w: 56, h: 32 },
    start: { x: 490, y: 330, w: 300, h: 52 },
    nextSeason: { x: 490, y: 516, w: 300, h: 52 },
    playAgain: { x: 490, y: 536, w: 300, h: 52 },
  };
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

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px 'Trebuchet MS', 'Segoe UI', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function inRect(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// ---- the watering can, drawn by hand so it is always visible in hand ----

export function drawWateringCan(ctx, x, y, scale, tilt = -0.25, pouring = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#3f8f4f';
  ctx.strokeStyle = '#2a6b38';
  ctx.lineWidth = 2;
  // body
  roundRect(ctx, -18, -14, 36, 28, 8);
  ctx.fill();
  ctx.stroke();
  // spout
  ctx.beginPath();
  ctx.moveTo(16, -6);
  ctx.lineTo(34, -20);
  ctx.lineTo(38, -14);
  ctx.lineTo(20, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // rose head
  ctx.fillStyle = '#6abf7a';
  ctx.beginPath();
  ctx.arc(37, -18, 5, 0, Math.PI * 2);
  ctx.fill();
  // handle
  ctx.beginPath();
  ctx.arc(-4, -14, 12, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
  if (pouring) {
    ctx.fillStyle = '#4aa3df';
    for (let i = 0; i < 5; i++) {
      const dy = (i * 9 + (Date.now() / 12) % 9) % 46;
      ctx.beginPath();
      ctx.arc(x + 40 + i * 2, y + 6 + dy, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- crops, drawn as vector plants recognisable at every stage ----

function leaf(ctx, x, y, angle, len, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.32, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCropFruit(ctx, crop, cx, baseY, height, s) {
  if (crop.id === 'strawberry') {
    for (const [dx, dy] of [[-14, -18], [12, -30], [0, -10]]) {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(cx + dx * s, baseY + dy * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(cx + dx * s - 1, baseY + dy * s - 4 * s, 2, 2);
    }
  } else if (crop.id === 'carrot') {
    for (const dx of [-12, 0, 12]) {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.moveTo(cx + (dx - 5) * s, baseY - 2 * s);
      ctx.lineTo(cx + (dx + 5) * s, baseY - 2 * s);
      ctx.lineTo(cx + dx * s, baseY - 18 * s);
      ctx.closePath();
      ctx.fill();
    }
    leaf(ctx, cx - 8 * s, baseY - 18 * s, -0.5, 14 * s, crop.leaf);
    leaf(ctx, cx + 8 * s, baseY - 18 * s, 0.5, 14 * s, crop.leaf);
  } else if (crop.id === 'tomato') {
    for (const [dx, dy] of [[-12, -26], [10, -40], [0, -52]]) {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(cx + dx * s, baseY + dy * s, 8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath();
      ctx.arc(cx + (dx - 3) * s, baseY + (dy - 3) * s, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (crop.id === 'sunflower') {
    const fx = cx;
    const fy = baseY - height - 8 * s;
    ctx.fillStyle = crop.fruit;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(fx + Math.cos(a) * 15 * s, fy + Math.sin(a) * 15 * s, 9 * s, 5 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.arc(fx, fy, 11 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (crop.id === 'corn') {
    for (const dx of [-13, 11]) {
      ctx.fillStyle = crop.fruit;
      roundRect(ctx, cx + (dx - 6) * s, baseY - 52 * s, 12 * s, 26 * s, 6 * s);
      ctx.fill();
      leaf(ctx, cx + (dx - 8) * s, baseY - 30 * s, -0.9, 20 * s, crop.leaf);
      leaf(ctx, cx + (dx + 8) * s, baseY - 30 * s, 0.9, 20 * s, crop.leaf);
    }
  } else if (crop.id === 'pumpkin') {
    for (const dx of [-16, 16]) {
      ctx.fillStyle = crop.fruit;
      ctx.beginPath();
      ctx.arc(cx + dx * s, baseY - 10 * s, 12 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(cx + dx * s, baseY - 10 * s, 7 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawCrop(ctx, crop, stage, cx, baseY, s) {
  if (stage === 0) {
    ctx.fillStyle = '#5b3a1e';
    for (const dx of [-14, 0, 14]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * s, baseY - 4 * s, 4 * s, 3 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  const height = [0, 26, 44, 58][stage] * s;
  ctx.strokeStyle = crop.stem;
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(cx, baseY);
  ctx.quadraticCurveTo(cx + 4 * s, baseY - height * 0.6, cx, baseY - height);
  ctx.stroke();
  leaf(ctx, cx - 10 * s, baseY - height * 0.45, -0.7, 12 * s, crop.leaf);
  leaf(ctx, cx + 10 * s, baseY - height * 0.55, 0.7, 12 * s, crop.leaf);
  if (stage >= 2) {
    leaf(ctx, cx - 12 * s, baseY - height * 0.75, -1.0, 13 * s, crop.leaf);
    leaf(ctx, cx + 12 * s, baseY - height * 0.8, 1.0, 13 * s, crop.leaf);
  }
  if (stage === 3) drawCropFruit(ctx, crop, cx, baseY, height, s);
}

function drawWeedTuft(ctx, x, y, s) {
  ctx.strokeStyle = '#33691e';
  ctx.lineWidth = 3 * s;
  for (const [dx, tilt] of [[-8, -0.5], [0, 0], [8, 0.5]]) {
    ctx.beginPath();
    ctx.moveTo(x + dx * s, y);
    ctx.quadraticCurveTo(x + (dx + tilt * 14) * s, y - 14 * s, x + (dx + tilt * 22) * s, y - 22 * s);
    ctx.stroke();
  }
  ctx.fillStyle = '#7cb342';
  ctx.beginPath();
  ctx.arc(x, y - 4 * s, 4 * s, 0, Math.PI * 2);
  ctx.fill();
}

// ---- the gardener standing on the garden path, can in hand ----

function drawGardener(ctx, x, y, s, pouring) {
  // legs and boots
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(x - 9 * s, y - 26 * s, 7 * s, 24 * s);
  ctx.fillRect(x + 2 * s, y - 26 * s, 7 * s, 24 * s);
  // shirt
  ctx.fillStyle = '#ef5350';
  roundRect(ctx, x - 13 * s, y - 52 * s, 26 * s, 28 * s, 6 * s);
  ctx.fill();
  // arm reaching to the can
  ctx.strokeStyle = '#ef5350';
  ctx.lineWidth = 6 * s;
  ctx.beginPath();
  ctx.moveTo(x + 10 * s, y - 46 * s);
  ctx.lineTo(x + 30 * s, y - 34 * s);
  ctx.stroke();
  // head and straw hat
  ctx.fillStyle = '#ffcc9e';
  ctx.beginPath();
  ctx.arc(x, y - 60 * s, 10 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fdd835';
  ctx.beginPath();
  ctx.ellipse(x, y - 68 * s, 17 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f9a825';
  ctx.beginPath();
  ctx.arc(x, y - 70 * s, 8 * s, 0, Math.PI);
  ctx.fill();
  drawWateringCan(ctx, x + 38 * s, y - 30 * s, s * 0.9, -0.35, pouring);
}

// ---- the whole scene ----

function drawSky(ctx, world) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#a8d8ea');
  sky.addColorStop(0.55, '#cdeeda');
  sky.addColorStop(1, '#e8f5d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // sun
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath();
  ctx.arc(1200, 46, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,213,79,.35)';
  ctx.beginPath();
  ctx.arc(1200, 46, 40, 0, Math.PI * 2);
  ctx.fill();
  // clouds, placed by the seed so the same seed paints the same sky
  const cloudRng = makeRng(world.seed + 99);
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 4; i++) {
    const cx = 80 + cloudRng.next() * 1100;
    const cy = 30 + cloudRng.next() * 90;
    const cw = 50 + cloudRng.next() * 40;
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + cw * 0.5, cy + 6, cw * 0.6, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // rolling hills behind the garden
  ctx.fillStyle = '#8fce6e';
  ctx.beginPath();
  ctx.ellipse(300, 760, 620, 180, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#7cc35f';
  ctx.beginPath();
  ctx.ellipse(1050, 770, 560, 170, 0, Math.PI, 0);
  ctx.fill();
}

function drawTopBar(ctx, game) {
  const { world, ui } = game;
  ctx.fillStyle = 'rgba(255,246,223,.94)';
  roundRect(ctx, 8, 8, VIEW_W - 16, 56, 12);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'Sunhill Allotment', 24, 46, 26, '#2e7d32');
  text(ctx, `Day ${Math.min(world.day, DAYS_PER_SEASON)} · ${seasonName(world)}`, 470, 46, 20, INK, 'left');
  text(ctx, `Weather: ${world.weather}`, 690, 46, 16, '#5d4037');
  text(ctx, `Coins: ${world.coins}`, 830, 44, 18, '#8d6e00');
  text(ctx, `Score: ${world.score}`, 945, 44, 18, INK);
  const layout = game.layout;
  const muted = game.audio.muted;
  for (const [rect, label] of [[layout.sound, muted ? 'Muted' : 'Sound'], [layout.pause, 'Pause'], [layout.restart, 'Restart']]) {
    ctx.fillStyle = '#e8dcc3';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.stroke();
    text(ctx, label, rect.x + rect.w / 2, rect.y + 22, 12, INK, 'center');
  }
}

function drawToolIcon(ctx, toolId, x, y, s) {
  if (toolId === 'plant') {
    ctx.strokeStyle = GREEN;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(x, y + 8 * s);
    ctx.lineTo(x, y - 6 * s);
    ctx.stroke();
    leaf(ctx, x - 5 * s, y - 4 * s, -0.8, 8 * s, GREEN);
    leaf(ctx, x + 5 * s, y - 4 * s, 0.8, 8 * s, GREEN);
  } else if (toolId === 'water') {
    drawWateringCan(ctx, x, y, s * 0.55, -0.2, false);
  } else if (toolId === 'harvest') {
    ctx.fillStyle = '#a1887f';
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y - 4 * s);
    ctx.lineTo(x + 10 * s, y - 4 * s);
    ctx.lineTo(x + 7 * s, y + 8 * s);
    ctx.lineTo(x - 7 * s, y + 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.arc(x - 4 * s, y - 6 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.arc(x + 4 * s, y - 6 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(x - 8 * s, y + 8 * s);
    ctx.lineTo(x + 8 * s, y - 8 * s);
    ctx.stroke();
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.moveTo(x + 6 * s, y - 10 * s);
    ctx.lineTo(x + 12 * s, y - 2 * s);
    ctx.lineTo(x + 2 * s, y - 2 * s);
    ctx.closePath();
    ctx.fill();
  }
}

function drawSeedPanel(ctx, game) {
  const { world, ui, layout } = game;
  panel(ctx, 8, 72, 208, 584);
  text(ctx, 'TOOLS  (keys 1–4)', 16, 92, 13, '#6d4c41');
  for (const tool of layout.tools) {
    const active = ui.tool === tool.id;
    ctx.fillStyle = active ? '#c8e6c9' : '#f3e5c8';
    roundRect(ctx, tool.x, tool.y, tool.w, tool.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? GREEN : PANEL_EDGE;
    ctx.lineWidth = active ? 3 : 1.5;
    ctx.stroke();
    drawToolIcon(ctx, tool.id, tool.x + 20, tool.y + 17, 1);
    text(ctx, `${tool.label} [${tool.key}]`, tool.x + 38, tool.y + 22, 14, INK);
  }
  text(ctx, 'SEEDS — click to pick', 16, 292, 13, '#6d4c41');
  for (const row of layout.seeds) {
    const crop = cropById(row.id);
    const count = world.seeds[row.id] ?? 0;
    const starred = crop.season === seasonName(world);
    const selected = ui.selectedCrop === row.id;
    ctx.fillStyle = selected ? '#fff3c4' : (count > 0 ? '#fffdf5' : '#f0e6d2');
    roundRect(ctx, row.x, row.y, row.w, row.h, 6);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = crop.leaf;
    ctx.beginPath();
    ctx.arc(row.x + 12, row.y + 13, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, crop.name, row.x + 24, row.y + 18, 13, INK);
    text(ctx, `×${count}`, row.x + 108, row.y + 18, 13, count > 0 ? INK : '#b0a08a');
    text(ctx, starred ? '★ ×2' : '', row.x + 136, row.y + 18, 13, '#c17900');
    const price = Math.ceil(crop.seedCost * (1 + 0.15 * world.seasonIndex));
    const afford = world.coins >= price;
    ctx.fillStyle = afford ? '#a5d6a7' : '#e0d5c0';
    roundRect(ctx, row.buy.x, row.buy.y, row.buy.w, row.buy.h, 5);
    ctx.fill();
    text(ctx, `+${price}c`, row.buy.x + row.buy.w / 2, row.buy.y + 16, 11, afford ? GREEN : '#8a7a66', 'center');
  }
  text(ctx, 'HARVEST BASKET', 16, 508, 13, '#6d4c41');
  CROPS.forEach((crop, i) => {
    const y = 528 + i * 20;
    ctx.fillStyle = crop.fruit;
    ctx.beginPath();
    ctx.arc(24, y - 4, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, crop.name, 36, y, 12, INK, 'left', 'normal');
    text(ctx, `×${world.harvested[crop.id] ?? 0}`, 180, y, 12, INK, 'right', 'normal');
  });
  text(ctx, `Season: ${world.seasonHarvest}/${SEASON_GOAL} harvested`, 16, 648, 12, '#6d4c41', 'left', 'normal');
}

function drawGarden(ctx, game) {
  const { world, ui, layout } = game;
  // grass
  const grass = ctx.createLinearGradient(224, 72, 224, 656);
  grass.addColorStop(0, '#9ed67a');
  grass.addColorStop(1, '#7cc35f');
  ctx.fillStyle = grass;
  roundRect(ctx, 224, 72, 784, 584, 12);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  // little fence along the top
  ctx.fillStyle = '#a1887f';
  ctx.fillRect(236, 76, 760, 5);
  for (let i = 0; i < 10; i++) {
    ctx.fillRect(244 + i * 78, 70, 7, 14);
  }
  layout.plots.forEach((rect, i) => {
    const plot = world.plots[i];
    // soil bed
    ctx.fillStyle = plot.watered ? SOIL_WET : SOIL;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2;
    ctx.stroke();
    // furrow lines
    ctx.strokeStyle = 'rgba(0,0,0,.18)';
    ctx.lineWidth = 2;
    for (let f = 1; f < 4; f++) {
      ctx.beginPath();
      ctx.moveTo(rect.x + 10, rect.y + f * (rect.h / 4));
      ctx.lineTo(rect.x + rect.w - 10, rect.y + f * (rect.h / 4));
      ctx.stroke();
    }
    const cx = rect.x + rect.w / 2;
    const baseY = rect.y + rect.h - 22;
    if (plot.crop) {
      const crop = cropById(plot.crop);
      const stage = growthStage(plot.growth, crop);
      if (stage === 3) {
        // ripe glow so the player can spot it at a glance
        ctx.fillStyle = 'rgba(255,213,79,.4)';
        ctx.beginPath();
        ctx.arc(cx, baseY - 34, 52, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = GOLD;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + 0.5;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * 44, baseY - 34 + Math.sin(a) * 30, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      drawCrop(ctx, crop, stage, cx, baseY, 1.15);
      if (plot.watered) {
        ctx.fillStyle = '#4aa3df';
        for (const [dx, dy] of [[-56, 10], [56, 10], [-40, 26]]) {
          ctx.beginPath();
          ctx.arc(cx + dx, rect.y + rect.h - dy, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (plot.weed) {
      drawWeedTuft(ctx, cx - 20, baseY, 1.2);
      drawWeedTuft(ctx, cx + 18, baseY - 6, 1.1);
      text(ctx, 'Weed!', cx, rect.y + 24, 13, '#e8f5e9', 'center');
    } else {
      text(ctx, 'empty', cx, baseY - 8, 13, 'rgba(255,255,255,.55)', 'center', 'normal');
    }
    if (ui.hoverPlot === i && ui.screen === 'play') {
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 3;
      roundRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 10);
      ctx.stroke();
    }
  });
  // the garden path, the gardener, and the wheelbarrow of harvest
  ctx.fillStyle = '#d7c39a';
  roundRect(ctx, 236, 608, 760, 40, 10);
  ctx.fill();
  const pouring = ui.tool === 'water' && ui.mouse.inside && ui.screen === 'play';
  drawGardener(ctx, 300, 640, 1, pouring && ui.hoverPlot >= 0);
  text(ctx, 'Mira the gardener', 352, 632, 12, '#4e342e', 'left', 'normal');
  // wheelbarrow
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath();
  ctx.moveTo(880, 622);
  ctx.lineTo(950, 622);
  ctx.lineTo(940, 644);
  ctx.lineTo(890, 644);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fb8c00';
  ctx.beginPath();
  ctx.arc(905, 618, 8, 0, Math.PI * 2);
  ctx.arc(925, 614, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ef6c00';
  ctx.beginPath();
  ctx.moveTo(940, 618);
  ctx.lineTo(952, 618);
  ctx.lineTo(946, 606);
  ctx.closePath();
  ctx.fill();
  text(ctx, `Harvested: ${world.totalHarvest}`, 880, 660, 12, '#4e342e', 'left', 'normal');
}

function drawCalendarPanel(ctx, game) {
  const { world } = game;
  panel(ctx, 1016, 72, 256, 584);
  text(ctx, "SEASON'S CALENDAR", 1028, 96, 13, '#6d4c41');
  text(ctx, seasonName(world), 1028, 130, 30, '#2e7d32');
  text(ctx, `Year 1 · ${seasonName(world)}`, 1252, 130, 13, '#6d4c41', 'right', 'normal');
  // 10 day cells, 5 across
  for (let d = 1; d <= DAYS_PER_SEASON; d++) {
    const col = (d - 1) % 5;
    const row = Math.floor((d - 1) / 5);
    const x = 1028 + col * 47;
    const y = 146 + row * 56;
    const current = d === Math.min(world.day, DAYS_PER_SEASON) && !world.seasonDone;
    const past = d < world.day;
    ctx.fillStyle = current ? '#fff3c4' : past ? '#c8e6c9' : '#fffdf5';
    roundRect(ctx, x, y, 43, 50, 7);
    ctx.fill();
    ctx.strokeStyle = current ? GOLD : PANEL_EDGE;
    ctx.lineWidth = current ? 3 : 1.5;
    ctx.stroke();
    text(ctx, `Day ${d}`, x + 21, y + 18, 11, INK, 'center');
    text(ctx, past ? '✓ done' : current ? '★ today' : '·', x + 21, y + 38, 11, past ? GREEN : INK, 'center', 'normal');
  }
  text(ctx, `Weather: ${world.weather}`, 1028, 282, 14, INK, 'left', 'normal');
  const star = starCropForSeason(seasonName(world));
  if (star) {
    text(ctx, `Season star: ${star.name}`, 1028, 306, 14, '#c17900');
    text(ctx, `Sells for double (${star.sell * 2} coins)!`, 1028, 326, 12, '#6d4c41', 'left', 'normal');
  } else {
    text(ctx, 'Season star: none in Winter', 1028, 306, 14, '#c17900');
    text(ctx, 'All crops pay their normal price.', 1028, 326, 12, '#6d4c41', 'left', 'normal');
  }
  text(ctx, `Season goal: harvest ${SEASON_GOAL}`, 1028, 356, 14, INK, 'left', 'normal');
  text(ctx, `${world.seasonHarvest} / ${SEASON_GOAL} harvested · ${world.seasonEarned} coins earned`, 1028, 376, 12, '#6d4c41', 'left', 'normal');
  // season progress bar
  ctx.fillStyle = '#e8dcc3';
  roundRect(ctx, 1028, 392, 232, 12, 6);
  ctx.fill();
  ctx.fillStyle = GREEN;
  roundRect(ctx, 1028, 392, 232 * (Math.min(world.day, DAYS_PER_SEASON) / DAYS_PER_SEASON), 12, 6);
  ctx.fill();
  text(ctx, 'How to play', 1028, 436, 13, '#6d4c41');
  const tips = [
    '1. Pick a seed, click a bed to plant.',
    '2. Water every day or crops stall.',
    '3. Harvest when ripe, sell for coins.',
    '4. Watch for weeds — clear them!',
    '5. Winter grows half as fast.',
    '6. Season stars pay double.',
  ];
  tips.forEach((tip, i) => text(ctx, tip, 1028, 458 + i * 20, 12, INK, 'left', 'normal'));
  text(ctx, 'Spring → Summer → Autumn → Winter', 1028, 596, 12, '#6d4c41', 'left', 'normal');
  text(ctx, `Next: ${SEASONS[(world.seasonIndex + 1) % 4]}`, 1028, 616, 12, '#6d4c41', 'left', 'normal');
  text(ctx, `Best score: ${game.best}`, 1028, 640, 13, '#8d6e00');
}

function drawBottomBar(ctx, game) {
  const { world, layout } = game;
  ctx.fillStyle = 'rgba(255,246,223,.94)';
  roundRect(ctx, 8, 664, 1036, 40, 10);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, world.message, 20, 690, 14, INK, 'left', 'normal');
  const rect = layout.endDay;
  ctx.fillStyle = '#66bb6a';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, 'End Day  →  (Space)', rect.x + rect.w / 2, rect.y + 26, 16, '#fff', 'center');
}

function drawOverlayPanel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(20, 40, 24, .45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, x, y, w, h);
}

function drawTitleScreen(ctx, game) {
  const { layout } = game;
  // A light dim and a narrow panel, so the demo garden stays visible around
  // it: the cover shot must show beds, crops, inventory and calendar, not
  // just a title card.
  ctx.fillStyle = 'rgba(20, 40, 24, .22)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(255, 246, 223, .94)';
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  roundRect(ctx, 320, 88, 640, 330, 12);
  ctx.fill();
  ctx.stroke();
  text(ctx, 'SUNHILL ALLOTMENT', 640, 150, 40, '#2e7d32', 'center');
  text(ctx, 'A cozy garden through four seasons', 640, 182, 19, '#6d4c41', 'center', 'normal');
  const lines = [
    'Plant seeds in the beds, water them every day, and harvest when ripe.',
    'Ripe crops sell for coins — the season star pays DOUBLE.',
    'Clear weeds, mind the weather, beat the goal of 10 harvests a season.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 220 + i * 26, 15, INK, 'center', 'normal'));
  text(ctx, `Best score: ${game.best}`, 640, 312, 16, '#8d6e00', 'center');
  const rect = { x: 490, y: 330, w: 300, h: 52 };
  ctx.fillStyle = '#66bb6a';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'Start Gardening', rect.x + rect.w / 2, rect.y + 35, 22, '#fff', 'center');
  text(ctx, 'or press Enter', 640, 404, 13, '#6d4c41', 'center', 'normal');
}

function drawPaused(ctx, game) {
  drawOverlayPanel(ctx, 440, 240, 400, 200);
  text(ctx, 'Paused', 640, 310, 36, INK, 'center');
  text(ctx, 'Press P or click Pause to keep gardening.', 640, 350, 15, '#6d4c41', 'center', 'normal');
  text(ctx, 'M toggles sound · R restarts the year', 640, 380, 13, '#6d4c41', 'center', 'normal');
}

function drawSeasonEnd(ctx, game) {
  const { world, layout } = game;
  drawOverlayPanel(ctx, 340, 150, 600, 420);
  text(ctx, `${seasonName(world)} is over!`, 640, 220, 36, '#2e7d32', 'center');
  text(ctx, `You harvested ${world.seasonHarvest} crops and earned ${world.seasonEarned} coins`, 640, 268, 18, INK, 'center', 'normal');
  text(ctx, world.seasonHarvest >= SEASON_GOAL ? 'Season goal met — the garden is thriving!' : `Season goal was ${SEASON_GOAL} harvests — plant more next season!`, 640, 300, 15, world.seasonHarvest >= SEASON_GOAL ? GREEN : '#c17900', 'center', 'normal');
  text(ctx, `Coins: ${world.coins}   ·   Score: ${world.score}   ·   Total harvest: ${world.totalHarvest}`, 640, 344, 16, INK, 'center', 'normal');
  const next = SEASONS[world.seasonIndex + 1];
  text(ctx, next ? `Next up: ${next} — its star crop pays double.` : 'That was the last season.', 640, 384, 15, '#6d4c41', 'center', 'normal');
  const rect = layout.nextSeason;
  ctx.fillStyle = '#66bb6a';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, next ? `Start ${next}  →` : 'See final score  →', rect.x + rect.w / 2, rect.y + 35, 20, '#fff', 'center');
}

function drawGameOver(ctx, game) {
  const { world, layout } = game;
  drawOverlayPanel(ctx, 340, 140, 600, 440);
  text(ctx, 'The year is done!', 640, 210, 36, '#2e7d32', 'center');
  text(ctx, 'Four seasons of planting, watering and harvesting.', 640, 250, 17, '#6d4c41', 'center', 'normal');
  text(ctx, `Final score: ${world.score}`, 640, 310, 28, INK, 'center');
  text(ctx, `Coins earned: ${world.earned}   ·   Crops harvested: ${world.totalHarvest}`, 640, 350, 16, INK, 'center', 'normal');
  text(ctx, `Best score: ${game.best}`, 640, 384, 16, '#8d6e00', 'center');
  text(ctx, world.score >= game.best && world.score > 0 ? 'A new best for Sunhill!' : 'Can you beat your best next year?', 640, 414, 15, GREEN, 'center', 'normal');
  const rect = layout.playAgain;
  ctx.fillStyle = '#66bb6a';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#2e7d32';
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, 'Play Again', rect.x + rect.w / 2, rect.y + 35, 20, '#fff', 'center');
}

function drawWateringCanCursor(ctx, game) {
  const { ui } = game;
  if (ui.screen !== 'play' || ui.tool !== 'water' || !ui.mouse.inside) return;
  const pouring = ui.hoverPlot >= 0 && Date.now() < ui.pourUntil;
  drawWateringCan(ctx, ui.mouse.x + 6, ui.mouse.y - 26, 1, -0.3, pouring);
}

export function drawGame(ctx, game) {
  const { world } = game;
  drawSky(ctx, world);
  drawTopBar(ctx, game);
  drawSeedPanel(ctx, game);
  drawGarden(ctx, game);
  drawCalendarPanel(ctx, game);
  drawBottomBar(ctx, game);
  if (game.ui.screen === 'title') drawTitleScreen(ctx, game);
  else if (game.ui.screen === 'paused') drawPaused(ctx, game);
  else if (game.ui.screen === 'season') drawSeasonEnd(ctx, game);
  else if (game.ui.screen === 'over') drawGameOver(ctx, game);
  drawWateringCanCursor(ctx, game);
}

export { inRect };
