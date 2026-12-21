import { rankOf, suitOf, isJoker } from "../cards.js";
import { evalPartial, categoryOf, primaryRank, ONE_PAIR, TRIPS } from "../evaluator.js";
const CAT_WEIGHT = [0, 1, 2.5, 4, 5, 6, 8, 11, 14];
function drawBonus(all) {
  if (all.length < 2 || all.length >= 5) return 0;
  const cards = all.filter((c) => !isJoker(c));
  if (cards.length === 0) return 0.5 * all.length;
  let bonus = 0;
  const s0 = suitOf(cards[0]);
  if (cards.every((c) => suitOf(c) === s0)) bonus += 0.45 * cards.length;
  const ranks = [...new Set(cards.map(rankOf))].sort((a, b) => a - b);
  if (ranks.length === cards.length) {
    const span = ranks[ranks.length - 1] - ranks[0];
    const wheelSpan = ranks.includes(12) ? Math.max(...ranks.filter((r) => r !== 12), 0) + 1 : 99;
    if (span <= 4 || wheelSpan <= 4) bonus += 0.3 * cards.length;
  }
  return bonus;
}
function rowStrength(cards) {
  const v = evalPartial(cards);
  if (v < 0) return 0;
  const cat = categoryOf(v);
  return CAT_WEIGHT[cat] + primaryRank(v) / 13 + drawBonus(cards);
}
function orderRisk(upper, lower, lowerSize) {
  if (upper.length === 0) return 0;
  const vu = evalPartial(upper);
  const vl = evalPartial(lower);
  const cu = categoryOf(vu), cl = vl < 0 ? -1 : categoryOf(vl);
  const open = (lowerSize - lower.length) / lowerSize;
  if (cu > cl || cu === cl && cu >= ONE_PAIR && primaryRank(vu) > primaryRank(vl)) {
    const gap = cu - Math.max(cl, 0) + 1;
    return 4 * gap * (1 - 0.75 * open);
  }
  if (cu === 0 && cl <= 0 && lower.length > 0 && primaryRank(vu) > primaryRank(vl)) return 0.8 * (1 - 0.6 * open);
  return 0;
}
function topValue(cards) {
  const v = evalPartial(cards);
  if (v < 0) return 0;
  const cat = categoryOf(v), r = primaryRank(v);
  if (cat === TRIPS) return 14 + r;
  if (cat === ONE_PAIR) return (r >= 4 ? r - 3 : 0.3) + (r >= 10 ? 5 : 0);
  return 0;
}
function heuristicScore(b) {
  return rowStrength(b.bottom) * 1 + rowStrength(b.middle) * 0.85 + topValue(b.top) - orderRisk(b.top, b.middle, 5) * 1.3 - orderRisk(b.middle, b.bottom, 5) * 1.1;
}
export {
  heuristicScore
};
