import { makeRng, cardAsset, cardStr } from './src/cards.js';
import { VARIANTS, drawChoices } from './src/variants.js';
import { newHand, legal, apply, RULES, POS_NAMES, tableStrategy, strategyForKey, sample, activeCount } from './src/multi.js';
import { describeHigh, describeLow, evalHigh, qualHigh } from './src/archie.js';
{
const N = 7;
const NAMES = POS_NAMES[N];
const $ = (id) => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('archie:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('archie:' + k, JSON.stringify(v)); } catch {} }
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let game = 'archie';
const tables = {};
async function loadTable(g) {
  if (tables[g]) return tables[g];
  const r = await fetch(`strategy/${g}.json`);
  tables[g] = await r.json();
  return tables[g];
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
const STREET_BET = ['ドロー前', '1回目のドロー後', '2回目のドロー後', '最後（3回目のドロー後）'];
const betSize = (s) => (s < 2 ? RULES.small : RULES.big);
const drawWord = (k) => (k === 0 ? 'パット' : `${k}枚`);
// draw options: P stand pat, L draw to the low, M break the low draw and draw two, H draw to the high
const DRAW_NAME = { P: 'パット', L: 'ローへ', M: 'ローへ（崩す）', H: 'ハイへ' };
function drawLabel(V, hand, code) {
  if (code === 'P') return 'パット';
  const keep = V.bestKeep(hand, code) || [];
  return `${DRAW_NAME[code]} ${hand.length - keep.length}枚交換`;
}
function actionLabel(st, a) {
  if (st.phase === 'draw') return drawLabel(st.v, st.hands[st.toAct], a);
  const sz = betSize(st.street);
  const owe = Math.max(...st.contrib) - st.contrib[st.toAct];
  return { f: 'フォールド', k: 'チェック', c: `コール ${owe}`, b: `ベット ${sz}`, r: `レイズ ${(st.bets + 1) * sz}` }[a];
}
const COLORS = { f: 'var(--a-fold)', k: 'var(--a-pass)', c: 'var(--a-pass)', b: 'var(--lime)', r: 'var(--a-g2)' };
const DRAW_COLORS = { P: 'var(--a-pass)', L: 'var(--lime)', M: 'var(--a-g3)', H: 'var(--a-g2)' };
const colorOf = (a) => DRAW_COLORS[a] || COLORS[a];
const classOf = (V, hand, dl) => V.label(V.bucket(hand, dl, 2));

// One stacked bar plus a legend: the solver's mix, the top choice in large type, and which one you picked.
function recoHtml(items, chosen, ctx, labelOf, discardOf) {
  const best = items.reduce((x, y) => (y.p > x.p ? y : x));
  const pc = (p) => Math.round(p * 100);
  return `<div class="ctx">${esc(ctx)}</div>
  <div class="top-pick"><span>おすすめ</span><b>${esc(labelOf(best.a))}</b><span>${pc(best.p)}%</span></div>
  <div class="stack">${items.filter((x) => x.p > 0.004).map((x) => `<i style="width:${x.p * 100}%;background:${colorOf(x.a)}"></i>`).join('')}</div>
  <div class="legend">${items.map((x) => `<div class="${x.a === chosen ? 'mine' : ''}"><span class="sw" style="background:${colorOf(x.a)}"></span><span>${esc(labelOf(x.a))}${discardOf(x.a)}${x.a === chosen ? '<span class="you">あなた</span>' : ''}</span><span class="pc">${pc(x.p)}%</span></div>`).join('')}</div>`;
}
const discardHtml = (V, hand) => (k) => {
  if (!DRAW_NAME[k] || k === 'P') return '';
  const keep = V.bestKeep(hand, k) || [];
  return ` <span class="mini">${hand.filter((c) => !keep.includes(c)).map((c) => cardImg(c)).join('')}</span>`;
};
function stateReco(st, strat, chosen, ctx) {
  const items = strat.actions.map((a, i) => ({ a, p: strat.probs[i] }));
  return recoHtml(items, chosen, ctx, (a) => actionLabel(st, a), st.phase === 'draw' ? discardHtml(st.v, st.hands[st.toAct]) : () => '');
}
function verdict(p) {
  const pc = Math.round(p * 100);
  if (p >= 0.25) return `<div class="verdict good">おすすめ通り（ソルバー ${pc}%）</div>`;
  if (p >= 0.05) return `<div class="verdict">たまに混ぜる手（ソルバー ${pc}%）</div>`;
  return `<div class="verdict bad">ソルバーはほぼ選ばない（${pc}%）</div>`;
}
const spotCtx = (st, p) => `${NAMES[p]}・${st.phase === 'draw' ? `${st.street + 1}回目のドロー` : STREET_BET[st.street] + 'のベット'}・相手${activeCount(st) - 1}人`;

// ---------------------------------------------------------- routing
let view = 'home';
function route() {
  const h = location.hash.replace('#', '') || 'home';
  view = ['play', 'spot'].includes(h) ? h : 'home';
  for (const v of ['home', 'play', 'spot']) $('view-' + v).hidden = v !== view;
  $('back').hidden = view === 'home';
  document.body.classList.toggle('at-home', view === 'home');
  $('title').textContent = view === 'play' ? '対戦形式（7人卓）' : view === 'spot' ? '場面判断（7人卓）' : 'Archie ソルバー';
  if (view === 'home') renderHome();
  if (view === 'play') startPlay();
  if (view === 'spot') { initSpot(); $('backPlay').hidden = !(play && solveFrom); if (solvePending) { solvePending = false; $('calcBtn').click(); setTimeout(() => $('spotOut').scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); } }
  if (view !== 'spot') solveFrom = false;
}
addEventListener('hashchange', route);
$('back').addEventListener('click', () => { location.hash = ''; });
function renderGameSeg() { for (const b of $('gameSeg').querySelectorAll('button')) b.classList.toggle('on', b.dataset.g === game); }
$('gameSeg').addEventListener('click', (e) => {
  const g = e.target.closest('button')?.dataset.g;
  if (!g || g === game) return;
  game = g; store.set('game', g); renderGameSeg();
  play = null; spot.hand = [];
  route();
});

// ---------------------------------------------------------- home
function statsFor(g) { return store.get('stats7:' + g, { hands: 0, net: 0, dec: 0, good: 0 }); }
async function renderHome() {
  if (!renderHome.anim && window.ArchieAnim) renderHome.anim = window.ArchieAnim.play($('introStage'));
  const s = statsFor(game);
  const V = VARIANTS[game];
  $('homeLead').textContent = `${V.name}（ハイ・ロー スプリットのトリプルドロー、フィックスドリミット・7人卓）。ハイは9のペア以上、ローは8以下で資格あり。`;
  $('homeStats').innerHTML = `<div><b>${s.hands}</b><small>ハンド</small></div><div><b>${s.net >= 0 ? '+' : ''}${Math.round(s.net * 10) / 10}</b><small>収支（BB）</small></div><div><b>${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%</b><small>おすすめ通りの率</small></div>`;
  try {
    const t = await loadTable(game);
    $('genInfo').textContent = `AIとおすすめは7人卓の自己対戦で学習した第${t.gen}世代（${Math.round(t.iterations / 10000)}万回の学習）。単位は BB＝スモールベット。`;
  } catch { $('genInfo').textContent = '学習データを読み込めませんでした。'; }
}

// ---------------------------------------------------------- play (7-max)
// Engine seats are positions (0 = SB ... 6 = BTN). On screen you sit at the bottom and the
// others follow clockwise; the button moves one seat each hand.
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
  await loadTable(game);
  if (play && play.game === game) { renderPlay(); return; }
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  play = { game, rng: makeRng(seed), me: N, handNo: 0 };
  nextHand();
}
function nextHand() {
  play.me = (play.me - 1 + N) % N; // BTN, CO, HJ, ... as the button moves
  play.handNo++;
  play.st = newHand(VARIANTS[game], play.rng, N);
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
    const strat = tableStrategy(tables[game], st);
    const a = strat.actions[sample(strat.probs, play.rng)];
    play.logText = `${seatName(st.toAct)}（${NAMES[st.toAct]}）: ${st.phase === 'draw' ? drawWord(5 - (st.v.bestKeep(st.hands[st.toAct], a) || []).length) : actionLabel(st, a)}`;
    play.st = apply(st, a, { log: true });
    renderPlay();
    aiLoop();
  }, st.active[play.me] ? 340 : 160);
}
function myAct(a, discard) {
  const st = play.st;
  if (st.done || st.toAct !== play.me) return;
  const strat = tableStrategy(tables[game], st);
  let key = a, extra = '';
  if (st.phase === 'draw') {
    // which of the solver's options is this discard? (same cards first, else the same number of cards)
    const hand = st.hands[play.me];
    const ch = drawChoices(st.v, hand);
    const same = (o) => o.discard.length === discard.length && o.discard.every((c) => discard.includes(c));
    let o = ch.find(same);
    if (!o) {
      o = ch.find((x) => x.discard.length === discard.length);
      extra = o ? `<div class="fine">枚数は同じでも、ソルバーの「${DRAW_NAME[o.k]}」で捨てるのは <span class="mini">${o.discard.map((c) => cardImg(c)).join('')}</span></div>`
        : '<div class="fine">ソルバーが考える引き方（パット・ローへ・ハイへ）のどれとも違う捨て方です</div>';
      if (!o) key = null;
    }
    if (o) key = o.k;
  }
  const i = key === null ? -1 : strat.actions.indexOf(key);
  const p = i >= 0 ? strat.probs[i] : 0;
  play.undo.push({ st, marked: new Set(play.marked), logText: play.logText, lastReco: play.lastReco, good: p >= 0.25 });
  play.lastSpot = { key: strat.key, hand: st.hands[play.me].slice() };
  play.lastReco = { html: `${stateReco(st, strat, key, 'さっきの判断：' + spotCtx(st, play.me))}${verdict(p)}${extra}${strat.missing ? '<div class="fine">この形は学習データが少ないので手書きのAIの答えです</div>' : strat.near ? '<div class="fine">学習中に少なかった形なので、近い場面の答えです</div>' : ''}` };
  play.recoHidden = false;
  const s = statsFor(game); s.dec++; if (p >= 0.25) s.good++; store.set('stats7:' + game, s);
  play.logText = `あなた: ${st.phase === 'draw' ? drawWord(discard.length) : actionLabel(st, a)}`;
  play.newCards = null;
  if (st.phase === 'draw') {
    const before = new Set(st.hands[play.me].filter((c) => !discard.includes(c)));
    play.st = apply(st, discard, { log: true });
    play.newCards = new Set(play.st.hands[play.me].filter((c) => !before.has(c)));
  } else play.st = apply(st, a, { log: true });
  play.marked = new Set();
  if (a === 'f' && !play.st.done) {
    // after folding there is nothing left to learn: count the hand now and let them move on
    const net = -play.st.invested[play.me];
    play.counted = true; play.countedNet = net;
    const s2 = statsFor(game); s2.hands++; s2.net += net; store.set('stats7:' + game, s2);
  }
  renderPlay();
  aiLoop();
}
// Take back my last decision in this hand (everything the AIs did after it is undone too).
function undoLast() {
  const u = play.undo.pop();
  if (!u) return;
  const s = statsFor(game);
  s.dec--; if (u.good) s.good--;
  if (play.counted) { s.hands--; s.net -= play.countedNet; play.counted = false; }
  store.set('stats7:' + game, s);
  play.st = u.st; play.marked = u.marked; play.logText = 'ひとつ前の判断に戻しました'; play.lastReco = u.lastReco; play.newCards = null;
  renderPlay();
}
function finishHand() {
  const st = play.st;
  if (!play.counted) {
    play.counted = true;
    const net = st.result.net[play.me];
    play.countedNet = net;
    const s = statsFor(game); s.hands++; s.net += net; store.set('stats7:' + game, s);
    const ws = st.result.winners;
    const r = Math.round(net * 10) / 10;
    const sg = `${r >= 0 ? '+' : ''}${r}`;
    if (!st.result.share) play.logText = ws.includes(play.me) ? `あなたの勝ち（${sg}）` : `${ws.map(seatName).join('・')}の勝ち（あなた ${r}）`;
    else {
      const { hiW, loW } = st.result;
      const names = (w) => w.map(seatName).join('・');
      const parts = [];
      if (hiW.length && loW.length && hiW.join() === loW.join()) parts.push(`${names(hiW)}がスクープ`);
      else {
        if (hiW.length) parts.push(`ハイ ${names(hiW)}（${describeHigh(st.hands[hiW[0]])}）`);
        if (loW.length) parts.push(`ロー ${names(loW)}（${describeLow(st.hands[loW[0]])}）`);
      }
      if (!loW.length && !qualHigh(evalHigh(st.hands[hiW[0]]))) parts.push('どちらも資格なしでハイが総取り');
      else if (!loW.length) parts.push('ローの資格なし');
      else if (!hiW.length) parts.push('ハイの資格なし');
      play.logText = `${parts.join(' ／ ')}　あなた ${sg}`;
    }
  }
  renderPlay();
}
const ACT_WORD = (a) => ({ k: 'チェック', c: 'コール', b: 'ベット', r: 'レイズ', f: 'フォールド' }[a]);
function historyHtml(st) {
  const groups = [];
  let cur = null;
  st.log.forEach((e) => {
    const label = e.phase === 'draw' ? `${e.street + 1}回目のドロー` : `${STREET_BET[e.street]}のベット`;
    if (!cur || cur.label !== label) { cur = { label, items: [] }; groups.push(cur); }
    cur.items.push(`${seatName(e.p)}（${NAMES[e.p]}）${e.phase === 'draw' ? drawWord(e.a) : ACT_WORD(e.a)}`);
  });
  return groups.length ? `<ol>${groups.map((g) => `<li><b>${g.label}</b>：${g.items.join(' → ')}</li>`).join('')}</ol>` : '<p class="fine">まだアクションはありません</p>';
}
// screen position of physical seat j (0 = you, bottom centre; clockwise)
// seats sit evenly (by distance) on a stadium track that follows the table's shape:
// straight top and bottom, half circles at both ends. Units: table is 175 wide, 100 tall.
const TW = 175, TRK = { r: 41, half: 0.44 * 175 - 41 };
const seatXY = (j, r = 1) => {
  const R = TRK.r, L = TRK.half, P = 4 * L + 2 * Math.PI * R;
  let s = ((((j / N) * P) % P) + P) % P; // start at bottom centre, go left (clockwise on screen)
  let px, py;
  if (s < L) { px = -s; py = R; }
  else if ((s -= L) < Math.PI * R) { const a = s / R; px = -L - R * Math.sin(a); py = R * Math.cos(a); }
  else if ((s -= Math.PI * R) < 2 * L) { px = -L + s; py = -R; }
  else if ((s -= 2 * L) < Math.PI * R) { const a = s / R; px = L + R * Math.sin(a); py = -R * Math.cos(a); }
  else { s -= Math.PI * R; px = L - s; py = R; }
  return { x: 50 + (px * r * 100) / TW, y: 50 + py * r };
};
function renderPlay() {
  if (!play || view !== 'play') return;
  const st = play.st, me = play.me, V = st.v;
  const reveal = st.done && st.result.showdown;
  const showBets = !st.done && st.phase === 'bet';
  let html = '';
  // seats that folded since the last draw of the table fade out, and their cards slide into the middle
  const prev = play.prevActive || st.active;
  const justFolded = (q) => prev[q] && !st.active[q];
  for (let j = 0; j < N; j++) {
    const q = (me + j) % N;
    const { x, y } = seatXY(j);
    const cls = ['s7', q === me ? 'me' : '', st.active[q] ? '' : justFolded(q) ? 'fold folding' : 'fold', !st.done && st.toAct === q ? 'acting' : ''].join(' ');
    // opponents: only a small stack of backs (is the hand still in?), faces only at showdown
    let cards = '';
    if (q !== me && st.active[q] && reveal) {
      // showdown: the hand's name sits on top of the cards, and the whole thing is drawn above everything else
      const main = describeHigh(st.hands[q]), lo = describeLow(st.hands[q]), sub = lo ? `ロー ${lo}` : 'ローなし';
      const win = st.result.winners.includes(q);
      const hw = st.result.hiW.includes(q), lw = st.result.loW.includes(q);
      const tag = hw && lw ? 'スクープ' : hw ? 'ハイ' : lw ? 'ロー' : '';
      cards = `<div class="sd-hand" style="--sx:${x < 22 ? 42 : x > 78 ? -42 : 0}%${y > 70 ? ';order:-1' : ''}"><div class="sd-tag${win ? ' win' : ''}">${win ? `<i>${tag}</i>` : ''}<b>${esc(main)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div><div class="mini-hand shown">${st.hands[q].map((c) => cardImg(c)).join('')}</div></div>`;
    } else if (q !== me && st.active[q]) cards = `<div class="mini-hand">${st.hands[q].map(() => backImg()).join('')}</div>`;
    else if (q !== me && justFolded(q)) cards = `<div class="mini-hand muck" style="--dx:${(50 - x) * 4}%;--dy:${(50 - y) * 6}%">${st.hands[q].map(() => backImg()).join('')}</div>`;
    const dh = st.draws[q].length ? `<div class="dh">${st.draws[q].map(drawWord).join('・')}</div>` : '';
    html += `<div class="${cls}${reveal && q !== me && st.active[q] ? ' revealed' : ''}" style="left:${x}%;top:${y}%"><div class="plate"><span class="ps">${NAMES[q]}</span><b>${seatName(q)}</b></div>${cards}${dh}</div>`;
    if (showBets && st.contrib[q] > 0) {
      const b = seatXY(j, 0.58);
      html += `<div class="b7" style="left:${b.x}%;top:${b.y}%"><span class="chip-dot"></span>${st.contrib[q]}</div>`;
    }
    if (q === N - 1) {
      const d = seatXY(j + 0.42, 0.7);
      html += `<div class="d7" style="left:${d.x}%;top:${d.y}%" aria-label="ディーラーボタン">D</div>`;
    }
  }
  $('seats').innerHTML = html;
  play.prevActive = st.active.slice();
  $('myDesc').textContent = reveal && play.logText ? play.logText : st.v.describe(st.hands[me]);
  $('myHand').innerHTML = st.hands[me].map((c) => cardImg(c, (play.marked.has(c) ? 'out' : '') + (play.newCards?.has(c) ? ' new' : ''))).join('');
  play.newCards = null;
  $('streetLabel').textContent = st.done ? 'ハンド終了' : st.phase === 'draw' ? `${st.street + 1}回目のドロー` : `${STREET_BET[st.street]}のベット`;
  $('potLabel').textContent = `ポット ${Math.round(st.invested.reduce((a, b) => a + b, 0) * 10) / 10}`;
  // at showdown the hand names are on the cards themselves, so the middle stays clear
  $('actLog').innerHTML = play.logText && !reveal ? `<b>${esc(play.logText)}</b>` : '';
  $('histList').innerHTML = historyHtml(st);
  const s = statsFor(game);
  $('playStats').textContent = `${s.hands}ハンド　収支 ${s.net >= 0 ? '+' : ''}${Math.round(s.net * 10) / 10} BB　おすすめ通り ${s.dec ? Math.round((s.good / s.dec) * 100) : 0}%`;
  let act = '';
  if (st.done) act = '<button class="main" data-act="next">次のハンド</button>';
  else if (!st.active[me]) act = '<button class="main" data-act="next">次のハンドへ</button>';
  else if (st.toAct !== me) act = `<button disabled>${esc(seatName(st.toAct))}の番…</button>`;
  else if (st.phase === 'draw') {
    const n = play.marked.size;
    act = `<button class="main" data-act="draw">${n ? `${n}枚交換する` : 'パット（交換しない）'}</button><span class="fine" style="align-self:center">捨てるカードをタップ</span>`;
    const ch = drawChoices(V, st.hands[me]).filter((o) => o.k !== 'P');
    act += `<div class="quick">${ch.map((o) => `<button data-quick="${o.k}">${esc(DRAW_NAME[o.k])}の形に選ぶ <span class="mini">${o.discard.map((c) => cardImg(c)).join('')}</span></button>`).join('')}</div>`;
  } else act = legal(st).map((a) => `<button data-act="${a}" class="${a === 'b' || a === 'r' ? 'main' : ''}">${esc(actionLabel(st, a))}</button>`).join('');
  $('actions').innerHTML = act;
  let reco = '';
  play.solveSpot = null;
  if (!st.done && st.toAct === me && showReco) { const ls = tableStrategy(tables[game], st); reco = stateReco(st, ls, null, spotCtx(st, me)); play.solveSpot = { key: ls.key, hand: st.hands[me].slice() }; }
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
  const qb = e.target.closest('button[data-quick]');
  if (qb) {
    const o = drawChoices(play.st.v, play.st.hands[play.me]).find((x) => x.k === qb.dataset.quick);
    if (o) { play.marked = new Set(o.discard); renderPlay(); }
    return;
  }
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

// ---------------------------------------------------------- spot (7-max)
const SITS = [
  { phase: 'bet', street: 0, label: 'ドロー前のベット' },
  { phase: 'draw', street: 1, label: '1回目のドロー' },
  { phase: 'bet', street: 1, label: '1回目のドロー後のベット' },
  { phase: 'draw', street: 2, label: '2回目のドロー' },
  { phase: 'bet', street: 2, label: '2回目のドロー後のベット' },
  { phase: 'draw', street: 3, label: '3回目のドロー' },
  { phase: 'bet', street: 3, label: '最後のベット（3回目のドロー後）' }
];
const spot = { pos: 6, sit: 0, hand: [], opp: 2, after: 0, last: 1, thisD: -1, aggr: 'o', pb: 1, bets: 1, owe: 1, call: 0 };
let worker = null;
function initSpot() {
  loadTable(game);
  if (!$('sitSel').options.length) $('sitSel').innerHTML = SITS.map((s, i) => `<option value="${i}">${s.label}</option>`).join('');
  if (!$('posSeg').children.length) $('posSeg').innerHTML = [2, 3, 4, 5, 6, 0, 1].map((q) => `<button data-v="${q}">${NAMES[q]}</button>`).join('');
  $('sitSel').value = String(spot.sit);
  renderSpotForm();
}
const segOn = (id, v) => { for (const b of $(id).querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === String(v)); };
function renderSpotForm() {
  const sit = SITS[spot.sit];
  const pre = sit.phase === 'bet' && sit.street === 0;
  segOn('posSeg', spot.pos); segOn('oppSeg', spot.opp); segOn('afterSeg', spot.after); segOn('lastSeg', spot.last);
  segOn('thisSeg', spot.thisD); segOn('aggrSeg', spot.aggr); segOn('betsSeg', spot.pb);
  $('afterField').hidden = pre;
  $('afterLab').textContent = sit.phase === 'draw' ? '自分のあとに引く相手' : '自分のあとに動く相手';
  $('lastField').hidden = pre || (sit.phase === 'draw' && sit.street === 1);
  $('thisField').hidden = sit.phase !== 'draw';
  $('aggrField').hidden = pre;
  $('betsSeg').hidden = spot.aggr === 'n';
  $('roundField').hidden = sit.phase !== 'bet';
  if (sit.phase === 'bet') {
    const minBets = pre ? 1 : 0;
    if (spot.bets < minBets) spot.bets = minBets;
    $('betsSel').innerHTML = [0, 1, 2, 3, 4, 5].filter((b) => b >= minBets).map((b) => `<option value="${b}" ${b === spot.bets ? 'selected' : ''}>${b}</option>`).join('');
    const owes = [0, 1, 2].filter((o) => o <= spot.bets);
    if (!owes.includes(spot.owe)) spot.owe = owes[owes.length - 1];
    $('oweSel').innerHTML = owes.map((o) => `<option value="${o}" ${o === spot.owe ? 'selected' : ''}>${o === 0 ? 'なし' : o === 2 ? '2ベット以上' : '1ベット'}</option>`).join('');
    $('callSel').value = String(spot.call);
  }
  renderSpotHand();
}
function renderSpotHand() {
  const V = VARIANTS[game];
  spot.hand = spot.hand.slice(0, V.nCards);
  $('handCount').textContent = `${spot.hand.length}/${V.nCards}枚`;
  $('spotHand').innerHTML = spot.hand.map((c) => cardImg(c)).join('') || '<span class="fine">下の一覧からタップして選ぶ</span>';
  let pk = '';
  for (let s = 0; s < 4; s++) for (let r = 12; r >= 0; r--) { const c = (r << 2) | s; pk += cardImg(c, spot.hand.includes(c) ? 'sel' : ''); }
  $('picker').innerHTML = pk;
}
$('picker').addEventListener('click', (e) => {
  const img = e.target.closest('img'); if (!img) return;
  const c = +img.dataset.c, V = VARIANTS[game];
  if (spot.hand.includes(c)) spot.hand = spot.hand.filter((x) => x !== c);
  else if (spot.hand.length < V.nCards) spot.hand.push(c);
  renderSpotHand();
});
$('spotHand').addEventListener('click', (e) => { const img = e.target.closest('img'); if (!img) return; spot.hand = spot.hand.filter((x) => x !== +img.dataset.c); renderSpotHand(); });
const segHandler = (id, field, num = true) => $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { spot[field] = num ? +b.dataset.v : b.dataset.v; renderSpotForm(); } });
segHandler('posSeg', 'pos'); segHandler('oppSeg', 'opp'); segHandler('afterSeg', 'after'); segHandler('lastSeg', 'last');
segHandler('thisSeg', 'thisD'); segHandler('aggrSeg', 'aggr', false); segHandler('betsSeg', 'pb');
$('sitSel').addEventListener('change', (e) => { spot.sit = +e.target.value; renderSpotForm(); });
$('betsSel').addEventListener('change', (e) => { spot.bets = +e.target.value; renderSpotForm(); });
$('oweSel').addEventListener('change', (e) => { spot.owe = +e.target.value; });
$('callSel').addEventListener('change', (e) => { spot.call = +e.target.value; });

// the same key format as src/multi.js infoKey()
const dk = (k) => (k < 0 ? '-' : k >= 3 ? '3' : String(k));
function spotKey(V, sit) {
  const dl = sit.phase === 'draw' ? 4 - sit.street : 3 - sit.street;
  const o = String(Math.min(spot.opp, 3)), af = String(Math.min(spot.after, 2));
  const ag = sit.phase === 'bet' && sit.street === 0 ? 'n' : spot.aggr;
  // 前のベットラウンドがドロー前なら、誰もレイズしていなくてもブラインドの1ベットがある（対戦の infoKey と同じ）
  const pb = spot.aggr === 'n' ? (sit.street === 1 ? '1' : '0') : String(spot.pb);
  const last = sit.street === 1 && sit.phase === 'draw' ? -1 : sit.phase === 'bet' && sit.street === 0 ? -1 : spot.last;
  if (sit.phase === 'draw') return `d${sit.street}|${V.drawBucket(spot.hand, dl, 2)}|${o}${af}|${dk(spot.thisD)}${dk(last)}|${ag}${pb}`;
  const where = sit.street === 0 ? NAMES[spot.pos] : af;
  return `b${sit.street}|${V.bucket(spot.hand, dl, 2)}|${o}${where}|${dk(last)}|${ag}${sit.street ? pb : ''}|${spot.bets}${Math.min(spot.owe, 2)}${spot.call}`;
}
$('calcBtn').addEventListener('click', async () => {
  const V = VARIANTS[game];
  const out = $('spotOut');
  out.hidden = false;
  if (spot.hand.length !== V.nCards) { out.innerHTML = `<p>手札を${V.nCards}枚選んでください。</p>`; return; }
  const table = await loadTable(game);
  const sit = SITS[spot.sit];
  const dl = sit.phase === 'draw' ? 4 - sit.street : 3 - sit.street;
  const key = spotKey(V, sit);
  const L = sit.phase === 'draw' ? drawChoices(V, spot.hand).map((d) => d.k)
    : spot.owe > 0 ? (spot.bets < RULES.cap ? ['f', 'c', 'r'] : ['f', 'c']) : (spot.bets < RULES.cap ? ['k', 'b'] : ['k']);
  const strat = strategyForKey(table, key, L, V.drawOptions);
  const sz = betSize(sit.street);
  const labelOf = (a) => (DRAW_NAME[a] ? drawLabel(V, spot.hand, a) : { f: 'フォールド', k: 'チェック', c: 'コール', b: 'ベット', r: 'レイズ' }[a] + (a === 'b' ? ` ${sz}` : a === 'r' ? ` ${(spot.bets + 1) * sz}` : ''));
  const ctx = `${NAMES[spot.pos]}・${sit.label}・相手${spot.opp >= 3 ? '3人以上' : spot.opp + '人'}・${classOf(V, spot.hand, dl)}`;
  let html = strat
    ? recoHtml(strat.actions.map((a, i) => ({ a, p: strat.probs[i] })), null, ctx, labelOf, sit.phase === 'draw' ? discardHtml(V, spot.hand) : () => '')
    : `<div class="ctx">${esc(ctx)}</div><p>この場面は学習中にほとんど出てこなかったので、答えを出せません。条件を少し変えてみてください。</p>`;
  if (strat?.near) html += '<div class="fine">この組み合わせは学習中に少なかったので、相手の引いた枚数や前のラウンドの流れ、コールした人数だけが違う近い場面の答えを出しています</div>';
  if (sit.phase === 'draw') html += '<div id="simBox" class="fine" style="margin-top:10px">実際のカードでシミュレーション中…</div>';
  out.innerHTML = html;
  if (sit.phase === 'draw') {
    const oppLast = spot.thisD >= 0 ? spot.thisD : sit.street === 1 ? null : spot.last;
    if (worker) worker.terminate();
    worker = new Worker('worker.js', { type: 'module' });
    worker.onmessage = (ev) => renderSim(ev.data);
    worker.postMessage({ hand: spot.hand, drawsLeft: dl, oppLast, nOpp: Math.min(spot.opp, 3), sims: 800, seed: Date.now() >>> 0 });
  }
});
function renderSim(r) {
  const box = $('simBox'); if (!box) return;
  const top = r.options.slice(0, 8);
  box.outerHTML = `<h3 style="margin-top:14px">実際のカードで最後まで引いた場合（ポットの取り分）</h3>
  <table class="sim"><thead><tr><th>捨てる</th><th>取り分</th>${r.labels.map((l) => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
  ${top.map((o, i) => `<tr class="${i === 0 ? 'best' : ''}"><td>${o.discard.length ? `<span class="mini">${o.discard.map((c) => cardImg(c)).join('')}</span>` : 'パット'}</td><td>${o.equity}%</td>${['a', 'b', 'c', 'd'].map((k) => `<td>${o.made[k]}%</td>`).join('')}</tr>`).join('')}
  </tbody></table>
  <p class="fine">ベットなしで最後まで引いたときの数字（各800回）。取り分は、ハイとローで分けたあとに自分がもらえるポットの割合の平均（相手より先にポットを入れた分は考えない）。相手は残っている人数ぶん作り、1人目は「前回その枚数を引いた手」。相手は自分の手だけを見て普通に引くモデル。右の列は、最後にロー（8以下）・ハイ（9のペア以上）の資格がある確率、両方の資格がある確率、ポットを全部取る確率。</p>`;
}

// keep the spot form when the page is reloaded by a new version
// ---------------------------------------------------------- 対戦の場面を場面判断で開く
const unDk = (c) => (c === '-' ? -1 : +c);
let solvePending = false, solveFrom = false;
function openSolve(sv) {
  const k = sv.key.split('|'), f = k[0][0];
  spot.hand = sv.hand.slice();
  const street = +k[0].slice(1), phase = f === 'd' ? 'draw' : 'bet';
  const si = SITS.findIndex((x) => x.phase === phase && x.street === street); if (si >= 0) spot.sit = si;
  if (f === 'd') { spot.opp = +k[2][0]; spot.after = +k[2][1]; spot.thisD = unDk(k[3][0]); spot.last = unDk(k[3][1]); spot.aggr = k[4][0]; spot.pb = +k[4][1] || 0; }
  else {
    spot.opp = +k[2][0]; const where = k[2].slice(1);
    if (street === 0) { const i = NAMES.indexOf(where); if (i >= 0) spot.pos = i; } else spot.after = +where;
    spot.last = unDk(k[3]); spot.aggr = k[4][0]; if (street) spot.pb = +k[4][1] || 0;
    spot.bets = +k[5][0]; spot.owe = +k[5][1]; spot.call = +k[5][2];
  }
  solvePending = true; solveFrom = true;
  location.hash = 'spot';
}
$('backPlay').addEventListener('click', () => { location.hash = 'play'; });

const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ spot: { ...spot } }));
const boot = (d) => { if (d?.spot) Object.assign(spot, d.spot); renderGameSeg(); route(); };
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
}
