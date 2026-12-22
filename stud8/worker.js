// Hi / low / scoop chances when the hand is dealt out to 7th street against random opponents.
import { makeRng, shuffledDeck } from './src/cards.js';
import { hiValue, loValue } from './src/hands.js';
self.onmessage = (ev) => {
  const { hand, nOpp, sims, seed } = ev.data;
  const rng = makeRng(seed);
  const used = new Set(hand);
  let hi = 0, lo = 0, scoop = 0, share = 0;
  for (let k = 0; k < sims; k++) {
    const d = shuffledDeck(rng, used);
    let i = 0;
    const me = hand.slice();
    while (me.length < 7) me.push(d[i++]);
    const opps = [];
    for (let o = 0; o < nOpp; o++) { const h = []; for (let j = 0; j < 7; j++) h.push(d[i++]); opps.push(h); }
    const mh = hiValue(me), ml = loValue(me);
    let bestH = mh, nh = 1, bestL = ml || Infinity, nl = ml ? 1 : 0, anyLow = !!ml;
    let iWinH = true, iWinL = !!ml;
    for (const h of opps) {
      const v = hiValue(h);
      if (v > bestH) { bestH = v; nh = 1; iWinH = false; } else if (v === bestH) { nh += iWinH ? 1 : 0; }
      const l = loValue(h);
      if (l) {
        anyLow = true;
        if (l < bestL) { bestL = l; nl = 1; iWinL = false; } else if (l === bestL && iWinL) nl++;
      }
    }
    const hiShare = iWinH ? 1 / nh : 0, loShare = iWinL ? 1 / nl : 0;
    const s = anyLow ? hiShare / 2 + loShare / 2 : hiShare;
    if (hiShare) hi += hiShare;
    if (loShare) lo += loShare;
    if (iWinH && nh === 1 && (!anyLow || (iWinL && nl === 1))) scoop++;
    share += s;
  }
  self.postMessage({ hi: hi / sims, lo: lo / sims, scoop: scoop / sims, share: share / sims, sims, nOpp });
};
