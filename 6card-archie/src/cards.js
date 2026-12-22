// Cards are integers 0..51: rank = c >> 2 (0 = 2 ... 12 = A), suit = c & 3 (s h d c).
export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export const rankOf = (c) => c >> 2;
export const suitOf = (c) => c & 3;
export const card = (r, s) => (r << 2) | s;

// "As" "Td" "10h" "7♣"
const SUIT_ALIASES = { s: 0, h: 1, d: 2, c: 3, '♠': 0, '♥': 1, '♦': 2, '♣': 3 };
export function parseCard(str) {
  const t = str.trim();
  const m = t.match(/^(10|[2-9TJQKAtjqka])([shdcSHDC♠♥♦♣])$/);
  if (!m) throw new Error(`カードを読めません: ${str}`);
  const r = m[1] === '10' ? 8 : RANKS.indexOf(m[1].toUpperCase());
  return card(r, SUIT_ALIASES[m[2].toLowerCase()] ?? SUIT_ALIASES[m[2]]);
}
export function parseCards(str) {
  if (!str) return [];
  return str.trim().split(/[\s,]+/).filter(Boolean).map(parseCard);
}
export const cardStr = (c) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const cardsStr = (cs) => cs.map(cardStr).join(' ');
// File name of the card image (same naming as the chaipo set: cards/As.svg)
export const cardAsset = (c) => `${cardStr(c)}.svg`;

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

export function shuffledDeck(rng, exclude = null) {
  const d = [];
  for (let c = 0; c < 52; c++) if (!exclude || !exclude.has(c)) d.push(c);
  for (let i = d.length - 1; i > 0; i--) {
    const j = (rng() * (i + 1)) | 0;
    const t = d[i]; d[i] = d[j]; d[j] = t;
  }
  return d;
}
