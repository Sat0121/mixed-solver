const ROWS = ["top", "middle", "bottom"];
const ROW_SIZE = { top: 3, middle: 5, bottom: 5 };
const emptyBoard = () => ({ top: [], middle: [], bottom: [] });
const cloneBoard = (b) => ({ top: [...b.top], middle: [...b.middle], bottom: [...b.bottom] });
const boardCards = (b) => [...b.top, ...b.middle, ...b.bottom];
const cardCount = (b) => b.top.length + b.middle.length + b.bottom.length;
const isComplete = (b) => cardCount(b) === 13;
const openSlots = (b, row) => ROW_SIZE[row] - b[row].length;
function applyAction(b, a) {
  const nb = cloneBoard(b);
  for (const p of a.placements) {
    if (nb[p.row].length >= ROW_SIZE[p.row]) throw new Error(`${p.row} \u306F\u3082\u3046\u57CB\u307E\u3063\u3066\u3044\u307E\u3059`);
    nb[p.row].push(p.card);
  }
  return nb;
}
function assignAll(b, cards) {
  const out = [];
  const free = { top: openSlots(b, "top"), middle: openSlots(b, "middle"), bottom: openSlots(b, "bottom") };
  const cur = [];
  const rec = (i) => {
    if (i === cards.length) {
      out.push([...cur]);
      return;
    }
    for (const row of ROWS) {
      if (free[row] === 0) continue;
      free[row]--;
      cur.push({ card: cards[i], row });
      rec(i + 1);
      cur.pop();
      free[row]++;
    }
  };
  rec(0);
  return out;
}
function legalActions(b, drawn) {
  const n = cardCount(b);
  if (n === 0 && drawn.length === 5) return assignAll(b, drawn).map((p) => ({ placements: p, discard: null }));
  if (drawn.length === 1) return assignAll(b, drawn).map((p) => ({ placements: p, discard: null }));
  if (drawn.length === 3) {
    const acts = [];
    for (let d = 0; d < 3; d++) {
      const keep = drawn.filter((_, i) => i !== d);
      for (const p of assignAll(b, keep)) acts.push({ placements: p, discard: drawn[d] });
    }
    return acts;
  }
  throw new Error(`\u914D\u3089\u308C\u305F\u679A\u6570(${drawn.length})\u3068\u76E4\u9762(${n}\u679A)\u306E\u7D44\u307F\u5408\u308F\u305B\u306B\u5BFE\u5FDC\u3057\u3066\u3044\u307E\u305B\u3093`);
}
export {
  ROWS,
  ROW_SIZE,
  applyAction,
  boardCards,
  cardCount,
  cloneBoard,
  emptyBoard,
  isComplete,
  legalActions,
  openSlots
};
