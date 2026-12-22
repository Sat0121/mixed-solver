// Runs the draw simulation off the main thread.
import { makeRng } from './src/cards.js';
import { analyzeDrawArchie } from './src/archiesim.js';

self.onmessage = (e) => {
  const { hand, drawsLeft, oppLast, sims, seed, nOpp } = e.data;
  const r = analyzeDrawArchie(hand, drawsLeft, { oppLast, sims, nOpp: nOpp || 1, rng: makeRng(seed) });
  self.postMessage(r);
};
