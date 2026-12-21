// チャイポ ソルバー: トップページと画面の切り替え、設定、場面判断（盤面・ファンタジー）
// 対戦形式は practice.js
import {
  RANKS, SUITS, SUIT_SYMBOLS, JOKER1, JOKER2, isJoker, evalRow, describe, evaluateHand, PROGRESSIVE_PINEAPPLE,
} from "./core/index.js";
import {
  cardHTML, emptySlots, jokerName, onImagesReady, onDarkChange, makeWorker, actionHTML, fmtEv, ROWS, ROW_SIZE, fillIcons,
} from "./ui.js";
import { createPractice } from "./practice.js";

{
  const $ = (id) => document.getElementById(id);
  const STORE = "chaipo-solver-v2";
  const OPP_ZONES = (n) => Array.from({ length: n }, (_, i) => ROWS.map((r) => `o${i + 1}-${r}`)).flat();

  const fresh = () => ({
    mode: "home",
    zones: { top: [], middle: [], bottom: [], drawn: [], dead: [], fl: [], ...Object.fromEntries(OPP_ZONES(2).map((z) => [z, []])) },
    active: "top",
    history: [],
    opts: { jokers: 2, opp: 1, depth: 200, ai: 30, reco: "after", flStay: "keep" },
    jokerDefault: 2,
    theme: "auto",
  });

  let state = fresh();
  let results = null;
  let selected = -1;
  let busy = false;
  let sheetOpen = false;
  // flStay: ファンタジー継続のルール。"keep" = 入ったときの枚数を引き継ぐ、"14" = 一律14枚（前のルール）
  const rulesNow = (flStay = state.opts.flStay) => ({
    ...PROGRESSIVE_PINEAPPLE, jokers: state.opts.jokers,
    fantasyland: { ...PROGRESSIVE_PINEAPPLE.fantasyland, stayKeepsCards: flStay !== "14" },
  });

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };
  const restore = (data) => {
    if (data && data.zones) {
      state = { ...fresh(), ...data, zones: { ...fresh().zones, ...data.zones }, opts: { ...fresh().opts, ...data.opts } };
      // ジョーカー入りが基本になったので、前の既定（なし）のままの人は一度だけ2枚に切り替える
      if (data.jokerDefault !== 2) { if (!data.opts?.jokers) state.opts.jokers = 2; state.jokerDefault = 2; }
    }
  };

  // ---- 枠 ----
  const isBoardZone = (z) => ROWS.includes(z.replace(/^o\d-/, ""));
  const rowOf = (z) => z.replace(/^o\d-/, "");
  const boardCount = () => ROWS.reduce((n, z) => n + state.zones[z].length, 0);
  function capacity(zone) {
    if (isBoardZone(zone)) return ROW_SIZE[rowOf(zone)];
    if (zone === "drawn") return boardCount() === 0 ? 5 : 3;
    if (zone === "fl") return 17;
    return 40;
  }
  const allUsed = () => {
    const zs = state.mode === "fl" ? ["fl"] : ["top", "middle", "bottom", "drawn", "dead", ...OPP_ZONES(state.opts.opp)];
    return new Set(zs.flatMap((z) => state.zones[z]));
  };
  const inputZones = () => (state.mode === "fl" ? ["fl"] : [...OPP_ZONES(state.opts.opp), "top", "middle", "bottom", "drawn", "dead"]);
  const oppBoard = (i) => ({ top: state.zones[`o${i}-top`], middle: state.zones[`o${i}-middle`], bottom: state.zones[`o${i}-bottom`] });

  // ---- 描画 ----
  function renderZone(zone) {
    const el = document.querySelector(`[data-zone="${zone}"]`);
    if (!el) return;
    el.classList.toggle("active", state.active === zone);
    const slots = el.querySelector(".slots");
    const cards = state.zones[zone];
    let ghosts = [];
    if (results?.kind === "turn" && selected >= 0 && ROWS.includes(zone)) {
      ghosts = results.list[selected].action.placements.filter((p) => p.row === zone).map((p) => p.card);
    }
    let html = cards.map((c, i) => cardHTML(c, "", `data-remove="${zone}:${i}"`)).join("");
    html += ghosts.map((c) => cardHTML(c, "ghost-in", "disabled")).join("");
    const cap = zone === "dead" || zone === "fl" ? 0 : capacity(zone);
    html += emptySlots(cap - cards.length - ghosts.length);
    if (!cap && cards.length === 0) html += emptySlots(1);
    slots.innerHTML = html;
  }

  function renderOppInputs() {
    let html = "";
    for (let i = 1; i <= state.opts.opp; i++) {
      html += `<div class="board opp"><div class="opp-head">相手${i}の盤面<small>${ROWS.reduce((n, r) => n + state.zones[`o${i}-${r}`].length, 0)}枚</small></div>`;
      for (const r of ROWS)
        html += `<div class="row" data-zone="o${i}-${r}"><span class="rl">${r === "top" ? "上" : r === "middle" ? "中" : "下"}</span><div class="slots"></div></div>`;
      html += `</div>`;
    }
    $("t-opps").innerHTML = html;
    $("t-opps").style.setProperty("--n", String(state.opts.opp));
  }

  function renderNames() {
    const full = ROWS.every((z) => state.zones[z].length === capacity(z));
    const res = full ? evaluateHand({ top: state.zones.top, middle: state.zones.middle, bottom: state.zones.bottom }, rulesNow()) : null;
    for (const z of ROWS) {
      const cards = state.zones[z];
      let t = "";
      if (cards.length === capacity(z)) {
        t = describe(res ? res.values[z] : evalRow(cards));
        if (res && !res.fouled && res.royalties[z]) t += ` +${res.royalties[z]}`;
      }
      $(`name-${z}`).textContent = t;
    }
    if (res?.fouled) $("name-bottom").textContent += "（ファウル）";
  }

  function renderPalette() {
    const used = allUsed();
    let html = "";
    for (let s = 0; s < 4; s++) {
      html += `<div class="prow">`;
      for (let r = 12; r >= 0; r--) {
        const c = r * 4 + s;
        html += `<button type="button" class="pc ${SUITS[s]}" data-add="${c}" ${used.has(c) ? "disabled" : ""} aria-label="${RANKS[r]}${SUIT_SYMBOLS[s]}">${RANKS[r] === "T" ? "10" : RANKS[r]}<span>${SUIT_SYMBOLS[s]}</span></button>`;
      }
      html += `</div>`;
    }
    if (state.opts.jokers > 0) {
      html += `<div class="prow jk">`;
      for (const c of [JOKER1, JOKER2].slice(0, state.opts.jokers))
        html += `<button type="button" class="pc j" data-add="${c}" ${used.has(c) ? "disabled" : ""}>${jokerName(c)}</button>`;
      html += `</div>`;
    }
    $("palette").innerHTML = html;
  }

  function renderResults() {
    const box = $("results");
    $("results-sheet").hidden = !results || !sheetOpen;
    if (!results) { box.innerHTML = ""; return; }
    if (results.kind === "turn") {
      const top = results.list[0];
      $("results-title").textContent = `置き方の候補（全${results.total}通り）`;
      box.innerHTML =
        `<h2>期待点の高い順・相手の盤面込み。タップで盤面に重ねて表示</h2>` +
        results.list.map((r, i) => {
          const close = i > 0 && !r.exact && top.ev - r.ev < 2 * Math.max(r.stderr, top.stderr || 0) ? "・ほぼ互角" : "";
          const sub = r.exact ? "正確な値" : `±${r.stderr.toFixed(2)}${close}`;
          const apply = i === selected ? `<span></span><span></span><button type="button" class="primary apply" data-apply="${i}">この手で進める</button>` : "";
          return `<div class="res ${i === selected ? "sel" : ""}" role="button" tabindex="0" data-pick="${i}">
            <span class="rank">${i + 1}</span><span class="plc">${actionHTML(r.action)}</span>
            <span class="ev">${fmtEv(r.ev)}<small>${sub}</small></span>${apply}</div>`;
        }).join("");
    } else {
      $("results-title").textContent = "ファンタジーの最善配置";
      box.innerHTML = `<h2>ロイヤリティ ${results.eval.royalties.total}点・${results.eval.fantasylandCards ? `ファンタジー継続（${results.eval.fantasylandCards}枚）` : "継続なし"}・期待点 ${results.result.value.toFixed(2)}</h2>`;
    }
  }

  function renderFl() {
    const show = results?.kind === "fl" && state.mode === "fl";
    $("fl-board").hidden = !show;
    if (!show) return;
    const h = results.result.hand;
    for (const z of ROWS) {
      $(`fl-${z}`).innerHTML = h[z].map((c) => cardHTML(c, "", "tabindex=-1")).join("");
      $(`fl-name-${z}`).textContent = describe(results.eval.values[z]) + (results.eval.royalties[z] ? ` +${results.eval.royalties[z]}` : "");
    }
    $("fl-discard").innerHTML = results.result.discards.map((c) => cardHTML(c, "", "tabindex=-1")).join("");
  }

  const TITLE = { home: "チャイポ", practice: "対戦形式", turn: "場面判断", fl: "場面判断" };
  const RECO_JA = { after: "置いてすぐ採点", end: "後でまとめて振り返り", before: "最初からおすすめ表示" };
  const spot = (m) => m === "turn" || m === "fl";

  function renderHome() {
    const o = state.opts;
    $("home-play-meta").innerHTML = `<span class="pill">相手${o.opp}人</span><span class="pill">ジョーカー${o.jokers ? o.jokers + "枚" : "なし"}</span><span class="pill">${RECO_JA[o.reco] ?? ""}</span><span class="pill">継続${o.flStay === "14" ? "一律14枚" : "は同じ枚数"}</span>`;
    const st = practice.getStats();
    if (!st.hands && !st.judged) { $("home-stats").innerHTML = ""; return; }
    const rate = st.judged ? Math.round((100 * st.best) / st.judged) + "%" : "—";
    $("home-stats").innerHTML =
      `<div class="tile"><small>対戦したハンド</small><b>${st.hands}</b></div>` +
      `<div class="tile"><small>合計点</small><b>${fmtEv(st.points).replace(".00", "")}</b></div>` +
      `<div class="tile"><small>最善手の率</small><b class="good">${rate}</b></div>`;
  }

  function render() {
    const m = state.mode;
    for (const v of ["home", "practice", "turn", "fl"]) $(`view-${v}`).hidden = m !== v;
    for (const v of ["turn", "fl"]) $(`tab-${v}`).setAttribute("aria-selected", String(m === v));
    $("spot-tabs").hidden = !spot(m);
    $("nav-back").hidden = m === "home";
    document.body.classList.toggle("at-home", m === "home"); // 最初の画面はほかのソルバーと同じ形にする
    $("page-title").textContent = TITLE[m];
    document.title = m === "home" ? "チャイポ ソルバー" : `${TITLE[m]}｜チャイポ ソルバー`;
    $("input-tools").hidden = !spot(m);
    if (m === "home") renderHome();
    if (m === "turn") {
      renderOppInputs();
      for (const z of inputZones()) renderZone(z);
      renderNames();
      $("drawn-hint").textContent = boardCount() === 0 ? "配られたカード（初手は5枚）" : "配られたカード（3枚）";
    }
    if (m === "fl") {
      renderZone("fl");
      $("fl-hint").textContent = `ファンタジーの手札（${state.zones.fl.length}枚 / 14〜17枚）`;
      renderFl();
    }
    if (spot(m)) { renderPalette(); renderResults(); }
    else $("results-sheet").hidden = true;
    if (m === "practice") practice.render();
    $("solve-label").textContent = results && !sheetOpen ? "結果を見る" : "計算する";
    $("opt-theme").value = state.theme;
    $("opt-reco").value = state.opts.reco;
    $("opt-jokers").value = String(state.opts.jokers);
    $("opt-opp").value = String(state.opts.opp);
    $("opt-depth").value = String(state.opts.depth);
    $("opt-ai").value = String(state.opts.ai);
    $("opt-flstay").value = state.opts.flStay;
    save();
  }

  const say = (text, err = false) => { $("msg").textContent = text; $("msg").classList.toggle("err", err); };
  const clearResults = () => { results = null; selected = -1; sheetOpen = false; };

  // ---- 入力操作（検討・ファンタジー） ----
  function addCard(c) {
    const z = state.active;
    if (!inputZones().includes(z) || state.zones[z].length >= capacity(z)) {
      const next = inputZones().find((n) => n !== "dead" && !n.startsWith("o") && state.zones[n].length < capacity(n));
      if (!next) { say("どの枠もいっぱいです", true); return; }
      state.active = next;
      return addCard(c);
    }
    state.zones[z].push(c);
    state.history.push(z);
    clearResults();
    say("");
    render();
  }
  function removeCard(zone, i) {
    state.zones[zone].splice(i, 1);
    const k = state.history.lastIndexOf(zone);
    if (k >= 0) state.history.splice(k, 1);
    state.active = zone;
    clearResults();
    render();
  }

  document.addEventListener("click", (e) => {
    if (!spot(state.mode)) return;
    const t = e.target.closest("[data-add],[data-remove],[data-zone],[data-pick],[data-apply]");
    if (!t) return;
    if (t.dataset.add !== undefined) return addCard(Number(t.dataset.add));
    if (t.dataset.remove) { const [z, i] = t.dataset.remove.split(":"); return removeCard(z, Number(i)); }
    if (t.dataset.apply !== undefined) return applyResult(Number(t.dataset.apply));
    if (t.dataset.pick !== undefined) { selected = selected === Number(t.dataset.pick) ? -1 : Number(t.dataset.pick); return render(); }
    if (t.closest(".sheet")) return;
    if (t.dataset.zone && !busy) { state.active = t.dataset.zone; render(); }
  });
  document.addEventListener("keydown", (e) => {
    const t = e.target.closest?.("[data-pick]");
    if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); t.click(); }
  });

  $("undo").onclick = () => {
    const z = state.history.pop();
    if (!z) return;
    state.zones[z].pop();
    state.active = z;
    clearResults();
    render();
  };
  $("clear").onclick = () => {
    const keep = { opts: state.opts, theme: state.theme, mode: state.mode };
    state = { ...fresh(), ...keep, active: state.mode === "fl" ? "fl" : "top" };
    clearResults();
    say("");
    render();
  };
  const setMode = (m) => {
    if (!TITLE[m]) m = "home";
    if (state.mode === "practice" && m !== "practice") practice.leave();
    for (const id of ["settings", "p-log-sheet"]) $(id).hidden = true;
    state.mode = m;
    if (m === "fl") state.active = "fl";
    else if (state.active === "fl") state.active = "top";
    clearResults();
    render();
    if (m === "practice") practice.ensureStarted();
  };
  // 画面ごとの URL（#play / #spot / #fl）。スマホの「戻る」でトップに戻れるよう履歴に積む
  const HASH = { home: "", practice: "#play", turn: "#spot", fl: "#fl" };
  const modeFromHash = () => Object.keys(HASH).find((k) => HASH[k] && HASH[k] === location.hash) ?? "home";
  const go = (m) => {
    const h = HASH[m];
    if ((location.hash || "") !== h) {
      try {
        if (spot(m) && spot(state.mode)) history.replaceState(null, "", h);
        else history.pushState(null, "", h || location.pathname + location.search);
      } catch {}
    }
    setMode(m);
  };
  window.addEventListener("popstate", () => { const m = modeFromHash(); if (m !== state.mode) setMode(m); });
  $("tab-turn").onclick = () => go("turn");
  $("tab-fl").onclick = () => go("fl");
  $("nav-back").onclick = () => go("home");
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-go]");
    if (t) go(t.dataset.go);
  });
  const applyTheme = () => {
    if (state.theme === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = state.theme;
  };
  $("opt-theme").onchange = (e) => { state.theme = e.target.value; applyTheme(); render(); };
  $("opt-reco").onchange = (e) => { state.opts.reco = e.target.value; practice.settingsChanged(); render(); };
  $("open-settings").onclick = () => { $("settings").hidden = !$("settings").hidden; };
  // 板（結果・設定・履歴）を閉じる
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]");
    if (!c) return;
    const id = c.dataset.close;
    $(id).hidden = true;
    if (id === "results-sheet") { sheetOpen = false; render(); }
    if (id === "p-log-sheet") practice.render();
  });
  $("opt-jokers").onchange = (e) => {
    state.opts.jokers = Number(e.target.value);
    for (const z of Object.keys(state.zones)) state.zones[z] = state.zones[z].filter((c) => !isJoker(c) || c - 51 <= state.opts.jokers);
    clearResults(); practice.settingsChanged(); render(); warmup();
  };
  $("opt-opp").onchange = (e) => {
    state.opts.opp = Number(e.target.value);
    if (state.active.startsWith("o") && Number(state.active[1]) > state.opts.opp) state.active = "top";
    clearResults(); practice.settingsChanged(); render();
  };
  $("opt-depth").onchange = (e) => { state.opts.depth = Number(e.target.value); render(); };
  $("opt-ai").onchange = (e) => { state.opts.ai = Number(e.target.value); render(); };
  $("opt-flstay").onchange = (e) => { state.opts.flStay = e.target.value; clearResults(); practice.settingsChanged(); render(); warmup(); };

  function applyResult(i) {
    const a = results.list[i].action;
    for (const p of a.placements) state.zones[p.row].push(p.card);
    if (a.discard !== null) state.zones.dead.push(a.discard);
    state.zones.drawn = [];
    state.history = [];
    state.active = "drawn";
    clearResults();
    say(boardCount() === 13 ? "13枚そろいました" : "相手の盤面と、次に配られたカードを入れてください");
    render();
  }

  // ---- 計算 ----
  const solver = makeWorker();
  solver.onerror(() => { busy = false; $("solve").disabled = false; say("計算の準備に失敗しました。ページを開き直してください", true); });
  function warmup() { solver.ask({ type: "warmup", jokers: state.opts.jokers, flStay: state.opts.flStay }); }

  const VALID = [0, 5, 7, 9, 11, 13];
  function validateTurn() {
    const n = boardCount(), d = state.zones.drawn.length;
    if (![0, 5, 7, 9, 11].includes(n)) return `自分の盤面は0・5・7・9・11枚のどれかにしてください（今${n}枚）`;
    if (n === 0 && d !== 5) return "初手は配られたカードを5枚入れてください";
    if (n > 0 && d !== 3) return "配られたカードを3枚入れてください";
    for (let i = 1; i <= state.opts.opp; i++) {
      const k = ROWS.reduce((s, r) => s + state.zones[`o${i}-${r}`].length, 0);
      if (!VALID.includes(k)) return `相手${i}の盤面は0・5・7・9・11・13枚のどれかにしてください（今${k}枚）`;
    }
    return "";
  }

  $("solve").onclick = async () => {
    if (busy) return;
    if (results && !sheetOpen) { sheetOpen = true; return render(); }
    let msg;
    if (state.mode === "turn") {
      const err = validateTurn();
      if (err) return say(err, true);
      const opponents = Array.from({ length: state.opts.opp }, (_, i) => oppBoard(i + 1));
      msg = {
        type: "turn",
        board: { top: state.zones.top, middle: state.zones.middle, bottom: state.zones.bottom },
        drawn: state.zones.drawn, dead: state.zones.dead, opponents,
        rollouts: state.opts.depth, jokers: state.opts.jokers, opponentCount: state.opts.opp, flStay: state.opts.flStay,
      };
    } else {
      const n = state.zones.fl.length;
      if (n < 13 || n > 17) return say("ファンタジーは13〜17枚を入れてください", true);
      msg = { type: "fl", cards: state.zones.fl, jokers: state.opts.jokers, opponentCount: state.opts.opp, flStay: state.opts.flStay };
    }
    busy = true;
    $("solve").disabled = true;
    const t0 = performance.now();
    const tick = setInterval(() => say(`計算中… ${((performance.now() - t0) / 1000).toFixed(1)}秒`), 200);
    const r = await solver.ask(msg);
    clearInterval(tick);
    busy = false;
    $("solve").disabled = false;
    if (r.type === "error") return say(r.message, true);
    results = r.type === "turn" ? { kind: "turn", list: r.results, total: r.total, vsReal: true } : { kind: "fl", result: r.result, eval: r.eval };
    selected = r.type === "turn" ? 0 : -1;
    sheetOpen = true;
    say(`${(r.ms / 1000).toFixed(1)}秒で計算しました`);
    render();
  };

  // ---- 練習モード ----
  const practice = createPractice({ getOpts: () => state.opts, rules: rulesNow, save: () => save() });

  // ---- 起動 ----
  onImagesReady(() => render());
  onDarkChange(() => render());
  const boot = (data) => {
    if (data && data.app) { restore(data.app); practice.restore(data.practice); }
    else {
      try { restore(JSON.parse(localStorage.getItem(STORE) || "null")); } catch {}
      practice.restore(null);
    }
    const fromHash = modeFromHash();
    if (location.hash) state.mode = fromHash;
    else if (!(data && data.app)) state.mode = "home";
    applyTheme();
    fillIcons();
    setMode(state.mode);
    warmup();
  };
  window.claude?.hot?.snapshot?.(() => ({ app: state, practice: practice.snapshot() }));
  window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data);
}
