// Heads-up fixed-limit triple draw game engine (shared by training, CLI and the app).
// Player 0 = button / small blind, player 1 = big blind.
import { shuffledDeck } from './cards.js';
import { drawChoices } from './variants.js';

export const RULES = { sb: 0.5, bb: 1, small: 1, big: 2, cap: 4 };

export function newHand(variant, rng, opts = {}) {
  const deck = opts.deck || shuffledDeck(rng);
  const n = variant.nCards;
  const hands = [deck.slice(0, n), deck.slice(n, 2 * n)];
  return {
    v: variant, deck, dp: 2 * n, hands,
    street: 0, phase: 'bet', toAct: 0,
    invested: [RULES.sb, RULES.bb], contrib: [RULES.sb, RULES.bb], bets: 1, hist: '',
    roundAggr: -1, prevAggr: -1, prevBets: 0,
    draws: [[], []], drawnThis: [-1, -1],
    done: false, result: null, bk: [null, null, null, null], log: []
  };
}

const betSize = (street) => (street < 2 ? RULES.small : RULES.big);
const drawsLeftAtBet = (s) => 3 - s;

export function legal(st) {
  if (st.done) return [];
  if (st.phase === 'draw') return drawChoices(st.v, st.hands[st.toAct]).map((d) => d.k);
  const p = st.toAct, o = 1 - p;
  const facing = st.contrib[o] > st.contrib[p];
  if (facing) return st.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c'];
  return st.bets < RULES.cap ? ['k', 'b'] : ['k'];
}

function clone(st) {
  return {
    ...st,
    hands: [st.hands[0], st.hands[1]],
    invested: st.invested.slice(), contrib: st.contrib.slice(),
    draws: [st.draws[0], st.draws[1]], drawnThis: st.drawnThis.slice(),
    bk: st.bk.slice(), log: st.log
  };
}

function endRound(st) {
  st.prevAggr = st.roundAggr;
  st.prevBets = st.bets;
  if (st.street === 3) return showdown(st);
  st.phase = 'draw';
  st.bk = [null, null, null, null];
  st.toAct = 1; // big blind draws first
  st.drawnThis = [-1, -1];
}

function showdown(st) {
  const v0 = st.v.evaluate(st.hands[0]), v1 = st.v.evaluate(st.hands[1]);
  st.done = true;
  const w = v0 < v1 ? 0 : v1 < v0 ? 1 : -1;
  st.result = { winner: w, showdown: true, net0: w === 0 ? st.invested[1] : w === 1 ? -st.invested[0] : 0 };
}

// apply(st, action, {log}) returns a new state. Actions: 'f','k','c','b','r' or a draw count (number),
// or for the app a draw given as an explicit array of cards to discard.
export function apply(st, a, opts = {}) {
  const s = clone(st);
  const p = s.toAct, o = 1 - p;
  if (opts.log) s.log = st.log.concat([{ p, street: s.street, phase: s.phase, a: Array.isArray(a) ? a.length : a }]);
  if (s.phase === 'draw') {
    let discard;
    if (Array.isArray(a)) discard = a;
    else {
      const keep = s.v.bestKeep(s.hands[p], a);
      discard = s.hands[p].filter((c) => !keep.includes(c));
    }
    const k = discard.length;
    const newCards = s.deck.slice(s.dp, s.dp + k);
    s.dp += k;
    s.hands[p] = s.hands[p].filter((c) => !discard.includes(c)).concat(newCards);
    s.draws[p] = s.draws[p].concat([k]);
    s.drawnThis[p] = k;
    s.bk[p] = null; s.bk[p + 2] = null;
    if (p === 1) { s.toAct = 0; }
    else {
      s.street++;
      s.phase = 'bet'; s.toAct = 1;
      s.bk = [null, null, null, null];
      s.contrib = [0, 0]; s.bets = 0; s.hist = ''; s.roundAggr = -1;
    }
    return s;
  }
  const size = betSize(s.street);
  const prevHist = s.hist;
  s.hist += a;
  if (a === 'f') {
    s.done = true;
    s.result = { winner: o, showdown: false, net0: o === 0 ? s.invested[1] : -s.invested[0] };
    return s;
  }
  if (a === 'k') {
    if (prevHist.length > 0) endRound(s); else s.toAct = o;
    return s;
  }
  if (a === 'c') {
    const add = s.contrib[o] - s.contrib[p];
    s.contrib[p] += add; s.invested[p] += add;
    if (s.street === 0 && prevHist === '') s.toAct = o; // limp: big blind gets the option
    else endRound(s);
    return s;
  }
  // 'b' or 'r'
  s.bets++;
  const target = s.bets * size;
  const add = target - s.contrib[p];
  s.contrib[p] = target; s.invested[p] += add;
  s.roundAggr = p;
  s.toAct = o;
  return s;
}

// ------------------------------------------------------------ information sets
const cap3 = (k) => (k === undefined || k < 0 ? '-' : k >= 3 ? '3' : String(k));

export function bucketOf(st, p, ver = 1) {
  const i = p + 2 * (ver - 1);
  if (st.bk[i] === null || st.bk[i] === undefined) {
    const dl = st.phase === 'draw' ? 3 - st.street : drawsLeftAtBet(st.street);
    st.bk[i] = st.phase === 'draw' ? st.v.drawBucket(st.hands[p], dl, ver) : st.v.bucket(st.hands[p], dl, ver);
  }
  return st.bk[i];
}

// ver 1: the first abstraction. ver 2: finer hand classes, and betting keys also know how many
// bets went in during the previous round.
export function infoKey(st, ver = 1) {
  const p = st.toAct, o = 1 - p;
  const ag = st.prevAggr === -1 ? 'n' : st.prevAggr === p ? 'm' : 'o';
  const od = st.draws[o];
  const pb = st.prevBets >= 2 ? '2' : String(st.prevBets);
  if (st.phase === 'draw') {
    const oThis = st.drawnThis[o] >= 0 ? cap3(st.drawnThis[o]) : '-';
    const oPrev = cap3(od[st.street - 1]);
    return `d${st.street + 1}|${bucketOf(st, p, ver)}|${oThis}${oPrev}|${ag}${pb}|${p}`;
  }
  const last = cap3(od[st.street - 1]), prev = cap3(od[st.street - 2]);
  return `b${st.street}|${bucketOf(st, p, ver)}|${last}${prev}|${ver === 2 ? ag + (st.street === 0 ? '' : pb) : ag}|${p}|${st.hist}`;
}
