const JOKER1 = 52;
const JOKER2 = 53;
const isJoker = (c) => c >= 52;
const RANKS = "23456789TJQKA";
const SUITS = "shdc";
const SUIT_SYMBOLS = ["\u2660", "\u2665", "\u2666", "\u2663"];
const rankOf = (c) => c >> 2;
const suitOf = (c) => c & 3;
const makeCard = (rank, suit) => rank * 4 + suit;
function parseCard(text) {
  const s = text.trim();
  const j = /^(?:jk|joker|x)([12])?$/i.exec(s);
  if (j) return j[1] === "2" ? JOKER2 : JOKER1;
  const m = /^(10|[2-9TJQKA])([shdc♠♥♦♣])$/i.exec(s);
  if (!m) throw new Error(`\u30AB\u30FC\u30C9\u8868\u8A18\u304C\u4E0D\u6B63\u3067\u3059: "${text}"`);
  const r = m[1] === "10" ? "T" : m[1].toUpperCase();
  const suitChar = m[2].toLowerCase();
  const sym = SUIT_SYMBOLS.indexOf(m[2]);
  const suit = sym >= 0 ? sym : SUITS.indexOf(suitChar);
  return makeCard(RANKS.indexOf(r), suit);
}
function parseCards(text) {
  const t = text.trim();
  if (t === "") return [];
  const parts = /[\s,]/.test(t) ? t.split(/[\s,]+/).filter(Boolean) : t.match(/JK[12]?|10.|../gi) ?? [];
  const cards = parts.map(parseCard);
  if (new Set(cards).size !== cards.length) throw new Error(`\u540C\u3058\u30AB\u30FC\u30C9\u304C\u91CD\u8907\u3057\u3066\u3044\u307E\u3059: "${text}"`);
  return cards;
}
const cardToString = (c) => isJoker(c) ? `JK${c - 51}` : RANKS[rankOf(c)] + SUITS[suitOf(c)];
const cardsToString = (cs) => cs.map(cardToString).join(" ");
const cardAssetName = (c) => c === JOKER1 ? "joker-black" : c === JOKER2 ? "joker-red" : cardToString(c);
const CARD_BACK_ASSET = "back";
function fullDeck(jokers = 0) {
  return Array.from({ length: 52 + jokers }, (_, i) => i);
}
function remainingDeck(known, jokers = 0) {
  const used = new Set(known);
  return fullDeck(jokers).filter((c) => !used.has(c));
}
function makeRng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}
export {
  CARD_BACK_ASSET,
  JOKER1,
  JOKER2,
  RANKS,
  SUITS,
  SUIT_SYMBOLS,
  cardAssetName,
  cardToString,
  cardsToString,
  fullDeck,
  isJoker,
  makeCard,
  makeRng,
  parseCard,
  parseCards,
  rankOf,
  remainingDeck,
  shuffleInPlace,
  suitOf
};
