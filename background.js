// Arka plan: ID kopyala menusu, server katilim, Rolimons cache, oynama suresi, arkadas ve fiyat bildirimleri
if (typeof RBX_DEFAULTS === "undefined" && typeof importScripts === "function") importScripts("js/settings.js", "js/i18n.js");
// Dil ayari (arka planda localStorage yok)
chrome.storage.sync.get("lang", (s) => (rbxLangSet = s.lang || "auto"));
chrome.storage.onChanged.addListener((ch, area) => area === "sync" && ch.lang && (rbxLangSet = ch.lang.newValue || "auto"));

const PATTERNS = [
  /roblox\.com\/(?:catalog|bundles)\/(\d+)/,
  /roblox\.com\/games\/(\d+)/,
  /roblox\.com\/users\/(\d+)/,
  /roblox\.com\/(?:communities|groups)\/(\d+)/,
];

const TICK_MIN = 0.5; // 30 sn
const setup = () => chrome.alarms.create("rbxs-tick", { periodInMinutes: TICK_MIN });

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
  chrome.contextMenus.create(
    {
      id: "rbxs-copyid",
      title: chrome.i18n.getMessage("copyId") || "Copy ID",
      contexts: ["link"],
      targetUrlPatterns: ["*://*.roblox.com/*"],
    },
    () => chrome.runtime.lastError
  );
  setup();
  wishInit().catch(() => {});
  checkUpdate().catch(() => {});
  fetchFlags();
});
chrome.runtime.onStartup.addListener(() => {
  setup();
  fetchFlags();
});
chrome.alarms.get("rbxs-tick", (a) => (!a || a.periodInMinutes !== TICK_MIN) && setup());

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "rbxs-copyid" || !tab?.id) return;
  if (!(await settings()).copyId) return;
  const url = info.linkUrl || "";
  const m = PATTERNS.map((p) => url.match(p)).find(Boolean);
  if (!m) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (id) =>
      navigator.clipboard.writeText(id).catch(() => {
        try {
          const ta = document.createElement("textarea");
          ta.value = id;
          ta.style.cssText = "position:fixed;opacity:0";
          document.body.append(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        } catch {}
      }),
    args: [m[1]],
  });
});

// --- Roblox API ---
let csrf = "";
const rget = async (url) => {
  const r = await fetch(url, { credentials: "include" });
  if (!r.ok) throw new Error(r.status);
  return r.json();
};
const rpost = async (url, body) => {
  const go = () =>
    fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-csrf-token": csrf },
      body: JSON.stringify(body),
    });
  let r = await go();
  if (r.status === 403 && r.headers.get("x-csrf-token")) {
    csrf = r.headers.get("x-csrf-token");
    r = await go();
  }
  if (!r.ok) throw new Error(r.status);
  return r.json();
};
const settings = async () => {
  const [sync, loc] = await Promise.all([chrome.storage.sync.get(null), chrome.storage.local.get("disabledFlags")]);
  return rbxApplyFlags({ ...RBX_DEFAULTS, ...sync }, loc?.disabledFlags);
};

const myId = async () => {
  const { me } = await chrome.storage.session.get("me");
  if (me) return me;
  const d = await rget("https://users.roblox.com/v1/users/authenticated").catch(() => null);
  if (d?.id) await chrome.storage.session.set({ me: d.id });
  return d?.id || null;
};

// --- Rolimons (30 dk cache) ---
let roli = null;
const rolimons = async () => {
  const fresh = (c) => c && Date.now() - c.t < 30 * 60e3;
  if (fresh(roli)) return roli.items;
  const { roliCache } = await chrome.storage.local.get("roliCache");
  if (fresh(roliCache)) return (roli = roliCache).items;
  for (const url of ["https://api.rolimons.com/items/v1/itemdetails", "https://www.rolimons.com/itemapi/itemdetails"]) {
    try {
      const d = await (await fetch(url)).json();
      if (d?.items) {
        roli = { t: Date.now(), items: d.items };
        await chrome.storage.local.set({ roliCache: roli });
        return roli.items;
      }
    } catch {}
  }
  return roliCache?.items || null;
};

// --- Bildirimler: id icinde acilacak link tasinir ---
// Acik Roblox sekmelerine de haber ver: sayfadaki avatar konusma balonuyla soyler
const notify = (title, message, url, kind = "info") => {
  const opts = { type: "basic", iconUrl: "icon128.png", title, message };
  if (!chrome.runtime.getURL("").startsWith("moz-extension:")) opts.priority = 1;
  chrome.notifications.create(`rbxs|${Date.now()}|${url || ""}`, opts);
  chrome.tabs
    .query({ url: "*://*.roblox.com/*" })
    .then((tabs) => tabs.forEach((t) => chrome.tabs.sendMessage(t.id, { type: "rbxs-event", kind, title, message, url }).catch(() => {})))
    .catch(() => {});
};

// Rozetler icin yerel sayaclar
const bump = async (k) => {
  const { achv = {} } = await chrome.storage.local.get("achv");
  achv[k] = (achv[k] || 0) + 1;
  await chrome.storage.local.set({ achv });
};

chrome.notifications.onClicked.addListener((id) => {
  const url = id.split("|").slice(2).join("|");
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

const today = () => new Date().toLocaleDateString("sv"); // YYYY-MM-DD

// Kendi presence'in oyundaysa o oyuna tick suresi kadar ekle
const trackPlaytime = async () => {
  const id = await myId();
  if (!id) return;
  const p = (await rpost("https://presence.roblox.com/v1/presence/users", { userIds: [id] })).userPresences?.[0];
  if (p?.userPresenceType !== 2) return;
  const key = p.universeId || p.rootPlaceId || p.lastLocation || "bilinmeyen";
  const { playtime = {}, playDaily = {} } = await chrome.storage.local.get(["playtime", "playDaily"]);
  const g = (playtime[key] ||= { minutes: 0 });
  g.minutes += TICK_MIN;
  g.name = p.lastLocation || g.name || rbxT("Unknown game");
  g.placeId = p.rootPlaceId || p.placeId || g.placeId;
  g.universeId = p.universeId || g.universeId;
  g.last = Date.now();
  const d = today();
  playDaily[d] = (playDaily[d] || 0) + TICK_MIN;
  for (const k of Object.keys(playDaily).sort().slice(0, -30)) delete playDaily[k];
  await chrome.storage.local.set({ playtime, playDaily });
};

// Takip edilen arkadas oyuna girince / oyun degistirince bildir
// Tum arkadaslar secenegi: liste 30 dk saklanir, en fazla 200 kisi (istek siniri)
const allFriends = async () => {
  const { friendList } = await chrome.storage.session.get("friendList");
  if (friendList && Date.now() - friendList.t < 30 * 60e3) return friendList.ids;
  const id = await myId();
  if (!id) return [];
  const ids = ((await rget(`https://friends.roblox.com/v1/users/${id}/friends`)).data || []).map((x) => x.id).slice(0, 200);
  await chrome.storage.session.set({ friendList: { t: Date.now(), ids } });
  return ids;
};

const checkFriends = async (all) => {
  const { watchFriends = [] } = await chrome.storage.sync.get("watchFriends");
  const ids = all ? [...new Set([...watchFriends, ...(await allFriends())])].slice(0, 200) : watchFriends.slice(0, 100);
  if (!ids.length) return;
  const pres = [];
  for (let i = 0; i < ids.length; i += 100) pres.push(...((await rpost("https://presence.roblox.com/v1/presence/users", { userIds: ids.slice(i, i + 100) })).userPresences || []));
  const { prevPresence = {} } = await chrome.storage.local.get("prevPresence");
  const next = {};
  const fire = [];
  for (const p of pres) {
    const key = p.userPresenceType === 2 ? "g" + (p.rootPlaceId || "") : String(p.userPresenceType);
    next[p.userId] = key;
    const prev = prevPresence[p.userId];
    if (prev !== undefined && prev !== key && key.startsWith("g")) fire.push(p);
  }
  await chrome.storage.local.set({ prevPresence: next });
  if (!fire.length) return;
  const users = await rpost("https://users.roblox.com/v1/users", { userIds: fire.map((p) => p.userId) }).catch(() => ({ data: [] }));
  const names = new Map((users.data || []).map((u) => [u.id, u.displayName || u.name]));
  for (const p of fire) {
    const page = p.rootPlaceId || p.placeId;
    const url = page
      ? `https://www.roblox.com/games/${page}${p.placeId && p.gameId ? `#rbxs-join=${p.placeId}:${p.gameId}` : ""}`
      : `https://www.roblox.com/users/${p.userId}/profile`;
    notify(rbxT("{name} joined a game", { name: names.get(p.userId) || rbxT("Your friend") }), rbxT("{game} · click to join", { game: p.lastLocation || rbxT("A game") }), url, "friend");
  }
};

// Robux -> nakit icin doviz kuru (exchangerate-api.com, ucretsiz, anahtarsiz). Sadece USD kurlari cekilir.
const refreshFx = async (s) => {
  if (!s.cashCurrency || s.cashCurrency === "USD") return;
  const { fxAt = 0 } = await chrome.storage.local.get("fxAt");
  if (Date.now() - fxAt < 12 * 3600e3) return;
  const d = await (await fetch("https://open.er-api.com/v6/latest/USD")).json();
  const rate = d?.rates?.[s.cashCurrency];
  if (rate) await chrome.storage.sync.set({ cashFx: rate });
  await chrome.storage.local.set({ fxAt: Date.now() });
};

// GitHub'daki manifest surumu buradakinden yeniyse popup'ta goster
const REPO = "featurecan/RBXstacked";
const newer = (a, b) => {
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
const checkUpdate = async () => {
  const m = await (await fetch(`https://raw.githubusercontent.com/${REPO}/master/manifest.json`, { cache: "no-store" })).json();
  const mine = chrome.runtime.getManifest().version;
  await chrome.storage.local.set({ latestVersion: m?.version && newer(m.version, mine) ? m.version : null });
};

const FLAGS_URL = `https://raw.githubusercontent.com/${REPO}/master/flags.json`;
const fetchFlags = async () => {
  try {
    const r = await fetch(FLAGS_URL, { cache: "no-store" });
    if (!r.ok) return null;
    const list = rbxParseFlags(await r.json());
    if (!list) return null;
    await chrome.storage.local.set({ disabledFlags: list });
    return list;
  } catch {
    return null;
  }
};

// Istek listesi cihazlar arasi: sync'te sadece [tur, id, hedef] tutulur (kota), fiyat bilgisi her cihazda yerel
const wishCompact = (wishlist) => Object.values(wishlist).slice(0, 200).map((w) => [w.type, w.id, w.target || 0]);
let wishSyncing = false;
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (wishSyncing || !((area === "local" && ch.wishlist) || (area === "sync" && ch.wishSync))) return;
  wishSyncing = true;
  try {
    if (area === "local" && ch.wishlist) {
      const next = wishCompact(ch.wishlist.newValue || {});
      const { wishSync } = await chrome.storage.sync.get("wishSync");
      if (JSON.stringify(next) !== JSON.stringify(wishSync)) await chrome.storage.sync.set({ wishSync: next });
    } else if (area === "sync" && ch.wishSync) {
      const list = ch.wishSync.newValue || [];
      const { wishlist = {} } = await chrome.storage.local.get("wishlist");
      const keep = {};
      for (const [type, id, target] of list) {
        const k = type + ":" + id;
        keep[k] = { ...(wishlist[k] || { type, id, name: rbxT("Loading"), price: 0, onSale: false, added: Date.now() }), target };
      }
      if (JSON.stringify(keep) !== JSON.stringify(wishlist)) await chrome.storage.local.set({ wishlist: keep });
    }
  } catch {}
  wishSyncing = false;
});
// Ilk kurulumda: sync'te liste varsa onu al, yoksa yereli yukle
const wishInit = async () => {
  const [{ wishSync }, { wishlist = {} }] = await Promise.all([chrome.storage.sync.get("wishSync"), chrome.storage.local.get("wishlist")]);
  if (wishSync?.length) {
    for (const [type, id, target] of wishSync) {
      const k = type + ":" + id;
      wishlist[k] = { ...(wishlist[k] || { type, id, name: rbxT("Loading"), price: 0, onSale: false, added: Date.now() }), target };
    }
    await chrome.storage.local.set({ wishlist });
  } else if (Object.keys(wishlist).length) await chrome.storage.sync.set({ wishSync: wishCompact(wishlist) });
};

// Yeni gelen trade teklifi: bekleyen sayisi artinca bildir
const checkTrades = async () => {
  const { count } = await rget("https://trades.roblox.com/v1/trades/inbound/count");
  const { tradeCount } = await chrome.storage.local.get("tradeCount");
  await chrome.storage.local.set({ tradeCount: count });
  if (tradeCount != null && count > tradeCount) {
    notify(rbxT("New trade offer"), rbxT("You have {n} pending offers", { n: count }), "https://www.roblox.com/trades", "trade");
  }
};

// Istek listesi: fiyat dusunce, satisa cikinca veya hedef fiyata inince bildir
const isLimited = (x) => (x.itemRestrictions || []).some((r) => /Limited|Collectible/.test(r));
const checkPrices = async () => {
  const { wishlist = {} } = await chrome.storage.local.get("wishlist");
  const list = Object.values(wishlist);
  if (!list.length) return;
  const data = [];
  for (let i = 0; i < list.length; i += 100) {
    data.push(...((await rpost("https://catalog.roblox.com/v1/catalog/items/details", { items: list.slice(i, i + 100).map((w) => ({ itemType: w.type, id: w.id })) })).data || []));
  }
  for (const x of data) {
    const w = wishlist[x.itemType + ":" + x.id];
    if (!w) continue;
    const price = isLimited(x) ? x.lowestPrice || 0 : x.price ?? 0;
    const onSale = isLimited(x) ? price > 0 : x.priceStatus !== "Off Sale" && x.price != null;
    const url = `https://www.roblox.com/${w.type === "Bundle" ? "bundles" : "catalog"}/${w.id}`;
    let alert = null;
    if (onSale && !w.onSale) alert = [rbxT("Now on sale"), `${x.name}: ${price} R$`];
    else if (onSale && w.target && price <= w.target && !(w.price <= w.target)) alert = [rbxT("Hit your target price"), `${x.name}: ${price} R$ (${rbxT("target")} ${w.target})`];
    else if (onSale && w.onSale && price < w.price) alert = [rbxT("Price dropped"), `${x.name}: ${w.price} → ${price} R$`];
    if (alert) {
      notify(alert[0], alert[1], url, "price");
      await bump("alerts");
    }
    Object.assign(w, { name: x.name, price, onSale, checked: Date.now() });
  }
  await chrome.storage.local.set({ wishlist });
};

chrome.alarms.onAlarm.addListener(async (a) => {
  if (a.name !== "rbxs-tick") return;
  const s = await settings();
  const { tick = 0, pauseUntil = 0 } = await chrome.storage.session.get(["tick", "pauseUntil"]);
  await chrome.storage.session.set({ tick: tick + 1 });
  if (Date.now() < pauseUntil) return; // Roblox istek sinirina takildik, biraz bekle
  const friendsNow = s.friendNotify && tick % Math.max(1, Math.round((s.friendInterval || 30) / 30)) === 0;
  const res = await Promise.allSettled([
    s.playtime && trackPlaytime(),
    friendsNow && checkFriends(s.notifyAllFriends),
    s.robuxCash && tick % 120 === 0 && refreshFx(s),
    s.updateCheck && tick % 720 === 0 && checkUpdate(),
    tick % 720 === 0 && fetchFlags(),
    s.priceAlerts && tick % 10 === 0 && checkPrices(),
    s.tradeNotify && tick % 4 === 0 && checkTrades(),
  ]);
  if (res.some((r) => r.status === "rejected" && String(r.reason?.message) === "429")) {
    await chrome.storage.session.set({ pauseUntil: Date.now() + 2 * 60e3 });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "rbxs-rolimons") {
    rolimons().then((items) => sendResponse({ items }), () => sendResponse({ items: null }));
    return true;
  }
  // Popup'taki test: bildirim izni + arka planin Roblox oturumunu gorup gormedigi
  if (msg.type === "rbxs-test") {
    (async () => {
      await chrome.storage.session.remove("me");
      const id = await myId();
      const { watchFriends = [] } = await chrome.storage.sync.get("watchFriends");
      const msgText = id
        ? rbxT("Background sees your account (id {id}). Watching {n} people.", { id, n: watchFriends.length })
        : rbxT("Background CAN'T see your Roblox account. In Brave, allow cookies for roblox.com.");
      notify(rbxT("RBXstacked notification test"), msgText, "");
      sendResponse({ id, watch: watchFriends.length });
    })();
    return true;
  }
  if (msg.type === "rbxs-check-prices") {
    checkPrices().then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  // 3D avatar icin three.js'i sadece gereken sekmeye yukle (her sayfaya 650 KB yuklemeyelim)
  if (msg.type === "rbxs-three" && sender.tab?.id) {
    chrome.scripting
      .executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, files: ["lib/three.min.js"] })
      .then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  // Content script sayfanin window.Roblox nesnesine erisemez; MAIN dunyada cagiriyoruz
  if (msg.type !== "rbxs-join" || !sender.tab?.id) return;
  chrome.scripting
    .executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
      world: "MAIN",
      func: (placeId, jobId) => {
        const gl = window.Roblox?.GameLauncher;
        if (jobId) {
          if (typeof gl?.joinGameInstance !== "function") return false;
          gl.joinGameInstance(Number(placeId), jobId);
          return true;
        }
        if (typeof gl?.joinMultiplayerGame !== "function") return false;
        gl.joinMultiplayerGame(Number(placeId));
        return true;
      },
      args: [msg.placeId, msg.jobId || null],
    })
    .then(([r]) => sendResponse({ ok: r?.result === true }))
    .catch(() => sendResponse({ ok: false }));
  return true;
});
