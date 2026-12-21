import { evaluateHand } from "../royalties.js";
const DEFAULT_VALUE_PARAMS = {
  opponents: 1,
  fantasylandValue: { 13: 7, 14: 8, 15: 10, 16: 12, 17: 14 }
};
function winLose(sorted, v) {
  const n = sorted.length;
  if (n === 0) return [0.5, 0.5];
  let lo = 0, hi = n;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (sorted[m] < v) lo = m + 1;
    else hi = m;
  }
  const less = lo;
  lo = less;
  hi = n;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (sorted[m] <= v) lo = m + 1;
    else hi = m;
  }
  return [less / n, (n - lo) / n];
}
function valueOfResult(me, ctx) {
  const { rules, params, model } = ctx;
  const full = 3 + rules.scoopBonus;
  const fl = me.fantasylandCards ? params.fantasylandValue[me.fantasylandCards] ?? 0 : 0;
  if (!model) return me.fouled ? -full * params.opponents : me.royalties.total * params.opponents + fl;
  const f = model.foulRate;
  const rBar = model.meanRoyalty;
  if (me.fouled) return -((1 - f) * (full + rBar)) * params.opponents;
  const [wt, lt] = winLose(model.top, me.values.top);
  const [wm, lm] = winLose(model.middle, me.values.middle);
  const [wb, lb] = winLose(model.bottom, me.values.bottom);
  const rows = wt - lt + wm - lm + wb - lb;
  const scoop = rules.scoopBonus * (wt * wm * wb - lt * lm * lb);
  const vsClean = rows + scoop + me.royalties.total - rBar;
  const vsFoul = full + me.royalties.total;
  return ((1 - f) * vsClean + f * vsFoul) * params.opponents + fl;
}
function terminalValue(hand, ctx) {
  return valueOfResult(evaluateHand(hand, ctx.rules, ctx.inFantasyland ?? false), ctx);
}
function buildModelFromHands(hands, rules) {
  const top = [], middle = [], bottom = [];
  let fouls = 0, roy = 0;
  for (const h of hands) {
    const r = evaluateHand(h, rules);
    if (r.fouled) {
      fouls++;
      continue;
    }
    top.push(r.values.top);
    middle.push(r.values.middle);
    bottom.push(r.values.bottom);
    roy += r.royalties.total;
  }
  const clean = hands.length - fouls;
  const sorted = (a) => Float64Array.from(a.sort((x, y) => x - y));
  return {
    top: sorted(top),
    middle: sorted(middle),
    bottom: sorted(bottom),
    foulRate: hands.length ? fouls / hands.length : 0,
    meanRoyalty: clean ? roy / clean : 0,
    sampleSize: hands.length
  };
}
export {
  DEFAULT_VALUE_PARAMS,
  buildModelFromHands,
  terminalValue,
  valueOfResult
};
