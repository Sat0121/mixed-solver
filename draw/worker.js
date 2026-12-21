// Runs the draw simulation off the main thread.
import { makeRng } from './src/cards.js';
import { VARIANTS } from './src/variants.js';
import { analyzeDraw } from './src/drawsim.js';

self.onmessage = (e) => {
  const { game, hand, drawsLeft, oppLast, sims, seed, nOpp } = e.data;
  const r = analyzeDraw(VARIANTS[game], hand, drawsLeft, { oppLast, sims, nOpp: nOpp || 1, rng: makeRng(seed) });
  self.postMessage(r);
};
