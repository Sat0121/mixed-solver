// 4枚ハンドのカテゴリ分け（PLO8／PLO共通で使う）。詳細は ../CATEGORIES.md
// name: "AcAdAhAs" のような8文字（ランク+スート×4）
(function (g) {
  const RK = '23456789TJQKA';
  // 行名は英語。'|' の後ろは2段目（小さく表示）
  const ROWS = [
    'AA2x', 'AA+3–5', 'AA|other',
    'A23x', 'A2|other', 'A3x', 'A4 / A5', 'A+6–8', 'A+high',
    '4 low|no A', '3 low|no A', '2 low|no A',
    'Broadway', 'Pair|KK–99', 'Pair|88–22', 'Other'
  ];
  const COLS = ['ダブル', 'シングル A付き', 'シングル', 'レインボー', '3枚以上'];
  const COLS_SHORT = ['ds', 'ss A', 'ss', 'r', '3+'];
  function parse(name) {
    const c = [];
    for (let i = 0; i < 8; i += 2) c.push([RK.indexOf(name[i]), name[i + 1]]);
    return c;
  }
  function category(name) {
    const c = parse(name);
    const r = c.map((x) => x[0]);
    const cnt = new Array(13).fill(0);
    r.forEach((x) => cnt[x]++);
    const nA = cnt[12];
    const has = (rank) => cnt[rank] > 0; // rank index: 0='2'
    const lowDistinct = [12, 0, 1, 2, 3, 4, 5, 6].filter((x) => cnt[x] > 0).length;
    let row;
    if (nA >= 2) row = has(0) ? 0 : (has(1) || has(2) || has(3)) ? 1 : 2;
    else if (nA === 1) {
      if (has(0) && has(1)) row = 3;
      else if (has(0)) row = 4;
      else if (has(1)) row = 5;
      else if (has(2) || has(3)) row = 6;
      else if (has(4) || has(5) || has(6)) row = 7;
      else row = 8;
    } else {
      const pairHi = [7, 8, 9, 10, 11].some((x) => cnt[x] >= 2); // 99..KK
      if (r.every((x) => x <= 6)) row = 9;
      else if (lowDistinct >= 3) row = 10;
      else if (lowDistinct >= 2) row = 11;
      else if (r.every((x) => x >= 8)) row = 12;
      else if (pairHi) row = 13;
      else if ([0, 1, 2, 3, 4, 5, 6].some((x) => cnt[x] >= 2)) row = 14;
      else row = 15;
    }
    // suits
    const sc = {};
    c.forEach((x) => { sc[x[1]] = (sc[x[1]] || 0) + 1; });
    const pat = Object.values(sc).sort((a, b) => b - a).join('');
    let col;
    if (pat === '22') col = 0;
    else if (pat === '211') {
      const s2 = Object.keys(sc).find((k) => sc[k] === 2);
      col = c.some((x) => x[0] === 12 && x[1] === s2) ? 1 : 2;
    } else if (pat === '1111') col = 3;
    else col = 4;
    return [row, col];
  }
  // 表示用：ランクの高い順に並べ、スートを出てきた順に ♠♥♦♣ に付け替える
  function pretty(name) {
    const c = parse(name).sort((a, b) => b[0] - a[0]);
    const map = {}; const order = ['s', 'h', 'd', 'c']; let k = 0;
    // 同じスートが多い順に先に名前を付ける
    const sc = {}; c.forEach((x) => { sc[x[1]] = (sc[x[1]] || 0) + 1; });
    c.slice().sort((a, b) => sc[b[1]] - sc[a[1]] || b[0] - a[0]).forEach((x) => { if (!(x[1] in map)) map[x[1]] = order[k++]; });
    return c.map((x) => [RK[x[0]], map[x[1]]]);
  }
  const rowText = (r) => ROWS[r].replace('|', ' ');
  g.HandCat = { ROWS, rowText, COLS, COLS_SHORT, category, pretty, parse, RK };
})(typeof window !== 'undefined' ? window : globalThis);
