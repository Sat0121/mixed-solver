// Cards are integers 0..51: rank = c >> 2 (0 = 2 ... 12 = A), suit = c & 3 (s h d c).
// Same encoding and card image names as the 2-7 / Badugi solver.
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const card = (r, s) => (r << 2) | s;
// Stud suit order for the bring-in and ties: clubs lowest, then diamonds, hearts, spades.
export const suitRank = (c) => [3, 2, 1, 0][c & 3];

export const cardStr = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const cardsStr = (cs) => cs.map(cardStr).join(' ');
export const cardAsset = (c) => `${cardStr(c)}.svg`;
export function parseCards(str) {
  if (!str) return [];
  return str.trim().split(/[\s,]+/).filter(Boolean).map((t) => {
    const m = t.match(/^(10|[2-9TJQKAtjqka])([shdc])$/i);
    if (!m) throw new Error(`カードを読めません: ${t}`);
    return card(m[1] === '10' ? 8 : RANKS.indexOf(m[1].toUpperCase()), SUITS.indexOf(m[2].toLowerCase()));
  });
}

// Small fast seeded RNG (mulberry32)
export function makeRng(seed = 12345) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffledDeck(rng) {
  const d = [];
  for (let c = 0; c < 52; c++) d.push(c);
  for (let i = d.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const t = d[i]; d[i] = d[j]; d[j] = t;
  }
  return d;
}
