// ソルバーのページの背景に、その種目の配りのアニメーションを流す（トップページと同じ部品を使う）
// 使い方: <script>window.SCN_BASE="../"</script><script src="../shared.js"></script>
//         <script src="../bg.js" data-game="holdem" data-show="#landing"></script>
// data-show の要素が見えているあいだだけ流し、ほかの画面では消す
(() => {
  const me = document.currentScript;
  const { GAMES, EXTRA, mount, reduce } = window.SCN || {};
  if (!mount) return;
  const id = me.dataset.game, sel = me.dataset.show;
  const game = GAMES.find((g) => g.id === id) || EXTRA[id];
  if (!game) return;

  const css = document.createElement("style");
  css.textContent = `
.msbg{position:fixed;inset:0;z-index:-1;pointer-events:none;perspective:1200px;perspective-origin:50% 40%;opacity:0;transition:opacity .5s}
.msbg.on{opacity:var(--msbg-o,.5)}
.msbg .stage{position:absolute;left:0;right:0;top:14svh;bottom:10svh;transform-style:preserve-3d}
.msbg .slide{position:absolute;inset:0;transform-style:preserve-3d;will-change:transform,opacity}
.msbg .scene{position:absolute;left:50%;top:50%;width:0;height:0;transform-style:preserve-3d}
.msbg .cd{position:absolute;left:0;top:0;width:var(--u);height:calc(var(--u) * 1.4);transform-style:preserve-3d;will-change:transform}
.msbg .fc{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:9%;overflow:hidden;box-shadow:0 8px 18px rgba(0,0,0,.3)}
.msbg .fc img{width:100%;height:100%;display:block}
.msbg .bk{transform:rotateY(180deg)}
.msbg .dk{display:none}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .msbg .dk{display:block}:root:not([data-theme=light]) .msbg .lt{display:none}}
:root[data-theme=dark] .msbg .dk{display:block}
:root[data-theme=dark] .msbg .lt{display:none}`;
  document.head.append(css);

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
    sc.set(still ? 1 : Math.min(1, t / T_DEAL));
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
    if (on && !running) { running = true; prev = performance.now(); requestAnimationFrame(frame); }
    else if (!on) running = false;
  }
  if (target) new MutationObserver(check).observe(document.body, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
  document.addEventListener("visibilitychange", check);
  addEventListener("hashchange", check);
  check();
})();
