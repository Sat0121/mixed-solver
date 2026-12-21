import { rankOf, suitOf, isJoker } from "../cards.js";
import { evalPartial, categoryOf, primaryRank } from "../evaluator.js";
const ROW_SIZES = [3, 5, 5];
function rowFeatures(cards, size, v, out) {
  const n = cards.length;
  const real = cards.filter((c) => !isJoker(c));
  const jokers = n - real.length;
  const counts = new Array(13).fill(0);
  const suits = [0, 0, 0, 0];
  for (const c of real) {
    counts[rankOf(c)]++;
    suits[suitOf(c)]++;
  }
  const mult = [0, 0, 0, 0, 0];
  for (const k of counts) if (k) mult[k]++;
  const cat = v < 0 ? -1 : categoryOf(v);
  const prim = v < 0 ? 0 : primaryRank(v) / 12;
  const ranks = real.map(rankOf).sort((a, b) => b - a);
  const distinct = [...new Set(ranks)];
  const span = distinct.length ? distinct[0] - distinct[distinct.length - 1] : 0;
  const maxSuit = Math.max(...suits);
  out.push(
    n / size,
    (size - n) / size,
    jokers,
    mult[2],
    mult[3],
    mult[4] ? 1 : 0,
    prim,
    ranks[0] !== void 0 ? ranks[0] / 12 : 0,
    ranks[1] !== void 0 ? ranks[1] / 12 : 0,
    cat >= 0 ? cat / 8 : 0
  );
  for (let k = 0; k <= 8; k++) out.push(cat === k ? 1 : 0);
  if (size === 5) {
    const flushLive = n > 0 && maxSuit + jokers === n ? 1 : 0;
    const straightLive = distinct.length === real.length && (span <= 4 || distinct[0] === 12 && (distinct[1] ?? 0) <= 3) ? 1 : 0;
    out.push(maxSuit / 5, flushLive, flushLive * n / 5, straightLive, straightLive * n / 5, distinct.length / 5);
  } else {
    const pairRank = cat === 1 ? primaryRank(v) : -1;
    out.push(pairRank >= 10 ? 1 : 0, pairRank >= 4 ? (pairRank - 3) / 9 : 0, cat === 3 ? 1 : 0, 0, 0, 0);
  }
}
const FEATURE_COUNT = 3 * (10 + 9 + 6) + 8 + 1;
function boardFeatures(b, deckJokers = 0) {
  const out = [];
  const rows = [b.top, b.middle, b.bottom];
  const val = rows.map((r) => evalPartial(r));
  rows.forEach((r, i) => rowFeatures(r, ROW_SIZES[i], val[i], out));
  const score = (v) => v < 0 ? -1 : categoryOf(v) * 13 + primaryRank(v);
  const [st, sm, sb] = val.map(score);
  const total = b.top.length + b.middle.length + b.bottom.length;
  out.push(
    (st - sm) / 40,
    st > sm && b.top.length > 0 ? 1 : 0,
    (sm - sb) / 40,
    sm > sb && b.middle.length > 0 ? 1 : 0,
    total / 13,
    (5 - b.bottom.length) / 5 * (st > sm ? 1 : 0),
    (5 - b.middle.length) / 5 * (st > sm ? 1 : 0),
    (5 - b.bottom.length) / 5 * (sm > sb ? 1 : 0),
    deckJokers / 2
  );
  return Float32Array.from(out);
}
export {
  FEATURE_COUNT,
  boardFeatures
};
