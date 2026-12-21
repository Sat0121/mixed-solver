// No-limit 2-7 single draw: 6-max engine, information-set keys, the hand-written baseline AI
// and strategy-table lookup. Used by training, the practice table and the spot screen.
//
// Seats are numbered by position: 0 = SB, 1 = BB, 2 = UTG, 3 = HJ, 4 = CO, 5 = BTN.
// Before the draw UTG acts first and the BB last; the draw and the last betting round go
// from the SB side, the button last. Every hand starts with equal stacks (cash game), so
// all-ins are always for the same total and no side pots arise.
import { shuffledDeck } from './cards.js';
import { VARIANTS, drawChoices } from './variants.js';

export const V = VARIANTS.td27; // same 2-7 hand values; single draw only changes the structure
export const RULES = {
  n: 6, stack: 100, sb: 0.5, bb: 1,
  open: 3,          // first raise: to 3 BB
  reraise: [0, 3, 2.5], // 3-bet: to 3x the open, 4-bet: to 2.5x the 3-bet, then all-in only
  postRaise: 3,     // after the draw a raise goes to 3x the bet
  commit: 0.5,      // a non-all-in raise that would put more than half the stack in is replaced by all-in
  betSizes: { h: 0.5, p: 1 } // after the draw: half pot, pot (plus all-in)
};
export const POS = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN'];
export const BET_ACTIONS = ['f', 'k', 'c', 'h', 'p', 'r', 'a']; // table rows are indexed by this list
export const DRAW_OPTIONS = [0, 1, 2, 3, 4, 5];

export function newHand(rng, opts = {}) {
  const n = RULES.n;
  const deck = opts.deck || shuffledDeck(rng);
  const hands = [];
  for (let p = 0; p < n; p++) hands.push(deck.slice(p * 5, p * 5 + 5));
  const S = opts.stack || RULES.stack;
  const contrib = new Array(n).fill(0);
  contrib[0] = RULES.sb; contrib[1] = RULES.bb;
  const stack = new Array(n).fill(S);
  stack[0] -= RULES.sb; stack[1] -= RULES.bb;
  return {
    n, S, deck, dp: n * 5, hands, discards: [],
    active: new Array(n).fill(true), acted: new Array(n).fill(false),
    phase: 'bet', street: 0, toAct: 2,
    stack, contrib, invested: contrib.slice(),
    raises: 0, callers: 0, aggr: '', lastAggr: -1, myAct: new Array(n).fill(''),
    preAggr: -1, preRaises: 0, drawn: new Array(n).fill(-1),
    done: false, result: null, bk: new Array(n).fill(null), log: []
  };
}

export const activeCount = (st) => st.active.reduce((a, x) => a + (x ? 1 : 0), 0);
export const potOf = (st) => st.invested.reduce((a, b) => a + b, 0);
const maxContrib = (st) => Math.max(...st.contrib);
// players still in who can still bet
const liveCount = (st) => { let c = 0; for (let q = 0; q < st.n; q++) if (st.active[q] && st.stack[q] > 1e-9) c++; return c; };

function raiseTarget(st) {
  const m = maxContrib(st);
  if (st.street === 0) return st.raises === 0 ? RULES.open : m * (RULES.reraise[st.raises] || 0);
  return m * RULES.postRaise;
}

// Legal actions of the player to act. Betting actions are letters (see BET_ACTIONS),
// draw actions are the number of cards to draw.
export function legal(st) {
  if (st.done) return [];
  const p = st.toAct;
  if (st.phase === 'draw') return drawChoices(V, st.hands[p]).map((d) => d.k);
  const m = maxContrib(st);
  const owe = m - st.contrib[p];
  const total = st.stack[p] + st.contrib[p]; // most this player can have in this round
  const othersLive = liveCount(st) - (st.stack[p] > 1e-9 ? 1 : 0) > 0;
  const out = [];
  if (owe > 1e-9) {
    out.push('f');
    if (st.street === 0 && st.raises === 0) { out.push('r'); return out; } // no limping
    out.push('c');
    if (othersLive && st.stack[p] > owe + 1e-9) {
      const t = raiseTarget(st);
      const committed = st.invested[p] - st.contrib[p] + t;
      if (t > 0 && t < total - 1e-9 && committed <= RULES.commit * st.S + 1e-9) out.push('r');
      out.push('a');
    }
    return out;
  }
  out.push('k');
  if (!othersLive) return out;
  const pot = potOf(st);
  for (const a of ['h', 'p']) {
    const amt = pot * RULES.betSizes[a];
    if (amt < st.stack[p] - 1e-9 && st.invested[p] + amt <= RULES.commit * st.S + 1e-9) out.push(a);
  }
  out.push('a');
  return out;
}

function clone(st) {
  return {
    ...st, hands: st.hands.slice(), active: st.active.slice(), acted: st.acted.slice(),
    stack: st.stack.slice(), contrib: st.contrib.slice(), invested: st.invested.slice(),
    myAct: st.myAct.slice(), drawn: st.drawn.slice(), bk: st.bk.slice()
  };
}

// order of play in a betting round, starting after seat p
function nextToAct(st, p) {
  const m = maxContrib(st);
  for (let i = 1; i <= st.n; i++) {
    const q = (p + i) % st.n;
    if (!st.active[q] || st.stack[q] <= 1e-9) continue;
    if (!st.acted[q] || st.contrib[q] < m - 1e-9) return q;
  }
  return -1;
}

function settle(st, winners) {
  const pot = potOf(st);
  const share = pot / winners.length;
  st.done = true;
  st.result = { winners, net: st.invested.map((x, q) => (winners.includes(q) ? share : 0) - x), showdown: activeCount(st) > 1 };
}
function showdown(st) {
  let best = Infinity, ws = [];
  for (let q = 0; q < st.n; q++) {
    if (!st.active[q]) continue;
    const v = V.evaluate(st.hands[q]);
    if (v < best) { best = v; ws = [q]; } else if (v === best) ws.push(q);
  }
  settle(st, ws);
}

function startDraw(st) {
  st.preAggr = st.lastAggr; st.preRaises = st.raises;
  st.phase = 'draw';
  st.bk = new Array(st.n).fill(null);
  st.toAct = st.active.indexOf(true);
}
function startLastRound(st) {
  st.street = 1; st.phase = 'bet';
  st.contrib = new Array(st.n).fill(0); st.raises = 0; st.callers = 0; st.aggr = ''; st.lastAggr = -1;
  st.acted = new Array(st.n).fill(false); st.myAct = new Array(st.n).fill('');
  st.bk = new Array(st.n).fill(null);
  if (liveCount(st) < 2) { showdown(st); return; }
  st.toAct = -1;
  st.toAct = nextToAct(st, st.n - 1);
  if (st.toAct < 0) showdown(st);
}
function endBetting(st) {
  if (st.street === 0) startDraw(st); else showdown(st);
}

export function apply(st, a, opts = {}) {
  const s = clone(st);
  const p = s.toAct;
  if (opts.log) s.log = st.log.concat([{ p, street: s.street, phase: s.phase, a: Array.isArray(a) ? a.length : a }]);
  if (s.phase === 'draw') {
    let discard;
    if (Array.isArray(a)) discard = a;
    else {
      const keep = V.bestKeep(s.hands[p], a);
      discard = s.hands[p].filter((c) => !keep.includes(c));
    }
    const k = discard.length;
    if (s.dp + k > s.deck.length) {
      // the stub ran out (only when many players draw): earlier discards are shuffled in
      const extra = s.discards.slice();
      for (let i = extra.length - 1; i > 0; i--) { const j = (i * 7919 + s.dp * 31) % (i + 1); const t = extra[i]; extra[i] = extra[j]; extra[j] = t; }
      s.deck = s.deck.slice(s.dp).concat(extra); s.dp = 0; s.discards = [];
    }
    const got = s.deck.slice(s.dp, s.dp + k);
    s.dp += k;
    s.discards = s.discards.concat(discard);
    s.hands[p] = s.hands[p].filter((c) => !discard.includes(c)).concat(got);
    s.drawn[p] = k;
    s.bk[p] = null;
    let q = -1;
    for (let i = p + 1; i < s.n; i++) if (s.active[i]) { q = i; break; }
    if (q >= 0) s.toAct = q; else startLastRound(s);
    return s;
  }
  s.acted[p] = true;
  if (a === 'f') {
    s.active[p] = false;
    if (activeCount(s) === 1) { settle(s, [s.active.indexOf(true)]); return s; }
  } else if (a === 'k') {
    // nothing
  } else if (a === 'c') {
    const add = Math.min(maxContrib(s) - s.contrib[p], s.stack[p]);
    s.contrib[p] += add; s.invested[p] += add; s.stack[p] -= add;
    s.callers++;
    s.myAct[p] += 'c';
  } else {
    let target;
    const total = s.stack[p] + s.contrib[p];
    if (a === 'a') target = total;
    else if (a === 'r') target = raiseTarget(s);
    else target = s.contrib[p] + potOf(s) * RULES.betSizes[a]; // h / p: fraction of the pot
    target = Math.min(target, total);
    const add = target - s.contrib[p];
    const wasFacing = maxContrib(s);
    s.contrib[p] = target; s.invested[p] += add; s.stack[p] -= add;
    if (target > wasFacing + 1e-9) {
      s.raises++; s.callers = 0; s.lastAggr = p;
      s.aggr += a === 'a' ? 'a' : a;
      s.acted = s.acted.map((x, q) => q === p);
    } else s.callers++; // an all-in that is not more than a call counts as a call
    s.myAct[p] += 'r';
  }
  const q = nextToAct(s, p);
  if (q < 0) endBetting(s); else s.toAct = q;
  return s;
}

// ------------------------------------------------------------ hand classes
// Pre-draw / draw classes come from the triple-draw abstraction with one draw left.
// After the draw (no draws left) the made hand is split more finely.
function finalBucket(h) {
  const b = V.bucket(h, 0, 2);
  if (b !== 'Q+') return b;
  const top = Math.max(...h.map((c) => c >> 2)) + 2;
  return top === 12 ? 'Q' : top === 13 ? 'K' : 'A';
}
export function bucketOf(st, p) {
  if (st.bk[p] === null) {
    st.bk[p] = st.phase === 'draw' ? V.drawBucket(st.hands[p], 1, 2)
      : st.street === 0 ? V.bucket(st.hands[p], 1, 2) : finalBucket(st.hands[p]);
  }
  return st.bk[p];
}
const EXTRA_LABELS = { Q: 'Q ハイ', K: 'K ハイ', A: 'A ハイ', X: 'ペア以上' };
export const bucketLabel = (b) => EXTRA_LABELS[b] || V.label(b);

// ------------------------------------------------------------ information sets
const cap = (x, m) => (x >= m ? String(m) : String(x));
const dk = (k) => (k === undefined || k < 0 ? '-' : k >= 3 ? '3' : String(k));

export function keyParts(st) {
  const p = st.toAct;
  let opp = 0, after = 0, minDraw = 9, minThis = 9;
  for (let q = 0; q < st.n; q++) {
    if (q === p || !st.active[q]) continue;
    opp++;
    if (st.drawn[q] >= 0) { minDraw = Math.min(minDraw, st.drawn[q]); minThis = Math.min(minThis, st.drawn[q]); }
    if (q > p) after++;
  }
  if (st.street === 0 && st.phase === 'bet') {
    const rank = (q) => (q - 2 + st.n) % st.n;
    after = 0;
    for (let q = 0; q < st.n; q++) if (q !== p && st.active[q] && rank(q) > rank(p)) after++;
  }
  const ag = st.preAggr === -1 ? 'n' : st.preAggr === p ? 'm' : 'o';
  return { p, opp, after, minDraw: minDraw === 9 ? -1 : minDraw, minThis: minThis === 9 ? -1 : minThis, ag };
}

// size of the pot before the draw: 1 = single raised, 2 = 3-bet, 3 = 4-bet or more, A = someone all-in
const potClass = (st) => (st.stack.some((x, q) => st.active[q] && x <= 1e-9) ? 'A' : cap(st.preRaises, 3));
// stack-to-pot ratio after the draw: 0 = under 1, 1 = 1 to 3, 2 = more
function sprClass(st) {
  let eff = 0;
  const me = st.stack[st.toAct];
  for (let q = 0; q < st.n; q++) if (q !== st.toAct && st.active[q]) eff = Math.max(eff, st.stack[q]);
  eff = Math.min(eff, me);
  const r = eff / potOf(st);
  return r < 1 ? '0' : r < 3 ? '1' : '2';
}

export function infoKey(st) {
  const k = keyParts(st);
  const o = cap(k.opp, 3), af = cap(k.after, 2);
  const b = bucketOf(st, k.p);
  if (st.phase === 'draw') return `d|${b}|${o}${af}|${dk(k.minThis)}|${k.ag}${potClass(st)}`;
  const mine = st.myAct[k.p] ? st.myAct[k.p].slice(-1) : '-';
  if (st.street === 0) {
    return `p|${b}|${POS[k.p]}|${o}${af}|${st.raises}${cap(st.callers, 2)}${mine}`;
  }
  const hist = st.aggr.slice(-2) || '-';
  const lastMe = st.lastAggr === k.p ? 'm' : '';
  return `q|${b}|${o}${af}|${dk(k.minDraw)}${dk(st.drawn[k.p])}|${k.ag}${potClass(st)}${sprClass(st)}|${hist}${cap(st.callers, 2)}${lastMe}`;
}

// ------------------------------------------------------------ hand-written baseline ("gen 0")
const ORDER_PRE = ['75', '76', '85', '86', '87', 'D1-7s', 'D1-7m', 'D1-7r', '96', '97', '98', 'D1-8s', 'D1-8m', 'D1-8r', 'Tb', 'T', 'D2-7s', 'D1-9s', 'D1-9m', 'D2-7r', 'D1-9r', 'D1-Ts', 'J+', 'D2-8s', 'D1-Tm', 'D1-Tr', 'D2-8r', 'D2-9', 'D3'];
const ORDER_POST = ['75', '76', '85', '86', '87', '96', '97', '98', 'T7', 'T8', 'T9', 'J8', 'J9', 'Q', 'K', 'A', 'X'];
function strength(st, p) {
  const b = bucketOf(st, p).split('/')[0];
  const ord = st.street === 0 ? ORDER_PRE : ORDER_POST;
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
    const k = /^(7|8|9|T)/.test(b) ? 0 : b.startsWith('D1') ? 1 : b.startsWith('D2') ? 2 : 3;
    let i = L.indexOf(k);
    if (i < 0) i = L.length - 1;
    probs[i] = 1;
    return { actions: L, probs };
  }
  const s = strength(st, p) - 0.04 * (activeCount(st) - 2);
  const has = (a) => L.indexOf(a) >= 0;
  let pick;
  if (s > 0.8) pick = has('r') ? 'r' : has('p') ? 'p' : has('a') && st.raises >= 3 ? 'a' : has('c') ? 'c' : 'k';
  else if (s > 0.55) pick = has('k') ? (st.street === 1 && has('h') ? 'h' : 'k') : st.raises <= 1 || (st.street === 0 && st.raises <= 2) ? (has('c') ? 'c' : 'r') : 'f';
  else pick = has('k') ? 'k' : 'f';
  let i = L.indexOf(pick);
  if (i < 0) i = L.indexOf('k') >= 0 ? L.indexOf('k') : 0;
  probs[i] = 1;
  return { actions: L, probs };
}

// ------------------------------------------------------------ strategy tables
// A table row lists probabilities in BET_ACTIONS order (betting) or DRAW_OPTIONS order (draw).
const rowIndex = (st, a) => (st.phase === 'draw' ? DRAW_OPTIONS.indexOf(a) : BET_ACTIONS.indexOf(a));

// Keys too rare in training: try nearby situations (callers, who acts after me, opponents' draw).
function nearbyKeys(key) {
  const f = key.split('|');
  const out = [];
  if (f[0] === 'p') {
    const [rz, cl, mine] = f[4];
    for (const c of '012') for (const se of ['1' + f[3][1], '2' + f[3][1], '3' + f[3][1], f[3]]) {
      const k = [f[0], f[1], f[2], se, rz + c + mine].join('|');
      if (k !== key) out.push({ k, d: 2 * (c !== cl) + 3 * (se !== f[3]) });
    }
  } else if (f[0] === 'd') {
    for (const se of ['10', '11', '12', '20', '21', '22', '30', '31', '32']) for (const mt of '-0123') for (const ag of ['m', 'o', 'n']) {
      const k = [f[0], f[1], se, mt, ag + f[4][1]].join('|');
      if (k !== key) out.push({ k, d: 3 * ((se[0] !== f[2][0]) + (se[1] !== f[2][1])) + (mt !== f[3]) + 2 * (ag !== f[4][0]) });
    }
  } else {
    const hist = f[5].replace(/[0-9m]+$/, '');
    const tail = f[5].slice(hist.length);
    const cl = tail[0], lm = tail.slice(1);
    for (const se of ['10', '11', '12', '20', '21', '22', '30', '31', '32']) for (const md of '-0123') for (const sp of '012') for (const c of '012') {
      const k = [f[0], f[1], se, md + f[3][1], f[4].slice(0, 2) + sp, hist + c + lm].join('|');
      if (k !== key) out.push({ k, d: 3 * ((se[0] !== f[2][0]) + (se[1] !== f[2][1])) + (md !== f[3][0]) + 2 * (sp !== f[4][2]) + 2 * (c !== cl) });
    }
  }
  return out.sort((x, y) => x.d - y.d);
}

function lookup(table, key) {
  let rows = table && table.s[key] ? [table.s[key]] : null;
  let near = false;
  if (!rows && table) {
    const cands = nearbyKeys(key).filter((c) => table.s[c.k]);
    if (cands.length) { const d0 = cands[0].d; rows = cands.filter((c) => c.d === d0).map((c) => table.s[c.k]); near = true; }
  }
  return { rows, near };
}

export function tableStrategy(table, st) {
  const L = legal(st);
  const key = infoKey(st);
  const { rows, near } = lookup(table, key);
  if (!rows) return { ...baselineStrategy(st), key, missing: true };
  let probs = L.map(() => 0);
  for (const row of rows) L.forEach((a, i) => { probs[i] += row[rowIndex(st, a)] || 0; });
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}

export function sample(probs, rng) {
  let r = rng(), acc = 0;
  for (let i = 0; i < probs.length; i++) { acc += probs[i]; if (r < acc) return i; }
  return probs.length - 1;
}

// amount a betting action puts in (for labels)
export function actionAmount(st, a) {
  const p = st.toAct;
  const total = st.stack[p] + st.contrib[p];
  if (a === 'c') return Math.min(maxContrib(st) - st.contrib[p], st.stack[p]);
  if (a === 'a') return total; // "to" amount
  if (a === 'r') return Math.min(raiseTarget(st), total);
  if (a === 'h' || a === 'p') return Math.min(st.contrib[p] + potOf(st) * RULES.betSizes[a], total);
  return 0;
}

// Spot screen: look up a key built directly from the form (no game state needed).
export function strategyForKey(table, key, L, isDraw) {
  const { rows, near } = lookup(table, key);
  if (!rows) return null;
  let probs = L.map(() => 0);
  for (const row of rows) L.forEach((a, i) => { probs[i] += row[isDraw ? DRAW_OPTIONS.indexOf(a) : BET_ACTIONS.indexOf(a)] || 0; });
  const sum = probs.reduce((a, b) => a + b, 0);
  probs = sum > 0 ? probs.map((x) => x / sum) : probs.map(() => 1 / L.length);
  return { actions: L, probs, key, near };
}
