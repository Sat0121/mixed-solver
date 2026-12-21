import { rankOf } from "../cards.js";
import { eval3, eval5, categoryOf, TRIPS } from "../evaluator.js";
import { royaltyMiddleValue, royaltyBottomValue, royaltyTopValue } from "../royalties.js";
import { terminalValue } from "./value.js";
function subsets(n, k) {
  const out = [];
  const cur = [];
  const rec = (start) => {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i <= n - (k - cur.length); i++) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}
function solveFantasyland(cards, ctx) {
  const n = cards.length;
  if (n < 13 || n > 17) throw new Error("\u30D5\u30A1\u30F3\u30BF\u30B8\u30FC\u30E9\u30F3\u30C9\u306F13\u301C17\u679A\u3067\u3059");
  const fl = { ...ctx, inFantasyland: n };
  const five = subsets(n, 5).map((idx) => {
    const cs = idx.map((i) => cards[i]);
    const v = eval5(cs);
    let mask = 0;
    for (const i of idx) mask |= 1 << i;
    return { idx, cs, v, mask, royB: royaltyBottomValue(v), royM: royaltyMiddleValue(v) };
  });
  five.sort((a, b) => b.v - a.v);
  const rankCount = new Array(13).fill(0);
  for (const c of cards) rankCount[rankOf(c)]++;
  let maxTopRoy = 0;
  for (let r = 12; r >= 0; r--) {
    if (rankCount[r] >= 3) {
      maxTopRoy = Math.max(maxTopRoy, 10 + r);
      break;
    }
  }
  for (let r = 12; r >= 4; r--) if (rankCount[r] >= 2) {
    maxTopRoy = Math.max(maxTopRoy, r - 3);
    break;
  }
  const opp = ctx.params.opponents;
  const maxFl = Math.max(0, ...Object.values(ctx.params.fantasylandValue));
  const rowMax = ctx.model ? 3 + ctx.rules.scoopBonus : 0;
  const slack = rowMax * opp + maxFl;
  let best = null;
  let searched = 0;
  for (const B of five) {
    const ubB = (B.royB + royaltyMiddleValue(B.v) + maxTopRoy) * opp + slack;
    if (best && ubB <= best.value) continue;
    for (const M of five) {
      if (M.v > B.v || M.mask & B.mask) continue;
      const ub = (B.royB + M.royM + maxTopRoy) * opp + slack;
      if (best && ub <= best.value) continue;
      const rest = [];
      for (let i = 0; i < n; i++) if (!((B.mask | M.mask) & 1 << i)) rest.push(i);
      for (const t of subsets(rest.length, 3)) {
        const top = t.map((j) => cards[rest[j]]);
        const tv = eval3(top);
        if (tv > M.v) continue;
        searched++;
        const hand = { top, middle: M.cs, bottom: B.cs };
        const value = terminalValue(hand, fl);
        if (!best || value > best.value) {
          const used = /* @__PURE__ */ new Set([...top, ...M.cs, ...B.cs]);
          best = { hand, discards: cards.filter((c) => !used.has(c)), value, searched: 0 };
        }
      }
    }
  }
  if (!best) throw new Error("\u30D5\u30A1\u30A6\u30EB\u3057\u306A\u3044\u4E26\u3079\u65B9\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093");
  best.searched = searched;
  return best;
}
const topIsTrips = (h) => categoryOf(eval3(h.top)) === TRIPS;
export {
  royaltyTopValue,
  solveFantasyland,
  topIsTrips
};
