// Item detay sayfasina Sales ve Created/Updated satirlari ekler
(() => {
  const run = async () => {
    if (!rbxGetSettings().itemInfo) return;
    const m = location.pathname.match(/\/catalog\/(\d+)/);
    if (!m) return;
    if (document.getElementById("rbxs-sales-row")) return;
    const label = [...document.querySelectorAll(".row-label")].find((el) => /^(tradable|type)$/i.test(el.textContent.trim()));
    if (!label) return;
    const row = label.closest(".item-info-row-container");
    if (!row) return;

    const makeRow = (name) => {
      const div = document.createElement("div");
      div.className = "clearfix item-info-row-container";
      div.innerHTML = `<div class="font-header-1 text-subheader text-label text-overflow row-label">${name}</div><span class="font-body text wait-for-i18n-format-render rbxs-val">...</span>`;
      return div;
    };

    const salesRow = makeRow("Sales");
    salesRow.id = "rbxs-sales-row";
    const updatedRow = makeRow("Updated");
    updatedRow.id = "rbxs-updated-row";
    row.after(salesRow, updatedRow);

    try {
      const res = await fetch(`https://economy.roblox.com/v2/assets/${m[1]}/details`, { credentials: "include" });
      const d = await res.json();
      if (Number.isSafeInteger(d.Sales) && d.Sales > 0) {
        salesRow.querySelector(".rbxs-val").textContent = d.Sales.toLocaleString("en-US");
      } else {
        salesRow.remove();
      }
      if (d.Updated) {
        updatedRow.querySelector(".rbxs-val").textContent = new Date(d.Updated).toLocaleDateString("en-US", {
          year: "numeric", month: "short", day: "numeric",
        });
      } else {
        updatedRow.remove();
      }
    } catch {
      salesRow.remove();
      updatedRow.remove();
    }
  };

  let lastUrl = "";
  new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      setTimeout(run, 800);
    } else {
      run();
    }
  }).observe(document.body || document.documentElement, { childList: true, subtree: true });
  setTimeout(run, 1000);
})();
