// Profil sayfasinda isim altina istatistik kutusu ekler:
// hesap yasi, eski isimler, durum, avatar degeri, limited RAP (tiklayinca liste), son rozet, gruplar, oyunlar, premium, bildirim
(() => {
  const getJson = (url) => rbxGetCached(url, 5 * 60e3);
  const postJson = (url, body) => rbxPost(url, body).catch(() => null);
  const gameUrl = (placeId) => placeId && `https://www.roblox.com/games/${placeId}`;

  // Her istatistik: string | { text, href, onClick, title, on } | null (null = gosterme)
  const STATUS = [[rbxT("Offline"), ""], [rbxT("Online"), "b"], [rbxT("In game"), "g"], [rbxT("In Studio"), "o"]];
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
    const m = rbxModal(rbxT("Playing with"));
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
      ? rbxT("Playing with: {names}", { names: first + (together.length > 2 ? ` +${together.length - 2}` : "") }) + (hidden.length ? " · " + rbxT("{n} hidden", { n: hidden.length }) : "")
      : other.length
        ? `${rbxT("Friends in game")}: ${other.length}` + (hidden.length ? " · " + rbxT("{n} hidden", { n: hidden.length }) : "")
        : rbxT("{n} friends in game (games hidden)", { n: hidden.length });
    return {
      text: text + " ›",
      imgs: together.slice(0, 3).map((p) => heads.get(p.userId)).filter(Boolean),
      title: rbxT("Open list"),
      onClick: () =>
        openPlayingWith(
          [
            [rbxT("Same server"), sameServer, () => ""],
            [rbxT("Same game, other server"), sameGame, () => ""],
            [rbxT("Friends in game"), other, (p) => (p.lastLocation ? ` · ${p.lastLocation}` : "")],
            [rbxT("In game, game hidden"), hidden, () => ""],
          ],
          names,
          heads
        ),
    };
  };

  const avatarValue = async (id) => {
    const ids = (await getJson(`https://avatar.roblox.com/v1/users/${id}/currently-wearing`))?.assetIds || [];
    if (!ids.length) return null;
    const { total, offsale } = await rbxOutfitCost(ids);
    return `Avatar: ${rbxNum(total)} R$` + (offsale ? " " + rbxT("(+{n} off sale)", { n: offsale }) : "");
  };

  const openLimiteds = async (list) => {
    const m = rbxModal(`${rbxT("Limiteds")} (${list.length})`);
    m.body.innerHTML = `<div class="rbxs-empty">${rbxT("Loading...")}</div>`;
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
      top.querySelector("b").textContent = rbxT("Total value: {n} R$", { n: rbxNum(totalVal) });
      top.querySelector("div div").textContent = `RAP: ${rbxNum(totalRap)} R$${roli ? " · " + rbxT("values from Rolimons") : ""}`;
      for (const [k, label] of [["value", rbxT("Value")], ["rap", "RAP"], ["name", rbxT("Name")]]) {
        const b = document.createElement("button");
        b.className = "rbxs-btn" + (sort === k ? "" : " ghost");
        b.textContent = label;
        b.onclick = () => ((sort = k), draw());
        top.append(b);
      }
      m.body.append(top);
      const cmp = { value: (a, b) => val(b) - val(a), rap: (a, b) => (b.recentAveragePrice || 0) - (a.recentAveragePrice || 0), name: (a, b) => a.name.localeCompare(b.name) }[sort];
      for (const x of [...rows].sort(cmp)) {
        const extra = [x.serialNumber ? `#${x.serialNumber}` : "", x.roli?.demand ? `${rbxT("Demand")}: ${x.roli.demand}` : "", x.roli?.projected ? rbxT("inflated") : ""].filter(Boolean);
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
    const list = await rbxCollectibles(id);
    if (!list.length) return null;
    const sum = list.reduce((s, x) => s + (x.recentAveragePrice || 0), 0);
    const roli = await rbxRolimons();
    const value = roli ? list.reduce((s, x) => s + (rbxRoliValue(roli, x.assetId)?.value ?? x.recentAveragePrice ?? 0), 0) : 0;
    return {
      text: rbxT("Limiteds: {n} · {rap} R$ RAP", { n: list.length, rap: rbxNum(sum) }) + (value ? " · " + rbxT("{n} value", { n: rbxNum(value) }) : "") + " ›",
      title: rbxT("Total account value uses Rolimons values. Open list"),
      onClick: () => openLimiteds(list),
    };
  };

  const lastBadge = async (id) => {
    const b = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges?limit=10&sortOrder=Desc`))?.data?.[0];
    if (!b) return null;
    const when = (await getJson(`https://badges.roblox.com/v1/users/${id}/badges/awarded-dates?badgeIds=${b.id}`))?.data?.[0]?.awardedDate;
    return { text: `${rbxT("Last badge:")} ${b.awardingUniverse?.name || b.name}${when ? ` (${rbxAgo(when)})` : ""}`, href: gameUrl(b.awardingUniverse?.rootPlaceId) };
  };

  const groups = async (id) => {
    const d = (await getJson(`https://groups.roblox.com/v1/users/${id}/groups/roles`))?.data;
    if (!d?.length) return null;
    const owned = d.filter((g) => g.group?.owner?.userId === +id).length;
    return rbxT("{n} groups", { n: d.length }) + (owned ? " " + rbxT("(owns {n})", { n: owned }) : "");
  };

  const games = async (id) => {
    const d = (await getJson(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`))?.data;
    if (!d?.length) return null;
    const visits = d.reduce((s, g) => s + (g.placeVisits || 0), 0);
    return rbxT("{n} games · {v} visits", { n: d.length + (d.length === 50 ? "+" : ""), v: rbxNum(visits) });
  };

  const premium = async (id) =>
    (await getJson(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`)) === true ? "Plus / Premium" : null;

  // Bu kisi oyuna girince bildirim (kendi profilinde gosterme)
  const watch = async (id) => {
    if (!rbxGetSettings().friendNotify || (await rbxMyId()) === +id) return null;
    const { watchFriends = [] } = await chrome.storage.sync.get("watchFriends");
    const on = watchFriends.includes(+id);
    return {
      text: on ? rbxT("Notifications on") : rbxT("Notify when they play"),
      on,
      title: rbxT("You'll get a notification when this person joins a game"),
      onClick: async (e) => {
        const btn = e.currentTarget; // await sonrasi currentTarget null olur
        const { watchFriends: list = [] } = await chrome.storage.sync.get("watchFriends");
        const next = list.includes(+id) ? list.filter((x) => x !== +id) : [...list, +id].slice(-100);
        await chrome.storage.sync.set({ watchFriends: next });
        const now = next.includes(+id);
        btn.textContent = now ? rbxT("Notifications on") : rbxT("Notify when they play");
        btn.classList.toggle("on", now);
        rbxToast(now ? rbxT("I'll tell you when they play") : rbxT("Notifications off"));
      },
    };
  };

  // Senin ve onun arkadas listesinin kesisimi
  const mutual = async (id) => {
    const me = await rbxMyId();
    if (!me || me === +id) return null;
    const [mine, theirs] = await Promise.all([friendsOf(me), friendsOf(id)]);
    const set = new Set(mine);
    const both = theirs.filter((x) => set.has(x));
    if (!both.length) return null;
    const heads = await rbxThumbs("User", both.slice(0, 100), "48x48");
    return {
      text: rbxT("{n} mutual friends", { n: both.length }) + " ›",
      imgs: both.slice(0, 3).map((x) => heads.get(x)).filter(Boolean),
      title: rbxT("Open list"),
      onClick: async () => {
        const m = rbxModal(`${rbxT("Mutual friends")} (${both.length})`);
        const users = await postJson("https://users.roblox.com/v1/users", { userIds: both.slice(0, 100), excludeBannedUsers: false });
        for (const u of users?.data || []) m.body.append(rbxListItem({ img: heads.get(u.id), title: u.displayName, sub: "@" + u.name, href: `https://www.roblox.com/users/${u.id}/profile` }));
      },
    };
  };

  const STATS = [status, playingWith, mutual, avatarValue, limitedRap, lastBadge, groups, games, premium];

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
    box.append(chip(`${rbxT("Joined:")} ${new Date(user.created).toLocaleDateString(rbxLocale())} (${rbxAgo(user.created)})`));
    const names = (hist?.data || []).map((x) => x.name).filter((x) => x !== user.name);
    if (names.length) {
      box.append(chip({ text: `${rbxT("Past names:")} ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` (+${names.length - 5})` : ""}`, title: names.join(", ") }));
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
