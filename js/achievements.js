// Profil rozetleri: herkesin acik Roblox verisinden hesaplanan seviyeli rozetler (bronz, gumus, altin, elmas).
// Kendi profilinde ayrica eklentinin tuttugu verilerden (oynama suresi, fiyat alarmi...) rozetler.
(() => {
  const TIERS = [
    [rbxT("Bronze"), "#b8733a", "#7e4b23"],
    [rbxT("Silver"), "#9aa6b2", "#646f7b"],
    [rbxT("Gold"), "#e0a91c", "#9c7409"],
    [rbxT("Diamond"), "#3fb7e0", "#1c7696"],
  ];
  const LOCKED = [rbxT("Locked"), "#3a3d41", "#2a2c30"];

  // 24x24 cizgi simgeler
  const ICONS = {
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
    gem: '<path d="M6 9l3-4h6l3 4-6 10z"/><path d="M6 9h12M10 5l2 4 2-4"/>',
    medal: '<circle cx="12" cy="15" r="5"/><path d="M8.5 3l2.5 7M15.5 3L13 10"/>',
    hammer: '<path d="M7 4h9l2 4H7z"/><path d="M12 8v12"/>',
    crown: '<path d="M4 17V8l4.5 4L12 6l3.5 6L20 8v9z"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
    people: '<circle cx="9" cy="9" r="3"/><circle cx="16" cy="10" r="2.5"/><path d="M3.5 19c.5-3.5 3-5 5.5-5s5 1.5 5.5 5M14.5 14.5c2.6-.3 5.2 1 5.5 4.5"/>',
    check: '<circle cx="12" cy="12" r="8"/><path d="M8 12.5l2.7 2.7L16.5 9.5"/>',
    spark: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>',
    pad: '<rect x="3" y="8" width="18" height="10" rx="4"/><path d="M8 11v4M6 13h4"/><path d="M15.5 12h.01M17.5 14h.01"/>',
    compass: '<circle cx="12" cy="12" r="8"/><path d="M15 9l-2 4-4 2 2-4z"/>',
    flame: '<path d="M12 3c1 4 5 5.5 5 10a5 5 0 01-10 0c0-2.5 1.5-3.5 2-5.5 1 1.5 1.5 2 2.5 2.5C11 7.5 11.5 5 12 3z"/>',
    tag: '<path d="M4 12V5h7l9 9-7 7z"/><path d="M8 8.5h.01"/>',
  };

  // Sivri tepeli altigen; ust yarida duz acik yuz, altta seviye noktalari
  const badgeSvg = (icon, colors, dots, size) => {
    const [, fill, dark] = colors;
    const locked = colors === LOCKED;
    let pips = "";
    for (let i = 0; i < dots; i++) pips += `<circle cx="${20 - (dots - 1) * 2.5 + i * 5}" cy="33.5" r="1.5" fill="#fff"/>`;
    return `<svg width="${size}" height="${Math.round(size * 1.1)}" viewBox="0 0 40 44" xmlns="http://www.w3.org/2000/svg">
      <path d="M20 1l17.3 10v22L20 43 2.7 33V11z" fill="${dark}"/>
      <path d="M20 4.5l14.3 8.25v18.5L20 39.5 5.7 31.25v-18.5z" fill="${fill}"/>
      <path d="M20 4.5l14.3 8.25V22H5.7v-9.25z" fill="#fff" opacity="${locked ? 0.04 : 0.14}"/>
      <g transform="translate(10.4 6.5) scale(.8)" fill="none" stroke="${locked ? "#85888c" : "#fff"}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</g>
      ${pips}
    </svg>`;
  };

  const badgeCount = async (id) => {
    let n = 0;
    let cursor = "";
    for (let i = 0; i < 10; i++) {
      const d = await rbxGetCached(`https://badges.roblox.com/v1/users/${id}/badges?limit=100&sortOrder=Desc${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`, 5 * 60e3);
      if (!d) return i ? n : null;
      n += d.data?.length || 0;
      cursor = d.nextPageCursor;
      if (!cursor) break;
    }
    return n;
  };

  const streak = async () => {
    const { playDaily = {} } = await chrome.storage.local.get("playDaily");
    const day = (i) => new Date(Date.now() - i * 864e5).toLocaleDateString("sv");
    let i = playDaily[day(0)] ? 0 : 1;
    let n = 0;
    while (playDaily[day(i)] > 0) {
      n++;
      i++;
    }
    return n;
  };

  const user = (id) => rbxGetCached(`https://users.roblox.com/v1/users/${id}`, 5 * 60e3);
  const DEFS = [
    { name: rbxT("Veteran"), icon: "clock", steps: [1, 3, 5, 10], unit: (v) => rbxT("{n}-year-old account", { n: Math.floor(v) }), val: async (id) => {
      const u = await user(id);
      return u?.created ? (Date.now() - new Date(u.created)) / 31557600000 : null;
    } },
    { name: rbxT("Collector"), icon: "gem", steps: [1000, 10000, 100000, 1000000], unit: (v) => rbxT("{n} R$ limited value (RAP)", { n: rbxShort(v) }), val: async (id) => (await rbxCollectibles(id)).reduce((s, x) => s + (x.recentAveragePrice || 0), 0) },
    { name: rbxT("Badge hunter"), icon: "medal", steps: [100, 300, 600, 1000], unit: (v) => rbxT("{n} game badges", { n: v >= 1000 ? "1000+" : v }), val: badgeCount },
    { name: rbxT("Creator"), icon: "hammer", steps: [1000, 100000, 1000000, 100000000], unit: (v) => rbxT("{n} visits on their games", { n: rbxShort(v) }), val: async (id) => {
      const d = (await rbxGetCached(`https://games.roblox.com/v2/users/${id}/games?accessFilter=Public&limit=50`, 5 * 60e3))?.data;
      return d ? d.reduce((s, g) => s + (g.placeVisits || 0), 0) : null;
    } },
    { name: rbxT("Group leader"), icon: "crown", steps: [10, 1000, 10000, 100000], unit: (v) => rbxT("owns a group with {n} members", { n: rbxShort(v) }), val: async (id) => {
      const d = (await rbxGetCached(`https://groups.roblox.com/v1/users/${id}/groups/roles`, 5 * 60e3))?.data;
      return d ? Math.max(0, ...d.filter((g) => g.group?.owner?.userId === +id).map((g) => g.group.memberCount || 0)) : null;
    } },
    { name: rbxT("Famous"), icon: "star", steps: [100, 1000, 10000, 100000], unit: (v) => rbxT("{n} followers", { n: rbxShort(v) }), val: async (id) => (await rbxGetCached(`https://friends.roblox.com/v1/users/${id}/followers/count`, 5 * 60e3))?.count ?? null },
    { name: rbxT("Social"), icon: "people", steps: [25, 50, 100, 200], unit: (v) => rbxT("{n} friends", { n: v }), val: async (id) => (await rbxGetCached(`https://friends.roblox.com/v1/users/${id}/friends/count`, 5 * 60e3))?.count ?? null },
    // Roblox Premium 30.04.2026'da yerini Roblox Plus'a birakti; eski Premium aboneleri de sayilir
    { name: rbxT("Subscriber"), icon: "spark", special: [rbxT("Special"), "#8b5cf6", "#5631b8"], desc: rbxT("Roblox Plus or Premium member"), val: async (id) => ((await rbxGetCached(`https://premiumfeatures.roblox.com/v1/users/${id}/validate-membership`, 5 * 60e3)) === true ? 1 : 0) },
    { name: rbxT("Verified"), icon: "check", special: [rbxT("Special"), "#335fff", "#1f3fb5"], desc: rbxT("Has the Roblox verified badge"), val: async (id) => ((await user(id))?.hasVerifiedBadge ? 1 : 0) },
    // sadece kendi profilinde: eklentinin kurulumdan beri tuttugu veriler
    { own: true, name: rbxT("Gamer"), icon: "pad", steps: [10, 50, 200, 1000], unit: (v) => rbxT("played {n} hours (tracked)", { n: Math.floor(v) }), val: async () => {
      const { playtime = {} } = await chrome.storage.local.get("playtime");
      return Object.values(playtime).reduce((s, g) => s + (g.minutes || 0), 0) / 60;
    } },
    { own: true, name: rbxT("Explorer"), icon: "compass", steps: [5, 20, 50, 100], unit: (v) => rbxT("played {n} different games", { n: v }), val: async () => Object.keys((await chrome.storage.local.get("playtime")).playtime || {}).length },
    { own: true, name: rbxT("Consistent"), icon: "flame", steps: [3, 7, 14, 30], unit: (v) => rbxT("played {n} days in a row", { n: v }), val: streak },
    { own: true, name: rbxT("Bargain hunter"), icon: "tag", steps: [1, 5, 20, 50], unit: (v) => rbxT("caught {n} price alerts", { n: v }), val: async () => (await chrome.storage.local.get("achv")).achv?.alerts || 0 },
  ];

  const tierOf = (d, v) => (v == null ? -1 : d.special ? (v ? 0 : -1) : d.steps.reduce((t, s, i) => (v >= s ? i : t), -1));
  const colorsOf = (d, tier) => (tier < 0 ? LOCKED : d.special || TIERS[tier]);
  const label = (d, r) => (d.special ? `${d.name} · ${d.desc}` : `${d.name} · ${TIERS[r.tier][0]} · ${d.unit(r.v)}`);

  const CSS = `
    #rbxs-achv{display:flex;flex-wrap:wrap;align-items:center;gap:4px;margin:2px 0 8px}
    #rbxs-achv .b{cursor:pointer;line-height:0;transition:transform .12s}
    #rbxs-achv .b:hover{transform:translateY(-2px)}
    #rbxs-achv .all{font-size:12px;font-weight:600;opacity:.7;background:none;border:0;color:inherit;cursor:pointer;padding:0 6px 0 0}
    .rbxs-achv-row{display:flex;align-items:center;gap:12px;padding:8px;border-radius:6px}
    .rbxs-achv-row .t{flex:1;min-width:0}
    .rbxs-achv-row .t b{display:block;font-weight:600}
    .rbxs-achv-row .t span{display:block;font-size:12px;opacity:.65}
    .rbxs-achv-row .bar{height:4px;background:#393b3d;border-radius:2px;margin-top:6px;max-width:260px}
    .rbxs-achv-row .bar i{display:block;height:100%;border-radius:2px;background:#335fff}
    .rbxs-achv-row.off{opacity:.55}`;

  const openAll = (rows) => {
    const m = rbxModal(rbxT("Badges"));
    const head = document.createElement("div");
    head.className = "rbxs-sec";
    const earned = rows.filter((r) => r.tier >= 0).length;
    head.textContent = rbxT("{n} / {total} badges · tiers: Bronze, Silver, Gold, Diamond", { n: earned, total: rows.length });
    m.body.append(head);
    for (const r of rows) {
      const { d, v, tier } = r;
      const row = document.createElement("div");
      row.className = "rbxs-achv-row" + (tier < 0 ? " off" : "");
      row.innerHTML = badgeSvg(d.icon, colorsOf(d, tier), d.special ? 0 : tier + 1, 40);
      const t = document.createElement("div");
      t.className = "t";
      const b = document.createElement("b");
      b.textContent = d.special ? d.name : `${d.name}${tier >= 0 ? " · " + TIERS[tier][0] : ""}`;
      const sub = document.createElement("span");
      t.append(b, sub);
      if (d.special) sub.textContent = tier >= 0 ? d.desc : `${rbxT("Not earned")} · ${d.desc}`;
      else if (v == null) sub.textContent = rbxT("Couldn't load (private or not logged in)");
      else {
        const next = d.steps[tier + 1];
        sub.textContent = next == null ? `${d.unit(v)} · ${rbxT("top tier")}` : `${d.unit(v)} · ${rbxT("next {tier}:", { tier: TIERS[tier + 1][0] })} ${d.unit(next)}`;
        if (next != null) {
          const bar = document.createElement("div");
          bar.className = "bar";
          const fill = document.createElement("i");
          fill.style.width = Math.min(100, (v / next) * 100) + "%";
          bar.append(fill);
          t.append(bar);
        }
      }
      row.append(t);
      m.body.append(row);
    }
  };

  // @isim satirini bul (profil istatistik kutusu kapaliysa)
  const handleOf = async (id) => {
    const u = await user(id);
    const nameEl = u && rbxFindText(u.displayName);
    if (!nameEl) return null;
    for (let up = nameEl.parentElement, i = 0; up && i < 4; up = up.parentElement, i++) {
      const h = rbxFindText("@" + u.name, up);
      if (h) return h;
    }
    return nameEl;
  };

  const results = new Map(); // userId -> Promise<[{d, v, tier}]>
  let busy = false;
  const run = async () => {
    const m = location.pathname.match(/\/users\/(\d+)\/profile/);
    const old = document.getElementById("rbxs-achv");
    if (!rbxGetSettings().profileBadges || !m) return old?.remove();
    const id = m[1];
    if (busy || old?.dataset.userId === id) return;
    busy = true;
    try {
      const anchor = document.getElementById("rbxs-profile-info") || (await handleOf(id));
      if (!anchor || document.getElementById("rbxs-achv")?.dataset.userId === id) return;
      if (!document.getElementById("rbxs-achv-style")) {
        const s = document.createElement("style");
        s.id = "rbxs-achv-style";
        s.textContent = CSS;
        document.head.append(s);
      }
      const own = (await rbxMyId()) === +id;
      const defs = DEFS.filter((d) => !d.own || own);
      if (!results.has(id)) {
        results.set(id, defs.map((d) => d.val(id).catch(() => null).then((v) => ({ d, v, tier: tierOf(d, v) }))));
      }
      const list = results.get(id);

      document.getElementById("rbxs-achv")?.remove();
      const row = document.createElement("div");
      row.id = "rbxs-achv";
      row.dataset.userId = id;
      const all = document.createElement("button");
      all.className = "all";
      all.textContent = rbxT("Badges ›");
      all.onclick = async () => openAll(await Promise.all(list));
      row.append(all);
      // sira sabit kalsin diye yer tutucu; kazanilmayanlar kaldirilir
      for (const p of list) {
        const slot = document.createElement("span");
        row.append(slot);
        p.then((r) => {
          if (r.tier < 0) return slot.remove();
          const b = document.createElement("span");
          b.className = "b";
          b.title = label(r.d, r);
          b.innerHTML = badgeSvg(r.d.icon, colorsOf(r.d, r.tier), r.d.special ? 0 : r.tier + 1, 30);
          b.onclick = all.onclick;
          slot.replaceWith(b);
        });
      }
      anchor.after(row);
    } finally {
      busy = false;
    }
  };

  rbxObserve(run);
  if (globalThis.__rbxsTest) Object.assign(globalThis.__rbxsTest, { DEFS, tierOf, streak });
})();
