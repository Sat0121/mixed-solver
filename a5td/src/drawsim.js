// Draw decision by simulation with the real cards: for every way to discard, play out the
// remaining draws and compare against a modelled opponent.
import { shuffledDeck } from './cards.js';
import { bestBadugi, naturalDraw } from './variants.js';

// Simple future-draw policy used inside the simulation (the same idea as the baseline AI):
// 2-7: stand pat on a made 9 or better (T or better on the last draw), else draw to the best cards.
// Badugi: stand pat on a T badugi or better (any badugi on the last draw), else draw to the best cards.
export function futureDiscard(V, hand, drawsLeft) {
  if (V.id === 'a5td') {
    const made = V.evaluate(hand) < 371293;
    const hi = Math.max(...hand.map((c) => ((c >> 2) + 1) % 13)) + 1;
    if (made && (hi <= 8 || (drawsLeft === 1 && hi <= 9))) return [];
  } else if (V.id === 'td27') {
    const v = V.evaluate(hand);
    const made = v < 371293;
    const hi = Math.max(...hand.map((c) => c >> 2)) + 2;
    if (made && (hi <= 9 || (drawsLeft === 1 && hi <= 10))) return [];
  } else {
    const { size, cards } = bestBadugi(hand);
    const hi = Math.max(...cards.map((c) => ((c >> 2) + 1) % 13)) + 1;
    if (size === 4 && (hi <= 10 || drawsLeft === 1)) return [];
  }
  const k = Math.max(1, naturalDraw(V, hand));
  const keep = V.bestKeep(hand, k) || [];
  return hand.filter((c) => !keep.includes(c));
}

function playOut(V, hand, drawsLeft, deck, pos) {
  let h = hand;
  for (let d = drawsLeft; d >= 1; d--) {
    const dis = futureDiscard(V, h, d);
    if (!dis.length) continue;
    h = h.filter((c) => !dis.includes(c)).concat(deck.slice(pos.i, pos.i + dis.length));
    pos.i += dis.length;
  }
  return h;
}

// Opponent: a random hand that, played with the simple policy, drew `oppLast` cards on its most
// recent draw (null = no condition). Returns its hand after the draws already made.
function sampleOpponent(V, deck, pos, drawsDone, oppLast) {
  for (let tries = 0; tries < 60; tries++) {
    const start = pos.i;
    let h = deck.slice(pos.i, pos.i + V.nCards); pos.i += V.nCards;
    let last = null;
    for (let d = 0; d < drawsDone; d++) {
      const dis = futureDiscard(V, h, 3 - d);
      last = dis.length;
      if (dis.length) { h = h.filter((c) => !dis.includes(c)).concat(deck.slice(pos.i, pos.i + dis.length)); pos.i += dis.length; }
    }
    if (oppLast === null || drawsDone === 0 || last === oppLast || (oppLast >= 3 && last >= 3)) return h;
    pos.i = start + 1; // shift and retry
    if (pos.i + 30 > deck.length) return h;
  }
  return deck.slice(0, V.nCards);
}

// hand: my cards; drawsLeft: draws still to come including this one (1..3);
// oppLast: opponent's most recent draw count (null if no draw yet or unknown); dead: known cards.
export function analyzeDraw(V, hand, drawsLeft, { oppLast = null, dead = [], sims = 1500, rng, nOpp = 1 }) {
  const n = hand.length;
  const options = [];
  const exclude = new Set(hand.concat(dead));
  const drawsDone = 3 - drawsLeft;
  for (let mask = 0; mask < 1 << n; mask++) {
    const discard = hand.filter((_, i) => mask & (1 << i));
    const keep = hand.filter((_, i) => !(mask & (1 << i)));
    let win = 0;
    const made = { a: 0, b: 0, c: 0, d: 0 };
    for (let s = 0; s < sims; s++) {
      const deck = shuffledDeck(rng, exclude);
      const pos = { i: 0 };
      // opponents: the first drew `oppLast` last time, the others are any hand still in
      const opps = [];
      for (let m = 0; m < nOpp; m++) opps.push(sampleOpponent(V, deck, pos, drawsDone, m === 0 ? oppLast : null));
      let h = keep.concat(deck.slice(pos.i, pos.i + discard.length)); pos.i += discard.length;
      h = playOut(V, h, drawsLeft - 1, deck, pos);
      const a = V.evaluate(h);
      let best = Infinity, ties = 0;
      for (const opp of opps) {
        const b = V.evaluate(playOut(V, opp, drawsLeft, deck, pos));
        if (b < best) { best = b; ties = 0; }
        if (b === best) ties++;
      }
      win += a < best ? 1 : a === best ? 1 / (ties + 1) : 0;
      if (V.id === 'a5td') {
        if (a < 371293) {
          const hi = Math.max(...h.map((c) => ((c >> 2) + 1) % 13)) + 1;
          if (hi <= 6) made.a++;
          if (hi <= 7) made.b++;
          if (hi <= 8) made.c++;
          if (hi <= 9) made.d++;
        }
      } else if (V.id === 'td27') {
        if (a < 371293) {
          const hi = Math.max(...h.map((c) => c >> 2)) + 2;
          if (hi <= 7) made.a++;
          if (hi <= 8) made.b++;
          if (hi <= 9) made.c++;
          if (hi <= 10) made.d++;
        }
      } else {
        const { size, cards } = bestBadugi(h);
        const hi = Math.max(...cards.map((c) => ((c >> 2) + 1) % 13)) + 1;
        if (size === 4) { made.d++; if (hi <= 10) made.c++; if (hi <= 8) made.b++; if (hi <= 6) made.a++; }
      }
    }
    const pct = (x) => Math.round((x / sims) * 1000) / 10;
    options.push({ discard, keep, k: discard.length, equity: pct(win), made: { a: pct(made.a), b: pct(made.b), c: pct(made.c), d: pct(made.d) } });
  }
  options.sort((x, y) => y.equity - x.equity);
  const labels = V.id === 'a5td' ? ['6以下', '7以下', '8以下', '9以下'] : V.id === 'td27' ? ['7以下', '8以下', '9以下', 'T以下'] : ['6以下のバドゥーギ', '8以下', 'T以下', 'バドゥーギ'];
  return { options, labels };
}
