// Hand evaluation for seven card stud (high) and the hand classes used as buckets.
// evalHand works for 1..7 cards: with fewer than 5 cards only pairs/trips/quads count,
// which is exactly how an up-card board is ranked to decide who acts first.
import { rankOf, suitOf, suitRank, RANKS } from './cards.js';

export const CAT = { HIGH: 0, PAIR: 1, TWO: 2, TRIPS: 3, STRAIGHT: 4, FLUSH: 5, FULL: 6, QUADS: 7, SF: 8 };
const B = 13;
const B5 = B ** 5;
export const catOf = (v) => Math.floor(v / B5);

function straightTop(mask) {
  const m = (mask << 1) | ((mask >> 12) & 1); // bit 0 = ace low
  for (let top = 13; top >= 4; top--) if (((m >> (top - 4)) & 31) === 31) return top - 1; // rank of top card (3 = five-high)
  return -1;
}
const POP = new Uint8Array(8192);
for (let i = 1; i < 8192; i++) POP[i] = POP[i >> 1] + (i & 1);
const cnt = new Uint8Array(13);
// value = category * 13^5 + up to five kicker ranks (base 13). Higher is better. No allocations.
export function evalHand(cards) {
  cnt.fill(0);
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0, mask = 0;
  const n = cards.length;
  for (let i = 0; i < n; i++) {
    const c = cards[i], r = c >> 2, bit = 1 << r;
    cnt[r]++; mask |= bit;
    switch (c & 3) { case 0: s0 |= bit; break; case 1: s1 |= bit; break; case 2: s2 |= bit; break; default: s3 |= bit; }
  }
  let fm = 0;
  if (n >= 5) {
    if (POP[s0] >= 5) fm = s0; else if (POP[s1] >= 5) fm = s1; else if (POP[s2] >= 5) fm = s2; else if (POP[s3] >= 5) fm = s3;
    if (fm) { const sf = straightTop(fm); if (sf >= 0) return 8 * B5 + sf * B ** 4; }
  }
  let q = -1, t1 = -1, t2 = -1, p1 = -1, p2 = -1, p3 = -1;
  for (let r = 12; r >= 0; r--) {
    const k = cnt[r];
    if (k === 4) { if (q < 0) q = r; }
    else if (k === 3) { if (t1 < 0) t1 = r; else if (t2 < 0) t2 = r; }
    else if (k === 2) { if (p1 < 0) p1 = r; else if (p2 < 0) p2 = r; else if (p3 < 0) p3 = r; }
  }
  // kickers: highest ranks in mask excluding given ranks
  const kick = (ex, k) => {
    let v = 0, got = 0;
    for (let r = 12; r >= 0 && got < k; r--) if ((ex >> r) & 1 ? false : (mask >> r) & 1) { v = v * B + r; got++; }
    for (; got < k; got++) v *= B;
    return v;
  };
  if (q >= 0) return 7 * B5 + q * B ** 4 + kick(1 << q, 1) * B ** 3;
  if (t1 >= 0 && (t2 >= 0 || p1 >= 0)) return 6 * B5 + t1 * B ** 4 + Math.max(t2, p1) * B ** 3;
  if (fm) { let v = 0, got = 0; for (let r = 12; r >= 0 && got < 5; r--) if ((fm >> r) & 1) { v = v * B + r; got++; } return 5 * B5 + v; }
  if (n >= 5) { const st = straightTop(mask); if (st >= 0) return 4 * B5 + st * B ** 4; }
  if (t1 >= 0) return 3 * B5 + t1 * B ** 4 + kick(1 << t1, 2) * B * B;
  if (p2 >= 0) return 2 * B5 + p1 * B ** 4 + p2 * B ** 3 + kick((1 << p1) | (1 << p2), 1) * B * B;
  if (p1 >= 0) return 1 * B5 + p1 * B ** 4 + kick(1 << p1, 3) * B;
  return kick(0, 5);
}

// Up-card board strength for acting order. Ties on rank go to the higher suit of the top card.
export function boardValue(up) {
  const v = evalHand(up);
  let hs = -1, hr = -1;
  for (const c of up) { const r = rankOf(c); if (r > hr || (r === hr && suitRank(c) > hs)) { hr = r; hs = suitRank(c); } }
  return v * 4 + hs;
}
// Bring-in: lowest door card, suit breaks ties (clubs lowest).
export const doorValue = (c) => rankOf(c) * 4 + suitRank(c);

const R = (r) => (r === 8 ? '10' : RANKS[r]);
export function describe(cards) {
  const v = evalHand(cards);
  const cat = catOf(v);
  const k = []; let x = v; for (let i = 0; i < 5; i++) { k.unshift(x % B); x = Math.floor(x / B); }
  switch (cat) {
    case CAT.SF: return k[0] === 12 ? 'ロイヤルフラッシュ' : `ストレートフラッシュ（${R(k[0])}ハイ）`;
    case CAT.QUADS: return `フォーカード（${R(k[0])}）`;
    case CAT.FULL: return `フルハウス（${R(k[0])}と${R(k[1])}）`;
    case CAT.FLUSH: return `フラッシュ（${R(k[0])}ハイ）`;
    case CAT.STRAIGHT: return `ストレート（${R(k[0])}ハイ）`;
    case CAT.TRIPS: return `スリーカード（${R(k[0])}）`;
    case CAT.TWO: return `ツーペア（${R(k[0])}と${R(k[1])}）`;
    case CAT.PAIR: return `ワンペア（${R(k[0])}）`;
    default: return `${R(k[0])}ハイ`;
  }
}

// ------------------------------------------------------------ hand classes (buckets)
// Built from my own cards only. down = hidden cards, up = face-up cards.
const pg = (r) => (r >= 10 ? 'h' : r >= 7 ? 'm' : 'l'); // pair group: QQ+ / 99-JJ / 22-88
const hg = (r) => (r === 12 ? 'a' : r >= 10 ? 'k' : r >= 8 ? 'j' : 'l'); // top card: A / K-Q / J-T / 9-
function drawTag(cards, street) {
  if (street >= 7) return '';
  const sc = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { sc[suitOf(c)]++; mask |= 1 << rankOf(c); }
  const fl = Math.max(...sc);
  const m = (mask << 1) | ((mask >> 12) & 1);
  let st = 0; // most distinct ranks inside any 5-rank window
  for (let lo = 0; lo <= 9; lo++) { let n = 0; for (let i = 0; i < 5; i++) if (m & (1 << (lo + i))) n++; st = Math.max(st, n); }
  const need = 7 - street; // cards still to come
  if (fl >= 4 && need >= 1) return 'F4';
  if (st >= 4 && need >= 1) return 'S4';
  if (fl === 3 && need >= 2) return 'F3';
  if (st === 3 && need >= 3) return 'S3';
  return '';
}
export function handClass(down, up, street) {
  const all = down.concat(up);
  const v = evalHand(all);
  const cat = catOf(v);
  const top = Math.floor(v / B ** 4) % B;
  if (cat >= CAT.FULL) return 'FH';
  if (cat === CAT.FLUSH) return 'FL';
  if (cat === CAT.STRAIGHT) return 'ST';
  if (cat === CAT.TRIPS) return street === 3 ? 'T3' : 'T' + (top >= 7 ? 'h' : 'l') + (up.filter((c) => rankOf(c) === top).length >= 2 ? 'o' : 'c');
  if (cat === CAT.TWO) {
    const t = drawTag(all, street);
    return '2' + pg(top) + (t === 'F4' ? 'F4' : '');
  }
  if (cat === CAT.PAIR) {
    const nUp = up.filter((c) => rankOf(c) === top).length;
    return 'P' + pg(top) + (nUp === 2 ? 'o' : nUp === 1 ? 's' : 'b') + drawTag(all, street);
  }
  return 'H' + hg(top) + drawTag(all, street);
}
const PAIR_RANK = (cls) => (cls[0] === 'P' ? cls[1] : null);

// What I can see of the others, summed up.
// live: how many of the cards my hand needs are already showing elsewhere (3rd and 4th street).
export function liveness(down, up, otherUps, street) {
  if (street > 4) return '-';
  const mine = down.concat(up);
  const v = evalHand(mine);
  const cat = catOf(v);
  if (cat === CAT.PAIR || cat === CAT.TRIPS) {
    const r = Math.floor(v / B ** 4) % B;
    const n = otherUps.filter((c) => rankOf(c) === r).length;
    return String(Math.min(n, 2));
  }
  const sc = [0, 0, 0, 0];
  for (const c of mine) sc[suitOf(c)]++;
  const fs = sc.indexOf(Math.max(...sc));
  if (sc[fs] >= 3) {
    const n = otherUps.filter((c) => suitOf(c) === fs).length;
    return n <= 1 ? '0' : n <= 3 ? '1' : '2';
  }
  return '-';
}
// threat: the strongest board among players still in, compared with my own made hand.
//  n = nothing showing, l = a pair lower than mine, p = a pair as high as mine or higher (or I have no pair),
//  2 = two pair showing, 3 = trips or better showing; a trailing d = someone shows 3+ suited or 3 close cards.
// Per board: its value and whether it shows a draw (3+ suited, or 3 cards inside 5 ranks).
export function boardInfo(u) {
  let draw = false;
  if (u.length >= 3) {
    const sc = [0, 0, 0, 0]; let mask = 0;
    for (const c of u) { sc[suitOf(c)]++; mask |= 1 << rankOf(c); }
    if (Math.max(...sc) >= 3) draw = true;
    const m = (mask << 1) | ((mask >> 12) & 1);
    for (let lo = 0; lo <= 9 && !draw; lo++) { let n = 0; for (let i = 0; i < 5; i++) if (m & (1 << (lo + i))) n++; if (n >= 3) draw = true; }
  }
  return { v: evalHand(u), draw };
}
export function threatFrom(myValue, infos) {
  let best = 0, draw = false;
  for (const b of infos) { if (b.v > best) best = b.v; if (b.draw) draw = true; }
  const cat = catOf(best);
  let t;
  if (cat >= CAT.TRIPS) t = '3';
  else if (cat === CAT.TWO) t = '2';
  else if (cat === CAT.PAIR) t = myValue >= best && catOf(myValue) >= CAT.PAIR ? 'l' : 'p';
  else t = 'n';
  return t + (draw ? 'd' : '');
}
export function threat(down, up, oppUps) {
  return threatFrom(evalHand(down.concat(up)), oppUps.map(boardInfo));
}

// Short Japanese label for a class key, for the recommendation panel.
export function classLabel(cls) {
  const draw = { F4: '・4枚フラッシュ', S4: '・4枚ストレート', F3: '・3枚フラッシュ', S3: '・3枚ストレート' };
  const tail = (s) => draw[s] || '';
  if (cls === 'FH') return 'フルハウス以上';
  if (cls === 'FL') return 'フラッシュ';
  if (cls === 'ST') return 'ストレート';
  if (cls === 'T3') return 'スリーカード（3枚目まで）';
  if (cls[0] === 'T') return `スリーカード（${cls[1] === 'h' ? '9以上' : '8以下'}・${cls[2] === 'o' ? '2枚見えている' : '隠れている'}）`;
  const G = { h: 'Q以上', m: '9〜J', l: '8以下' };
  if (cls[0] === '2') return `ツーペア（上が${G[cls[1]]}）${tail(cls.slice(2))}`;
  if (cls[0] === 'P') return `ワンペア（${G[cls[1]]}・${{ o: '表に2枚', s: '表に1枚', b: '両方伏せ' }[cls[2]]}）${tail(cls.slice(3))}`;
  const H = { a: 'Aハイ', k: 'K〜Qハイ', j: 'J〜10ハイ', l: '9以下' };
  return `ノーペア（${H[cls[1]]}）${tail(cls.slice(2))}`;
}
export { PAIR_RANK };
