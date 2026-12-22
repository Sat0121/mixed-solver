// Hand evaluation for Seven Card Stud Hi-Lo (8 or better).
import { rankOf, suitOf, RANKS } from './cards.js';

// ---- high hand: works for 1..7 cards (straights and flushes need 5+).
// value = cat << 20 | kicker ranks (4 bits each); bigger is better.
// cat: 0 high card, 1 pair, 2 two pair, 3 trips, 4 straight, 5 flush, 6 full house, 7 quads, 8 straight flush
function straightTop(mask) {
  // mask: bit r for rank r (0 = 2 ... 12 = A). Returns top rank of best straight or -1.
  const m = mask | ((mask >> 12) & 1 ? 1 << 13 : 0); // nothing; handled below
  for (let top = 12; top >= 4; top--) {
    const need = 0x1f << (top - 4);
    if ((mask & need) === need) return top;
  }
  // wheel A-2-3-4-5
  if ((mask & 0x100f) === 0x100f) return 3;
  return m < 0 ? -1 : -1;
}
const enc = (cat, ks) => {
  let v = cat;
  for (let i = 0; i < 5; i++) v = (v << 4) | (ks[i] ?? 0);
  return v;
};
export function hiValue(cards) {
  const cnt = new Array(13).fill(0);
  const suitMask = [0, 0, 0, 0];
  const suitN = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) {
    const r = rankOf(c), s = suitOf(c);
    cnt[r]++; mask |= 1 << r; suitMask[s] |= 1 << r; suitN[s]++;
  }
  if (cards.length >= 5) {
    for (let s = 0; s < 4; s++) if (suitN[s] >= 5) {
      const t = straightTop(suitMask[s]);
      if (t >= 0) return enc(8, [t]);
    }
  }
  const quads = [], trips = [], pairs = [], singles = [];
  for (let r = 12; r >= 0; r--) {
    if (cnt[r] === 4) quads.push(r); else if (cnt[r] === 3) trips.push(r); else if (cnt[r] === 2) pairs.push(r); else if (cnt[r] === 1) singles.push(r);
  }
  if (quads.length) {
    const rest = [...trips, ...pairs, ...singles].filter((r) => r !== quads[0]);
    return enc(7, [quads[0], Math.max(-1, ...rest, -1) < 0 ? 0 : Math.max(...rest)]);
  }
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const pr = Math.max(trips[1] ?? -1, pairs[0] ?? -1);
    return enc(6, [trips[0], pr]);
  }
  if (cards.length >= 5) {
    let best = -1;
    for (let s = 0; s < 4; s++) if (suitN[s] >= 5) best = s;
    if (best >= 0) {
      const ks = [];
      for (let r = 12; r >= 0 && ks.length < 5; r--) if (suitMask[best] & (1 << r)) ks.push(r);
      return enc(5, ks);
    }
    const t = straightTop(mask);
    if (t >= 0) return enc(4, [t]);
  }
  if (trips.length) return enc(3, [trips[0], ...singles.slice(0, 2)]);
  if (pairs.length >= 2) {
    const rest = [...pairs.slice(2), ...singles].sort((a, b) => b - a);
    return enc(2, [pairs[0], pairs[1], rest[0] ?? 0]);
  }
  if (pairs.length) return enc(1, [pairs[0], ...singles.slice(0, 3)]);
  return enc(0, singles.slice(0, 5));
}
export const hiCat = (v) => v >> 20;

// ---- low hand (8 or better, ace low, straights/flushes don't count).
// lowRank: A = 1, 2..8 = 2..8, others are not low.
export const lowRank = (c) => { const r = rankOf(c); return r === 12 ? 1 : r <= 6 ? r + 2 : 0; };
// sorted distinct low ranks (ascending)
export function lowRanks(cards) {
  let m = 0;
  for (const c of cards) { const l = lowRank(c); if (l) m |= 1 << l; }
  const out = [];
  for (let l = 1; l <= 8; l++) if (m & (1 << l)) out.push(l);
  return out;
}
// smaller is better; 0 = no qualifying low
export function loValue(cards) {
  const ls = lowRanks(cards);
  if (ls.length < 5) return 0;
  let v = 0;
  for (let i = 4; i >= 0; i--) v = v * 9 + ls[i];
  return v;
}
export function loCards(cards) {
  const ls = lowRanks(cards).slice(0, 5);
  return ls.length === 5 ? ls : null;
}

// ---- what the up cards show (order of action from 4th street on). Bigger = acts first.
export function showValue(up) {
  const cnt = new Array(13).fill(0);
  for (const c of up) cnt[rankOf(c)]++;
  const groups = [];
  for (let r = 12; r >= 0; r--) if (cnt[r]) groups.push([cnt[r], r]);
  groups.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const top = groups[0]?.[0] ?? 0;
  const cat = top === 4 ? 4 : top === 3 ? 3 : top === 2 && groups[1]?.[0] === 2 ? 2 : top === 2 ? 1 : 0;
  let v = cat;
  for (let i = 0; i < 4; i++) v = v * 16 + (groups[i] ? groups[i][1] + 1 : 0);
  return v;
}

// ---- words (Japanese)
const RN = (r) => (r === 8 ? '10' : RANKS[r]);
const CAT_NAMES = ['ハイカード', 'ワンペア', 'ツーペア', 'スリーカード', 'ストレート', 'フラッシュ', 'フルハウス', 'フォーカード', 'ストレートフラッシュ'];
export function describeHi(cards) {
  const v = hiValue(cards);
  const cat = v >> 20;
  const k = [16, 12, 8, 4, 0].map((s) => (v >> s) & 15);
  const name = CAT_NAMES[cat];
  if (cat === 1) return `${name}（${RN(k[0])}）`;
  if (cat === 2) return `${name}（${RN(k[0])}と${RN(k[1])}）`;
  if (cat === 3 || cat === 7) return `${name}（${RN(k[0])}）`;
  if (cat === 6) return `${name}（${RN(k[0])}と${RN(k[1])}）`;
  if (cat === 4 || cat === 8) return `${name}（${RN(k[0])}ハイ）`;
  return `${name}（${RN(k[0])}ハイ）`;
}
const LN = (l) => (l === 1 ? 'A' : String(l));
export function describeLo(cards) {
  const ls = loCards(cards);
  return ls ? `ロー ${ls.slice().reverse().map(LN).join('-')}` : 'ローなし';
}
export const CAT_NAMES_JA = CAT_NAMES;
