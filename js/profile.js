// Profil sayfasinda isim altina istatistik kutusu ekler:
// hesap yasi, eski isimler, durum, avatar degeri, limited RAP (tiklayinca liste), son rozet, gruplar, oyunlar, premium, bildirim
(() => {
  const getJson = (url) => rbxGet(url).catch(() => null);
  const postJson = (url, body) => rbxPost(url, body).catch(() => null);
  const gameUrl = (placeId) => placeId && `https://www.roblox.com/games/${placeId}`;

  // Her istatistik: string | { text, href, onClick, title, on } | null (null = gosterme)
  const STATUS = [["Çevrimdışı", ""], ["Sitede", "b"], ["Oyunda", "g"], ["Studio'da", "o"]];
  const presenceP = new Map(); // durum ve "birlikte oynuyor" ayni istegi paylassin
  const presenceOf = (id) => {
    if (!presenceP.has(id)) presenceP.set(id, postJson("https://presence.roblox.com/v1/presence/users", { userIds: [+id] }).then((d) => d?.userPresences?.[0] || null));
    return presenceP.get(id);
  };

  const status = async (id) => {
    const p = await presenceOf(id);
    if (!p) return null;
    const [s, dot] = STATUS[p.userPresenceType] || STATUS[0];
    if (p.userPresenceType === 2 && p.lastLocation) return { text: `${s}: ${p.lastLocation}`, dot, href: gameUrl(p.rootPlaceId || p.placeId) };
    return { text: s, dot };
  };

  // Oyundaysa, kendi arkadas listesinden kimlerle ayni oyunda/serverda oldugu.
  // Roblox, senin arkadasin olmayanlarin hangi oyunda oldugunu genelde gizler: onlar "oyun gizli" sayilir.
  const friendsOf = async (id) => {
    const d = await getJson(`https://friends.roblox.com/v1/users/${id}/friends`);
    if (d?.data?.length) return d.data.map((x) => x.id);
    const ids = [];
    let cursor = "";
    for (let i = 0; i < 6; i++) {
      const p = await getJson(`https://friends.roblox.com/v1/users/${id}/friends/find?limit=50${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
      ids.push(...(p?.PageItems || []).map((x) => x.id));
      cursor = p?.NextCursor;
      if (!cursor) break;
    }
    return ids;
  };

  const openPlayingWith = (groups, names, heads) => {
    const m = rbxModal("Birlikte oynadıkları");
    for (const [label, list, sub] of groups) {
      if (!list.length) continue;
      const sec = document.createElement("div");
      sec.className = "rbxs-sec";
      sec.textContent = `${label} (${list.length})`;
      m.body.append(sec);
      for (const p of list) {
        m.body.append(
          rbxListItem({
            img: heads.get(p.userId),
            title: names.get(p.userId)?.displayName || String(p.userId),
            sub: names.get(p.userId) ? `@${names.get(p.userId).name}${sub(p)}` : sub(p),
            href: `https://www.roblox.com/users/${p.userId}/profile`,
          })
        );
      }
    }
  };

  const playingWith = async (id) => {
    const me = await presenceOf(id);
    if (me?.userPresenceType !== 2) return null;
    const ids = (await friendsOf(id)).slice(0, 300);
    if (!ids.length) return null;
    const pres = [];
    for (let i = 0; i < ids.length; i += 50) {
      pres.push(...((await postJson("https://presence.roblox.com/v1/presence/users", { userIds: ids.slice(i, i + 50) }))?.userPresences || []));
    }
    const inGame = pres.filter((p) => p.userPresenceType === 2);
    const known = me.rootPlaceId || me.placeId;
    const sameServer = me.gameId ? inGame.filter((p) => p.gameId === me.gameId) : [];
    const sameGame = known ? inGame.filter((p) => !sameServer.includes(p) && (p.rootPlaceId || p.placeId) === known) : [];
    const hidden = inGame.filter((p) => !p.rootPlaceId && !p.placeId);
    // arkadasin kendi oyunu gizliyse eslestiremeyiz: oyunu gorunen herkesi listele
    const other = known ? [] : inGame.filter((p) => !hidden.includes(p));
    const together = [...sameServer, ...sameGame];
    if (!together.length && !hidden.length && !other.length) return null;

    const shown = [...together, ...other, ...hidden].slice(0, 100);
    const [users, heads] = await Promise.all([
      postJson("https://users.roblox.com/v1/users", { userIds: shown.map((p) => p.userId), excludeBannedUsers: false }),
      rbxThumbs("User", shown.map((p) => p.userId), "48x48"),
    ]);
    const names = new Map((users?.data || []).map((u) => [u.id, u]));
    const label = (p) => names.get(p.userId)?.displayName || "?";
    const first = together.slice(0, 2).map(label).join(", ");
    const text = together.length
      ? `Birlikte oynuyor: ${first}${together.length > 2 ? ` +${together.length - 2}` : ""}${hidden.length ? ` · ${hidden.length} gizli` : ""}`
      : other.length
        ? `Oyundaki arkadaşları: ${other.length}${hidden.length ? ` · ${hidden.length} gizli` : ""}`
        : `Oyunda ${hidden.length} arkadaşı var (oyunları gizli)`;
    return {
      text: text + " ›",
      imgs: together.slice(0, 3).map((p) => heads.get(p.userId)).filter(Boolean),
      title: "Listeyi aç",
      onClick: () =>
        openPlayingWith(
          [
            ["Aynı serverda", sameServer, () => ""],
            ["Aynı oyunda, başka serverda", sameGame, () => ""],
            ["Oyundaki arkadaşları", other, (p) => (p.lastLocation ? ` · ${p.lastLocation}` : "")],
            ["Oyunda ama oyunu gizli", hidden, () => ""],
          ],
          names,
          heads
        ),
    };
  };

  const avatarValue = async (id) => {
    const ids = (await getJson(`https://avatar.roblox.com/v1/users/${id}/currently-wearing`))?.assetIds || [];
    if (!ids.length) return null;
    let total = 0;
    let offsale = 0;
    const loose = []; // fiyati olmayanlar: genelde bundle parcasi
    for (const a of await rbxCatalogDetails(ids.map((x) => ({ itemType: "Asset", id: x })))) {
      const price = rbxPriceOf(a);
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
    for (const b of await rbxCatalogDetails([...bundles].map((x) => ({ itemType: "Bundle", id: x })))) {
      const price = rbxPriceOf(b);
      if (price > 0) total += price;
      else if (b.priceStatus === "Off Sale") offsale++;
    }
    return `Avatar: ${rbxNum(total)} R$${offsale ? ` (+${offsale} satışta değil)` : ""}`;
  };

  const openLimiteds = async (list) => {
    const m = rbxModal(`Limited'lar (${list.length})`);
    m.body.innerHTML = `<div class="rbxs-empty">Yükleniyor...</div>`;
    const [roli, thumbs] = await Promise.all([rbxRolimons(), rbxThumbs("Asset", [...new Set(list.map((x) => x.assetId))], "110x110")]);
    const rows = list.map((x) => ({ ...x, roli: rbxRoliValue(roli, x.assetId) }));
    const val = (x) => x.roli?.value ?? x.recentAveragePrice ?? 0;
    const totalRap = rows.reduce((s, x) => s + (x.recentAveragePrice || 0), 0);
    const totalVal = rows.reduce((s, x) => s + val(x), 0);
    let sort = "value";
    const draw = () => {
      m.body.replaceChildren();
      const top = document.createElement("div");
      top.className = "rbxs-row";
      top.innerHTML = `<div style="flex:1"><b></b><div style="font-size:12px;opacity:.6"></div></div>`;
      top.querySelector("b").textContent = `Toplam değer: ${rbxNum(totalVal)} R$`;
      top.querySelector("div div").textContent = `RAP: ${rbxNum(totalRap)} R$${roli ? " · değerler Rolimons" : ""}`;
      for (const [k, label] of [["value", "Değer"], ["rap", "RAP"], ["name", "İsim"]]) {
        const b = document.createElement("button");
        b.className = "rbxs-btn" + (sort === k ? "" : " ghost");
        b.textContent = label;
        b.onclick = () => ((sort = k), draw());
        top.append(b);
      }
      m.body.append(top);
      const cmp = { value: (a, b) => val(b) - val(a), rap: (a, b) => (b.recentAveragePrice || 0) - (a.recentAveragePrice || 0), name: (a, b) => a.name.localeCompare(b.name) }[sort];
      for (const x of [...rows].sort(cmp)) {
        const extra = [x.serialNumber ? `#${x.serialNumber}` : "", x.roli?.demand ? `Talep: ${x.roli.demand}` : "", x.roli?.projected ? "şişirilmiş" : ""].filter(Boolean);
        m.body.append(
          rbxListItem({
            img: thumbs.get(x.assetId),
            title: x.name,
            sub: [`RAP ${rbxNum(x.recentAveragePrice)}`, ...extra].join(" · "),
            value: `${rbxShort(val(x))} R$`,
            href: `https://www.roblox.com/catalog/${x.assetId}`,
          })
        );
      }
    };
    draw();
  };

  const limitedRap = async (id) => {
    const list = [];
    let cursor = "";
    for (let i = 0; i < 10; i++) {
      const d = await getJson(
        `https://inventory.roblox.com/v1/users/${id}/assets/collectibles?limit=100&sortOrder=Asc${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`
      );
      if (!d) break; // envanter gizli veya hata
      list.push(...(d.data || []));
      cursor = d.nextPageCursor;
      if (!cursor) break;
    }
    if (!list.length) return null;
    const sum = list.reduce((s, x) => s + (x.recentAveragePrice || 0), 0);
    return { text: `Limited: ${list.length} adet · ${rbxNum(sum)} R$ RAP ›`, title: "Listeyi aç", onClick: () => openLimiteds(list) };
  };

  const lastBadge = async (id) => {
    const b = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=10&sortOrder=Desc`))?.data?.[0];
    if (!b) return null;
    const when = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges/awarded-dates?badgeIds=${b.id}`))?.data?.[0]?.awardedDate;
    return { text: `Son rozet: ${b.awardingUniverse?.name || b.name}${when ? ` (${rbxAgo(when)})` : ""}`, href: gameUrl(b.awardingUniverse?.rootPlaceId) };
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
    return `${d.length}${d.length === 50 ? "+" : ""} oyun · ${rbxNum(visits)} ziyaret`;
  };

  const premium = async (id) =>
    (await getJson(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`)) === true ? "Premium" : null;

  // Bu kisi oyuna girince bildirim (kendi profilinde gosterme)
  const watch = async (id) => {
    if (!rbxGetSettings().friendNotify || (await rbxMyId()) === +id) return null;
    const { watchFriends = [] } = await chrome.storage.sync.get("watchFriends");
    const on = watchFriends.includes(+id);
    return {
      text: on ? "Bildirim açık" : "Oyuna girince bildir",
      on,
      title: "Bu kişi oyuna girince Windows bildirimi gelir",
      onClick: async (e) => {
        const btn = e.currentTarget; // await sonrasi currentTarget null olur
        const { watchFriends: list = [] } = await chrome.storage.sync.get("watchFriends");
        const next = list.includes(+id) ? list.filter((x) => x !== +id) : [...list, +id].slice(-100);
        await chrome.storage.sync.set({ watchFriends: next });
        const now = next.includes(+id);
        btn.textContent = now ? "Bildirim açık" : "Oyuna girince bildir";
        btn.classList.toggle("on", now);
        rbxToast(now ? "Oyuna girince haber vereceğim" : "Bildirim kapatıldı");
      },
    };
  };

  const STATS = [status, playingWith, avatarValue, limitedRap, lastBadge, groups, games, premium];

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

  const chip = (r) => {
    const { text, href, onClick, title, on, dot, imgs } = typeof r === "string" ? { text: r } : r;
    const el = document.createElement(href ? "a" : onClick ? "button" : "span");
    el.className = "rbxs-chip" + (on ? " on" : "");
    el.textContent = text;
    if (imgs?.length) {
      const wrap = document.createElement("span");
      wrap.style.cssText = "display:inline-flex;margin-right:2px";
      for (const src of imgs) {
        const im = document.createElement("img");
        im.src = src;
        im.style.cssText = "width:18px;height:18px;border-radius:50%;margin-right:-5px;box-shadow:0 0 0 2px #232527;background:#393b3d";
        wrap.append(im);
      }
      el.prepend(wrap);
    }
    if (dot != null) {
      const d = document.createElement("span");
      d.className = "rbxs-dot " + dot;
      el.prepend(d);
    }
    if (href) el.href = href;
    if (onClick) el.onclick = onClick;
    if (title) el.title = title;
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

    rbxStyle();
    document.getElementById("rbxs-profile-info")?.remove();
    const box = document.createElement("div");
    box.id = "rbxs-profile-info";
    box.dataset.userId = m[1];
    box.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;font-size:12px;font-weight:400;margin:6px 0";
    box.append(chip(`Hesap: ${new Date(user.created).toLocaleDateString("tr-TR")} (${rbxAgo(user.created)})`));
    const names = (hist?.data || []).map((x) => x.name).filter((x) => x !== user.name);
    if (names.length) {
      box.append(chip({ text: `Eski isimler: ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` (+${names.length - 5})` : ""}`, title: names.join(", ") }));
    }
    // sira sabit kalsin diye her istatistige yer tutucu
    for (const p of [...extra, watch(m[1]).catch(() => null)]) {
      const slot = document.createElement("span");
      box.append(slot);
      p.then((r) => (r ? slot.replaceWith(chip(r)) : slot.remove()));
    }
    anchor.after(box);
  };

  rbxObserve(run);
})();
