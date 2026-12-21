// Single-draw simulation with the real cards: for every way to discard, draw once and compare
// with modelled opponents who each draw once with a simple policy (pat on a made T or better,
// otherwise draw to the best cards). An opponent who already drew k cards is sampled from hands
// that this policy would draw k from, and does not draw again.
import { shuffledDeck } from './cards.js';
import { V } from './sd.js';
import { naturalDraw } from './variants.js';

function oppDiscard(hand) {
  const v = V.evaluate(hand);
  const hi = Math.max(...hand.map((c) => c >> 2)) + 2;
  if (v < 371293 && hi <= 10) return [];
  const k = Math.max(1, naturalDraw(V, hand));
  const keep = V.bestKeep(hand, k) || [];
  return hand.filter((c) => !keep.includes(c));
}
const kOf = (k) => (k >= 3 ? 3 : k);

export function analyzeSingleDraw(hand, { oppDrew = null, nOpp = 1, sims = 1500, rng }) {
  const options = [];
  const exclude = new Set(hand);
  for (let mask = 0; mask < 32; mask++) {
    const discard = hand.filter((_, i) => mask & (1 << i));
    const keep = hand.filter((_, i) => !(mask & (1 << i)));
    let win = 0;
    const made = { a: 0, b: 0, c: 0, d: 0 };
    for (let s = 0; s < sims; s++) {
      const deck = shuffledDeck(rng, exclude);
      let i = 0;
      const finals = [];
      for (let m = 0; m < nOpp; m++) {
        // draw 5 random cards from the rest of the deck until the hand fits the draw count seen
        let h = null;
        for (let tries = 0; tries < 400; tries++) {
          for (let j = 0; j < 5; j++) { const r = i + j + ((rng() * (deck.length - i - j)) | 0); const t = deck[i + j]; deck[i + j] = deck[r]; deck[r] = t; }
          const cand = deck.slice(i, i + 5);
          if (m > 0 || oppDrew === null || kOf(oppDiscard(cand).length) === kOf(oppDrew)) { h = cand; break; }
        }
        if (!h) h = deck.slice(i, i + 5);
        i += 5;
        const dis = oppDiscard(h);
        h = h.filter((c) => !dis.includes(c)).concat(deck.slice(i, i + dis.length)); i += dis.length;
        finals.push(V.evaluate(h));
      }
      const mine = keep.concat(deck.slice(i, i + discard.length));
      const a = V.evaluate(mine);
      let best = Infinity, ties = 0;
      for (const b of finals) { if (b < best) { best = b; ties = 0; } if (b === best) ties++; }
      win += a < best ? 1 : a === best ? 1 / (ties + 1) : 0;
      if (a < 371293) {
        const hi = Math.max(...mine.map((c) => c >> 2)) + 2;
        if (hi <= 7) made.a++; if (hi <= 8) made.b++; if (hi <= 9) made.c++; if (hi <= 10) made.d++;
      }
    }
    const pct = (x) => Math.round((x / sims) * 1000) / 10;
    options.push({ discard, k: discard.length, equity: pct(win), made: { a: pct(made.a), b: pct(made.b), c: pct(made.c), d: pct(made.d) } });
  }
  options.sort((x, y) => y.equity - x.equity);
  return { options, labels: ['7以下', '8以下', '9以下', 'T以下'] };
}
