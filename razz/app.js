import { makeRng, cardAsset, cardStr, shuffledDeck } from './src/cards.js';
import {
  newHand, legal, apply, RULES, tableStrategy, strategyForKey, sample, activeCount, fmtKey, handClass,
  cardsOf, upOf, owed, describe, lowRank, betSize, isUpIndex
} from './src/razz.js';
{
const N = 7;
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('razz:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('razz:' + k, JSON.stringify(v)); } catch {} }
};
const fmt = (x) => String(Math.round(x * 10) / 10);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let table = null;
async function loadTable() {
  if (table) return table;
  const r = await fetch('strategy/razz.json');
  table = await r.json();
  return table;
}

// ---------------------------------------------------------- theme-aware card images
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const imgSrc = (name) => `cards/${isDark() ? 'dark/' : ''}${name}`;
const cardImg = (c, cls = '', style = '') => `<img src="${imgSrc(cardAsset(c))}" alt="${cardStr(c)}" data-c="${c}" class="${cls}"${style ? ` style="${style}"` : ''} draggable="false">`;
const backImg = (cls = 'bk') => `<img src="${imgSrc('back.svg')}" alt="伏せたカード" class="${cls}" draggable="false">`;
// a stud hand in deal order: down cards on the baseline, up cards (the board) raised half a card
function studCards(cards, { newIdx = -1, all3 = false, click = false } = {}) {
  return cards.map((c, i) => `<span class="cd${isUpIndex(i) ? ' up' : ' down'}${i === newIdx || (all3 && i < 3) ? ' new' : ''}"${click ? ` data-i="${i}"` : ''}>${cardImg(c)}</span>`).join('');
}
const rerender = () => { if (view === 'play') renderPlay(); if (view === 'spot') renderSpot(); };
new MutationObserver(rerender).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerender);

// ---------------------------------------------------------- labels
const STREET = { 3: '3rdストリート', 4: '4thストリート', 5: '5thストリート', 6: '6thストリート', 7: '7thストリート' };
function actionLabel(st, a) {
  const sz = betSize(st.street);
  if (a === 'f') return 'フォールド';
  if (a === 'k') return 'チェック';
  if (a === 'c') return `コール ${owed(st)}`;
  if (a === 'b') return st.street === 3 ? `ブリングイン ${RULES.bringIn}` : `ベット ${sz}`;
  return st.street === 3 && st.bets === 0 ? `コンプリート ${sz}` : `レイズ ${(st.bets + 1) * sz}`;
}
const ACT_WORD = { f: 'フォールド', k: 'チェック', c: 'コール', b: 'ベット', r: 'レイズ' };
const logWord = (e) => (e.street === 3 && e.a === 'b' ? 'ブリングイン' : e.street === 3 && e.a === 'r' && e.amt === RULES.small ? 'コンプリート' : ACT_WORD[e.a]) + (e.amt ? ` ${e.amt}` : '');
const COLORS = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };
const TXT = { f: 'var(--ink)', k: '#fff', c: '#fff', b: 'var(--lime-ink)', r: 'var(--lime-ink)' };
const HAND_NAME = {
  M6: '6ロー以下', M7a: '7ロー（7-5以下）', M7b: '7-6ロー', M8a: '8ロー（8-5以下）', M8b: '8-6ロー', M8c: '8-7ロー',
  M9a: '9ロー（9-7以下）', M9b: '9-8ロー', MTa: '10ロー（10-7以下）', MTb: '10-8ロー以上', MJ: 'Jロー', MQ: 'Qロー以上', P: 'ペア入り（ロー不成立）', D0: '8以下の札なし'
};
const handName = (h) => HAND_NAME[h] || (h[0] === 'D' ? `8以下が${h[1]}枚（一番上 ${{ a: '5以下', b: '6', c: '7', d: '8' }[h[2]]}）` : h);

function recoHtml(items, chosen, ctx, labelOf) {
  const best = items.reduce((x, y) => (y.p > x.p ? y : x));
  const pc = (p) => Math.round(p * 100);
  return `<div class="ctx">${esc(ctx)}</div>
  <div class="top-pick"><span>おすすめ</span><b>${esc(labelOf(best.a))}</b><span>${pc(best.p)}%</span></div>
  <div class="stack">${items.filter((x) => x.p > 0.004).map((x) => `<i style="width:${x.p * 100}%;background:${COLORS[x.a]}"></i>`).join('')}</div>
  <div class="legend">${items.map((x) => `<div class="${x.a === chosen ? 'mine' : ''}"><span class="sw" style="background:${COLORS[x.a]}"></span><span>${esc(labelOf(x.a))}${x.a === chosen ? '<span class="you">あなた</span>' : ''}</span><span class="pc">${pc(x.p)}%</span></div>`).join('')}</div>`;
}
// compact answer panel for the fixed-height bottom area: one header line, then one row per action
function recoRows(st, strat, chosen) {
  return `<div class="rec">${strat.actions.map((x, k) => `<div class="rr${x === chosen ? ' me' : ''}${strat.probs[k] >= 0.005 ? ' use' : ''}"><span class="rl"><i style="background:${COLORS[x]}"></i>${esc(actionLabel(st, x))}</span><span class="rbar"><span style="width:${Math.round(strat.probs[k] * 100)}%;background:${COLORS[x]}"></span></span><b>${Math.round(strat.probs[k] * 100)}%</b></div>`).join('')}</div>`;
}
function stateReco(st, strat, chosen, ctx) {
  const items = strat.actions.map((a, i) => ({ a, p: strat.probs[i] }));
  return recoHtml(items, chosen, ctx, (a) => actionLabel(st, a));
}
function verdict(p) {
  const pc = Math.round(p * 100);
  if (p >= 0.25) return `<div class="verdict good">おすすめ通り（ソルバー ${pc}%）</div>`;
  if (p >= 0.05) return `<div class="verdict">たまに混ぜる手（ソルバー ${pc}%）</div>`;
  return `<div class="verdict bad">ソルバーはほぼ選ばない（${pc}%）</div>`;
}
const spotCtx = (st, p) => `${STREET[st.street]}・${handName(handClass(cardsOf(st, p)))}・相手${activeCount(st) - 1}人`;
const missNote = (s) => (s.missing ? '<div class="fine">この形は学習データが少ないので手書きのAIの答えです</div>' : s.near ? '<div class="fine">学習中に少なかった形なので、近い場面の答えです</div>' : '');

// ---------------------------------------------------------- routing
let view = 'home';
function route() {
  const h = location.hash.replace('#', '') || 'home';
  view = ['play', 'spot', 'trainer'].includes(h) ? h : 'home';
  for (const v of ['home', 'play', 'spot', 'trainer']) $('view-' + v).hidden = v !== view;
  $('back').hidden = view === 'home';
  document.body.classList.toggle('at-home', view === 'home');
  $('title').textContent = view === 'play' ? '対戦形式（7人卓）' : view === 'spot' ? '場面判断（7人卓）' : view === 'trainer' ? 'トレーナー' : 'Razz ソルバー';
  scrollTo(0, 0);
  if (view === 'home') renderHome();
  if (view === 'play') startPlay();
  if (view !== 'spot' && view !== 'trainer') solveFrom = false;
  if (view === 'spot') { $('backTr').hidden = !solveFrom; if (!solveFrom) spot.fixed = null; initSpot().then(() => { if (solvePending) { solvePending = false; $('spotOut').scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); }
  if (view === 'trainer') { if (solveFrom && tr && tr.st) { solveFrom = false; trResume(); } else initTrainer(); } else if (!(view === 'spot' && solveFrom)) trStop();
  document.body.classList.toggle('fullplay', view === 'play');
}
addEventListener('hashchange', route);
addEventListener('resize', () => { if (view === 'play') renderPlay(); if (view === 'trainer') trRender(); });
$('back').addEventListener('click', () => { location.hash = ''; });

// ---------------------------------------------------------- home
const statsGet = () => store.get('stats', { hands: 0, net: 0, dec: 0, good: 0 });
const bb = (x) => Math.round((x / RULES.big) * 10) / 10;
async function renderHome() {
  const s = statsGet();
  $('homeStats').innerHTML = `<div><b>${s.hands}</b><small>ハンド</small></div><div><b>${s.net >= 0 ? '+' : ''}${bb(s.net)}</b><small>収支（BB）</small></div><div><b>${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%</b><small>おすすめ通りの率</small></div>`;
  try {
    const t = await loadTable();
    $('genInfo').textContent = `AIとおすすめは7人卓の自己対戦で学習した第${t.gen}世代（${Math.round(t.iterations / 10000)}万回の学習）。収支の BB は大きいベット（20）1回分。`;
  } catch { $('genInfo').textContent = '学習データを読み込めませんでした。'; }
}

// ---------------------------------------------------------- settings
let showReco = store.get('showReco', false);
let slowAi = store.get('slowAi', false);
$('showReco').checked = showReco;
$('slowAi').checked = slowAi;
$('showReco').addEventListener('change', (e) => { showReco = e.target.checked; store.set('showReco', showReco); renderPlay(); });
$('slowAi').addEventListener('change', (e) => { slowAi = e.target.checked; store.set('slowAi', slowAi); });
const openSettings = (on) => { $('settingsBg').hidden = !on; if (on) $('settingsClose').focus(); };
$('settingsBtn').addEventListener('click', () => openSettings(true));
$('settingsClose').addEventListener('click', () => openSettings(false));
$('settingsBg').addEventListener('click', (e) => { if (e.target === $('settingsBg')) openSettings(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') { openSettings(false); $('histBg').hidden = true; } });

// ---------------------------------------------------------- play (7-max)
// Engine seats run clockwise from the dealer's left. On screen you sit at the bottom.
let play = null;
async function startPlay() {
  await loadTable();
  if (play) { renderPlay(); return; }
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  play = { rng: makeRng(seed), handNo: 0 };
  nextHand();
}
function nextHand() {
  play.handNo++;
  play.me = (play.rng() * N) | 0;
  play.st = newHand(play.rng, N, { deck: shuffledDeck(play.rng) });
  play.lastReco = null;
  play.undo = [];
  play.counted = false;
  play.logText = `${seatName(play.st.bringIn)}がブリングイン`;
  play.prevActive = null;
  play.prevStreet = 0;
  play.lastStreet = 0;
  play.foldStreet = 0;
  renderPlay();
  aiLoop();
}
const seatName = (q) => (q === play.me ? 'あなた' : `AI ${((q - play.me + N) % N)}`);
function aiLoop() {
  const st = play.st;
  if (st.done) { finishHand(); return; }
  if (st.toAct === play.me && st.active[play.me]) { renderPlay(); return; }
  const delay = (st.active[play.me] ? 400 : 180) * (slowAi ? 2 : 1) + (play.dealing ? 380 : 0);
  play.dealing = false;
  setTimeout(() => {
    if (play.st !== st) return;
    const strat = tableStrategy(table, st);
    const a = strat.actions[sample(strat.probs, play.rng)];
    play.logText = `${seatName(st.toAct)}: ${actionLabel(st, a)}`;
    play.st = apply(st, a, { log: true });
    renderPlay();
    aiLoop();
  }, delay);
}
const gradeOf = (p) => (p >= 0.25 ? 'ok' : p >= 0.05 ? 'mix' : 'ng');
function myAct(a) {
  const st = play.st;
  if (st.done || st.toAct !== play.me) return;
  const strat = tableStrategy(table, st);
  const i = strat.actions.indexOf(a);
  const p = i >= 0 ? strat.probs[i] : 0;
  play.undo.push({ st, logText: play.logText, lastReco: play.lastReco, good: p >= 0.25, foldStreet: play.foldStreet });
  const grade = gradeOf(p);
  const head = { ok: 'おすすめ通り', mix: 'たまに混ぜる手', ng: 'ソルバーはほぼ選ばない' }[grade];
  const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  play.lastReco = {
    html: `<div class="fbc"><h3><span class="${grade}">${head}</span><small>${esc(STREET[st.street].replace('ストリート', ''))}・${esc(handName(handClass(cardsOf(st, play.me))))}</small><button class="undo" data-act="undo">やり直す</button></h3>${recoRows(st, strat, a)}${missNote(strat)}</div>`,
    line: `<span class="${grade}">${head}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${grade === 'ok' ? '' : `、おすすめは${esc(actionLabel(st, best))}`}）`
  };
  const s = statsGet(); s.dec++; if (p >= 0.25) s.good++; store.set('stats', s);
  play.logText = `あなた: ${actionLabel(st, a)}`;
  play.st = apply(st, a, { log: true });
  if (a === 'f') play.foldStreet = st.street;
  if (a === 'f' && !play.st.done) {
    const net = -play.st.invested[play.me];
    play.counted = true; play.countedNet = net;
    const s2 = statsGet(); s2.hands++; s2.net += net; store.set('stats', s2);
  }
  renderPlay();
  aiLoop();
}
function undoLast() {
  const u = play.undo.pop();
  if (!u) return;
  const s = statsGet();
  s.dec--; if (u.good) s.good--;
  if (play.counted) { s.hands--; s.net -= play.countedNet; play.counted = false; }
  store.set('stats', s);
  play.st = u.st; play.logText = 'ひとつ前の判断に戻しました'; play.lastReco = u.lastReco; play.foldStreet = u.foldStreet;
  play.prevStreet = u.st.street; play.prevActive = null;
  renderPlay();
  aiLoop();
}
const winText = (st, me, name) => {
  const ws = st.result.winners, r = Math.round(st.result.net[me] * 10) / 10;
  return ws.includes(me) ? `あなたの勝ち（${r >= 0 ? '+' : ''}${r}）` : `${ws.map(name).join('・')}の勝ち（あなた ${r}）`;
};
function finishHand() {
  const st = play.st;
  if (!play.counted) {
    play.counted = true;
    const net = st.result.net[play.me];
    play.countedNet = net;
    const s = statsGet(); s.hands++; s.net += net; store.set('stats', s);
  }
  play.logText = winText(st, play.me, seatName);
  renderPlay();
}
function historyHtml(st, name) {
  const groups = [];
  let cur = null;
  st.log.forEach((e) => {
    const label = STREET[e.street];
    if (!cur || cur.label !== label) { cur = { label, items: [] }; groups.push(cur); }
    cur.items.push(`${name(e.p)} ${logWord(e)}`);
  });
  return groups.length ? `<ol>${groups.map((g) => `<li><b>${g.label}</b>：${g.items.join(' → ')}</li>`).join('')}</ol>` : '<p class="fine">まだアクションはありません</p>';
}

// ---------------------------------------------------------- the table (same layout as the Stud Hi-Lo page)
// Seats sit evenly on a stadium track that follows the table (wide on computers, upright on phones).
// Start at the bottom centre (you) and go clockwise.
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
// an opponent's cards in deal order: down cards as small backs, up cards (the board) face up
function boardHtml(st, q, street, cls = '', all = false) {
  const cs = cardsOf(st, q, all ? 7 : street);
  // at showdown the down cards turn face up in the lower row; the up cards stay raised as in play
  if (all) return `<div class="board ${cls}">${cs.map((c, i) => cardImg(c, isUpIndex(i) ? 'up' : 'dn')).join('')}</div>`;
  return `<div class="board ${cls}">${cs.map((c, i) => (!isUpIndex(i) ? backImg() : cardImg(c))).join('')}</div>`;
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
// Keep every seat on the screen and clear of the others (7th street and showdown are the widest):
// a seat that runs past the screen edge or into another seat gets smaller cards, step by step.
function fitSeats(root) {
  const vw = document.documentElement.clientWidth || innerWidth;
  const seats = [...root.querySelectorAll('.s7')].filter((s) => s.querySelector('.board:not(.muck)'));
  // a seat's real extent: its cards, showdown tag and plate (a card row can overflow its own box)
  const rectOf = (s) => {
    const rs = [...s.querySelectorAll('.board img, .sd-tag, .pl7')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
    if (!rs.length) return null;
    return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) };
  };
  const shrink = (s) => {
    const b = s.querySelector('.board'), img = b.querySelector('img:not(.bk)');
    const c = img ? img.getBoundingClientRect().width : 0;
    if (!c || c <= 17) return false;
    b.style.setProperty('--cw', `${c - 1}px`);
    return true;
  };
  const over = (a, b) => a.left < b.right + 2 && a.right > b.left - 2 && a.top < b.bottom + 2 && a.bottom > b.top - 2;
  for (let k = 0; k < 40; k++) {
    const rs = seats.map(rectOf);
    let moved = false;
    seats.forEach((s, i) => {
      const r = rs[i];
      if (!r) return;
      const out = r.left < 2 || r.right > vw - 2;
      const hit = rs.some((o, j) => j !== i && o && over(r, o));
      if ((out || hit) && shrink(s)) moved = true;
    });
    if (!moved) break;
  }
}
// Draws the table (seats, plates, bets, pot, log) and my own cards.
// P = { st, me, name, acting, prevActive, prevStreet, lastStreet, logText, foldStreet }, E = element ids.
const PLAY_EL = { felt: 'felt', seats: 'seats', street: 'streetLabel', pot: 'potLabel', log: 'actLog', hand: 'myHand' };
const TR_EL = { felt: 'trFelt', seats: 'trSeats', street: 'trStreet', pot: 'trPot', log: 'trLog', hand: 'trHand' };
function renderTable(P, E) {
  const st = P.st, me = P.me, name = P.name;
  const felt = $(E.felt);
  const reveal = st.done && st.result.showdown;
  const showBets = !st.done;
  const prev = P.prevActive || st.active;
  const justFolded = (q) => prev[q] && !st.active[q];
  const acting = P.acting ?? (st.done ? -1 : st.toAct);
  const foldStreet = P.lastStreet || st.street; // a seat that just folded holds the cards it had then
  let html = '';
  for (let j = 0; j < N; j++) {
    const q = (me + j) % N;
    const { x, y } = seatXY(j, 1, felt);
    const cls = ['s7', q === me ? 'me' : '', st.active[q] ? '' : justFolded(q) ? 'fold folding' : 'fold', acting === q ? 'acting' : '', reveal && st.active[q] && q !== me ? 'revealed' : ''].join(' ');
    let cards = '';
    if (q !== me) {
      if (reveal && st.active[q]) {
        const d = describe(cardsOf(st, q, 7)), k = d.indexOf('（');
        const main = k < 0 ? d : d.slice(0, k), sub = k < 0 ? '' : d.slice(k + 1, -1);
        const win = st.result.winners.includes(q);
        const tag = `<div class="sd-tag${win ? ' win' : ''}">${win ? '<i>勝ち</i>' : ''}<b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div>`;
        cards = y > 70 ? `${tag}${boardHtml(st, q, 7, 'shown', true)}` : `${boardHtml(st, q, 7, 'shown', true)}${tag}`;
      } else if (st.active[q] || justFolded(q)) {
        const jf = justFolded(q);
        cards = boardHtml(st, q, jf ? foldStreet : st.street, jf ? 'muck' : '');
        if (jf) cards = cards.replace('class="board muck"', `class="board muck" style="--dx:${(50 - x) * 3}%;--dy:${(50 - y) * 4}%"`);
      }
    }
    const tag = q === st.bringIn && st.street === 3 && !st.done ? '<span class="tag">BI</span>' : '';
    // the name plate sits on the table, just inside the rail in front of the seat, with that seat's bet
    const tall = felt.classList.contains('tall');
    const betAmt = showBets && st.contrib[q] > 0 ? fmt(st.contrib[q]) : '';
    const act = acting === q ? ' acting' : '';
    // upright table (phones), side seats: the seat hugs the screen edge and its name plate rides
    // beside the cards on the table side, so more cards push the plate further in and never cover it
    const side = tall && q !== me && y > 25 ? (x < 38 ? 'al' : x > 62 ? 'ar' : '') : '';
    if (side) {
      const pc = `<div class="pcol"><div class="pl7 in${act}${st.active[q] ? '' : ' fold'}">${tag}<b>${name(q)}</b></div>${betAmt ? `<span class="bet7"><span class="chip-dot"></span>${betAmt}</span>` : ''}</div>`;
      // from 5th street the up cards overlap more so the row stays narrow
      const nUp = Math.min(st.street, 6) - 2;
      const col = `<div class="bcol${nUp >= 4 ? ' tighter' : nUp >= 3 ? ' tight' : ''}">${cards}</div>`;
      html += `<div class="${cls} ${side}" style="top:${y}%;${side === 'al' ? 'left:auto;right:59%' : 'left:59%;right:auto'}">${side === 'al' ? col + pc : pc + col}</div>`;
    } else {
      const p = seatXY(j, tall ? 0.66 : 0.74, felt);
      const bet = betAmt ? `<span class="bet"><span class="chip-dot"></span>${betAmt}</span>` : '';
      const pcls = ['pl7', q === me ? 'me' : '', st.active[q] ? '' : 'fold'].join(' ') + act;
      html += `<div class="${pcls}" style="left:${p.x}%;top:${p.y}%">${tag}<b>${name(q)}</b>${bet}</div>`;
      if (q !== me) html += `<div class="${cls}" style="left:${x}%;top:${y}%">${cards}</div>`;
    }
  }
  $(E.seats).innerHTML = html;
  fitSeats($(E.seats));
  nudgePlates($(E.seats));
  P.prevActive = st.active.slice();
  P.lastStreet = st.street;
  // my cards: in deal order, the newest card pops in
  const dealt = P.prevStreet !== st.street;
  if (dealt && P.prevStreet) P.dealing = true;
  P.prevStreet = st.street;
  const mine = cardsOf(st, me, !st.active[me] ? P.foldStreet || st.street : reveal ? 7 : st.street);
  $(E.hand).innerHTML = studCards(mine, { newIdx: dealt ? mine.length - 1 : -1, all3: dealt && mine.length === 3 });
  $(E.street).textContent = st.done ? 'ハンド終了' : STREET[st.street];
  $(E.pot).textContent = `ポット ${fmt(st.invested.reduce((a, b) => a + b, 0))}`;
  $(E.log).innerHTML = P.logText ? `<b>${esc(P.logText)}</b>` : '';
  return { reveal, mine };
}
// my result at showdown, under the evaluation
const myResult = (st, me) => (st.done && st.result.showdown && st.active[me] ? `<div class="result-line"><span class="${st.result.winners.includes(me) ? 'win' : ''}">${esc(describe(cardsOf(st, me, 7)))}</span></div>` : '');
function renderPlay() {
  if (!play || view !== 'play') return;
  const st = play.st, me = play.me;
  play.name = seatName; play.acting = undefined;
  renderTable(play, PLAY_EL);
  $('histList').innerHTML = historyHtml(st, seatName);
  const s = statsGet();
  $('playStats').innerHTML = `${s.hands}ハンド　収支 ${s.net >= 0 ? '+' : ''}${bb(s.net)}BB　おすすめ通り ${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%`;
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
      reco = `<div class="fbc"><h3><span>おすすめ</span><small>${esc(spotCtx(st, me))}</small></h3>${recoRows(st, strat, null)}${missNote(strat)}</div>`;
    }
    bot = `${!showReco && play.lastReco?.line ? `<div class="fbline">${play.lastReco.line}</div>` : ''}<div class="tfb">${reco}</div><div class="tacts">${legal(st).map((a) => `<button data-act="${a}" style="background:${COLORS[a]};color:${TXT[a]}">${esc(actionLabel(st, a))}</button>`).join('')}</div>`;
  }
  $('playBot').innerHTML = bot;
}
$('playBot').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'next') nextHand(); else if (a === 'undo') undoLast(); else myAct(a);
});
const openHist = (on) => { $('histBg').hidden = !on; if (on) $('histClose').focus(); };
$('histBtn').addEventListener('click', () => openHist(true));
$('histClose').addEventListener('click', () => openHist(false));
$('histBg').addEventListener('click', (e) => { if (e.target === $('histBg')) openHist(false); });

// ---------------------------------------------------------- trainer
// A settings screen, then a full-screen hand. The other six seats play the solver's mix; your
// decisions are asked only where the solver mixes or does something other than fold/check
// (always-fold and always-check spots are played for you by the solver's answer).
const TRS = store.get('trainer', { n: 0, ok: 0, street: 'all' });
const trSave = () => store.set('trainer', TRS);
let tr = null;
const trStreetOk = (st) => TRS.street === 'all' || +TRS.street === st.street;
function trIsQuiz(st, strat) {
  if (!trStreetOk(st)) return false;
  const top = Math.max(...strat.probs);
  const a = strat.actions[strat.probs.indexOf(top)];
  return !(top >= 0.97 && (a === 'f' || a === 'k'));
}
// play the hand forward until my next question or the end of the hand
function trSim(st) {
  const q = [];
  for (let guard = 0; guard < 200 && !st.done; guard++) {
    const p = st.toAct;
    const strat = tableStrategy(table, st);
    if (p === tr.me && trIsQuiz(st, strat)) return { q, st, strat };
    const a = strat.actions[sample(strat.probs, tr.rng)];
    const label = actionLabel(st, a);
    st = apply(st, a, { log: true });
    q.push({ p, a, label, auto: p === tr.me, after: st });
  }
  return { q, st, strat: null };
}
const trName = (q) => (q === tr.me ? 'あなた' : `AI ${((q - tr.me + N) % N)}`);
function trStop() {
  if (tr) { tr.anim++; tr.busy = false; }
  document.body.classList.remove('training');
}
async function initTrainer() { await loadTable(); trShowSet(); }
function trShowSet() {
  trStop();
  $('trSet').hidden = false; $('trPlay').hidden = true;
  trRender();
}
function trShowPlay() {
  document.body.classList.add('training');
  $('trSet').hidden = true; $('trPlay').hidden = false;
  scrollTo(0, 0);
  if (!tr) tr = { rng: makeRng((Date.now() ^ (Math.random() * 1e9)) >>> 0), anim: 0 };
  trDeal();
}
function trDeal() {
  tr.anim++;
  for (let tries = 0; tries < 200; tries++) {
    const st0 = newHand(tr.rng, N, { deck: shuffledDeck(tr.rng) });
    tr.me = (tr.rng() * N) | 0;
    const r = trSim(st0);
    if (!r.strat) continue; // no question for me in this hand: deal again
    Object.assign(tr, { st: st0, prevStreet: 0, lastStreet: 0, prevActive: null, acting: -1, quiz: null, fb: '', prevLine: '', done: false, ask: null, logText: `${trName(st0.bringIn)}がブリングイン`, foldStreet: 0 });
    trPlayQ(r.q, () => trAsk(r));
    return;
  }
  Object.assign(tr, { st: newHand(tr.rng, N), quiz: null, done: true, logText: '出題できる場面が見つかりませんでした。ストリートを変えてください。' });
  trRender();
}
function trAsk(r) { tr.quiz = r; tr.acting = tr.me; }
// show the queued actions one at a time: the seat lights up, then its action and chips appear
function trPlayQ(q, then) {
  const tok = ++tr.anim;
  tr.busy = true;
  const slow = slowAi ? 1.8 : 1;
  const step = () => {
    if (tok !== tr.anim) return;
    if (!q.length) { tr.busy = false; tr.acting = -1; then(); trRender(); return; }
    const x = q.shift();
    // once I'm out, the rest of the hand goes by without waiting
    const fast = !tr.st.active[tr.me];
    tr.acting = x.p;
    if (!fast) trRender();
    setTimeout(() => {
      if (tok !== tr.anim) return;
      const newStreet = x.after.street !== tr.st.street;
      tr.st = x.after;
      tr.logText = `${trName(x.p)}${x.auto ? '（自動）' : ''}: ${x.label}`;
      if (!fast) trRender();
      setTimeout(step, fast ? 0 : (newStreet ? 650 : 300) * slow);
    }, fast ? 0 : 380 * slow);
  };
  step();
}
function trAnswer(a) {
  const r = tr.quiz;
  if (!r || tr.busy) return;
  const st = r.st, strat = r.strat;
  const i = strat.actions.indexOf(a);
  const p = i >= 0 ? strat.probs[i] : 0;
  const grade = p >= 0.9 ? 'ok' : p >= 0.1 ? 'mix' : 'ng';
  const head = { ok: '正解', mix: '正解（混ぜて使う手）', ng: '不正解' }[grade];
  TRS.n++; if (p >= 0.1) TRS.ok++; trSave();
  tr.ask = strat.key ? { key: strat.key, L: strat.actions.slice(), street: st.street, hand: cardsOf(st, tr.me) } : null;
  const best = strat.actions[strat.probs.indexOf(Math.max(...strat.probs))];
  tr.fb = `<div class="fbc"><h3><span class="${grade}">${head}</span><small>${esc(STREET[st.street].replace('ストリート', ''))}・${esc(handName(handClass(cardsOf(st, tr.me))))}</small></h3>${recoRows(st, strat, a)}${missNote(strat)}</div>`;
  tr.prevLine = `<span class="${grade}">${head}</span>：${esc(actionLabel(st, a))}（ソルバー ${Math.round(p * 100)}%${grade === 'ok' ? '' : `、一番多いのは${esc(actionLabel(st, best))}`}）`;
  if (a === 'f') tr.foldStreet = st.street;
  const label = actionLabel(st, a);
  const after = apply(st, a, { log: true });
  tr.quiz = null;
  tr.st = after;
  tr.logText = `あなた: ${label}`;
  tr.acting = -1;
  trRender();
  const nx = trSim(after);
  trPlayQ(nx.q, () => {
    if (nx.strat) trAsk(nx);
    else trFinish();
  });
}
function trFinish() {
  const st = tr.st;
  tr.done = true; tr.acting = -1;
  if (st.done) tr.logText = winText(st, tr.me, trName);
}
function trRender() {
  $('trStreets').innerHTML = [['all', 'すべて'], ['3', '3rd'], ['4', '4th'], ['5', '5th'], ['6', '6th'], ['7', '7th']].map(([v, l]) => `<button data-v="${v}" class="${TRS.street === v ? 'on' : ''}">${l}</button>`).join('');
  const rate = TRS.n ? Math.round((TRS.ok / TRS.n) * 100) : 0;
  $('trStats').innerHTML = `<span>合計 <b>${TRS.n}</b>問</span><span>正解 <b>${TRS.ok}</b>問</span><span>正解率 <b>${rate}%</b></span>`;
  $('trScore').textContent = TRS.n ? `${TRS.n}問・正解 ${rate}%` : 'まだ0問';
  if (!tr || !tr.st || $('trPlay').hidden) return;
  const st = tr.st, me = tr.me;
  tr.name = trName;
  tr.acting = tr.done ? -1 : tr.acting;
  renderTable(tr, TR_EL);
  $('trInfo').innerHTML = st.done ? 'ハンド終了' : `<b>${STREET[st.street]}</b>　相手${activeCount(st) - (st.active[me] ? 1 : 0)}人`;
  const q = tr.quiz;
  let bot = '';
  if (q && !tr.busy) {
    bot = `${tr.prevLine ? `<div class="fbline">${tr.prevLine}${(tr.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div>` : ''}<div class="tacts">${q.strat.actions.map((a) => `<button data-a="${a}" style="background:${COLORS[a]};color:${TXT[a]}">${esc(actionLabel(q.st, a))}</button>`).join('')}</div>`;
  } else if (tr.done && !tr.busy) {
    bot = `<div class="tfb">${tr.fb || ''}${myResult(st, me)}${(tr.ask ? '<button class="ghost tr-solve" data-a="solve">ソルバーで見る</button>' : '')}</div><button class="primary" data-a="next">${st.done ? '次のハンド' : '次のハンドへ'}</button>`;
  } else {
    bot = `<div class="tfb">${tr.fb || `<p class="fine">${esc(st.active[me] ? 'ほかの人の番です' : '')}</p>`}</div>`;
  }
  $('trBot').innerHTML = bot;
}
$('trStreets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { TRS.street = b.dataset.v; trSave(); trRender(); } });
$('trStart').addEventListener('click', trShowPlay);
$('trReset').addEventListener('click', () => { TRS.n = 0; TRS.ok = 0; trSave(); trRender(); });
$('trBack').addEventListener('click', trShowSet);
$('trBot').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  if (b.dataset.a === 'solve') { if (tr?.ask) trOpenSolve(tr.ask); return; }
  if (b.dataset.a === 'next') trDeal(); else trAnswer(b.dataset.a);
});

// ---------------------------------------------------------- spot
const spot = store.get('spot', { street: 3, hand: [], bi: 0, low: 0, opb: 'b', rel: '<', opp: 3, after: 2, ag: 'n', bets: 0, owe: 'i', call: 0 });
async function initSpot() { await loadTable(); renderSpot(); }
const segOn = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === String(v)); };
const spotLegal = () => {
  if (spot.street === 3 && spot.bi && spot.bets === 0 && spot.owe === 0) return ['b', 'r'];
  if (spot.owe !== 0) return spot.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c'];
  return spot.bets < RULES.cap ? ['k', 'b'] : ['k'];
};
function fixRound() {
  // keep the betting form consistent: on 3rd street "0 bets" means only the bring-in is in
  const s3 = spot.street === 3;
  if (!s3 && spot.owe === 'i') spot.owe = spot.bets ? 1 : 0;
  if (s3 && spot.bets === 0) spot.owe = spot.bi ? 0 : 'i';
  if (s3 && spot.bets > 0 && spot.owe === 'i') spot.owe = 1;
  if (!s3 && spot.bets === 0) spot.owe = 0;
}
function renderSpot() {
  if (view !== 'spot') return;
  fixRound();
  segOn('streetSeg', spot.street); segOn('biSeg', spot.bi); segOn('lowSeg', spot.low); segOn('opbSeg', spot.opb); segOn('relSeg', spot.rel);
  const s3 = spot.street === 3;
  // 3rd street tells apart up to 3 opponents / 3 players behind, later streets 1-2 and none-some
  if (!s3) { spot.opp = Math.min(spot.opp, 2); spot.after = Math.min(spot.after, 1); }
  $('oppSeg').innerHTML = (s3 ? [[1, '1人'], [2, '2人'], [3, '3人以上']] : [[1, '1人'], [2, '2人以上']]).map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
  $('afterSeg').innerHTML = (s3 ? [[0, 'いない（最後）'], [1, '1人'], [2, '2人'], [3, '3人以上']] : [[0, 'いない（最後）'], [1, 'いる']]).map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('');
  segOn('oppSeg', spot.opp); segOn('afterSeg', spot.after); segOn('agSeg', spot.ag);
  $('biField').hidden = !s3; $('lowField').hidden = !s3;
  $('opbField').hidden = s3; $('relField').hidden = s3; $('agField').hidden = s3;
  const sz = betSize(spot.street);
  $('betsSel').innerHTML = [0, 1, 2, 3].map((b) => `<option value="${b}"${b === Math.min(spot.bets, 3) ? ' selected' : ''}>${b === 0 ? (s3 ? 'ブリングインだけ' : 'まだなし') : b === 3 ? `3以上（${3 * sz}〜）` : `${b}（${b * sz}）`}</option>`).join('');
  const oweOpts = s3 && spot.bets === 0 ? (spot.bi ? [[0, 'なし（これからブリングイン）']] : [['i', `ブリングイン分（${RULES.bringIn}）`]]) : spot.bets === 0 ? [[0, 'なし']] : [[0, 'なし（自分が最後に攻めた）'], [1, `1ベット分（${sz}）`], [2, '2ベット分以上']];
  $('oweSel').innerHTML = oweOpts.map(([v, l]) => `<option value="${v}"${String(v) === String(spot.owe) ? ' selected' : ''}>${l}</option>`).join('');
  $('callSel').value = String(spot.call);
  // hand
  const n = spot.street;
  $('handCount').textContent = `${spot.hand.length} / ${n}枚（1・2枚目と7枚目は伏せ）`;
  $('spotHand').innerHTML = spot.hand.length ? studCards(spot.hand, { click: true }) : '<span class="fine">下の一覧から順にタップ</span>';
  let pk = '';
  for (let s = 0; s < 4; s++) for (const r of [12, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) { const c = (r << 2) | s; pk += cardImg(c, spot.hand.includes(c) ? 'sel' : ''); }
  $('picker').innerHTML = pk;
  store.set('spot', spot);
  calcSpot();
}
function calcSpot() {
  const out = $('spotOut');
  if (spot.hand.length !== spot.street) { out.hidden = true; return; }
  const hand = handClass(spot.hand);
  const k = { street: spot.street, hand, opp: spot.opp, after: spot.after, ag: spot.ag, pb: 0, bets: spot.bets, owe: spot.owe, callers: spot.call };
  if (spot.street === 3) {
    const r = lowRank(spot.hand[2]);
    Object.assign(k, { bi: !!spot.bi, door: r <= 5 ? 'L' : r <= 8 ? 'M' : 'H', lowAfter: spot.low });
  } else Object.assign(k, { rel: spot.rel, opB: spot.opb });
  const L = spot.fixed ? spot.fixed.L : spotLegal();
  const key = spot.fixed ? spot.fixed.key : fmtKey(k);
  const strat = strategyForKey(table, key, L);
  const sz = betSize(spot.street);
  const labelOf = (a) => ({ f: 'フォールド', k: 'チェック', c: 'コール', b: spot.street === 3 ? `ブリングイン ${RULES.bringIn}` : `ベット ${sz}`, r: spot.street === 3 && spot.bets === 0 ? `コンプリート ${sz}` : `レイズ ${(spot.bets + 1) * sz}` }[a]);
  out.hidden = false;
  if (!strat) { out.innerHTML = '<p>この場面は学習データにありません。ほかの条件を少し変えてみてください。</p>'; return; }
  const items = strat.actions.map((a, i) => ({ a, p: strat.probs[i] }));
  out.innerHTML = recoHtml(items, null, `${STREET[spot.street]}・${handName(hand)}${spot.street >= 5 && hand[0] === 'M' ? '' : ''}`, labelOf) + missNote(strat);
}
// ---------------------------------------------------------- トレーナーの場面をソルバーで開く
// トレーナーで答えた場面の手札と状況を「場面判断」にそのまま入れて計算する。
// 学習データのキーもそのまま渡すので、トレーナーと同じ答えが出る（フォームを触ると通常の計算に戻る）。
let solveFrom = false, solvePending = false;
function trOpenSolve(sv) {
  const f = sv.key.split('|'), s = +f[0], bt = f[f.length - 1];
  spot.street = s; spot.hand = sv.hand.slice(0, s);
  spot.opp = +f[3][0]; spot.after = +f[3][1];
  spot.bets = bt[0] === 'C' ? 3 : +bt[0]; spot.owe = bt[1] === 'i' ? 'i' : +bt[1]; spot.call = +bt[2];
  if (s === 3) { spot.bi = f[2][0] === 'B' ? 1 : 0; spot.low = +f[2][2]; }
  else { spot.rel = f[2][0]; spot.opb = f[2][1]; spot.ag = f[4]; }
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

const segHandler = (id, field, num = true) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { spot[field] = num ? +b.dataset.v : b.dataset.v; renderSpot(); } });
segHandler('biSeg', 'bi'); segHandler('lowSeg', 'low'); segHandler('opbSeg', 'opb', false); segHandler('relSeg', 'rel', false);
segHandler('oppSeg', 'opp'); segHandler('afterSeg', 'after'); segHandler('agSeg', 'ag', false);
$('streetSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  spot.street = +b.dataset.v;
  if (spot.hand.length > spot.street) spot.hand = spot.hand.slice(0, spot.street);
  renderSpot();
});
$('betsSel').addEventListener('change', (e) => { spot.bets = +e.target.value; renderSpot(); });
$('oweSel').addEventListener('change', (e) => { const v = e.target.value; spot.owe = v === 'i' ? 'i' : +v; renderSpot(); });
$('callSel').addEventListener('change', (e) => { spot.call = +e.target.value; renderSpot(); });
$('picker').addEventListener('click', (e) => {
  const img = e.target.closest('img'); if (!img) return;
  const c = +img.dataset.c;
  const i = spot.hand.indexOf(c);
  if (i >= 0) spot.hand.splice(i, 1);
  else if (spot.hand.length < spot.street) spot.hand.push(c);
  renderSpot();
});
$('spotHand').addEventListener('click', (e) => {
  const w = e.target.closest('.cd'); if (!w) return;
  spot.hand.splice(+w.dataset.i, 1);
  renderSpot();
});

route();
}
