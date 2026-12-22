// Archie の配りアニメーション（単体で動く。MIXED Solver まとめサイトの配りと同じ形式）
// 2人ぶんの5枚を裏向きで配る。手前（自分）だけ表にして、K を捨てて 5 を引き 7-5-4-2-A のロー。
// 奥（相手）は裏のまま K-K を残して3枚引く。最後に相手の手を表に返すと K のスリーカード（ハイ）。
// ハイとローでポットを分ける、という Archie の決着を見せる（役名の札は出さない）。
//
// まとめサイトに入れるとき: shared.js の後に読み込むと window.SCN.ARCHIE に種目データが入る
//   （{ id, name, en, icon, fit, cards } で、SCN.A5 などと同じ形。slideshow / loopOne にそのまま渡せる）
// 単体で使うとき: ArchieAnim.play(要素) で、その要素の中で配る→見せる→山に戻すをくり返す
//   必要なCSSは .scene / .cd / .fc / .bk / .lt / .dk（demo.html にある）
(() => {
  // ---- 配りの動き（まとめサイトの shared.js と同じ作り） ----
  // 1枚 = { c: カード名, up: 表向きで止まるか, k: [[時刻, 姿勢], ...] }  時刻は 0〜1、長さの単位はカードの幅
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

  // ---- 3Dのカード（まとめサイトの mount と同じ） ----
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'o'];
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
  const img = (n, base) => `<img class="lt" src="${base}${n}.svg" alt="" draggable="false"><img class="dk" src="${base}dark/${n}.svg" alt="" draggable="false">`;

  function mount(stage, game = ARCHIE, { cardBase = 'cards/' } = {}) {
    const scene = document.createElement('div');
    scene.className = 'scene';
    const cards = game.cards();
    scene.innerHTML = cards.map((c) => `<div class="cd"><div class="fc fr">${img(c.c, cardBase)}</div><div class="fc bk">${img('back', cardBase)}</div></div>`).join('');
    stage.append(scene);
    const els = [...scene.children];
    const labs = (game.labels || []).map((l) => {
      const el = document.createElement('div');
      el.className = `alab ${l.side}`;
      el.innerHTML = `<b>${l.tag}</b><span>${l.text}</span>`;
      stage.parentElement.append(el);
      return { el, at: l.at };
    });
    let u = 60, last = 0;
    const size = () => {
      const w = stage.clientWidth, h = stage.clientHeight || w;
      u = Math.max(26, Math.min(w / game.fit[0], h / game.fit[1], 132));
      scene.style.setProperty('--u', `${u}px`);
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
      labs.forEach((l) => l.el.classList.toggle('on', p >= l.at));
    }
    new ResizeObserver(size).observe(stage);
    size();
    return { set, scene, game };
  }

  // 配る（3.4秒）→ 見せる（2.2秒）→ 山に戻す（0.8秒）→ 少し待つ、のくり返し
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  function play(stage, { tilt = 22, cardBase } = {}) {
    const sc = mount(stage, ARCHIE, { cardBase });
    const L = 3.4 + 2.2 + 0.8 + 0.5;
    let t = 0, prev = performance.now(), on = true;
    function tick(time) {
      if (!on) return;
      const dt = Math.min(0.05, (time - prev) / 1000); prev = time;
      if (reduce.matches) sc.set(1);
      else {
        t = (t + dt) % L;
        sc.set(t < 3.4 ? t / 3.4 : t < 5.6 ? 1 : t < 6.4 ? 1 - (t - 5.6) / 0.8 : 0);
      }
      const sway = reduce.matches ? 0 : Math.sin(time / 2600);
      sc.scene.style.transform = `rotateX(${tilt + sway * 3}deg) rotateY(${sway * 10}deg)`;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
    document.addEventListener('visibilitychange', () => { const v = !document.hidden; if (v && !on) { on = true; prev = performance.now(); requestAnimationFrame(tick); } else on = v; });
    return sc;
  }

  window.ArchieAnim = { game: ARCHIE, mount, play };
  if (window.SCN) window.SCN.ARCHIE = ARCHIE;
})();
