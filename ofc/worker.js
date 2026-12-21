// 重い計算はここ（画面が固まらないように別スレッドで動かす）
import {
  PROGRESSIVE_PINEAPPLE, PROGRESSIVE_PINEAPPLE_STAY14, DEFAULT_VALUE_PARAMS, solveTurn, solveFantasyland, evaluateHand, terminalValue, policyAction, setNet,
} from "./core/index.js";
import * as W_KEEP from "./core/solver/weights-keep.js";
import * as W_STAY14 from "./core/solver/weights-stay14.js";
import { LEARNED_OPPONENT_MODELS } from "./core/solver/oppmodel.js";
import { solveFantasylandFast } from "./core/solver/flfast.js";

// 30ハンド勝負（1000点持ち）の自己対戦で学習した盤面評価モデルとファンタジーの価値の表を、継続のルールごとに使い分ける
//   keep   = 継続は入ったときの枚数を引き継ぐ（標準）: weights-keep（9世代目）
//   flat14 = 継続は一律14枚（前のルール）: weights-stay14（6世代目）
const SETS = {
  keep: { w: W_KEEP, rules: PROGRESSIVE_PINEAPPLE },
  flat14: { w: W_STAY14, rules: PROGRESSIVE_PINEAPPLE_STAY14 },
};
let netKey = "";
const setFor = (flStay) => SETS[flStay === "14" ? "flat14" : "keep"];
function useNet(flStay) {
  const key = flStay === "14" ? "flat14" : "keep";
  if (key !== netKey) { setNet(SETS[key].w.DEFAULT_NET); netKey = key; }
}
useNet("keep");

function ctxFor(msg) {
  useNet(msg.flStay);
  const set = setFor(msg.flStay);
  const opponents = msg.opponentCount ?? 1;
  const rules = { ...set.rules, jokers: msg.jokers ?? 0 };
  const model = LEARNED_OPPONENT_MODELS[rules.jokers] ?? LEARNED_OPPONENT_MODELS[0];
  // ファンタジーの価値はモデルと同じ表（相手の人数分を合計した値）。これがずれると最終手やファンタジーの並べ方の基準がずれる
  const fantasylandValue = set.w.fantasylandValueFor(opponents, rules.jokers);
  return { rules, params: { ...DEFAULT_VALUE_PARAMS, opponents, fantasylandValue }, model };
}

// ファンタジーの最善配置。速い方（flfast、段ごとの上限で強く枝刈り。答えは solveFantasyland と同じ評価）を使う。
// 17枚だと solveFantasyland は1分以上かかることがあり、相手AIが「考え中」のまま止まって見えていた
function flSolve(cards, ctx) {
  if (!ctx.model) return solveFantasyland(cards, ctx);
  const n = cards.length;
  const fl = ctx.rules.fantasyland;
  const stayN = fl.stayKeepsCards ? n : fl.stayCards;
  const opp = ctx.params.opponents || 1;
  const f = solveFantasylandFast(cards, ctx.model, (ctx.params.fantasylandValue[stayN] ?? 0) / opp, ctx.rules.scoopBonus);
  const value = terminalValue(f.hand, { ...ctx, inFantasyland: n });
  return { hand: f.hand, discards: f.discards, value };
}

self.onmessage = (e) => {
  const msg = e.data;
  const t0 = performance.now();
  const done = (data) => self.postMessage({ id: msg.id, ms: performance.now() - t0, ...data });
  try {
    if (msg.type === "warmup") {
      ctxFor(msg);
      done({ type: "ready" });
    } else if (msg.type === "turn") {
      // 検討・練習の採点: 相手の盤面があれば実際の相手との精算で評価
      const ctx = ctxFor(msg);
      const res = solveTurn(
        { board: msg.board, drawn: msg.drawn, dead: msg.dead, opponents: msg.opponents },
        { ctx, rollouts: msg.rollouts, seed: msg.seed ?? 12345 },
      );
      done({ type: "turn", results: msg.all ? res : res.slice(0, 12), total: res.length });
    } else if (msg.type === "ai") {
      // 練習の相手AI: 普通 = 学習モデルでそのまま選ぶ、強い = 1手先読み
      const ctx = ctxFor(msg);
      if ((msg.rollouts ?? 30) <= 30) done({ type: "ai", action: policyAction(msg.board, msg.drawn, ctx) });
      else done({ type: "ai", action: solveTurn({ board: msg.board, drawn: msg.drawn, dead: msg.dead }, { ctx, rollouts: msg.rollouts, seed: msg.seed })[0].action });
    } else if (msg.type === "fl") {
      const ctx = ctxFor(msg);
      const r = flSolve(msg.cards, ctx);
      const nFl = msg.cards.length; // 継続したら同じ枚数（一律14枚のルールでは rules 側で14になる）
      const ev = evaluateHand(r.hand, ctx.rules, nFl);
      let mine = null;
      if (msg.mine) {
        const fctx = { ...ctx, inFantasyland: nFl };
        mine = { value: terminalValue(msg.mine, fctx), eval: evaluateHand(msg.mine, ctx.rules, nFl) };
      }
      done({ type: "fl", result: r, eval: ev, mine });
    }
  } catch (err) {
    done({ type: "error", message: String(err?.message ?? err) });
  }
};
