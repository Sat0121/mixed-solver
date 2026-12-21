// Build a game state for "this spot, what should I do?" without replaying a whole hand.
import { RULES, legal } from './game.js';

const betSize = (street) => (street < 2 ? RULES.small : RULES.big);

// Replays a betting history within one round. Returns null if it is not a legal unfinished round.
function replayRound(street, hist) {
  let contrib = street === 0 ? [RULES.sb, RULES.bb] : [0, 0];
  let bets = street === 0 ? 1 : 0;
  let toAct = street === 0 ? 0 : 1;
  let prev = '';
  let aggr = -1;
  for (const a of hist) {
    const o = 1 - toAct;
    const facing = contrib[o] > contrib[toAct];
    const L = facing ? (bets < RULES.cap ? 'fcr' : 'fc') : (bets < RULES.cap ? 'kb' : 'k');
    if (!L.includes(a)) return null;
    if (a === 'f') return null;
    if (a === 'k') { if (prev.length > 0) return null; }
    if (a === 'c') {
      contrib[toAct] = contrib[o];
      if (!(street === 0 && prev === '')) return null;
    }
    if (a === 'b' || a === 'r') { bets++; contrib[toAct] = bets * betSize(street); aggr = toAct; }
    prev += a;
    toAct = o;
  }
  return { contrib, bets, toAct, aggr };
}

// All unfinished histories of a round where player p is to act.
export function roundHistories(street, p) {
  const out = [];
  const rec = (h) => {
    const r = replayRound(street, h);
    if (!r) return;
    if (r.toAct === p) out.push(h);
    for (const a of 'kbcr') rec(h + a);
  };
  rec('');
  return out;
}

export const HIST_WORDS = { k: 'チェック', b: 'ベット', c: 'コール', r: 'レイズ', f: 'フォールド' };
export function histLabel(street, hist) {
  if (!hist) return street === 0 ? '最初のアクション' : 'まだ誰もアクションしていない';
  let p = street === 0 ? 0 : 1;
  return hist.split('').map((a) => {
    const who = p === 0 ? 'BTN' : 'BB';
    p = 1 - p;
    return `${who} ${street === 0 && a === 'c' && who === 'BTN' ? 'リンプ' : street === 0 && a === 'b' ? 'レイズ' : HIST_WORDS[a]}`;
  }).join(' → ');
}

// spot: { v, p, phase: 'bet'|'draw', street (0..3 for bet; for draw, the draw number 1..3),
//         hand, oppDraws: [k...] (opponent's earlier draw counts), oppDrawThis (draw spot, p=0 only),
//         prevAggr: 'me'|'opp'|'none', prevBets, hist }
export function spotState(spot) {
  const { v, p, phase, hand } = spot;
  const o = 1 - p;
  const street = phase === 'draw' ? spot.street - 1 : spot.street;
  const prevAggr = spot.prevAggr === 'me' ? p : spot.prevAggr === 'opp' ? o : -1;
  const draws = [[], []];
  draws[o] = spot.oppDraws.slice();
  const st = {
    v, street, phase, toAct: p, hands: [[], []], deck: [], dp: 0,
    invested: [0, 0], contrib: [0, 0], bets: 0, hist: '', roundAggr: -1,
    prevAggr, prevBets: spot.prevBets ?? 1, draws, drawnThis: [-1, -1], done: false, bk: [null, null, null, null], log: []
  };
  st.hands[p] = hand.slice();
  if (phase === 'draw') {
    if (p === 0 && spot.oppDrawThis !== undefined && spot.oppDrawThis !== null) st.drawnThis[1] = spot.oppDrawThis;
  } else {
    const r = replayRound(street, spot.hist || '');
    if (!r || r.toAct !== p) throw new Error('この順番では手番になりません');
    st.contrib = r.contrib; st.bets = r.bets; st.hist = spot.hist || ''; st.roundAggr = r.aggr;
  }
  return st;
}
export { legal };
