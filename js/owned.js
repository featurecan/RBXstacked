// Katalogda sahip olunan itemleri isaretler
(() => {
  let userId = null;
  const cache = new Map(); // assetId -> bool
  const pending = new Map(); // assetId -> Promise

  const getUserId = async () => {
    if (userId) return userId;
    const cached = sessionStorage.getItem("rbxs-uid");
    if (cached) return (userId = +cached);
    const me = await (await fetch("https://users.roblox.com/v1/users/authenticated", { credentials: "include" })).json();
    sessionStorage.setItem("rbxs-uid", me.id);
    return (userId = me.id);
  };

  const checkOwned = async (assetId) => {
    if (cache.has(assetId)) return cache.get(assetId);
    if (pending.has(assetId)) return pending.get(assetId);
    const p = (async () => {
      try {
        const uid = await getUserId();
        const r = await fetch(`https://inventory.roblox.com/v1/users/${uid}/items/Asset/${assetId}`, { credentials: "include" });
        const d = await r.json();
        const owned = (d.data?.length || 0) > 0;
        cache.set(assetId, owned);
        return owned;
      } catch {
        return false;
      } finally {
        pending.delete(assetId);
      }
    })();
    pending.set(assetId, p);
    return p;
  };

  const markOwned = (li) => {
    if (li.querySelector(".rbxs-owned-badge")) return;
    const thumb = li.querySelector(".item-card-thumb-container, .thumbnail-2d-container")?.parentElement || li;
    const badge = document.createElement("span");
    badge.className = "rbxs-owned-badge";
    badge.title = "Buna sahipsin";
    badge.style.cssText =
      "position:absolute;top:6px;left:6px;width:22px;height:22px;border-radius:50%;background:#00b06f;color:#fff;font:700 13px/22px Arial;text-align:center;z-index:10;pointer-events:none";
    badge.textContent = "✓";
    const target = li.querySelector(".item-card-link") || thumb;
    if (getComputedStyle(target).position === "static") target.style.position = "relative";
    target.append(badge);
  };

  const scan = () => {
    if (!rbxGetSettings().showOwned) return;
    const onShop = location.pathname.startsWith("/catalog") || location.pathname.startsWith("/marketplace");
    if (!onShop) return;
    const cards = document.querySelectorAll("li.item-card, .item-card, [class*='item-card']");
    const jobs = [];
    for (const li of cards) {
      if (li.dataset.rbxsOwnedScan) continue;
      const a = li.querySelector("a[href*='/catalog/']");
      const m = a?.href.match(/\/catalog\/(\d+)/);
      if (!m) continue;
      li.dataset.rbxsOwnedScan = "1";
      jobs.push(
        checkOwned(m[1]).then((owned) => {
          if (owned) markOwned(li);
        })
      );
    }
    if (jobs.length > 4) {
      // cok fazla kart varsa dalga dalga
      return Promise.all(jobs.slice(0, 30));
    }
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(scan, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
