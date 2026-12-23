/* 広い横長画面では「このハンドの流れ」を最初から開いておく（スマホ・タブレット縦は今のまま） */
(() => {
  const mq = matchMedia('(min-width:1000px) and (min-aspect-ratio:5/4)');
  const set = () => { const h = document.getElementById('histBox'); if (h && h.tagName === 'DETAILS' && mq.matches) h.open = true; };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', set); else set();
  mq.addEventListener ? mq.addEventListener('change', set) : mq.addListener(set);
})();
