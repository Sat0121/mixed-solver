import { isJoker, suitOf } from "../cards.js";
import { eval3, eval5, categoryOf, TRIPS, QUADS } from "../evaluator.js";
import { royaltyTopValue, royaltyMiddleValue, royaltyBottomValue } from "../royalties.js";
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
function achievable(cards, out) {
  const j = cards.findIndex(isJoker);
  if (j < 0) {
    out.add(cards.length === 5 ? eval5(cards) : eval3(cards));
    return;
  }
  const cs = [...cards];
  for (const c of substituteCandidates(cards)) {
    cs[j] = c;
    achievable(cs, out);
  }
}
function cappedFrom(vals, cap) {
  let lo = 0, hi = vals.length;
  while (lo < hi) {
    const m = lo + hi >> 1;
    if (vals[m] <= cap) lo = m + 1;
    else hi = m;
  }
  return lo === 0 ? -1 : vals[lo - 1];
}
function subsets(n, k) {
  const out = [], cur = [];
  const rec = (s) => {
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = s; i <= n - (k - cur.length); i++) {
      cur.push(i);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}
function solveFantasylandFast(cards, model, stayValue, scoopBonus = 3) {
  const n = cards.length;
  const f = model.foulRate, q = 1 - f;
  const evalSub = (idx) => {
    const cs = idx.map((i) => cards[i]);
    let mask = 0;
    for (const i of idx) mask |= 1 << i;
    const joker = cs.some(isJoker);
    let vals = null, v;
    if (joker) {
      const set = /* @__PURE__ */ new Set();
      achievable(cs, set);
      vals = Float64Array.from([...set].sort((a, b) => a - b));
      v = vals[vals.length - 1];
    } else v = cs.length === 5 ? eval5(cs) : eval3(cs);
    return { mask, cs, v, joker, vals };
  };
  const mk = (e, row) => ({ ...e, ...rowScore(e.v, row), key: 0 });
  const rowScore = (v, row) => {
    const [w, l] = winLose(row === "t" ? model.top : row === "m" ? model.middle : model.bottom, v);
    const roy = row === "t" ? royaltyTopValue(v) : row === "m" ? royaltyMiddleValue(v) : royaltyBottomValue(v);
    return { w, l, roy, score: roy + q * (w - l) };
  };
  const five = subsets(n, 5).map(evalSub);
  const B = five.map((e) => mk(e, "b"));
  for (const b of B) b.key = b.score + (categoryOf(b.v) >= QUADS ? stayValue : 0);
  B.sort((a, b) => b.key - a.key);
  const M = five.map((e) => mk(e, "m")).sort((a, b) => b.score - a.score);
  const T = subsets(n, 3).map((ix) => mk(evalSub(ix), "t"));
  for (const t of T) t.key = t.score + (categoryOf(t.v) === TRIPS ? stayValue : 0);
  T.sort((a, b) => b.key - a.key);
  const topBound = T[0].key, midMax = M[0].score;
  const capTable = (subs, val) => {
    const arr = subs.map((x) => [x.vals ? x.vals[0] : x.v, val(x)]).sort((a, b) => a[0] - b[0]);
    const vs = Float64Array.from(arr, (a) => a[0]);
    const mx = new Float64Array(arr.length);
    let m = -Infinity;
    arr.forEach((a, i) => {
      m = Math.max(m, a[1]);
      mx[i] = m;
    });
    return (cap) => {
      let lo = 0, hi = vs.length;
      while (lo < hi) {
        const k = lo + hi >> 1;
        if (vs[k] <= cap) lo = k + 1;
        else hi = k;
      }
      return lo === 0 ? -Infinity : mx[lo - 1];
    };
  };
  const capT = capTable(T, (x) => x.key), capM = capTable(M, (x) => x.score);
  const slack = q * scoopBonus + 1e-9;
  const konst = -q * model.meanRoyalty + f * (3 + scoopBonus);
  let best = -Infinity;
  let bestHand = null;
  for (const b of B) {
    if (b.key + midMax + topBound + slack <= best) break;
    let tb = -Infinity, mm = -Infinity;
    for (const t of T) if (!(t.mask & b.mask)) {
      tb = t.key;
      break;
    }
    for (const m of M) if (!(m.mask & b.mask)) {
      mm = m.score;
      break;
    }
    if (b.key + Math.min(mm, capM(b.v)) + tb + slack <= best) continue;
    for (const m0 of M) {
      if (m0.mask & b.mask) continue;
      if (b.key + m0.score + tb + slack <= best) break;
      let m = m0;
      if (m0.v > b.v) {
        if (!m0.joker) continue;
        const mv = cappedFrom(m0.vals, b.v);
        if (mv < 0) continue;
        m = { ...m0, v: mv, ...rowScore(mv, "m") };
      }
      if (b.key + m.score + Math.min(tb, capT(m.v)) + slack <= best) continue;
      const used = b.mask | m.mask;
      for (const t0 of T) {
        if (t0.mask & used) continue;
        if (b.key + m.score + t0.key + slack <= best) break;
        let t = t0;
        if (t0.v > m.v) {
          if (!t0.joker) continue;
          const tv = cappedFrom(t0.vals, m.v);
          if (tv < 0) continue;
          t = { ...t0, v: tv, ...rowScore(tv, "t") };
        }
        const stay2 = categoryOf(t.v) === TRIPS || categoryOf(b.v) >= QUADS;
        const val = b.roy + m.roy + t.roy + q * (b.w - b.l + m.w - m.l + t.w - t.l + scoopBonus * (b.w * m.w * t.w - b.l * m.l * t.l)) + konst + (stay2 ? stayValue : 0);
        if (val > best) {
          best = val;
          bestHand = { b, m, t, mv: m.v, tv: t.v };
        }
      }
    }
  }
  if (!bestHand) {
    const hand = { top: cards.slice(0, 3), middle: cards.slice(3, 8), bottom: cards.slice(8, 13) };
    return { hand, discards: cards.slice(13), value: -q * (3 + scoopBonus + model.meanRoyalty), stay: false };
  }
  const usedMask = bestHand.b.mask | bestHand.m.mask | bestHand.t.mask;
  const stay = categoryOf(bestHand.tv) === TRIPS || categoryOf(bestHand.b.v) >= QUADS;
  return {
    hand: { top: bestHand.t.cs, middle: bestHand.m.cs, bottom: bestHand.b.cs },
    discards: cards.filter((_, i) => !(usedMask & 1 << i)),
    value: best,
    stay
  };
}
export {
  solveFantasylandFast
};
