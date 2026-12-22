// MIXED Solver 共通: 表示（ライト／ダーク／端末に合わせる）をトップと同じ保存先（ms-theme）から当て、
// 背景のにじみを置き、各ソルバーの設定に「表示」を足す。<head> の中で読み込む。
(() => {
  const K = "ms-theme", root = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)");
  const get = () => { try { return localStorage.getItem(K) || "auto"; } catch (e) { return "auto"; } };
  const save = (m) => { try { localStorage.setItem(K, m); } catch (e) {} };
  const resolve = (m) => (m === "dark" || (m === "auto" && mq.matches) ? "dark" : "light");
  const mode0 = get();
  root.dataset.theme = resolve(mode0);
  root.dataset.mode = mode0;
  // PLO8 は自分の保存先を読むので、先に同じ値を入れておく
  try { localStorage.setItem("plo8-theme", mode0 === "auto" ? "" : mode0); } catch (e) {}

  function sync() {
    document.querySelectorAll(".ms-seg [data-ms]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.ms === root.dataset.mode)));
  }
  function apply(m) {
    root.dataset.mode = m;
    root.dataset.theme = resolve(m);
    save(m);
    try { localStorage.setItem("plo8-theme", m === "auto" ? "" : m); } catch (e) {}
    sync();
  }
  mq.addEventListener("change", () => { if ((root.dataset.mode || "auto") === "auto" && root.hasAttribute("data-theme")) root.dataset.theme = resolve("auto"); });

  const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>';
  const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
  const PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18.5h3"/></svg>';

  function init() {
    if (!document.querySelector(".ms-mesh")) {
      document.body.insertAdjacentHTML("afterbegin", '<div class="ms-mesh" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div><div class="ms-grain" aria-hidden="true"></div>');
    }
    // OFC は自分の「テーマ」があるので、そちらを合わせる
    const ofc = document.getElementById("opt-theme");
    if (ofc) {
      if (ofc.value !== root.dataset.mode) { ofc.value = root.dataset.mode; ofc.dispatchEvent(new Event("change", { bubbles: true })); }
      ofc.addEventListener("change", () => apply(ofc.value));
      return;
    }
    // PLO8 も自分の切り替えがあるので、押されたら保存先をそろえる
    if (document.querySelector("[data-t]")) {
      document.addEventListener("click", (ev) => { const b = ev.target.closest("[data-t]"); if (b) save(b.dataset.t || "auto"); });
      return;
    }
    const box = document.querySelector("#settings .sheet") || document.querySelector("#settingsBg .sheet");
    if (!box || box.querySelector(".ms-row")) return;
    const row = document.createElement("div");
    row.className = "ms-row";
    row.innerHTML = '<span class="ms-k" id="msThemeLab">表示</span><div class="ms-seg" role="group" aria-labelledby="msThemeLab">'
      + '<button type="button" data-ms="light">' + SUN + 'ライト</button>'
      + '<button type="button" data-ms="dark">' + MOON + 'ダーク</button>'
      + '<button type="button" data-ms="auto">' + PHONE + '端末</button></div>';
    const h = box.querySelector("h2,h3");
    if (h) h.after(row); else box.prepend(row);
    row.addEventListener("click", (ev) => { const b = ev.target.closest("[data-ms]"); if (b) { ev.preventDefault(); apply(b.dataset.ms); } });
    sync();
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", () => setTimeout(init, 0)); else setTimeout(init, 0);
})();
