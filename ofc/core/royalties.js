import {
  evalRow,
  evalCapped,
  categoryOf,
  primaryRank,
  ONE_PAIR,
  TRIPS,
  STRAIGHT,
  FLUSH,
  FULL_HOUSE,
  QUADS,
  STRAIGHT_FLUSH
} from "./evaluator.js";
const RANK_Q = 10, RANK_K = 11, RANK_A = 12, RANK_6 = 4;
function royaltyTopValue(v) {
  const cat = categoryOf(v);
  const r = primaryRank(v);
  if (cat === TRIPS) return 10 + r;
  if (cat === ONE_PAIR && r >= RANK_6) return r - 3;
  return 0;
}
function royaltyMiddleValue(v) {
  switch (categoryOf(v)) {
    case TRIPS:
      return 2;
    case STRAIGHT:
      return 4;
    case FLUSH:
      return 8;
    case FULL_HOUSE:
      return 12;
    case QUADS:
      return 20;
    case STRAIGHT_FLUSH:
      return primaryRank(v) === RANK_A ? 50 : 30;
    default:
      return 0;
  }
}
function royaltyBottomValue(v) {
  switch (categoryOf(v)) {
    case STRAIGHT:
      return 2;
    case FLUSH:
      return 4;
    case FULL_HOUSE:
      return 6;
    case QUADS:
      return 10;
    case STRAIGHT_FLUSH:
      return primaryRank(v) === RANK_A ? 25 : 15;
    default:
      return 0;
  }
}
function evaluateHand(hand, rules, inFantasyland = false) {
  const bottom = evalRow(hand.bottom);
  const midCapped = evalCapped(hand.middle, bottom);
  const topCapped = midCapped < 0 ? -1 : evalCapped(hand.top, midCapped);
  const fouled = midCapped < 0 || topCapped < 0;
  const middle = fouled ? evalRow(hand.middle) : midCapped;
  const top = fouled ? evalRow(hand.top) : topCapped;
  const r = fouled ? { top: 0, middle: 0, bottom: 0 } : { top: royaltyTopValue(top), middle: royaltyMiddleValue(middle), bottom: royaltyBottomValue(bottom) };
  return {
    values: { top, middle, bottom },
    fouled,
    royalties: { ...r, total: r.top + r.middle + r.bottom },
    fantasylandCards: fouled ? 0 : fantasylandCardsFor(top, middle, bottom, rules, inFantasyland)
  };
}
function fantasylandCardsFor(top, middle, bottom, rules, inFL) {
  const fl = rules.fantasyland;
  if (!fl.enabled) return 0;
  if (inFL) {
    const stay = fl.stayTopTrips && categoryOf(top) === TRIPS || fl.stayMiddleFullHouse && categoryOf(middle) >= FULL_HOUSE || fl.stayBottomQuads && categoryOf(bottom) >= QUADS;
    if (!stay) return 0;
    return fl.stayKeepsCards && typeof inFL === "number" && inFL > 0 ? inFL : fl.stayCards;
  }
  const cat = categoryOf(top);
  if (cat === TRIPS) return fl.entryCards.trips;
  if (cat === ONE_PAIR) {
    const r = primaryRank(top);
    if (r === RANK_A) return fl.entryCards.AA;
    if (r === RANK_K) return fl.entryCards.KK;
    if (r === RANK_Q) return fl.entryCards.QQ;
  }
  return 0;
}
export {
  evaluateHand,
  royaltyBottomValue,
  royaltyMiddleValue,
  royaltyTopValue
};
