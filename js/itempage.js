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
    b.title = "Fiyatı düşünce, satışa çıkınca veya hedef fiyata inince bildirim gelir";
    const draw = (on) => {
      b.textContent = on ? "İstek listende · alarm açık" : "İstek listesine ekle";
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
      rbxToast(list[key] ? "İstek listesine eklendi. Hedef fiyatı eklenti menüsünden ayarlayabilirsin." : "Listeden çıkarıldı");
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
      for (const text of [`Değer: ${rbxNum(roli.value)} R$`, `RAP: ${rbxNum(roli.rap)} R$`, roli.demand && `Talep: ${roli.demand}`, roli.projected && "Şişirilmiş fiyat", roli.rare && "Nadir"]) {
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
