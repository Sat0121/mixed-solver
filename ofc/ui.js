// 画面の共通部品: カードの描き方、計算用 Worker の呼び出し
import { RANKS, SUITS, SUIT_SYMBOLS, JOKER1, isJoker, rankOf, suitOf, cardAssetName } from "./core/index.js";

export const ROW_JA = { top: "上", middle: "中", bottom: "下" };
export const ROWS = ["top", "middle", "bottom"];
export const ROW_SIZE = { top: 3, middle: 5, bottom: 5 };

// ---- カード画像: cards/As.svg が読めればそれを使い、ダーク表示中は cards/dark/ ----
let useImages = false;
const listeners = new Set();
export const onImagesReady = (f) => listeners.add(f);
const probe = new Image();
probe.onload = () => { useImages = true; listeners.forEach((f) => f()); };
probe.src = "cards/As.svg";

const darkMq = window.matchMedia?.("(prefers-color-scheme: dark)");
export const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : !!darkMq?.matches;
};
export const onDarkChange = (f) => {
  darkMq?.addEventListener?.("change", f);
  new MutationObserver(() => useImages && f()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
};

export const jokerName = (c) => (c === JOKER1 ? "ジョーカー黒" : "ジョーカー赤");
export const cardLabel = (c) => (isJoker(c) ? jokerName(c) : `${RANKS[rankOf(c)]}${SUIT_SYMBOLS[suitOf(c)]}`);
const suitClass = (c) => (isJoker(c) ? "j" : SUITS[suitOf(c)]);
const rankText = (c) => (RANKS[rankOf(c)] === "T" ? "10" : RANKS[rankOf(c)]);

/** カード1枚のボタン。cls で見た目（small, pend, ghost-in, sel）、attrs で data 属性など */
export function cardHTML(c, cls = "", attrs = "") {
  const inner = useImages
    ? `<img src="${isDark() ? "cards/dark/" : "cards/"}${cardAssetName(c)}.svg" alt="" draggable="false">`
    : isJoker(c) ? `<b>JK</b><i>★</i>` : `<b>${rankText(c)}</b><i>${SUIT_SYMBOLS[suitOf(c)]}</i>`;
  return `<button type="button" class="card ${suitClass(c)} ${useImages ? "img" : ""} ${cls}" aria-label="${cardLabel(c)}" ${attrs}>${inner}</button>`;
}
export const emptySlots = (n) => `<span class="slot" aria-hidden="true"></span>`.repeat(Math.max(0, n));

/** 盤面1つ（3段）の HTML。rowAttrs(row) で段ごとの属性、extra(row) で段の末尾に足すカード */
export function boardHTML(board, { cls = "", rowAttrs = () => "", extra = () => [], names = {}, cardCls = "", cardAttrs = () => "" } = {}) {
  return ROWS.map((r) => {
    const ex = extra(r);
    const cards = board[r].map((c, i) => cardHTML(c, cardCls, cardAttrs(r, i))).join("") + ex.join("");
    const n = board[r].length + ex.length;
    return `<div class="row ${cls}" ${rowAttrs(r)}><span class="lbl">${r === "top" ? "上段" : r === "middle" ? "中段" : "下段"}<small>${names[r] ?? ""}</small></span><div class="slots" data-size="${ROW_SIZE[r]}">${cards}${emptySlots(ROW_SIZE[r] - n)}</div></div>`;
  }).join("");
}

// ---- Worker ----
// ask(msg, timeoutMs) は timeoutMs を過ぎたら { type: "timeout" } を返し、その Worker を止めて作り直す
// （長引いている計算の後ろに次の依頼が詰まらないように）。Worker が落ちたら待っている依頼に error を返す
export function makeWorker() {
  let worker = null;
  let seq = 0;
  let errHandler = null;
  const pending = new Map();
  const flush = (data) => { for (const cb of pending.values()) cb(data); pending.clear(); };
  const start = () => {
    worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
    worker.onmessage = (e) => { const cb = pending.get(e.data.id); pending.delete(e.data.id); cb?.(e.data); };
    worker.onerror = (e) => { errHandler?.(e); flush({ type: "error", message: "計算が止まりました" }); };
  };
  const restart = () => { try { worker.terminate?.(); } catch {} flush({ type: "timeout" }); start(); };
  start();
  return {
    ask: (msg, timeoutMs = 0) => new Promise((res) => {
      const id = ++seq;
      let timer = 0;
      pending.set(id, (d) => { clearTimeout(timer); res(d); });
      if (timeoutMs > 0) timer = setTimeout(() => { if (pending.has(id)) { pending.delete(id); res({ type: "timeout" }); restart(); } }, timeoutMs);
      worker.postMessage({ ...msg, id });
    }),
    onerror: (f) => { errHandler = f; },
  };
}

/** 行動が同じか（置き場所の組と捨て札が一致） */
export function sameAction(a, b) {
  if ((a.discard ?? null) !== (b.discard ?? null)) return false;
  if (a.placements.length !== b.placements.length) return false;
  const key = (x) => x.placements.map((p) => `${p.card}:${p.row}`).sort().join(",");
  return key(a) === key(b);
}

export function actionHTML(a) {
  const plc = a.placements.map((p) => `<span>${cardHTML(p.card, "small", "tabindex=-1")}→${ROW_JA[p.row]}</span>`).join("");
  const disc = a.discard !== null && a.discard !== undefined ? `<span>${cardHTML(a.discard, "small", "tabindex=-1")}捨て</span>` : "";
  return plc + disc;
}

export const fmtEv = (v) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}`;
export const escapeText = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---- 細い線のアイコン（自作、24×24） ----
const ICONS = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  settings: '<path d="M18.84 9.17 L19.15 10.08 L21.42 10.17 L21.42 13.83 L19.15 13.92 L18.84 14.83 L18.41 15.70 L19.96 17.37 L17.37 19.96 L15.70 18.41 L14.83 18.84 L13.92 19.15 L13.83 21.42 L10.17 21.42 L10.08 19.15 L9.17 18.84 L8.30 18.41 L6.63 19.96 L4.04 17.37 L5.59 15.70 L5.16 14.83 L4.85 13.92 L2.58 13.83 L2.58 10.17 L4.85 10.08 L5.16 9.17 L5.59 8.30 L4.04 6.63 L6.63 4.04 L8.30 5.59 L9.17 5.16 L10.08 4.85 L10.17 2.58 L13.83 2.58 L13.92 4.85 L14.83 5.16 L15.70 5.59 L17.37 4.04 L19.96 6.63 L18.41 8.30Z"/><circle cx="12" cy="12" r="3.3"/>', // 歯車（8枚歯）
  versus: '<rect x="3.2" y="5.5" width="9" height="13" rx="2" transform="rotate(-10 7.7 12)"/><rect x="11.8" y="5.5" width="9" height="13" rx="2" transform="rotate(10 16.3 12)"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 16.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.5H15"/>',
  undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  layers: '<path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12.5l8.5 4.5 8.5-4.5"/><path d="M3.5 16.5l8.5 4.5 8.5-4.5"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  calc: '<rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 7.5h7M8.5 12h1M12 12h1M15 12h.5M8.5 16h1M12 16h1M15 16h.5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  prev: '<path d="M6.5 5.5v13"/><path d="M18 6l-8 6 8 6z"/>',
  next: '<path d="M17.5 5.5v13"/><path d="M6 6l8 6-8 6z"/>',
  film: '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a5 5 0 0 1-4.2-2.3L4 15a1.5 1.5 0 0 1 2.5-1.6L8 15"/>',
};
export const icon = (name, cls = "") =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;

/** data-icon="名前" の要素にアイコンを入れる */
export function fillIcons(root = document) {
  for (const el of root.querySelectorAll("[data-icon]")) if (!el.firstChild) el.innerHTML = icon(el.dataset.icon);
}
