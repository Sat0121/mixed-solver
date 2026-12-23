import { makeRng, cardAsset, cardStr, rankOf } from './src/cards.js';
import { describe, handClass, classLabel } from './src/eval.js';
import { newHand, legal, apply, RULES, betSize, tableStrategy, strategyForKey, keyOf, sample, activeCount, features } from './src/stud.js';
{
const N = 7;
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('stud:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('stud:' + k, JSON.stringify(v)); } catch {} }
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x) => String(Math.round(x * 100) / 100);

let table = null;
async function loadTable() {
  if (table) return table;
  const r = await fetch('strategy/stud.json');
  table = await r.json();
  return table;
}

// ---------------------------------------------------------- theme-aware card images
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const imgSrc = (name) => `cards/${isDark() ? 'dark/' : ''}${name}`;
const cardImg = (c, cls = '') => `<img src="${imgSrc(cardAsset(c))}" alt="${cardStr(c)}" data-c="${c}" class="${cls}" draggable="false">`;
const backImg = (cls = '') => `<img src="${imgSrc('back.svg')}" alt="伏せたカード" class="${cls}" draggable="false">`;
const rerender = () => { if (view === 'play') renderPlay(); if (view === 'spot') renderSpotHand(); };
new MutationObserver(rerender).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerender);

// ---------------------------------------------------------- labels
const STREET = { 3: '3rd', 4: '4th', 5: '5th', 6: '6th', 7: '7th' };
function actionLabel(st, a) {
  const sz = betSize(st.street);
  const owe = Math.max(...st.contrib) - st.contrib[st.toAct];
  if (a === 'i') return `ブリングイン ${fmt(RULES.bringIn)}`;
  if (a === 'b') return st.street === 3 ? `コンプリート ${sz}` : `ベット ${sz}`;
  if (a === 'r') return st.street === 3 && st.bets === 0 ? `コンプリート ${sz}` : `レイズ ${(st.bets + 1) * sz}`;
  return { f: 'フォールド', k: 'チェック', c: `コール ${fmt(owe)}` }[a];
}
const ACT_WORD = (e) => (e.a === 'i' ? 'ブリングイン' : e.a === 'b' ? (e.street === 3 ? 'コンプリート' : 'ベット') : e.a === 'r' ? (e.street === 3 && e.bets === 0 ? 'コンプリート' : 'レイズ') : { k: 'チェック', c: 'コール', f: 'フォールド' }[e.a]);
const COLORS = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', i: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };

// Compact panel used by the match and the trainer: one row per action, your pick outlined.
const BTN_COL = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', i: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };
const BTN_INK = { f: 'var(--ink)', k: '#fff', c: '#fff', i: '#fff', b: 'var(--lime-ink)', r: '#fff' };
function fbRows(strat, chosen, st) {
  return `<div class="rec">${strat.actions.map((a, i) => {
    const p = strat.probs[i];
    return `<div class="rr${a === chosen ? ' me' : ''}${p >= 0.05 ? ' use' : ''}"><span class="rl"><i style="background:${COLORS[a]}"></i>${esc(actionLabel(st, a))}</span><span class="rbar"><span style="width:${Math.round(p * 100)}%;background:${COLORS[a]}"></span></span><b>${Math.round(p * 100)}%</b></div>`;
  }).join('')}</div>`;
}
const srcNote = (s) => (s.missing ? '<div class="fine">この形は学習データが少ないので手書きのAIの答えです</div>' : s.near ? '<div class="fine">学習中に少なかった形なので、近い場面の答えです</div>' : '');
function grade(strat, a) {
  const i = strat.actions.indexOf(a), p = i >= 0 ? strat.probs[i] : 0;
  const top = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  const ok = p >= 0.25 || a === top;
  return { p, ok, cls: ok ? 'ok' : p >= 0.08 ? 'mix' : 'ng', word: ok ? '正解' : p >= 0.08 ? 'たまに混ぜる手' : '不正解' };
}
function recoHtml(items, chosen, ctx, labelOf) {
  const best = items.reduce((x, y) => (y.p > x.p ? y : x));
  const pc = (p) => Math.round(p * 100);
  return `<div class="ctx">${esc(ctx)}</div>
  <div class="top-pick"><span>おすすめ</span><b>${esc(labelOf(best.a))}</b><span>${pc(best.p)}%</span></div>
  <div class="stack">${items.filter((x) => x.p > 0.004).map((x) => `<i style="width:${x.p * 100}%;background:${COLORS[x.a]}"></i>`).join('')}</div>
  <div class="legend">${items.map((x) => `<div class="${x.a === chosen ? 'mine' : ''}"><span class="sw" style="background:${COLORS[x.a]}"></span><span>${esc(labelOf(x.a))}${x.a === chosen ? '<span class="you">あなた</span>' : ''}</span><span class="pc">${pc(x.p)}%</span></div>`).join('')}</div>`;
}
function stateReco(st, strat, chosen, ctx) {
  return recoHtml(strat.actions.map((a, i) => ({ a, p: strat.probs[i] })), chosen, ctx, (a) => actionLabel(st, a));
}
function verdict(p) {
  const pc = Math.round(p * 100);
  if (p >= 0.25) return `<div class="verdict good">おすすめ通り（ソルバー ${pc}%）</div>`;
  if (p >= 0.05) return `<div class="verdict">たまに混ぜる手（ソルバー ${pc}%）</div>`;
  return `<div class="verdict bad">ソルバーはほぼ選ばない（${pc}%）</div>`;
}
const spotCtx = (st, p) => `${STREET[st.street]}・相手${activeCount(st) - 1}人・${classLabel(features({ ...st, toAct: p }).cls)}`;

// ---------------------------------------------------------- routing
let view = 'home';
function route() {
  const h = location.hash.replace('#', '') || 'home';
  view = ['play', 'spot', 'trainer'].includes(h) ? h : 'home';
  for (const v of ['home', 'play', 'spot', 'trainer']) $('view-' + v).hidden = v !== view;
  $('back').hidden = view === 'home';
  document.body.classList.toggle('at-home', view === 'home');
  $('title').textContent = view === 'play' ? '対戦形式（7人卓）' : view === 'spot' ? '場面判断（7人卓）' : view === 'trainer' ? 'トレーナー（7人卓）' : 'Stud ソルバー';
  scrollTo(0, 0);
  if (view !== 'spot' && view !== 'trainer') solveFrom = false;
  if (view !== 'trainer' && !(view === 'spot' && solveFrom)) trStop();
  document.body.classList.toggle('fullplay', view === 'play');
  if (view === 'trainer') { if (solveFrom && TR) { solveFrom = false; trResume(); } else trShowSettings(); }
  if (view === 'home') renderHome();
  if (view === 'play') startPlay();
  if (view === 'spot') { $('backTr').hidden = !solveFrom; if (!solveFrom) spot.fixed = null; initSpot(); if (solvePending) { solvePending = false; $('calcBtn').click(); } }
}
addEventListener('hashchange', route);
$('back').addEventListener('click', () => { location.hash = ''; });

// ---------------------------------------------------------- home
function statsFor() { return store.get('stats7', { hands: 0, net: 0, dec: 0, good: 0 }); }
async function renderHome() {
  const s = statsFor();
  $('homeStats').innerHTML = `<div><b>${s.hands}</b><small>ハンド</small></div><div><b>${s.net >= 0 ? '+' : ''}${Math.round(s.net * 10) / 10}</b><small>収支（BB）</small></div><div><b>${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%</b><small>おすすめ通りの率</small></div>`;
  $('rulesList').innerHTML = [
    '<b>7人卓</b>・フィックスドリミット。単位は BB＝スモールベット',
    `全員がアンテ <b>${fmt(RULES.ante)}</b>。3rdで表のカードが一番低い人が <b>ブリングイン ${fmt(RULES.bringIn)}</b>（またはコンプリート 1）`,
    '同じ数字はスートで比べる（低い順に ♣ ♦ ♥ ♠）',
    '3rd・4thは <b>1</b> 単位、5th〜7thは <b>2</b> 単位。1ラウンド <b>5ベットまで</b>（コンプリートが1ベット目）',
    '4th以降は表の役が一番強い人から。4thでオープンペアでも大きいベットは選べない',
    '7枚目は伏せて配る。5枚で一番強い役が勝ち'
  ].map((x) => `<li>${x}</li>`).join('');
  try {
    const t = await loadTable();
    $('genInfo').textContent = `AIとおすすめは7人卓の自己対戦で学習した第${t.gen}世代（${Math.round(t.iterations / 10000)}万回の学習）。`;
  } catch { $('genInfo').textContent = '学習データを読み込めませんでした。'; }
}

// ---------------------------------------------------------- settings
let showReco = store.get('showReco', false);
$('showReco').checked = showReco;
$('showReco').addEventListener('change', (e) => { showReco = e.target.checked; store.set('showReco', showReco); renderPlay(); });
const openSettings = (on) => { $('settingsBg').hidden = !on; if (on) $('settingsClose').focus(); };
$('settingsBtn').addEventListener('click', () => openSettings(true));
$('settingsClose').addEventListener('click', () => openSettings(false));
$('settingsBg').addEventListener('click', (e) => { if (e.target === $('settingsBg')) openSettings(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') openSettings(false); });

// ---------------------------------------------------------- play (7-max)
// Engine seats 0..6 go clockwise. On screen you sit at the bottom; your engine seat moves each hand.
let play = null;
async function startPlay() {
  await loadTable();
  if (play) { renderPlay(); return; }
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  play = { rng: makeRng(seed), me: (seed % N), handNo: 0 };
  nextHand();
}
function nextHand() {
  play.me = (play.me + 1) % N;
  play.handNo++;
  play.st = newHand(play.rng, N);
  play.lastReco = null; play.undo = []; play.counted = false;
  play.logText = `${seatName(play.st.bringIn)}がブリングイン`; play.prevActive = null; play.newStreet = 3;
  renderPlay();
  aiLoop();
}
const seatName = (q) => (q === play.me ? 'あなた' : `AI ${((q - play.me + N) % N)}`);
function aiLoop() {
  const st = play.st;
  if (st.done) { finishHand(); return; }
  if (st.toAct === play.me) { renderPlay(); return; }
  setTimeout(() => {
    if (play.st !== st) return;
    const strat = tableStrategy(table, st);
    const a = strat.actions[sample(strat.probs, play.rng)];
    play.logText = `${seatName(st.toAct)}: ${actionLabel(st, a)}`;
    advance(apply(st, a, { log: true }));
    aiLoop();
  }, st.active[play.me] ? 380 : 170);
}
function advance(next) {
  if (next.street !== play.st.street && !next.done) play.newStreet = next.street;
  play.st = next;
  renderPlay();
}
const handCtx = (st, p) => `${STREET[st.street]}・${classLabel(features({ ...st, toAct: p }).cls)}`;
function myAct(a) {
  const st = play.st;
  if (st.done || st.toAct !== play.me) return;
  const strat = tableStrategy(table, st);
  const g = grade(strat, a), p = g.p;
  play.undo.push({ st, logText: play.logText, lastReco: play.lastReco, good: p >= 0.25 });
  const head = { ok: 'おすすめ通り', mix: 'たまに混ぜる手', ng: 'ソルバーはほぼ選ばない' }[g.cls];
  const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  play.lastReco = {
    html: `<div class="fbc"><h3><span class="${g.cls}">${head}</span><small>${esc(handCtx(st, play.me))}</small><button class="undo" data-act="undo">やり直す</button></h3>${fbRows(strat, a, st)}${srcNote(strat)}</div>`,
    line: `<span class="${g.cls}">${head}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${g.cls === 'ok' ? '' : `、おすすめは${esc(actionLabel(st, best))}`}）`
  };
  const s = statsFor(); s.dec++; if (p >= 0.25) s.good++; store.set('stats7', s);
  play.logText = `あなた: ${actionLabel(st, a)}`;
  const next = apply(st, a, { log: true });
  if (a === 'f' && !next.done) {
    const net = -next.invested[play.me];
    play.counted = true; play.countedNet = net;
    const s2 = statsFor(); s2.hands++; s2.net += net; store.set('stats7', s2);
  }
  advance(next);
  aiLoop();
}
function undoLast() {
  const u = play.undo.pop();
  if (!u) return;
  const s = statsFor();
  s.dec--; if (u.good) s.good--;
  if (play.counted) { s.hands--; s.net -= play.countedNet; play.counted = false; }
  store.set('stats7', s);
  play.st = u.st; play.logText = 'ひとつ前の判断に戻しました'; play.lastReco = u.lastReco; play.newStreet = null;
  renderPlay();
}
const resultText = (st, me, names) => {
  const net = Math.round(st.result.net[me] * 100) / 100, ws = st.result.winners;
  return ws.includes(me) ? `あなたの勝ち（${net >= 0 ? '+' : ''}${net}）` : `${ws.map(names).join('・')}の勝ち（あなた ${net}）`;
};
function finishHand() {
  const st = play.st;
  if (!play.counted) {
    play.counted = true;
    const net = st.result.net[play.me];
    play.countedNet = net;
    const s = statsFor(); s.hands++; s.net += net; store.set('stats7', s);
  }
  play.logText = resultText(st, play.me, seatName);
  renderPlay();
}
function historyHtml(st) {
  const groups = [];
  let cur = null;
  st.log.forEach((e) => {
    const label = STREET[e.street];
    if (!cur || cur.label !== label) { cur = { label, items: [] }; groups.push(cur); }
    cur.items.push(`${seatName(e.p)} ${ACT_WORD(e)}`);
  });
  return groups.length ? `<ol>${groups.map((g) => `<li><b>${g.label}</b>：${g.items.join(' → ')}</li>`).join('')}</ol>` : '<p class="fine">まだアクションはありません</p>';
}
// Seats sit evenly on a stadium track that follows the table (wide on computers, upright on phones).
// Start at the bottom centre (you) and go clockwise. Same table as the Stud Hi-Lo page.
function seatXY(j, r, felt) {
  const ratio = felt.clientWidth && felt.clientHeight ? felt.clientWidth / felt.clientHeight : 1.75;
  const wide = ratio >= 1;
  felt.classList.toggle('tall', !wide);
  const W = wide ? 100 * ratio : 100, H = wide ? 100 : 100 / ratio;
  const R0 = wide ? 41 : 34;
  const R = R0 * r;
  const L = ((wide ? W : H) * 0.44 - R0) * r;
  const P = 4 * L + 2 * Math.PI * R;
  let s = ((((j / N) * P) % P) + P) % P;
  let px, py;
  if (wide) {
    if (s < L) { px = -s; py = R; }
    else if ((s -= L) < Math.PI * R) { const a = s / R; px = -L - R * Math.sin(a); py = R * Math.cos(a); }
    else if ((s -= Math.PI * R) < 2 * L) { px = -L + s; py = -R; }
    else if ((s -= 2 * L) < Math.PI * R) { const a = s / R; px = L + R * Math.sin(a); py = -R * Math.cos(a); }
    else { s -= Math.PI * R; px = L - s; py = R; }
  } else {
    if (s < Math.PI * R / 2) { const a = s / R; px = -R * Math.sin(a); py = L + R * Math.cos(a); }
    else if ((s -= Math.PI * R / 2) < 2 * L) { px = -R; py = L - s; }
    else if ((s -= 2 * L) < Math.PI * R) { const a = s / R; px = -R * Math.cos(a); py = -L - R * Math.sin(a); }
    else if ((s -= Math.PI * R) < 2 * L) { px = R; py = -L + s; }
    else { s -= 2 * L; const a = s / R; px = R * Math.cos(a); py = L + R * Math.sin(a); }
  }
  return { x: 50 + (px * 100) / W, y: 50 + (py * 100) / H };
}
// a seat's cards in deal order: two down, the up cards, the 7th down (backs unless shown)
const dealOrder = (st, q) => [...st.down[q].slice(0, 2), ...st.up[q], ...st.down[q].slice(2)];
function boardHtml(st, q, cls, shown) {
  const nd = st.down[q].length, cards = dealOrder(st, q);
  const isDown = (i) => i < 2 || (nd > 2 && i === cards.length - 1);
  // at showdown the down cards turn face up in the lower row; the up cards (看板) stay raised
  return `<div class="board ${cls}">${cards.map((c, i) => (!shown ? (isDown(i) ? backImg('bk') : cardImg(c)) : cardImg(c, isDown(i) ? 'sdn' : 'sup'))).join('')}</div>`;
}
// Keep every name plate clear of all players' cards: a plate that touches cards moves step by step
// toward the middle of the table until it is free.
function nudgePlates(root) {
  const rects = [...root.querySelectorAll('.s7 .board:not(.muck) img, .s7 .sd-tag')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
  if (!rects.length) return;
  const hit = (a) => rects.some((b) => a.left < b.right + 3 && a.right > b.left - 3 && a.top < b.bottom + 3 && a.bottom > b.top - 3);
  for (const pl of root.querySelectorAll('.pl7:not(.in)')) {
    let x = parseFloat(pl.style.left), y = parseFloat(pl.style.top);
    for (let k = 0; k < 60 && hit(pl.getBoundingClientRect()); k++) {
      x += (50 - x) * 0.06; y += (50 - y) * 0.06;
      pl.style.left = x + '%'; pl.style.top = y + '%';
    }
  }
}
// Draws the table (seats, bets, pot, log) and your own cards for a running hand. Shared by the
// match and the trainer. P = { st, me, prevActive, logText, newStreet }, E = element ids, names(q).
const PLAY_EL = { felt: 'felt', seats: 'seats', street: 'streetLabel', pot: 'potLabel', log: 'actLog', hand: 'myHand' };
const TR_EL = { felt: 'trFelt', seats: 'trSeats', street: 'trStreetLabel', pot: 'trPot', log: 'trLog', hand: 'trHand' };
function renderTable(P, E, names) {
  const st = P.st, me = P.me, R = st.result;
  const felt = $(E.felt);
  const reveal = st.done && R.showdown;
  const showBets = !st.done;
  const prev = P.prevActive || st.active;
  const justFolded = (q) => prev[q] && !st.active[q];
  let html = '';
  for (let j = 0; j < N; j++) {
    const q = (me + j) % N;
    const { x, y } = seatXY(j, 1, felt);
    const cls = ['s7', q === me ? 'me' : '', st.active[q] ? '' : justFolded(q) ? 'fold folding' : 'fold', !st.done && st.toAct === q ? 'acting' : '', reveal && st.active[q] && q !== me ? 'revealed' : ''].join(' ');
    let cards = '';
    if (q !== me) {
      if (reveal && st.active[q]) {
        const d = describe(st.down[q].concat(st.up[q])), k = d.indexOf('（');
        const main = k < 0 ? d : d.slice(0, k), sub = k < 0 ? '' : d.slice(k + 1, -1);
        const win = R.winners.includes(q);
        const tag = `<div class="sd-tag${win ? ' win' : ''}">${win ? '<i>勝ち</i>' : ''}<b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
        cards = y > 70 ? `${tag}${boardHtml(st, q, 'shown', true)}` : `${boardHtml(st, q, 'shown', true)}${tag}`;
      } else if (st.active[q] || justFolded(q)) {
        cards = boardHtml(st, q, justFolded(q) ? 'muck' : '', false);
        if (justFolded(q)) cards = cards.replace('class="board muck"', `class="board muck" style="--dx:${(50 - x) * 3}%;--dy:${(50 - y) * 4}%"`);
      }
    }
    const tag = q === st.bringIn && st.street === 3 ? '<span class="tag">BI</span>' : '';
    const tall = felt.classList.contains('tall');
    const betAmt = showBets && st.contrib[q] > 0 ? fmt(st.contrib[q]) : '';
    const acting = !st.done && st.toAct === q ? ' acting' : '';
    // upright table (phones), side seats: the seat hugs the screen edge and its name plate rides
    // beside the cards on the table side, so more cards push the plate further in and never cover it
    const side = tall && q !== me && y > 25 ? (x < 38 ? 'al' : x > 62 ? 'ar' : '') : '';
    if (side) {
      const pc = `<div class="pcol"><div class="pl7 in${acting}">${tag}<b>${names(q)}</b></div>${betAmt ? `<span class="bet7"><span class="chip-dot"></span>${betAmt}</span>` : ''}</div>`;
      const nUp = Math.min(st.street, 6) - 2;
      const col = `<div class="bcol${nUp >= 4 ? ' tighter' : nUp >= 3 ? ' tight' : ''}">${cards}</div>`;
      html += `<div class="${cls} ${side}" style="top:${y}%;${side === 'al' ? 'left:auto;right:59%' : 'left:59%;right:auto'}">${side === 'al' ? col + pc : pc + col}</div>`;
    } else {
      const p = seatXY(j, tall ? 0.66 : 0.74, felt);
      const bet = betAmt ? `<span class="bet"><span class="chip-dot"></span>${betAmt}</span>` : '';
      const pcls = ['pl7', q === me ? 'me' : '', st.active[q] ? '' : 'fold'].join(' ') + acting;
      html += `<div class="${pcls}" style="left:${p.x}%;top:${p.y}%">${tag}<b>${names(q)}</b>${bet}</div>`;
      if (q !== me) html += `<div class="${cls}" style="left:${x}%;top:${y}%">${cards}</div>`;
    }
  }
  $(E.seats).innerHTML = html;
  nudgePlates($(E.seats));
  P.prevActive = st.active.slice();
  // my cards in deal order: 1st, 2nd and 7th are down, the up cards (看板) sit higher
  const mine = dealOrder(st, me);
  const fresh = P.newStreet === st.street ? st.street - 1 : -1;
  $(E.hand).innerHTML = mine.map((c, i) => {
    const down = i < 2 || i === 6;
    return `<span class="cd${down ? ' down' : ' up'}${i === fresh || (fresh === 2 && i < 3) ? ' new' : ''}">${cardImg(c)}</span>`;
  }).join('');
  P.newStreet = null;
  $(E.street).textContent = st.done ? 'ハンド終了' : `${STREET[st.street]}ストリート`;
  $(E.pot).textContent = `ポット ${fmt(st.invested.reduce((a, b) => a + b, 0))}`;
  $(E.log).innerHTML = P.logText ? `<b>${esc(P.logText)}</b>` : '';
}
const myResult = (st, me) => (st.done && st.result.showdown && st.active[me] ? `<div class="result-line"><span class="${st.result.winners.includes(me) ? 'win' : ''}">${esc(describe(st.down[me].concat(st.up[me])))}</span></div>` : '');
const actBtns = (st, attr) => legal(st).map((a) => `<button ${attr}="${a}" style="background:${BTN_COL[a]};color:${BTN_INK[a]}">${esc(actionLabel(st, a))}</button>`).join('');
function renderPlay() {
  if (!play || view !== 'play') return;
  const st = play.st, me = play.me;
  renderTable(play, PLAY_EL, seatName);
  $('histList').innerHTML = historyHtml(st);
  const s = statsFor();
  $('playStats').textContent = `${s.hands}ハンド　収支 ${s.net >= 0 ? '+' : ''}${Math.round(s.net * 10) / 10}　おすすめ通り ${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%`;
  // bottom panel: fixed height, so the whole match fits one screen
  const fb = play.lastReco?.html || '';
  let bot;
  if (st.done || !st.active[me]) {
    bot = `<div class="tfb">${fb}${myResult(st, me)}</div><button class="primary" data-act="next">${st.done ? '次のハンド' : '次のハンドへ'}</button>`;
  } else if (st.toAct !== me) {
    bot = `<div class="tfb">${fb || `<p class="fine">${esc(seatName(st.toAct))}の番…</p>`}</div>`;
  } else {
    let reco = '';
    if (showReco) {
      const strat = tableStrategy(table, st);
      reco = `<div class="fbc"><h3><span>おすすめ</span><small>${esc(STREET[st.street])}・相手${activeCount(st) - 1}人</small></h3>${fbRows(strat, null, st)}</div>`;
    }
    bot = `${!showReco && play.lastReco?.line ? `<div class="fbline">${play.lastReco.line}</div>` : ''}<div class="tfb">${reco}</div><div class="tacts">${actBtns(st, 'data-act')}</div>`;
  }
  $('playBot').innerHTML = bot;
}
addEventListener('resize', () => { if (view === 'play') renderPlay(); if (view === 'trainer' && TR) trRender(); });
$('playBot').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'next') nextHand(); else if (a === 'undo') undoLast(); else myAct(a);
});
$('histBtn').addEventListener('click', () => { $('histBg').hidden = false; $('histClose').focus(); });
$('histClose').addEventListener('click', () => { $('histBg').hidden = true; });
$('histBg').addEventListener('click', (e) => { if (e.target === $('histBg')) $('histBg').hidden = true; });

// ---------------------------------------------------------- trainer
// Settings first, then a full-screen hand. The other six seats follow the solver's frequencies.
// Your seat stops only at decisions where the solver's answer isn't a near-certainty (and, in "edge"
// mode, isn't a clear fold); everything else plays itself so the questions keep coming.
const TRS = store.get('trainer', { n: 0, ok: 0, by: {} });
TRS.mix ||= 0;
const trCfg = store.get('trainerCfg', { street: 'all', mode: 'edge' });
let TR = null;
const trSave = () => { store.set('trainer', TRS); store.set('trainerCfg', trCfg); };
const streetOk = (s) => trCfg.street === 'all' || (trCfg.street === '67' ? s >= 6 : String(s) === trCfg.street);
const firstAskStreet = () => (trCfg.street === 'all' ? 3 : trCfg.street === '67' ? 6 : +trCfg.street);
function askable(st, strat) {
  if (!streetOk(st.street)) return false;
  const pf = strat.probs[strat.actions.indexOf('f')] ?? 0;
  const top = Math.max(...strat.probs);
  if (pf >= 0.9) return false; // always-fold spots are never asked
  return trCfg.mode === 'wide' ? top < 0.97 : top < 0.82;
}
function trScoreHtml() {
  const row = (k) => { const b = TRS.by[k]; return b && b[0] ? `<span>${STREET[k]} <b>${Math.round((b[1] / b[0]) * 100)}%</b>（${b[0]}問）</span>` : ''; };
  return `<span>合計 <b>${TRS.n}</b>問</span><span>正解 <b>${TRS.n ? Math.round((TRS.ok / TRS.n) * 100) : 0}%</b></span><span>たまに混ぜる手 <b>${TRS.mix}</b></span>${[3, 4, 5, 6, 7].map(row).join('')}`;
}
function trShowSettings() {
  document.body.classList.remove('training');
  $('trSet').hidden = false; $('trPlay').hidden = true;
  segOn('trStreetSeg', trCfg.street); segOn('trModeSeg', trCfg.mode);
  $('trScore').innerHTML = trScoreHtml();
}
function trStop() { if (TR) TR.alive = false; TR = null; document.body.classList.remove('training'); }
$('trStreetSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { trCfg.street = b.dataset.v; trSave(); trShowSettings(); } });
$('trModeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { trCfg.mode = b.dataset.v; trSave(); trShowSettings(); } });
$('trReset').addEventListener('click', () => { TRS.n = 0; TRS.ok = 0; TRS.mix = 0; TRS.by = {}; trSave(); trShowSettings(); });
$('trBack').addEventListener('click', () => { trStop(); trShowSettings(); scrollTo(0, 0); });
$('trStart').addEventListener('click', async () => {
  await loadTable();
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  TR = { rng: makeRng(seed), me: seed % N, alive: true, hand: 0 };
  document.body.classList.add('training');
  $('trSet').hidden = true; $('trPlay').hidden = false;
  scrollTo(0, 0);
  trNextHand();
});
const trName = (q) => (q === TR.me ? 'あなた' : `AI ${((q - TR.me + N) % N)}`);
function trAfter(ms, fn) { const me = TR; setTimeout(() => { if (TR === me && me.alive && view === 'trainer') fn(); }, ms); }
function trNextHand() {
  TR.me = (TR.me + 1) % N;
  TR.hand++;
  TR.st = newHand(TR.rng, N);
  TR.prevActive = null; TR.newStreet = 3; TR.phase = 'run'; TR.fb = ''; TR.prevLine = ''; TR.note = ''; TR.asked = false; TR.ask = null;
  TR.logText = `${trName(TR.st.bringIn)}がブリングイン`;
  trRender();
  trAfter(500, trLoop);
}
function trApply(a, quiet = false) {
  const st = TR.st;
  if (!quiet) TR.logText = `${trName(st.toAct)}: ${actionLabel(st, a)}`;
  const next = apply(st, a, { log: true });
  if (next.street !== st.street && !next.done) TR.newStreet = next.street;
  TR.st = next;
}
// finish the hand at once (you are out of it)
function trFastForward() {
  while (!TR.st.done) { const s = tableStrategy(table, TR.st); trApply(s.actions[sample(s.probs, TR.rng)], true); }
}
function trLoop() {
  const st = TR.st, me = TR.me;
  if (st.done) return trEnd();
  if (!st.active[me]) { trFastForward(); return trEnd(); }
  const fast = !TR.asked && st.street < firstAskStreet();
  const strat = tableStrategy(table, st);
  if (st.toAct !== me) {
    trAfter(fast ? 90 : 420, () => { trApply(strat.actions[sample(strat.probs, TR.rng)]); trRender(); trLoop(); });
    return;
  }
  if (askable(st, strat)) { TR.phase = 'ask'; TR.strat = strat; TR.asked = true; trRender(); return; }
  // a clear spot: play the solver's answer for you and move on
  trAfter(fast ? 90 : 330, () => {
    const a = strat.actions[sample(strat.probs, TR.rng)];
    if (a === 'f' && TR.asked) TR.note = `${STREET[st.street]}はソルバーがほぼ必ず降りる場面なので、自動でフォールドしました。`;
    trApply(a);
    trRender();
    trLoop();
  });
}
function trAnswer(a) {
  if (!TR || TR.phase !== 'ask') return;
  const st = TR.st, strat = TR.strat;
  const g = grade(strat, a), p = g.p;
  TRS.n++; if (g.ok) TRS.ok++; if (g.cls === 'mix') TRS.mix++;
  const b = (TRS.by[st.street] ||= [0, 0]); b[0]++; if (g.ok) b[1]++;
  trSave();
  TR.ask = strat.key ? { key: strat.key, L: strat.actions.slice(), street: st.street, hand: dealOrder(st, TR.me).slice(0, st.street) } : null;
  const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  TR.fb = `<div class="fbc"><h3><span class="${g.cls}">${g.word}</span><small>${esc(handCtx(st, TR.me))}</small></h3>${fbRows(strat, a, st)}${srcNote(strat)}</div>`;
  TR.prevLine = `<span class="${g.cls}">${g.word}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${g.ok ? '' : `、おすすめは${esc(actionLabel(st, best))}`}）`;
  TR.phase = 'run';
  trApply(a);
  TR.logText = `あなた: ${actionLabel(st, a)}`;
  trRender();
  trAfter(500, trLoop);
}
function trEnd() {
  TR.logText = resultText(TR.st, TR.me, trName);
  TR.phase = 'end';
  trRender();
  if (!TR.asked) trAfter(1400, trNextHand); // nothing was asked: show the result briefly, then deal on
}
function trRender() {
  if (!TR || view !== 'trainer') return;
  const st = TR.st, me = TR.me;
  renderTable(TR, TR_EL, trName);
  $('trInfo').innerHTML = st.done ? 'ハンド終了' : `<b>${STREET[st.street]}ストリート</b>　相手${activeCount(st) - (st.active[me] ? 1 : 0)}人`;
  $('trScore2').textContent = TRS.n ? `${TRS.n}問・正解 ${Math.round((TRS.ok / TRS.n) * 100)}%` : 'まだ0問';
  let bot = '';
  if (TR.phase === 'ask') {
    bot = `${TR.prevLine ? `<div class="fbline">${TR.prevLine}${(TR.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div>` : ''}<div class="tacts">${actBtns(st, 'data-a')}</div>`;
  } else if (TR.phase === 'end') {
    bot = `<div class="tfb">${TR.fb || ''}${TR.note ? `<p class="fine">${esc(TR.note)}</p>` : ''}${myResult(st, me)}${(TR.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div>${TR.asked ? '<button class="primary" data-a="next">次のハンド</button>' : ''}`;
  } else {
    bot = `<div class="tfb">${TR.fb || `<p class="fine">${st.active[me] ? 'ほかの人の番です' : ''}</p>`}</div>`;
  }
  $('trBot').innerHTML = bot;
}
$('trBot').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  if (b.dataset.a === 'solve') { if (TR?.ask) trOpenSolve(TR.ask); return; }
  if (b.dataset.a === 'next') trNextHand(); else trAnswer(b.dataset.a);
});

// ---------------------------------------------------------- spot (7-max)
const spot = { street: 3, hand: [], sit: 'bi', opp: 3, after: 2, hi: 1, bi: false, live: '0', threat: 'n', draw: false, aggr: 'o', pb: 1, bets: 0, owe: 'q', call: 0 };
const segOn = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === String(v)); };
function splitHand(h, street) {
  const down = h.slice(0, 2).concat(street === 7 && h.length >= 7 ? [h[6]] : []);
  const up = h.slice(2, Math.min(h.length, 6));
  return { down, up };
}
const handReady = () => spot.hand.length === spot.street;
function spotClass() { const { down, up } = splitHand(spot.hand, spot.street); return handClass(down, up, spot.street); }
function liveKind() {
  if (!handReady() || spot.street > 4) return null;
  const cls = spotClass();
  if (cls[0] === 'P' || cls[0] === 'T') return 'pair';
  if (cls.includes('F3') || cls.includes('F4') || cls === 'FL') return 'flush';
  return null;
}
function initSpot() {
  loadTable();
  renderSpotForm();
}
function renderSpotForm() {
  const third = spot.street === 3;
  if (!third && spot.sit !== 'bet') spot.sit = 'bet';
  const open = third && spot.sit === 'open';
  segOn('streetSeg', spot.street); segOn('sitSeg', spot.sit); segOn('oppSeg', spot.opp); segOn('afterSeg', spot.after);
  segOn('hiSeg', spot.hi); segOn('threatSeg', spot.threat); segOn('aggrSeg', spot.aggr); segOn('pbSeg', spot.pb);
  $('biChk').checked = spot.bi; $('drawChk').checked = spot.draw;
  $('sitField').hidden = !third;
  $('afterField').hidden = open;
  $('hiField').hidden = !third || open;
  $('biField').hidden = !third || open;
  $('threatField').hidden = third;
  $('aggrField').hidden = third;
  $('pbSeg').hidden = spot.aggr === 'n';
  $('roundField').hidden = open || (third && spot.sit === 'bi');
  const lk = liveKind();
  $('liveField').hidden = !lk;
  if (lk) {
    const opts = lk === 'pair' ? [['0', 'なし'], ['1', '1枚'], ['2', '2枚以上']] : [['0', '1枚以下'], ['1', '2〜3枚'], ['2', '4枚以上']];
    $('liveLab').textContent = lk === 'pair' ? '自分のペア（スリーカード）と同じ数字が、ほかの人の表に' : '自分のフラッシュのスートが、ほかの人の表に';
    $('liveSeg').innerHTML = opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
    if (!['0', '1', '2'].includes(spot.live)) spot.live = '0';
    segOn('liveSeg', spot.live);
  }
  if (!$('roundField').hidden) {
    const minBets = third ? 1 : 0;
    if (spot.bets < minBets) spot.bets = minBets;
    $('betsSel').innerHTML = [0, 1, 2, 3, 4, 5].filter((b) => b >= minBets).map((b) => `<option value="${b}" ${b === spot.bets ? 'selected' : ''}>${b}</option>`).join('');
    const owes = [0, 1, 2].filter((o) => o <= spot.bets);
    if (!owes.includes(spot.owe)) spot.owe = owes[owes.length - 1];
    $('oweSel').innerHTML = owes.map((o) => `<option value="${o}" ${o === spot.owe ? 'selected' : ''}>${o === 0 ? 'なし' : o === 2 ? '2ベット以上' : '1ベット'}</option>`).join('');
    for (const o of $('callSel').options) o.selected = o.value === String(spot.call);
  }
  renderSpotHand();
}
function renderSpotHand() {
  spot.hand = spot.hand.slice(0, spot.street);
  $('handCount').textContent = `${spot.hand.length}/${spot.street}枚`;
  const isDown = (i) => i < 2 || i === 6;
  $('spotHand').innerHTML = spot.hand.map((c, i) => cardImg(c, isDown(i) ? 'dn' : 'up')).join('') || '<span class="fine">下の一覧からタップして選ぶ</span>';
  let pk = '';
  for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = (r << 2) | s; pk += cardImg(c, spot.hand.includes(c) ? 'sel' : ''); }
  $('picker').innerHTML = pk;
}
$('picker').addEventListener('click', (e) => {
  const img = e.target.closest('img'); if (!img) return;
  const c = +img.dataset.c;
  if (spot.hand.includes(c)) spot.hand = spot.hand.filter((x) => x !== c);
  else if (spot.hand.length < spot.street) spot.hand.push(c);
  renderSpotForm();
});
$('spotHand').addEventListener('click', (e) => { const img = e.target.closest('img'); if (!img) return; spot.hand = spot.hand.filter((x) => x !== +img.dataset.c); renderSpotForm(); });
const segHandler = (id, field, num = true) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { spot[field] = num ? +b.dataset.v : b.dataset.v; renderSpotForm(); } });
segHandler('streetSeg', 'street'); segHandler('sitSeg', 'sit', false); segHandler('oppSeg', 'opp'); segHandler('afterSeg', 'after');
segHandler('hiSeg', 'hi'); segHandler('liveSeg', 'live', false); segHandler('threatSeg', 'threat', false); segHandler('aggrSeg', 'aggr', false); segHandler('pbSeg', 'pb');
$('biChk').addEventListener('change', (e) => { spot.bi = e.target.checked; });
$('drawChk').addEventListener('change', (e) => { spot.draw = e.target.checked; });
$('betsSel').addEventListener('change', (e) => { spot.bets = +e.target.value; renderSpotForm(); });
$('oweSel').addEventListener('change', (e) => { spot.owe = +e.target.value; });
$('callSel').addEventListener('change', (e) => { spot.call = +e.target.value; });

$('calcBtn').addEventListener('click', async () => {
  const out = $('spotOut');
  out.hidden = false;
  if (!handReady()) { out.innerHTML = `<p>自分のカードを${spot.street}枚選んでください。</p>`; out.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
  const t = await loadTable();
  const third = spot.street === 3;
  const cls = spotClass();
  const lk = liveKind();
  const f = { street: spot.street, cls, opp: spot.opp, after: spot.after, live: lk ? spot.live : '-' };
  let L;
  if (third && spot.sit === 'open') { f.opening = true; L = ['i', 'b']; }
  else if (third && spot.sit === 'bi') { Object.assign(f, { hi: spot.hi, bi: spot.bi, bets: 0, owe: 'q', callers: spot.call }); L = ['f', 'c', 'r']; }
  else {
    Object.assign(f, { bets: spot.bets, owe: spot.owe, callers: spot.call });
    if (third) Object.assign(f, { hi: spot.hi, bi: spot.bi });
    else Object.assign(f, { threat: spot.threat + (spot.draw ? 'd' : ''), ag: spot.aggr, pb: spot.aggr === 'n' ? 0 : spot.pb });
    L = spot.owe > 0 ? (spot.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c']) : (spot.bets < RULES.cap ? ['k', 'b'] : ['k']);
  }
  if (third && spot.sit === 'bi') f.callers = spot.call;
  const key = keyOf(f);
  const fx = spot.fixed;
  const strat = strategyForKey(t, fx ? fx.key : key, fx ? fx.L : L);
  const sz = betSize(spot.street);
  const labelOf = (a) => ({ i: `ブリングイン ${fmt(RULES.bringIn)}`, b: third ? `コンプリート ${sz}` : `ベット ${sz}`, r: third && f.bets === 0 ? `コンプリート ${sz}` : `レイズ ${(f.bets + 1) * sz}`, c: f.owe === 'q' ? `コール ${fmt(RULES.bringIn)}` : 'コール', k: 'チェック', f: 'フォールド' }[a]);
  const ctx = `${STREET[spot.street]}・相手${spot.opp >= 3 ? '3人以上' : spot.opp + '人'}・${classLabel(cls)}`;
  let html = strat
    ? recoHtml(strat.actions.map((a, i) => ({ a, p: strat.probs[i] })), null, ctx, labelOf)
    : `<div class="ctx">${esc(ctx)}</div><p>この場面は学習中にほとんど出てこなかったので、答えを出せません。条件を少し変えてみてください。</p>`;
  if (strat?.near) html += '<div class="fine">この組み合わせは学習中に少なかったので、相手の表の強さや前のストリートの流れ、コールした人数だけが違う近い場面の答えを出しています</div>';
  html += `<div class="fine" style="margin-top:8px">今の手：${esc(describe(spot.hand))}</div>`;
  out.innerHTML = html;
  out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
// ---------------------------------------------------------- トレーナーの場面をソルバーで開く
// トレーナーで答えた場面の手札と状況を「場面判断」にそのまま入れて計算する。
// 学習データのキーもそのまま渡すので、トレーナーと同じ答えが出る（フォームを触ると通常の計算に戻る）。
let solveFrom = false, solvePending = false;
function trOpenSolve(sv) {
  const f = sv.key.split('|'), s = +f[0];
  spot.street = s; spot.hand = sv.hand.slice(0, s);
  spot.opp = Math.min(+f[2][0], 3);
  if (s === 3 && f[4] === 'X') { spot.sit = 'open'; spot.live = f[3] === '-' ? '0' : f[3]; }
  else {
    spot.after = Math.min(+f[2][1], 2);
    const [b, o, c] = f[f.length - 1];
    spot.call = Math.min(+c, 2);
    if (s === 3) {
      spot.hi = +f[3][0]; spot.live = f[3][1] === '-' ? '0' : f[3][1]; spot.bi = f[3].endsWith('B');
      if (b === '0') spot.sit = 'bi'; else { spot.sit = 'bet'; spot.bets = +b; spot.owe = o === 'q' ? 0 : +o; }
    } else {
      const t = f[3].slice(0, -1), lv = f[3].slice(-1);
      spot.sit = 'bet'; spot.threat = t[0]; spot.draw = t.endsWith('d'); spot.live = lv === '-' ? '0' : lv;
      spot.aggr = f[4][0]; if (spot.aggr !== 'n') spot.pb = Math.min(Math.max(+f[4][1], 1), 2);
      spot.bets = +b; spot.owe = o === 'q' ? 0 : +o;
    }
  }
  spot.fixed = { key: sv.key, L: sv.L };
  solveFrom = true; solvePending = true;
  location.hash = 'spot';
}
function trResume() {
  document.body.classList.add('training');
  $('trSet').hidden = true; $('trPlay').hidden = false;
  scrollTo(0, 0); trRender();
}
$('backTr').addEventListener('click', () => { location.hash = 'trainer'; });
const unfix = (e) => { if (e.target.closest('button,img,select,input') && !e.target.closest('#backTr,#calcBtn,#spotOut')) spot.fixed = null; };
$('view-spot').addEventListener('click', unfix, true);
$('view-spot').addEventListener('change', unfix, true);


// keep the spot form when the page is reloaded by a new version
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ spot: { ...spot } }));
const boot = (d) => { if (d?.spot) Object.assign(spot, d.spot); route(); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
}
