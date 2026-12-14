// Item/bundle sayfasi: istek listesi (fiyat alarmi) butonu + limited ise Rolimons degeri ve talep
(() => {
  const cache = new Map(); // "Asset:123" -> Promise<details | null>
  const details = (type, id) => {
    const key = type + ":" + id;
    if (!cache.has(key)) cache.set(key, rbxCatalogDetails([{ itemType: type, id: +id }]).then((d) => d[0] || null));
    return cache.get(key);
  };

  const wishBtn = async (type, x) => {
    const key = type + ":" + x.id;
    const { wishlist = {} } = await chrome.storage.local.get("wishlist");
    const b = document.createElement("button");
    b.className = "rbxs-chip";
    b.title = rbxT("Notifies you when the price drops, it goes on sale or hits your target");
    const draw = (on) => {
      b.textContent = on ? rbxT("On your wishlist · alert on") : rbxT("Add to wishlist");
      b.classList.toggle("on", on);
    };
    draw(!!wishlist[key]);
    b.onclick = async () => {
      const { wishlist: list = {} } = await chrome.storage.local.get("wishlist");
      if (list[key]) delete list[key];
      else {
        const price = rbxPriceOf(x);
        list[key] = { type, id: x.id, name: x.name, price, onSale: price > 0 && x.priceStatus !== "Off Sale", target: 0, added: Date.now() };
      }
      await chrome.storage.local.set({ wishlist: list });
      draw(!!list[key]);
      rbxToast(list[key] ? rbxT("Added to wishlist. Set a target price from the extension menu.") : rbxT("Removed from list"));
    };
    return b;
  };

  let busy = false;
  const run = async () => {
    const m = location.pathname.match(/^\/(catalog|bundles)\/(\d+)/);
    const old = document.getElementById("rbxs-item-bar");
    if (!m || busy || old?.dataset.key === m[1] + m[2]) return;
    const s = rbxGetSettings();
    if (!s.priceAlerts && !s.tradeValues) return old?.remove();
    const type = m[1] === "bundles" ? "Bundle" : "Asset";

    busy = true;
    const x = await details(type, m[2]);
    const roli = type === "Asset" && s.tradeValues && x && rbxIsLimited(x) ? rbxRoliValue(await rbxRolimons(), m[2]) : null;
    busy = false;
    if (!x) return;
    const title = document.querySelector(".item-name-container h1, #item-container h1") || rbxFindText(x.name);
    if (!title) return;

    rbxStyle();
    const bar = document.createElement("div");
    bar.id = "rbxs-item-bar";
    bar.dataset.key = m[1] + m[2];
    bar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;margin:6px 0;font-size:12px";
    if (s.priceAlerts) bar.append(await wishBtn(type, x));
    if (roli) {
      for (const text of [`${rbxT("Value")}: ${rbxNum(roli.value)} R$`, `RAP: ${rbxNum(roli.rap)} R$`, roli.demand && `${rbxT("Demand")}: ${roli.demand}`, roli.projected && rbxT("Inflated price"), roli.rare && rbxT("Rare")]) {
        if (!text) continue;
        const c = document.createElement("span");
        c.className = "rbxs-chip";
        c.textContent = text;
        bar.append(c);
      }
    }
    if (!bar.children.length) return;
    document.getElementById("rbxs-item-bar")?.remove();
    title.after(bar);
  };

  rbxObserve(run);
})();
