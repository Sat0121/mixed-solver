import { makeRng, cardAsset, cardStr } from './src/cards.js';
import { newHand, legal, apply, POS, RULES, tableStrategy, strategyForKey, sample, activeCount, potOf, actionAmount, bucketOf, bucketLabel, DRAW_OPTIONS, HAND } from './src/game.js';
import { plan, preBucket, postBucket, describe } from './src/archie.js';
import { startIntro } from './anim.js?v=20261222k';
{
const N = 6;
const NAMES = POS;
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('sca:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sca:' + k, JSON.stringify(v)); } catch {} }
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (x) => String(Math.round(x * 10) / 10);

let table = null;
async function loadTable() {
  if (table) return table;
  const r = await fetch('strategy/sca50.json');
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
const backImg = () => `<img src="${imgSrc('back.svg')}" alt="伏せたカード" draggable="false">`;
const rerender = () => { if (view === 'play') renderPlay(); if (view === 'spot') renderSpotHand(); };
new MutationObserver(rerender).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', rerender);

// ---------------------------------------------------------- labels
const phaseName = (st) => (st.phase === 'draw' ? 'ドロー' : st.street === 0 ? 'ドロー前' : 'ドロー後');
const drawWord = (k) => (k === 0 ? 'パット' : `${k}枚`);
function actionLabel(st, a) {
  if (st.phase === 'draw') return a === 0 ? 'パット' : `${a}枚交換`;
  const amt = fmt(actionAmount(st, a));
  return {
    f: 'フォールド', k: 'チェック', c: `コール ${amt}`,
    h: `ベット ${amt}（½）`, p: `ベット ${amt}（ポット）`,
    r: `レイズ ${amt}`, a: `オールイン ${amt}`
  }[a] || a;
}
const ACT_NAME = { f: 'フォールド', k: 'チェック', c: 'コール', h: 'ベット（ポットの半分）', p: 'ベット（ポット）', r: 'レイズ', a: 'オールイン' };
const COLORS = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', h: 'var(--lime)', p: 'var(--a-g2)', r: 'var(--a-g2)', a: 'var(--a-g4)' };
const drawColor = (k) => ['var(--a-pass)', 'var(--lime)', 'var(--a-g2)', 'var(--a-g3)', 'var(--a-g4)'][k] || 'var(--a-g4)';
const colorOf = (a) => (typeof a === 'number' ? drawColor(a) : COLORS[a]);

// One stacked bar plus a legend: the solver's mix, the top choice in large type, and which one you picked.
function recoHtml(items, chosen, ctx, labelOf, discardOf) {
  const best = items.reduce((x, y) => (y.p > x.p ? y : x));
  const pc = (p) => Math.round(p * 100);
  return `<div class="ctx">${esc(ctx)}</div>
  <div class="top-pick"><span>おすすめ</span><b>${esc(labelOf(best.a))}</b><span>${pc(best.p)}%</span></div>
  <div class="stack">${items.filter((x) => x.p > 0.004).map((x) => `<i style="width:${x.p * 100}%;background:${colorOf(x.a)}"></i>`).join('')}</div>
  <div class="legend">${items.map((x) => `<div class="${x.a === chosen ? 'mine' : ''}"><span class="sw" style="background:${colorOf(x.a)}"></span><span>${esc(labelOf(x.a))}${discardOf(x.a)}${x.a === chosen ? '<span class="you">あなた</span>' : ''}</span><span class="pc">${pc(x.p)}%</span></div>`).join('')}</div>`;
}
const discardHtml = (hand) => (k) => {
  if (typeof k !== 'number' || k === 0) return '';
  const keep = plan(hand)[k].keep;
  return ` <span class="mini">${hand.filter((c) => !keep.includes(c)).map((c) => cardImg(c)).join('')}</span>`;
};
function stateReco(st, strat, chosen, ctx) {
  const items = strat.actions.map((a, i) => ({ a, p: strat.probs[i] }));
  return recoHtml(items, chosen, ctx, (a) => actionLabel(st, a), st.phase === 'draw' ? discardHtml(st.hands[st.toAct]) : () => '');
}
function verdict(p) {
  const pc = Math.round(p * 100);
  if (p >= 0.25) return `<div class="verdict good">おすすめ通り（ソルバー ${pc}%）</div>`;
  if (p >= 0.05) return `<div class="verdict">たまに混ぜる手（ソルバー ${pc}%）</div>`;
  return `<div class="verdict bad">ソルバーはほぼ選ばない（${pc}%）</div>`;
}
const spotCtx = (st, p) => `${NAMES[p]}・${phaseName(st)}・相手${activeCount(st) - 1}人・${bucketLabel(bucketOf(st, p).split('/')[0])}`;

// ---------------------------------------------------------- routing (each view is its own screen)
let view = 'home';
function route() {
  const h = location.hash.replace('#', '') || 'home';
  view = ['play', 'spot'].includes(h) ? h : 'home';
  for (const v of ['home', 'play', 'spot']) $('view-' + v).hidden = v !== view;
  $('back').hidden = view === 'home';
  document.body.classList.toggle('at-home', view === 'home');
  $('title').textContent = view === 'play' ? '対戦形式' : view === 'spot' ? '場面判断' : '6 Card Archie';
  scrollTo(0, 0);
  if (view === 'home') renderHome();
  if (view === 'play') startPlay();
  if (view === 'spot') { initSpot(); $('backPlay').hidden = !(play && solveFrom); if (solvePending) { solvePending = false; $('calcBtn').click(); setTimeout(() => $('spotOut').scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); } }
  if (view !== 'spot') solveFrom = false;
}
addEventListener('hashchange', route);
$('back').addEventListener('click', () => { location.hash = ''; });

// ---------------------------------------------------------- home
function stats() { return store.get('stats', { hands: 0, net: 0, dec: 0, good: 0 }); }
async function renderHome() {
  startIntro($('intro'));
  const s = stats();
  $('homeStats').innerHTML = `<div><b>${s.hands}</b><small>ハンド</small></div><div><b>${s.net >= 0 ? '+' : ''}${fmt(s.net)}</b><small>収支（BB）</small></div><div><b>${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%</b><small>おすすめ通り</small></div>`;
  try {
    const t = await loadTable();
    $('genInfo').textContent = `自己対戦で学習した第${t.gen}世代（${Math.round(t.iterations / 10000)}万回）`;
  } catch { $('genInfo').textContent = '学習データを読み込めませんでした。'; }
}

// ---------------------------------------------------------- play (6-max)
// Engine seats are positions (0 = SB ... 5 = BTN). On screen you sit at the bottom and the
// others follow clockwise; the button moves one seat each hand. Stacks reset to 50 BB each hand.
let play = null;
let showReco = store.get('showReco', false);
$('showReco').checked = showReco;
$('showReco').addEventListener('change', (e) => { showReco = e.target.checked; store.set('showReco', showReco); if (play) renderPlay(); });
const openSettings = (on) => { $('settingsBg').hidden = !on; if (on) $('settingsClose').focus(); };
$('settingsBtn').addEventListener('click', () => openSettings(true));
$('settingsClose').addEventListener('click', () => openSettings(false));
$('settingsBg').addEventListener('click', (e) => { if (e.target === $('settingsBg')) openSettings(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') openSettings(false); });

async function startPlay() {
  await loadTable();
  if (play) { renderPlay(); return; }
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  play = { rng: makeRng(seed), me: N, handNo: 0 };
  nextHand();
}
function nextHand() {
  play.me = (play.me - 1 + N) % N; // BTN, CO, HJ, ... as the button moves
  play.handNo++;
  play.st = newHand(play.rng);
  play.marked = new Set();
  play.lastReco = null;
  play.undo = [];
  play.recoHidden = false;
  play.counted = false;
  play.logText = '';
  play.prevActive = null;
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
    play.logText = `${seatName(st.toAct)}（${NAMES[st.toAct]}）: ${actionLabel(st, a)}`;
    play.st = apply(st, a, { log: true });
    play.st.log[play.st.log.length - 1].amt = st.phase === 'bet' ? actionAmount(st, a) : 0;
    renderPlay();
    aiLoop();
  }, st.active[play.me] ? 360 : 170);
}
function myAct(a, discard) {
  const st = play.st;
  if (st.done || st.toAct !== play.me) return;
  const strat = tableStrategy(table, st);
  const key = st.phase === 'draw' ? discard.length : a;
  const i = strat.actions.indexOf(key);
  const p = i >= 0 ? strat.probs[i] : 0;
  let extra = '';
  if (st.phase === 'draw' && i >= 0 && key > 0) {
    const keep = plan(st.hands[play.me])[key].keep;
    const sol = st.hands[play.me].filter((c) => !keep.includes(c));
    const same = sol.length === discard.length && sol.every((c) => discard.includes(c));
    if (!same) extra = `<div class="fine">ソルバーが捨てるのは <span class="mini">${sol.map((c) => cardImg(c)).join('')}</span></div>`;
  }
  play.undo.push({ st, marked: new Set(play.marked), logText: play.logText, lastReco: play.lastReco, good: p >= 0.25 });
  play.lastSpot = { key: strat.key, hand: st.hands[play.me].slice() };
  play.lastReco = { html: `${stateReco(st, strat, key, 'さっきの判断：' + spotCtx(st, play.me))}${verdict(p)}${extra}${strat.missing ? '<div class="fine">学習データが少ない形なので、手書きのAIの答えです</div>' : strat.near ? '<div class="fine">学習中に少なかった形なので、近い場面の答えです</div>' : ''}` };
  play.recoHidden = false;
  const s = stats(); s.dec++; if (p >= 0.25) s.good++; store.set('stats', s);
  play.logText = `あなた: ${st.phase === 'draw' ? drawWord(discard.length) : actionLabel(st, a)}`;
  play.newCards = null;
  if (st.phase === 'draw') {
    const before = new Set(st.hands[play.me].filter((c) => !discard.includes(c)));
    play.st = apply(st, discard, { log: true });
    play.newCards = new Set(play.st.hands[play.me].filter((c) => !before.has(c)));
  } else {
    play.st = apply(st, a, { log: true });
    play.st.log[play.st.log.length - 1].amt = actionAmount(st, a);
  }
  play.marked = new Set();
  if (a === 'f' && !play.st.done) {
    const net = -play.st.invested[play.me];
    play.counted = true; play.countedNet = net;
    const s2 = stats(); s2.hands++; s2.net += net; store.set('stats', s2);
  }
  renderPlay();
  aiLoop();
}
function undoLast() {
  const u = play.undo.pop();
  if (!u) return;
  const s = stats();
  s.dec--; if (u.good) s.good--;
  if (play.counted) { s.hands--; s.net -= play.countedNet; play.counted = false; }
  store.set('stats', s);
  play.st = u.st; play.marked = u.marked; play.logText = 'ひとつ前の判断に戻しました'; play.lastReco = u.lastReco; play.newCards = null;
  renderPlay();
}
function finishHand() {
  const st = play.st;
  if (!play.counted) {
    play.counted = true;
    const net = st.result.net[play.me];
    play.countedNet = net;
    const s = stats(); s.hands++; s.net += net; store.set('stats', s);
    const r = fmt(net);
    const res = st.result;
    const who = (qs) => qs.map(seatName).join('・');
    let txt;
    if (res.split === 'fold') txt = `${who(res.winners)}の勝ち`;
    else if (res.split === 'both') txt = res.hi.length === 1 && res.lo.length === 1 && res.hi[0] === res.lo[0] ? `${who(res.hi)}が総取り（ハイとロー）` : `ハイは${who(res.hi)}、ローは${who(res.lo)}`;
    else if (res.split === 'low') txt = `ハイ不成立、ローの${who(res.lo)}が総取り`;
    else if (res.split === 'high') txt = `ロー不成立、ハイの${who(res.hi)}が総取り`;
    else txt = `どちらも不成立、一番強いハイの${who(res.hi)}が総取り`;
    play.logText = `${txt}（あなた ${net >= 0 ? '+' : ''}${r}）`;
  }
  renderPlay();
}
function historyHtml(st) {
  const groups = [];
  let cur = null;
  st.log.forEach((e) => {
    const label = e.phase === 'draw' ? 'ドロー' : e.street === 0 ? 'ドロー前' : 'ドロー後';
    if (!cur || cur.label !== label) { cur = { label, items: [] }; groups.push(cur); }
    const w = e.phase === 'draw' ? drawWord(e.a) : ACT_NAME[e.a].replace(/（.*）/, '') + (e.amt && e.a !== 'f' && e.a !== 'k' ? ' ' + fmt(e.amt) : '');
    cur.items.push(`${seatName(e.p)}（${NAMES[e.p]}）${w}`);
  });
  return groups.length ? `<ol>${groups.map((g) => `<li><b>${g.label}</b>：${g.items.join(' → ')}</li>`).join('')}</ol>` : '<p class="fine">まだアクションはありません</p>';
}
// screen position of physical seat j (0 = you, bottom centre; clockwise) on a stadium-shaped track
const TW = 175, TRK = { r: 41, half: 0.44 * 175 - 41 };
const seatXY = (j, r = 1) => {
  const R = TRK.r, L = TRK.half, P = 4 * L + 2 * Math.PI * R;
  let s = ((((j / N) * P) % P) + P) % P;
  let px, py;
  if (s < L) { px = -s; py = R; }
  else if ((s -= L) < Math.PI * R) { const a = s / R; px = -L - R * Math.sin(a); py = R * Math.cos(a); }
  else if ((s -= Math.PI * R) < 2 * L) { px = -L + s; py = -R; }
  else if ((s -= 2 * L) < Math.PI * R) { const a = s / R; px = L + R * Math.sin(a); py = -R * Math.cos(a); }
  else { s -= Math.PI * R; px = L - s; py = R; }
  return { x: 50 + (px * r * 100) / TW, y: 50 + py * r };
};
const winWord = (st, q) => {
  const r = st.result, h = r.hi.includes(q), l = r.lo.includes(q);
  if (h && l) return r.hi.length === 1 && r.lo.length === 1 ? '総取り' : 'ハイ・ロー';
  return h ? (r.split === 'both' ? 'ハイ' : '総取り') : l ? (r.split === 'both' ? 'ロー' : '総取り') : '勝ち';
};
const myDesc = (h) => { const d = describe(h); return `ハイ: ${d.high}${d.highOk ? '' : '（不成立）'}／ロー: ${d.low || 'なし'}`; };
function renderPlay() {
  if (!play || view !== 'play') return;
  const st = play.st, me = play.me;
  const reveal = st.done && st.result.showdown;
  const showBets = !st.done && st.phase === 'bet';
  let html = '';
  const prev = play.prevActive || st.active;
  const justFolded = (q) => prev[q] && !st.active[q];
  for (let j = 0; j < N; j++) {
    const q = (me + j) % N;
    const { x, y } = seatXY(j);
    const cls = ['s7', q === me ? 'me' : '', st.active[q] ? '' : justFolded(q) ? 'fold folding' : 'fold', !st.done && st.toAct === q ? 'acting' : ''].join(' ');
    let cards = '';
    if (q !== me && st.active[q] && reveal) {
      const d = describe(st.hands[q]);
      const main = d.highOk ? d.high : d.low ? `${d.low} ロー` : d.high;
      const sub = d.highOk ? (d.low ? `${d.low} ロー` : 'ローなし') : d.low ? `ハイ不成立（${d.high}）` : 'どちらも不成立';
      const win = st.result.winners.includes(q);
      cards = `<div class="sd-hand" style="--sx:${x < 22 ? 42 : x > 78 ? -42 : 0}%${y > 70 ? ';order:-1' : ''}"><div class="sd-tag${win ? ' win' : ''}">${win ? `<i>${winWord(st, q)}</i>` : ''}<b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div><div class="mini-hand shown">${st.hands[q].map((c) => cardImg(c)).join('')}</div></div>`;
    } else if (q !== me && st.active[q]) cards = `<div class="mini-hand">${st.hands[q].map(() => backImg()).join('')}</div>`;
    else if (q !== me && justFolded(q)) cards = `<div class="mini-hand muck" style="--dx:${(50 - x) * 4}%;--dy:${(50 - y) * 6}%">${st.hands[q].map(() => backImg()).join('')}</div>`;
    const dh = st.drawn[q] >= 0 ? `<div class="dh">${drawWord(st.drawn[q])}</div>` : '';
    const stk = q === me ? '' : `<div class="stk${st.stack[q] <= 1e-9 && st.active[q] ? ' allin' : ''}">${st.stack[q] <= 1e-9 && st.active[q] ? 'オールイン' : fmt(st.stack[q])}</div>`;
    html += `<div class="${cls}${reveal && q !== me && st.active[q] ? ' revealed' : ''}" style="left:${x}%;top:${y}%"><div class="plate"><span class="ps">${NAMES[q]}</span><b>${seatName(q)}</b></div>${stk}${cards}${dh}</div>`;
    if (showBets && st.contrib[q] > 0) {
      const b = seatXY(j, 0.58);
      html += `<div class="b7" style="left:${b.x}%;top:${b.y}%"><span class="chip-dot"></span>${fmt(st.contrib[q])}</div>`;
    }
    if (q === N - 1) {
      const d = seatXY(j + 0.42, 0.7);
      html += `<div class="d7" style="left:${d.x}%;top:${d.y}%" aria-label="ディーラーボタン">D</div>`;
    }
  }
  $('seats').innerHTML = html;
  play.prevActive = st.active.slice();
  $('myHand').innerHTML = st.hands[me].map((c) => cardImg(c, (play.marked.has(c) ? 'out' : '') + (play.newCards?.has(c) ? ' new' : ''))).join('');
  play.newCards = null;
  const mine = reveal ? myDesc(st.hands[me]) : '';
  $('myStack').innerHTML = `<b>${st.stack[me] <= 1e-9 && st.active[me] ? 'オールイン' : fmt(st.stack[me]) + ' BB'}</b>${st.drawn[me] >= 0 ? `<span>${drawWord(st.drawn[me])}</span>` : ''}${mine ? `<span>${esc(mine)}</span>` : ''}`;
  $('streetLabel').textContent = st.done ? 'ハンド終了' : phaseName(st);
  $('potLabel').textContent = `ポット ${fmt(potOf(st))}`;
  $('actLog').innerHTML = play.logText ? `<b>${esc(play.logText)}</b>` : '';
  $('histList').innerHTML = historyHtml(st);
  const s = stats();
  $('playStats').textContent = `${s.hands}ハンド　収支 ${s.net >= 0 ? '+' : ''}${fmt(s.net)} BB　おすすめ通り ${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%`;
  let act = '';
  if (st.done) act = '<button class="main" data-act="next">次のハンド</button>';
  else if (!st.active[me]) act = '<button class="main" data-act="next">次のハンドへ</button>';
  else if (st.toAct !== me) act = `<button disabled>${esc(seatName(st.toAct))}の番…</button>`;
  else if (st.phase === 'draw') {
    const n = play.marked.size;
    act = `<button class="main" data-act="draw">${n ? `${n}枚交換する` : 'パット（交換しない）'}</button><span class="fine" style="align-self:center">捨てるカードをタップ</span>`;
  } else act = legal(st).map((a) => `<button data-act="${a}" class="${'hpra'.includes(a) ? 'main' : ''}">${esc(actionLabel(st, a))}</button>`).join('');
  $('actions').innerHTML = act;
  let reco = '';
  play.solveSpot = null;
  if (!st.done && st.toAct === me && showReco) { const ls = tableStrategy(table, st); reco = stateReco(st, ls, null, spotCtx(st, me)); play.solveSpot = { key: ls.key, hand: st.hands[me].slice() }; }
  else if (play.lastReco) { reco = play.lastReco.html; play.solveSpot = play.lastSpot || null; }
  const canUndo = play.undo.length > 0;
  const tools = `<div class="reco-tools">${play.solveSpot ? '<button data-ui="solve">この場面をソルバーで開く</button>' : ''}${canUndo ? '<button data-ui="undo">この判断をやり直す</button>' : ''}<button data-ui="close">閉じる</button></div>`;
  $('reco').hidden = !reco || play.recoHidden;
  $('reco').innerHTML = reco ? reco + tools : '';
  $('recoOpen').hidden = !reco || !play.recoHidden;
  $('undoMini').hidden = !(canUndo && play.recoHidden);
}
$('reco').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-ui]'); if (!b) return;
  if (b.dataset.ui === 'undo') undoLast();
  if (b.dataset.ui === 'solve' && play.solveSpot) openSolve(play.solveSpot);
  if (b.dataset.ui === 'close') { play.recoHidden = true; renderPlay(); }
});
$('recoOpen').addEventListener('click', () => { play.recoHidden = false; renderPlay(); });
$('undoMini').addEventListener('click', undoLast);
$('actions').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const a = b.dataset.act;
  if (a === 'next') nextHand();
  else if (a === 'draw') myAct(null, [...play.marked]);
  else myAct(a);
});
$('myHand').addEventListener('click', (e) => {
  const img = e.target.closest('img');
  if (!img || !play || play.st.done || play.st.phase !== 'draw' || play.st.toAct !== play.me) return;
  const c = +img.dataset.c;
  if (play.marked.has(c)) play.marked.delete(c); else play.marked.add(c);
  renderPlay();
});

// ---------------------------------------------------------- spot
const spot = { sit: 0, pos: 5, hand: [], opp: 1, after: 1, raises: 0, mine: '-', thisD: -1, oppDraw: 1, myDraw: 1, aggr: 'o', pot: '1', spr: '2', hist: '-', call: 0 };
let worker = null;
function initSpot() {
  loadTable();
  if (!$('posSeg').children.length) $('posSeg').innerHTML = [2, 3, 4, 5, 0, 1].map((q) => `<button data-v="${q}">${NAMES[q]}</button>`).join('');
  renderSpotForm();
}
const segOn = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === String(v)); };
function renderSpotForm() {
  const pre = spot.sit === 0, draw = spot.sit === 1, post = spot.sit === 2;
  for (const [id, f] of [['sitSeg', 'sit'], ['posSeg', 'pos'], ['oppSeg', 'opp'], ['afterSeg', 'after'], ['raiseSeg', 'raises'], ['mineSeg', 'mine'], ['thisSeg', 'thisD'], ['oppDrawSeg', 'oppDraw'], ['myDrawSeg', 'myDraw'], ['aggrSeg', 'aggr'], ['potSeg', 'pot'], ['sprSeg', 'spr'], ['callSeg', 'call']]) segOn(id, spot[f]);
  $('histSel').value = spot.hist;
  $('posField').hidden = !pre;
  $('afterLab').textContent = draw ? '自分のあとに引く相手' : '自分のあとに動く相手';
  $('raiseField').hidden = !pre;
  $('mineField').hidden = !pre || spot.raises === 0;
  $('thisField').hidden = !draw;
  $('oppDrawField').hidden = !post;
  $('myDrawField').hidden = !post;
  $('aggrField').hidden = pre;
  $('potField').hidden = pre;
  $('sprField').hidden = !post || spot.pot === 'A';
  $('histField').hidden = !post;
  $('callField').hidden = pre ? spot.raises === 0 : !(post && spot.hist !== '-');
  // nobody has opened yet: everyone behind is still in, so the opponents follow from the seat
  const auto = pre && spot.raises === 0;
  $('oppSeg').parentElement.hidden = auto;
  $('afterField').hidden = auto;
  renderSpotHand();
}
function renderSpotHand() {
  spot.hand = spot.hand.slice(0, HAND);
  $('handCount').textContent = `${spot.hand.length}/${HAND}枚`;
  $('spotHand').innerHTML = spot.hand.map((c) => cardImg(c)).join('') || '<span class="fine">下の一覧からタップして選ぶ</span>';
  let pk = '';
  for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = (r << 2) | s; pk += cardImg(c, spot.hand.includes(c) ? 'sel' : ''); }
  $('picker').innerHTML = pk;
}
$('picker').addEventListener('click', (e) => {
  const img = e.target.closest('img'); if (!img) return;
  const c = +img.dataset.c;
  if (spot.hand.includes(c)) spot.hand = spot.hand.filter((x) => x !== c);
  else if (spot.hand.length < HAND) spot.hand.push(c);
  renderSpotHand();
});
$('spotHand').addEventListener('click', (e) => { const img = e.target.closest('img'); if (!img) return; spot.hand = spot.hand.filter((x) => x !== +img.dataset.c); renderSpotHand(); });
const segHandler = (id, field, num = true) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { spot[field] = num ? +b.dataset.v : b.dataset.v; $('spotOut').hidden = true; renderSpotForm(); } });
segHandler('sitSeg', 'sit'); segHandler('posSeg', 'pos'); segHandler('oppSeg', 'opp'); segHandler('afterSeg', 'after');
segHandler('raiseSeg', 'raises'); segHandler('mineSeg', 'mine', false); segHandler('thisSeg', 'thisD'); segHandler('oppDrawSeg', 'oppDraw');
segHandler('myDrawSeg', 'myDraw'); segHandler('aggrSeg', 'aggr', false); segHandler('potSeg', 'pot', false); segHandler('sprSeg', 'spr', false); segHandler('callSeg', 'call');
$('histSel').addEventListener('change', (e) => { spot.hist = e.target.value; renderSpotForm(); });

// the same key format as src/game.js infoKey()
const dk = (k) => (k < 0 ? '-' : k >= 3 ? '3' : String(k));
function spotKeyAndActions() {
  const o = String(Math.min(spot.opp, 3)), af = String(Math.min(spot.after, 2));
  if (spot.sit === 0) {
    const cl = spot.raises === 0 ? 0 : spot.call;
    const mine = spot.raises === 0 ? '-' : spot.mine;
    const L = spot.raises === 0 ? ['f', 'r'] : spot.raises >= 4 ? ['f', 'c'] : spot.raises === 3 ? ['f', 'c', 'a'] : ['f', 'c', 'r', 'a'];
    let oa = o + af;
    if (spot.raises === 0) { const n = spot.pos === 0 ? 1 : 6 - spot.pos + 1; oa = String(Math.min(n, 3)) + String(Math.min(n, 2)); }
    return { key: `p|${preBucket(spot.hand)}|${NAMES[spot.pos]}|${oa}|${spot.raises}${cl}${mine}`, L, draw: false };
  }
  if (spot.sit === 1) {
    return { key: `d|${preBucket(spot.hand)}|${o}${af}|${dk(spot.thisD)}|${spot.aggr}${spot.pot}`, L: DRAW_OPTIONS, draw: true };
  }
  const spr = spot.pot === 'A' ? '0' : spot.spr;
  const cl = spot.hist === '-' ? 0 : spot.call;
  let L;
  if (spot.pot === 'A' && spot.hist === '-') L = ['k'];
  else if (spot.hist === '-') L = spr === '0' ? ['k', 'a'] : ['k', 'h', 'p', 'a'];
  else if (spot.hist.endsWith('a')) L = ['f', 'c'];
  else L = spr === '0' ? ['f', 'c', 'a'] : ['f', 'c', 'r', 'a'];
  return { key: `q|${postBucket(spot.hand)}|${o}${af}|${dk(spot.oppDraw)}${dk(spot.myDraw)}|${spot.aggr}${spot.pot}${spr}|${spot.hist}${cl}`, L, draw: false };
}
$('calcBtn').addEventListener('click', async () => {
  const out = $('spotOut');
  out.hidden = false;
  if (spot.hand.length !== HAND) { out.innerHTML = `<p>手札を${HAND}枚選んでください。</p>`; return; }
  const t = await loadTable();
  const { key, L, draw } = spotKeyAndActions();
  const strat = strategyForKey(t, key, L, draw);
  const labelOf = (a) => (typeof a === 'number' ? (a === 0 ? 'パット' : `${a}枚交換`) : ACT_NAME[a]);
  const cls = spot.sit === 2 ? postBucket(spot.hand) : preBucket(spot.hand);
  const ctx = `${spot.sit === 0 ? NAMES[spot.pos] + '・' : ''}${['ドロー前', 'ドロー', 'ドロー後'][spot.sit]}・相手${spot.opp >= 3 ? '3人以上' : spot.opp + '人'}・${bucketLabel(cls)}`;
  let html = strat
    ? recoHtml(strat.actions.map((a, i) => ({ a, p: strat.probs[i] })), null, ctx, labelOf, draw ? discardHtml(spot.hand) : () => '')
    : `<div class="ctx">${esc(ctx)}</div><p>この場面は学習中にほとんど出てこなかったので、答えを出せません。条件を少し変えてみてください。</p>`;
  if (strat?.near) html += '<div class="fine">学習中に少なかった組み合わせなので、近い場面の答えです</div>';
  if (draw) html += '<div id="simBox" class="fine" style="margin-top:10px">実際のカードでシミュレーション中…</div>';
  out.innerHTML = html;
  if (draw) {
    if (worker) worker.terminate();
    worker = new Worker('worker.js', { type: 'module' });
    worker.onmessage = (ev) => renderSim(ev.data);
    worker.postMessage({ hand: spot.hand, oppDrew: spot.thisD >= 0 ? spot.thisD : null, nOpp: Math.min(spot.opp, 3), sims: 600, seed: Date.now() >>> 0 });
  }
});
function renderSim(r) {
  const box = $('simBox'); if (!box) return;
  const top = r.options.slice(0, 8);
  box.outerHTML = `<h3 style="margin-top:14px">実際のカードで引いた場合</h3>
  <table class="sim"><thead><tr><th>捨てる</th><th>取り分</th><th>総取り</th><th>ロー成立</th><th>ハイ成立</th></tr></thead><tbody>
  ${top.map((o, i) => `<tr class="${i === 0 ? 'best' : ''}"><td>${o.discard.length ? `<span class="mini">${o.discard.map((c) => cardImg(c)).join('')}</span>` : 'パット'}</td><td>${o.equity}%</td><td>${o.scoop}%</td><td>${o.lo}%</td><td>${o.hi}%</td></tr>`).join('')}
  </tbody></table>
  <p class="fine">ベットなしで1回引いたときの数字（各600回）。取り分はポットのうち平均でもらえる割合。相手は「残すと一番得な枚数」を引くモデル。ロー成立は8以下、ハイ成立は9のペア以上ができる確率。</p>`;
}

// ---------------------------------------------------------- 対戦の場面を場面判断で開く
const unDk = (c) => (c === '-' ? -1 : +c);
let solvePending = false, solveFrom = false;
function openSolve(sv) {
  const k = sv.key.split('|'), f = k[0][0];
  spot.hand = sv.hand.slice();
  if (f === 'p') { spot.sit = 0; spot.pos = Math.max(0, NAMES.indexOf(k[2])); spot.opp = +k[3][0]; spot.after = +k[3][1]; spot.raises = +k[4][0]; spot.call = +k[4][1]; spot.mine = k[4][2] || '-'; }
  else if (f === 'd') { spot.sit = 1; spot.opp = +k[2][0]; spot.after = +k[2][1]; spot.thisD = unDk(k[3]); spot.aggr = k[4][0] === 'm' ? 'm' : 'o'; spot.pot = k[4][1]; }
  else { spot.sit = 2; spot.opp = +k[2][0]; spot.after = +k[2][1]; spot.oppDraw = unDk(k[3][0]); spot.myDraw = unDk(k[3][1]); spot.aggr = k[4][0] === 'm' ? 'm' : 'o'; spot.pot = k[4][1]; spot.spr = k[4][2] || '2'; const m = k[5].match(/^(.*?)(\d)m?$/); if (m) { spot.hist = m[1] || '-'; spot.call = +m[2]; } }
  solvePending = true; solveFrom = true;
  location.hash = 'spot';
}
$('backPlay').addEventListener('click', () => { location.hash = 'play'; });

const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ spot: { ...spot } }));
const boot = (d) => { if (d?.spot) Object.assign(spot, d.spot); route(); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
}
