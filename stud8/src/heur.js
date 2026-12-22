// Hand-written AI ("generation 0"): the baseline the trained generations are compared with,
// and the fallback when a situation never came up in training.
import { legal, owes, betSize } from './stud8.js';

export function parseCode(code) {
  const m = code.match(/^(X|B|D3g|D3r|D4g|D4r|M6|M7|M8)(\d)(\+?)$/);
  return { lc: m[1], hc: +m[2], dr: m[3] === '+' };
}
export function tier(code, street) {
  const { lc, hc, dr } = parseCode(code);
  if (hc >= 5 || (hc >= 6) || lc === 'M6' || lc === 'M7' || (hc === 3 && street <= 4) || (lc === 'D4g' && (dr || hc >= 1)) || (hc === 4 && street <= 5) || (lc === 'M8' && hc >= 2)) return 2;
  if (hc >= 2 || lc === 'M8' || lc === 'D3g' || lc === 'D4g' || lc === 'D4r' || (dr && street <= 5) || (lc === 'D3r' && hc >= 1)) return 1;
  return 0;
}
export function heurStrategy(st, p = st.toAct) {
  const L = legal(st);
  const t = tier(st.D.feat[p][st.street], st.street);
  const pick = (a) => L.map((x) => (x === a ? 1 : 0));
  let pr;
  if (st.bringPending) pr = pick(t === 2 ? 'b' : 'i');
  else if (t === 2) pr = L.includes('r') ? pick('r') : L.includes('b') ? pick('b') : pick(L.includes('c') ? 'c' : 'k');
  else if (t === 1) {
    const owe = owes(st, p);
    if (owe <= 0) pr = pick('k');
    else if (owe <= betSize(st.street) * 1.01 || st.street >= 6) pr = pick('c');
    else pr = pick('f');
  } else pr = L.includes('k') ? pick('k') : st.street === 3 && owes(st, p) < 0.5 && st.bets === 0 ? L.map((x) => (x === 'c' ? 0.15 : x === 'f' ? 0.85 : 0)) : pick('f');
  const sum = pr.reduce((a, b) => a + b, 0) || 1;
  return { actions: L, probs: pr.map((x) => x / sum) };
}
