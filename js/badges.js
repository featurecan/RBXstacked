// Oyun sayfasinda rozet istatistiklerini kompakt gosterir
(() => {
  const compact = () => {
    if (!rbxGetSettings().compactBadges) return;
    for (const el of document.querySelectorAll(".badge-stats-info")) {
      if (el.dataset.rbxsCompact) continue;
      const m = el.textContent.match(/^\s*(\d+\.\d+%)\s*\((.*)\)\s*$/);
      if (m) {
        el.dataset.rbxsCompact = "1";
        el.textContent = m[1];
        el.title = m[2];
      }
    }
  };
  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(compact, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
