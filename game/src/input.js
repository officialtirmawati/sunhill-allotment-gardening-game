// Mouse and keyboard input for Sunhill Allotment. Clicks hit-test the layout
// render.js draws, so what the player sees is exactly what they can click.

import { buySeed, clearWeed, harvestPlot, plantPlot, waterPlot } from './world.js';
import { inRect } from './render.js';

const CROP_KEYS = { KeyQ: 'strawberry', KeyW: 'carrot', KeyE: 'tomato', KeyR: 'sunflower', KeyT: 'corn', KeyY: 'pumpkin' };
const TOOL_KEYS = { Digit1: 'plant', Digit2: 'water', Digit3: 'harvest', Digit4: 'clear' };

function canvasPoint(game, canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (canvas.width / rect.width),
    y: (event.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function plotAt(game, x, y) {
  for (let i = 0; i < game.layout.plots.length; i++) {
    if (inRect(game.layout.plots[i], x, y)) return i;
  }
  return -1;
}

export function attachInput(game, canvas) {
  const { world, ui } = game;

  function refreshHover(point) {
    ui.mouse = { x: point.x, y: point.y, inside: true };
    ui.hoverPlot = ui.screen === 'play' ? plotAt(game, point.x, point.y) : -1;
  }

  canvas.addEventListener('mousemove', (event) => refreshHover(canvasPoint(game, canvas, event)));
  canvas.addEventListener('mouseleave', () => {
    ui.mouse.inside = false;
    ui.hoverPlot = -1;
  });

  canvas.addEventListener('click', (event) => {
    game.audio.ensure();
    const point = canvasPoint(game, canvas, event);
    refreshHover(point);
    handleClick(game, point.x, point.y);
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.code;
    if (key === 'Enter' && ui.screen === 'title') { game.startGame(); return; }
    if (key === 'Enter' && ui.screen === 'season') { game.nextSeason(); return; }
    if (key === 'Enter' && ui.screen === 'over') { game.startGame(); return; }
    if (key === 'KeyM') {
      const muted = game.audio.toggleMute();
      world.message = muted ? 'Sound off.' : 'Sound on.';
      if (!muted && ui.screen === 'play') game.audio.startMusic();
      return;
    }
    if (key === 'KeyP') {
      if (ui.screen === 'play') { ui.screen = 'paused'; game.audio.stopMusic(); }
      else if (ui.screen === 'paused') { ui.screen = 'play'; game.audio.startMusic(); }
      return;
    }
    if (key === 'KeyX' && (ui.screen === 'play' || ui.screen === 'paused' || ui.screen === 'over')) {
      game.startGame();
      return;
    }
    if (ui.screen !== 'play') return;
    if (TOOL_KEYS[key]) {
      ui.tool = TOOL_KEYS[key];
      game.audio.click();
      return;
    }
    if (CROP_KEYS[key]) {
      ui.selectedCrop = CROP_KEYS[key];
      ui.tool = 'plant';
      game.audio.click();
      return;
    }
    if (key === 'Space') {
      event.preventDefault();
      game.endDayAction();
    }
  });
}

function handleClick(game, x, y) {
  const { world, ui, layout } = game;

  if (ui.screen === 'title') {
    if (inRect(layout.start, x, y)) game.startGame();
    else game.startGame();
    return;
  }
  if (ui.screen === 'paused') {
    if (inRect(layout.pause, x, y)) ui.screen = 'play';
    return;
  }
  if (ui.screen === 'season') {
    if (inRect(layout.nextSeason, x, y)) game.nextSeason();
    return;
  }
  if (ui.screen === 'over') {
    if (inRect(layout.playAgain, x, y)) game.startGame();
    return;
  }

  // Top-bar buttons work on the play screen.
  if (inRect(layout.sound, x, y)) {
    const muted = game.audio.toggleMute();
    world.message = muted ? 'Sound off.' : 'Sound on.';
    if (!muted) game.audio.startMusic();
    return;
  }
  if (inRect(layout.pause, x, y)) {
    ui.screen = 'paused';
    game.audio.stopMusic();
    return;
  }
  if (inRect(layout.restart, x, y)) {
    game.startGame();
    return;
  }
  if (inRect(layout.endDay, x, y)) {
    game.endDayAction();
    return;
  }

  // Tool buttons.
  for (const tool of layout.tools) {
    if (inRect(tool, x, y)) {
      ui.tool = tool.id;
      game.audio.click();
      return;
    }
  }

  // Seed rows: pick the seed, or the + button to buy one more.
  for (const row of layout.seeds) {
    if (inRect(row.buy, x, y)) {
      const result = buySeed(world, row.id);
      if (result.ok) game.audio.coin();
      else { game.audio.error(); }
      ui.selectedCrop = row.id;
      ui.tool = 'plant';
      return;
    }
    if (inRect(row, x, y)) {
      ui.selectedCrop = row.id;
      ui.tool = 'plant';
      game.audio.click();
      return;
    }
  }

  // The garden beds: apply the current tool.
  const plotIndex = plotAt(game, x, y);
  if (plotIndex >= 0) {
    game.applyToolAt(plotIndex, ui.tool);
  }
}

// Apply one tool to one plot, with its sound and its splash of water.
export function applyToolToPlot(game, plotIndex, tool) {
  const { world, ui } = game;
  let result;
  if (tool === 'plant') result = plantPlot(world, plotIndex, ui.selectedCrop);
  else if (tool === 'water') result = waterPlot(world, plotIndex);
  else if (tool === 'harvest') result = harvestPlot(world, plotIndex);
  else result = clearWeed(world, plotIndex);
  if (!result.ok) {
    world.message = result.reason;
    game.audio.error();
    return result;
  }
  if (tool === 'plant') game.audio.plant();
  if (tool === 'water') {
    game.audio.water();
    ui.pourUntil = Date.now() + 450;
    const rect = game.layout.plots[plotIndex];
    ui.splashes.push({ x: rect.x + rect.w / 2, y: rect.y + 30, born: Date.now() });
  }
  if (tool === 'harvest') { game.audio.harvest(); game.audio.coin(); }
  if (tool === 'clear') game.audio.weed();
  return result;
}
