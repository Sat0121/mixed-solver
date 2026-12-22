// N-player (default 7-max) fixed-limit seven card stud (high): engine, information-set keys,
// the hand-written baseline AI ("gen 0") and strategy lookup. Shared by training and the page.
//
// Seats 0..n-1 sit clockwise. Each hand: everyone antes, gets two down cards and one up card.
// The lowest door card brings in (or completes); later streets the best board showing acts first.
import { shuffledDeck, rankOf } from './cards.js';
import { evalHand, boardValue, doorValue, handClass, liveness, boardInfo, threatFrom } from './eval.js';

// Units: small bet = 1. 3rd and 4th street bet 1, 5th to 7th street bet 2.
export const RULES = { ante: 0.15, bringIn: 0.25, small: 1, big: 2, cap: 5 };
export const betSize = (street) => (street <= 4 ? RULES.small : RULES.big);

export function newHand(rng, n = 7, opts = {}) {
  const deck = opts.deck || shuffledDeck(rng);
  const down = [], up = [];
  for (let p = 0; p < n; p++) { down.push([deck[p * 3], deck[p * 3 + 1]]); up.push([deck[p * 3 + 2]]); }
  let bi = 0;
  for (let p = 1; p < n; p++) if (doorValue(up[p][0]) < doorValue(up[bi][0])) bi = p;
  const st = {
    n, rng, deck, dp: n * 3, down, up,
    active: new Array(n).fill(true), acted: new Array(n).fill(false),
    invested: new Array(n).fill(RULES.ante), contrib: new Array(n).fill(0),
    street: 3, toAct: bi, bringIn: bi, opening: true,
    bets: 0, callers: 0, roundAggr: -1, prevAggr: -1, prevBets: 0,
    done: false, result: null, cls: new Array(n).fill(null), cache: {}, log: []
  };
  return st;
}

export const activeCount = (st) => st.active.reduce((a, x) => a + (x ? 1 : 0), 0);
const maxContrib = (st) => Math.max(...st.contrib);

// Actions: i = bring in for the minimum, b = bet (or complete), k = check, c = call, r = raise (or complete), f = fold.
export function legal(st) {
  if (st.done) return [];
  if (st.opening) return ['i', 'b'];
  const p = st.toAct;
  if (maxContrib(st) > st.contrib[p]) return st.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c'];
  return st.bets < RULES.cap ? ['k', 'b'] : ['k'];
}

function clone(st) {
  return {
    ...st, down: st.down.slice(), up: st.up.slice(), active: st.active.slice(), acted: st.acted.slice(),
    invested: st.invested.slice(), contrib: st.contrib.slice(), cls: st.cls.slice()
  };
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
function firstToAct(st) {
  let best = -1, bv = -1;
  for (let q = 0; q < st.n; q++) if (st.active[q]) { const v = boardValue(st.up[q]); if (v > bv) { bv = v; best = q; } }
  return best;
}
function settle(st, winners) {
  const pot = st.invested.reduce((a, b) => a + b, 0);
  const share = pot / winners.length;
  st.done = true;
  st.result = { winners, net: st.invested.map((x, q) => (winners.includes(q) ? share : 0) - x), showdown: activeCount(st) > 1 };
}
function showdown(st) {
  let best = -1, ws = [];
  for (let q = 0; q < st.n; q++) {
    if (!st.active[q]) continue;
    const v = evalHand(st.down[q].concat(st.up[q]));
    if (v > best) { best = v; ws = [q]; } else if (v === best) ws.push(q);
  }
  settle(st, ws);
}
function endRound(st) {
  st.prevAggr = st.roundAggr;
  st.prevBets = st.bets;
  if (st.street === 7) return showdown(st);
  st.street++;
  // deal one card to each player still in, starting left of... (order doesn't matter for the cards' randomness)
  for (let q = 0; q < st.n; q++) {
    if (!st.active[q]) continue;
    const c = st.deck[st.dp++];
    if (st.street === 7) st.down[q] = st.down[q].concat([c]); else st.up[q] = st.up[q].concat([c]);
  }
  st.contrib = new Array(st.n).fill(0); st.bets = 0; st.callers = 0; st.roundAggr = -1;
  st.acted = new Array(st.n).fill(false);
  st.cls = new Array(st.n).fill(null);
  st.cache = {};
  st.toAct = firstToAct(st);
}

export function apply(st, a, opts = {}) {
  const s = clone(st);
  const p = s.toAct;
  if (opts.log) s.log = st.log.concat([{ p, street: s.street, a, bets: s.bets }]);
  s.acted[p] = true;
  if (s.opening) {
    s.opening = false;
    if (a === 'i') { s.contrib[p] = RULES.bringIn; s.invested[p] += RULES.bringIn; }
    else { s.contrib[p] = RULES.small; s.invested[p] += RULES.small; s.bets = 1; s.roundAggr = p; }
    s.toAct = nextSeat(s, p);
    return s;
  }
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
  if (a === 'c') {
    const add = maxContrib(s) - s.contrib[p];
    s.contrib[p] += add; s.invested[p] += add;
    s.callers++;
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
  // b or r (on 3rd street the first raise over a bring-in is the completion)
  s.bets++;
  const target = s.bets * betSize(s.street);
  s.invested[p] += target - s.contrib[p];
  s.contrib[p] = target;
  s.roundAggr = p;
  s.callers = 0;
  s.acted = s.acted.map((x, q) => q === p);
  s.toAct = nextSeat(s, p);
  return s;
}

// ------------------------------------------------------------ information sets
const cap = (x, m) => (x >= m ? String(m) : String(x));
export function classOf(st, p) {
  if (st.cls[p] === null) st.cls[p] = handClass(st.down[p], st.up[p], st.street);
  return st.cls[p];
}
// players still to act after p in this betting round (clockwise order, everyone still in)
function afterMe(st, p) {
  const out = [];
  if (st.opening) return out;
  // seats after p (clockwise) who still have to act on the current bet are "behind" me
  const m = maxContrib(st);
  for (let i = 1; i < st.n; i++) {
    const q = (p + i) % st.n;
    if (!st.active[q]) continue;
    if (st.acted[q] && st.contrib[q] === m) continue;
    out.push(q);
  }
  return out;
}
// Per-street values that don't change within the street; shared by all states of that street
// (the object is passed along unchanged by clone()).
function streetCache(st) {
  const c = st.cache;
  if (!c.bi) {
    c.bi = st.up.map(boardInfo);
    c.mv = st.down.map((d, q) => evalHand(d.concat(st.up[q])));
    c.live = new Array(st.n).fill(null);
  }
  return c;
}
export function features(st) {
  const p = st.toAct;
  const c = streetCache(st);
  let opp = 0;
  const infos = [];
  for (let q = 0; q < st.n; q++) if (q !== p && st.active[q]) { opp++; infos.push(c.bi[q]); }
  if (c.live[p] === null) {
    const otherUps = [];
    for (let q = 0; q < st.n; q++) if (q !== p) for (const x of st.up[q]) otherUps.push(x);
    c.live[p] = liveness(st.down[p], st.up[p], otherUps, st.street);
  }
  const behind = st.opening ? [] : afterMe(st, p);
  const f = { street: st.street, cls: classOf(st, p), opp, after: behind.length, live: c.live[p] };
  if (st.street === 3) {
    const myDoor = rankOf(st.up[p][0]);
    f.hi = behind.filter((q) => rankOf(st.up[q][0]) > myDoor).length;
    f.bi = st.bringIn === p;
  } else {
    f.threat = threatFrom(c.mv[p], infos);
    f.ag = st.prevAggr === -1 ? 'n' : st.prevAggr === p ? 'm' : 'o';
    f.pb = st.prevBets;
  }
  f.opening = st.opening;
  f.bets = st.bets;
  const owe = maxContrib(st) - st.contrib[p];
  f.owe = owe <= 0 ? 0 : st.bets === 0 ? 'q' : Math.round(owe / betSize(st.street));
  f.callers = st.callers;
  return f;
}
// One string per decision. The page's spot screen builds the same string from its form.
export function keyOf(f) {
  const o = cap(f.opp, 3), af = cap(f.after, 2);
  const owe = f.owe === 'q' ? 'q' : cap(f.owe, 2);
  if (f.street === 3) {
    if (f.opening) return `3|${f.cls}|${o}|${f.live}|X`;
    return `3|${f.cls}|${o}${af}|${cap(f.hi, 2)}${f.live}${f.bi ? 'B' : ''}|${f.bets}${owe}${cap(f.callers, 2)}`;
  }
  return `${f.street}|${f.cls}|${o}${af}|${f.threat}${f.live}|${f.ag}${cap(f.pb, 2)}|${f.bets}${owe}${cap(f.callers, 2)}`;
}
export const infoKey = (st) => keyOf(features(st));

// ------------------------------------------------------------ hand-written baseline ("gen 0")
export function strength(cls, street) {
  const base = { FH: 1, FL: 0.95, ST: 0.9, T3: 0.95 };
  let s;
  if (base[cls] !== undefined) s = base[cls];
  else if (cls[0] === 'T') s = cls[1] === 'h' ? 0.87 : 0.82;
  else if (cls[0] === '2') s = { h: 0.74, m: 0.68, l: 0.62 }[cls[1]];
  else if (cls[0] === 'P') s = { h: 0.6, m: 0.46, l: 0.36 }[cls[1]] + (cls[2] === 'b' ? 0.03 : 0);
  else s = { a: 0.26, k: 0.2, j: 0.14, l: 0.08 }[cls[1]];
  if (cls.includes('F4')) s += street <= 5 ? 0.3 : 0.2;
  else if (cls.includes('S4')) s += street <= 5 ? 0.18 : 0.12;
  else if (cls.includes('F3')) s += 0.14;
  else if (cls.includes('S3')) s += 0.06;
  return Math.min(s, 1);
}
export function baselineStrategy(st) {
  const L = legal(st);
  const f = features(st);
  let s = strength(f.cls, f.street) - 0.03 * (f.opp - 1);
  if (f.threat) s -= { n: 0, l: 0.02, p: 0.12, 2: 0.2, 3: 0.3 }[f.threat[0]] + (f.threat[1] ? 0.04 : 0);
  if (f.live === '2') s -= 0.1;
  const probs = new Array(L.length).fill(0);
  const want = (a) => L.indexOf(a);
  let pick;
  if (f.opening) pick = s > 0.7 ? 'b' : 'i';
  else if (s > 0.72) pick = want('r') >= 0 ? 'r' : want('b') >= 0 ? 'b' : 'c';
  else if (s > 0.4) pick = want('k') >= 0 ? 'k' : (f.bets <= 2 ? 'c' : 'f');
  else pick = want('k') >= 0 ? 'k' : f.owe === 'q' && s > 0.25 ? 'c' : 'f';
  let i = want(pick);
  if (i < 0) i = want('c') >= 0 ? want('c') : 0;
  probs[i] = 1;
  return { actions: L, probs };
}

// Nearby situations for keys that were rare in training. Changes cost: callers 1, aggression 1,
// liveness 1, threat draw flag 1, door-card count 1, seats 2 each, threat level 3.
function nearbyKeys(key) {
  const f = key.split('|');
  const out = [];
  const seats = ['10', '11', '12', '20', '21', '22', '30', '31', '32'];
  const sd = (s) => (s === f[2] ? 0 : 2 * ((s[0] !== f[2][0]) + (s[1] !== f[2][1])));
  if (f[0] === '3') {
    if (f[4] === 'X') {
      for (const o of '123') for (const lv of '-012') { const k = [f[0], f[1], o, lv, 'X'].join('|'); if (k !== key) out.push({ k, d: 2 * (o !== f[2]) + (lv !== f[3]) }); }
      return out.sort((x, y) => x.d - y.d);
    }
    const [hi0, lv0] = f[3]; const bi = f[3].endsWith('B') ? 'B' : '';
    const [bets, owe, cl] = f[4];
    for (const se of seats) for (const hi of '012') for (const lv of '-012') for (const c of '012') {
      const k = [f[0], f[1], se, hi + lv + bi, bets + owe + c].join('|');
      if (k !== key) out.push({ k, d: sd(se) + (hi !== hi0) + (lv !== lv0) + (c !== cl) });
    }
    return out.sort((x, y) => x.d - y.d);
  }
  const t0 = f[3].slice(0, -1), lv0 = f[3].slice(-1);
  const [bets, owe, cl] = f[5];
  const threats = ['n', 'nd', 'l', 'ld', 'p', 'pd', '2', '2d', '3', '3d'];
  for (const se of seats) for (const t of threats) for (const ag of ['n0', 'm1', 'm2', 'o1', 'o2']) for (const c of '012') {
    const k = [f[0], f[1], se, t + lv0, ag, bets + owe + c].join('|');
    if (k === key) continue;
    const dt = t === t0 ? 0 : t[0] === t0[0] ? 1 : 3;
    out.push({ k, d: sd(se) + dt + (ag[0] !== f[4][0]) + (ag[1] !== f[4][1]) + (c !== cl) });
  }
  return out.sort((x, y) => x.d - y.d);
}

function rowsFor(table, key) {
  if (!table) return null;
  if (table.s[key]) return { rows: [table.s[key]], near: false };
  if (!table._near) Object.defineProperty(table, '_near', { value: new Map(), enumerable: false });
  if (table._near.has(key)) return table._near.get(key);
  const cands = nearbyKeys(key).filter((c) => table.s[c.k]);
  let r = null;
  if (cands.length) { const d0 = cands[0].d; r = { rows: cands.filter((c) => c.d === d0).map((c) => table.s[c.k]), near: true }; }
  table._near.set(key, r);
  return r;
}
export function strategyForKey(table, key, L) {
  const found = rowsFor(table, key);
  if (!found) return null;
  const { rows, near } = found;
  let probs = L.map(() => 0);
  for (const row of rows) L.forEach((a, i) => { probs[i] += row[i] || 0; });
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
