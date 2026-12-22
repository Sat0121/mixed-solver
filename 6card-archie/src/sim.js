// Single-draw simulation with the real cards (spot screen): for the most promising ways to discard,
// draw once and compare with modelled opponents who each draw once with the hand-written plan
// (the draw count whose kept cards are worth the most). An opponent who already drew k cards is
// sampled from hands this plan would draw k from, and does not draw again.
// Result per option: the average share of the pot (1 = all of it) and how often each half is made.
import { shuffledDeck } from './cards.js';
import { plan, highValue, highQualifies, lowValue } from './archie.js';

function bestPlan(hand) {
  const pl = plan(hand);
  let b = pl[0];
  for (const x of pl) if (x.s > b.s + 1e-12) b = x;
  return b;
}
const kOf = (k) => (k >= 3 ? 3 : k);

// share of the pot for each final hand (same rules as the game: 99+ high, 8-or-better low)
export function potShares(hands) {
  const hv = hands.map(highValue), lv = hands.map(lowValue);
  const qHi = hv.map(highQualifies), anyHi = qHi.some(Boolean), anyLo = lv.some((x) => x >= 0);
  const out = new Array(hands.length).fill(0);
  const give = (amt, pool, val, better) => {
    let b = null, ws = [];
    pool.forEach((q) => { const v = val[q]; if (b === null || better(v, b)) { b = v; ws = [q]; } else if (v === b) ws.push(q); });
    ws.forEach((q) => { out[q] += amt / ws.length; });
  };
  const all = hands.map((_, i) => i);
  const hiPool = anyHi ? all.filter((i) => qHi[i]) : all;
  const loPool = all.filter((i) => lv[i] >= 0);
  if (anyHi && anyLo) { give(0.5, hiPool, hv, (a, b) => a > b); give(0.5, loPool, lv, (a, b) => a < b); }
  else if (anyLo) give(1, loPool, lv, (a, b) => a < b);
  else give(1, hiPool, hv, (a, b) => a > b);
  return out;
}

export function analyzeDraw(hand, { oppDrew = null, nOpp = 1, sims = 600, rng }) {
  // candidates: the best keep for every draw count, then the other high-scoring keeps
  const pl = plan(hand);
  const seen = new Set();
  const cands = [];
  const add = (keep) => { const id = keep.slice().sort((a, b) => a - b).join(','); if (!seen.has(id)) { seen.add(id); cands.push(keep); } };
  pl.forEach((x) => add(x.keep));
  const exclude = new Set(hand);
  const options = [];
  for (const keep of cands) {
    const discard = hand.filter((c) => !keep.includes(c));
    let share = 0, scoop = 0, lo = 0, hi = 0;
    for (let s = 0; s < sims; s++) {
      const deck = shuffledDeck(rng, exclude);
      let i = 0;
      const finals = [];
      for (let m = 0; m < nOpp; m++) {
        let h = null, dis = null;
        for (let tries = 0; tries < 300; tries++) {
          const cand = deck.slice(i, i + 6);
          const b = bestPlan(cand);
          if (m > 0 || oppDrew === null || kOf(b.k) === kOf(oppDrew)) { h = cand; dis = cand.filter((c) => !b.keep.includes(c)); break; }
          // reshuffle the part of the deck we use and try again
          for (let j = i; j < i + 6; j++) { const r = i + ((rng() * (deck.length - i)) | 0); const t = deck[j]; deck[j] = deck[r]; deck[r] = t; }
        }
        if (!h) { h = deck.slice(i, i + 6); dis = h.filter((c) => !bestPlan(h).keep.includes(c)); }
        i += 6;
        h = h.filter((c) => !dis.includes(c)).concat(deck.slice(i, i + dis.length)); i += dis.length;
        finals.push(h);
      }
      const mine = keep.concat(deck.slice(i, i + discard.length));
      const sh = potShares([mine, ...finals])[0];
      share += sh;
      if (sh > 0.999) scoop++;
      if (lowValue(mine) >= 0) lo++;
      if (highQualifies(highValue(mine))) hi++;
    }
    const pct = (x) => Math.round((x / sims) * 1000) / 10;
    options.push({ discard, k: discard.length, equity: pct(share), scoop: pct(scoop), lo: pct(lo), hi: pct(hi) });
  }
  options.sort((x, y) => y.equity - x.equity);
  return { options };
}
