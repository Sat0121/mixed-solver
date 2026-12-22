// ソルバーのページの背景に、その種目の配りのアニメーションを流す（トップページと同じ部品を使う）
// 使い方: <script>window.SCN_BASE="../"</script><script src="../shared.js"></script>
//         <script src="../bg.js" data-game="holdem" data-show="#landing"></script>
// data-show の要素が見えているあいだだけ流し、ほかの画面では消す
(() => {
  const me = document.currentScript;
  const { GAMES, EXTRA, mount, reduce } = window.SCN || {};
  if (!mount) return;
  const id = me.dataset.game, sel = me.dataset.show;
  const noBg = me.dataset.bg === "off"; // そのページに自前の配りがあるときは、戻るボタンだけ出す
  const game = GAMES.find((g) => g.id === id) || (EXTRA || {})[id];
  if (!game && !noBg) return;

  const css = document.createElement("style");
  css.textContent = `
.msbg{position:fixed;inset:0;z-index:-1;pointer-events:none;perspective:1200px;perspective-origin:50% 40%;opacity:0;transition:opacity .5s}
.msbg.on{opacity:var(--msbg-o,.5)}
.msbg .stage{position:absolute;left:0;right:0;top:14svh;bottom:10svh;transform-style:preserve-3d}
.msbg .slide{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform,opacity}
.msbg .scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}
.msbg .cd{position:absolute;left:0;top:0;width:var(--u);height:calc(var(--u) * 1.4);transform-style:preserve-3d;will-change:transform}
.msbg .fc{position:absolute;inset:0;left:0;top:0;width:auto;transform:none;display:block;text-align:initial;gap:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:9%;overflow:hidden;box-shadow:0 8px 18px rgba(0,0,0,.3)}
.msbg .fc img{width:100%;height:100%;display:block}
.msbg .fc.bk{transform:rotateY(180deg)}
.msbg .dk{display:none}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .msbg .dk{display:block}:root:not([data-theme=light]) .msbg .lt{display:none}}
:root[data-theme=dark] .msbg .dk{display:block}
:root[data-theme=dark] .msbg .lt{display:none}`;
  document.head.append(css);

  // 最初の画面の左上に、MIXED Solver のトップへ戻るボタンを出す
  const home = document.createElement("a");
  home.className = "mshome";
  home.href = window.SCN_BASE || "../";
  home.setAttribute("aria-label", "MIXED Solverのトップに戻る");
  home.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg><span>MIXED Solver</span>';
  const hcss = document.createElement("style");
  hcss.textContent = `
.mshome{position:fixed;z-index:60;top:max(14px,env(safe-area-inset-top,0px));left:max(14px,env(safe-area-inset-left,0px));display:none;align-items:center;gap:6px;height:40px;padding:0 16px 0 10px;border-radius:999px;background:var(--empty,rgba(127,127,127,.16));color:var(--ink,inherit);text-decoration:none;font:700 15px/1 "Space Grotesk",system-ui,sans-serif;-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.mshome svg{width:18px;height:18px}
.mshome.on{display:inline-flex}
.mshome:active{transform:scale(.96)}`;
  document.head.append(hcss);
  document.body.append(home);

  if (noBg) {
    const tg = sel ? document.querySelector(sel) : null;
    const chk = () => home.classList.toggle("on", !!tg && tg.getClientRects().length > 0);
    if (tg) new MutationObserver(chk).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
    addEventListener("hashchange", chk);
    chk();
    return;
  }
  const bg = document.createElement("div");
  bg.className = "msbg";
  bg.setAttribute("aria-hidden", "true");
  bg.innerHTML = '<div class="stage"><div class="slide"></div></div>';
  document.body.prepend(bg);
  const slide = bg.querySelector(".slide");
  const sc = mount(slide, game);

  // 配る → 見せる → 消えて、また配る
  const T_DEAL = 3.4, T_HOLD = 2.2, T_OUT = 0.8, T_ONE = T_DEAL + T_HOLD + T_OUT;
  const target = sel ? document.querySelector(sel) : null;
  const visible = () => !document.hidden && (!target || target.getClientRects().length > 0);
  let t = 0, prev = performance.now(), running = false;
  function draw(time) {
    const still = reduce.matches;
    const sway = still ? 0 : Math.sin(time / 2600);
    const out = still ? 0 : Math.max(0, (t - T_DEAL - T_HOLD) / T_OUT);
    sc.set(still ? 1 : Math.min(1, t / (T_DEAL * (game.slow || 1))));
    slide.style.opacity = 1 - out;
    slide.style.transform = `translateZ(${out * 160}px)`;
    sc.scene.style.transform = `rotateX(${20 + sway * 3}deg) rotateY(${sway * 12}deg)`;
  }
  function frame(time) {
    if (!running) return;
    t += Math.min(0.05, (time - prev) / 1000); prev = time;
    if (t >= T_ONE) t -= T_ONE;
    draw(time);
    if (reduce.matches) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function check() {
    const on = visible();
    bg.classList.toggle("on", on);
    home.classList.toggle("on", !!target && target.getClientRects().length > 0);
    if (on && !running) { running = true; prev = performance.now(); requestAnimationFrame(frame); }
    else if (!on) running = false;
  }
  if (target) new MutationObserver(check).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
  document.addEventListener("visibilitychange", check);
  addEventListener("hashchange", check);
  check();
})();
