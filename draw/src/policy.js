// Turning a learned strategy table (or the hand-written baseline) into actions.
import { legal, infoKey, bucketOf } from './game.js';
import { bestBadugi } from './variants.js';

// Hand-written baseline ("generation 0"): sensible but simple.
const ORDER = {
  td27: ['75', '76', '85', '86', '87', '9', '96', '97', '98', 'D1-7', 'T', 'Tb', 'D1-8', 'J', 'D2-7', 'D1-9', 'Q+', 'J+', 'D2-8', 'D1-T', 'D2-9', 'D3', 'X'],
  badugi: ['B4', 'B5', 'B6', 'B7', 'B8', 'T4', 'B9', 'T5', 'BT', 'T6', 'BJ', 'BQ', 'BK', 'T7', 'T8', 'T+', 'W3', 'W5', 'W+', 'O', 'X']
};
function strength(st, p) {
  const b = bucketOf(st, p, 1).split('/')[0];
  const ord = ORDER[st.v.id];
  const i = ord.indexOf(b);
  return 1 - (i < 0 ? ord.length : i) / ord.length; // 1 = best
}
export function baselineStrategy(st) {
  const L = legal(st);
  const p = st.toAct;
  const probs = new Array(L.length).fill(0);
  if (st.phase === 'draw') {
    const h = st.hands[p];
    const dl = 3 - st.street;
    let k;
    if (st.v.id === 'td27') {
      const b = bucketOf(st, p);
      const pat = /^(7|8|9)/.test(b) || (dl === 1 && /^T/.test(b));
      k = pat ? 0 : b.startsWith('D1') ? 1 : b.startsWith('D2') ? 2 : 3;
    } else {
      const { size, cards } = bestBadugi(h);
      const hi = Math.max(...cards.map((c) => ((c >> 2) + 1) % 13)) + 1;
      k = size === 4 && (hi <= 10 || dl === 1) ? 0 : size === 4 ? 1 : 4 - size;
    }
    let i = L.indexOf(k);
    if (i < 0) i = L.length - 1;
    probs[i] = 1;
    return { actions: L, probs };
  }
  const s = strength(st, p);
  const want = (a) => { const i = L.indexOf(a); if (i >= 0) return i; return -1; };
  let pick;
  if (s > 0.75) pick = want('r') >= 0 ? 'r' : want('b') >= 0 ? 'b' : 'c';
  else if (s > 0.45) pick = want('k') >= 0 ? 'k' : 'c';
  else pick = want('k') >= 0 ? 'k' : (st.street === 0 && s > 0.2 ? 'c' : 'f');
  let i = want(pick);
  if (i < 0) i = want('c') >= 0 ? want('c') : 0;
  probs[i] = 1;
  return { actions: L, probs };
}

// Strategy table: { variant, gen, s: { key: [p...] } }. Draw nodes store one probability per
// variant.drawOptions entry (unavailable draw counts carry 0).
// Nearby situations: same street, same hand class and same betting so far, but with the
// opponent's draw counts / earlier aggression changed. Used when the exact spot was too rare in training.
function nearbyKeys(key) {
  const f = key.split('|');
  const draws = ['-', '0', '1', '2', '3'];
  const out = [];
  if (f[0][0] === 'd') {
    // d{n}|bucket|{oThis}{oPrev}|{ag}{pb}|p
    const [oT, oP] = f[2];
    for (const ag of 'nmo') for (const pb of '012') for (const op of draws) {
      const k = [f[0], f[1], oT + op, ag + pb, f[4]].join('|');
      if (k !== key) out.push({ k, d: (op !== oP) + (ag !== f[3][0]) + (pb !== f[3][1]) });
    }
  } else {
    // b{s}|bucket|{last}{prev}|ag|p|hist
    const [l, pr] = f[2];
    const ags = f[3].length === 2 ? ['n0', 'm1', 'm2', 'o1', 'o2'] : f[3].length === 1 && f[0] !== 'b0' && key.includes('|v2') ? [] : ['n', 'm', 'o'];
    for (const ag of ags) for (const a of draws) for (const b of draws) {
      const k = [f[0], f[1], a + b, ag, f[4], f[5]].join('|');
      if (k !== key) out.push({ k, d: (a !== l) * 2 + (b !== pr) + (ag[0] !== f[3][0]) + (ag.length === 2 && ag[1] !== f[3][1]) });
    }
  }
  return out.sort((x, y) => x.d - y.d);
}

// Strategy table: { variant, gen, s: { key: [p...] } }. Draw nodes store one probability per
// variant.drawOptions entry (unavailable draw counts carry 0).
export function tableStrategy(table, st) {
  const L = legal(st);
  const key = infoKey(st, table.abs || 1);
  let rows = table.s[key] ? [table.s[key]] : null;
  let near = false;
  if (!rows) {
    const cands = nearbyKeys(key).filter((c) => table.s[c.k]);
    if (cands.length) {
      const d0 = cands[0].d;
      rows = cands.filter((c) => c.d === d0).map((c) => table.s[c.k]);
      near = true;
    }
  }
  if (!rows) return { ...baselineStrategy(st), key, missing: true };
  let probs = L.map(() => 0);
  for (const row of rows) {
    L.forEach((a, i) => { probs[i] += (st.phase === 'draw' ? row[st.v.drawOptions.indexOf(a)] : row[i]) || 0; });
  }
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}

export function sample(probs, rng) {
  let r = rng(), acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i]; if (r < acc) return i; }
  return probs.length - 1;
}
