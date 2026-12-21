import { rankOf, suitOf, isJoker } from "./cards.js";
const HIGH_CARD = 0;
const ONE_PAIR = 1;
const TWO_PAIR = 2;
const TRIPS = 3;
const STRAIGHT = 4;
const FLUSH = 5;
const FULL_HOUSE = 6;
const QUADS = 7;
const STRAIGHT_FLUSH = 8;
const CATEGORY_NAMES_JA = [
  "\u30CF\u30A4\u30AB\u30FC\u30C9",
  "\u30EF\u30F3\u30DA\u30A2",
  "\u30C4\u30FC\u30DA\u30A2",
  "\u30B9\u30EA\u30FC\u30AB\u30FC\u30C9",
  "\u30B9\u30C8\u30EC\u30FC\u30C8",
  "\u30D5\u30E9\u30C3\u30B7\u30E5",
  "\u30D5\u30EB\u30CF\u30A6\u30B9",
  "\u30D5\u30A9\u30FC\u30AB\u30FC\u30C9",
  "\u30B9\u30C8\u30EC\u30FC\u30C8\u30D5\u30E9\u30C3\u30B7\u30E5"
];
const BASE = 13;
const CAT_MUL = BASE ** 5;
const categoryOf = (v) => Math.floor(v / CAT_MUL);
function encode(category, kickers) {
  let v = 0;
  for (let i = 0; i < 5; i++) v = v * BASE + (kickers[i] ?? 0);
  return category * CAT_MUL + v;
}
function groups(cards) {
  const counts = new Array(13).fill(0);
  for (const c of cards) counts[rankOf(c)]++;
  const g = [];
  for (let r = 12; r >= 0; r--) if (counts[r]) g.push([counts[r], r]);
  g.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return g;
}
function straightHigh(ranksDesc) {
  if (ranksDesc.length !== 5) return -1;
  if (ranksDesc[0] - ranksDesc[4] === 4) return ranksDesc[0];
  if (ranksDesc[0] === 12 && ranksDesc[1] === 3 && ranksDesc[4] === 0) return 3;
  return -1;
}
const hasJoker = (cards) => cards.some(isJoker);
function substituteCandidates(cards) {
  const used = new Set(cards);
  const counts = [0, 0, 0, 0];
  for (const c of cards) if (!isJoker(c)) counts[suitOf(c)]++;
  const fs = counts.indexOf(Math.max(...counts));
  const out = [];
  for (let r = 0; r < 13; r++) {
    if (cards.length === 5 && !used.has(r * 4 + fs)) out.push(r * 4 + fs);
    for (let s = 0; s < 4; s++) {
      if (cards.length === 5 && s === fs) continue;
      if (!used.has(r * 4 + s)) {
        out.push(r * 4 + s);
        break;
      }
    }
  }
  return out;
}
function bestSubstitution(cards, f, cap = Infinity) {
  const j = cards.findIndex(isJoker);
  const cs = [...cards];
  let best = -1;
  for (const c of substituteCandidates(cards)) {
    cs[j] = c;
    const v = f(cs);
    if (v <= cap && v > best) best = v;
  }
  return best;
}
function evalCapped(cards, cap) {
  if (!hasJoker(cards)) {
    const v = evalRow(cards);
    return v <= cap ? v : -1;
  }
  const j = cards.findIndex(isJoker);
  const cs = [...cards];
  let best = -1;
  for (const c of substituteCandidates(cards)) {
    cs[j] = c;
    const v = evalCapped(cs, cap);
    if (v > best) best = v;
  }
  return best;
}
function eval5(cards) {
  if (cards.length !== 5) throw new Error("eval5 \u306F5\u679A\u5C02\u7528\u3067\u3059");
  if (hasJoker(cards)) return bestSubstitution(cards, eval5);
  const g = groups(cards);
  const s0 = suitOf(cards[0]);
  const flush = cards.every((c) => suitOf(c) === s0);
  const distinct = g.map((x) => x[1]);
  const sh = straightHigh(distinct);
  if (sh >= 0 && flush) return encode(STRAIGHT_FLUSH, [sh]);
  if (g[0][0] === 4) return encode(QUADS, [g[0][1], g[1][1]]);
  if (g[0][0] === 3 && g[1][0] === 2) return encode(FULL_HOUSE, [g[0][1], g[1][1]]);
  if (flush) return encode(FLUSH, distinct);
  if (sh >= 0) return encode(STRAIGHT, [sh]);
  if (g[0][0] === 3) return encode(TRIPS, distinct);
  if (g[0][0] === 2 && g[1][0] === 2) return encode(TWO_PAIR, distinct);
  if (g[0][0] === 2) return encode(ONE_PAIR, distinct);
  return encode(HIGH_CARD, distinct);
}
function eval3(cards) {
  if (cards.length !== 3) throw new Error("eval3 \u306F3\u679A\u5C02\u7528\u3067\u3059");
  if (hasJoker(cards)) return bestSubstitution(cards, eval3);
  const g = groups(cards);
  const distinct = g.map((x) => x[1]);
  if (g[0][0] === 3) return encode(TRIPS, distinct);
  if (g[0][0] === 2) return encode(ONE_PAIR, distinct);
  return encode(HIGH_CARD, distinct);
}
function evalRow(cards) {
  return cards.length === 3 ? eval3(cards) : eval5(cards);
}
function evalPartial(cards) {
  if (cards.length === 0) return -1;
  if (cards.length === 5) return eval5(cards);
  if (hasJoker(cards)) return bestSubstitution(cards, evalPartial);
  const g = groups(cards);
  const distinct = g.map((x) => x[1]);
  if (g[0][0] === 4) return encode(QUADS, distinct);
  if (g[0][0] === 3 && g[1]?.[0] === 2) return encode(FULL_HOUSE, distinct);
  if (g[0][0] === 3) return encode(TRIPS, distinct);
  if (g[0][0] === 2 && g[1]?.[0] === 2) return encode(TWO_PAIR, distinct);
  if (g[0][0] === 2) return encode(ONE_PAIR, distinct);
  return encode(HIGH_CARD, distinct);
}
function describe(v) {
  const cat = categoryOf(v);
  if (cat === STRAIGHT_FLUSH && v % CAT_MUL === 12 * BASE ** 4) return "\u30ED\u30A4\u30E4\u30EB\u30D5\u30E9\u30C3\u30B7\u30E5";
  return CATEGORY_NAMES_JA[cat];
}
const primaryRank = (v) => Math.floor(v % CAT_MUL / BASE ** 4);
export {
  CATEGORY_NAMES_JA,
  FLUSH,
  FULL_HOUSE,
  HIGH_CARD,
  ONE_PAIR,
  QUADS,
  STRAIGHT,
  STRAIGHT_FLUSH,
  TRIPS,
  TWO_PAIR,
  categoryOf,
  describe,
  eval3,
  eval5,
  evalCapped,
  evalPartial,
  evalRow,
  primaryRank
};
