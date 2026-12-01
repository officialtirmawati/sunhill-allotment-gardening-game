// The garden's state and rules: plots, seeds, coins, days, seasons, weather,
// weeds, and the end-of-day growth step. No drawing here, only the rules.

import { makeRng } from './random.js';
import { CROPS, cropById } from './crops.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const DAYS_PER_SEASON = 10;
export const PLOT_COUNT = 12;
export const SEASON_GOAL = 10;

export function seasonName(world) {
  return SEASONS[world.seasonIndex];
}

export function createWorld(seed) {
  return {
    seed,
    rng: makeRng(seed),
    seasonIndex: 0,
    day: 1,
    dayCount: 0,
    coins: 24,
    score: 0,
    earned: 0,
    totalHarvest: 0,
    seasonHarvest: 0,
    seasonEarned: 0,
    seeds: { strawberry: 3, carrot: 3, tomato: 2, sunflower: 2, corn: 1, pumpkin: 1 },
    harvested: { strawberry: 0, carrot: 0, tomato: 0, sunflower: 0, corn: 0, pumpkin: 0 },
    plots: Array.from({ length: PLOT_COUNT }, () => ({
      crop: null,
      growth: 0,
      watered: false,
      weed: false,
      dryDays: 0,
    })),
    weather: 'Sunny',
    message: 'Welcome to Sunhill Allotment! Plant a seed, water it daily, harvest when ripe.',
    over: false,
    seasonDone: false,
  };
}

// A fixed, lush garden shown behind the title screen, so the first thing a
// player sees is beds full of crops at every stage of growth.
export function demoGarden(world) {
  const plan = [
    ['strawberry', 1], ['carrot', 2], ['tomato', 2], ['sunflower', 1],
    ['corn', 3], ['pumpkin', 0], ['strawberry', 2], ['carrot', 1],
    ['tomato', 3], ['sunflower', 2], ['corn', 1], null,
  ];
  plan.forEach((entry, i) => {
    const plot = world.plots[i];
    if (!entry) {
      plot.weed = true;
      return;
    }
    const [crop, growth] = entry;
    plot.crop = crop;
    plot.growth = growth;
    plot.watered = i % 2 === 0;
  });
  world.message = 'Sunhill Allotment — plant, water, harvest, and sell through four seasons.';
}

export function seedPrice(world, crop) {
  return Math.ceil(crop.seedCost * (1 + 0.15 * world.seasonIndex));
}

export function sellPrice(world, crop) {
  return crop.season === seasonName(world) ? crop.sell * 2 : crop.sell;
}

export function plantPlot(world, plotIndex, cropId) {
  const plot = world.plots[plotIndex];
  const crop = cropById(cropId);
  if (!crop) return { ok: false, reason: 'Pick a seed first.' };
  if (plot.crop) return { ok: false, reason: 'Something is already growing here.' };
  if (plot.weed) return { ok: false, reason: 'Clear the weed first.' };
  if ((world.seeds[cropId] ?? 0) <= 0) return { ok: false, reason: `No ${crop.name} seeds left — buy more.` };
  world.seeds[cropId] -= 1;
  plot.crop = cropId;
  plot.growth = 0;
  plot.watered = false;
  plot.dryDays = 0;
  world.message = `Planted a ${crop.name} seed. Water it every day so it grows!`;
  return { ok: true };
}

export function waterPlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot.crop) return { ok: false, reason: 'Nothing planted here to water.' };
  if (plot.watered) return { ok: false, reason: 'This plot is already watered today.' };
  plot.watered = true;
  plot.dryDays = 0;
  world.message = 'Splish splash — watered!';
  return { ok: true };
}

export function harvestPlot(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot.crop) return { ok: false, reason: 'Nothing planted here yet.' };
  const crop = cropById(plot.crop);
  if (plot.growth < crop.days) return { ok: false, reason: `The ${crop.name.toLowerCase()} is not ripe yet.` };
  const price = sellPrice(world, crop);
  const starred = crop.season === seasonName(world);
  world.coins += price;
  world.earned += price;
  world.score += price + 5;
  world.totalHarvest += 1;
  world.seasonHarvest += 1;
  world.seasonEarned += price;
  world.harvested[crop.id] += 1;
  plot.crop = null;
  plot.growth = 0;
  plot.watered = false;
  plot.dryDays = 0;
  world.message = starred
    ? `Harvested a ${crop.name} for ${price} coins — season star, double pay!`
    : `Harvested a ${crop.name} for ${price} coins.`;
  return { ok: true, coins: price };
}

export function clearWeed(world, plotIndex) {
  const plot = world.plots[plotIndex];
  if (!plot.weed) return { ok: false, reason: 'No weeds here.' };
  plot.weed = false;
  world.message = 'Weed pulled. The bed is clear again.';
  return { ok: true };
}

export function buySeed(world, cropId) {
  const crop = cropById(cropId);
  if (!crop) return { ok: false, reason: 'Pick a seed first.' };
  const price = seedPrice(world, crop);
  if (world.coins < price) return { ok: false, reason: `Need ${price} coins for a ${crop.name} seed.` };
  world.coins -= price;
  world.seeds[cropId] = (world.seeds[cropId] ?? 0) + 1;
  world.message = `Bought a ${crop.name} seed for ${price} coins.`;
  return { ok: true };
}

// End the day: watered crops grow (slowly in winter), thirsty crops wilt,
// the weather rolls for tomorrow, and weeds may sprout. Harder every season.
export function endDay(world) {
  const events = [];
  const winter = seasonName(world) === 'Winter';
  for (const plot of world.plots) {
    if (!plot.crop) {
      plot.watered = false;
      continue;
    }
    if (plot.weed) {
      plot.watered = false;
      continue;
    }
    if (plot.watered) {
      const crop = cropById(plot.crop);
      if (plot.growth < crop.days) plot.growth += winter ? 0.5 : 1;
      plot.dryDays = 0;
    } else {
      plot.dryDays += 1;
      if (plot.dryDays >= 3) {
        plot.growth = Math.max(0, plot.growth - 1);
        plot.dryDays = 0;
        events.push('A thirsty crop wilted a little.');
      }
    }
    plot.watered = false;
  }
  const roll = world.rng.next();
  if (roll < 0.16) {
    world.weather = 'Rainy';
    for (const plot of world.plots) if (plot.crop) plot.watered = true;
    events.push('Rain watered every crop!');
  } else if (world.seasonIndex === 1 && roll < 0.3) {
    world.weather = 'Heatwave';
    events.push('A heatwave! Crops dry out fast today.');
  } else {
    world.weather = 'Sunny';
  }
  const weedChance = 0.14 + 0.04 * world.seasonIndex;
  for (const plot of world.plots) {
    if (!plot.weed && world.rng.next() < weedChance) {
      plot.weed = true;
      events.push('A weed sprouted in a bed!');
    }
  }
  world.day += 1;
  world.dayCount += 1;
  if (world.day > DAYS_PER_SEASON) world.seasonDone = true;
  world.message = events.length > 0
    ? events[events.length - 1]
    : `Day ${Math.min(world.day, DAYS_PER_SEASON)} of ${seasonName(world)} — ${world.weather.toLowerCase()} skies.`;
  return events;
}

// Move on to the next season. The seed merchant gifts two seeds of the new
// season's star crop. After Winter the garden year is over.
export function startNextSeason(world) {
  if (world.seasonIndex >= SEASONS.length - 1) {
    world.over = true;
    world.seasonDone = false;
    return;
  }
  world.seasonIndex += 1;
  world.day = 1;
  world.seasonDone = false;
  world.seasonHarvest = 0;
  world.seasonEarned = 0;
  const star = CROPS.find((crop) => crop.season === seasonName(world));
  if (star) {
    world.seeds[star.id] = (world.seeds[star.id] ?? 0) + 2;
    world.message = `${seasonName(world)} begins! The merchant gifts you 2 ${star.name} seeds — the season star.`;
  }
}

export function finalScore(world) {
  return world.score;
}
