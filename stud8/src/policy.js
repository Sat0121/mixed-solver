// Reading the trained table: full key first, then the coarse key, then the hand-written AI.
import { legal, infoKey, coarseKey, slotOf } from './stud8.js';
import { heurStrategy } from './heur.js';

export function fromArr(arr, L) {
  const pr = L.map((a) => arr[slotOf(a)] ?? 0);
  const sum = pr.reduce((a, b) => a + b, 0);
  if (sum <= 0) return null;
  return pr.map((x) => x / sum);
}
export function strategyFor(table, key, ckey, L) {
  if (table) {
    const a = table.s[key];
    if (a) { const pr = fromArr(a, L); if (pr) return { actions: L, probs: pr, key }; }
    const c = table.c?.[ckey];
    if (c) { const pr = fromArr(c, L); if (pr) return { actions: L, probs: pr, key, near: true }; }
  }
  return null;
}
export function tableStrategy(table, st, p = st.toAct) {
  const L = legal(st);
  const r = strategyFor(table, infoKey(st, p), coarseKey(st, p), L);
  if (r) return r;
  return { ...heurStrategy(st, p), missing: true };
}
export function sample(probs, rng) {
  let r = rng(), acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i]; if (r < acc) return i; }
  return probs.length - 1;
}
