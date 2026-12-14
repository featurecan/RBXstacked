// Katalogda sahip olunan item ve bundle'lari isaretler
(() => {
  const KEY = "rbxs-owned";
  const cache = (() => {
    try {
      return new Map(Object.entries(JSON.parse(sessionStorage.getItem(KEY) || "{}")));
    } catch {
      return new Map();
    }
  })(); // "Asset:123" -> bool
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(cache)));

  let userIdP = null;
  const getUserId = () =>
    (userIdP ??= fetch("https://users.roblox.com/v1/users/authenticated", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((me) => me.id || null)
      .catch(() => null));

  // ayni anda en fazla 4 istek: rate limit yememek icin
  const queue = [];
  let active = 0;
  const pump = () => {
    while (active < 4 && queue.length) {
      const [fn, resolve] = queue.shift();
      active++;
      fn()
        .then(resolve, () => resolve(null))
        .finally(() => {
          active--;
          pump();
        });
    }
  };
  const limited = (fn) => new Promise((resolve) => (queue.push([fn, resolve]), pump()));

  const checkOwned = async (type, id) => {
    const key = type + ":" + id;
    if (cache.has(key)) return cache.get(key);
    const uid = await getUserId();
    if (!uid) return false;
    const owned = await limited(async () => {
      const r = await fetch(`https://inventory.roblox.com/v1/users/${uid}/items/${type}/${id}/is-owned`, { credentials: "include" });
      if (!r.ok) throw new Error(r.status);
      return (await r.json()) === true;
    });
    if (owned === null) return null; // hata: sonra tekrar dene
    cache.set(key, owned);
    save();
    return owned;
  };

  const markOwned = (card) => {
    if (card.querySelector(".rbxs-owned-badge")) return;
    const target = card.querySelector(".item-card-thumb-container, .thumbnail-2d-container") || card;
    if (getComputedStyle(target).position === "static") target.style.position = "relative";
    const badge = document.createElement("span");
    badge.className = "rbxs-owned-badge";
    badge.title = rbxT("You own this");
    badge.style.cssText =
      "position:absolute;top:6px;left:6px;width:22px;height:22px;border-radius:50%;background:#00b06f;color:#fff;font:700 13px/22px Arial;text-align:center;z-index:10;pointer-events:none";
    badge.textContent = "✓";
    target.append(badge);
  };

  const scan = () => {
    if (!rbxGetSettings().showOwned) return;
    if (!/^\/(catalog|marketplace|bundles)/.test(location.pathname)) return;
    for (const a of document.querySelectorAll("a[href*='/catalog/'], a[href*='/bundles/']")) {
      const card = a.closest("li, .item-card, [class*='item-card-container']");
      if (!card || card.dataset.rbxsOwned) continue;
      const m = a.href.match(/\/(catalog|bundles)\/(\d+)/);
      if (!m) continue;
      card.dataset.rbxsOwned = "1";
      checkOwned(m[1] === "bundles" ? "Bundle" : "Asset", m[2]).then((owned) => {
        if (owned) markOwned(card);
        else if (owned === null) delete card.dataset.rbxsOwned;
      });
    }
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(scan, 400);
  }).observe(document.documentElement, { childList: true, subtree: true });
})();
