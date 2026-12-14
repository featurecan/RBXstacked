// Item detay sayfasina Sales, Created ve Updated satirlari ekler
(() => {
  const cache = new Map(); // assetId -> Promise<details | null>
  const details = (id) => {
    if (!cache.has(id)) {
      cache.set(
        id,
        fetch(`https://economy.roblox.com/v2/assets/${id}/details`, { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      );
    }
    return cache.get(id);
  };

  const fmtDate = (s) => new Date(s).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });

  const makeRow = (name, value) => {
    const div = document.createElement("div");
    div.className = "clearfix item-info-row-container rbxs-info-row";
    div.innerHTML = `<div class="font-header-1 text-subheader text-label text-overflow row-label"></div><span class="font-body text"></span>`;
    div.firstElementChild.textContent = name;
    div.lastElementChild.textContent = value;
    return div;
  };

  let busy = false;
  const run = async () => {
    if (busy || !rbxGetSettings().itemInfo) return;
    const m = location.pathname.match(/\/catalog\/(\d+)/);
    if (!m || document.querySelector(".rbxs-info-row")) return;
    const label = [...document.querySelectorAll(".row-label")].find((el) => /^(tradable|type)$/i.test(el.textContent.trim()));
    const row = label?.closest(".item-info-row-container");
    if (!row) return;

    busy = true;
    const d = await details(m[1]); // cache: ayni item icin tek istek
    busy = false;
    if (!d || !row.isConnected || document.querySelector(".rbxs-info-row")) return;

    const rows = [];
    if (Number.isSafeInteger(d.Sales) && d.Sales > 0) rows.push(makeRow(rbxT("Sales"), d.Sales.toLocaleString(rbxLocale())));
    if (d.Created) rows.push(makeRow(rbxT("Created"), fmtDate(d.Created)));
    if (d.Updated) rows.push(makeRow(rbxT("Updated"), fmtDate(d.Updated)));
    row.after(...rows);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
