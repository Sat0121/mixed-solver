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
    plo: "plo/",
    plo8: "plo8/",
    stud: "stud/",
    stud8: "stud8/",
    razz: "razz/",
    archie: "archie/",
    sixarchie: "6card-archie/",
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
    { id: "omaha", name: "オマハ", en: "Pot-Limit Omaha", icon: "omaha", url: URL.plo, solver: "PLO",
      more: [{ id: "plo8", icon: "omaha", url: URL.plo8, solver: "PLO8" }],
      desc: "手札4枚から2枚、場から3枚。ソルバーはこれから作ります。",
      fit: [6.0, 5.2],
      cards: () => {
        const xs = row(4, 0.66), bx = row(5, 1.08);
        return [...["As", "Ad", "Ks", "Qd"].map((c, i) => deal(c, xs[i], 1.45 + Math.abs(i - 1.5) * 0.08, (i - 1.5) * 8, i * 0.07)),
          ...["9s", "8s", "2d"].map((c, i) => deal(c, bx[i], -0.55, 0, 0.36 + i * 0.07)),
          deal("7c", bx[3], -0.55, 0, 0.66), deal("3s", bx[4], -0.55, 0, 0.84)];
      } },
    { id: "draw", name: "ドロー", en: "2-7 Triple Draw / Badugi", icon: "draw", url: URL.draw, solver: "2-7 / Badugi",
      more: [{ id: "sd27", icon: "draw", url: URL.sd27, solver: "NL 2-7 Single Draw" }, { id: "a5td", icon: "draw", url: URL.a5td, solver: "A-5 Triple Draw" }, { id: "archie", icon: "draw", url: URL.archie, solver: "Archie" }, { id: "sixarchie", icon: "draw", url: URL.sixarchie, solver: "6 Card Archie" }],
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
    { id: "stud", name: "スタッド", en: "Seven Card Stud", icon: "stud", url: URL.stud, solver: "Stud",
      more: [{ id: "stud8", icon: "stud", url: URL.stud8, solver: "Stud8" }, { id: "razz", icon: "stud", url: URL.razz, solver: "Razz" }],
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

// ---- PLO系・Stud系の専用の配り（games.js と同じ）。トップの Omaha と Stud は PLO と Stud の配りを使う ----
// PLO系・Stud系の配り。裏向きで配ってから開き、最後に勝ち手の5枚を持ち上げて、使わないカードを薄くする
(() => {
  const DECK = { x: 0, y: -4.6, z: 0, rx: 0, ry: 180, rz: -24, o: 0 };
  const row = (n, gap) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
  // 配る（up=false なら裏向きのまま置く）
  function deal(c, x, y, rz, t0, d = 0.12, up = true) {
    const A = { x, y, z: 0, rx: 0, ry: 180, rz, o: 1 };
    return { c, x, y, k: [[0, DECK], [t0, DECK], [t0 + d * 0.4, { x: x * 0.55, y: (y + DECK.y) / 2, z: 1.5, rx: -10, ry: 180, rz: rz / 2, o: 1 }],
      [t0 + d * 0.72, A], [t0 + d, { ...A, ry: up ? 0 : 180 }]] };
  }
  const last = (cd) => cd.k[cd.k.length - 1][1];
  const to = (cd, t0, t1, patch) => { cd.k.push([t0, last(cd)], [t1, { ...last(cd), ...patch }]); };
  // 裏向きのカードを開く
  const open = (cd, t0, d = 0.07) => to(cd, t0, t0 + d, { ry: 0, z: 0 });
  // 勝ち手（names に入っているカード）を持ち上げ、ほかを薄くする
  const show = (cards, names, t0, t1) => cards.forEach((cd) => to(cd, t0, t1,
    names.includes(cd.c) ? { y: cd.y - 0.3, z: 0.3, o: 1 } : { y: cd.y, z: 0, o: 0.32 }));

  // ---- オマハ（ハンド4枚から2枚、ボードから3枚） ----
  function omaha(hand, board, t) {
    const hx = row(4, 0.7), bx = row(5, 1.08);
    const h = hand.map((c, i) => deal(c, hx[i], 1.5 + Math.abs(i - 1.5) * 0.08, (i - 1.5) * 7, i * 0.05, 0.12, false));
    const b = board.map((c, i) => deal(c, bx[i], -0.55, 0, t.board[i]));
    h.forEach((cd, i) => open(cd, t.open + i * 0.025));
    return { all: [...h, ...b] };
  }
  const PLO = { id: "plo", name: "PLO", en: "Pot-Limit Omaha", fit: [6.0, 5.4],
    // A♠Q♠ ＋ ボードの T♠9♠2♠ ＝ Aハイのフラッシュ（K♦J♦は使えない）
    cards: () => { const g = omaha(["As", "Kd", "Qs", "Jd"], ["Ts", "9s", "4c", "2s", "7h"], { board: [0.26, 0.31, 0.36, 0.48, 0.6], open: 0.74 });
      show(g.all, ["As", "Qs", "Ts", "9s", "2s"], 0.9, 0.97); return g.all; },
    caps: [[0, "ハンド4枚から2枚、ボードから3枚"], [0.9, "ハイ：A♠Q♠でAハイのフラッシュ"]] };
  const PLO8 = { id: "plo8", name: "PLO8", en: "PLO Hi-Lo", fit: [6.0, 5.4],
    // ハイ：K♠Q♠ ＋ J♠T♠7♠ ＝ Kハイのフラッシュ ／ ロー：A♦2♣ ＋ 3♥4♦7♠ ＝ 7-4-3-2-A
    cards: () => { const g = omaha(["Ad", "2c", "Ks", "Qs"], ["3h", "7s", "Js", "4d", "Ts"], { board: [0.24, 0.29, 0.34, 0.44, 0.54], open: 0.66 });
      show(g.all, ["Ks", "Qs", "Js", "Ts", "7s"], 0.8, 0.85);
      show(g.all, ["Ad", "2c", "3h", "4d", "7s"], 0.91, 0.96); return g.all; },
    caps: [[0, "ハイとローを別々の2枚で作る"], [0.8, "ハイ：K♠Q♠でKハイのフラッシュ"], [0.91, "ロー：A♦2♣で7-4-3-2-A"]] };

  // ---- スタッド（裏2枚・表4枚・裏1枚。表のカードは1枚ごとに上がる階段） ----
  function stud(cards7, t) {
    const xs = row(7, 0.8), down = [true, true, false, false, false, false, true];
    let k = 0;
    const all = cards7.map((c, i) => deal(c, xs[i], down[i] ? 0.75 : 0.75 - ++k * 0.3, 0, t.deal[i], 0.12, !down[i]));
    [0, 1, 6].forEach((i, n) => open(all[i], t.open + n * 0.03));
    return all;
  }
  const STUD = { id: "stud", name: "Stud", en: "Seven Card Stud", fit: [6.4, 5.0],
    // 9♠9♦ ／ K♣ 9♥ 4♠ K♦ ／ 2♣ → 9のフルハウス
    cards: () => { const a = stud(["9s", "9d", "Kc", "9h", "4s", "Kd", "2c"], { deal: [0, 0.06, 0.12, 0.28, 0.4, 0.52, 0.64], open: 0.78 });
      show(a, ["9s", "9d", "9h", "Kc", "Kd"], 0.9, 0.96); return a; },
    caps: [[0, "裏2枚・表4枚・裏1枚の7枚から5枚"], [0.9, "ハイ：9とKのフルハウス"]] };
  const STUD8 = { id: "stud8", name: "Stud8", en: "Stud Hi-Lo", fit: [6.4, 5.0],
    // A♠3♦ ／ 5♣ K♥ 4♥ K♠ ／ 8♦ → ハイ：Kのワンペア ／ ロー：8-5-4-3-A
    cards: () => { const a = stud(["As", "3d", "5c", "Kh", "4h", "Ks", "8d"], { deal: [0, 0.05, 0.1, 0.24, 0.34, 0.44, 0.54], open: 0.68 });
      show(a, ["Kh", "Ks", "As", "8d", "5c"], 0.8, 0.84);
      show(a, ["As", "3d", "4h", "5c", "8d"], 0.9, 0.94); return a; },
    caps: [[0, "ハイとローを同じ7枚から作る"], [0.8, "ハイ：Kのワンペア"], [0.9, "ロー：8-5-4-3-A"]] };
  const RAZZ = { id: "razz", name: "Razz", en: "Razz", fit: [6.4, 5.0],
    // K♦2♣ ／ 5♥ 7♠ 3♦ Q♣ ／ A♣ → 7-5-3-2-A（Aがいちばん低い）
    cards: () => { const a = stud(["Kd", "2c", "5h", "7s", "3d", "Qc", "Ac"], { deal: [0, 0.06, 0.12, 0.28, 0.4, 0.52, 0.64], open: 0.78 });
      show(a, ["Ac", "2c", "3d", "5h", "7s"], 0.9, 0.96); return a; },
    caps: [[0, "いちばん低い5枚が勝ち"], [0.9, "ロー：7-5-3-2-A"]] };

  window.MIX2 = { PLO, PLO8, STUD, STUD8, RAZZ };
})();
(() => {
  const set = (id, g) => { const t = SCN.GAMES.find((x) => x.id === id); if (t) { t.cards = g.cards; t.fit = g.fit; } };
  set("omaha", MIX2.PLO); set("stud", MIX2.STUD);
  SCN.EXTRA.plo8 = MIX2.PLO8; SCN.EXTRA.stud8 = MIX2.STUD8; SCN.EXTRA.razz = MIX2.RAZZ;
})();

// Archie と 6 Card Archie の配り（draw-solver のアニメーションと同じ動き）
(() => {
  const DECK = { x: 0, y: -4.6, z: 0, rx: 0, ry: 180, rz: -24, o: 0 };
  function deal(c, x, y, rz, t0, d = 0.13, up = true) {
    const A = { x, y, z: 0, rx: 0, ry: 180, rz, o: 1 };
    return { c, up, k: [[0, DECK], [t0, DECK], [t0 + d * 0.4, { x: x * 0.55, y: (y + DECK.y) / 2, z: 1.5, rx: -10, ry: 180, rz: rz / 2, o: 1 }],
      [t0 + d * 0.72, A], [t0 + d, { ...A, ry: up ? 0 : 180 }]] };
  }
  function discard(card, t0, t1) {
    const last = card.k[card.k.length - 1][1];
    card.k.push([t0, last], [t0 + (t1 - t0) * 0.45, { ...last, y: last.y - 0.9, z: 1.2, ry: 180, rz: last.rz - 8 }], [t1, { x: 3.4, y: -2.6, z: 0.4, rx: 0, ry: 180, rz: 34, o: 0 }]);
    return card;
  }
  // 手札の中で場所を入れ替える（いったん少し浮かせて横へ動かす）
  function moveTo(card, pos, t0, t1) {
    const last = card.k[card.k.length - 1][1];
    const [x, y, rz] = pos;
    card.k.push([t0, last], [(t0 + t1) / 2, { ...last, x: (last.x + x) / 2, y: Math.min(last.y, y) - 0.35, z: 0.9, rz: (last.rz + rz) / 2 }], [t1, { ...last, x, y, rz, z: 0 }]);
    return card;
  }
  const row = (n, gap) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);

  // 伏せてあるカードを表に返す（少し持ち上げてから）
  function flip(card, t0, t1) {
    const last = card.k[card.k.length - 1][1];
    card.k.push([t0, last], [(t0 + t1) / 2, { ...last, z: 0.8, ry: 90 }], [t1, { ...last, z: 0, ry: 0 }]);
    card.up = true;
    return card;
  }
  const ARCHIE = {
    id: 'archie', name: 'Archie', en: 'Archie', icon: 'draw',
    fit: [6.0, 5.4],
    cards: () => {
      const xs = row(5, 0.98);
      const me = (i) => [xs[i], 1.25 + (i - 2) ** 2 * 0.05, (i - 2) * 4];
      const op = (i) => [xs[i], -0.85 - (i - 2) ** 2 * 0.05, -(i - 2) * 4];
      // 1枚ずつ交互に、全部裏向きで配る
      const mine = ['Ac', '4d', '7s', 'Kh', '2h'], theirs = ['Ks', '9h', 'Kd', '3c', 'Qd'];
      const A = [], B = [];
      for (let i = 0; i < 5; i++) {
        B.push(deal(theirs[i], ...op(i), i * 0.05, 0.11, false));
        A.push(deal(mine[i], ...me(i), i * 0.05 + 0.025, 0.11, false));
      }
      // 自分の手だけ表にする
      A.forEach((c, i) => flip(c, 0.34 + i * 0.015, 0.42 + i * 0.015));
      // ドロー: 自分は K を捨てて 5 を引く、相手は K-K を残して3枚捨てて3枚引く（裏のまま）
      discard(A[3], 0.5, 0.62);
      [1, 3, 4].forEach((i, n) => discard(B[i], 0.48 + n * 0.02, 0.6 + n * 0.02));
      const draw = [deal('5s', ...me(3), 0.64, 0.12, false)];
      flip(draw[0], 0.76, 0.8);
      const got = ['Kc', '8s', '6h'].map((c, n) => deal(c, ...op([1, 3, 4][n]), 0.66 + n * 0.035, 0.11, false));
      // ショーダウン: 相手の手を表に返す
      [B[0], got[0], B[2], got[1], got[2]].forEach((c, n) => flip(c, 0.84 + n * 0.015, 0.92 + n * 0.015));
      return [...A, ...B, ...draw, ...got];
    },
  };

  window.SCN.ARCHIE = ARCHIE;
})();
(() => {
  const SIX_ARCHIE = (() => {
    const DECK = { x: 2.45, y: -1.75, z: 0, rx: 0, ry: 180, rz: 8, o: 1 };   // the deck, top right
    const MUCK = { x: -2.45, y: -1.75, z: 0, rx: 0, ry: 180, rz: -14, o: 1 }; // thrown cards, top left
    const at = (card, t, patch) => { const last = card.k[card.k.length - 1][1]; card.k.push([t, { ...last, ...patch }]); return card; };
    const hold = (card, t) => at(card, t, {});
    // from the deck to (x, y), landing face down
    function deal(c, x, y, rz, t0, d = 0.1) {
      const A = { x, y, z: 0, rx: 0, ry: 180, rz, o: 1 };
      return { c, up: true, k: [[0, { ...DECK, o: 0 }], [Math.max(0, t0 - 0.002), { ...DECK, o: 0 }], [t0, DECK], [t0 + d * 0.5, { x: (x + DECK.x) / 2, y: Math.min(y, DECK.y) - 0.5, z: 1.4, rx: -10, ry: 180, rz: rz / 2, o: 1 }], [t0 + d, A]] };
    }
    const flip = (card, t0, d = 0.05) => { hold(card, t0); at(card, t0 + d * 0.5, { z: 0.8 }); return at(card, t0 + d, { ry: 0, z: 0 }); };
    function muck(card, t0, t1, i) {
      hold(card, t0);
      at(card, t0 + (t1 - t0) * 0.35, { y: card.k[card.k.length - 1][1].y - 0.6, z: 1.2, ry: 180 });
      return at(card, t1, { ...MUCK, x: MUCK.x + i * 0.08, rz: MUCK.rz + i * 9 });
    }
    const row = (n, gap) => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
    const xs = row(6, 0.92);
    const pos = (i) => [xs[i], 0.6 + (i - 2.5) ** 2 * 0.045, (i - 2.5) * 4];
    return {
      id: 'six-archie', name: '6 Card Archie', en: '6 Card Archie Single Draw', icon: 'draw',
      fit: [6.4, 5.4],
      // 話の場面が多いので、配る時間をほかの種目の1.5倍にして、1枚ずつの動きの速さをそろえる
      slow: 1.5,
      cards: () => {
        // a small deck stays on the table, backs up
        const deck = [0, 1, 2].map((i) => ({ c: 'back', up: false, k: [[0, { ...DECK, x: DECK.x + i * 0.04, y: DECK.y - i * 0.04, z: -0.02 * (3 - i) }]] }));
        const names = ['As', '2s', 'Kd', '4s', 'Qc', '6s'];
        const hand = names.map((c, i) => deal(c, ...pos(i), i * 0.045));
        hand.forEach((c, i) => flip(c, 0.33 + i * 0.012));
        muck(hand[2], 0.44, 0.54, 0); muck(hand[4], 0.47, 0.57, 1);
        const three = deal('3s', ...pos(2), 0.58), five = deal('5d', ...pos(4), 0.62);
        flip(three, 0.71); flip(five, 0.73);
        const fin = [hand[0], hand[1], three, hand[3], five, hand[5]]; // A 2 3 4 5 6 in order
        const high = [0, 1, 2, 3, 5], low = [0, 1, 2, 3, 4];
        const up = 0.32;
        fin.forEach((c, i) => {
          const base = c.k[c.k.length - 1][1];
          hold(c, 0.78);
          at(c, 0.81, high.includes(i) ? { y: base.y - up, z: 0.5 } : { o: 0.35 });
          hold(c, 0.87);
          at(c, 0.9, low.includes(i) ? { y: base.y - up, z: 0.5, o: 1 } : { y: base.y, z: 0, o: 0.35 });
          hold(c, 0.94);
          at(c, 0.97, { y: base.y, z: 0, o: 1 });
        });
        return [...deck, ...hand, three, five];
      }
    };
  })();
  
  window.SCN.SIX_ARCHIE = SIX_ARCHIE;
})();
(() => { const E = (SCN.EXTRA = SCN.EXTRA || {}); E.archie = SCN.ARCHIE; E['six-archie'] = SCN.SIX_ARCHIE; })();
