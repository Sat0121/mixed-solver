// トップページ案で共通に使う部品: 種目のデータ、カードの3D配り、自作アイコン
// カード画像はユーザーのトランプデザイン（cards/ と cards/dark/）をそのまま使う
(() => {
  const URL = {
    nlh: "nlh/",
    draw: "draw/",
    ofc: "ofc/",
    super: "super-holdem/",
    sd27: "sd27/",
    a5td: "a5td/",
  };

  // ---- 自作アイコン（24×24の細い線） ----
  const ICON = {
    tree: '<rect x="4.0" y="4.0" width="2.5" height="2.5" rx=".8" stroke-width="1.4"/><rect x="7.9" y="3.5" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="12.3" y="3.5" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="16.7" y="3.5" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="4.7" y="9.1" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="8.4" y="8.4" width="2.5" height="2.5" rx=".8" stroke-width="1.4"/><rect x="12.3" y="7.9" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="16.7" y="7.9" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="4.7" y="13.5" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="9.1" y="13.5" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="12.8" y="12.8" width="2.5" height="2.5" rx=".8" stroke-width="1.4"/><rect x="16.7" y="12.3" width="3.5" height="3.5" rx="1" fill="currentColor" stroke="none"/><rect x="4.7" y="17.9" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="9.1" y="17.9" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="13.5" y="17.9" width="1.1" height="1.1" rx=".5" fill="currentColor" stroke="none" opacity=".35"/><rect x="17.2" y="17.2" width="2.5" height="2.5" rx=".8" stroke-width="1.4"/>',
    holdem: '<rect x="3.6" y="5" width="10" height="14" rx="2" transform="rotate(-12 8.6 12)" fill="var(--tile,transparent)"/><rect x="10.4" y="4.6" width="10" height="14" rx="2" transform="rotate(9 15.4 11.6)" fill="var(--tile,transparent)"/>',
    omaha: '<rect x="3.07" y="8.35" width="6.52" height="9.12" rx="1.17" transform="rotate(-24 6.33 12.91)" fill="var(--tile,transparent)"/><rect x="6.85" y="6.01" width="6.52" height="9.12" rx="1.17" transform="rotate(-8 10.11 10.57)" fill="var(--tile,transparent)"/><rect x="10.63" y="6.01" width="6.52" height="9.12" rx="1.17" transform="rotate(8 13.89 10.57)" fill="var(--tile,transparent)"/><rect x="14.41" y="8.35" width="6.52" height="9.12" rx="1.17" transform="rotate(24 17.67 12.91)" fill="var(--tile,transparent)"/>',
    draw: '<rect x="3.4" y="10" width="6.4" height="9.4" rx="1.28" transform="rotate(-10 6.6 14.7)" fill="var(--tile,transparent)"/><rect x="8.8" y="10.4" width="6.4" height="9.4" rx="1.28" fill="var(--tile,transparent)"/><rect x="14.4" y="4" width="6.4" height="9.4" rx="1.28" transform="rotate(14 17.6 8.7)" fill="currentColor" stroke="none"/><path d="M13.4 5.6l-1.6-1.6M12.6 8.6h-2.2" stroke-width="1.4"/>',
    ofc: '<path d="M4.6 17L3.8 8.2l4.6 3.6L12 5.6l3.6 6.2 4.6-3.6-.8 8.8z" fill="var(--tile,transparent)"/><path d="M4.6 19.8h14.8"/><circle cx="3.8" cy="7.2" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="4.4" r="1.2" fill="currentColor" stroke="none"/><circle cx="20.2" cy="7.2" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="13.6" r="1.4" fill="currentColor" stroke="none"/>',
    stud: '<rect x="1.50" y="11.38" width="5.17" height="7.24" rx="0.93" fill="currentColor" stroke="none"/><rect x="4.14" y="11.38" width="5.17" height="7.24" rx="0.93" fill="currentColor" stroke="none"/><rect x="6.78" y="9.88" width="5.17" height="7.24" rx="0.93" fill="var(--tile,transparent)" stroke-width="1.3"/><rect x="9.41" y="8.38" width="5.17" height="7.24" rx="0.93" fill="var(--tile,transparent)" stroke-width="1.3"/><rect x="12.05" y="6.88" width="5.17" height="7.24" rx="0.93" fill="var(--tile,transparent)" stroke-width="1.3"/><rect x="14.69" y="5.38" width="5.17" height="7.24" rx="0.93" fill="var(--tile,transparent)" stroke-width="1.3"/><rect x="17.33" y="11.38" width="5.17" height="7.24" rx="0.93" fill="currentColor" stroke="none"/>',
    out: '<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5L11 13"/><path d="M17.5 13.5v4a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h4"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    chevron: '<path d="M9 6l6 6-6 6"/>',
  };
  const svg = (n, cls = "ic") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

  // ---- 配りの動き ----
  // 1枚 = { c: カード名, up: 表向きで止まるか, k: [[時刻, 姿勢], ...] }  時刻は 0〜1、姿勢の長さの単位はカードの幅
  const DECK = { x: 0, y: -4.6, z: 0, rx: 0, ry: 180, rz: -24, o: 0 };
  function deal(c, x, y, rz, t0, d = 0.13, up = true) {
    const A = { x, y, z: 0, rx: 0, ry: 180, rz, o: 1 };
    return { c, up, k: [[0, DECK], [t0, DECK], [t0 + d * 0.4, { x: x * 0.55, y: (y + DECK.y) / 2, z: 1.5, rx: -10, ry: 180, rz: rz / 2, o: 1 }],
      [t0 + d * 0.72, A], [t0 + d, { ...A, ry: up ? 0 : 180 }]] };
  }
  // 配ったカードを持ち上げて裏返し、捨て札へ飛ばす
  function discard(card, t0, t1) {
    const last = card.k[card.k.length - 1][1];
    card.k.push([t0, last], [t0 + (t1 - t0) * 0.45, { ...last, y: last.y - 0.9, z: 1.2, ry: 180, rz: last.rz - 8 }], [t1, { x: 3.4, y: -2.6, z: 0.4, rx: 0, ry: 180, rz: 34, o: 0 }]);
    return card;
  }
  const row = (n, gap) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

  const GAMES = [
    { id: "holdem", name: "ホールデム", en: "No Limit Hold'em", icon: "holdem", url: URL.nlh, solver: "NLH",
      more: [{ id: "super", icon: "holdem", url: URL.super, solver: "NL Super Hold'em" }],
      desc: "手札2枚と場の5枚。トーナメント9maxのプリフロップと、代表的なフロップの戦略をソルバーで解いた表を見る。",
      fit: [6.0, 5.2],
      cards: () => {
        const xs = row(5, 1.08);
        return [deal("Ah", -0.56, 1.5, -7, 0.0), deal("Kh", 0.56, 1.5, 7, 0.08),
          ...["Qh", "Jh", "Th"].map((c, i) => deal(c, xs[i], -0.45, 0, 0.3 + i * 0.07)),
          deal("3c", xs[3], -0.45, 0, 0.62), deal("7d", xs[4], -0.45, 0, 0.8)];
      } },
    { id: "omaha", name: "オマハ", en: "Pot-Limit Omaha", icon: "omaha", url: null, solver: null,
      desc: "手札4枚から2枚、場から3枚。ソルバーはこれから作ります。",
      fit: [6.0, 5.2],
      cards: () => {
        const xs = row(4, 0.66), bx = row(5, 1.08);
        return [...["As", "Ad", "Ks", "Qd"].map((c, i) => deal(c, xs[i], 1.45 + Math.abs(i - 1.5) * 0.08, (i - 1.5) * 8, i * 0.07)),
          ...["9s", "8s", "2d"].map((c, i) => deal(c, bx[i], -0.55, 0, 0.36 + i * 0.07)),
          deal("7c", bx[3], -0.55, 0, 0.66), deal("3s", bx[4], -0.55, 0, 0.84)];
      } },
    { id: "draw", name: "ドロー", en: "2-7 Triple Draw / Badugi", icon: "draw", url: URL.draw, solver: "2-7 / Badugi",
      more: [{ id: "sd27", icon: "draw", url: URL.sd27, solver: "NL 2-7 Single Draw" }, { id: "a5td", icon: "draw", url: URL.a5td, solver: "A-5 Triple Draw" }],
      desc: "5枚から要らないカードを捨てて引き直す。7人卓のリミット戦で、AI 6人と打つか、場面を入れて最善を調べる。",
      fit: [5.6, 4.8],
      cards: () => {
        const xs = row(5, 0.98), pos = (i) => [xs[i], 0.55 + (i - 2) ** 2 * 0.06, (i - 2) * 5];
        const first = ["7c", "5d", "Kh", "3s", "Qc"].map((c, i) => deal(c, ...pos(i), i * 0.07));
        discard(first[2], 0.44, 0.62); discard(first[4], 0.48, 0.66);
        return [...first, deal("4h", ...pos(2), 0.7, 0.13), deal("2c", ...pos(4), 0.8, 0.13)];
      } },
    { id: "ofc", name: "チャイポ", en: "Pineapple OFC", icon: "ofc", url: URL.ofc, solver: "チャイポ",
      desc: "上3枚・中5枚・下5枚に置いていく。ジョーカーありのプログレッシブで、AIと実戦するか、盤面を入れて置き方を計算する。",
      fit: [6.0, 5.4],
      cards: () => {
        const mid = row(5, 1.05);
        const plan = [["Qs", mid[0], -1.6], ["Qc", mid[1], -1.6], ["2d", mid[2], -1.6], // 上段は左詰め
          ...["6h", "6d", "6c", "4s", "4h"].map((c, i) => [c, mid[i], 0]),
          ...["8s", "9s", "Ts", "Js", "joker-red"].map((c, i) => [c, mid[i], 1.6])];
        const order = [8, 9, 10, 11, 12, 3, 4, 5, 6, 7, 0, 1, 2]; // 下の段から置いていく
        return order.map((j, n) => deal(plan[j][0], plan[j][1], plan[j][2], 0, n * 0.065, 0.12));
      } },
    { id: "stud", name: "スタッド", en: "Seven Card Stud", icon: "stud", url: null, solver: null,
      desc: "伏せ札と表向きのカードが1枚ずつ増えていく。ソルバーはこれから作ります。",
      fit: [6.4, 5.0],
      cards: () => {
        const xs = row(7, 0.8);
        const plan = [["back", false], ["back", false], ["Ac", true], ["Kc", true], ["Qc", true], ["Jc", true], ["back", false]];
        const t = [0, 0.07, 0.14, 0.34, 0.5, 0.66, 0.82];
        // 伏せ札は下をそろえ、表のカード（看板）だけ1枚ごとに上がる階段にする
        let k = 0;
        return plan.map(([c, up], i) => deal(c, xs[i], up ? 0.75 - ++k * 0.32 : 0.75, 0, t[i], 0.13, up));
      } },
  ];

  // ---- 3Dのカード ----
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const KEYS = ["x", "y", "z", "rx", "ry", "rz", "o"];
  function poseAt(k, p) {
    if (p <= k[0][0]) return k[0][1];
    for (let i = 1; i < k.length; i++) {
      const [t1, b] = k[i];
      if (p <= t1) {
        const [t0, a] = k[i - 1];
        const f = t1 === t0 ? 1 : ease((p - t0) / (t1 - t0));
        const o = {};
        for (const n of KEYS) o[n] = a[n] + (b[n] - a[n]) * f;
        return o;
      }
    }
    return k[k.length - 1][1];
  }
  // ソルバーのページ（1つ下のフォルダ）から使うときは window.SCN_BASE = "../" にする
  const BASE = window.SCN_BASE || "";
  const img = (n) => `<img class="lt" src="${BASE}cards/${n}.svg" alt="" draggable="false"><img class="dk" src="${BASE}cards/dark/${n}.svg" alt="" draggable="false">`;

  /** stage（大きさの基準）に scene（3Dの入れ物）を作り、その種目のカードを置く。戻り値の set(p) で 0〜1 の進み具合を描く */
  function mount(stage, game, { scene: sceneCls = "" } = {}) {
    const scene = document.createElement("div");
    scene.className = `scene ${sceneCls}`;
    const cards = game.cards();
    scene.innerHTML = cards.map((c) =>
      `<div class="cd"><div class="fc fr">${c.c === "back" ? img("back") : img(c.c)}</div><div class="fc bk">${img("back")}</div></div>`).join("");
    stage.append(scene);
    const els = [...scene.children];
    let u = 60, last = 0;
    const size = () => {
      const w = stage.clientWidth, h = stage.clientHeight || w;
      u = Math.max(26, Math.min(w / game.fit[0], h / game.fit[1], 132));
      scene.style.setProperty("--u", `${u}px`);
      set(last);
    };
    function set(p) {
      last = p;
      cards.forEach((c, i) => {
        const q = poseAt(c.k, p);
        const s = els[i].style;
        s.transform = `translate3d(${(q.x - 0.5) * u}px,${(q.y - 0.7) * u}px,${q.z * u}px) rotateX(${q.rx}deg) rotateY(${q.ry}deg) rotateZ(${q.rz}deg)`;
        s.opacity = q.o;
      });
    }
    const ro = new ResizeObserver(size);
    ro.observe(stage);
    size();
    return { set, scene, game };
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  // Super Hold'em の配り（手札3枚と場の5枚）。トップの種目一覧には入れず、アニメーションだけに使う
  // トップページには出さない種目（ソルバーのページの背景だけで使う）
  const EXTRA = {
    super: { id: "super", name: "スーパーホールデム", en: "NL Super Hold'em", icon: "holdem",
      fit: [6.0, 5.2],
      cards: () => {
        const xs = row(3, 0.78), bx = row(5, 1.08);
        return [...["As", "Kh", "Qd"].map((c, i) => deal(c, xs[i], 1.45 + Math.abs(i - 1) * 0.08, (i - 1) * 9, i * 0.08)),
          ...["Jc", "Ts", "9s"].map((c, i) => deal(c, bx[i], -0.55, 0, 0.32 + i * 0.07)),
          deal("2c", bx[3], -0.55, 0, 0.64), deal("7d", bx[4], -0.55, 0, 0.82)];
      } },
  };

  // A-5 トリプルドローの配り。Aがいちばん低く、ストレートとフラッシュは関係ない。K と Q を捨てて 3 と A を引き、5-4-3-2-A（いちばん強いロー）に
  const A5 = { id: "a5td", name: "A-5", en: "A-5 Triple Draw", icon: "draw",
    fit: [5.6, 4.8],
    cards: () => {
      const xs = row(5, 0.98), pos = (i) => [xs[i], 0.55 + (i - 2) ** 2 * 0.06, (i - 2) * 5];
      const first = ["5d", "4h", "Kh", "2d", "Qc"].map((c, i) => deal(c, ...pos(i), i * 0.07));
      discard(first[2], 0.44, 0.62); discard(first[4], 0.48, 0.66);
      return [...first, deal("3s", ...pos(2), 0.7, 0.13), deal("Ac", ...pos(4), 0.8, 0.13)];
    } };
  EXTRA.a5td = A5;

  const SUPER = { id: "super", name: "Super Hold'em", en: "NL Super Hold'em", icon: "holdem", url: URL.super, solver: "NL Super Hold'em",
    fit: [6.0, 5.2],
    cards: () => {
      const xs = row(5, 1.08);
      return [deal("As", -0.95, 1.5, -10, 0.0), deal("Kh", 0, 1.42, 0, 0.07), deal("Qd", 0.95, 1.5, 10, 0.14),
        ...["Jc", "Ts", "9s"].map((c, i) => deal(c, xs[i], -0.45, 0, 0.36 + i * 0.07)),
        deal("2c", xs[3], -0.45, 0, 0.66), deal("7d", xs[4], -0.45, 0, 0.84)];
    } };
  window.SCN = { GAMES, EXTRA, URL, ICON, svg, mount, reduce, SUPER, A5 };
})();
