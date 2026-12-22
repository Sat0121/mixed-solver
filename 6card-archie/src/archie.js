// Six Card Archie: hand values, the "which cards to keep" scoring and the hand classes.
//
// Each player holds 6 cards. At showdown the high half and the low half are judged separately,
// each with the best 5 of the 6 cards (the two halves may use different cards).
//   High: normal poker ranks, qualifies with a pair of nines or better.
//   Low:  A-5 lowball (ace low, straights and flushes ignored), qualifies with 8 or better.
// Cards are integers 0..51: rank = c >> 2 (0 = 2 ... 12 = A), suit = c & 3.
import { makeRng } from './cards.js';

const B5 = 371293; // 13^5
export const HIGH_CAT = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];
const RN = '23456789TJQKA';
const popc = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };

function straightTop(mask) {
  for (let t = 12; t >= 4; t--) if (((mask >> (t - 4)) & 31) === 31) return t;
  if ((mask & 0x100f) === 0x100f) return 3; // A-2-3-4-5
  return -1;
}
const topRanks = (mask, n, out) => { for (let r = 12; r >= 0 && n > 0; r--) if (mask & (1 << r)) { out.push(r); n--; } return out; };
const pack = (cat, ks) => { let v = 0; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] || 0); return cat * B5 + v; };

// Best 5-card high hand out of 5-7 cards. Larger is better. cat = Math.floor(v / 13^5).
export function highValue(cards) {
  const cnt = new Uint8Array(13);
  const sm = [0, 0, 0, 0];
  let all = 0;
  for (const c of cards) { const r = c >> 2; cnt[r]++; sm[c & 3] |= 1 << r; all |= 1 << r; }
  let fs = -1;
  for (let s = 0; s < 4; s++) if (popc(sm[s]) >= 5) fs = s;
  if (fs >= 0) { const t = straightTop(sm[fs]); if (t >= 0) return pack(8, [t]); }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1, p3 = -1;
  for (let r = 12; r >= 0; r--) {
    const n = cnt[r];
    if (n === 4) q = r;
    else if (n === 3) { if (t1 < 0) t1 = r; else t2 = r; }
    else if (n === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; else p3 = r; }
  }
  if (q >= 0) return pack(7, [q, topRanks(all & ~(1 << q), 1, [])[0]]);
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return pack(6, [t1, Math.max(t2, p1)]);
  if (fs >= 0) return pack(5, topRanks(sm[fs], 5, []));
  const st = straightTop(all);
  if (st >= 0) return pack(4, [st]);
  if (t1 >= 0) return pack(3, topRanks(all & ~(1 << t1), 2, [t1]));
  if (p2 >= 0) {
    const rest = all & ~(1 << p1) & ~(1 << p2);
    return pack(2, [p1, p2, topRanks(rest, 1, [])[0]]);
  }
  if (p1 >= 0) return pack(1, topRanks(all & ~(1 << p1), 3, [p1]));
  return pack(0, topRanks(all, 5, []));
}
export const highCat = (v) => Math.floor(v / B5);
const digit = (v, i) => Math.floor((v % B5) / 13 ** (4 - i)) % 13; // i-th kicker digit
// pair of nines (rank index 7) or better
export const highQualifies = (v) => v >= 2 * B5 || (v >= B5 && digit(v, 0) >= 7);

// ---- low: index among the 56 possible 8-or-better lows (0 = A-2-3-4-5 ... 55 = 8-7-6-5-4), -1 = none
const LOW_IDX = new Int8Array(256).fill(-1);
const LOW_TXT = [];
{
  const fives = [];
  for (let m = 0; m < 256; m++) if (popc(m) === 5) fives.push(m);
  // lower is better: compare from the top card down
  const desc = (m) => { const a = []; for (let r = 7; r >= 0; r--) if (m & (1 << r)) a.push(r); return a; };
  fives.sort((a, b) => { const x = desc(a), y = desc(b); for (let i = 0; i < 5; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
  fives.forEach((m, i) => { LOW_TXT[i] = desc(m).map((r) => (r === 0 ? 'A' : String(r + 1))).join('-'); });
  for (let m = 0; m < 256; m++) {
    if (popc(m) < 5) continue;
    let low5 = 0, n = 0;
    for (let r = 0; r < 8 && n < 5; r++) if (m & (1 << r)) { low5 |= 1 << r; n++; }
    LOW_IDX[m] = fives.indexOf(low5);
  }
}
export const lowRankOf = (c) => { const r = c >> 2; return r === 12 ? 0 : r + 1; }; // A = 0, 2 = 1, ... 8 = 7
export function lowMask(cards) { let m = 0; for (const c of cards) { const l = lowRankOf(c); if (l <= 7) m |= 1 << l; } return m; }
export const lowValue = (cards) => LOW_IDX[lowMask(cards)];
export const lowText = (i) => LOW_TXT[i];

// ---- words for the screen
export function describeHigh(v) {
  const cat = highCat(v), d0 = RN[digit(v, 0)], d1 = RN[digit(v, 1)];
  if (cat === 0) return `${d0} ハイ`;
  if (cat === 1) return `${d0} のワンペア`;
  if (cat === 2) return `${d0} と ${d1} のツーペア`;
  if (cat === 3) return `${d0} のスリーカード`;
  if (cat === 4) return `${d0} ハイのストレート`;
  if (cat === 5) return `${d0} ハイのフラッシュ`;
  if (cat === 6) return `${d0} と ${d1} のフルハウス`;
  if (cat === 7) return `${d0} のフォーカード`;
  return `${d0} ハイのストレートフラッシュ`;
}
export function describe(cards) {
  const hv = highValue(cards), lv = lowValue(cards);
  return { high: describeHigh(hv), highOk: highQualifies(hv), low: lv >= 0 ? lowText(lv) : null };
}

// ---- how good a finished 6-card hand is, as two parts (high half, low half), each 0..0.5.
// Only used to pick which cards to keep for a given draw count and to group hands into classes;
// the trained strategy decides everything else.
function highStrength(v) {
  const cat = highCat(v), r = digit(v, 0);
  switch (cat) {
    case 1: return 0.04 + 0.02 * (r - 7);
    case 2: return 0.28 + 0.01 * r;
    case 3: return 0.44 + 0.01 * r;
    case 4: return 0.6 + 0.01 * r;
    case 5: return 0.74 + 0.01 * r;
    case 6: return 0.86 + 0.004 * r;
    case 7: return 0.94;
    default: return 1;
  }
}
function rawHigh(v) { // non-qualifying high, matters only when nobody qualifies
  const cat = highCat(v);
  return cat === 1 ? 0.55 + 0.05 * digit(v, 0) : 0.04 * Math.max(0, digit(v, 0) - 7);
}
export function finalParts(cards) {
  const hv = highValue(cards), li = lowValue(cards);
  const lo = li >= 0 ? 0.5 * (0.6 + 0.4 * (1 - li / 55)) : 0;
  const hi = highQualifies(hv) ? 0.5 * (0.5 + 0.5 * highStrength(hv)) : 0.05 * rawHigh(hv);
  return [lo, hi];
}

// ---- expected value of keeping a set of cards and drawing the rest (memoised by suit pattern)
function keyOf(cards) {
  const m = [0, 0, 0, 0];
  for (const c of cards) m[c & 3] |= 1 << (c >> 2);
  m.sort((a, b) => b - a);
  return ((m[0] * 8192 + m[1]) * 8192 + m[2]) * 8192 + m[3];
}
const memo = new Map();
const MC = 300;
export const memoSize = () => memo.size;
function keepParts(keep) {
  const m = keep.length;
  if (m === 6) return finalParts(keep);
  const key = keyOf(keep);
  let v = memo.get(key);
  if (v) return v;
  const used = new Uint8Array(52);
  for (const c of keep) used[c] = 1;
  const rest = [];
  for (let c = 0; c < 52; c++) if (!used[c]) rest.push(c);
  let lo = 0, hi = 0;
  const h = keep.slice();
  if (m === 5) {
    for (const c of rest) { h[5] = c; const p = finalParts(h); lo += p[0]; hi += p[1]; }
    v = [lo / rest.length, hi / rest.length];
  } else {
    // seeded by the pattern so training and the page always agree
    const rng = makeRng((key % 2147483647) + m * 7919 + 1);
    const d = 6 - m, L = rest.length;
    for (let s = 0; s < MC; s++) {
      for (let j = 0; j < d; j++) {
        const r = j + ((rng() * (L - j)) | 0);
        const t = rest[j]; rest[j] = rest[r]; rest[r] = t;
        h[m + j] = rest[j];
      }
      const p = finalParts(h); lo += p[0]; hi += p[1];
    }
    v = [lo / MC, hi / MC];
  }
  memo.set(key, v);
  return v;
}

// subsets of 6 positions grouped by how many cards are thrown away
const SUBSETS = [[], [], [], [], [], [], []];
for (let mask = 0; mask < 64; mask++) SUBSETS[popc(mask)].push(mask);

/** For each draw count k (0..6) the best cards to keep, with the expected [low, high] parts. */
export function plan(hand) {
  const out = [];
  for (let k = 0; k <= 6; k++) {
    let best = null;
    for (const mask of SUBSETS[k]) {
      const keep = [];
      for (let i = 0; i < 6; i++) if (!(mask & (1 << i))) keep.push(hand[i]);
      const p = keepParts(keep);
      const s = p[0] + p[1];
      if (!best || s > best.s + 1e-12) best = { k, keep, lo: p[0], hi: p[1], s };
    }
    out.push(best);
  }
  return out;
}
export function bestKeep(hand, k) { return plan(hand)[k].keep; }

// ---- hand classes
// Before the draw: the best plan's draw count (0, 1, 2, 3+) and how much it is worth on the
// low side and the high side, each in 5 steps.   e.g. "1L3H0"
const binLo = (x) => (x < 0.06 ? 0 : x < 0.16 ? 1 : x < 0.24 ? 2 : x < 0.34 ? 3 : 4);
const binHi = (x) => (x < 0.06 ? 0 : x < 0.14 ? 1 : x < 0.24 ? 2 : x < 0.36 ? 3 : 4);
export function preBucket(hand, pl = plan(hand)) {
  let b = pl[0];
  for (const x of pl) if (x.s > b.s + 1e-12) b = x;
  return `${Math.min(b.k, 3)}L${binLo(b.lo)}H${binHi(b.hi)}`;
}
// After the draw: the low made (5 / 6 / 7 / 8 / none) and the high made.
//   high: n = no pair, p = pair below nines, 9 = 99-JJ, Q = QQ-AA, 2 = two pair, 3 = trips,
//   S = straight, F = flush, H = full house or better
export function postBucket(hand) {
  const hv = highValue(hand), li = lowValue(hand);
  const lo = li < 0 ? '-' : lowText(li)[0].replace('A', '5'); // top card of the low
  const cat = highCat(hv), r = digit(hv, 0);
  const hi = cat === 0 ? 'n' : cat === 1 ? (r < 7 ? 'p' : r < 10 ? '9' : 'Q') : cat === 2 ? '2' : cat === 3 ? '3' : cat === 4 ? 'S' : cat === 5 ? 'F' : 'H';
  return lo + hi;
}
const LO_WORD = ['ローなし', 'ロー見込み薄', 'ロー弱め', 'ローそこそこ', 'ロー強い'];
const HI_WORD = ['ハイなし', 'ハイ見込み薄', 'ハイ弱め', 'ハイそこそこ', 'ハイ強い'];
const KW = ['パット', '1枚', '2枚', '3枚以上'];
const POST_HI = { n: 'ペアなし', p: '8以下のペア', 9: '9〜Jのペア', Q: 'Q〜Aのペア', 2: 'ツーペア', 3: 'スリーカード', S: 'ストレート', F: 'フラッシュ', H: 'フルハウス以上' };
export function bucketLabel(b) {
  const m = b.match(/^(\d)L(\d)H(\d)$/);
  if (m) return `${KW[+m[1]]}が最善・${LO_WORD[+m[2]]}・${HI_WORD[+m[3]]}`;
  const lo = b[0] === '-' ? 'ローなし' : `${b[0]}ロー`;
  return `${lo}・ハイ ${POST_HI[b[1]]}`;
}
