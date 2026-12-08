// Yuksek robux hassasiyeti + robux->nakit cevirisi
(() => {
  const fmtRate = () => {
    const rate = rbxGetSettings().cashRate.split("-").map(Number);
    return rate[0] / 100 / rate[1]; // dolar per robux
  };

  const cash = (r) => "$" + (r * fmtRate()).toFixed(2);

  // 1) Navbar robux tam sayi
  const preciseRobux = async () => {
    if (!rbxGetSettings().higherRobux) return;
    try {
      const data = await (await fetch(`https://economy.roblox.com/v1/user/currency`, { credentials: "include" })).json();
      const exact = data.robux;
      if (typeof exact !== "number") return;
      const patch = () => {
        const formatted = exact.toLocaleString("en-US");
        for (const el of document.querySelectorAll("#nav-robux-amount, [class*='nav-robux'] span")) {
          if (el.textContent.trim() !== formatted && /^[\d.,]+K?$/.test(el.textContent.trim())) {
            el.textContent = formatted;
          }
        }
      };
      new MutationObserver(patch).observe(document.body, { childList: true, subtree: true });
      patch();
    } catch {}
  };

  // 2) Fiyatlarin yanina nakit karsiligi
  const PRICE_RE = /^([\d,]+)\s*$/;
  const convertPrices = () => {
    if (!rbxGetSettings().robuxCash) return;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    for (const node of nodes) {
      const parent = node.parentElement;
      if (!parent || parent.dataset.rbxCash || !parent.matches("[class*='price'], [class*='Price'], .text-robux")) continue;
      const m = node.textContent.match(PRICE_RE);
      if (!m) continue;
      const num = parseInt(m[1].replace(/,/g, ""), 10);
      if (!num || num < 1 || num > 100000000) continue;
      parent.dataset.rbxCash = "1";
      const span = document.createElement("span");
      span.style.cssText = "opacity:.6;font-size:.85em;margin-left:4px";
      span.textContent = `(${cash(num)})`;
      parent.append(span);
    }
  };
  let scanTimer;
  new MutationObserver(() => {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(convertPrices, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });

  const boot = () => {
    preciseRobux();
    convertPrices();
  };
  document.body ? boot() : document.addEventListener("DOMContentLoaded", boot);
})();
