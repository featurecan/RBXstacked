const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const openTab = (url) => chrome.tabs.create({ url });
const fmtMin = (x) => {
  const m = Math.round(x);
  return m >= 60 ? rbxT("{h}h {m}m", { h: Math.floor(m / 60), m: m % 60 }) : rbxT("{m}m", { m });
};
const muted = (box, text) => box.replaceChildren(el("div", "muted", text));
const BELL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';

// --- Sekmeler ---
const loaded = {};
const showTab = (name) => {
  for (const b of document.querySelectorAll(".tabs button")) b.classList.toggle("on", b.dataset.tab === name);
  for (const s of document.querySelectorAll(".tab")) s.classList.toggle("on", s.id === name);
  localStorage.setItem("rbxs-tab", name);
  if (!loaded[name]) (loaded[name] = true), TABS[name]();
};
rbxPageLang();
$("#ver").textContent = "v" + chrome.runtime.getManifest().version;
chrome.storage.local.get("latestVersion", ({ latestVersion }) => {
  if (!latestVersion) return;
  const up = el("button", "link-btn", rbxT("New version: v{v}", { v: latestVersion }));
  up.style.color = "#3fc679";
  up.onclick = () => openTab("https://github.com/featurecan/RBXstacked");
  $("#ver").after(up);
});
$("#openRoblox").onclick = () => openTab("https://www.roblox.com/home");
$("#openFeatures").onclick = () => openTab(chrome.runtime.getURL("welcome.html"));
for (const b of document.querySelectorAll(".tabs button")) b.onclick = () => showTab(b.dataset.tab);

const applyAccent = (c) => /^#[0-9a-f]{6}$/i.test(c) && document.documentElement.style.setProperty("--acc", c);
chrome.storage.sync.get("accent", (s) => applyAccent(s.accent));

// --- Arkadaslar ---
const friendIds = async (uid) => {
  try {
    const d = await rbxGet(`https://friends.roblox.com/v1/users/${uid}/friends`);
    if (d.data?.length) return d.data.map((x) => x.id);
  } catch {}
  const ids = [];
  let cursor = "";
  for (let i = 0; i < 10; i++) {
    const d = await rbxGet(`https://friends.roblox.com/v1/users/${uid}/friends/find?limit=50${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
    ids.push(...(d.PageItems || []).map((x) => x.id));
    cursor = d.NextCursor;
    if (!cursor) break;
  }
  return ids;
};

const loadFriends = async () => {
  const box = $("#friends");
  muted(box, rbxT("Loading..."));
  try {
    const me = await rbxGet("https://users.roblox.com/v1/users/authenticated").catch(() => null);
    if (!me?.id) return muted(box, rbxT("You're not logged in to Roblox."));
    const { watchFriends = [] } = await chrome.storage.sync.get("watchFriends");
    const watch = new Set(watchFriends);
    const ids = [...new Set([...(await friendIds(me.id)), ...watchFriends])];
    const pres = [];
    for (let i = 0; i < ids.length; i += 50) {
      pres.push(...((await rbxPost("https://presence.roblox.com/v1/presence/users", { userIds: ids.slice(i, i + 50) })).userPresences || []));
    }
    const inGame = pres.filter((p) => p.userPresenceType === 2);
    const online = pres.filter((p) => p.userPresenceType === 1 || p.userPresenceType === 3).slice(0, 20);
    const watchedOff = pres.filter((p) => watch.has(p.userId) && p.userPresenceType === 0);
    const shown = [...inGame, ...online, ...watchedOff];
    if (!shown.length) return muted(box, rbxT("None of your friends are online."));

    const uids = shown.map((p) => p.userId);
    const [users, heads] = await Promise.all([
      rbxPost("https://users.roblox.com/v1/users", { userIds: uids, excludeBannedUsers: false }).catch(() => ({ data: [] })),
      rbxThumbs("User", uids, "48x48"),
    ]);
    const name = new Map((users.data || []).map((u) => [u.id, u.displayName || u.name]));

    const row = (p) => {
      const r = el("div", "item");
      const img = el("img");
      if (heads.get(p.userId)) img.src = heads.get(p.userId);
      const dot = el("span", "dot " + (p.userPresenceType === 2 ? "g" : p.userPresenceType === 0 ? "o" : "w"));
      const info = el("div", "info");
      info.append(el("b", null, name.get(p.userId) || String(p.userId)));
      info.append(el("span", null, p.userPresenceType === 2 ? p.lastLocation || rbxT("Hidden game") : p.userPresenceType === 3 ? rbxT("In Studio") : p.userPresenceType === 1 ? rbxT("Online") : rbxT("Offline")));
      info.onclick = () => openTab(`https://www.roblox.com/users/${p.userId}/profile`);
      const bell = el("button", "bell" + (watch.has(p.userId) ? " on" : ""));
      bell.innerHTML = BELL;
      bell.title = rbxT("Notify when they play");
      bell.onclick = async () => {
        watch.has(p.userId) ? watch.delete(p.userId) : watch.add(p.userId);
        await chrome.storage.sync.set({ watchFriends: [...watch].slice(-100) });
        bell.classList.toggle("on", watch.has(p.userId));
      };
      r.append(img, dot, info, bell);
      if (p.userPresenceType === 2) {
        const page = p.rootPlaceId || p.placeId;
        const join = el("button", "btn", page ? rbxT("Join") : rbxT("Hidden"));
        join.disabled = !page;
        join.onclick = () => openTab(`https://www.roblox.com/games/${page}${p.gameId && p.placeId ? `#rbxs-join=${p.placeId}:${p.gameId}` : ""}`);
        r.append(join);
      }
      return r;
    };

    box.replaceChildren();
    for (const [label, list] of [[`${rbxT("In game")} (${inGame.length})`, inGame], [`${rbxT("Online")} (${online.length})`, online], [rbxT("Notifications on"), watchedOff]]) {
      if (!list.length) continue;
      box.append(el("div", "sec", label));
      for (const p of list) box.append(row(p));
    }
  } catch (e) {
    muted(box, rbxT("Couldn't load friends") + " (" + e.message + ")");
  }
};

// --- Favori oyunlar ---
const loadFavs = async (force = false) => {
  const box = $("#favs");
  const [sync, loc] = await Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get("disabledFlags")]);
  const s = rbxApplyFlags({ ...RBX_DEFAULTS, ...sync }, loc?.disabledFlags);
  if (!s.favoriteGames) return muted(box, rbxT("Favorite games quick launch is off (turn it on in Settings)."));

  muted(box, rbxT("Loading..."));
  const res = await rbxFavoriteGames({ force });
  if (res.status === "logged_out") return muted(box, rbxT("You're not logged in to Roblox."));
  if (res.status === "error") return muted(box, rbxT("Couldn't load favorite games.") + (res.error ? ` (${res.error})` : ""));

  box.replaceChildren();
  const head = el("div", "row");
  head.style.borderBottom = "none";
  head.append(el("span", null, rbxT("{n} favorites", { n: res.items.length })));
  const refresh = el("button", "btn ghost", "↻");
  refresh.title = rbxT("Refresh list");
  refresh.onclick = () => loadFavs(true);
  head.append(refresh);
  box.append(head);

  if (res.status === "empty") return box.append(el("div", "muted", rbxT("No favorite games yet.")));

  for (const g of res.items) {
    const r = el("div", "item");
    const img = el("img", "sq");
    if (g.icon) img.src = g.icon;
    const info = el("div", "info");
    info.append(el("b", null, g.name), el("span", null, g.creator ? rbxT("By {name}", { name: g.creator }) : rbxT("Favorite game")));
    info.onclick = () => openTab(`https://www.roblox.com/games/${g.placeId}`);
    const join = el("button", "btn", rbxT("Join"));
    join.onclick = () => openTab(`https://www.roblox.com/games/${g.placeId}#rbxs-join=${g.placeId}`);
    r.append(img, info, join);
    box.append(r);
  }
};

// --- Oynama suresi ---
const loadTime = async () => {
  const box = $("#time");
  const { playtime = {}, playDaily = {} } = await chrome.storage.local.get(["playtime", "playDaily"]);
  const s = { ...RBX_DEFAULTS, ...(await chrome.storage.sync.get(null)) };
  box.replaceChildren();
  if (!s.playtime) box.append(el("div", "muted", rbxT("Playtime tracking is off (turn it on in Settings).")));

  const day = (offset) => new Date(Date.now() - offset * 864e5).toLocaleDateString("sv");
  const week = [...Array(7)].map((_, i) => day(6 - i));
  const total = Object.values(playtime).reduce((a, g) => a + g.minutes, 0);
  const cards = el("div", "cards");
  for (const [label, v] of [[rbxT("Today"), playDaily[day(0)] || 0], [rbxT("This week"), week.reduce((a, d) => a + (playDaily[d] || 0), 0)], [rbxT("Total"), total]]) {
    const c = el("div", "card");
    c.append(el("small", null, label), el("b", null, fmtMin(v)));
    cards.append(c);
  }
  box.append(cards);

  const max = Math.max(1, ...week.map((d) => playDaily[d] || 0));
  const chart = el("div", "chart");
  for (const d of week) {
    const col = el("div");
    const bar = el("i");
    bar.style.height = `${((playDaily[d] || 0) / max) * 100}%`;
    bar.title = fmtMin(playDaily[d] || 0);
    col.append(bar, el("span", null, new Date(d).toLocaleDateString(rbxLocale(), { weekday: "short" })));
    chart.append(col);
  }
  box.append(chart);

  const games = Object.values(playtime).sort((a, b) => b.minutes - a.minutes).slice(0, 15);
  box.append(el("div", "sec", rbxT("Most played")));
  if (!games.length) return box.append(el("div", "muted", rbxT("Nothing yet. Play Roblox; every minute counts while the browser is open.")));
  const icons = await rbxThumbs("Game", games.map((g) => g.universeId).filter(Boolean), "50x50");
  const top = games[0].minutes;
  for (const g of games) {
    const r = el("div", "item");
    const bar = el("div", "bar");
    bar.style.width = `${(g.minutes / top) * 100}%`;
    const img = el("img", "sq");
    if (icons.get(g.universeId)) img.src = icons.get(g.universeId);
    const info = el("div", "info");
    info.append(el("b", null, g.name), el("span", null, `Son: ${rbxAgo(g.last)}`));
    if (g.placeId) info.onclick = () => openTab(`https://www.roblox.com/games/${g.placeId}`);
    r.append(bar, img, info, el("div", "price", fmtMin(g.minutes)));
    box.append(r);
  }
  const reset = el("button", "btn ghost", rbxT("Reset"));
  reset.style.marginTop = "10px";
  reset.onclick = async () => {
    if (!confirm(rbxT("Delete all playtime records?"))) return;
    await chrome.storage.local.remove(["playtime", "playDaily"]);
    loadTime();
  };
  box.append(reset);
};

// --- Istek listesi ---
const loadWish = async () => {
  const box = $("#wish");
  const { wishlist = {} } = await chrome.storage.local.get("wishlist");
  const list = Object.entries(wishlist);
  box.replaceChildren();
  const head = el("div", "row");
  head.style.borderBottom = "none";
  head.append(el("span", null, rbxT("{n} items · checked every 5 minutes", { n: list.length })));
  const check = el("button", "btn ghost", rbxT("Check now"));
  check.onclick = () => {
    check.disabled = true;
    check.textContent = "...";
    chrome.runtime.sendMessage({ type: "rbxs-check-prices" }, () => loadWish());
  };
  head.append(check);
  box.append(head);
  if (!list.length) return box.append(el("div", "muted", rbxT("Your list is empty. Press “Add to wishlist” on an item page.")));

  const ids = (t) => list.filter(([, w]) => w.type === t).map(([, w]) => w.id);
  const [assetT, bundleT] = await Promise.all([rbxThumbs("Asset", ids("Asset"), "110x110"), rbxThumbs("Bundle", ids("Bundle"), "150x150")]);
  for (const [key, w] of list) {
    const r = el("div", "item");
    const img = el("img", "sq");
    const src = (w.type === "Bundle" ? bundleT : assetT).get(w.id);
    if (src) img.src = src;
    const info = el("div", "info");
    info.append(el("b", null, w.name), el("span", null, w.checked ? `${rbxT("Checked")}: ${rbxAgo(w.checked)}` : rbxT("Not checked yet")));
    info.onclick = () => openTab(`https://www.roblox.com/${w.type === "Bundle" ? "bundles" : "catalog"}/${w.id}`);
    const price = el("div", "price" + (w.onSale ? "" : " off"), w.onSale ? `${rbxNum(w.price)} R$` : rbxT("Off sale"));
    const target = el("input", "target");
    target.type = "number";
    target.min = "0";
    target.placeholder = rbxT("Target");
    target.title = rbxT("Notify at or below this price");
    if (w.target) target.value = w.target;
    target.onchange = async () => {
      const { wishlist: cur = {} } = await chrome.storage.local.get("wishlist");
      if (cur[key]) cur[key].target = Math.max(0, +target.value || 0);
      await chrome.storage.local.set({ wishlist: cur });
    };
    const del = el("button", "bell on", "✕");
    del.title = rbxT("Remove from list");
    del.onclick = async () => {
      const { wishlist: cur = {} } = await chrome.storage.local.get("wishlist");
      delete cur[key];
      await chrome.storage.local.set({ wishlist: cur });
      r.remove();
    };
    r.append(img, info, price, target, del);
    box.append(r);
  }
};

// --- Ayarlar ---
const GROUPS = [
  ["Games and servers", { pagedServers: "Paged server list", gameStats: "Game stats", hideGames: "Hide games", favoriteGames: "Favorite games quick launch" }],
  ["Profile and social", { profileInfo: "Profile stats", profileBadges: "Profile badges", friendNotify: "Notify when a friend joins a game", notifyAllFriends: "For all friends (first 200)", playtime: "Playtime tracking" }],
  ["Market and trading", {
    tradeValues: "Trade values (Rolimons)",
    tradeNotify: "New trade offer notification",
    tradeGuard: "Bad trade warning",
    priceAlerts: "Wishlist + price alerts",
    itemPreview: "Item preview (on hover)",
    showOwned: "Mark items you own",
    itemInfo: "Item sales/date info",
    robuxCash: "Show Robux → cash",
    robuxSummary: "Robux summary",
  }],
  ["Avatar", { avatarStack: "Avatar stacking", outfits: "Unlimited outfit saving", avatarTools: "Avatar editor tools" }],
  ["Interface", {
    quickSearch: "Ctrl+K quick search",
    hideAds: "Hide ads",
    sidebarOpen: "Keep left menu open",
    minimizeChat: "Minimize chat",
    compactBadges: "Compact badge stats",
    higherRobux: "Exact Robux count",
    fastSearch: "Fast user search",
    copyId: "Right-click: copy ID",
    debugMode: "Debug mode",
    updateCheck: "Update check (GitHub)",
  }],
];

const loadSettings = async () => {
  const box = $("#settings");
  const s = { ...RBX_DEFAULTS, ...(await chrome.storage.sync.get(null)) };
  box.replaceChildren();
  const set = (key, v) => chrome.storage.sync.set({ [key]: v }).catch((e) => alert(rbxT("Couldn't save setting (sync storage may be full):") + " " + e.message));

  const look = el("div", "group");
  const lr = el("div", "row");
  const names = { default: "Roblox default", amoled: "AMOLED black", glass: "Liquid glass" };
  const lt = el("span", null, `${rbxT("Theme")}: ${rbxT(names[s.theme] || names.default)}`);
  const open = el("button", "btn", rbxT("Theme and background"));
  open.onclick = () => chrome.runtime.openOptionsPage();
  lr.append(lt, open);
  const langRow = el("div", "row");
  const lang = el("select");
  for (const [v, l] of [["auto", rbxT("Auto")], ["en", "English"], ["tr", "Türkçe"]]) {
    const o = el("option", null, l);
    o.value = v;
    lang.append(o);
  }
  lang.value = s.lang || "auto";
  lang.onchange = async () => {
    await chrome.storage.sync.set({ lang: lang.value });
    localStorage.setItem("rbxs-lang", lang.value);
    location.reload();
  };
  langRow.append(el("span", null, rbxT("Language")), lang);
  look.append(lr, langRow);
  box.append(el("div", "sec", rbxT("Appearance")), look);

  for (const [title, items] of GROUPS) {
    const g = el("div", "group");
    for (const [key, label] of Object.entries(items)) {
      const r = el("div", "row");
      const t = el("div", "toggle" + (s[key] ? " on" : ""));
      t.onclick = () => {
        s[key] = !s[key];
        t.classList.toggle("on", s[key]);
        set(key, s[key]);
        if (key === "favoriteGames") loaded.favs = false;
      };
      r.append(el("span", null, rbxT(label)), t);
      if (key === "robuxCash") {
        const rate = el("select");
        for (const [v, l] of [["499-500", "$4.99/500"], ["999-1000", "$9.99/1000"], ["1999-2000", "$19.99/2000"], ["380-1000", "DevEx $3.80/1000"]]) {
          const o = el("option", null, l);
          o.value = v;
          rate.append(o);
        }
        rate.value = s.cashRate;
        if (!rate.value) rate.value = RBX_DEFAULTS.cashRate;
        rate.onchange = () => set("cashRate", rate.value);
        r.insertBefore(rate, t);
        const cur = el("select");
        for (const c of ["USD", "TRY", "EUR", "GBP", "AZN", "BRL", "RUB", "PLN"]) {
          const o = el("option", null, c);
          o.value = c;
          cur.append(o);
        }
        cur.value = s.cashCurrency || "USD";
        cur.title = rbxT("Currency. Rate updates daily (Rates By Exchange Rate API)");
        cur.onchange = async () => {
          if (cur.value === "USD") return chrome.storage.sync.set({ cashCurrency: "USD", cashFx: 1 });
          try {
            const d = await (await fetch("https://open.er-api.com/v6/latest/USD")).json();
            const fx = d?.rates?.[cur.value];
            if (!fx) throw new Error("kur yok");
            await chrome.storage.sync.set({ cashCurrency: cur.value, cashFx: fx });
            await chrome.storage.local.set({ fxAt: Date.now() });
          } catch (e) {
            alert(rbxT("Couldn't get exchange rate: ") + e.message);
            cur.value = s.cashCurrency || "USD";
          }
        };
        r.insertBefore(cur, t);
      }
      if (key === "friendNotify") {
        const iv = el("select");
        for (const [v, l] of [[30, "30 sn"], [60, "1 dk"], [120, "2 dk"], [300, "5 dk"]]) {
          const o = el("option", null, l);
          o.value = v;
          iv.append(o);
        }
        iv.value = s.friendInterval || 30;
        iv.title = rbxT("How often to check");
        iv.onchange = () => set("friendInterval", +iv.value);
        r.insertBefore(iv, t);
      }
      if (key === "hideGames") {
        const listBtn = el("button", "btn ghost", rbxT("Open list"));
        listBtn.onclick = () => chrome.runtime.openOptionsPage();
        r.insertBefore(listBtn, t);
      }
      g.append(r);
    }
    box.append(el("div", "sec", rbxT(title)), g);
  }
  const test = el("div", "group");
  const tr = el("div", "row");
  const tBtn = el("button", "btn ghost", rbxT("Test notification"));
  const tOut = el("span", null, rbxT("Are notifications working?"));
  tOut.style.cssText = "font-size:12px;color:var(--sub)";
  tBtn.onclick = () =>
    chrome.runtime.sendMessage({ type: "rbxs-test" }, (r) => {
      tOut.textContent = r?.id ? rbxT("Account visible · watching {n}", { n: r.watch }) : rbxT("Background can't see your account!");
    });
  tr.append(tOut, tBtn);
  test.append(tr);
  box.append(el("div", "sec", rbxT("Notification test")), test);
  box.append(el("div", "muted", rbxT("Most settings apply instantly; if not, reload the page.")));
};

const TABS = { friends: loadFriends, favs: loadFavs, time: loadTime, wish: loadWish, settings: loadSettings };
showTab(TABS[localStorage.getItem("rbxs-tab")] ? localStorage.getItem("rbxs-tab") : "friends");
