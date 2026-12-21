import { evaluateHand } from "./royalties.js";
const sign = (x) => x > 0 ? 1 : x < 0 ? -1 : 0;
function scoreResults(a, b, rules) {
  const full = 3 + rules.scoopBonus;
  if (a.fouled && b.fouled) return { points: 0, rows: { top: 0, middle: 0, bottom: 0 }, scoop: false };
  if (a.fouled) return { points: -(full + b.royalties.total), rows: { top: -1, middle: -1, bottom: -1 }, scoop: true };
  if (b.fouled) return { points: full + a.royalties.total, rows: { top: 1, middle: 1, bottom: 1 }, scoop: true };
  const rows = {
    top: sign(a.values.top - b.values.top),
    middle: sign(a.values.middle - b.values.middle),
    bottom: sign(a.values.bottom - b.values.bottom)
  };
  const sum = rows.top + rows.middle + rows.bottom;
  const scoop = Math.abs(sum) === 3;
  const points = sum + (scoop ? sign(sum) * rules.scoopBonus : 0) + a.royalties.total - b.royalties.total;
  return { points, rows, scoop };
}
function scoreHeadsUp(a, b, rules) {
  const ra = evaluateHand(a, rules);
  const rb = evaluateHand(b, rules);
  return { ...scoreResults(ra, rb, rules), a: ra, b: rb };
}
function scoreTable(hands, rules) {
  const res = hands.map((h) => evaluateHand(h, rules));
  const totals = new Array(hands.length).fill(0);
  for (let i = 0; i < hands.length; i++)
    for (let j = i + 1; j < hands.length; j++) {
      const p = scoreResults(res[i], res[j], rules).points;
      totals[i] += p;
      totals[j] -= p;
    }
  return totals;
}
export {
  scoreHeadsUp,
  scoreResults,
  scoreTable
};
