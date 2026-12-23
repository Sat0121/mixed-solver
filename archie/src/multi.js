// N-player (default 7-max) fixed-limit triple draw engine, information-set keys and the
// hand-written baseline AI. Used by 7-max training, the practice table and the spot screen.
//
// Seats are numbered by position: 0 = SB, 1 = BB, 2 = UTG, ..., n-1 = BTN.
// Pre-draw the first to act is UTG (seat 2) and the BB acts last; after a draw the SB side acts
// and draws first and the button last.
import { shuffledDeck } from './cards.js';
import { drawChoices } from './variants.js';
import { splitPot, strengthArchie, baselineDrawArchie } from './archie.js';

export const RULES = { sb: 0.5, bb: 1, small: 1, big: 2, cap: 5 };
export const POS_NAMES = {
  7: ['SB', 'BB', 'UTG', 'LJ', 'HJ', 'CO', 'BTN'],
  6: ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'],
  5: ['SB', 'BB', 'UTG', 'CO', 'BTN'],
  4: ['SB', 'BB', 'CO', 'BTN'],
  3: ['SB', 'BB', 'BTN']
};
const betSize = (street) => (street < 2 ? RULES.small : RULES.big);

export function newHand(variant, rng, n = 7, opts = {}) {
  const deck = opts.deck || shuffledDeck(rng);
  const k = variant.nCards;
  const hands = [];
  for (let p = 0; p < n; p++) hands.push(deck.slice(p * k, (p + 1) * k));
  const contrib = new Array(n).fill(0);
  contrib[0] = RULES.sb; contrib[1] = RULES.bb;
  return {
    v: variant, n, rng, deck, dp: n * k, discards: [], hands,
    active: new Array(n).fill(true), acted: new Array(n).fill(false),
    street: 0, phase: 'bet', toAct: n > 2 ? 2 : 0,
    invested: contrib.slice(), contrib, bets: 1, callers: 0, hist: '',
    roundAggr: -1, prevAggr: -1, prevBets: 0,
    draws: hands.map(() => []), drawnThis: new Array(n).fill(-1),
    done: false, result: null, bk: new Array(n).fill(null), log: []
  };
}

export const activeCount = (st) => st.active.reduce((a, x) => a + (x ? 1 : 0), 0);
const maxContrib = (st) => Math.max(...st.contrib);

export function legal(st) {
  if (st.done) return [];
  const p = st.toAct;
  if (st.phase === 'draw') return drawChoices(st.v, st.hands[p]).map((d) => d.k);
  const facing = maxContrib(st) > st.contrib[p];
  if (facing) return st.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c'];
  return st.bets < RULES.cap ? ['k', 'b'] : ['k'];
}

function clone(st) {
  return {
    ...st, hands: st.hands.slice(), active: st.active.slice(), acted: st.acted.slice(),
    invested: st.invested.slice(), contrib: st.contrib.slice(), draws: st.draws.slice(),
    drawnThis: st.drawnThis.slice(), bk: st.bk.slice()
  };
}

// next active seat after p in the order used by the current phase
function nextSeat(st, p) {
  for (let i = 1; i <= st.n; i++) {
    const q = (p + i) % st.n;
    if (st.active[q]) return q;
  }
  return p;
}
function firstPostdraw(st) {
  for (let q = 0; q < st.n; q++) if (st.active[q]) return q;
  return 0;
}

function roundOver(st) {
  const m = maxContrib(st);
  for (let q = 0; q < st.n; q++) if (st.active[q] && (!st.acted[q] || st.contrib[q] !== m)) return false;
  return true;
}

function endRound(st) {
  st.prevAggr = st.roundAggr;
  st.prevBets = st.bets;
  if (st.street === 3) return showdown(st);
  st.phase = 'draw';
  st.bk = new Array(st.n).fill(null);
  st.drawnThis = new Array(st.n).fill(-1);
  st.toAct = firstPostdraw(st);
}

function settle(st, winners) {
  const pot = st.invested.reduce((a, b) => a + b, 0);
  const share = pot / winners.length;
  st.done = true;
  st.result = { winners, net: st.invested.map((x, q) => (winners.includes(q) ? share : 0) - x), showdown: winners.length > 0 && activeCount(st) > 1 };
}
function showdown(st) {
  if (st.v.split) {
    const sp = splitPot(st.hands.map((h, q) => (st.active[q] ? h : null)));
    const pot = st.invested.reduce((a, b) => a + b, 0);
    const winners = sp.share.map((x, q) => (x > 0 ? q : -1)).filter((q) => q >= 0);
    st.done = true;
    st.result = { winners, net: st.invested.map((x, q) => sp.share[q] * pot - x), showdown: true, share: sp.share, hiW: sp.hiW, loW: sp.loW, qH: sp.qH, qL: sp.qL };
    return;
  }
  let best = Infinity, ws = [];
  for (let q = 0; q < st.n; q++) {
    if (!st.active[q]) continue;
    const v = st.v.evaluate(st.hands[q]);
    if (v < best) { best = v; ws = [q]; } else if (v === best) ws.push(q);
  }
  settle(st, ws);
}

function drawCards(st, k) {
  if (st.dp + k > st.deck.length) {
    // stub ran out: shuffle the discards (not this player's, which are added after) into a new stub
    const stub = st.deck.slice(st.dp).concat(shuffle(st.discards, st.rng));
    st.deck = stub; st.dp = 0; st.discards = [];
  }
  const out = st.deck.slice(st.dp, st.dp + k);
  st.dp += k;
  return out;
}
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = (rng() * (i + 1)) | 0; const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

export function apply(st, a, opts = {}) {
  const s = clone(st);
  const p = s.toAct;
  if (opts.log) s.log = st.log.concat([{ p, street: s.street, phase: s.phase, a: Array.isArray(a) ? a.length : a }]);
  if (s.phase === 'draw') {
    let discard;
    if (Array.isArray(a)) discard = a;
    else {
      const keep = s.v.bestKeep(s.hands[p], a);
      discard = s.hands[p].filter((c) => !keep.includes(c));
    }
    const k = discard.length;
    if (opts.log) s.log[s.log.length - 1].a = k;
    const got = k ? drawCards(s, k) : [];
    if (k) s.discards = s.discards.concat(discard);
    s.hands[p] = s.hands[p].filter((c) => !discard.includes(c)).concat(got);
    s.draws[p] = s.draws[p].concat([k]);
    s.drawnThis[p] = k;
    s.bk[p] = null;
    // next drawer
    let q = p;
    let more = false;
    for (let i = p + 1; i < s.n; i++) if (s.active[i]) { q = i; more = true; break; }
    if (more) s.toAct = q;
    else {
      s.street++;
      s.phase = 'bet';
      s.contrib = new Array(s.n).fill(0); s.bets = 0; s.callers = 0; s.hist = ''; s.roundAggr = -1;
      s.acted = new Array(s.n).fill(false);
      s.bk = new Array(s.n).fill(null);
      s.toAct = firstPostdraw(s);
    }
    return s;
  }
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
  if (a === 'c') {
    const add = maxContrib(s) - s.contrib[p];
    s.contrib[p] += add; s.invested[p] += add;
    s.callers++;
    if (roundOver(s)) endRound(s); else s.toAct = nextSeat(s, p);
    return s;
  }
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
const dk = (k) => (k === undefined || k < 0 ? '-' : k >= 3 ? '3' : String(k));

export function bucketOf(st, p) {
  if (st.bk[p] === null) {
    const dl = 3 - st.street;
    st.bk[p] = st.phase === 'draw' ? st.v.drawBucket(st.hands[p], dl, 2) : st.v.bucket(st.hands[p], dl, 2);
  }
  return st.bk[p];
}

// What a player can see, compressed:
//  opponents still in (1, 2, 3+), how many act after me this round (0, 1, 2+), the fewest cards
//  any opponent drew last time (pat = 0), who raised last in the previous round, and for betting:
//  bets so far, bets I owe, callers of the current bet. Before the draw the seat itself is used.
export function keyParts(st) {
  const p = st.toAct;
  let opp = 0, after = 0, minLast = 9, minThis = 9;
  const order = st.street === 0 && st.phase === 'bet' ? null : true;
  for (let q = 0; q < st.n; q++) {
    if (q === p || !st.active[q]) continue;
    opp++;
    const d = st.draws[q];
    if (d.length) minLast = Math.min(minLast, d[d.length - 1 - (st.phase === 'draw' && st.drawnThis[q] >= 0 ? 1 : 0)] ?? 9);
    if (st.phase === 'draw' && st.drawnThis[q] >= 0) minThis = Math.min(minThis, st.drawnThis[q]);
    if (order && q > p) after++;
  }
  if (st.phase === 'bet' && st.street === 0) {
    // pre-draw: seats acting after me = those later in UTG..BTN,SB,BB order that are still in
    const rank = (q) => (q - 2 + st.n) % st.n;
    after = 0;
    for (let q = 0; q < st.n; q++) if (q !== p && st.active[q] && rank(q) > rank(p)) after++;
  }
  const ag = st.prevAggr === -1 ? 'n' : st.prevAggr === p ? 'm' : 'o';
  return { p, opp, after, minLast: minLast === 9 ? -1 : minLast, minThis: minThis === 9 ? -1 : minThis, ag };
}

export function infoKey(st) {
  const k = keyParts(st);
  const o = cap(k.opp, 3), af = cap(k.after, 2);
  if (st.phase === 'draw') {
    return `d${st.street + 1}|${bucketOf(st, k.p)}|${o}${af}|${dk(k.minThis)}${dk(k.minLast)}|${k.ag}${cap(st.prevBets, 2)}`;
  }
  const owe = Math.round((maxContrib(st) - st.contrib[k.p]) / betSize(st.street));
  const where = st.street === 0 ? POS_NAMES[st.n]?.[k.p] ?? String(k.p) : af;
  return `b${st.street}|${bucketOf(st, k.p)}|${o}${where}|${dk(k.minLast)}|${k.ag}${st.street ? cap(st.prevBets, 2) : ''}|${st.bets}${cap(owe, 2)}${cap(st.callers, 2)}`;
}

// ------------------------------------------------------------ hand-written baseline ("gen 0")
const ORDER = {
  td27: ['75', '76', '85', '86', '87', '96', '9', '97', '98', 'D1-7', 'T7', 'T', 'Tb', 'D1-8', 'T8', 'J8', 'D2-7', 'D1-9', 'T9', 'J9', 'J', 'Q+', 'J+', 'D2-8', 'D1-T', 'D2-9', 'D3', 'X'],
  a5td: ['W5', '64', '65', '74', '75', 'D1-5', '76', '85', '86', 'D1-6', '87', '96', '9', '97', '98', 'D1-7', 'T7', 'T', 'Tb', 'T8', 'D1-8', 'J8', 'D2-5', 'T9', 'J9', 'J', 'D2-6', 'D1-9', 'Q+', 'J+', 'D2-7', 'D1-T', 'D2-8', 'D2-9', 'D3', 'X'],
  badugi: ['B4', 'B5', 'B6', 'B7', 'B8', 'T4', 'B9', 'T5', 'BT', 'T6', 'BJ', 'BQ', 'BK', 'T7', 'T8', 'T9', 'T+', 'W3', 'W5', 'W+', 'O', 'X']
};
function strength(st, p) {
  if (st.v.id === 'archie') return strengthArchie(bucketOf(st, p), st.street === 3);
  let b = bucketOf(st, p).split('/')[0];
  const ord = ORDER[st.v.id];
  let i = ord.indexOf(b);
  if (i < 0) i = ord.indexOf(b.replace(/[smr]$/, ''));
  return 1 - (i < 0 ? ord.length : i) / ord.length;
}
export function baselineStrategy(st) {
  const L = legal(st);
  const p = st.toAct;
  const probs = new Array(L.length).fill(0);
  if (st.phase === 'draw') {
    const b = bucketOf(st, p).split('/')[0];
    const dl = 3 - st.street;
    let k;
    if (st.v.id === 'archie') {
      k = baselineDrawArchie(b);
      if (dl === 0) k = 'P';
    } else if (st.v.id === 'a5td') {
      const pat = /^(W5|6|7|8)/.test(b) || (dl === 1 && /^9/.test(b));
      k = pat ? 0 : b.startsWith('D1') ? 1 : b.startsWith('D2') ? 2 : 3;
    } else if (st.v.id === 'td27') {
      const pat = /^(7|8|9)/.test(b) || (dl === 1 && /^T/.test(b));
      k = pat ? 0 : b.startsWith('D1') ? 1 : b.startsWith('D2') ? 2 : 3;
    } else {
      k = /^B/.test(b) ? (/^B(J|Q|K)/.test(b) && dl > 1 ? 1 : 0) : /^T/.test(b) ? 1 : /^W/.test(b) ? 2 : 3;
    }
    let i = L.indexOf(k);
    if (i < 0 && st.v.id === 'archie') {
      const kp = st.v.bestKeep(st.hands[p], k) || [];
      i = drawChoices(st.v, st.hands[p]).findIndex((o) => o.keep.length === kp.length && o.keep.every((c) => kp.includes(c)));
    }
    if (i < 0) i = L.length - 1;
    probs[i] = 1;
    return { actions: L, probs };
  }
  const s = strength(st, p) - 0.03 * (activeCount(st) - 2);
  const want = (a) => L.indexOf(a);
  let pick;
  if (s > 0.78) pick = want('r') >= 0 ? 'r' : want('b') >= 0 ? 'b' : 'c';
  else if (s > 0.5) pick = want('k') >= 0 ? 'k' : (st.bets <= 2 ? 'c' : 'f');
  else pick = want('k') >= 0 ? 'k' : 'f';
  let i = want(pick);
  if (i < 0) i = want('c') >= 0 ? want('c') : 0;
  probs[i] = 1;
  return { actions: L, probs };
}

// Nearby situations for keys that were too rare in training: change the opponents' draw counts
// and the previous round's aggression first, then the number of callers.
function nearbyKeys(key) {
  const f = key.split('|');
  const draws = ['-', '0', '1', '2', '3'];
  const out = [];
  // seats: opponents left / players acting after me (only after the draw starts); changing them costs more
  const seatsOf = (s0) => (f[0] === 'b0' ? [s0] : ['10', '11', '12', '20', '21', '22', '30', '31', '32']);
  const sd = (s) => (s === f[2] ? 0 : 3 * ((s[0] !== f[2][0]) + (s[1] !== f[2][1])));
  if (f[0][0] === 'd') {
    const [mt, ml] = f[3];
    for (const se of seatsOf(f[2])) for (const ag of ['n0', 'm1', 'm2', 'o1', 'o2']) for (const l of draws) {
      const k = [f[0], f[1], se, mt + l, ag].join('|');
      if (k !== key) out.push({ k, d: sd(se) + (l !== ml) + (ag[0] !== f[4][0]) + (ag[1] !== f[4][1]) });
    }
  } else {
    const ags = f[0] === 'b0' ? ['n'] : ['n0', 'm1', 'm2', 'o1', 'o2'];
    const [bets, owe, cl] = f[5];
    for (const se of seatsOf(f[2])) for (const ag of ags) for (const l of draws) for (const c of '012') {
      const k = [f[0], f[1], se, l, ag, bets + owe + c].join('|');
      if (k !== key) out.push({ k, d: sd(se) + (l !== f[3]) + (ag[0] !== f[4][0]) + (ag.length > 1 && ag[1] !== f[4][1]) + 2 * (c !== cl) });
    }
  }
  return out.sort((x, y) => x.d - y.d);
}

export function tableStrategy(table, st) {
  const L = legal(st);
  const key = infoKey(st);
  let rows = table && table.s[key] ? [table.s[key]] : null;
  let near = false;
  if (!rows && table) {
    const cands = nearbyKeys(key).filter((c) => table.s[c.k]);
    if (cands.length) { const d0 = cands[0].d; rows = cands.filter((c) => c.d === d0).map((c) => table.s[c.k]); near = true; }
  }
  if (!rows) return { ...baselineStrategy(st), key, missing: true };
  let probs = L.map(() => 0);
  for (const row of rows) L.forEach((a, i) => { probs[i] += (st.phase === 'draw' ? row[st.v.drawOptions.indexOf(a)] : row[i]) || 0; });
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}

export function sample(probs, rng) {
  let r = rng(), acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i]; if (r < acc) return i; }
  return probs.length - 1;
}

// Spot screen: look up a key built directly from the form (no game state needed).
export function strategyForKey(table, key, L, drawOptions) {
  let rows = table && table.s[key] ? [table.s[key]] : null;
  let near = false;
  if (!rows && table) {
    const cands = nearbyKeys(key).filter((c) => table.s[c.k]);
    if (cands.length) { const d0 = cands[0].d; rows = cands.filter((c) => c.d === d0).map((c) => table.s[c.k]); near = true; }
  }
  if (!rows) return null;
  let probs = L.map(() => 0);
  for (const row of rows) L.forEach((a, i) => { probs[i] += (drawOptions && drawOptions.includes(a) ? row[drawOptions.indexOf(a)] : row[i]) || 0; });
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}
