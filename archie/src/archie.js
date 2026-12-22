// Archie: fixed-limit triple draw, high-low split.
//  - High: normal poker ranking (straights and flushes count, A high, A-2-3-4-5 is the lowest straight).
//    Qualifies with a pair of nines or better (the user's rule; some rooms use sixes).
//  - Low: A-5 low (A low, straights and flushes ignored), 8 or better to qualify.
//  - One hand plays both ways (cards speak). If only one side qualifies it takes the whole pot.
//    If nobody qualifies either way, the best high hand takes the whole pot.

const P13 = [1, 13, 169, 2197, 28561, 371293];
const rk = (c) => c >> 2; // 0 = 2 ... 12 = A
const su = (c) => c & 3;
const lr = (c) => ((c >> 2) + 1) % 13; // A=0, 2=1 ... K=12 (low order)

// ---------------------------------------------------------------- high hand (bigger = better)
// category: 0 high card, 1 pair, 2 two pair, 3 trips, 4 straight, 5 flush, 6 full house, 7 quads, 8 straight flush
export function evalHigh(h) {
  const cnt = new Array(13).fill(0);
  let flush = true;
  for (const c of h) { cnt[rk(c)]++; if (su(c) !== su(h[0])) flush = false; }
  const groups = [];
  for (let r = 12; r >= 0; r--) if (cnt[r]) groups.push([cnt[r], r]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let straightHi = -1;
  if (groups.length === 5) {
    const hi = groups[0][1], lo = groups[4][1];
    if (hi - lo === 4) straightHi = hi;
    else if (hi === 12 && groups[1][1] === 3) straightHi = 3; // A-2-3-4-5
  }
  let cat;
  if (straightHi >= 0 && flush) cat = 8;
  else if (groups[0][0] === 4) cat = 7;
  else if (groups[0][0] === 3 && groups[1][0] === 2) cat = 6;
  else if (flush) cat = 5;
  else if (straightHi >= 0) cat = 4;
  else if (groups[0][0] === 3) cat = 3;
  else if (groups[0][0] === 2 && groups[1][0] === 2) cat = 2;
  else if (groups[0][0] === 2) cat = 1;
  else cat = 0;
  if (cat === 4 || cat === 8) return cat * P13[5] + straightHi * P13[4];
  let v = cat * P13[5];
  for (let i = 0; i < groups.length; i++) v += groups[i][1] * P13[4 - i];
  return v;
}
export const highCat = (v) => Math.floor(v / P13[5]);
// pair of nines (rank index 7) or better
export const HIGH_Q = 1 * P13[5] + 7 * P13[4];
export const qualHigh = (v) => v >= HIGH_Q;

// ---------------------------------------------------------------- low hand (smaller = better)
// 8 or better: no pair and the top card 8 or lower (A low). Value = evalA5, or Infinity if not qualified.
export function evalLow(h) {
  let m = 0, top = 0;
  for (const c of h) { const r = lr(c); const b = 1 << r; if (m & b) return Infinity; m |= b; if (r > top) top = r; }
  if (top > 7) return Infinity;
  // compare from the top card down; lower is better
  const rs = h.map(lr).sort((a, b) => b - a);
  let v = 0;
  for (let i = 0; i < 5; i++) v += rs[i] * P13[4 - i];
  return v;
}

function cachedPair() {
  const cache = new Map();
  return (h) => {
    const s = h.slice().sort((a, b) => a - b);
    let code = 0;
    for (let i = 4; i >= 0; i--) code = code * 52 + s[i];
    let v = cache.get(code);
    if (v === undefined) {
      if (cache.size > 3e6) cache.clear();
      v = { hi: evalHigh(h), lo: evalLow(h) };
      cache.set(code, v);
    }
    return v;
  };
}
export const evalBoth = cachedPair();

// Splits the pot. hands: array (null for folded seats). Returns { share: fraction of pot per seat,
// hiW, loW (winning seats per side, empty if that side gets nothing), scoop }.
export function splitPot(hands) {
  let bestHi = -1, hiW = [], bestLo = Infinity, loW = [];
  hands.forEach((h, q) => {
    if (!h) return;
    const e = evalBoth(h);
    if (e.hi > bestHi) { bestHi = e.hi; hiW = [q]; } else if (e.hi === bestHi) hiW.push(q);
    if (e.lo < bestLo) { bestLo = e.lo; loW = [q]; } else if (e.lo === bestLo && e.lo !== Infinity) loW.push(q);
  });
  const qH = qualHigh(bestHi), qL = bestLo !== Infinity;
  const share = hands.map(() => 0);
  let hiPart = 1, loPart = 0;
  if (qH && qL) { hiPart = 0.5; loPart = 0.5; } else if (qL) { hiPart = 0; loPart = 1; }
  if (hiPart) hiW.forEach((q) => (share[q] += hiPart / hiW.length));
  if (loPart) loW.forEach((q) => (share[q] += loPart / loW.length));
  return { share, hiW: hiPart ? hiW : [], loW: loPart ? loW : [], qH, qL };
}

// ---------------------------------------------------------------- features of a hand
function lowRanks(h) {
  // distinct low ranks (A=1 .. 8), ascending
  const seen = new Set();
  for (const c of h) { const r = lr(c) + 1; if (r <= 8) seen.add(r); }
  return [...seen].sort((a, b) => a - b);
}
function flushDraw(h) {
  const n = [0, 0, 0, 0];
  for (const c of h) n[su(c)]++;
  const s = n.findIndex((x) => x >= 4);
  return s < 0 ? null : h.filter((c) => su(c) === s);
}
// four different ranks inside a window of five ranks (open-ended or gutshot; A counts high and low)
function straightDraw(h) {
  for (let top = 12; top >= 3; top--) {
    const win = new Set(top === 3 ? [3, 2, 1, 0, 12] : [top, top - 1, top - 2, top - 3, top - 4]);
    const keep = [], used = new Set();
    for (const c of h) if (win.has(rk(c)) && !used.has(rk(c))) { used.add(rk(c)); keep.push(c); }
    if (keep.length >= 4) return keep.slice(0, 4);
  }
  return null;
}

const highClass = (h, last) => {
  const v = evalHigh(h), cat = highCat(v);
  if (cat >= 5) return 'F';
  if (cat === 4) return 'S';
  if (cat === 3) return 'T';
  const top = Math.floor(v / P13[4]) % 13; // pair rank / top pair rank
  if (cat === 2) return last && top >= 8 ? '2h' : '2';
  if (cat === 1) {
    if (top < 7) return 'p';
    if (last) return top <= 8 ? 'q' : top <= 10 ? 'r' : 'Q';
    return top <= 9 ? 'q' : 'Q';
  }
  if (last) return '0';
  return flushDraw(h) || straightDraw(h) ? 'f' : '0';
};

// Hand class used in the strategy keys: "<low part>.<high part>"
//  low part: L6/L7/L8 made 8-or-better low (last round: L6, L7, L85, L86, L87),
//            d1a/d1b/d1c one-card low draw to 5/6/7-8, d2a/d2b/d2c two-card draw (top 4 or less / 5-6 / 7-8), d3, or "-" on the last round
//  high part: F flush or better, S straight, T trips, 2 two pair (2h tens up), Q pair Q-A (last round: K-A), r J-Q, q 9s-J (last: 9-T),
//             p a pair under nines (does not qualify), f flush/straight draw, 0 nothing
export function bucketArchie(h, drawsLeft) {
  const L = lowRanks(h);
  const last = drawsLeft === 0;
  let lo;
  if (L.length >= 5) {
    const top = L[4];
    if (last && top === 8) lo = L[3] <= 5 ? 'L85' : L[3] === 6 ? 'L86' : 'L87';
    else lo = top <= 6 ? 'L6' : top === 7 ? 'L7' : 'L8';
  } else if (last) lo = '-';
  else if (L.length === 4) lo = L[3] <= 5 ? 'd1a' : L[3] === 6 ? 'd1b' : 'd1c';
  else if (L.length === 3) lo = L[2] <= 4 ? 'd2a' : L[2] <= 6 ? 'd2b' : 'd2c';
  else lo = 'd3';
  return lo + '.' + highClass(h, last);
}

// ---------------------------------------------------------------- draw options
// P stand pat, L draw to the low (keep the lowest different ranks up to 8), M break a one-card low draw and draw two,
// H draw to the high (keep pairs / trips, else a four-card flush or straight draw). H is offered only when there is a pair
// or better or a four-card flush / straight draw.
export const DRAW_CODES = ['P', 'L', 'M', 'H'];
function lowestDistinct(h, m) {
  const seen = new Set(), keep = [];
  for (const c of h.slice().sort((a, b) => lr(a) - lr(b) || a - b)) {
    if (seen.has(lr(c))) continue;
    seen.add(lr(c)); keep.push(c);
    if (keep.length === m) break;
  }
  return keep;
}
function highKeep(h) {
  const v = evalHigh(h), cat = highCat(v);
  if (cat >= 4 && cat !== 7) return h.slice();
  const cnt = new Array(13).fill(0);
  for (const c of h) cnt[rk(c)]++;
  if (cat >= 1) return h.filter((c) => cnt[rk(c)] >= 2);
  const fd = flushDraw(h);
  if (fd) return fd;
  const sd = straightDraw(h);
  if (sd) return sd;
  return h.slice().sort((a, b) => b - a).slice(0, 2);
}
export function keepFor(h, code) {
  if (code === 'P') return h.slice();
  const n = lowRanks(h).length;
  if (code === 'L') return lowestDistinct(h, n >= 5 ? 4 : Math.max(1, n));
  if (code === 'M') return n === 4 ? lowestDistinct(h, 3) : null;
  if (code === 'H') {
    // only when there is something to draw to for high: a pair or better, or a four-card flush / straight
    if (highCat(evalHigh(h)) === 0 && !flushDraw(h) && !straightDraw(h)) return null;
    return highKeep(h);
  }
  return null;
}
const sameSet = (a, b) => a.length === b.length && a.every((c) => b.includes(c));
const choiceCache = new Map();
export function drawChoicesArchie(hand) {
  const s = hand.slice().sort((a, b) => a - b);
  let code = 0;
  for (let i = 4; i >= 0; i--) code = code * 52 + s[i];
  let v = choiceCache.get(code);
  if (v) return v;
  v = [];
  for (const k of DRAW_CODES) {
    const keep = keepFor(hand, k);
    if (!keep) continue;
    if (v.some((o) => sameSet(o.keep, keep))) continue;
    v.push({ k, keep, discard: hand.filter((c) => !keep.includes(c)) });
  }
  if (choiceCache.size > 2e6) choiceCache.clear();
  choiceCache.set(code, v);
  return v;
}

// ---------------------------------------------------------------- names
const HN = { F: 'フラッシュ以上', S: 'ストレート', T: 'スリーカード', '2': 'ツーペア', '2h': 'ツーペア（T以上）', Q: 'Q〜Aのペア', r: 'J・Qのペア', q: '9〜Jのペア', p: '8以下のペア（資格なし）', f: 'ストレート・フラッシュの4枚', '0': 'ハイ役なし' };
const HN_LAST = { ...HN, Q: 'K・Aのペア', q: '9・Tのペア' };
const LN = {
  L6: '6以下のロー', L7: '7のロー', L8: '8のロー', L85: '8-5以下のロー', L86: '8-6のロー', L87: '8-7のロー',
  d1a: '5への1枚引き', d1b: '6への1枚引き', d1c: '7・8への1枚引き', d2a: '4以下の3枚（2枚引き）', d2b: '5・6までの3枚（2枚引き）', d2c: '7・8までの3枚（2枚引き）', d3: 'ローの材料なし', '-': 'ローなし'
};
export function labelArchie(b) {
  const [lo, hi] = b.split('/')[0].split('.');
  const last = ['L85', 'L86', 'L87', '-'].includes(lo) || ['2h', 'r'].includes(hi);
  return `ロー: ${LN[lo] || lo} ／ ハイ: ${(last ? HN_LAST : HN)[hi] || hi}`;
}
export const LABELS_ARCHIE = { LN, HN, HN_LAST };

const RN = '23456789TJQKA';
export function describeHigh(h) {
  const v = evalHigh(h), cat = highCat(v);
  const names = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];
  const top = RN[Math.floor(v / P13[4]) % 13];
  if (cat === 1) return `${top}のワンペア`;
  if (cat === 4 || cat === 8) return `${top}ハイの${names[cat]}`;
  if (cat === 0) return `${top}ハイ`;
  return names[cat];
}
export function describeLow(h) {
  const v = evalLow(h);
  if (v === Infinity) return null;
  const L = 'A23456789TJQK';
  return h.map(lr).sort((a, b) => b - a).map((r) => L[r]).join('-');
}
export function describeArchie(h) {
  const lo = describeLow(h);
  const hiOk = qualHigh(evalHigh(h));
  return `ハイ ${describeHigh(h)}${hiOk ? '' : '（資格なし）'} ／ ロー ${lo || 'なし'}`;
}

// ---------------------------------------------------------------- hand-written baseline
const LS = { L6: 0.9, L7: 0.8, L8: 0.66, d1a: 0.56, d1b: 0.5, d1c: 0.4, d2a: 0.42, d2b: 0.36, d2c: 0.3, d3: 0.12, L85: 0.72, L86: 0.66, L87: 0.6, '-': 0 };
const HS = { F: 0.9, S: 0.84, T: 0.76, '2': 0.62, Q: 0.55, q: 0.45, p: 0.22, f: 0.3, '0': 0.08 };
const HS_LAST = { F: 0.96, S: 0.92, T: 0.86, '2h': 0.78, '2': 0.68, Q: 0.62, r: 0.52, q: 0.42, p: 0.12, '0': 0.04 };
export function strengthArchie(b, last) {
  const [lo, hi] = b.split('/')[0].split('.');
  const a = LS[lo] ?? 0, c = (last ? HS_LAST : HS)[hi] ?? 0;
  return Math.min(1, Math.max(a, c) + 0.25 * Math.min(a, c));
}
export function baselineDrawArchie(b) {
  const [lo, hi] = b.split('/')[0].split('.');
  if (lo[0] === 'L' || hi === 'S' || hi === 'F') return 'P';
  if (hi === 'T' || hi === '2') return 'H';
  if (lo.startsWith('d1')) return 'L';
  if (hi === 'Q' || hi === 'q') return 'H';
  if (lo.startsWith('d2')) return 'L';
  if (hi === 'p' || hi === 'f') return 'H';
  return 'L';
}
