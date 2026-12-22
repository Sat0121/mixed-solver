// Intro animation for the top screen. The motion data uses the same format as the MIXED Solver
// top page (top/shared.js: a card is { c, up, k: [[time 0..1, pose], ...] }); anim/six-archie.js is
// the stand-alone copy of the definition for it (made by tools/build-anim.sh from the block below).
//
// Story: the 6 cards come off the deck face down -> turn over -> K and Q are thrown face down to the
// muck -> two cards come face down and turn over (3 of spades, 5 of diamonds) -> the five spades rise:
// the high half is an ace-high flush -> they drop and A-2-3-4-5 rise: the low half is 5-4-3-2-A.
// The two halves use different five cards out of the same six. No hand names are written: the cards show it.

// ---- game definition start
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
// ---- game definition end
export { SIX_ARCHIE };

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
const img = (n) => `<img class="lt" src="cards/${n}.svg" alt="" draggable="false"><img class="dk" src="cards/dark/${n}.svg" alt="" draggable="false">`;

export function mount(stage, game) {
  const scene = document.createElement('div');
  scene.className = 'scene';
  const cards = game.cards();
  scene.innerHTML = cards.map((c) => `<div class="cd"><div class="fc fr">${img(c.c)}</div><div class="fc bk">${img('back')}</div></div>`).join('');
  stage.append(scene);
  const cap = document.createElement('div');
  cap.className = 'cap';
  stage.append(cap);
  const els = [...scene.children].map((el) => ({ el, fr: el.children[0], bk: el.children[1] }));
  let u = 60, last = 0, capNow = null;
  function set(p) {
    last = p;
    cards.forEach((c, i) => {
      const q = poseAt(c.k, p);
      const { el, fr, bk } = els[i];
      el.style.transform = `translate3d(${(q.x - 0.5) * u}px,${(q.y - 0.7) * u}px,${q.z * u}px) rotateX(${q.rx}deg) rotateY(${q.ry}deg) rotateZ(${q.rz}deg)`;
      // show the face or the back by the turn itself, so it works even where 3D gets flattened
      const faceUp = Math.cos((q.ry * Math.PI) / 180) > 0 && c.up;
      fr.style.visibility = faceUp ? 'visible' : 'hidden';
      bk.style.visibility = faceUp ? 'hidden' : 'visible';
      fr.style.opacity = bk.style.opacity = q.o;
    });
    const cp = (game.captions || []).find(([a, b]) => p >= a && p < b) || null;
    if (cp !== capNow) {
      capNow = cp;
      cap.innerHTML = cp ? `<b>${cp[2]}</b>${cp[3] ? `<span>${cp[3]}</span>` : ''}` : '';
      cap.classList.toggle('on', !!cp);
    }
  }
  const size = () => {
    const w = stage.clientWidth, h = stage.clientHeight || w;
    u = Math.max(26, Math.min(w / game.fit[0], h / game.fit[1], 110));
    scene.style.setProperty('--u', `${u}px`);
    set(last);
  };
  new ResizeObserver(size).observe(stage);
  size();
  return { set, scene, cap };
}

let started = false;
export function startIntro(stage) {
  if (started || !stage) return;
  started = true;
  const m = mount(stage, SIX_ARCHIE);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { m.set(0.999); return; }
  const PLAY = 5100, HOLD = 1600; // まとめサイトと同じ速さ（ほかの種目の配り3.4秒の1.5倍）
  let t0 = performance.now();
  const tick = (now) => {
    requestAnimationFrame(tick);
    if (!stage.offsetParent) return; // top screen not shown
    let e = now - t0;
    if (e > PLAY + HOLD) { t0 = now; e = 0; }
    const fade = e > PLAY + HOLD - 400 ? String((PLAY + HOLD - e) / 400) : '1';
    m.scene.style.opacity = fade; m.cap.style.opacity = fade;
    m.set(Math.min(0.999, e / PLAY));
  };
  requestAnimationFrame(tick);
}
