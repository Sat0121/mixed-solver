// Hand evaluation, draw policy (which cards to keep for a given draw count)
// and the hand classes ("buckets") the strategy is learned on.
// Lower evaluate() value = stronger hand, for both games.
import { rankOf, suitOf, RANKS } from './cards.js';

const P13 = [1, 13, 169, 2197, 28561, 371293];

// ---------------------------------------------------------------- 2-7 lowball
// Standard high-hand value with A always high and no wheel; lowest wins.
export function eval27(h) {
  const cnt = new Array(13).fill(0);
  let flush = true;
  const s0 = suitOf(h[0]);
  for (const c of h) { cnt[rankOf(c)]++; if (suitOf(c) !== s0) flush = false; }
  const groups = [];
  for (let r = 12; r >= 0; r--) if (cnt[r]) groups.push([cnt[r], r]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let cat;
  const straight = groups.length === 5 && groups[0][1] - groups[4][1] === 4;
  if (straight && flush) cat = 8;
  else if (groups[0][0] === 4) cat = 7;
  else if (groups[0][0] === 3 && groups[1][0] === 2) cat = 6;
  else if (flush) cat = 5;
  else if (straight) cat = 4;
  else if (groups[0][0] === 3) cat = 3;
  else if (groups[0][0] === 2 && groups[1][0] === 2) cat = 2;
  else if (groups[0][0] === 2) cat = 1;
  else cat = 0;
  let v = cat * P13[5];
  for (let i = 0; i < groups.length; i++) v += groups[i][1] * P13[4 - i];
  return v;
}
function made27(h) {
  let m = 0, s0 = h[0] & 3, fl = true, mx = 0, mn = 99;
  for (const c of h) { const r = c >> 2, b = 1 << r; if (m & b) return false; m |= b; if ((c & 3) !== s0) fl = false; if (r > mx) mx = r; if (r < mn) mn = r; }
  return !fl && mx - mn !== 4;
}
const hi27 = (h) => Math.max(...h.map(rankOf)) + 2; // 2..14

// Score of keeping a set of ranks for a draw (lower = better). Average high card
// of all completions (straights count as 15), small lexicographic tiebreak.
const keepMemo = new Float64Array(8192 * 6).fill(NaN);
function keepScoreMask(mask, nNew) {
  const idx = mask * 6 + nNew;
  let v = keepMemo[idx];
  if (v === v) return v;
  const sorted = [];
  for (let r = 12; r >= 0; r--) if (mask & (1 << r)) sorted.push(r);
  const free = [];
  for (let r = 0; r < 13; r++) if (!(mask & (1 << r))) free.push(r);
  let sum = 0, n = 0;
  const pick = [];
  const rec = (start) => {
    if (pick.length === nNew) {
      const all = sorted.concat(pick);
      const mx = Math.max(...all), mn = Math.min(...all);
      sum += (all.length === 5 && mx - mn === 4) ? 15 : mx + 2;
      n++;
      return;
    }
    for (let i = start; i < free.length; i++) { pick.push(free[i]); rec(i + 1); pick.pop(); }
  };
  rec(0);
  let lex = 0;
  for (let i = 0; i < sorted.length; i++) lex += sorted[i] * P13[4 - i];
  v = (n ? sum / n : 0) + lex / P13[5] / 100;
  keepMemo[idx] = v;
  return v;
}
function keepScore27(ranks, nNew) {
  let mask = 0;
  for (const r of ranks) { const b = 1 << r; if (mask & b) return Infinity; mask |= b; }
  return keepScoreMask(mask, nNew);
}

function subsets(arr, m) {
  const out = [];
  const pick = [];
  const rec = (s) => {
    if (pick.length === m) { out.push(pick.slice()); return; }
    for (let i = s; i < arr.length; i++) { pick.push(arr[i]); rec(i + 1); pick.pop(); }
  };
  rec(0);
  return out;
}

function bestKeep27(h, k) {
  if (k === 0) return h.slice();
  if (k === 5) return [];
  let best = null, bs = Infinity;
  for (const sub of subsets(h, 5 - k)) {
    let s = keepScore27(sub.map(rankOf), k);
    if (s === Infinity) continue;
    // tiny tiebreak: avoid keeping four of one suit
    if (sub.length === 4 && sub.every((c) => suitOf(c) === suitOf(sub[0]))) s += 1e-4;
    if (s < bs) { bs = s; best = sub; }
  }
  return best; // null if every subset is paired
}

const hiOf = (cards) => Math.max(...cards.map(rankOf)) + 2;
const RN = (v) => (v === 10 ? 'T' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : v === 14 ? 'A' : String(v));

function bucket27(h, drawsLeft) {
  const made = made27(h);
  const rs = h.map(rankOf).sort((a, b) => b - a).map((r) => r + 2);
  if (drawsLeft === 0) {
    if (!made) return 'X';
    const [a, b] = rs;
    if (a === 7) return b <= 5 ? '75' : '76';
    if (a === 8) return b <= 5 ? '85' : b === 6 ? '86' : '87';
    if (a === 9) return b <= 6 ? '96' : b === 7 ? '97' : '98';
    if (a === 10) return 'T';
    if (a === 11) return 'J';
    return 'Q+';
  }
  const k4 = bestKeep27(h, 1);
  const h4 = k4 ? hiOf(k4) : 99;
  if (made) {
    const [a, b] = rs;
    if (a === 7) return b <= 5 ? '75' : '76';
    if (a === 8) return b <= 5 ? '85' : b === 6 ? '86' : '87';
    if (a === 9) return '9';
    if (a === 10) return h4 <= 8 ? 'Tb' : 'T';
    if (h4 > 10) return 'J+';
    // J+ high "pat" with a real one-card draw: treated as the draw
  }
  if (h4 <= 10) return 'D1-' + (h4 <= 7 ? '7' : RN(h4));
  const k3 = bestKeep27(h, 2);
  const h3 = k3 ? hiOf(k3) : 99;
  if (h3 <= 7) return 'D2-7';
  if (h3 === 8) return 'D2-8';
  if (h3 <= 10) return 'D2-9';
  return 'D3';
}
// Finer classes (abstraction v2): smooth/rough draws, 9 and T split by the second card.
const second = (cards) => cards.map(rankOf).sort((a, b) => b - a)[1] + 2;
function bucket27v2(h, drawsLeft) {
  const b = bucket27(h, drawsLeft);
  const rs = h.map(rankOf).sort((a, b) => b - a).map((r) => r + 2);
  if (drawsLeft === 0) {
    if (b === 'T') return rs[1] <= 7 ? 'T7' : rs[1] === 8 ? 'T8' : 'T9';
    if (b === 'J') return rs[1] <= 8 ? 'J8' : 'J9';
    return b;
  }
  if (b === '9') return rs[1] <= 6 ? '96' : rs[1] === 7 ? '97' : '98';
  if (b.startsWith('D1-')) {
    const k4 = bestKeep27(h, 1);
    const sc = second(k4), top = hiOf(k4);
    const t = Math.min(top, 10);
    return b + (sc <= t - 3 ? 's' : sc === t - 2 ? 'm' : 'r');
  }
  if (b === 'D2-7' || b === 'D2-8') {
    const k3 = bestKeep27(h, 2);
    return b + (second(k3) <= hiOf(k3) - 3 ? 's' : 'r');
  }
  return b;
}
function drawBucket27(h, drawsLeft, ver = 1) {
  const b = ver === 2 ? bucket27v2(h, drawsLeft) : bucket27(h, drawsLeft);
  if (made27(h) && hi27(h) <= 9) {
    const k4 = bestKeep27(h, 1);
    const h4 = k4 ? hiOf(k4) : 99;
    return b + '/' + (h4 <= 7 ? '7' : h4 === 8 ? '8' : '9');
  }
  return b;
}

export const BUCKET_LABELS_27 = {
  '75': '7-5 パット', '76': '7-6 パット', '85': '8-5 パット', '86': '8-6 パット', '87': '8-7 パット',
  '9': '9 パット', '96': '9-6以下', '97': '9-7', '98': '9-8', 'T': 'T パット', 'Tb': 'T パット（崩せる）',
  'J': 'J ハイ', 'Q+': 'Q ハイ以上', 'J+': 'J以上のハイ（崩す候補）',
  'D1-7': '7への1枚引き', 'D1-8': '8への1枚引き', 'D1-9': '9への1枚引き', 'D1-T': 'Tへの1枚引き',
  'D2-7': '7への2枚引き', 'D2-8': '8への2枚引き', 'D2-9': '9以上への2枚引き', 'D3': '3枚以上引き',
  'X': 'ペア以上（ブラフ用）'
};

function describe27(h) {
  const v = eval27(h);
  const cat = Math.floor(v / P13[5]);
  const rs = h.map(rankOf).sort((a, b) => b - a).map((r) => RANKS[r]);
  const names = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];
  return cat === 0 ? rs.join('-') : `${names[cat]}（${rs.join('')}）`;
}

// ---------------------------------------------------------------- Badugi
const lowRank = (c) => (rankOf(c) + 1) % 13; // A=0, 2=1 ... K=12
function badugiSubsetValue(sub) {
  // assumes valid (distinct ranks and suits)
  const rs = sub.map(lowRank).sort((a, b) => b - a);
  let v = (4 - sub.length) * P13[4];
  for (let i = 0; i < rs.length; i++) v += rs[i] * P13[3 - i];
  return v;
}
function validBadugi(sub) {
  let sm = 0, rm = 0;
  for (const c of sub) {
    const sb = 1 << suitOf(c), rb = 1 << rankOf(c);
    if (sm & sb || rm & rb) return false;
    sm |= sb; rm |= rb;
  }
  return true;
}
export function bestBadugi(h) {
  let best = null, bv = Infinity;
  const n = h.length;
  for (let mask = 1; mask < 1 << n; mask++) {
    const sub = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sub.push(h[i]);
    if (!validBadugi(sub)) continue;
    const v = badugiSubsetValue(sub);
    if (v < bv) { bv = v; best = sub; }
  }
  return { cards: best, value: bv, size: best.length };
}
export const evalBadugi = (h) => bestBadugi(h).value;

function bestKeepBadugi(h, k) {
  const m = 4 - k;
  if (m === 0) return [];
  if (m === 4) return h.slice();
  let best = null, bv = Infinity;
  for (const sub of subsets(h, m)) {
    if (!validBadugi(sub)) continue;
    const v = badugiSubsetValue(sub);
    if (v < bv) { bv = v; best = sub; }
  }
  return best;
}
const bHi = (cards) => Math.max(...cards.map(lowRank)) + 1; // A=1 .. K=13

function bucketBadugi(h, drawsLeft) {
  const { cards, size } = bestBadugi(h);
  const hi = bHi(cards);
  if (drawsLeft === 0) {
    if (size === 4) return hi <= 4 ? 'B4' : 'B' + RN(hi);
    if (size === 3) return hi <= 5 ? 'T5' : hi <= 7 ? 'T7' : 'T+';
    return 'X';
  }
  if (size === 4) return hi <= 5 ? 'B5' : hi >= 11 ? 'BJ' : 'B' + RN(hi);
  if (size === 3) return hi <= 4 ? 'T4' : hi >= 8 ? 'T8' : 'T' + hi;
  if (size === 2) return hi <= 3 ? 'W3' : hi <= 5 ? 'W5' : 'W+';
  return 'O';
}
function bucketBadugiV2(h, drawsLeft) {
  const b = bucketBadugi(h, drawsLeft);
  const { cards, size } = bestBadugi(h);
  const rs = cards.map(lowRank).sort((x, y) => y - x).map((r) => r + 1);
  if (size === 4 && ['B7', 'B8', 'B9', 'BT'].includes(b)) return b + (rs[1] <= rs[0] - 3 ? 's' : 'r');
  if (drawsLeft > 0 && size === 3) {
    if (b === 'T8' && rs[0] >= 9) return 'T9';
    if (['T5', 'T6', 'T7'].includes(b)) return b + (rs[1] <= 3 ? 's' : 'r');
  }
  return b;
}
function drawBucketBadugi(h, drawsLeft, ver = 1) {
  const b = ver === 2 ? bucketBadugiV2(h, drawsLeft) : bucketBadugi(h, drawsLeft);
  const { size } = bestBadugi(h);
  if (size === 4) {
    const k3 = bestKeepBadugi(h, 1);
    const h3 = bHi(k3);
    return b + '/' + (h3 <= 4 ? '4' : h3 >= 8 ? '8' : String(h3));
  }
  return b;
}

export const BUCKET_LABELS_BADUGI = {
  B4: 'A-2-3-4', B5: '5バドゥーギ', B6: '6バドゥーギ', B7: '7バドゥーギ', B8: '8バドゥーギ', B9: '9バドゥーギ',
  BT: 'Tバドゥーギ', BJ: 'J以上のバドゥーギ', BQ: 'Qバドゥーギ', BK: 'Kバドゥーギ',
  T4: '4以下の3枚（1枚引き）', T5: '5の3枚（1枚引き）', T6: '6の3枚（1枚引き）', T7: '7の3枚（1枚引き）', T8: '8以上の3枚（1枚引き）',
  'T+': '8以上の3枚', W3: '3以下の2枚（2枚引き）', W5: '4〜5の2枚（2枚引き）', 'W+': '6以上の2枚（2枚引き）', O: '1枚（3枚引き）',
  X: '2枚以下（ブラフ用）'
};

function describeBadugi(h) {
  const { cards, size } = bestBadugi(h);
  const lr = 'A23456789TJQK';
  const rs = cards.map(lowRank).sort((a, b) => b - a).map((r) => lr[r]);
  return size === 4 ? `${rs[0]}バドゥーギ（${rs.join('-')}）` : `${size}枚（${rs.join('-')}）`;
}

// Japanese name of a class, including the v2 suffixes (s = smooth, m = middle, r = rough).
function labelFor(labels, b) {
  const base = b.split('/')[0];
  if (labels[base]) return labels[base];
  const m = base.match(/^(.*?)([smr])$/);
  if (m && labels[m[1]]) return labels[m[1]] + { s: '（なめらか）', m: '（ふつう）', r: '（荒い）' }[m[2]];
  const extra = { '96': '9-6以下パット', '97': '9-7パット', '98': '9-8パット', T7: 'T-7以下', T8: 'T-8', T9: 'T-9', J8: 'J-8以下', J9: 'J-9以上', T9b: '9以上の3枚（1枚引き）' };
  if (base === 'T9' && labels.T8 && labels.T8.includes('3枚')) return '9以上の3枚（1枚引き）';
  return extra[base] || base;
}

// Bucket results are cached: the same hand comes up again and again during training.
function cached(fn, nCards) {
  const cache = new Map();
  return (h, dl, ver = 1) => {
    const s = h.slice().sort((a, b) => a - b);
    let code = 0;
    for (let i = nCards - 1; i >= 0; i--) code = code * 52 + s[i];
    const key = code * 16 + dl * 4 + ver;
    let v = cache.get(key);
    if (v === undefined) {
      if (cache.size > 3e6) cache.clear();
      v = fn(h, dl, ver);
      cache.set(key, v);
    }
    return v;
  };
}

function cachedEval(fn, nCards) {
  const cache = new Map();
  return (h) => {
    let code = 0;
    const s = h.slice().sort((a, b) => a - b);
    for (let i = nCards - 1; i >= 0; i--) code = code * 52 + s[i];
    let v = cache.get(code);
    if (v === undefined) { if (cache.size > 3e6) cache.clear(); v = fn(h); cache.set(code, v); }
    return v;
  };
}
const evalBadugiC = cachedEval(evalBadugi, 4);
const eval27C = cachedEval(eval27, 5);


// ---------------------------------------------------------------- A-5 lowball
// A is always low, straights and flushes do not count. Best hand 5-4-3-2-A (the wheel).
// Pairs are bad: no pair < one pair < two pair < trips < full house < quads. Lowest wins.
const lr5 = (c) => ((c >> 2) + 1) % 13; // A=0, 2=1 ... K=12
export function evalA5(h) {
  const cnt = new Array(13).fill(0);
  for (const c of h) cnt[lr5(c)]++;
  const groups = [];
  for (let r = 12; r >= 0; r--) if (cnt[r]) groups.push([cnt[r], r]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  let cat;
  if (groups[0][0] === 4) cat = 5;
  else if (groups[0][0] === 3 && groups[1][0] === 2) cat = 4;
  else if (groups[0][0] === 3) cat = 3;
  else if (groups[0][0] === 2 && groups[1][0] === 2) cat = 2;
  else if (groups[0][0] === 2) cat = 1;
  else cat = 0;
  let v = cat * P13[5];
  for (let i = 0; i < groups.length; i++) v += groups[i][1] * P13[4 - i];
  return v;
}
const madeA5 = (h) => { let m = 0; for (const c of h) { const b = 1 << lr5(c); if (m & b) return false; m |= b; } return true; };
const hiA5 = (cards) => Math.max(...cards.map(lr5)) + 1; // A=1 .. K=13
const secA5 = (cards) => cards.map(lr5).sort((a, b) => b - a)[1] + 1;
// Keep the lowest (5-k) different ranks: with no straights or flushes this set is at least as good,
// card by card, as any other set of the same size. Null if there aren't enough different ranks.
function bestKeepA5(h, k) {
  if (k === 0) return h.slice();
  if (k === 5) return [];
  const m = 5 - k;
  const seen = new Set(), keep = [];
  for (const c of h.slice().sort((a, b) => lr5(a) - lr5(b) || a - b)) {
    if (seen.has(lr5(c))) continue;
    seen.add(lr5(c)); keep.push(c);
    if (keep.length === m) return keep;
  }
  return null;
}
const RA = (v) => (v === 1 ? 'A' : v === 10 ? 'T' : v === 11 ? 'J' : v === 12 ? 'Q' : v === 13 ? 'K' : String(v));
function madeClassA5(rs, last) {
  const [a, b] = rs;
  if (a === 5) return 'W5';
  if (a === 6) return b <= 4 ? '64' : '65';
  if (a === 7) return b <= 4 ? '74' : b === 5 ? '75' : '76';
  if (a === 8) return b <= 5 ? '85' : b === 6 ? '86' : '87';
  if (a === 9) return last ? (b <= 6 ? '96' : b === 7 ? '97' : '98') : '9';
  if (a === 10) return 'T';
  if (a === 11) return 'J';
  return 'Q+';
}
function bucketA5(h, drawsLeft) {
  const made = madeA5(h);
  const rs = h.map(lr5).sort((a, b) => b - a).map((r) => r + 1);
  if (drawsLeft === 0) return made ? madeClassA5(rs, true) : 'X';
  const k4 = bestKeepA5(h, 1);
  const h4 = k4 ? hiA5(k4) : 99;
  if (made) {
    const a = rs[0];
    if (a <= 9) return madeClassA5(rs, false);
    if (a === 10) return h4 <= 8 ? 'Tb' : 'T';
    if (h4 > 10) return 'J+';
  }
  if (h4 <= 10) return 'D1-' + (h4 <= 5 ? '5' : RA(h4));
  const k3 = bestKeepA5(h, 2);
  const h3 = k3 ? hiA5(k3) : 99;
  if (h3 <= 5) return 'D2-5';
  if (h3 <= 8) return 'D2-' + h3;
  if (h3 <= 10) return 'D2-9';
  return 'D3';
}
function bucketA5v2(h, drawsLeft) {
  const b = bucketA5(h, drawsLeft);
  const rs = h.map(lr5).sort((a, b) => b - a).map((r) => r + 1);
  if (drawsLeft === 0) {
    if (b === 'T') return rs[1] <= 7 ? 'T7' : rs[1] === 8 ? 'T8' : 'T9';
    if (b === 'J') return rs[1] <= 8 ? 'J8' : 'J9';
    return b;
  }
  if (b === '9') return rs[1] <= 6 ? '96' : rs[1] === 7 ? '97' : '98';
  if (b.startsWith('D1-')) {
    const k4 = bestKeepA5(h, 1);
    const sc = secA5(k4), t = Math.min(hiA5(k4), 10);
    return b + (sc <= t - 3 ? 's' : sc === t - 2 ? 'm' : 'r');
  }
  if (b === 'D2-6' || b === 'D2-7' || b === 'D2-8') {
    const k3 = bestKeepA5(h, 2);
    return b + (secA5(k3) <= hiA5(k3) - 3 ? 's' : 'r');
  }
  return b;
}
function drawBucketA5(h, drawsLeft, ver = 1) {
  const b = ver === 2 ? bucketA5v2(h, drawsLeft) : bucketA5(h, drawsLeft);
  if (madeA5(h) && hiA5(h) <= 9) {
    const h4 = hiA5(bestKeepA5(h, 1));
    return b + '/' + (h4 <= 5 ? '5' : h4 >= 9 ? '9' : String(h4));
  }
  return b;
}
export const BUCKET_LABELS_A5 = {
  W5: 'ホイール（5-4-3-2-A）', '64': '6-4 パット', '65': '6-5 パット', '74': '7-4 パット', '75': '7-5 パット', '76': '7-6 パット',
  '85': '8-5以下 パット', '86': '8-6 パット', '87': '8-7 パット', '9': '9 パット', '96': '9-6以下パット', '97': '9-7パット', '98': '9-8パット',
  T: 'T パット', Tb: 'T パット（崩せる）', T7: 'T-7以下', T8: 'T-8', T9: 'T-9', J: 'J ハイ', J8: 'J-8以下', J9: 'J-9以上', 'Q+': 'Q ハイ以上', 'J+': 'J以上のハイ（崩す候補）',
  'D1-5': '5への1枚引き', 'D1-6': '6への1枚引き', 'D1-7': '7への1枚引き', 'D1-8': '8への1枚引き', 'D1-9': '9への1枚引き', 'D1-T': 'Tへの1枚引き',
  'D2-5': '5への2枚引き', 'D2-6': '6への2枚引き', 'D2-7': '7への2枚引き', 'D2-8': '8への2枚引き', 'D2-9': '9以上への2枚引き', D3: '3枚以上引き',
  X: 'ペア以上（ブラフ用）'
};
function describeA5(h) {
  const v = evalA5(h);
  const cat = Math.floor(v / P13[5]);
  const lr = 'A23456789TJQK';
  const rs = h.map(lr5).sort((a, b) => b - a).map((r) => lr[r]);
  const names = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'フルハウス', 'フォーカード'];
  return cat === 0 ? rs.join('-') : `${names[cat]}（${rs.join('')}）`;
}
const evalA5C = cachedEval(evalA5, 5);

// ---------------------------------------------------------------- Archie (high-low split, see archie.js)
import { evalBoth, bucketArchie, drawChoicesArchie, keepFor, labelArchie, describeArchie, DRAW_CODES } from './archie.js';
const cachedArchie = (() => {
  const cache = new Map();
  return (h, dl) => {
    const s = h.slice().sort((a, b) => a - b);
    let code = 0;
    for (let i = 4; i >= 0; i--) code = code * 52 + s[i];
    const key = code * 4 + dl;
    let v = cache.get(key);
    if (v === undefined) { if (cache.size > 3e6) cache.clear(); v = bucketArchie(h, dl); cache.set(key, v); }
    return v;
  };
})();

// ---------------------------------------------------------------- variants
export const VARIANTS = {
  td27: {
    id: 'td27', name: '2-7 トリプルドロー', nCards: 5, drawOptions: [0, 1, 2, 3, 4],
    evaluate: eval27C, bestKeep: bestKeep27,
    bucket: cached((h, dl, ver) => (ver === 2 ? bucket27v2(h, dl) : bucket27(h, dl)), 5),
    drawBucket: cached(drawBucket27, 5),
    describe: describe27, labels: BUCKET_LABELS_27, label: (b) => labelFor(BUCKET_LABELS_27, b), aceHigh: true
  },
  a5td: {
    id: 'a5td', name: 'A-5 トリプルドロー', nCards: 5, drawOptions: [0, 1, 2, 3, 4],
    evaluate: evalA5C, bestKeep: bestKeepA5,
    bucket: cached((h, dl, ver) => (ver === 2 ? bucketA5v2(h, dl) : bucketA5(h, dl)), 5),
    drawBucket: cached(drawBucketA5, 5),
    describe: describeA5, labels: BUCKET_LABELS_A5, label: (b) => labelFor(BUCKET_LABELS_A5, b), aceHigh: false
  },
  archie: {
    id: 'archie', name: 'Archie', nCards: 5, drawOptions: DRAW_CODES, split: true,
    evaluate: (h) => evalBoth(h), bestKeep: keepFor, choices: drawChoicesArchie,
    bucket: (h, dl) => cachedArchie(h, dl),
    drawBucket: (h, dl) => cachedArchie(h, dl),
    describe: describeArchie, labels: {}, label: labelArchie, aceHigh: false
  },
  badugi: {
    id: 'badugi', name: 'バドゥーギ', nCards: 4, drawOptions: [0, 1, 2, 3],
    evaluate: evalBadugiC, bestKeep: bestKeepBadugi,
    bucket: cached((h, dl, ver) => (ver === 2 ? bucketBadugiV2(h, dl) : bucketBadugi(h, dl)), 4),
    drawBucket: cached(drawBucketBadugi, 4),
    describe: describeBadugi, labels: BUCKET_LABELS_BADUGI, label: (b) => labelFor(BUCKET_LABELS_BADUGI, b), aceHigh: false
  }
};

// The "natural" draw count for a hand (what most players would do by default).
export function naturalDraw(variant, hand) {
  if (variant.id === 'badugi') return 4 - bestBadugi(hand).size;
  if (variant.id === 'a5td') {
    const b = bucketA5(hand, 3);
    if (b.startsWith('D1')) return 1;
    if (b.startsWith('D2')) return 2;
    if (b === 'D3') return 3;
    if (b === 'J+') { const k3 = bestKeepA5(hand, 2); return k3 && hiA5(k3) <= 8 ? 2 : 3; }
    return madeA5(hand) ? 0 : 3;
  }
  const b = bucket27(hand, 3);
  if (b.startsWith('D1')) return 1;
  if (b.startsWith('D2')) return 2;
  if (b === 'D3') return 3;
  if (b === 'J+') { const k3 = bestKeep27(hand, 2); return k3 && hiOf(k3) <= 9 ? 2 : 3; }
  return made27(hand) ? 0 : 3;
}

// Draw options the solver considers: stand pat, the natural count, and breaking one more card.
// (all=true lists every legal count, for the input screen.)
const choiceCache = { td27: new Map(), badugi: new Map(), a5td: new Map() };
export function drawChoices(variant, hand, all = false) {
  if (variant.choices) return variant.choices(hand);
  if (!all) {
    const s = hand.slice().sort((a, b) => a - b);
    let code = 0;
    for (let i = s.length - 1; i >= 0; i--) code = code * 52 + s[i];
    const cache = choiceCache[variant.id];
    let v = cache.get(code);
    if (!v) {
      if (cache.size > 2e6) cache.clear();
      v = drawChoicesRaw(variant, hand, false);
      cache.set(code, v);
    }
    // re-map to this hand object's card order is unnecessary: keep/discard are card values
    return v;
  }
  return drawChoicesRaw(variant, hand, true);
}
function drawChoicesRaw(variant, hand, all) {
  const out = [];
  let opts = variant.drawOptions;
  if (!all) {
    const kn = naturalDraw(variant, hand);
    opts = opts.filter((k) => k === 0 || k === kn || k === kn + 1);
  }
  for (const k of opts) {
    const keep = variant.bestKeep(hand, k);
    if (!keep) continue;
    out.push({ k, keep, discard: hand.filter((c) => !keep.includes(c)) });
  }
  return out;
}
