// Seven Card Stud Hi-Lo (8 or better), fixed limit, 7 players.
// Rules picked for this solver (see docs/rules.md):
//   ante 0.2, bring-in 0.3, small bet 1 (3rd/4th street), big bet 2 (5th-7th), cap 5 bets
//   (the completion counts as the first bet). Units are small bets.
//   Bring-in = lowest up card (ace counts high), ties by suit: clubs < diamonds < hearts < spades.
//   From 4th street the best showing hand acts first (ties: lower seat). No big-bet option on an open pair.
//   Cards speak; the pot is split high / low (low must be 8 or better); no low = high takes all.
import { rankOf, suitOf, shuffledDeck } from './cards.js';
import { hiValue, loValue, lowRanks, showValue, lowRank } from './hands.js';

export const RULES = { players: 7, ante: 0.2, bringIn: 0.3, small: 1, big: 2, cap: 5 };
export const STREET_NAMES = { 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th' };
const BRING_SUIT = [3, 2, 1, 0]; // s h d c -> spades highest, clubs lowest
const r2 = (x) => Math.round(x * 1000) / 1000;
export const betSize = (street) => (street <= 4 ? RULES.small : RULES.big);

// ---------------------------------------------------------------- features of one player's own cards
// low class: X none, D3g/D3r three low (top <=6 / 7-8), D4g/D4r four low, B three low on 5th (needs 2 of 2),
//            M6/M7/M8 made low (top card)
export function lowClass(cards) {
  const ls = lowRanks(cards);
  const n = ls.length, k = cards.length;
  if (n >= 5) { const top = ls[4]; return top <= 6 ? 'M6' : top === 7 ? 'M7' : 'M8'; }
  const q = (m) => (ls[m - 1] <= 6 ? 'g' : 'r');
  if (k === 3) return n === 3 ? 'D3' + q(3) : 'X';
  if (k === 4) return n === 4 ? 'D4' + q(4) : n === 3 ? 'D3' + q(3) : 'X';
  if (k === 5) return n === 4 ? 'D4' + q(4) : n === 3 ? 'B' : 'X';
  if (k === 6) return n === 4 ? 'D4' + q(4) : 'X';
  return 'X';
}
// high class: 0 nothing, 1 pair 2-8, 2 pair 9-K, 3 pair of aces, 4 two pair, 5 trips, 6 straight/flush, 7 full house+
export function highClass(cards) {
  const v = hiValue(cards), cat = v >> 20, top = (v >> 16) & 15;
  if (cat === 0) return 0;
  if (cat === 1) return top === 12 ? 3 : top >= 7 ? 2 : 1;
  if (cat === 2) return 4;
  if (cat === 3) return 5;
  if (cat === 4 || cat === 5) return 6;
  return 7;
}
// a flush or straight draw that is still live
export function hasDraw(cards) {
  const k = cards.length, toCome = 7 - k;
  if (toCome <= 0) return false;
  const sn = [0, 0, 0, 0];
  let mask = 0;
  for (const c of cards) { sn[suitOf(c)]++; mask |= 1 << rankOf(c); }
  const ms = Math.max(...sn);
  if (ms + toCome >= 5 && ms >= (k <= 4 ? 3 : 4)) return true;
  const need = k <= 3 ? 3 : 4;
  const m = mask | ((mask >> 12) & 1); // ace also as rank -1 -> bit 0 shift below
  const ext = (mask << 1) | ((mask >> 12) & 1); // bit 0 = ace low, bit r+1 = rank r
  for (let lo = 0; lo <= 9; lo++) {
    const w = (ext >> lo) & 0x1f;
    let bits = 0; for (let x = w; x; x &= x - 1) bits++;
    if (bits >= need) return true;
  }
  return m < 0;
}
export const handCode = (cards) => `${lowClass(cards)}${highClass(cards)}${hasDraw(cards) && highClass(cards) < 6 ? '+' : ''}`;

// what an opponent's up cards look like
export function upHighThreat(up, street) {
  if (street === 3) { const r = rankOf(up[0]); return r === 12 ? 2 : r >= 7 ? 1 : 0; }
  const cat = Math.floor(showValue(up) / 65536);
  return cat >= 2 ? 2 : cat === 1 ? 1 : 0;
}
export function upLowThreat(up, street) {
  if (street === 3) { const l = lowRank(up[0]); return l && l <= 5 ? 2 : l ? 1 : 0; }
  const ls = lowRanks(up);
  const score = ls.length - (up.length - ls.length);
  return score >= 2 ? 2 : score >= 1 ? 1 : 0;
}

// ---------------------------------------------------------------- dealing
// Cards are fixed per seat at the start (equivalent in distribution to dealing round by round),
// so every feature and the showdown can be worked out once per deal.
export function newDeal(rng, n = RULES.players, fixed = null) {
  const deck = shuffledDeck(rng, fixed ? new Set(fixed.flat()) : null);
  const cards = [];
  let i = 0;
  for (let p = 0; p < n; p++) {
    const own = fixed && fixed[p] ? fixed[p].slice() : [];
    while (own.length < 7) own.push(deck[i++]);
    cards.push(own); // [down, down, up3, up4, up5, up6, down7]
  }
  const D = { n, cards, feat: [], up: [], hi: [], lo: [] };
  for (let p = 0; p < n; p++) {
    const c = cards[p];
    D.feat[p] = {}; D.up[p] = {};
    for (let s = 3; s <= 7; s++) {
      const mine = c.slice(0, s);
      const up = c.slice(2, Math.min(s, 6));
      D.feat[p][s] = handCode(mine);
      D.fnum = D.fnum || [];
      (D.fnum[p] = D.fnum[p] || {})[s] = codeNum(D.feat[p][s]);
      D.up[p][s] = { up, show: showValue(up), ht: upHighThreat(up, s), lt: upLowThreat(up, s) };
    }
    D.hi[p] = hiValue(c);
    D.lo[p] = loValue(c);
  }
  return D;
}
export const visibleCards = (st, p, viewer) => {
  const c = st.D.cards[p], s = st.street;
  if (p === viewer || (st.done && st.result.showdown && st.active[p])) return c.slice(0, s);
  return c.slice(0, s).map((x, i) => (i < 2 || i === 6 ? -1 : x));
};

// ---------------------------------------------------------------- state
export function newHand(rng, n = RULES.players, fixed = null) {
  const D = newDeal(rng, n, fixed);
  const st = {
    D, n, street: 3,
    active: new Array(n).fill(true),
    invested: new Array(n).fill(RULES.ante),
    contrib: new Array(n).fill(0),
    level: 0, bets: 0, callers: 0, lastAggr: -1, prevAggr: -1,
    need: new Array(n).fill(true),
    toAct: -1, bringPending: true, order: null,
    done: false, result: null, log: []
  };
  // bring-in: lowest up card (ace high), suit breaks ties
  let bi = 0, bv = Infinity;
  for (let p = 0; p < n; p++) {
    const c = D.cards[p][2], v = rankOf(c) * 4 + BRING_SUIT[suitOf(c)];
    if (v < bv) { bv = v; bi = p; }
  }
  st.bringIn = bi;
  st.order = Array.from({ length: n }, (_, k) => (bi + k) % n);
  st.toAct = bi;
  return st;
}
function clone(st) {
  return {
    ...st,
    active: st.active.slice(), invested: st.invested.slice(), contrib: st.contrib.slice(),
    need: st.need.slice(), log: st.log
  };
}
export const activeCount = (st) => st.active.reduce((a, b) => a + (b ? 1 : 0), 0);
export const owes = (st, p = st.toAct) => r2(st.level - st.contrib[p]);

// f fold, k check, c call, b bet / complete, r raise, i bring-in (the bring-in player's first choice)
export function legal(st) {
  if (st.done) return [];
  if (st.bringPending) return ['i', 'b'];
  const owe = owes(st);
  const canUp = st.bets < RULES.cap;
  if (owe > 0) return canUp ? ['f', 'c', st.bets === 0 ? 'b' : 'r'] : ['f', 'c'];
  return canUp ? ['k', 'b'] : ['k'];
}
export const slotOf = (a) => (a === 'f' ? 0 : a === 'b' || a === 'r' ? 2 : 1);

function nextToAct(st, from) {
  const o = st.order, i0 = o.indexOf(from);
  for (let k = 1; k <= o.length; k++) {
    const q = o[(i0 + k) % o.length];
    if (st.active[q] && st.need[q]) return q;
  }
  return -1;
}
export function apply(st0, a, opts = {}) {
  const st = clone(st0);
  const p = st.toAct;
  if (opts.log) st.log = [...st0.log, { street: st.street, p, a, amt: 0 }];
  const sz = betSize(st.street);
  const put = (x) => { st.contrib[p] = r2(st.contrib[p] + x); st.invested[p] = r2(st.invested[p] + x); };
  st.need[p] = false;
  if (a === 'i') {
    put(RULES.bringIn); st.level = RULES.bringIn; st.bringPending = false;
    st.callers = 0;
    for (let q = 0; q < st.n; q++) if (q !== p && st.active[q]) st.need[q] = true;
  } else if (a === 'b' || a === 'r') {
    const target = r2((st.bets + 1) * sz);
    put(r2(target - st.contrib[p])); st.level = target; st.bets++; st.lastAggr = p; st.callers = 0; st.bringPending = false;
    for (let q = 0; q < st.n; q++) if (q !== p && st.active[q]) st.need[q] = true;
  } else if (a === 'c') {
    put(owes(st, p)); st.callers++;
  } else if (a === 'f') {
    st.active[p] = false;
  }
  if (opts.log) st.log[st.log.length - 1].amt = st.contrib[p];
  if (activeCount(st) === 1) return finish(st, false);
  const nx = nextToAct(st, p);
  if (nx >= 0) { st.toAct = nx; return st; }
  // round over
  if (st.street === 7) return finish(st, true);
  st.street++;
  st.prevAggr = st.lastAggr; st.lastAggr = -1;
  st.contrib = new Array(st.n).fill(0); st.level = 0; st.bets = 0; st.callers = 0;
  st.need = st.active.slice();
  // best showing hand first (7th street: same as 6th)
  const s = Math.min(st.street, 6);
  let first = -1, fv = -1;
  for (let q = 0; q < st.n; q++) if (st.active[q]) { const v = st.D.up[q][s].show; if (v > fv) { fv = v; first = q; } }
  st.order = Array.from({ length: st.n }, (_, k) => (first + k) % st.n);
  st.toAct = first;
  return st;
}
function finish(st, showdown) {
  st.done = true;
  const pot = r2(st.invested.reduce((a, b) => a + b, 0));
  const win = new Array(st.n).fill(0);
  let hiW = [], loW = [];
  if (!showdown) {
    const w = st.active.indexOf(true);
    win[w] = pot; hiW = [w];
  } else {
    let bh = -1, bl = Infinity;
    for (let q = 0; q < st.n; q++) if (st.active[q]) {
      const h = st.D.hi[q]; if (h > bh) { bh = h; hiW = [q]; } else if (h === bh) hiW.push(q);
      const l = st.D.lo[q]; if (l) { if (l < bl) { bl = l; loW = [q]; } else if (l === bl) loW.push(q); }
    }
    const hiPot = loW.length ? pot / 2 : pot, loPot = pot - hiPot;
    for (const q of hiW) win[q] += hiPot / hiW.length;
    for (const q of loW) win[q] += loPot / loW.length;
  }
  st.result = { showdown, pot, hiW, loW, net: win.map((w, q) => r2(w - st.invested[q])), win };
  st.toAct = -1;
  return st;
}

// ---------------------------------------------------------------- information set key
// street | own hand class | opponents left, their strongest high-looking and low-looking boards |
// players acting after me this street | who led the last street | betting so far this street
export function betToken(st, p = st.toAct) {
  if (st.bringPending) return 'B';
  const sz = betSize(st.street);
  const owe = owes(st, p);
  const ow = owe <= 0 ? '0' : st.bets === 0 ? 'i' : owe > sz * 1.01 ? '2' : '1';
  return `${st.bets}${ow}${Math.min(st.callers, 2)}`;
}
export function tableInfo(st, p = st.toAct) {
  let nOpp = 0, ht = 0, lt = 0;
  const s = Math.min(st.street, 6) === 3 && st.street === 3 ? 3 : Math.min(st.street, 6);
  for (let q = 0; q < st.n; q++) if (q !== p && st.active[q]) {
    nOpp++;
    const u = st.D.up[q][st.street === 7 ? 6 : st.street];
    if (u.ht > ht) ht = u.ht;
    if (u.lt > lt) lt = u.lt;
  }
  const i = st.order.indexOf(p);
  let after = 0;
  for (let k = i + 1; k < st.order.length; k++) if (st.active[st.order[k]]) after++;
  void s;
  return { nOpp, ht, lt, after };
}
export function infoKey(st, p = st.toAct) {
  const { nOpp, ht, lt, after } = tableInfo(st, p);
  const ag = st.street === 3 ? 'n' : st.prevAggr < 0 ? 'n' : st.prevAggr === p ? 'm' : 'o';
  return `${st.street}|${st.D.feat[p][st.street]}|${Math.min(nOpp, 3)}${ht}${lt}|${Math.min(after, 2)}|${ag}|${betToken(st, p)}`;
}
// coarser key used when the full one was rarely seen in training
export function coarseKey(st, p = st.toAct) {
  const { nOpp } = tableInfo(st, p);
  const t = betToken(st, p);
  return `${st.street}|${st.D.feat[p][st.street]}|${Math.min(nOpp, 2)}|${t === 'B' ? 'B' : Math.min(+t[0], 2) + t[1]}`;
}
export const keyToCoarse = (k) => {
  const [s, h, o, , , t] = k.split('|');
  return `${s}|${h}|${Math.min(+o[0], 2)}|${t === 'B' ? 'B' : Math.min(+t[0], 2) + t[1]}`;
};

// ---------------------------------------------------------------- numeric key (fast for training)
const LCS = ['X', 'B', 'D3g', 'D3r', 'D4g', 'D4r', 'M6', 'M7', 'M8'];
export function codeNum(code) {
  const m = code.match(/^(X|B|D3g|D3r|D4g|D4r|M6|M7|M8)(\d)(\+?)$/);
  return (LCS.indexOf(m[1]) << 5) | (+m[2] << 1) | (m[3] ? 1 : 0);
}
const codeStr = (n) => `${LCS[n >> 5]}${(n >> 1) & 15}${n & 1 ? '+' : ''}`;
const OW = ['0', 'i', '1', '2'];
// bits: street-3 (3) | code (9) | nOpp (2) | ht (2) | lt (2) | after (2) | ag (2) | B (1) | bets (3) | owe (2) | callers (2)
export function infoNum(st, p = st.toAct) {
  let nOpp = 0, ht = 0, lt = 0;
  const s = st.street === 7 ? 6 : st.street;
  const up = st.D.up;
  for (let q = 0; q < st.n; q++) if (q !== p && st.active[q]) {
    nOpp++;
    const u = up[q][s];
    if (u.ht > ht) ht = u.ht;
    if (u.lt > lt) lt = u.lt;
  }
  const o = st.order;
  let i = 0; while (o[i] !== p) i++;
  let after = 0;
  for (let k = i + 1; k < o.length; k++) if (st.active[o[k]]) after++;
  const ag = st.street === 3 || st.prevAggr < 0 ? 0 : st.prevAggr === p ? 1 : 2;
  let tok;
  if (st.bringPending) tok = 1 << 7;
  else {
    const owe = st.level - st.contrib[p];
    const ow = owe <= 1e-9 ? 0 : st.bets === 0 ? 1 : owe > betSize(st.street) * 1.01 ? 3 : 2;
    tok = (st.bets << 4) | (ow << 2) | (st.callers > 2 ? 2 : st.callers);
  }
  return ((((((((st.street - 3) * 512 + st.D.fnum[p][st.street]) * 4 + (nOpp > 3 ? 3 : nOpp)) * 4 + ht) * 4 + lt) * 4 + (after > 2 ? 2 : after)) * 4 + ag) * 256) + tok;
}
export function numToKey(n) {
  const tok = n % 256; n = Math.floor(n / 256);
  const ag = n % 4; n = Math.floor(n / 4);
  const after = n % 4; n = Math.floor(n / 4);
  const lt = n % 4; n = Math.floor(n / 4);
  const ht = n % 4; n = Math.floor(n / 4);
  const nOpp = n % 4; n = Math.floor(n / 4);
  const code = n % 512; n = Math.floor(n / 512);
  const street = n + 3;
  const bt = tok & 128 ? 'B' : `${tok >> 4}${OW[(tok >> 2) & 3]}${tok & 3}`;
  return `${street}|${codeStr(code)}|${nOpp}${ht}${lt}|${after}|${'nmo'[ag]}|${bt}`;
}
