/* PROTOTYPE: lively side panels. Stagger delays, a light sweep over the detail panel when it refreshes, numbers that count up. */
(() => {
  "use strict";
  const S = window.__proto.S;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  // delays by position, so blocks of a refreshed panel arrive one after another
  const css = [];
  for (let i = 1; i <= 14; i++) css.push(`body.p-ui #detail > *:nth-child(${i}) { animation-delay: ${i * 45}ms; }`);
  for (let i = 1; i <= 30; i++) css.push(`body.p-ui #tabpanel > *:nth-child(${i}) { animation-delay: ${Math.min(i * 38, 600)}ms; }`);
  for (let i = 1; i <= 40; i++) css.push(`body.p-ui #detail .cl:nth-child(${i}), body.p-ui #detail .dl:nth-child(${i}) { animation-delay: ${120 + i * 12}ms; }`);
  const st = document.createElement("style"); st.textContent = css.join("\n"); document.head.append(st);

  // each legend item takes the colour of the edge dimension it switches (read from its swatch), so the checkbox is not the browser's blue
  document.querySelectorAll("#legend label").forEach((l) => { const sw = l.querySelector(".swatch"); if (sw && sw.style.background) l.style.setProperty("--c", sw.style.background); });

  // the sweep
  const scan = document.createElement("div"); scan.id = "p-scan"; document.body.append(scan);
  const detail = document.getElementById("detail");
  // What counts as "the same thing": the heading of the detail panel, and the active tab of the left panel. A change of the detail's
  // own tab (Overview, Code, History) re-renders the same heading, so it does not animate; choosing another item does.
  const tabpanel = document.getElementById("tabpanel");
  let lastDetail = "", lastTab = null;
  const detailKey = () => { const h = detail.querySelector("h2"); return h ? h.textContent : ""; };
  const tabKey = () => { const t = document.querySelector('#tabs button[aria-selected="true"]'); return t ? t.textContent : ""; };
  new MutationObserver(() => {
    const key = detailKey(), same = key !== "" && key === lastDetail;
    detail.classList.toggle("p-same", same); lastDetail = key;
    if (same || !S.ui || reduced()) return;
    const r = detail.getBoundingClientRect();
    Object.assign(scan.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    scan.style.setProperty("--h", r.height + 110 + "px");
    scan.classList.remove("go"); void scan.offsetWidth; scan.classList.add("go");
  }).observe(detail, { childList: true });
  new MutationObserver(() => { const k = tabKey(); tabpanel.classList.toggle("p-same", k === lastTab); lastTab = k; }).observe(tabpanel, { childList: true });
  lastDetail = detailKey(); lastTab = tabKey();

  // the panels slide in once, at load
  document.body.classList.add("p-boot");
  setTimeout(() => document.body.classList.remove("p-boot"), 1400);

  // the header numbers count up
  if (S.ui && !reduced()) {
    document.querySelectorAll(".pill b").forEach((b) => {
      const n = parseInt(b.textContent, 10);
      if (!(n > 0) || String(n) !== b.textContent.trim()) return;
      const t0 = performance.now();
      const tick = (t) => { const p = Math.min(1, (t - t0) / 900); b.textContent = String(Math.round(n * (1 - Math.pow(1 - p, 3)))); if (p < 1) requestAnimationFrame(tick); else b.textContent = String(n); };
      b.textContent = "0"; requestAnimationFrame(tick);
    });
  }
})();
