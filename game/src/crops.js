// The crops of Sunhill Allotment: what each one costs, how long it takes to
// ripen, what it sells for, and which season makes it the star crop (double pay).

export const CROPS = [
  { id: 'strawberry', name: 'Strawberry', days: 2, seedCost: 3, sell: 9, season: 'Spring', leaf: '#3d9b4f', stem: '#2f7d32', fruit: '#e03131' },
  { id: 'carrot', name: 'Carrot', days: 2, seedCost: 2, sell: 6, season: 'Spring', leaf: '#4caf50', stem: '#388e3c', fruit: '#ef6c00' },
  { id: 'tomato', name: 'Tomato', days: 3, seedCost: 4, sell: 12, season: 'Summer', leaf: '#2e9e4f', stem: '#2f7d32', fruit: '#d32f2f' },
  { id: 'sunflower', name: 'Sunflower', days: 3, seedCost: 4, sell: 11, season: 'Summer', leaf: '#43a047', stem: '#33691e', fruit: '#fdd835' },
  { id: 'corn', name: 'Corn', days: 4, seedCost: 5, sell: 16, season: 'Autumn', leaf: '#558b2f', stem: '#33691e', fruit: '#ffca28' },
  { id: 'pumpkin', name: 'Pumpkin', days: 4, seedCost: 6, sell: 20, season: 'Autumn', leaf: '#2e7d32', stem: '#1b5e20', fruit: '#fb8c00' },
];

export function cropById(id) {
  return CROPS.find((crop) => crop.id === id) ?? null;
}

export function cropIndex(id) {
  return CROPS.findIndex((crop) => crop.id === id);
}

// Growth stage 0..3 from how far along the crop is: 0 seed, 1 sprout,
// 2 growing, 3 ripe and ready to harvest.
export function growthStage(growth, crop) {
  if (growth <= 0) return 0;
  const progress = growth / crop.days;
  if (progress >= 1) return 3;
  if (progress >= 0.66) return 2;
  return 1;
}

// The crop that pays double this season — Winter has no star crop, so it
// pays normal prices for everything.
export function starCropForSeason(seasonName) {
  return CROPS.find((crop) => crop.season === seasonName) ?? null;
}
