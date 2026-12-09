// Profil sayfasinda isim altina istatistik kutusu ekler:
// hesap yasi, eski isimler, durum, avatar degeri, limited RAP, son rozet, gruplar, oyunlar, premium
(() => {
  let csrf = "";
  const getJson = (url) =>
    fetch(url, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const postJson = async (url, body) => {
    csrf ||= document.querySelector("meta[name='csrf-token']")?.dataset.token || "";
    try {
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
      return r.ok ? r.json() : null;
    } catch {
      return null;
    }
  };
  const n = (x) => x.toLocaleString("tr-TR");
  const gameUrl = (placeId) => placeId && `https://www.roblox.com/games/${placeId}`;

  // Her istatistik: string | [metin, link] | null (null = gosterme)
  const STATUS = ["⚫ Çevrimdışı", "🔵 Sitede", "🟢 Oyunda", "🟠 Studio'da"];
  const status = async (id) => {
    const p = (await postJson("https://presence.roblox.com/v1/presence/users", { userIds: [+id] }))?.userPresences?.[0];
    if (!p) return null;
    const s = STATUS[p.userPresenceType] || STATUS[0];
    if (p.userPresenceType === 2 && p.lastLocation) return [`${s}: ${p.lastLocation}`, gameUrl(p.rootPlaceId || p.placeId)];
    return s;
  };

  const details = async (items) => {
    const out = [];
    for (let i = 0; i < items.length; i += 100) {
      out.push(...((await postJson("https://catalog.roblox.com/v1/catalog/items/details", { items: items.slice(i, i + 100) }))?.data || []));
    }
    return out;
  };
  // limited'larda guncel piyasa fiyati, digerlerinde magaza fiyati
  const priceOf = (x) =>
    x.itemRestrictions?.some((r) => /Limited|Collectible/.test(r)) ? x.lowestPrice || x.price || 0 : x.price || 0;

  const avatarValue = async (id) => {
    const ids = (await getJson(`https://avatar.roblox.com/v1/users/${id}/currently-wearing`))?.assetIds || [];
    if (!ids.length) return null;
    let total = 0;
    let offsale = 0;
    const loose = []; // fiyati olmayanlar: genelde bundle parcasi
    for (const a of await details(ids.map((x) => ({ itemType: "Asset", id: x })))) {
      const price = priceOf(a);
      if (price > 0) total += price;
      else if (a.price === undefined) loose.push(a.id);
      else if (a.priceStatus === "Off Sale") offsale++;
    }

    const bundles = new Set();
    const covered = new Set();
    for (const assetId of loose.slice(0, 12)) {
      if (covered.has(assetId)) continue;
      const b = (await getJson(`https://catalog.roblox.com/v1/assets/${assetId}/bundles?limit=10`))?.data?.[0];
      if (!b) continue;
      for (const it of b.items || []) covered.add(it.id);
      bundles.add(b.id);
    }
    for (const b of await details([...bundles].map((x) => ({ itemType: "Bundle", id: x })))) {
      const price = priceOf(b);
      if (price > 0) total += price;
      else if (b.priceStatus === "Off Sale") offsale++;
    }
    return `Avatar: ${n(total)} R$${offsale ? ` (+${offsale} satışta değil)` : ""}`;
  };

  const limitedRap = async (id) => {
    let sum = 0;
    let count = 0;
    let cursor = "";
    for (let i = 0; i < 10; i++) {
      const d = await getJson(
        `https://inventory.roblox.com/v1/users/${id}/assets/collectibles?limit=100&sortOrder=Asc${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`
      );
      if (!d) break; // envanter gizli veya hata
      for (const x of d.data || []) {
        sum += x.recentAveragePrice || 0;
        count++;
      }
      cursor = d.nextPageCursor;
      if (!cursor) break;
    }
    return count ? `Limited: ${count} adet · ${n(sum)} R$ RAP` : null;
  };

  const lastBadge = async (id) => {
    const b = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=10&sortOrder=Desc`))?.data?.[0];
    if (!b) return null;
    const when = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges/awarded-dates?badgeIds=${b.id}`))?.data?.[0]?.awardedDate;
    const game = b.awardingUniverse?.name || b.name;
    return [`Son rozet: ${game}${when ? ` (${rbxAgo(when)})` : ""}`, gameUrl(b.awardingUniverse?.rootPlaceId)];
  };

  const groups = async (id) => {
    const d = (await getJson(`https://groups.roblox.com/v1/users/${id}/groups/roles`))?.data;
    if (!d?.length) return null;
    const owned = d.filter((g) => g.group?.owner?.userId === +id).length;
    return `${d.length} grup${owned ? ` (${owned} tanesinin sahibi)` : ""}`;
  };

  const games = async (id) => {
    const d = (await getJson(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`))?.data;
    if (!d?.length) return null;
    const visits = d.reduce((s, g) => s + (g.placeVisits || 0), 0);
    return `${d.length}${d.length === 50 ? "+" : ""} oyun · ${n(visits)} ziyaret`;
  };

  const premium = async (id) =>
    (await getJson(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`)) === true ? "⭐ Premium" : null;

  const STATS = [status, avatarValue, limitedRap, lastBadge, groups, games, premium];

  const cache = new Map(); // userId -> { base, extra }: Roblox sayfayi yeniden cizerse tekrar istek atmamak icin
  const load = (id) => {
    if (!cache.has(id)) {
      cache.set(id, {
        base: Promise.all([
          getJson(`https://users.roblox.com/v1/users/${id}`),
          getJson(`https://users.roblox.com/v1/users/${id}/username-history?limit=100&sortOrder=Desc`),
        ]),
        extra: STATS.map((f) => f(id).catch(() => null)),
      });
    }
    return cache.get(id);
  };

  const chip = (text, href, title) => {
    const el = document.createElement(href ? "a" : "span");
    el.textContent = text;
    if (href) el.href = href;
    if (title) el.title = title;
    el.style.cssText =
      "display:inline-block;padding:2px 8px;margin:2px 6px 2px 0;border-radius:10px;background:rgba(127,127,127,.18);color:inherit;text-decoration:none;white-space:nowrap";
    return el;
  };

  let busy = false;
  const run = async () => {
    const old = document.getElementById("rbxs-profile-info");
    if (!rbxGetSettings().profileInfo) return old?.remove();
    const m = location.pathname.match(/\/users\/(\d+)\/profile/);
    if (busy || !m || old?.dataset.userId === m[1]) return;

    busy = true;
    const { base, extra } = load(m[1]);
    const [user, hist] = await base;
    busy = false;
    if (!user) return;

    // isim basligini bul, varsa hemen altindaki @kullaniciadi satirinin altina koy
    const nameEl = rbxFindText(user.displayName);
    if (!nameEl) return;
    let anchor = nameEl;
    for (let up = nameEl.parentElement, i = 0; up && i < 4; up = up.parentElement, i++) {
      const handle = rbxFindText("@" + user.name, up);
      if (handle) {
        anchor = handle;
        break;
      }
    }

    document.getElementById("rbxs-profile-info")?.remove();
    const box = document.createElement("div");
    box.id = "rbxs-profile-info";
    box.dataset.userId = m[1];
    box.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;font-size:12px;font-weight:400;margin:6px 0";
    box.append(chip(`Hesap: ${new Date(user.created).toLocaleDateString("tr-TR")} (${rbxAgo(user.created)})`));
    const names = (hist?.data || []).map((x) => x.name).filter((x) => x !== user.name);
    if (names.length) {
      box.append(chip(`Eski isimler: ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` (+${names.length - 5})` : ""}`, null, names.join(", ")));
    }
    // sira sabit kalsin diye her istatistige yer tutucu
    for (const p of extra) {
      const slot = document.createElement("span");
      box.append(slot);
      p.then((r) => {
        if (!r) return slot.remove();
        const [text, href] = Array.isArray(r) ? r : [r];
        slot.replaceWith(chip(text, href));
      });
    }
    anchor.after(box);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", run);
})();
