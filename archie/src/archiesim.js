// Archie draw decision by simulation with the real cards: for every way to discard, play out the
// remaining draws against modelled opponents and measure the average share of the pot.
import { shuffledDeck } from './cards.js';
import { bucketArchie, baselineDrawArchie, keepFor, evalBoth, qualHigh, splitPot } from './archie.js';

// simple future-draw policy (the hand-written AI's rule)
export function futureDiscardArchie(hand, drawsLeft) {
  const code = baselineDrawArchie(bucketArchie(hand, drawsLeft));
  if (code === 'P') return [];
  const keep = keepFor(hand, code) || keepFor(hand, 'L');
  return hand.filter((c) => !keep.includes(c));
}
function playOut(hand, drawsLeft, deck, pos) {
  let h = hand;
  for (let d = drawsLeft; d >= 1; d--) {
    const dis = futureDiscardArchie(h, d);
    if (!dis.length) continue;
    h = h.filter((c) => !dis.includes(c)).concat(deck.slice(pos.i, pos.i + dis.length));
    pos.i += dis.length;
  }
  return h;
}
function sampleOpponent(deck, pos, drawsDone, oppLast) {
  for (let tries = 0; tries < 60; tries++) {
    const start = pos.i;
    let h = deck.slice(pos.i, pos.i + 5); pos.i += 5;
    let last = null;
    for (let d = 0; d < drawsDone; d++) {
      const dis = futureDiscardArchie(h, 3 - d);
      last = dis.length;
      if (dis.length) { h = h.filter((c) => !dis.includes(c)).concat(deck.slice(pos.i, pos.i + dis.length)); pos.i += dis.length; }
    }
    if (oppLast === null || drawsDone === 0 || last === oppLast || (oppLast >= 3 && last >= 3)) return h;
    pos.i = start + 1;
    if (pos.i + 30 > deck.length) return h;
  }
  return deck.slice(0, 5);
}

export function analyzeDrawArchie(hand, drawsLeft, { oppLast = null, dead = [], sims = 800, rng, nOpp = 1 }) {
  const options = [];
  const exclude = new Set(hand.concat(dead));
  const drawsDone = 3 - drawsLeft;
  for (let mask = 0; mask < 32; mask++) {
    const discard = hand.filter((_, i) => mask & (1 << i));
    const keep = hand.filter((_, i) => !(mask & (1 << i)));
    let share = 0;
    const made = { a: 0, b: 0, c: 0, d: 0 };
    for (let s = 0; s < sims; s++) {
      const deck = shuffledDeck(rng, exclude);
      const pos = { i: 0 };
      const opps = [];
      for (let m = 0; m < nOpp; m++) opps.push(sampleOpponent(deck, pos, drawsDone, m === 0 ? oppLast : null));
      let h = keep.concat(deck.slice(pos.i, pos.i + discard.length)); pos.i += discard.length;
      h = playOut(h, drawsLeft - 1, deck, pos);
      const finals = [h, ...opps.map((o) => playOut(o, drawsLeft, deck, pos))];
      const sp = splitPot(finals);
      share += sp.share[0];
      const e = evalBoth(h);
      const lo = e.lo !== Infinity, hi = qualHigh(e.hi);
      if (lo) made.a++;
      if (hi) made.b++;
      if (lo && hi) made.c++;
      if (sp.share[0] > 0.999) made.d++;
    }
    const pct = (x) => Math.round((x / sims) * 1000) / 10;
    options.push({ discard, keep, k: discard.length, equity: pct(share), made: { a: pct(made.a), b: pct(made.b), c: pct(made.c), d: pct(made.d) } });
  }
  options.sort((x, y) => y.equity - x.equity);
  return { options, labels: ['ロー資格', 'ハイ資格', '両方の資格', 'スクープ'] };
}
