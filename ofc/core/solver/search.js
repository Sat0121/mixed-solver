import { makeRng, remainingDeck, shuffleInPlace, isJoker } from "../cards.js";
import { applyAction, boardCards, cardCount, emptyBoard, isComplete, legalActions } from "../board.js";
import { evaluateHand } from "../royalties.js";
import { scoreResults } from "../scoring.js";
import { heuristicScore } from "./heuristic.js";
import { hasNet, netValue } from "./net.js";
import { DEFAULT_VALUE_PARAMS, terminalValue, buildModelFromHands } from "./value.js";
const drawSize = (rules) => rules.variant === "pineapple" ? 3 : 1;
function bestFinal(board, drawn, ctx) {
  let best = null;
  for (const a of legalActions(board, drawn)) {
    const nb = applyAction(board, a);
    if (!isComplete(nb)) throw new Error("bestFinal \u306F\u6700\u5F8C\u306E1\u624B\u5C02\u7528\u3067\u3059");
    const v = terminalValue(nb, ctx);
    if (!best || v > best.value) best = { action: a, value: v };
  }
  return best;
}
function policyAction(board, drawn, ctx) {
  const acts = legalActions(board, drawn);
  if (cardCount(board) + acts[0].placements.length === 13) return bestFinal(board, drawn, ctx).action;
  let best = acts[0], bestScore = -Infinity;
  const jk = ctx.rules.jokers;
  const score = hasNet() ? (b) => netValue(b, jk) : heuristicScore;
  for (const a of acts) {
    const s = score(applyAction(board, a));
    if (s > bestScore) {
      bestScore = s;
      best = a;
    }
  }
  return best;
}
function opponentCtx(ctx) {
  return { rules: ctx.rules, params: { ...ctx.params, opponents: 1 } };
}
function valueVsOpponents(me, opps, ctx) {
  const rm = evaluateHand(me, ctx.rules, ctx.inFantasyland ?? false);
  let pts = 0;
  for (const o of opps) pts += scoreResults(rm, evaluateHand(o, ctx.rules), ctx.rules).points;
  const fl = rm.fantasylandCards ? ctx.params.fantasylandValue[rm.fantasylandCards] ?? 0 : 0;
  return pts + fl;
}
function rolloutVs(board, opps, deck, ctx) {
  const k = drawSize(ctx.rules);
  const octx = opponentCtx(ctx);
  let me = board, pos = 0;
  const os = opps.map((o) => o);
  while (!isComplete(me) || os.some((o) => !isComplete(o))) {
    for (let i = 0; i < os.length; i++) {
      if (isComplete(os[i])) continue;
      const n = cardCount(os[i]) === 0 ? 5 : k;
      const drawn = deck.slice(pos, pos + n);
      pos += n;
      os[i] = applyAction(os[i], policyAction(os[i], drawn, octx));
    }
    if (!isComplete(me)) {
      const drawn = deck.slice(pos, pos + k);
      pos += k;
      me = applyAction(me, policyAction(me, drawn, ctx));
    }
  }
  return valueVsOpponents(me, os, ctx);
}
function rollout(board, deck, ctx) {
  const k = drawSize(ctx.rules);
  let b = board, pos = 0;
  while (!isComplete(b)) {
    const drawn = deck.slice(pos, pos + k);
    pos += k;
    b = applyAction(b, policyAction(b, drawn, ctx));
  }
  return terminalValue(b, ctx);
}
function* combos3(arr) {
  for (let i = 0; i < arr.length; i++)
    for (let j = i + 1; j < arr.length; j++)
      for (let l = j + 1; l < arr.length; l++) yield [arr[i], arr[j], arr[l]];
}
function exactExpectation(board, deck, ctx) {
  let sum = 0, n = 0;
  if (drawSize(ctx.rules) === 1) {
    for (const c of deck) {
      sum += bestFinal(board, [c], ctx).value;
      n++;
    }
  } else {
    for (const d of combos3(deck)) {
      sum += bestFinal(board, d, ctx).value;
      n++;
    }
  }
  return sum / n;
}
function solveTurnNet(input, opts) {
  const { ctx } = opts;
  const rng = makeRng(opts.seed ?? 12345);
  const opps = input.opponents ?? [];
  const known = [...boardCards(input.board), ...input.drawn, ...input.dead ?? [], ...opps.flatMap(boardCards)];
  const deck = remainingDeck(known, ctx.rules.jokers);
  const k = drawSize(ctx.rules);
  const acts = legalActions(input.board, input.drawn);
  const results = acts.map((action) => ({ action, ev: 0, stderr: 0, samples: 0, exact: false }));
  const samples = Math.max(6, Math.round((opts.rollouts ?? 200) / 10));
  const draws = Array.from({ length: samples }, () => shuffleInPlace([...deck], rng).slice(0, k));
  const lookahead = [];
  const jokerInPlay = deck.some(isJoker) || known.some(isJoker);
  const budget = opts.exactBudget ?? (jokerInPlay ? 3e4 : 2e5);
  for (let i = 0; i < acts.length; i++) {
    const nb = applyAction(input.board, acts[i]);
    if (isComplete(nb)) {
      const ev = opps.length && opps.every(isComplete) ? valueVsOpponents(nb, opps, ctx) : terminalValue(nb, ctx);
      Object.assign(results[i], { ev, exact: true });
    } else if (cardCount(nb) === 13 - (k === 3 ? 2 : 1) && (k === 3 ? deck.length * (deck.length - 1) * (deck.length - 2) / 6 : deck.length) * 9 <= budget) {
      Object.assign(results[i], { ev: exactExpectation(nb, deck, ctx), exact: true });
    } else {
      results[i].ev = netValue(nb, ctx.rules.jokers);
      lookahead.push(i);
    }
  }
  lookahead.sort((a, b) => results[b].ev - results[a].ev);
  for (const i of lookahead.slice(0, 40)) {
    const nb = applyAction(input.board, acts[i]);
    let sum = 0, sq = 0;
    for (const d of draws) {
      let best = -Infinity;
      for (const a2 of legalActions(nb, d)) {
        const b2 = applyAction(nb, a2);
        const v = isComplete(b2) ? terminalValue(b2, ctx) : netValue(b2, ctx.rules.jokers);
        if (v > best) best = v;
      }
      sum += best;
      sq += best * best;
    }
    const n = draws.length, mean = sum / n;
    Object.assign(results[i], { ev: mean, samples: n, stderr: Math.sqrt(Math.max(0, sq / n - mean * mean) / Math.max(1, n - 1)) });
  }
  const looked = new Set(lookahead.slice(0, 40));
  const floor = Math.min(...[...looked].map((i) => results[i].ev), Infinity);
  for (const i of lookahead) if (!looked.has(i)) results[i].ev = Math.min(results[i].ev, floor - 0.01);
  return results.sort((a, b) => b.ev - a.ev);
}
function solveTurn(input, opts) {
  if (hasNet() && !opts.noNet) return solveTurnNet(input, opts);
  const { ctx } = opts;
  const maxRollouts = opts.rollouts ?? 400;
  const rng = makeRng(opts.seed ?? 12345);
  const opps = input.opponents ?? [];
  const vsReal = opps.length > 0;
  const known = [...boardCards(input.board), ...input.drawn, ...input.dead ?? [], ...opps.flatMap(boardCards)];
  const deck = remainingDeck(known, ctx.rules.jokers);
  const acts = legalActions(input.board, input.drawn);
  const results = acts.map((action) => ({ action, ev: 0, stderr: 0, samples: 0, exact: false }));
  const pending = [];
  const sums = new Float64Array(acts.length), sq = new Float64Array(acts.length);
  for (let i = 0; i < acts.length; i++) {
    const nb = applyAction(input.board, acts[i]);
    if (vsReal) {
      if (isComplete(nb) && opps.every(isComplete)) Object.assign(results[i], { ev: valueVsOpponents(nb, opps, ctx), exact: true });
      else pending.push(i);
      continue;
    }
    if (isComplete(nb)) {
      Object.assign(results[i], { ev: terminalValue(nb, ctx), exact: true });
      continue;
    }
    const dk = deck;
    const draws = drawSize(ctx.rules) === 3 ? dk.length * (dk.length - 1) * (dk.length - 2) / 6 : dk.length;
    if (cardCount(nb) === 13 - (drawSize(ctx.rules) === 3 ? 2 : 1) && draws * 9 <= (opts.exactBudget ?? 2e5)) {
      Object.assign(results[i], { ev: exactExpectation(nb, dk, ctx), exact: true });
      continue;
    }
    pending.push(i);
  }
  let alive = pending;
  let batch = Math.max(8, Math.floor(maxRollouts / 8));
  while (alive.length > 0) {
    for (let s = 0; s < batch; s++) {
      const order = shuffleInPlace([...deck], rng);
      for (const i of alive) {
        const nb = applyAction(input.board, acts[i]);
        const v = vsReal ? rolloutVs(nb, opps, order, ctx) : rollout(nb, order, ctx);
        sums[i] += v;
        sq[i] += v * v;
        results[i].samples++;
      }
    }
    for (const i of alive) {
      const n = results[i].samples;
      const mean = sums[i] / n;
      results[i].ev = mean;
      results[i].stderr = n > 1 ? Math.sqrt(Math.max(0, sq[i] / n - mean * mean) / (n - 1)) : Infinity;
    }
    if (alive.every((i) => results[i].samples >= maxRollouts)) break;
    alive.sort((a, b) => results[b].ev - results[a].ev);
    const keep = Math.max(1, Math.ceil(alive.length / 2));
    alive = alive.slice(0, keep).filter((i) => results[i].samples < maxRollouts);
    batch = Math.min(batch * 2, maxRollouts - Math.min(...alive.map((i) => results[i].samples)));
  }
  return results.sort((a, b) => b.ev - a.ev);
}
function simulateHand(rules, rng, ctx) {
  const c = ctx ?? { rules, params: DEFAULT_VALUE_PARAMS };
  const deck = shuffleInPlace(remainingDeck([], rules.jokers), rng);
  let b = emptyBoard(), pos = 5;
  b = applyAction(b, policyAction(b, deck.slice(0, 5), c));
  const k = drawSize(rules);
  while (!isComplete(b)) {
    b = applyAction(b, policyAction(b, deck.slice(pos, pos + k), c));
    pos += k;
  }
  return b;
}
const modelCache = /* @__PURE__ */ new Map();
function defaultOpponentModel(rules, n = 3e3, seed = 7) {
  const key = JSON.stringify([rules, n, seed]);
  const hit = modelCache.get(key);
  if (hit) return hit;
  const rng = makeRng(seed);
  const hands = Array.from({ length: n }, () => simulateHand(rules, rng));
  const m = buildModelFromHands(hands, rules);
  modelCache.set(key, m);
  return m;
}
export {
  bestFinal,
  defaultOpponentModel,
  policyAction,
  simulateHand,
  solveTurn,
  valueVsOpponents
};
