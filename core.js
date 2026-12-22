// トップページ案（スタイリッシュ版）で共通に使う部品
// ・ENTRIES: 開けるソルバーと準備中の種目の一覧
// ・slideshow(): 種目ごとの配るアニメーションを、切り替え効果つきで自動で順番に流す
// ・ソルバーをこのページの中で開く（埋め込み）。使えないときはリンクで別画面に開く
(() => {
  const { GAMES, svg, mount, reduce, SUPER } = SCN;
  const $ = (id) => document.getElementById(id);

  // アニメーションの並び。ホールデムのすぐ後に Super Hold'em（手札3枚）を入れる
  const ANIMS = [];
  GAMES.forEach((g) => { ANIMS.push(g); if (g.id === "holdem" && SUPER) ANIMS.push(SUPER); });

  // 開くボタンの一覧。gi はアニメーションの番号
  const ENTRIES = [];
  GAMES.forEach((g) => {
    const gi = ANIMS.indexOf(g);
    if (!g.url) { ENTRIES.push({ key: g.id, gi, label: g.name, en: g.en, icon: g.icon, url: null }); return; }
    ENTRIES.push({ key: g.id, gi, label: g.solver, en: g.en, icon: g.icon, url: g.url, solver: g.solver });
    (g.more || []).forEach((m) => ENTRIES.push({ key: m.id, gi: m.id === "super" && SUPER ? ANIMS.indexOf(SUPER) : gi,
      label: m.solver.replace(/^NL /, ""), en: m.solver, icon: m.icon, url: m.url, solver: m.solver }));
  });

  // ---- 背景のスライドショー ----
  const T_DEAL = 3.4, T_HOLD = 1.8, T_X = 0.9, T_ONE = T_DEAL + T_HOLD + T_X;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  const TRANS = [
    [(f) => ({ t: `rotateY(${f * 180}deg)`, o: f < 0.5 ? 1 : 0 }), (f) => ({ t: `rotateY(${-180 + f * 180}deg)`, o: f < 0.5 ? 0 : 1 })],
    [(f) => ({ t: `translateZ(${f * 520}px)`, o: 1 - f }), (f) => ({ t: `translateZ(${(f - 1) * 700}px)`, o: f })],
    [(f) => ({ t: `translateX(${-f * 55}%) rotateY(${f * 80}deg)`, o: 1 - f * 0.9 }), (f) => ({ t: `translateX(${(1 - f) * 55}%) rotateY(${-(1 - f) * 80}deg)`, o: f })],
    [(f) => ({ t: `translateY(${f * 40}%) rotateX(${-f * 70}deg)`, o: 1 - f }), (f) => ({ t: `translateY(${-(1 - f) * 40}%) rotateX(${(1 - f) * 70}deg)`, o: f })],
    [(f) => ({ t: `rotateZ(${f * 25}deg) scale(${1 - f * 0.5})`, o: 1 - f }), (f) => ({ t: `rotateZ(${(f - 1) * 25}deg) scale(${0.5 + f * 0.5})`, o: f })],
  ];
  const loops = [];
  let running = true, prev = performance.now();
  function tick(time) {
    if (!running) return;
    const dt = Math.min(0.05, (time - prev) / 1000); prev = time;
    loops.forEach((f) => f(dt, time));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  function setRunning(on) { if (on === running) return; running = on; if (on) { prev = performance.now(); requestAnimationFrame(tick); } }
  document.addEventListener("visibilitychange", () => setRunning(!document.hidden && !document.body.classList.contains("run-on")));

  /** stage の中で全種目を順番に流す。onChange(i) は表に出る種目が変わったとき */
  function slideshow(stage, { onChange = () => {}, tilt = 20, games = ANIMS } = {}) {
    const slides = games.map((g) => {
      const el = document.createElement("div");
      el.className = "slide";
      stage.append(el);
      return { el, sc: mount(el, g) };
    });
    let idx = 0, t = 0, shown = -1;
    const api = { go(i) { idx = i; t = 0; } };
    loops.push((dt, time) => {
      t += dt;
      const len = reduce.matches ? 6 : T_ONE;
      if (t >= len) { t -= len; idx = (idx + 1) % slides.length; }
      const still = reduce.matches, sway = still ? 0 : Math.sin(time / 2600);
      const nxt = (idx + 1) % slides.length;
      const inX = !still && t > T_DEAL + T_HOLD;
      const f = inX ? ease((t - T_DEAL - T_HOLD) / T_X) : 0;
      const tr = TRANS[idx % TRANS.length];
      slides.forEach((s, j) => {
        let st = null, p = 0;
        if (j === idx) { st = inX ? tr[0](f) : { t: "none", o: 1 }; p = still ? 1 : Math.min(1, t / (T_DEAL * (games[j].slow || 1))); }
        else if (inX && j === nxt) st = tr[1](f);
        if (!st) { s.el.style.visibility = "hidden"; return; }
        s.el.style.visibility = "visible";
        s.el.style.transform = st.t;
        s.el.style.opacity = st.o;
        s.sc.set(p);
        s.sc.scene.style.transform = `rotateX(${tilt + sway * 3}deg) rotateY(${sway * 12}deg)`;
      });
      if (idx !== shown) { shown = idx; onChange(idx); }
    });
    return api;
  }

  /** stage で1種目だけを、配る → 見せる → 山に戻す のくり返しで流す（タイルの中など） */
  function loopOne(stage, game, { offset = 0, tilt = 24 } = {}) {
    const sc = mount(stage, game);
    let t = offset;
    const L = 3.4 + 2.2 + 0.8 + 0.5;
    loops.push((dt, time) => {
      if (reduce.matches) { sc.set(1); return; }
      t = (t + dt) % L;
      const D = 3.4 * (game.slow || 1); // 場面の多い種目は配る時間を長くする
      const p = t < D ? t / D : t < 5.6 ? 1 : t < 6.4 ? 1 - (t - 5.6) / 0.8 : 0;
      sc.set(p);
      const sway = Math.sin(time / 2600 + offset);
      sc.scene.style.transform = `rotateX(${tilt + sway * 3}deg) rotateY(${sway * 10}deg)`;
    });
    return sc;
  }

  // ---- ソルバーをこのページの中で開く ----
  let embedApi = null;
  const ready = (async () => { try { embedApi = await window.claude?.use?.("embed"); } catch { embedApi = null; } return !!embedApi?.render; })();
  const byKey = Object.fromEntries(ENTRIES.filter((e) => e.url).map((e) => [e.key, e]));
  const frames = {};
  let homeY = 0;
  function frameFor(e) {
    if (frames[e.key]) return frames[e.key];
    const el = document.createElement("div");
    el.className = "frame"; el.title = e.solver; el.hidden = true;
    el.innerHTML = `<div class="fallback"><a class="go" href="${e.url}">${svg("out")}${e.solver}</a></div>`;
    $("run").append(el); frames[e.key] = el;
    embedApi.render(el, { server: "Artifacts", tool: "render_artifact", input: { slug: e.url } }).catch(() => {});
    return el;
  }
  async function route() {
    const m = location.hash.match(/^#open-(\w+)$/);
    const e = m && byKey[m[1]];
    const on = !!(e && (await ready));
    const was = document.body.classList.contains("run-on");
    if (on && !was) homeY = scrollY;
    document.body.classList.toggle("run-on", on);
    setRunning(!on && !document.hidden);
    $("run").hidden = !on;
    const back = $("back"); if (back) back.hidden = !on;
    const out = $("open-out"); if (out) { out.hidden = !on; if (on) { out.href = e.url; out.innerHTML = svg("out"); } }
    const t = $("run-title"); if (t) t.textContent = on ? e.solver : "";
    document.title = on ? `${e.solver} | MIXED Solver` : "MIXED Solver";
    if (on) {
      const el = frameFor(e);
      Object.values(frames).forEach((f) => (f.hidden = f !== el));
      scrollTo(0, 0);
    } else if (was) scrollTo(0, homeY);
  }
  document.addEventListener("click", async (ev) => {
    const a = ev.target.closest("a[data-open]");
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    if (await ready) location.hash = "open-" + a.dataset.open; else location.href = a.href;
  });
  function home(ev) {
    if (!document.body.classList.contains("run-on")) return;
    ev.preventDefault();
    // ページ側が戻り先（種目の画面など）を決めていれば、そこへ戻る
    const to = window.HUB?.homeHash?.();
    if (to) { location.hash = to; return; }
    try { history.pushState(null, "", location.pathname + location.search); route(); } catch { location.hash = "top"; }
  }
  addEventListener("hashchange", route);
  addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-home]").forEach((el) => el.addEventListener("click", home));
    route();
  });

  window.HUB = { ENTRIES, slideshow, loopOne, svg, GAMES, ANIMS };
})();
