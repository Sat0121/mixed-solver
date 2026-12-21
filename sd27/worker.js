// Runs the single-draw simulation off the main thread.
import { makeRng } from './src/cards.js';
import { analyzeSingleDraw } from './src/sdsim.js';

self.onmessage = (e) => {
  const { hand, oppDrew, sims, seed, nOpp } = e.data;
  self.postMessage(analyzeSingleDraw(hand, { oppDrew, nOpp: nOpp || 1, sims, rng: makeRng(seed) }));
};
