// Razz (seven card stud, A-5 lowball) engine for 2..7 players, information-set keys,
// the hand-written baseline AI ("generation 0") and strategy-table lookup.
//
// Seats are numbered clockwise from the dealer's left: seat 0 is first to the dealer's left.
// The deal is fixed up front: card i of seat p is deck[i * n + p]. Cards 0 and 1 are down,
// cards 2..5 are up (door card = 2), card 6 (7th street) is down.
import { shuffledDeck } from './cards.js';

export const RULES = { ante: 1, bringIn: 3, small: 10, big: 20, cap: 5 };
export const STREET_NAME = { 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th' };
export const lowRank = (c) => { const r = c >> 2; return r === 12 ? 1 : r + 2; }; // A=1 ... K=13
const RCH = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
export const rankChar = (v) => RCH[v];
const betSize = (street) => (street <= 4 ? RULES.small : RULES.big);
export { betSize };

// ------------------------------------------------------------ hand value
// Lowball score of the best min(5, n) cards (straights and flushes don't count, aces are low).
// Lower is better. Category: 0 no pair, 1 one pair, 2 two pair, 3 trips, 4 full house, 5 quads;
// inside a category the cards are compared like a high hand, but lower wins.
export function lowScore(cards) {
  const cnt = new Int8Array(14);
  for (let i = 0; i < cards.length; i++) cnt[lowRank(cards[i])]++;
  const take = cards.length < 5 ? cards.length : 5;
  const used = new Int8Array(14);
  let n = 0;
  for (let level = 1; n < take; level++) {
    for (let r = 1; r <= 13 && n < take; r++) if (cnt[r] >= level) { used[r]++; n++; }
  }
  // groups ordered by size, then rank (high first)
  const g = [];
  for (let r = 13; r >= 1; r--) if (used[r]) g.push(used[r] * 16 + r);
  g.sort((a, b) => b - a);
  const sizes = g.map((x) => x >> 4);
  let cat = 0;
  if (sizes[0] === 4) cat = 5;
  else if (sizes[0] === 3) cat = sizes[1] === 2 ? 4 : 3;
  else if (sizes[0] === 2) cat = sizes[1] === 2 ? 2 : 1;
  let v = cat;
  let slots = 0;
  for (const x of g) { const r = x & 15; for (let k = 0; k < (cat === 0 ? 1 : 1); k++) { v = v * 14 + r; slots++; } }
  while (slots < 5) { v = v * 14; slots++; }
  return v;
}
// the best five cards, for display
export function bestFive(cards) {
  let best = null, bs = Infinity;
  const n = cards.length;
  if (n <= 5) return cards.slice();
  const idx = [0, 1, 2, 3, 4];
  const rec = (start, pick) => {
    if (pick.length === 5) { const h = pick.map((i) => cards[i]); const s = lowScore(h); if (s < bs) { bs = s; best = h; } return; }
    for (let i = start; i < n; i++) { pick.push(i); rec(i + 1, pick); pick.pop(); }
  };
  rec(0, []);
  void idx;
  return best.sort((a, b) => lowRank(b) - lowRank(a));
}
export function describe(cards) {
  const b = bestFive(cards);
  const s = lowScore(b);
  const cat = Math.floor(s / 14 ** 5);
  const rs = b.map(lowRank).sort((x, y) => y - x);
  const txt = rs.map(rankChar).join('-');
  if (cat === 0) return `${rankChar(rs[0])}ロー（${txt}）`;
  return `${['', 'ワンペア', 'ツーペア', 'スリーカード', 'フルハウス', 'フォーカード'][cat]}（${txt}）`;
}

// ------------------------------------------------------------ dealing and betting
export const nCardsAt = (street) => street; // 3rd street = 3 cards ... 7th = 7
export const isUpIndex = (i) => i >= 2 && i <= 5;
export function cardsOf(st, p, street = st.street) {
  const out = [];
  for (let i = 0; i < street; i++) out.push(st.deck[i * st.n + p]);
  return out;
}
export function upOf(st, p, street = st.street) {
  const out = [];
  for (let i = 2; i < street && i <= 5; i++) out.push(st.deck[i * st.n + p]);
  return out;
}
export const doorOf = (st, p) => st.deck[2 * st.n + p];

function bringInSeat(st) {
  let best = -1, bv = -1;
  for (let p = 0; p < st.n; p++) {
    const c = doorOf(st, p);
    const v = lowRank(c) * 4 + (3 - (c & 3)); // highest rank; ties: spades > hearts > diamonds > clubs
    if (v > bv) { bv = v; best = p; }
  }
  return best;
}
// lowest board acts first from 4th street on; ties go to the seat nearest the dealer's left
function firstToAct(st) {
  let best = -1, bs = Infinity;
  for (let p = 0; p < st.n; p++) {
    if (!st.active[p]) continue;
    const s = st.bsc[p];
    if (s < bs) { bs = s; best = p; }
  }
  return best;
}
// board scores and classes of every seat for the current street (computed once per street)
function boards(st) {
  st.bsc = new Array(st.n); st.bcl = new Array(st.n);
  for (let p = 0; p < st.n; p++) { const up = upOf(st, p); st.bsc[p] = lowScore(up); st.bcl[p] = boardClass(up); }
}

export function newHand(rng, n = 7, opts = {}) {
  const deck = opts.deck || shuffledDeck(rng);
  const st = {
    n, deck, street: 3,
    active: new Array(n).fill(true), acted: new Array(n).fill(false),
    contrib: new Array(n).fill(0), invested: new Array(n).fill(RULES.ante),
    bets: 0, callers: 0, hist: '', roundAggr: -1, prevAggr: -1, prevBets: 0,
    done: false, result: null, log: [], bk: new Array(n).fill(null)
  };
  boards(st);
  st.bringIn = bringInSeat(st);
  st.first = st.bringIn;
  st.toAct = st.bringIn;
  return st;
}

export const activeCount = (st) => st.active.reduce((a, x) => a + (x ? 1 : 0), 0);
const maxContrib = (st) => { let m = 0; for (const x of st.contrib) if (x > m) m = x; return m; };
export const owed = (st, p = st.toAct) => maxContrib(st) - st.contrib[p];
const bringInPending = (st) => st.street === 3 && st.toAct === st.bringIn && !st.acted[st.bringIn] && maxContrib(st) === 0;

export function legal(st) {
  if (st.done) return [];
  if (bringInPending(st)) return ['b', 'r']; // post the bring-in, or complete
  const facing = owed(st) > 0;
  if (facing) return st.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c'];
  return st.bets < RULES.cap ? ['k', 'b'] : ['k'];
}

function clone(st) {
  return { ...st, active: st.active.slice(), acted: st.acted.slice(), contrib: st.contrib.slice(), invested: st.invested.slice(), bk: st.bk.slice() };
}
function nextSeat(st, p) {
  for (let i = 1; i <= st.n; i++) { const q = (p + i) % st.n; if (st.active[q]) return q; }
  return p;
}
function roundOver(st) {
  const m = maxContrib(st);
  for (let q = 0; q < st.n; q++) if (st.active[q] && (!st.acted[q] || st.contrib[q] !== m)) return false;
  return true;
}
function settle(st, winners) {
  const pot = st.invested.reduce((a, b) => a + b, 0);
  const share = pot / winners.length;
  st.done = true;
  st.result = { winners, net: st.invested.map((x, q) => (winners.includes(q) ? share : 0) - x), showdown: activeCount(st) > 1 };
}
function showdown(st) {
  let best = Infinity, ws = [];
  for (let q = 0; q < st.n; q++) {
    if (!st.active[q]) continue;
    const v = lowScore(cardsOf(st, q, 7));
    if (v < best) { best = v; ws = [q]; } else if (v === best) ws.push(q);
  }
  settle(st, ws);
}
function endRound(st) {
  st.prevAggr = st.roundAggr;
  st.prevBets = st.bets;
  if (st.street === 7) return showdown(st);
  st.street++;
  st.contrib = new Array(st.n).fill(0);
  st.acted = new Array(st.n).fill(false);
  st.bets = 0; st.callers = 0; st.roundAggr = -1; st.hist = '';
  st.bk = new Array(st.n).fill(null);
  boards(st);
  st.first = firstToAct(st);
  st.toAct = st.first;
}

export function apply(st, a, opts = {}) {
  const s = clone(st);
  const p = s.toAct;
  if (opts.log) s.log = st.log.concat([{ p, street: s.street, a, amt: 0 }]);
  s.hist += a;
  s.acted[p] = true;
  if (a === 'f') {
    s.active[p] = false;
    if (activeCount(s) === 1) { settle(s, [s.active.indexOf(true)]); return s; }
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
  if (a === 'k') {
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
  if (a === 'b' && s.street === 3) { // bring-in
    s.contrib[p] = RULES.bringIn; s.invested[p] += RULES.bringIn;
    if (opts.log) s.log[s.log.length - 1].amt = RULES.bringIn;
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
  if (a === 'c') {
    const add = maxContrib(s) - s.contrib[p];
    s.contrib[p] += add; s.invested[p] += add;
    if (opts.log) s.log[s.log.length - 1].amt = s.contrib[p];
    s.callers++;
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
  // 'b' (bet) or 'r' (raise / complete)
  s.bets++;
  const target = s.bets * betSize(s.street);
  s.invested[p] += target - s.contrib[p];
  s.contrib[p] = target;
  if (opts.log) s.log[s.log.length - 1].amt = target;
  s.roundAggr = p;
  s.callers = 0;
  for (let q = 0; q < s.n; q++) s.acted[q] = q === p;
  s.toAct = nextSeat(s, p);
  return s;
}

// ------------------------------------------------------------ abstraction
// Hand class from all of my cards.
//  made low (5 different ranks): M + top card + a letter for the second card, e.g. M8b = 8-6 low
//  not made yet: D + how many different cards 8 or lower + a letter for the highest of them
//  (a = 5 or lower, b = 6, c = 7, d = 8); D0 = nothing 8 or lower. On 7th street without a low: P.
export function handClass(cards) {
  const seen = new Int8Array(14);
  for (const c of cards) seen[lowRank(c)] = 1;
  const D = [];
  for (let r = 1; r <= 13; r++) if (seen[r]) D.push(r);
  if (D.length >= 5) {
    const top = D[4], sec = D[3];
    if (top <= 6) return 'M6';
    if (top === 7) return sec <= 5 ? 'M7a' : 'M7b';
    if (top === 8) return sec <= 5 ? 'M8a' : sec === 6 ? 'M8b' : 'M8c';
    if (top === 9) return sec <= 7 ? 'M9a' : 'M9b';
    if (top === 10) return sec <= 7 ? 'MTa' : 'MTb';
    if (top === 11) return 'MJ';
    return 'MQ';
  }
  if (cards.length >= 7) return 'P';
  let k = 0, hi = 0;
  for (const r of D) if (r <= 8) { k++; hi = r; }
  if (!k) return 'D0';
  return `D${k}${hi <= 5 ? 'a' : hi === 6 ? 'b' : hi === 7 ? 'c' : 'd'}`;
}
// Board quality from the up cards: a = all different and 6 or lower, b = all different and 8 or
// lower, c = one bad card (9 or higher, or a pair), d = two or more bad cards.
export function boardClass(up) {
  const seen = new Int8Array(14);
  let bad = 0, top = 0;
  for (const c of up) {
    const r = lowRank(c);
    if (r > 8 || seen[r]) bad++;
    else if (r > top) top = r;
    seen[r] = 1;
  }
  if (bad >= 2) return 'd';
  if (bad === 1) return 'c';
  return top <= 6 ? 'a' : 'b';
}
const cap = (x, m) => (x >= m ? String(m) : String(x));
const doorClass = (c) => { const r = lowRank(c); return r <= 5 ? 'L' : r <= 8 ? 'M' : 'H'; };

export function keyParts(st) {
  const p = st.toAct;
  const n = st.n;
  const idx = (q) => (q - st.first + n) % n;
  let opp = 0, after = 0;
  for (let q = 0; q < n; q++) {
    if (q === p || !st.active[q]) continue;
    opp++;
    if (idx(q) > idx(p)) after++;
  }
  const kp = {
    street: st.street, hand: null, opp, after,
    ag: st.prevAggr === -1 ? 'n' : st.prevAggr === p ? 'm' : 'o', pb: st.prevBets,
    bets: st.bets, owe: 0, callers: st.callers, bi: false
  };
  const o = owed(st, p);
  kp.owe = o === 0 ? 0 : o < betSize(st.street) ? 'i' : Math.round(o / betSize(st.street));
  if (st.street === 3) {
    kp.bi = p === st.bringIn;
    kp.door = doorClass(doorOf(st, p));
    const myDoor = lowRank(doorOf(st, p));
    let lowAfter = 0, lows = 0;
    for (let q = 0; q < n; q++) {
      if (q === p || !st.active[q]) continue;
      const d = lowRank(doorOf(st, q));
      if (d <= 8) lows++;
      if (idx(q) > idx(p) && d < myDoor) lowAfter++;
    }
    kp.lowAfter = lowAfter; kp.lows = lows;
  } else {
    kp.myB = st.bcl[p];
    let bs = Infinity, bq = -1;
    for (let q = 0; q < n; q++) {
      if (q === p || !st.active[q]) continue;
      if (st.bsc[q] < bs) { bs = st.bsc[q]; bq = q; }
    }
    kp.opB = st.bcl[bq];
    kp.rel = st.bsc[p] <= bs ? '<' : '>';
  }
  return kp;
}
export function fmtKey(k) {
  const bet = `${k.bets >= RULES.cap ? 'C' : cap(k.bets, 3)}${k.owe === 'i' ? 'i' : cap(k.owe, 2)}${cap(k.callers, 1)}`;
  const seats = `${cap(k.opp, 2)}${cap(k.after, 1)}`;
  // on 3rd street how many players are still behind matters more: keep up to 3 of each
  if (k.street === 3) return `3|${k.hand}|${k.bi ? 'B' : '-'}${k.door}${cap(k.lowAfter, 2)}|${cap(k.opp, 3)}${cap(k.after, 3)}|${bet}`;
  return `${k.street}|${k.hand}|${k.rel}${k.opB}|${seats}|${k.ag}|${bet}`;
}
export function bucketOf(st, p) {
  if (st.bk[p] === null) st.bk[p] = handClass(cardsOf(st, p));
  return st.bk[p];
}
export function infoKey(st) {
  const k = keyParts(st);
  k.hand = bucketOf(st, st.toAct);
  return fmtKey(k);
}

// ------------------------------------------------------------ hand-written baseline ("gen 0")
const ORDER = ['M6', 'M7a', 'M7b', 'M8a', 'D4a', 'M8b', 'D4b', 'M8c', 'D4c', 'M9a', 'D3a', 'D4d', 'M9b', 'D3b', 'MTa', 'D3c', 'MTb', 'D3d', 'MJ', 'D2a', 'D2b', 'MQ', 'D2c', 'D2d', 'D1a', 'D1b', 'D1c', 'D1d', 'D0', 'P'];
function strength(st, p) {
  const h = bucketOf(st, p);
  let i = ORDER.indexOf(h);
  if (i < 0) i = ORDER.length;
  let s = 1 - i / ORDER.length;
  if (st.street === 3) s = h === 'D3a' ? 0.95 : h === 'D3b' ? 0.88 : h === 'D3c' ? 0.8 : h === 'D3d' ? 0.68 : h.startsWith('D2') ? 0.4 : 0.15;
  return s;
}
export function baselineStrategy(st) {
  const L = legal(st);
  const p = st.toAct;
  const probs = new Array(L.length).fill(0);
  let s = strength(st, p) - 0.02 * (activeCount(st) - 2);
  if (st.street > 3) { const k = keyParts(st); if (k.rel === '<') s += 0.06; if (k.opB === 'a') s -= 0.08; }
  const want = (a) => L.indexOf(a);
  let pick;
  if (L[0] === 'b' && L[1] === 'r') pick = s > 0.85 ? 'r' : 'b';
  else if (s > 0.78) pick = want('r') >= 0 ? 'r' : want('b') >= 0 ? 'b' : 'c';
  else if (s > 0.5) pick = want('k') >= 0 ? 'k' : (st.bets <= 2 ? 'c' : 'f');
  else pick = want('k') >= 0 ? 'k' : 'f';
  let i = want(pick);
  if (i < 0) i = want('c') >= 0 ? want('c') : 0;
  probs[i] = 1;
  return { actions: L, probs };
}

// ------------------------------------------------------------ strategy table
// Table: { gen, iterations, s: { key: [p per legal action, in legal() order] } }
// Keys that were too rare in training fall back to the nearest seen key with the same street,
// hand class and betting so far (other parts changed, cheapest first).
const PART_W = [0, 0, 2, 1, 1, 3]; // weights per '|' field (street, hand, board/door, seats, ag, bet)
function keyDist(a, b) {
  const fa = a.split('|'), fb = b.split('|');
  let d = 0;
  for (let i = 2; i < fa.length - 1; i++) for (let j = 0; j < Math.max(fa[i].length, fb[i].length); j++) if (fa[i][j] !== fb[i][j]) d += PART_W[i] || 1;
  return d;
}
function indexTable(table) {
  if (table._idx) return table._idx;
  const idx = new Map();
  for (const k of Object.keys(table.s)) {
    const f = k.split('|');
    const g = `${f[0]}|${f[1]}|${f[f.length - 1]}`;
    if (!idx.has(g)) idx.set(g, []);
    idx.get(g).push(k);
  }
  Object.defineProperty(table, '_idx', { value: idx, enumerable: false });
  return idx;
}
export function strategyForKey(table, key, L) {
  let row = table && table.s[key];
  let near = false;
  if (!row && table) {
    const f = key.split('|');
    const cands = indexTable(table).get(`${f[0]}|${f[1]}|${f[f.length - 1]}`) || [];
    let best = null, bd = Infinity;
    for (const c of cands) { const d = keyDist(key, c); if (d < bd) { bd = d; best = c; } }
    if (best) { row = table.s[best]; near = true; }
  }
  if (!row) return null;
  let probs = L.map((_, i) => row[i] || 0);
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}
export function tableStrategy(table, st) {
  const L = legal(st);
  const key = infoKey(st);
  const r = strategyForKey(table, key, L);
  if (!r) return { ...baselineStrategy(st), key, missing: true };
  return r;
}
export function sample(probs, rng) {
  let r = rng(), acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i]; if (r < acc) return i; }
  return probs.length - 1;
}
