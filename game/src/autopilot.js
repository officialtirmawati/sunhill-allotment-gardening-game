// The deterministic autopilot behind ?shot=play, ?shot=harvest and ?shot=end.
// It plays the real rules forward from a fresh world — plant the season star,
// water every dry bed, pull weeds, harvest ripe crops, end the day — so each
// screenshot is a genuine moment of the game, never a staged picture.

import { CROPS, cropById } from './crops.js';
import { seasonName } from './world.js';
import { computeLayout } from './render.js';

export function createAutopilot(mode) {
  return {
    mode,
    ticks: 0,
    holdTicks: 0,
    done: false,

    // Plant a mix, not a monoculture: the crop with the fewest beds planted
    // so far wins, with the season star breaking ties — the garden should
    // show strawberries, tomatoes, sunflowers, corn and pumpkins together.
    pickCropToPlant(world) {
      const owned = CROPS.filter((crop) => (world.seeds[crop.id] ?? 0) > 0);
      if (owned.length > 0) {
        const planted = {};
        for (const plot of world.plots) {
          if (plot.crop) planted[plot.crop] = (planted[plot.crop] ?? 0) + 1;
        }
        const season = seasonName(world);
        owned.sort((a, b) => {
          const countA = planted[a.id] ?? 0;
          const countB = planted[b.id] ?? 0;
          if (countA !== countB) return countA - countB;
          const starA = a.season === season ? 0 : 1;
          const starB = b.season === season ? 0 : 1;
          if (starA !== starB) return starA - starB;
          return a.seedCost - b.seedCost;
        });
        return owned[0].id;
      }
      const cheapest = ['carrot', 'strawberry', 'tomato', 'sunflower', 'corn', 'pumpkin']
        .find((id) => world.coins >= Math.ceil(cropById(id).seedCost * (1 + 0.15 * world.seasonIndex)));
      return cheapest ?? null;
    },

    // Hold a pretty scene for the camera: watering can in hand over a bed.
    holdScene(game) {
      const { world, ui } = game;
      const layout = computeLayout(game);
      ui.tool = 'water';
      const dryPlot = world.plots.findIndex((plot) => plot.crop && !plot.watered);
      const anyCrop = world.plots.findIndex((plot) => plot.crop);
      const index = dryPlot >= 0 ? dryPlot : (anyCrop >= 0 ? anyCrop : 0);
      const rect = layout.plots[index];
      ui.mouse = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, inside: true };
      ui.hoverPlot = index;
      if (this.holdTicks % 3 === 0 && world.plots[index].crop && !world.plots[index].watered) {
        game.applyToolAt(index, 'water');
      }
      this.holdTicks += 1;
      if (this.holdTicks >= 8) this.done = true;
    },

    step(game) {
      const { world, ui } = game;
      if (this.done) return;
      this.ticks += 1;
      if (ui.screen === 'title') {
        game.startGame();
        return;
      }
      if (ui.screen === 'season') {
        if (this.mode === 'end') { this.done = true; return; }
        game.nextSeason();
        return;
      }
      if (ui.screen === 'over') {
        this.done = true;
        return;
      }
      if (ui.screen !== 'play') return;

      if (this.mode === 'play' && world.day >= 5) { this.holdScene(game); return; }
      if (this.mode === 'harvest' && world.day >= 7) { this.holdScene(game); return; }

      // 1. Harvest anything ripe.
      for (let i = 0; i < world.plots.length; i++) {
        const plot = world.plots[i];
        if (plot.crop) {
          const crop = cropById(plot.crop);
          if (plot.growth >= crop.days) {
            game.applyToolAt(i, 'harvest');
            return;
          }
        }
      }
      // 2. Pull weeds.
      for (let i = 0; i < world.plots.length; i++) {
        if (world.plots[i].weed) {
          game.applyToolAt(i, 'clear');
          return;
        }
      }
      // 3. Plant the empty beds.
      for (let i = 0; i < world.plots.length; i++) {
        if (!world.plots[i].crop) {
          const pick = this.pickCropToPlant(world);
          if (pick) {
            if ((world.seeds[pick] ?? 0) <= 0) game.buySeed(pick);
            game.selectCrop(pick);
            game.applyToolAt(i, 'plant');
          }
          return;
        }
      }
      // 4. Water every dry bed.
      for (let i = 0; i < world.plots.length; i++) {
        const plot = world.plots[i];
        if (plot.crop && !plot.watered) {
          ui.tool = 'water';
          const rect = computeLayout(game).plots[i];
          ui.mouse = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, inside: true };
          ui.hoverPlot = i;
          game.applyToolAt(i, 'water');
          return;
        }
      }
      // 5. Everything is planted and watered: end the day.
      game.endDayAction();
    },
  };
}
