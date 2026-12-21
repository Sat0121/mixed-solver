// 対戦形式: AIの相手1〜2人と実戦形式で打ち、ソルバーのおすすめ（AI Recommend）と比べる
// おすすめの見せ方（設定 reco）:
//   after  … 置いて確定したらすぐ、その巡の採点と最善手を表示
//   end    … ハンドが終わるまで隠し、終了後にまとめて振り返る（アニメーションで1巡ずつ再生できる）
//   before … 置く前から最善手を盤面に重ねて表示（確定後の採点も出す）
// 操作: カードはドラッグ（タッチ・マウス）で段や捨て札に置く。タップで選んでから段をタップしても置ける
import {
  fullDeck, shuffleInPlace, makeRng, evaluateHand, scoreHeadsUp, describe, policyAction, DEFAULT_VALUE_PARAMS,
} from "./core/index.js";
import { solveFantasylandFast } from "./core/solver/flfast.js";
import { LEARNED_OPPONENT_MODELS } from "./core/solver/oppmodel.js";
import { cardHTML, emptySlots, makeWorker, actionHTML, fmtEv, sameAction, ROWS, ROW_SIZE, ROW_JA, icon } from "./ui.js";

const STORE = "chaipo-practice-v2";
const STREET_NAME = ["初手", "2巡目", "3巡目", "4巡目", "最終"];
const ROW_CHAR = ROW_JA;
const emptyBoard = () => ({ top: [], middle: [], bottom: [] });
const count = (b) => b.top.length + b.middle.length + b.bottom.length;
const complete = (b) => count(b) === 13;
const freshStats = () => ({ hands: 0, points: 0, loss: 0, judged: 0, best: 0 });
const pts = (v) => fmtEv(v).replace(".00", "");

export function createPractice({ getOpts, rules, save }) {
  const $ = (id) => document.getElementById(id);
  const ai = makeWorker();
  const judge = makeWorker();
  let g = null;
  let stats = freshStats();
  let pick = null; // タップで選んでいるカード
  let thinking = false;
  let sortPref = null; // ファンタジーの手札の並べ方: null / "rank"（小さい順）/ "suit"（スート順）
  const SORT_KEY = {
    rank: (c) => (c >= 52 ? 100 + c : c),
    suit: (c) => (c >= 52 ? 100 + c : (c % 4) * 13 + Math.floor(c / 4)),
  };
  const sortHand = () => { if (g && sortPref) g.me.hand.sort((a, b) => SORT_KEY[sortPref](a) - SORT_KEY[sortPref](b)); };
  const analyses = new Map(); // `${hand id}:${street}` → Promise<計算結果>
  const reco = () => getOpts().reco || "after";
  const R = () => rules(g?.flStay ?? getOpts().flStay ?? "keep"); // このハンドの継続ルール

  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ g, stats, sortPref })); } catch {} save?.(); };
  const say = (text, err = false) => { const el = $("p-latest"); if (el && text) el.innerHTML = `<span class="${err ? "bad" : ""}">${text}</span>`; };
  let toastTimer = 0;
  function toast(text) {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 1600);
  }

  // ---- ハンドの進行 ----
  const allOppsDone = () => g.opps.every((o) => complete(o.board));
  function draw(n) { const cs = g.deck.slice(g.pos, g.pos + n); g.pos += n; return cs; }

  function newHand() {
    const opts = getOpts();
    const flStay = opts.flStay ?? "keep";
    const carry = g?.phase === "done" && g.nOpp === opts.opp && g.jokers === opts.jokers && (g.flStay ?? "keep") === flStay ? g.nextFl : null;
    const seed = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
    g = {
      id: seed.toString(36),
      deck: shuffleInPlace(fullDeck(opts.jokers), makeRng(seed)), pos: 0,
      nOpp: opts.opp, jokers: opts.jokers, flStay, street: 0, phase: "ai",
      me: { board: emptyBoard(), hand: [], pending: [], discardSel: null, discards: [], fl: carry?.me ?? 0 },
      opps: Array.from({ length: opts.opp }, (_, i) => ({ board: emptyBoard(), drawn: [], discards: [], fl: carry?.opps?.[i] ?? 0 })),
      log: [], pre: null, result: null, nextFl: null,
    };
    pick = null;
    closeReplay();
    $("p-result").hidden = true;
    $("p-log-sheet").hidden = true;
    dealStreet();
  }

  function dealStreet() {
    for (const o of g.opps) {
      if (complete(o.board)) continue;
      o.drawn = draw(o.fl ? o.fl : count(o.board) === 0 ? 5 : 3);
    }
    if (!complete(g.me.board)) {
      g.me.hand = draw(g.me.fl ? g.me.fl : count(g.me.board) === 0 ? 5 : 3);
      g.me.pending = [];
      g.me.discardSel = null;
      if (g.me.fl) sortHand();
    }
    g.phase = "ai";
    g.pre = null;
    persist();
    render();
    runAI();
  }

  async function runAI() {
    thinking = true;
    render();
    const opts = getOpts();
    const hand = g;
    for (let i = 0; i < g.opps.length; i++) {
      const o = g.opps[i];
      if (complete(o.board) || o.drawn.length === 0) continue;
      // 計算は時間を区切る（FL 12秒、通常 8秒）。時間切れ・エラーのときはこの場で速い方法で決めて必ず進める
      if (o.fl) {
        const r = await ai.ask({ type: "fl", cards: o.drawn, jokers: g.jokers, opponentCount: g.nOpp, flStay: g.flStay }, 12000);
        if (hand !== g) return;
        const res = r.type === "fl" ? r.result : quickFl(o.drawn);
        o.board = res.hand;
        o.discards.push(...res.discards);
      } else {
        let action = null;
        if (opts.ai !== 0) {
          const r = await ai.ask({ type: "ai", board: o.board, drawn: o.drawn, dead: o.discards, jokers: g.jokers, rollouts: opts.ai, seed: g.pos * 31 + i, flStay: g.flStay }, 8000);
          if (hand !== g) return;
          if (r.type === "ai") action = r.action;
        }
        action ??= policyAction(o.board, o.drawn, { rules: R(), params: DEFAULT_VALUE_PARAMS });
        for (const p of action.placements) o.board[p.row].push(p.card);
        if (action.discard !== null) o.discards.push(action.discard);
      }
      o.drawn = [];
      persist();
      render();
    }
    thinking = false;
    if (complete(g.me.board)) {
      if (allOppsDone()) return finish();
      // 自分が先に13枚そろった（ファンタジーなど）: 相手の残りの巡を続けて進める
      await new Promise((r) => setTimeout(r, 160));
      if (hand !== g) return;
      return dealStreet();
    }
    g.phase = "place";
    persist();
    render();
    if (reco() === "before") startPre();
  }

  /** 相手AIのファンタジーを画面側で決める（Worker が時間切れ・エラーのときの代わり） */
  function quickFl(cards) {
    const rl = R();
    const model = LEARNED_OPPONENT_MODELS[g.jokers] ?? LEARNED_OPPONENT_MODELS[0];
    const n = cards.length;
    const stayN = rl.fantasyland.stayKeepsCards !== false && n > 13 ? n : rl.fantasyland.stayCards;
    const f = solveFantasylandFast(cards, model, (DEFAULT_VALUE_PARAMS.fantasylandValue[stayN] ?? 0) / g.nOpp, rl.scoopBonus);
    return { hand: f.hand, discards: f.discards };
  }

  // ---- ソルバーの計算（相手AIとは別スレッド） ----
  const snapshotBefore = () => ({
    board: structuredClone(g.me.board), drawn: [...g.me.hand], dead: [...g.me.discards],
    opponents: g.opps.map((o) => structuredClone(o.board)), fl: g.me.fl,
  });

  function analyze(key, b, mine) {
    if (!mine && analyses.has(key)) return analyses.get(key);
    const opts = getOpts();
    const p = b.fl
      ? judge.ask({ type: "fl", cards: b.drawn, mine, jokers: g.jokers, opponentCount: g.nOpp, flStay: g.flStay }, 30000)
      : judge.ask({ type: "turn", all: true, board: b.board, drawn: b.drawn, dead: b.dead, opponents: b.opponents, rollouts: opts.depth, jokers: g.jokers, opponentCount: g.nOpp, flStay: g.flStay }, 45000);
    if (!mine) analyses.set(key, p);
    return p;
  }

  const flBest = (r) => ({ placements: ROWS.flatMap((row) => r.result.hand[row].map((card) => ({ card, row }))), discard: null });

  // 置く前のおすすめ（before モード）
  async function startPre() {
    if (!g || g.phase !== "place" || g.pre) return;
    const hand = g, street = g.street;
    g.pre = { street, status: "pending" };
    render();
    const r = await analyze(`${g.id}:${street}`, snapshotBefore());
    if (hand !== g || g.street !== street) return;
    if (r.type === "error" || r.type === "timeout") g.pre = { street, status: "error", error: r.message ?? "時間切れ" };
    else if (r.type === "fl") g.pre = { street, status: "done", best: flBest(r), bestEv: r.result.value, discards: r.result.discards, exact: true };
    else g.pre = { street, status: "done", best: r.results[0].action, bestEv: r.results[0].ev, exact: r.results[0].exact };
    persist();
    render();
  }

  // ---- 置く・動かす ----
  function required() {
    if (g.me.fl) return 13;
    return count(g.me.board) === 0 ? 5 : 2;
  }
  const canDiscard = () => !!g && !g.me.fl && required() === 2;
  const rowFree = (row) => ROW_SIZE[row] - g.me.board[row].length - g.me.pending.filter((p) => p.row === row).length;
  /** 手札に残っているカード（置いた・捨てに選んだものを除く） */
  function handLeft() {
    const placed = new Set(g.me.pending.map((p) => p.card));
    return g.me.hand.filter((c) => !placed.has(c) && c !== g.me.discardSel);
  }

  /** カード c を段（top/middle/bottom）・捨て（discard）・手札（hand）へ動かす。動かせたら true */
  function moveCard(c, target) {
    if (!g || g.phase !== "place" || !g.me.hand.includes(c)) return false;
    const fromPend = g.me.pending.find((p) => p.card === c);
    if (target === "hand") {
      g.me.pending = g.me.pending.filter((p) => p.card !== c);
      if (g.me.discardSel === c) g.me.discardSel = null;
      return true;
    }
    if (target === "discard") {
      if (!canDiscard()) return false;
      g.me.pending = g.me.pending.filter((p) => p.card !== c);
      g.me.discardSel = c;
      return true;
    }
    if (!ROWS.includes(target)) return false;
    if (fromPend?.row === target) return true;
    if (rowFree(target) <= 0) { toast(`${ROW_JA[target]}段はいっぱいです`); return false; }
    const others = g.me.pending.length - (fromPend ? 1 : 0);
    if (others >= required()) { toast(g.me.fl ? "置けるのは13枚までです" : `この巡で置けるのは${required()}枚です`); return false; }
    g.me.pending = g.me.pending.filter((p) => p.card !== c);
    if (g.me.discardSel === c) g.me.discardSel = null;
    g.me.pending.push({ card: c, row: target });
    return true;
  }

  function confirm() {
    if (g.phase !== "place" || g.me.pending.length !== required()) return;
    const placed = new Set(g.me.pending.map((p) => p.card));
    const rest = g.me.hand.filter((c) => !placed.has(c));
    const action = { placements: g.me.pending.map((p) => ({ ...p })), discard: g.me.fl ? null : g.me.discardSel ?? rest[0] ?? null };
    const before = snapshotBefore();
    for (const p of action.placements) g.me.board[p.row].push(p.card);
    g.me.discards.push(...rest);
    const entry = { street: g.me.fl ? "ファンタジー" : STREET_NAME[g.street], key: `${g.id}:${g.street}`, mine: action, before, status: "pending" };
    g.log.unshift(entry);
    g.me.hand = [];
    g.me.pending = [];
    g.me.discardSel = null;
    pick = null;
    requestJudge(entry, g);
    g.street++;
    if (complete(g.me.board) && allOppsDone()) finish();
    else dealStreet(); // 自分が埋まっていれば相手だけに配る
  }

  async function requestJudge(entry, hand) {
    const b = entry.before;
    let mine = null;
    if (b.fl) { mine = emptyBoard(); for (const p of entry.mine.placements) mine[p.row].push(p.card); }
    const r = await analyze(entry.key, b, mine);
    if (r.type === "error" || r.type === "timeout") { entry.status = "error"; entry.error = r.message ?? "時間切れ"; analyses.delete(entry.key); }
    else if (r.type === "fl") {
      Object.assign(entry, { status: "done", best: flBest(r), bestEv: r.result.value, mineEv: r.mine.value, exact: true, isBest: r.mine.value >= r.result.value - 1e-9, bestDiscards: r.result.discards });
    } else {
      const list = r.results;
      const m = list.find((x) => sameAction(x.action, entry.mine));
      const top = list[0];
      const tol = Math.max(0.05, 2 * Math.max(top.stderr || 0, m?.stderr || 0));
      Object.assign(entry, {
        status: "done", best: top.action, bestEv: top.ev, mineEv: m ? m.ev : null, exact: top.exact,
        isBest: !!m && (sameAction(m.action, top.action) || top.ev - m.ev <= tol),
      });
    }
    if (entry.status === "done" && entry.mineEv !== null) {
      stats.judged++;
      stats.loss += Math.max(0, entry.bestEv - entry.mineEv);
      if (entry.isBest) stats.best++;
    }
    persist();
    if (hand === g) { render(); if (rp) renderReplay(false); }
  }

  function finish() {
    if (![g.me, ...g.opps].every((p) => complete(p.board))) { // 念のため: そろっていなければ残りを配って進める
      g.phase = "ai"; return dealStreet();
    }
    const Rl = R();
    const me = evaluateHand(g.me.board, Rl, g.me.fl); // 今の枚数を渡す（継続なら同じ枚数）
    const vs = g.opps.map((o) => scoreHeadsUp(g.me.board, o.board, Rl));
    const oppRes = g.opps.map((o) => evaluateHand(o.board, Rl, o.fl));
    const total = vs.reduce((s, x) => s + x.points, 0);
    g.result = { me, vs: vs.map((x) => ({ points: x.points, rows: x.rows, scoop: x.scoop })), opps: oppRes, total };
    g.nextFl = { me: me.fantasylandCards, opps: oppRes.map((x) => x.fantasylandCards) };
    g.phase = "done";
    stats.hands++;
    stats.points += total;
    persist();
    $("p-result").hidden = false;
    render();
  }

  // ---- 描画 ----
  function namesFor(board, inFl) {
    if (!complete(board)) return {};
    const r = evaluateHand(board, R(), inFl);
    const out = {};
    for (const row of ROWS) out[row] = describe(r.values[row]) + (!r.fouled && r.royalties[row] ? ` +${r.royalties[row]}` : "");
    if (r.fouled) out.bottom = "ファウル";
    return out;
  }

  function miniBoardHTML(board, names = {}) {
    return ROWS.map((row) => {
      const cards = board[row].map((c) => cardHTML(c, "", "tabindex=-1")).join("");
      return `<div class="row"><span class="rl">${ROW_CHAR[row]}</span><div class="slots">${cards}${emptySlots(ROW_SIZE[row] - board[row].length)}</div>${names[row] ? `<small class="nm">${names[row]}</small>` : ""}</div>`;
    }).join("");
  }

  function oppHTML(o, i) {
    const busy = o.drawn.length && thinking;
    const st = busy ? "考え中…" : o.fl ? `ファンタジー ${o.fl}枚` : `${count(o.board)}枚`;
    return `<div class="board opp"><div class="opp-head"><span class="av">${i + 1}</span>相手${i + 1}<small class="${busy ? "think" : ""}">${st}</small></div>${miniBoardHTML(o.board, namesFor(o.board, o.fl))}</div>`;
  }

  function statsHTML() {
    const avgLoss = stats.judged ? stats.loss / stats.judged : 0;
    const rate = stats.judged ? Math.round((100 * stats.best) / stats.judged) : 0;
    return `<span class="chip"><b>${stats.hands}</b>ハンド</span><span class="chip"><b>${pts(stats.points)}</b>点</span>` +
      `<span class="chip">損<b>${stats.judged ? "−" + avgLoss.toFixed(2) : "—"}</b></span><span class="chip">最善<b>${stats.judged ? rate + "%" : "—"}</b></span>`;
  }

  function verdictHTML(e) {
    if (e.status === "pending") return `<small>計算中…</small>`;
    if (e.status === "error") return `<small class="bad">計算できませんでした</small>`;
    if (e.isBest) return `<span class="good">最善</span>`;
    return `<span class="bad">${e.mineEv === null ? "評価外" : "−" + (e.bestEv - e.mineEv).toFixed(2)}</span>`;
  }
  const aiTag = () => `<span class="tag">${icon("spark")}AI</span>`;

  function latestHTML() {
    if (!g) return `<span>カードを配って始めます</span><button type="button" class="primary plain" data-newhand>始める</button>`;
    if (g.phase === "done") return `<span>ハンド終了。結果から振り返りや次のハンドへ</span><button type="button" class="pill-btn sm" data-show-result>結果</button>`;
    if (g.phase === "ai") return `<span>相手が置いています…</span>`;
    const r = reco();
    if (r === "before" && g.pre) {
      if (g.pre.status === "pending") return `<span class="reco">${aiTag()}おすすめを計算中…</span>`;
      if (g.pre.status === "error") return `<span class="bad">おすすめを計算できませんでした</span>`;
      const body = g.me.fl ? `ロイヤリティ最大の並べ方` : `<span class="plc">${actionHTML(g.pre.best)}</span>`;
      return `<span class="reco">${aiTag()}${body}<b>${fmtEv(g.pre.bestEv)}</b></span><button type="button" class="pill-btn sm" data-use-ai>この手を置く</button>`;
    }
    const last = g.log[0];
    if (r === "end") return `<span>採点はハンドが終わってから、アニメーションで振り返れます</span>`;
    if (last) return `<span class="reco"><b>${last.street}</b>${verdictHTML(last)}${last.status === "done" && !last.isBest ? `${aiTag()}<span class="plc">${actionHTML(last.best)}</span>` : ""}</span>`;
    return `<span>カードをドラッグして段に置きます（タップで選んで段をタップでも可）</span>`;
  }

  function logHTML() {
    if (!g || !g.log.length) return `<p class="note">まだありません</p>`;
    return g.log.map((e) => {
      const bestRow = e.status === "done" && !e.isBest
        ? `<div class="line"><small>AI</small><span class="plc">${actionHTML(e.best)}${e.bestDiscards ? e.bestDiscards.map((c) => cardHTML(c, "small", "tabindex=-1")).join("") + "捨て" : ""}</span><small>${fmtEv(e.bestEv)}</small></div>` : "";
      return `<div class="judge"><div class="head"><b>${e.street}</b>${verdictHTML(e)}</div>
        <div class="line"><small>あなた</small><span class="plc">${actionHTML(e.mine)}</span><small>${e.mineEv == null ? "" : fmtEv(e.mineEv)}</small></div>${bestRow}</div>`;
    }).join("");
  }

  function resultHTML() {
    const r = g.result;
    const mark = (v) => (v > 0 ? "勝" : v < 0 ? "負" : "分");
    const rows = r.vs.map((v, i) => {
      const o = r.opps[i];
      const detail = r.me.fouled && o.fouled ? "両者ファウル" : r.me.fouled ? "あなたがファウル" : o.fouled ? `相手${i + 1}がファウル` :
        `上${mark(v.rows.top)}・中${mark(v.rows.middle)}・下${mark(v.rows.bottom)}${v.scoop ? "・スクープ" : ""}`;
      return `<div class="line"><small>相手${i + 1}</small><span>${detail}（ロイヤリティ ${r.me.royalties.total} 対 ${o.royalties.total}）</span><b>${pts(v.points)}</b></div>`;
    }).join("");
    const fl = g.nextFl.me ? `<p class="good" style="margin:2px 0">次のハンドはファンタジー${g.me.fl ? "継続" : ""}（${g.nextFl.me}枚）</p>` : "";
    return `<div class="sheet-head"><b>ハンド終了</b><button type="button" class="icon-btn sm" data-close="p-result" aria-label="盤面を見る">${icon("close")}</button></div>
      <div class="judge final"><div class="head"><span class="big ${r.total > 0 ? "good" : r.total < 0 ? "bad" : ""}">${pts(r.total)}<small style="font-size:15px"> 点</small></span></div>${rows}${fl}
      <div class="result-actions"><button type="button" class="pill-btn" data-replay>${icon("film")}アニメーションで振り返る</button><button type="button" class="primary plain" data-next>次のハンド</button></div></div>
      <div class="chips" style="margin-top:10px">${statsHTML()}</div>
      <h2 style="font-size:14px;margin:10px 2px 6px">振り返り（AIのおすすめとの比較）</h2><div class="results">${logHTML()}</div>`;
  }

  function boardRows() {
    const b = g?.me.board ?? emptyBoard();
    const pend = g?.me.pending ?? [];
    const names = g && complete(b) ? namesFor(b, g.me.fl) : {};
    const showPre = g?.phase === "place" && reco() === "before" && g.pre?.status === "done" && pend.length === 0;
    return ROWS.map((row) => {
      const fixed = b[row].map((c) => cardHTML(c, "", "tabindex=-1")).join("");
      const p = pend.filter((x) => x.row === row).map((x) => cardHTML(x.card, "pend", `data-unplace="${x.card}"`)).join("");
      const ghosts = showPre ? g.pre.best.placements.filter((x) => x.row === row).map((x) => cardHTML(x.card, "ghost-in", "disabled")) : [];
      const n = b[row].length + pend.filter((x) => x.row === row).length + ghosts.length;
      const canDrop = g?.phase === "place" && pick !== null && rowFree(row) > 0 && !pend.some((x) => x.card === pick && x.row === row);
      return `<div class="row ${canDrop ? "drop" : ""}" data-prow="${row}"><span class="rl">${ROW_CHAR[row]}</span><div class="slots">${fixed}${p}${ghosts.join("")}${emptySlots(ROW_SIZE[row] - n)}</div>${names[row] ? `<small class="nm">${names[row]}</small>` : ""}</div>`;
    }).join("");
  }

  function statusHTML() {
    const label = !g ? "準備中" : g.phase === "done" ? "ハンド終了" : g.me.fl ? "ファンタジー" : STREET_NAME[Math.min(g.street, 4)];
    $("p-street").textContent = label;
    const showDots = g && !g.me.fl;
    $("p-dots").innerHTML = showDots
      ? STREET_NAME.map((_, i) => `<i class="${i < g.street || g.phase === "done" ? "done" : i === g.street ? "now" : ""}"></i>`).join("")
      : "";
    $("p-score").innerHTML = `<b>${pts(stats.points)}</b>点・${stats.hands}ハンド`;
  }

  function render() {
    if (!$("view-practice") || $("view-practice").hidden) return;
    statusHTML();
    $("p-stats").innerHTML = statsHTML();
    const hideLog = reco() === "end" && g && g.phase !== "done";
    $("p-history-btn").disabled = !g || hideLog;
    $("p-opps").style.setProperty("--n", String(g ? g.opps.length : getOpts().opp));
    $("p-opps").innerHTML = g ? g.opps.map(oppHTML).join("") : "";
    $("p-latest").innerHTML = latestHTML();
    $("p-board").innerHTML = boardRows();
    const placing = g?.phase === "place";
    const left = placing ? handLeft() : [];
    const need = placing ? required() : 0;
    const full = placing && g.me.pending.length === need;
    // 2枚置いたら残りの1枚は自動で捨て札の枠へ
    const autoDisc = placing && canDiscard() && full && g.me.discardSel === null ? left : [];
    const handCards = autoDisc.length ? [] : left;
    $("p-hand").innerHTML = handCards.map((c) => cardHTML(c, pick === c ? "sel" : "", `data-hand="${c}"`)).join("") || emptySlots(1);
    $("p-hand").style.setProperty("--hn", String(Math.max(1, handCards.length)));
    $("p-hand").classList.toggle("many", handCards.length > 6);
    const showSort = placing && g.me.hand.length > 5;
    $("p-sort").hidden = !showSort;
    if (showSort) for (const b of $("p-sort").querySelectorAll("[data-sort]")) b.setAttribute("aria-pressed", String(b.dataset.sort === sortPref));
    const disc = $("p-discard");
    disc.hidden = !(placing && canDiscard());
    if (!disc.hidden) {
      const sel = g.me.discardSel;
      $("p-discard-slot").innerHTML =
        sel !== null && sel !== undefined ? cardHTML(sel, pick === sel ? "sel" : "", `data-disc="${sel}"`) :
        autoDisc.length ? autoDisc.map((c) => cardHTML(c, `auto ${pick === c ? "sel" : ""}`, `data-hand="${c}"`)).join("") : emptySlots(1);
      disc.classList.toggle("drop", pick !== null && pick !== sel);
    }
    $("p-hand-lbl").textContent =
      !g ? "配られたカード" :
      g.phase === "done" ? "ハンド終了" :
      g.phase === "ai" ? "相手が置いています…" :
      g.me.fl ? `ファンタジー: 13枚置いて残りは捨て（${g.me.pending.length}/13）` :
      need === 5 ? `初手: 5枚すべて置く（${g.me.pending.length}/5）` :
      full ? "確定で右の1枚を捨てます" : `2枚置いて1枚捨て（${g.me.pending.length}/2）`;
    $("p-confirm").disabled = !placing || !full;
    $("p-reset-move").disabled = !placing || (g.me.pending.length === 0 && g.me.discardSel === null);
    $("p-hand-zone").classList.toggle("active", placing);
    $("p-log").innerHTML = hideLog ? `<p class="note">ハンドが終わってから表示します</p>` : logHTML();
    if (g?.phase === "done") $("p-result").innerHTML = resultHTML();
    else $("p-result").hidden = true;
  }

  // ---- ドラッグ（タッチ・マウス共通、Pointer Events） ----
  let drag = null;
  let eatClick = false; // ドラッグを離した直後に来るクリックを1回だけ無視する
  const inPlay = (el) => { const v = $("view-practice"); return v && !v.hidden && v.contains(el) && !el.closest(".sheet,.replay"); };

  function dropTarget(x, y) {
    const el = document.elementFromPoint?.(x, y);
    if (!el) return null;
    const row = el.closest("#p-board [data-prow]");
    if (row) return { el: row, target: row.dataset.prow };
    const disc = el.closest("[data-drop-discard]");
    if (disc && !disc.hidden) return { el: disc, target: "discard" };
    const hand = el.closest("[data-drop-hand]");
    if (hand) return { el: hand, target: "hand" };
    return null;
  }

  function startDrag() {
    drag.on = true;
    pick = null;
    const gh = document.createElement("div");
    gh.className = "drag-ghost";
    gh.style.setProperty("--cw", `${drag.w}px`);
    gh.innerHTML = cardHTML(drag.c, "", "tabindex=-1");
    document.body.appendChild(gh);
    drag.ghost = gh;
    drag.el.classList.add("dragging");
    for (const row of document.querySelectorAll("#p-board [data-prow]")) {
      const r = row.dataset.prow;
      const here = g.me.pending.some((p) => p.card === drag.c && p.row === r);
      row.classList.toggle("drop", !here && rowFree(r) > 0);
    }
    if (canDiscard() && g.me.discardSel !== drag.c) $("p-discard").classList.add("drop");
  }
  const moveGhost = (x, y) => { if (drag?.ghost) drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px)`; };

  function endDrag(cancel) {
    const d = drag;
    drag = null;
    if (!d || !d.on) return;
    eatClick = true;
    setTimeout(() => { eatClick = false; }, 500);
    d.ghost?.remove();
    d.over?.el.classList.remove("drop-hover");
    if (!cancel && d.over && moveCard(d.c, d.over.target)) persist();
    render();
  }

  document.addEventListener("pointerdown", (e) => {
    eatClick = false;
    if (!g || g.phase !== "place" || drag) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const el = e.target.closest?.("[data-hand],[data-unplace],[data-disc]");
    if (!el || !inPlay(el)) return;
    const c = Number(el.dataset.hand ?? el.dataset.unplace ?? el.dataset.disc);
    const r = el.getBoundingClientRect();
    drag = { c, el, id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width || 48, on: false, ghost: null, over: null };
  });
  window.addEventListener("pointermove", (e) => {
    if (!drag || (drag.id !== undefined && e.pointerId !== drag.id)) return;
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) return;
      startDrag();
    }
    if (e.cancelable) e.preventDefault();
    moveGhost(e.clientX, e.clientY);
    const t = dropTarget(e.clientX, e.clientY);
    if (t?.el !== drag.over?.el) {
      drag.over?.el.classList.remove("drop-hover");
      t?.el.classList.add("drop-hover");
      drag.over = t;
    }
  }, { passive: false });
  window.addEventListener("pointerup", (e) => { if (drag && (drag.id === undefined || e.pointerId === drag.id)) endDrag(false); });
  window.addEventListener("pointercancel", () => endDrag(true));

  // ---- タップ操作 ----
  document.addEventListener("click", (e) => {
    const view = $("view-practice");
    if (!view || view.hidden || !view.contains(e.target) || e.target.closest(".replay")) return;
    if (eatClick) { eatClick = false; return; } // ドラッグ直後のクリックは無視
    const sb = e.target.closest("[data-sort]");
    if (sb && g?.phase === "place") { sortPref = sb.dataset.sort; sortHand(); persist(); return render(); }
    const t = e.target.closest("[data-hand],[data-unplace],[data-disc],[data-prow],[data-drop-discard],[data-drop-hand],[data-newhand],[data-next],[data-use-ai],[data-replay],[data-show-result]");
    if (!t) return;
    if (t.dataset.newhand !== undefined || t.dataset.next !== undefined) { newHand(); return; }
    if (t.dataset.replay !== undefined) { openReplay(); return; }
    if (t.dataset.showResult !== undefined) { $("p-result").hidden = false; return; }
    if (!g || g.phase !== "place") return;
    if (t.dataset.useAi !== undefined) {
      if (g.pre?.status === "done") {
        g.me.pending = g.pre.best.placements.map((p) => ({ ...p }));
        g.me.discardSel = g.pre.best.discard ?? null;
        pick = null; persist(); render();
      }
      return;
    }
    if (t.dataset.hand !== undefined || t.dataset.disc !== undefined) {
      const c = Number(t.dataset.hand ?? t.dataset.disc);
      // 別のカードを選んだまま捨て札の枠のカードをタップしたら、選んだカードと入れ替える
      if (t.dataset.disc !== undefined && pick !== null && pick !== c) { if (moveCard(pick, "discard")) { pick = null; persist(); } return render(); }
      pick = pick === c ? null : c;
      return render();
    }
    if (t.dataset.unplace !== undefined) {
      const c = Number(t.dataset.unplace);
      moveCard(c, "hand");
      pick = c;
      persist();
      return render();
    }
    if (t.dataset.prow !== undefined) {
      const c = pick ?? handLeft()[0]; // カード未選択なら手札の先頭を置く
      if (c === undefined) return;
      if (moveCard(c, t.dataset.prow)) { pick = null; persist(); }
      return render();
    }
    if (t.dataset.dropDiscard !== undefined) {
      if (pick !== null && moveCard(pick, "discard")) { pick = null; persist(); }
      return render();
    }
    if (t.dataset.dropHand !== undefined && pick !== null) {
      if (moveCard(pick, "hand")) { pick = null; persist(); }
      return render();
    }
  });
  $("p-confirm").onclick = () => confirm();
  $("p-reset-move").onclick = () => { if (g?.phase === "place") { g.me.pending = []; g.me.discardSel = null; pick = null; persist(); render(); } };
  $("p-history-btn").onclick = () => { $("p-log-sheet").hidden = !$("p-log-sheet").hidden; render(); };

  // ---- アニメーションで振り返る ----
  let rp = null; // { i, playing, timer }
  const rpEntries = () => (g ? [...g.log].reverse() : []);
  const canAnimate = () => typeof Element !== "undefined" && typeof Element.prototype.animate === "function" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  function openReplay() {
    if (!g || !g.log.length) return;
    rp = { i: 0, playing: true, timer: 0 };
    $("p-result").hidden = true;
    $("p-replay").hidden = false;
    renderReplay(true);
    schedule();
  }
  function closeReplay() {
    if (rp) clearTimeout(rp.timer);
    rp = null;
    const el = $("p-replay");
    if (el) { el.hidden = true; el.innerHTML = ""; }
  }
  function schedule() {
    clearTimeout(rp.timer);
    if (!rp.playing) return;
    const list = rpEntries();
    if (rp.i >= list.length) { rp.playing = false; renderReplay(false); return; }
    const e = list[rp.i];
    const n = Math.max(e.mine.placements.length, e.best?.placements.length ?? 0);
    const wait = 1600 + n * (n > 5 ? 130 : 300);
    rp.timer = setTimeout(() => { if (!rp) return; rp.i++; renderReplay(true); schedule(); }, wait);
  }
  function goStep(i, play = false) {
    if (!rp) return;
    const n = rpEntries().length;
    rp.i = Math.max(0, Math.min(n, i));
    rp.playing = play;
    renderReplay(true);
    schedule();
  }

  /** 段ごとの盤面。新しく置いたカードは data-from 付きで、トレイから飛んでくるように動かす */
  function replayBoard(before, placements, names, animate, useFlip) {
    const step = placements.length > 5 ? 120 : 280;
    return ROWS.map((row) => {
      const fixed = before[row].map((c) => cardHTML(c, "", "tabindex=-1")).join("");
      const add = placements.map((p, k) => ({ ...p, k })).filter((p) => p.row === row).map((p) => {
        const delay = 350 + p.k * step;
        const cls = `new ${animate && !useFlip ? "fly" : ""}`;
        return cardHTML(p.card, cls, `tabindex=-1 data-from="${p.card}" data-delay="${delay}" style="animation-delay:${delay}ms"`);
      }).join("");
      const n = before[row].length + placements.filter((p) => p.row === row).length;
      return `<div class="row"><span class="rl">${ROW_CHAR[row]}</span><div class="slots">${fixed}${add}${emptySlots(ROW_SIZE[row] - n)}</div>${names?.[row] ? `<small class="nm">${names[row]}</small>` : ""}</div>`;
    }).join("");
  }

  function stepsHTML(list) {
    const btn = (i, label, cls) => `<button type="button" data-rp="go" data-i="${i}" class="${cls}" ${rp.i === i ? 'aria-current="true"' : ""} aria-label="${label}">${label.length > 2 ? label.slice(0, 1) : label}</button>`;
    return list.map((e, i) => btn(i, e.street === "ファンタジー" ? "FL" : String(i + 1), e.status === "done" ? (e.isBest ? "ok" : "ng") : "")).join("") + btn(list.length, "結果", "");
  }

  function renderReplay(animate) {
    const root = $("p-replay");
    if (!rp || !root || !g) return;
    const list = rpEntries();
    const useFlip = animate && canAnimate();
    const ctrl = `<div class="rp-steps">${stepsHTML(list)}</div>
      <div class="rp-ctrl">
        <button type="button" class="icon-btn" data-rp="prev" aria-label="前の巡" ${rp.i === 0 ? "disabled" : ""}>${icon("prev")}</button>
        <button type="button" class="icon-btn play" data-rp="play" aria-label="${rp.playing ? "一時停止" : "再生"}">${icon(rp.playing ? "pause" : "play")}</button>
        <button type="button" class="icon-btn" data-rp="next" aria-label="次の巡" ${rp.i >= list.length ? "disabled" : ""}>${icon("next")}</button>
      </div>`;
    const head = (label) => `<div class="rp-head"><b>振り返り</b><span class="street">${label}</span><button type="button" class="icon-btn sm" data-rp="close" aria-label="閉じる">${icon("close")}</button></div>`;

    if (rp.i >= list.length) {
      // 最後: 完成した盤面と精算
      const r = g.result;
      const mine = `<div class="rp-col"><div class="rp-lbl"><span class="av">${icon("hand")}</span>あなた<small>${r ? pts(r.total) + "点" : ""}</small></div><div class="board">${miniBoardHTML(g.me.board, namesFor(g.me.board, g.me.fl))}</div></div>`;
      const opps = g.opps.map((o, i) => `<div class="rp-col"><div class="rp-lbl"><span class="av">${i + 1}</span>相手${i + 1}<small>${r ? pts(-r.vs[i].points) + "点" : ""}</small></div><div class="board">${miniBoardHTML(o.board, namesFor(o.board, o.fl))}</div></div>`).join("");
      const lost = list.filter((e) => e.status === "done" && e.mineEv !== null).reduce((s, e) => s + Math.max(0, e.bestEv - e.mineEv), 0);
      const nBest = list.filter((e) => e.isBest).length;
      root.innerHTML = `<div class="inner">${head("結果")}
        <div class="rp-verdict glass"><span>最善 ${nBest}/${list.length}巡</span><span class="ev ${lost > 0.005 ? "bad" : "good"}">${lost > 0.005 ? "−" + lost.toFixed(2) : "損なし"}</span></div>
        <div class="rp-boards">${mine}${opps}</div>${ctrl}
        <div class="result-actions"><button type="button" class="pill-btn" data-rp="go" data-i="0">${icon("refresh")}最初から</button><button type="button" class="primary plain" data-rp="nexthand">次のハンド</button></div></div>`;
      return;
    }

    const e = list[rp.i];
    const b = e.before;
    const mineSet = new Set(e.mine.placements.map((p) => p.card));
    const tossMine = e.mine.discard;
    const dealt = b.drawn.map((c) => {
      const used = mineSet.has(c);
      const cls = used ? "used" : c === tossMine || (b.fl && !used) ? "tossed" : "";
      return `<span data-rpc="${c}" style="display:inline-flex">${cardHTML(c, animate ? "" : cls, `tabindex=-1 data-cls="${cls}"`)}</span>`;
    }).join("");
    const done = e.status === "done";
    const aiPl = done ? e.best.placements : [];
    const verdict = done ? (e.isBest ? `<span class="good">最善</span><span>AIと同じ評価の手です</span>` : `<span class="bad">${e.mineEv === null ? "評価外" : "−" + (e.bestEv - e.mineEv).toFixed(2)}</span><span>AIなら下の置き方</span>`)
      : e.status === "error" ? `<span class="bad">計算できませんでした</span>` : `<span>AIの答えを計算中…</span>`;
    const aiDisc = done && !b.fl && e.best.discard !== null ? `・${cardHTML(e.best.discard, "small", "tabindex=-1")}捨て` : "";
    root.innerHTML = `<div class="inner">${head(e.street)}
      <div class="rp-verdict glass">${verdict}</div>
      <div class="rp-tray glass"><span class="hint">配られたカード${b.fl ? `（${b.drawn.length}枚）` : ""}</span><div class="slots ${b.drawn.length > 6 ? "many" : ""}" style="--hn:${b.drawn.length}">${dealt}</div></div>
      <div class="rp-boards">
        <div class="rp-col"><div class="rp-lbl"><span class="av">${icon("hand")}</span>あなた<small>${e.mineEv == null ? "" : fmtEv(e.mineEv)}</small></div><div class="board">${replayBoard(b.board, e.mine.placements, null, animate, useFlip)}</div></div>
        <div class="rp-col"><div class="rp-lbl ai"><span class="av">${icon("spark")}</span>AI<span class="plc" style="font-weight:600">${aiDisc}</span><small>${done ? fmtEv(e.bestEv) : ""}</small></div><div class="board">${done ? replayBoard(b.board, aiPl, null, animate, useFlip) : miniBoardHTML(b.board)}</div></div>
      </div>${ctrl}</div>`;

    if (!animate) return;
    // 置いた順にトレイのカードを薄くし、捨て札に印を付ける
    const last = 350 + Math.max(e.mine.placements.length, aiPl.length) * (e.mine.placements.length > 5 ? 120 : 280);
    const order = new Map(e.mine.placements.map((p, k) => [p.card, 350 + k * (e.mine.placements.length > 5 ? 120 : 280)]));
    for (const wrap of root.querySelectorAll("[data-rpc]")) {
      const card = wrap.firstElementChild;
      const cls = card?.dataset.cls;
      if (!cls) continue;
      const at = cls === "used" ? order.get(Number(wrap.dataset.rpc)) + 450 : last + 200;
      setTimeout(() => card.isConnected && card.classList.add(cls), at);
    }
    if (!useFlip) return;
    // FLIP: 盤面に入ったカードを、トレイの同じカードの位置から動かす
    for (const el of root.querySelectorAll(".rp-boards [data-from]")) {
      const src = root.querySelector(`[data-rpc="${el.dataset.from}"]`);
      if (!src) continue;
      const a = src.getBoundingClientRect(), z = el.getBoundingClientRect();
      const dx = a.left - z.left, dy = a.top - z.top, s = z.width ? a.width / z.width : 1;
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, boxShadow: "0 12px 28px rgba(0,0,0,.35)" }, { transform: "none", boxShadow: "0 2px 6px rgba(0,0,0,.2)" }],
        { duration: 560, delay: Number(el.dataset.delay), easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" },
      );
    }
  }

  $("p-replay").addEventListener("click", (e) => {
    const t = e.target.closest("[data-rp]");
    if (!t || !rp) return;
    const a = t.dataset.rp;
    if (a === "close") { closeReplay(); if (g?.phase === "done") $("p-result").hidden = false; return; }
    if (a === "prev") return goStep(rp.i - 1);
    if (a === "next") return goStep(rp.i + 1);
    if (a === "go") return goStep(Number(t.dataset.i), Number(t.dataset.i) === 0 && rp.i >= rpEntries().length);
    if (a === "play") {
      if (rp.playing) { rp.playing = false; clearTimeout(rp.timer); renderReplay(false); return; }
      if (rp.i >= rpEntries().length) return goStep(0, true);
      rp.playing = true;
      renderReplay(true);
      schedule();
      return;
    }
    if (a === "nexthand") { closeReplay(); newHand(); }
  });
  document.addEventListener("keydown", (e) => {
    if (!rp) return;
    if (e.key === "Escape") { closeReplay(); if (g?.phase === "done") $("p-result").hidden = false; }
    if (e.key === "ArrowRight") goStep(rp.i + 1);
    if (e.key === "ArrowLeft") goStep(rp.i - 1);
  });

  return {
    render,
    snapshot: () => ({ g, stats, sortPref }),
    getStats: () => ({ ...stats }),
    hasHand: () => !!g,
    ensureStarted() { if (!g) newHand(); else render(); },
    leave() { closeReplay(); },
    restore(data) {
      let d = data;
      if (!d) { try { d = JSON.parse(localStorage.getItem(STORE) || "null"); } catch {} }
      if (d) { g = d.g ?? null; stats = { ...freshStats(), ...d.stats }; sortPref = d.sortPref ?? null; }
      if (g) {
        g.me.discardSel ??= null;
        for (const e of g.log) if (e.status === "pending") requestJudge(e, g);
        if (g.phase === "ai") runAI();
        if (g.phase === "place" && g.pre?.status === "pending") { g.pre = null; if (reco() === "before") startPre(); }
        if (g.phase === "done") $("p-result").hidden = false;
      }
    },
    settingsChanged() {
      if (g && g.phase === "place" && reco() === "before") startPre();
      if (g && g.phase !== "done" && (g.nOpp !== getOpts().opp || g.jokers !== getOpts().jokers || (g.flStay ?? "keep") !== (getOpts().flStay ?? "keep"))) toast("人数・ジョーカー・継続ルールの変更は次のハンドから反映されます");
      render();
    },
  };
}
