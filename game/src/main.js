// Sunhill Allotment — bootstrap, game loop and screen flow.
// Opens on the title screen over a demo garden; ?shot=start|play|harvest|end
// with &seed=N drives the deterministic autopilot for screenshots.

import { createWorld, demoGarden, endDay, finalScore, startNextSeason } from './world.js';
import { drawGame, computeLayout, VIEW_W, VIEW_H } from './render.js';
import { attachInput, applyToolToPlot } from './input.js';
import { GardenAudio } from './audio.js';
import { createAutopilot } from './autopilot.js';
import { buySeed } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed') || '1');
const seed = Number.isFinite(seedParam) && seedParam > 0 ? Math.floor(seedParam) : 1;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function loadBest() {
  try {
    return Number(window.localStorage.getItem('sunhill-best') || '0') || 0;
  } catch (err) {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem('sunhill-best', String(value));
  } catch (err) {
    // Best score is a nicety; a browser that blocks storage still plays fine.
  }
}

const game = {
  world: createWorld(seed),
  ui: {
    screen: 'title',
    tool: 'plant',
    selectedCrop: 'strawberry',
    mouse: { x: VIEW_W / 2, y: VIEW_H / 2, inside: false },
    hoverPlot: -1,
    splashes: [],
    pourUntil: 0,
  },
  audio: new GardenAudio(),
  best: loadBest(),
  layout: null,
  seedBase: seed,
};

game.layout = computeLayout(game);
demoGarden(game.world);

// A handle for play-testing in the browser console; the game itself never reads it.
window.__game = game;

game.startGame = function startGame() {
  const freshSeed = shot ? seed : (Date.now() % 2147483647);
  game.world = createWorld(freshSeed);
  game.ui.screen = 'play';
  game.ui.tool = 'plant';
  game.ui.selectedCrop = 'strawberry';
  game.ui.splashes = [];
  game.audio.ensure();
  game.audio.startMusic();
  game.world.message = 'A new year begins! Plant your first seeds.';
};

game.nextSeason = function nextSeason() {
  if (game.world.seasonIndex >= 3) {
    game.world.over = true;
    game.ui.screen = 'over';
    game.audio.chime();
    if (finalScore(game.world) > game.best) {
      game.best = finalScore(game.world);
      saveBest(game.best);
    }
    return;
  }
  startNextSeason(game.world);
  game.ui.screen = 'play';
  game.audio.chime();
};

game.endDayAction = function endDayAction() {
  endDay(game.world);
  game.audio.chime();
  if (game.world.seasonDone) {
    game.ui.screen = 'season';
    game.audio.stopMusic();
  }
};

game.applyToolAt = function applyToolAt(plotIndex, tool) {
  return applyToolToPlot(game, plotIndex, tool);
};

game.selectCrop = function selectCrop(cropId) {
  game.ui.selectedCrop = cropId;
  game.ui.tool = 'plant';
};

game.buySeed = function buySeedAction(cropId) {
  const result = buySeed(game.world, cropId);
  if (result.ok) game.audio.coin();
  else game.audio.error();
  return result;
};

attachInput(game, canvas);

// Screenshot mode: the autopilot plays the real game and raises the flag
// when the requested scene is on screen.
let autopilot = null;
if (shot === 'play' || shot === 'harvest' || shot === 'end') {
  autopilot = createAutopilot(shot);
  setInterval(() => {
    autopilot.step(game);
    if (autopilot.done) window.__shotReady = true;
  }, 140);
} else if (shot === 'start') {
  setTimeout(() => { window.__shotReady = true; }, 700);
}

function frame() {
  const now = Date.now();
  game.ui.splashes = game.ui.splashes.filter((splash) => now - splash.born < 600);
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
