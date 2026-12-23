import { makeRng, cardAsset, cardStr, rankOf } from './src/cards.js';
import { newHand, legal, apply, RULES, betSize, activeCount, owes, lowClass, highClass, hasDraw, upHighThreat, upLowThreat, visibleCards } from './src/stud8.js';
import { describeHi, describeLo } from './src/hands.js';
import { tableStrategy, strategyFor, sample } from './src/policy.js';
import { heurStrategy } from './src/heur.js';
{
const N = 7;
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('stud8:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('stud8:' + k, JSON.stringify(v)); } catch {} }
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x) => String(Math.round(x * 10) / 10);
const sgn = (x) => (x >= 0 ? '+' : '') + fmt(x);

let table = null;
async function loadTable() {
  if (table) return table;
  const r = await fetch('strategy/stud8.json');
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
const backImg = (cls = 'bk') => `<img src="${imgSrc('back.svg')}" alt="伏せたカード" class="${cls}" draggable="false">`;
const rerender = () => { if (view === 'play') renderPlay(); if (view === 'spot') renderSpotHand(); };
new MutationObserver(rerender).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerender);

// ---------------------------------------------------------- labels
const STREET = (s) => `${s}${s === 3 ? 'rd' : 'th'}ストリート`;
function actionLabel(st, a) {
  const sz = betSize(st.street);
  const owe = owes(st);
  if (a === 'i') return `ブリングイン ${RULES.bringIn}`;
  if (a === 'b') return st.street === 3 ? `コンプリート ${sz}` : `ベット ${sz}`;
  if (a === 'r') return `レイズ ${(st.bets + 1) * sz}`;
  if (a === 'c') return `コール ${fmt(owe)}`;
  return { f: 'フォールド', k: 'チェック' }[a];
}
const ACT_WORD = { f: 'フォールド', k: 'チェック', c: 'コール', b: 'ベット', r: 'レイズ', i: 'ブリングイン' };
const COLORS = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', i: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };
const LC_JA = { X: 'ローの見込みなし', B: '低い札3枚（残り2枚とも必要）', D3g: '低い札3枚（6以下）', D3r: '低い札3枚（7・8入り）', D4g: '低い札4枚（6以下）', D4r: '低い札4枚（7・8入り）', M6: 'ロー完成（6以下）', M7: 'ロー完成（7）', M8: 'ロー完成（8）' };
const HC_JA = ['ハイは役なし', 'ペア（2〜8）', 'ペア（9〜K）', 'Aのペア', 'ツーペア', 'スリーカード', 'ストレートかフラッシュ', 'フルハウス以上'];
function classText(cards) {
  const lc = lowClass(cards), hc = highClass(cards), dr = hasDraw(cards) && hc < 6;
  return `${LC_JA[lc]}・${HC_JA[hc]}${dr ? '・ストレートかフラッシュのドロー' : ''}`;
}

function recoHtml(items, chosen, ctx, labelOf) {
  const best = items.reduce((x, y) => (y.p > x.p ? y : x));
  const pc = (p) => Math.round(p * 100);
  return `<div class="ctx">${esc(ctx)}</div>
  <div class="top-pick"><span>おすすめ</span><b>${esc(labelOf(best.a))}</b><span>${pc(best.p)}%</span></div>
  <div class="stack">${items.filter((x) => x.p > 0.004).map((x) => `<i style="width:${x.p * 100}%;background:${COLORS[x.a]}"></i>`).join('')}</div>
  <div class="legend">${items.map((x) => `<div class="${x.a === chosen ? 'mine' : ''}"><span class="sw" style="background:${COLORS[x.a]}"></span><span>${esc(labelOf(x.a))}${x.a === chosen ? '<span class="you">あなた</span>' : ''}</span><span class="pc">${pc(x.p)}%</span></div>`).join('')}</div>`;
}
function verdict(p) {
  const pc = Math.round(p * 100);
  if (p >= 0.25) return `<div class="verdict good">おすすめ通り（ソルバー ${pc}%）</div>`;
  if (p >= 0.05) return `<div class="verdict">たまに混ぜる手（ソルバー ${pc}%）</div>`;
  return `<div class="verdict bad">ソルバーはほぼ選ばない（${pc}%）</div>`;
}
const srcNote = (s) => (s.missing ? '<div class="fine">この形は学習データが少ないので手書きのAIの答えです</div>' : s.near ? '<div class="fine">学習中に少なかった形なので、相手のボードや順番を区別しない近い場面の答えです</div>' : '');

// ---------------------------------------------------------- routing
let view = 'home';
function route() {
  const h = location.hash.replace('#', '') || 'home';
  view = ['play', 'spot', 'train'].includes(h) ? h : 'home';
  for (const v of ['home', 'play', 'spot', 'train']) $('view-' + v).hidden = v !== view;
  $('back').hidden = view === 'home';
  document.body.classList.toggle('at-home', view === 'home');
  $('title').textContent = { play: '対戦形式（7人卓）', spot: '場面判断（7人卓）', train: 'トレーナー（7人卓）' }[view] || 'Stud Hi-Lo ソルバー';
  scrollTo(0, 0);
  if (view !== 'spot' && view !== 'train') solveFrom = false;
  if (view !== 'train' && !(view === 'spot' && solveFrom)) trStop();
  document.body.classList.toggle('fullplay', view === 'play');
  if (view === 'home') renderHome();
  if (view === 'play') startPlay();
  if (view === 'spot') { $('backTr').hidden = !solveFrom; if (!solveFrom) spot.fixed = null; initSpot(); if (solvePending) { solvePending = false; $('calcBtn').click(); setTimeout(() => $('spotOut').scrollIntoView({ behavior: 'smooth', block: 'start' }), 400); } }
  if (view === 'train') { if (solveFrom && tr.st) { solveFrom = false; trResume(); } else trOpen(); }
}
addEventListener('hashchange', route);
$('back').addEventListener('click', () => { location.hash = ''; });

// ---------------------------------------------------------- home
const statsGet = () => store.get('stats', { hands: 0, net: 0, dec: 0, good: 0 });
async function renderHome() {
  const s = statsGet();
  $('homeStats').innerHTML = `<div><b>${s.hands}</b><small>ハンド</small></div><div><b>${sgn(s.net)}</b><small>収支</small></div><div><b>${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%</b><small>おすすめ通りの率</small></div>`;
  $('rulesInfo').textContent = `ルール：アンテ ${RULES.ante}、ブリングイン ${RULES.bringIn}、3rd・4th ${RULES.small}、5th〜7th ${RULES.big}（${RULES.cap}ベットキャップ）。ブリングインは一番低いアップカード（Aは高い札、同じ数字ならクラブ・ダイヤ・ハート・スペードの順に低い）。ローは8以下、ハイとローでポットを半分ずつ。単位はスモールベット。`;
  try {
    const t = await loadTable();
    $('genInfo').textContent = `AIとおすすめは7人卓の自己対戦で学習した第${t.gen}世代（${Math.round(t.iterations / 10000)}万回の学習）。`;
  } catch { $('genInfo').textContent = '学習データを読み込めませんでした。'; }
  try {
    const log = await (await fetch('strategy/log.json')).json();
    const v = (r) => `${sgn(r.per100)}<small> ±${fmt(r.se100)}</small>`;
    $('logList').innerHTML = `<table class="sim"><thead><tr><th>世代</th><th>学習回数</th><th>前の世代と比べて</th><th>手書きAIと比べて</th></tr></thead><tbody>${log.map((e) => `<tr><td>${e.gen}</td><td>${Math.round(e.iterations / 10000)}万</td><td>${e.gen === 1 ? '—' : v(e.vsPrev)}</td><td>${v(e.vsHeur)}</td></tr>`).join('')}</tbody></table><p class="fine">新しい世代1人と古い世代6人を同じカードで全席入れ替えて打たせたときの、新しい世代の収支（スモールベット／100ハンド）。±は誤差の目安。</p>`;
  } catch { $('logList').textContent = ''; }
}

// ---------------------------------------------------------- play
let play = null;
let showReco = store.get('showReco', false);
$('showReco').checked = showReco;
$('showReco').addEventListener('change', (e) => { showReco = e.target.checked; store.set('showReco', showReco); renderPlay(); });
const openSettings = (on) => { $('settingsBg').hidden = !on; if (on) $('settingsClose').focus(); };
$('settingsBtn').addEventListener('click', () => openSettings(true));
$('settingsClose').addEventListener('click', () => openSettings(false));
$('settingsBg').addEventListener('click', (e) => { if (e.target === $('settingsBg')) openSettings(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') openSettings(false); });

async function startPlay() {
  await loadTable();
  if (play) { renderPlay(); return; }
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  play = { rng: makeRng(seed), me: 0, handNo: 0 };
  nextHand();
}
function nextHand() {
  play.handNo++;
  play.st = newHand(play.rng, N);
  play.lastReco = null; play.undo = []; play.recoHidden = false; play.counted = false;
  play.logText = `${seatName(play.st.bringIn)}がブリングイン`; play.prevActive = null; play.newStreet = 3;
  renderPlay();
  aiLoop();
}
const seatName = (q) => (q === 0 ? 'あなた' : `AI ${q}`);
const ctxText = (st, p) => `${STREET(st.street)}・相手${activeCount(st) - 1}人・${classText(st.D.cards[p].slice(0, st.street))}`;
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
function myAct(a) {
  const st = play.st;
  if (st.done || st.toAct !== play.me) return;
  const strat = tableStrategy(table, st);
  const i = strat.actions.indexOf(a);
  const p = i >= 0 ? strat.probs[i] : 0;
  play.undo.push({ st, logText: play.logText, lastReco: play.lastReco, good: p >= 0.25 });
  {
    const grade = p >= 0.25 ? 'ok' : p >= 0.05 ? 'mix' : 'ng';
    const head = { ok: 'おすすめ通り', mix: 'たまに混ぜる手', ng: 'ソルバーはほぼ選ばない' }[grade];
    const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
    play.lastReco = {
      html: `<div class="fbc"><h3><span class="${grade}">${head}</span><small>${esc(STREET(st.street).replace('ストリート', ''))}・${esc(classText(st.D.cards[0].slice(0, st.street)))}</small><button class="undo" data-act="undo">やり直す</button></h3>${fbRows(strat, a, st)}${srcNote(strat)}</div>`,
      line: `<span class="${grade}">${head}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${grade === 'ok' ? '' : `、おすすめは${esc(actionLabel(st, best))}`}）`
    };
  }
  play.recoHidden = false;
  const s = statsGet(); s.dec++; if (p >= 0.25) s.good++; store.set('stats', s);
  play.logText = `あなた: ${actionLabel(st, a)}`;
  const next = apply(st, a, { log: true });
  if (a === 'f' && !next.done) {
    const net = -next.invested[play.me];
    play.counted = true; play.countedNet = net;
    const s2 = statsGet(); s2.hands++; s2.net += net; store.set('stats', s2);
  }
  advance(next);
  aiLoop();
}
function undoLast() {
  const u = play.undo.pop();
  if (!u) return;
  const s = statsGet();
  s.dec--; if (u.good) s.good--;
  if (play.counted) { s.hands--; s.net -= play.countedNet; play.counted = false; }
  store.set('stats', s);
  play.st = u.st; play.logText = 'ひとつ前の判断に戻しました'; play.lastReco = u.lastReco; play.newStreet = null;
  renderPlay();
}
function finishHand() {
  const st = play.st, R = st.result;
  if (!play.counted) {
    play.counted = true;
    const net = R.net[play.me];
    play.countedNet = net;
    const s = statsGet(); s.hands++; s.net += net; store.set('stats', s);
  }
  const net = R.net[play.me];
  if (!R.showdown) play.logText = `${seatName(R.hiW[0])}の勝ち（あなた ${sgn(net)}）`;
  else {
    const scoop = R.hiW.length === 1 && (R.loW.length === 0 || (R.loW.length === 1 && R.loW[0] === R.hiW[0]));
    const names = (ws) => ws.map(seatName).join('・');
    play.logText = scoop ? `${names(R.hiW)}が総取り（あなた ${sgn(net)}）` : `ハイ ${names(R.hiW)}／ロー ${R.loW.length ? names(R.loW) : 'なし'}（あなた ${sgn(net)}）`;
  }
  renderPlay();
}
function historyHtml(st) {
  const groups = [];
  let cur = null;
  st.log.forEach((e) => {
    if (!cur || cur.street !== e.street) { cur = { street: e.street, items: [] }; groups.push(cur); }
    cur.items.push(`${seatName(e.p)}${ACT_WORD[e.a]}`);
  });
  return groups.length ? `<ol>${groups.map((g) => `<li><b>${STREET(g.street)}</b>：${g.items.join(' → ')}</li>`).join('')}</ol>` : '<p class="fine">まだアクションはありません</p>';
}
// Seats sit evenly on a stadium track that follows the table (wide on computers, upright on phones).
// Start at the bottom centre (you) and go clockwise.
function seatXY(j, r = 1, felt = $('felt')) {
  const ratio = felt.clientWidth && felt.clientHeight ? felt.clientWidth / felt.clientHeight : 1.75;
  const wide = ratio >= 1;
  felt.classList.toggle('tall', !wide);
  // track in units where the short side is 100
  const W = wide ? 100 * ratio : 100, H = wide ? 100 : 100 / ratio;
  const R0 = wide ? 41 : 34; // upright tables are narrow, so the seats come in a little
  const R = R0 * r;
  const L = ((wide ? W : H) * 0.44 - R0) * r; // half straight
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
    // upright: half circles top and bottom, straight left and right sides
    if (s < Math.PI * R / 2) { const a = s / R; px = -R * Math.sin(a); py = L + R * Math.cos(a); }
    else if ((s -= Math.PI * R / 2) < 2 * L) { px = -R; py = L - s; }
    else if ((s -= 2 * L) < Math.PI * R) { const a = s / R; px = -R * Math.cos(a); py = -L - R * Math.sin(a); }
    else if ((s -= Math.PI * R) < 2 * L) { px = R; py = -L + s; }
    else { s -= 2 * L; const a = s / R; px = R * Math.cos(a); py = L + R * Math.sin(a); }
  }
  return { x: 50 + (px * 100) / W, y: 50 + (py * 100) / H };
}
function boardHtml(st, q, cls = '') {
  const vis = visibleCards(st, q, 0);
  // up cards (看板) carry class up; at showdown they stay half a card above the revealed down cards
  return `<div class="board ${cls}">${vis.map((c, i) => (c < 0 ? backImg() : cardImg(c, i >= 2 && i <= 5 ? 'up' : 'dn'))).join('')}</div>`;
}
// Draws the table (seats, bets, pot, log) and the player's own cards for a running hand.
// P = { st, prevActive, logText, newStreet }, E = the element ids for this screen.
const PLAY_EL = { felt: 'felt', seats: 'seats', street: 'streetLabel', pot: 'potLabel', log: 'actLog', hand: 'myHand' };
// Keep every name plate clear of all players' cards: a plate that touches cards moves step by step
// toward the middle of the table until it is free.
function nudgePlates(root) {
  // measure each card image (a card row can overflow its own box) and each showdown tag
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
function renderTable(P, E) {
  const st = P.st, me = 0, R = st.result;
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
        const c7 = st.D.cards[q];
        const hiWin = R.hiW.includes(q), loWin = R.loW.includes(q);
        const win = hiWin || loWin;
        const lab = hiWin && loWin ? '総取り' : hiWin ? 'ハイ勝ち' : loWin ? 'ロー勝ち' : '';
        const tag = `<div class="sd-tag${win ? ' win' : ''}">${lab ? `<i>${lab}</i>` : ''}<b>${esc(describeHi(c7).replace(/（.*）/, ''))}</b><span>${esc(describeLo(c7))}</span></div>`;
        cards = y > 70 ? `${tag}${boardHtml(st, q, 'shown')}` : `${boardHtml(st, q, 'shown')}${tag}`;
      } else if (st.active[q] || justFolded(q)) {
        cards = boardHtml(st, q, justFolded(q) ? 'muck' : '');
        if (justFolded(q)) cards = cards.replace('class="board muck"', `class="board muck" style="--dx:${(50 - x) * 3}%;--dy:${(50 - y) * 4}%"`);
      }
    }
    const tag = q === st.bringIn && st.street === 3 ? '<span class="tag">BI</span>' : '';
    // the name plate sits on the table, just inside the rail in front of the seat, with that seat's bet
    const tall = felt.classList.contains('tall');
    const betAmt = showBets && st.contrib[q] > 0 ? fmt(st.contrib[q]) : '';
    const acting = !st.done && st.toAct === q ? ' acting' : '';
    // upright table (phones), side seats: the seat hugs the screen edge and its name plate rides
    // beside the cards on the table side, so more cards push the plate further in and never cover it
    const side = tall && q !== me && y > 25 ? (x < 38 ? 'al' : x > 62 ? 'ar' : '') : '';
    if (side) {
      const pc = `<div class="pcol"><div class="pl7 in${acting}">${tag}<b>${seatName(q)}</b></div>${betAmt ? `<span class="bet7"><span class="chip-dot"></span>${betAmt}</span>` : ''}</div>`;
      // the cards sit right outside the plate (toward the screen edge); from 5th street the up cards
      // overlap more so the row stays narrow
      const nUp = Math.min(st.street, 6) - 2;
      const col = `<div class="bcol${nUp >= 4 ? ' tighter' : nUp >= 3 ? ' tight' : ''}">${cards}</div>`;
      html += `<div class="${cls} ${side}" style="top:${y}%;${side === 'al' ? 'left:auto;right:59%' : 'left:59%;right:auto'}">${side === 'al' ? col + pc : pc + col}</div>`;
    } else {
      // the name plate sits on the felt inside the rail, toward the centre from its cards
      const p = seatXY(j, tall ? 0.66 : 0.74, felt);
      const bet = betAmt ? `<span class="bet"><span class="chip-dot"></span>${betAmt}</span>` : '';
      const pcls = ['pl7', q === me ? 'me' : '', st.active[q] ? '' : 'fold'].join(' ') + acting;
      html += `<div class="${pcls}" style="left:${p.x}%;top:${p.y}%">${tag}<b>${seatName(q)}</b>${bet}</div>`;
      if (q !== me) html += `<div class="${cls}" style="left:${x}%;top:${y}%">${cards}</div>`;
    }
  }
  $(E.seats).innerHTML = html;
  nudgePlates($(E.seats));
  P.prevActive = st.active.slice();
  // my cards: down cards are marked
  const mine = st.D.cards[me].slice(0, st.street);
  const fresh = P.newStreet === st.street ? st.street - 1 : -1;
  $(E.hand).innerHTML = mine.map((c, i) => {
    const down = i < 2 || i === 6;
    return `<span class="cd${down ? ' down' : ' up'}${i === fresh || (fresh === 2 && i < 3) ? ' new' : ''}">${cardImg(c)}</span>`;
  }).join('');
  P.newStreet = null;
  $(E.street).textContent = st.done ? 'ハンド終了' : STREET(st.street);
  $(E.pot).textContent = `ポット ${fmt(st.invested.reduce((a, b) => a + b, 0))}`;
  $(E.log).innerHTML = P.logText && !reveal ? `<b>${esc(P.logText)}</b>` : '';
  return { reveal, mine };
}
function renderPlay() {
  if (!play || view !== 'play') return;
  const st = play.st, me = 0, R = st.result;
  renderTable(play, PLAY_EL);
  if (st.done && R.showdown) $('actLog').innerHTML = `<b>${esc(play.logText)}</b>`;
  $('histList').innerHTML = historyHtml(st);
  const s = statsGet();
  $('playStats').textContent = `${s.hands}ハンド　収支 ${sgn(s.net)}　おすすめ通り ${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%`;
  // bottom panel: fixed height, so the whole match fits one screen
  const fb = play.lastReco?.html || '';
  let bot;
  if (st.done || !st.active[me]) {
    const myRes = st.done && R.showdown && st.active[me] ? `<div class="result-line"><span class="${R.hiW.includes(me) ? 'win' : ''}">${esc(describeHi(st.D.cards[me]))}</span><span class="${R.loW.includes(me) ? 'win' : ''}">${esc(describeLo(st.D.cards[me]))}</span></div>` : '';
    bot = `<div class="tfb">${fb}${myRes}</div><button class="primary" data-act="next">${st.done ? '次のハンド' : '次のハンドへ'}</button>`;
  } else if (st.toAct !== me) {
    bot = `<div class="tfb">${fb || `<p class="fine">${esc(seatName(st.toAct))}の番…</p>`}</div>`;
  } else {
    let reco = '';
    if (showReco) {
      const strat = tableStrategy(table, st);
      reco = `<div class="fbc"><h3><span>おすすめ</span><small>${esc(STREET(st.street).replace('ストリート', ''))}・相手${activeCount(st) - 1}人</small></h3>${fbRows(strat, null, st)}</div>`;
    }
    bot = `${!showReco && play.lastReco?.line ? `<div class="fbline">${play.lastReco.line}</div>` : ''}<div class="tfb">${reco}</div><div class="tacts">${legal(st).map((a) => `<button data-act="${a}" style="background:${BTN_COL[a]};color:${BTN_INK[a]}">${esc(actionLabel(st, a))}</button>`).join('')}</div>`;
  }
  $('playBot').innerHTML = bot;
}
addEventListener('resize', () => { if (view === 'play') renderPlay(); if (view === 'train' && tr.st) trRender(); });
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
// Settings first, then a full-screen hand. The other six seats play the solver's mix one by one.
// You are asked only about decisions worth practising: spots the solver nearly always folds are
// skipped (those hands aren't dealt at all, or you fold automatically later in the hand).
const tr = { st: null, cfg: store.get('trCfg', { streets: 'all', mode: 'smart' }), timer: 0 };
const trStatsGet = () => store.get('trStats', { q: 0, ok: 0, mix: 0, by: {} });
const TR_EL = { felt: 'trFelt', seats: 'trSeats', street: 'trStreet', pot: 'trPot', log: 'trLog', hand: 'trHand' };
const BTN_COL = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', i: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };
const BTN_INK = { f: 'var(--ink)', k: '#fff', c: '#fff', i: '#fff', b: 'var(--lime-ink)', r: '#fff' };
const streetOk = (s) => tr.cfg.streets === 'all' || (tr.cfg.streets === '3' ? s === 3 : s >= 4);
const foldP = (strat) => { const i = strat.actions.indexOf('f'); return i < 0 ? 0 : strat.probs[i]; };
const shouldAsk = (st, strat) => streetOk(st.street) && (tr.cfg.mode === 'all' || foldP(strat) < 0.97);
const moreQuestions = (st) => tr.cfg.streets !== '3' || st.street === 3;

function trOpen() {
  loadTable();
  document.body.classList.remove('training');
  $('trSet').hidden = false; $('trPlay').hidden = true;
  segOn('trStreets', tr.cfg.streets); segOn('trMode', tr.cfg.mode);
  trScoreSet();
}
function trStop() { clearTimeout(tr.timer); tr.st = null; document.body.classList.remove('training'); }
function trScoreText() {
  const s = trStatsGet();
  return s.q ? `${s.q}問・正解 ${Math.round((s.ok / s.q) * 100)}%` : 'まだ0問';
}
function trScoreSet() {
  const s = trStatsGet();
  const row = (k, lab) => { const b = s.by[k]; return b && b.q ? `<span>${lab} <b>${Math.round((b.ok / b.q) * 100)}%</b>（${b.q}問）</span>` : ''; };
  $('trStats').innerHTML = `<span>合計 <b>${s.q}</b>問</span><span>正解 <b>${s.q ? Math.round((s.ok / s.q) * 100) : 0}%</b></span><span>たまに混ぜる手 <b>${s.mix}</b></span>${[3, 4, 5, 6, 7].map((k) => row(k, STREET(k).replace('ストリート', ''))).join('')}`;
}
$('trStreets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; tr.cfg.streets = b.dataset.v; store.set('trCfg', tr.cfg); segOn('trStreets', tr.cfg.streets); });
$('trMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; tr.cfg.mode = b.dataset.v; store.set('trCfg', tr.cfg); segOn('trMode', tr.cfg.mode); });
$('trReset').addEventListener('click', () => { store.set('trStats', { q: 0, ok: 0, mix: 0, by: {} }); trScoreSet(); });
$('trStart').addEventListener('click', async () => {
  await loadTable();
  $('trSet').hidden = true; $('trPlay').hidden = false;
  document.body.classList.add('training');
  scrollTo(0, 0);
  trDeal();
});
$('trBack').addEventListener('click', () => { trStop(); trOpen(); });

// Pick a deal whose first decision for you is one worth asking. The same two random streams are
// then replayed on screen, so the hand plays out exactly as checked here.
function trFindSeed() {
  for (let t = 0; t < 400; t++) {
    const seed = (Math.random() * 4294967296) >>> 0;
    const r = makeRng(seed), a = makeRng(seed ^ 0x9e3779b9);
    let st = newHand(r, N);
    while (!st.done && st.active[0]) {
      const strat = tableStrategy(table, st);
      if (st.toAct === 0) {
        if (shouldAsk(st, strat)) return seed;
        if (streetOk(st.street)) break; // a near-certain fold: skip this deal
        if (!moreQuestions(st)) break;
      }
      st = apply(st, strat.actions[sample(strat.probs, a)]);
    }
  }
  return (Math.random() * 4294967296) >>> 0;
}
function trDeal() {
  clearTimeout(tr.timer);
  const seed = trFindSeed();
  tr.deal = makeRng(seed); tr.ai = makeRng(seed ^ 0x9e3779b9);
  tr.st = newHand(tr.deal, N);
  tr.prevActive = null; tr.newStreet = 3; tr.phase = 'wait'; tr.fb = ''; tr.prevLine = ''; tr.note = ''; tr.ask = null;
  tr.logText = `${seatName(tr.st.bringIn)}がブリングイン`;
  trRender();
  tr.timer = setTimeout(trStep, 500);
}
function trApply(a, quiet = false) {
  const st = tr.st;
  if (!quiet) tr.logText = `${seatName(st.toAct)}: ${actionLabel(st, a)}`;
  const next = apply(st, a, { log: true });
  if (next.street !== st.street && !next.done) tr.newStreet = next.street;
  tr.st = next;
}
// Finish the hand at once (you folded, or no more questions can come this hand).
function trFastForward() {
  while (!tr.st.done) { const s = tableStrategy(table, tr.st); trApply(s.actions[sample(s.probs, tr.ai)], true); }
}
function trStep() {
  const st = tr.st;
  if (!st || view !== 'train') return;
  if (st.done) return trFinish();
  if (!st.active[0]) { trFastForward(); return trFinish(); }
  const strat = tableStrategy(table, st);
  if (st.toAct === 0) {
    if (shouldAsk(st, strat)) { tr.phase = 'ask'; tr.strat = strat; trRender(); return; }
    if (streetOk(st.street)) { tr.note = `${STREET(st.street)}はソルバーがほぼ必ず降りる場面なので、自動でフォールドしました。`; trApply('f'); trFastForward(); return trFinish(); }
    trApply(strat.actions[sample(strat.probs, tr.ai)]);
    if (!moreQuestions(tr.st)) { trFastForward(); return trFinish(); }
    trRender();
    tr.timer = setTimeout(trStep, 420);
    return;
  }
  tr.timer = setTimeout(() => {
    if (tr.st !== st) return;
    trApply(strat.actions[sample(strat.probs, tr.ai)]);
    trRender();
    trStep();
  }, 420);
}
function fbRows(strat, chosen, st) {
  return `<div class="rec">${strat.actions.map((a, i) => {
    const p = strat.probs[i];
    return `<div class="rr${a === chosen ? ' me' : ''}${p >= 0.05 ? ' use' : ''}"><span class="rl"><i style="background:${COLORS[a]}"></i>${esc(actionLabel(st, a))}</span><span class="rbar"><span style="width:${Math.round(p * 100)}%;background:${COLORS[a]}"></span></span><b>${Math.round(p * 100)}%</b></div>`;
  }).join('')}</div>`;
}
function trAnswer(a) {
  const st = tr.st, strat = tr.strat;
  if (tr.phase !== 'ask' || !strat) return;
  const i = strat.actions.indexOf(a);
  const p = i >= 0 ? strat.probs[i] : 0;
  const grade = p >= 0.25 ? 'ok' : p >= 0.05 ? 'mix' : 'ng';
  const s = trStatsGet();
  s.q++; if (grade === 'ok') s.ok++; if (grade === 'mix') s.mix++;
  const b = s.by[st.street] || (s.by[st.street] = { q: 0, ok: 0 });
  b.q++; if (grade === 'ok') b.ok++;
  store.set('trStats', s);
  const head = { ok: '正解', mix: 'たまに混ぜる手', ng: '不正解' }[grade];
  tr.ask = strat.key ? { key: strat.key, L: strat.actions.slice(), street: st.street, hand: st.D.cards[0].slice(0, st.street) } : null;
  const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  tr.fb = `<div class="fbc"><h3><span class="${grade}">${head}</span><small>${esc(STREET(st.street).replace('ストリート', ''))}・${esc(classText(st.D.cards[0].slice(0, st.street)))}</small></h3>${fbRows(strat, a, st)}${srcNote(strat)}</div>`;
  tr.prevLine = `<span class="${grade}">${head}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${grade === 'ok' ? '' : `、おすすめは${esc(actionLabel(st, best))}`}）`;
  tr.phase = 'wait';
  trApply(a);
  tr.logText = `あなた: ${actionLabel(st, a)}`;
  trRender();
  tr.timer = setTimeout(trStep, 500);
}
function trFinish() {
  const R = tr.st.result, net = R.net[0];
  if (!R.showdown) tr.logText = `${seatName(R.hiW[0])}の勝ち（あなた ${sgn(net)}）`;
  else {
    const scoop = R.hiW.length === 1 && (R.loW.length === 0 || (R.loW.length === 1 && R.loW[0] === R.hiW[0]));
    const names = (ws) => ws.map(seatName).join('・');
    tr.logText = scoop ? `${names(R.hiW)}が総取り（あなた ${sgn(net)}）` : `ハイ ${names(R.hiW)}／ロー ${R.loW.length ? names(R.loW) : 'なし'}（あなた ${sgn(net)}）`;
  }
  tr.phase = 'done';
  trRender();
}
function trRender() {
  if (!tr.st || view !== 'train') return;
  const st = tr.st;
  renderTable(tr, TR_EL);
  if (st.done && st.result.showdown) $('trLog').innerHTML = `<b>${esc(tr.logText)}</b>`;
  $('trInfo').innerHTML = st.done ? 'ハンド終了' : `<b>${STREET(st.street)}</b>　相手${activeCount(st) - (st.active[0] ? 1 : 0)}人`;
  $('trScore').textContent = trScoreText();
  let bot = '';
  if (tr.phase === 'ask') {
    bot = `${tr.prevLine ? `<div class="fbline">${tr.prevLine}${(tr.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div>` : ''}<div class="tacts">${legal(st).map((a) => `<button data-a="${a}" style="background:${BTN_COL[a]};color:${BTN_INK[a]}">${esc(actionLabel(st, a))}</button>`).join('')}</div>`;
  } else if (tr.phase === 'done') {
    const myRes = st.result.showdown && st.active[0] ? `<div class="result-line"><span class="${st.result.hiW.includes(0) ? 'win' : ''}">${esc(describeHi(st.D.cards[0]))}</span><span class="${st.result.loW.includes(0) ? 'win' : ''}">${esc(describeLo(st.D.cards[0]))}</span></div>` : '';
    bot = `<div class="tfb">${tr.fb || ''}${tr.note ? `<p class="fine">${esc(tr.note)}</p>` : ''}${myRes}${(tr.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div><button class="primary" data-a="next">次のハンド</button>`;
  } else {
    bot = `<div class="tfb">${tr.fb || `<p class="fine">${esc(st.active[0] ? 'ほかの人の番です' : '')}</p>`}</div>`;
  }
  $('trBot').innerHTML = bot;
}
$('trBot').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  if (b.dataset.a === 'solve') { if (tr.ask) trOpenSolve(tr.ask); return; }
  if (b.dataset.a === 'next') trDeal(); else trAnswer(b.dataset.a);
});

// ---------------------------------------------------------- spot
const spot = { street: 3, hand: [], opp: 2, ht: 1, lt: 1, after: 1, aggr: 'n', sit: 'bi', bets: 1, owe: 1, call: 0 };
let worker = null;
const HT_LAB = { 3: ['8以下だけ', '9〜Kが見えている', 'Aが見えている'], x: ['ペアなし', 'ペアが見えている', 'ツーペア・トリップス以上'] };
const LT_LAB = { 3: ['ローの札なし', '6〜8が見えている', 'A〜5が見えている'], x: ['ローっぽい人なし', '少しローっぽい', 'ローの札がそろって見える'] };
function initSpot() {
  loadTable();
  renderSpotForm();
}
const segOn = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === String(v)); };
const nCards = () => spot.street;
function renderSpotForm() {
  const s3 = spot.street === 3;
  $('htSeg').innerHTML = (s3 ? HT_LAB[3] : HT_LAB.x).map((l, i) => `<button data-v="${i}">${l}</button>`).join('');
  $('ltSeg').innerHTML = (s3 ? LT_LAB[3] : LT_LAB.x).map((l, i) => `<button data-v="${i}">${l}</button>`).join('');
  segOn('streetSeg', spot.street); segOn('oppSeg', spot.opp); segOn('htSeg', spot.ht); segOn('ltSeg', spot.lt); segOn('afterSeg', spot.after); segOn('aggrSeg', spot.aggr);
  $('aggrField').hidden = s3;
  const sits = s3 ? [['bi', '自分がブリングイン（最初の判断）'], ['bo', 'ブリングインだけ（まだ誰もコンプリートしていない）'], ['cx', 'コンプリートかレイズが入っている']] : [['cx', 'ふつう（ベット数などを下で選ぶ）']];
  if (!sits.some((x) => x[0] === spot.sit)) spot.sit = sits[0][0];
  $('sitSel').innerHTML = sits.map(([v, l]) => `<option value="${v}" ${v === spot.sit ? 'selected' : ''}>${l}</option>`).join('');
  $('sitSel').hidden = !s3;
  const showRow = spot.sit === 'cx' || spot.sit === 'bo';
  $('roundRow').hidden = !showRow;
  if (showRow) {
    const minB = spot.sit === 'cx' && s3 ? 1 : 0;
    const maxB = spot.sit === 'bo' ? 0 : RULES.cap;
    spot.bets = Math.min(Math.max(spot.bets, minB), maxB);
    $('betsSel').innerHTML = Array.from({ length: maxB - minB + 1 }, (_, k) => minB + k).map((b) => `<option value="${b}" ${b === spot.bets ? 'selected' : ''}>${b}</option>`).join('');
    const owes = spot.sit === 'bo' ? [['i', 'ブリングイン分']] : [[0, 'なし'], [1, '1ベット'], [2, '2ベット以上']].filter(([o]) => o <= spot.bets && !(s3 && o === 0));
    if (!owes.some(([o]) => String(o) === String(spot.owe))) spot.owe = owes[owes.length - 1][0];
    $('oweSel').innerHTML = owes.map(([o, l]) => `<option value="${o}" ${String(o) === String(spot.owe) ? 'selected' : ''}>${l}</option>`).join('');
    $('callSel').value = String(spot.call);
  }
  renderSpotHand();
}
function slotName(i, n) { return i < 2 || i === 6 ? '伏せ' : '表'; }
function renderSpotHand() {
  const n = nCards();
  spot.hand = spot.hand.slice(0, n);
  $('handCount').textContent = `${spot.hand.length}/${n}枚`;
  $('handHint').textContent = `選んだ順に、1・2枚目が伏せ札、3枚目から表のカード（看板・少し上に出ます）${n === 7 ? '、7枚目が伏せ札' : ''}になります。`;
  $('spotHand').innerHTML = spot.hand.map((c, i) => `<span class="cd${i < 2 || i === 6 ? ' down' : ' up'}">${cardImg(c)}</span>`).join('') || '<span class="fine">下の一覧からタップして選ぶ</span>';
  let pk = '';
  for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = (r << 2) | s; pk += cardImg(c, spot.hand.includes(c) ? 'sel' : ''); }
  $('picker').innerHTML = pk;
}
$('picker').addEventListener('click', (e) => {
  const img = e.target.closest('img'); if (!img) return;
  const c = +img.dataset.c;
  if (spot.hand.includes(c)) spot.hand = spot.hand.filter((x) => x !== c);
  else if (spot.hand.length < nCards()) spot.hand.push(c);
  renderSpotHand();
});
$('spotHand').addEventListener('click', (e) => { const img = e.target.closest('img'); if (!img) return; spot.hand = spot.hand.filter((x) => x !== +img.dataset.c); renderSpotHand(); });
const segHandler = (id, field, num = true) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { spot[field] = num ? +b.dataset.v : b.dataset.v; renderSpotForm(); } });
segHandler('streetSeg', 'street'); segHandler('oppSeg', 'opp'); segHandler('htSeg', 'ht'); segHandler('ltSeg', 'lt'); segHandler('afterSeg', 'after'); segHandler('aggrSeg', 'aggr', false);
$('sitSel').addEventListener('change', (e) => { spot.sit = e.target.value; renderSpotForm(); });
$('betsSel').addEventListener('change', (e) => { spot.bets = +e.target.value; renderSpotForm(); });
$('oweSel').addEventListener('change', (e) => { spot.owe = e.target.value === 'i' ? 'i' : +e.target.value; });
$('callSel').addEventListener('change', (e) => { spot.call = +e.target.value; });

// same key format as src/stud8.js infoKey()
function spotKeys(code) {
  const s = spot.street;
  const ag = s === 3 ? 'n' : spot.aggr;
  let tok, L;
  if (spot.sit === 'bi' && s === 3) { tok = 'B'; L = ['i', 'b']; }
  else if (spot.sit === 'bo') { tok = `0i${spot.call}`; L = ['f', 'c', 'b']; }
  else {
    const ow = spot.owe === 0 ? '0' : String(spot.owe);
    tok = `${spot.bets}${ow}${spot.call}`;
    const up = spot.bets < RULES.cap;
    L = spot.owe === 0 ? (up ? ['k', 'b'] : ['k']) : up ? ['f', 'c', 'r'] : ['f', 'c'];
  }
  const key = `${s}|${code}|${spot.opp}${spot.ht}${spot.lt}|${spot.after}|${ag}|${tok}`;
  const ckey = `${s}|${code}|${Math.min(spot.opp, 2)}|${tok === 'B' ? 'B' : Math.min(+tok[0], 2) + tok[1]}`;
  return { key, ckey, L };
}
function spotLabel(a) {
  const s = spot.street, sz = betSize(s);
  if (a === 'i') return `ブリングイン ${RULES.bringIn}`;
  if (a === 'b') return s === 3 ? `コンプリート ${sz}` : `ベット ${sz}`;
  if (a === 'r') return `レイズ ${(spot.bets + 1) * sz}`;
  return { f: 'フォールド', k: 'チェック', c: 'コール' }[a];
}
$('calcBtn').addEventListener('click', async () => {
  const out = $('spotOut');
  out.hidden = false;
  const n = nCards();
  if (spot.hand.length !== n) { out.innerHTML = `<p>${STREET(spot.street)}は自分のカードを${n}枚選んでください。</p>`; return; }
  const t = await loadTable();
  const code = `${lowClass(spot.hand)}${highClass(spot.hand)}${hasDraw(spot.hand) && highClass(spot.hand) < 6 ? '+' : ''}`;
  let { key, ckey, L } = spotKeys(code);
  if (spot.fixed) { key = spot.fixed.key; L = spot.fixed.L; const k = key.split('|'); ckey = `${k[0]}|${k[1]}|${Math.min(+k[2][0], 2)}|${k[5] === 'B' ? 'B' : Math.min(+k[5][0], 2) + k[5][1]}`; }
  const strat = strategyFor(t, key, ckey, L);
  const ctx = `${STREET(spot.street)}・相手${spot.opp >= 3 ? '3人以上' : spot.opp + '人'}・${classText(spot.hand)}`;
  let html = strat
    ? recoHtml(strat.actions.map((a, i) => ({ a, p: strat.probs[i] })), null, ctx, spotLabel) + (strat.near ? '<div class="fine">この組み合わせは学習中に少なかったので、相手のボードや順番を区別しない近い場面の答えです</div>' : '')
    : `<div class="ctx">${esc(ctx)}</div><p>この場面は学習中にほとんど出てこなかったので、答えを出せません。条件を少し変えてみてください。</p>`;
  html += '<div id="simBox" class="fine" style="margin-top:10px">実際のカードで勝率を計算中…</div>';
  out.innerHTML = html;
  if (worker) worker.terminate();
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = (ev) => renderSim(ev.data);
  worker.postMessage({ hand: spot.hand, nOpp: Math.min(spot.opp, 3), sims: 4000, seed: Date.now() >>> 0 });
});
// ---------------------------------------------------------- トレーナーの場面をソルバーで開く
// トレーナーで答えた場面の手札と状況を「場面判断」にそのまま入れて計算する。
// 学習データのキーもそのまま渡すので、トレーナーと同じ答えが出る（フォームを触ると通常の計算に戻る）。
let solveFrom = false, solvePending = false;
function trOpenSolve(sv) {
  const f = sv.key.split('|'), s = +f[0], t = f[5];
  spot.street = s; spot.hand = sv.hand.slice(0, s);
  spot.opp = Math.min(+f[2][0], 3); spot.ht = +f[2][1]; spot.lt = +f[2][2]; spot.after = Math.min(+f[3], 2); spot.aggr = f[4];
  if (t === 'B') spot.sit = 'bi';
  else if (t[1] === 'i') { spot.sit = 'bo'; spot.bets = 0; spot.owe = 'i'; spot.call = +t[2]; }
  else { spot.sit = 'cx'; spot.bets = +t[0]; spot.owe = +t[1]; spot.call = +t[2]; }
  spot.fixed = { key: sv.key, L: sv.L };
  solveFrom = true; solvePending = true;
  location.hash = 'spot';
}
function trResume() {
  $('trSet').hidden = true; $('trPlay').hidden = false;
  document.body.classList.add('training');
  scrollTo(0, 0); trRender();
}
$('backTr').addEventListener('click', () => { location.hash = 'train'; });
const unfix = (e) => { if (e.target.closest('button,img,select,input') && !e.target.closest('#backTr,#calcBtn,#spotOut')) spot.fixed = null; };
$('view-spot').addEventListener('click', unfix, true);
$('view-spot').addEventListener('change', unfix, true);

function renderSim(r) {
  const box = $('simBox'); if (!box) return;
  const pc = (x) => `${Math.round(x * 1000) / 10}%`;
  box.outerHTML = `<h3 style="margin:14px 0 0;font-size:15px">最後まで進んだ場合（相手${r.nOpp}人、カードはランダム）</h3>
  <div class="eq"><div class="main"><b>${pc(r.share)}</b><small>ポットの取り分</small></div><div><b>${pc(r.hi)}</b><small>ハイを取る</small></div><div><b>${pc(r.lo)}</b><small>ローを取る</small></div><div><b>${pc(r.scoop)}</b><small>総取り</small></div></div>
  <p class="fine">ベットなしで7thまで配った${r.sims}回の結果。相手の手はランダムで、降りずに最後まで残るモデル（実戦より勝率は低め・高めに出ることがある）。引き分けは分け合った分で数えています。</p>`;
}

const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ spot: { ...spot } }));
const boot = (d) => { if (d?.spot) Object.assign(spot, d.spot); route(); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
void heurStrategy; void upHighThreat; void upLowThreat; void rankOf;
}
