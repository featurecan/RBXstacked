// Ctrl+K: oyun, kullanici ve sayfa arama; ok tuslari + Enter ile git
(() => {
  const PAGES = [
    ["Home", "/home"],
    ["Charts", "/charts"],
    ["Marketplace", "/catalog"],
    ["Avatar", "/my/avatar"],
    ["Inventory", "/users/{me}/inventory"],
    ["My profile", "/users/{me}/profile"],
    ["Friends", "/users/friends"],
    ["Trade", "/trades"],
    ["Communities", "/communities"],
    ["Robux", "/upgrades/robux"],
    ["Transactions", "/transactions"],
    ["Settings", "/my/account"],
  ];
  const sessionId = crypto.randomUUID();

  const searchGames = async (q) => {
    const d = await rbxGet(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&sessionId=${sessionId}&pageType=all`);
    const games = (d.searchResults || []).filter((g) => /game/i.test(g.contentGroupType)).flatMap((g) => g.contents || []).slice(0, 6);
    const icons = await rbxThumbs("Game", games.map((g) => g.universeId), "50x50");
    return games.map((g) => ({
      img: icons.get(g.universeId),
      title: g.name,
      sub: rbxT("Game · {n} playing", { n: rbxShort(g.playerCount) }) + (g.totalUpVotes ? " · " + rbxT("{p}% liked", { p: Math.round((g.totalUpVotes * 100) / (g.totalUpVotes + g.totalDownVotes || 1)) }) : ""),
      href: `https://www.roblox.com/games/${g.rootPlaceId}`,
    }));
  };

  const searchUsers = async (q) => {
    const d = await rbxGet(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(q)}&limit=10`);
    const users = (d.data || []).slice(0, 5);
    const heads = await rbxThumbs("User", users.map((u) => u.id), "48x48");
    return users.map((u) => ({ img: heads.get(u.id), title: u.displayName, sub: `@${u.name}`, href: `https://www.roblox.com/users/${u.id}/profile` }));
  };

  // Limited'ler: Rolimons listesinde isim ya da kisaltma (ornegin "dvh") eslesmesi, degere gore
  const searchLimiteds = async (q) => {
    const roli = await rbxRolimons();
    if (!roli) return [];
    const ql = q.toLowerCase();
    const hits = Object.entries(roli)
      .filter(([, it]) => it[0]?.toLowerCase().includes(ql) || it[1]?.toLowerCase() === ql)
      .map(([id, it]) => ({ id: +id, it, v: it[3] > 0 ? it[3] : it[2] }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 6);
    const icons = await rbxThumbs("Asset", hits.map((h) => h.id), "110x110");
    return hits.map(({ id, it, v }) => ({
      img: icons.get(id),
      title: it[0],
      sub: `Limited · ${rbxT("value")} ${rbxShort(v)} · RAP ${rbxShort(it[2])}`,
      href: `https://www.roblox.com/catalog/${id}`,
    }));
  };

  const favRow = (g) => ({
    img: g.icon || "",
    title: g.name,
    sub: g.creator ? rbxT("By {name}", { name: g.creator }) : rbxT("Favorite game"),
    href: `https://www.roblox.com/games/${g.placeId}`,
    action: {
      label: rbxT("Join"),
      onClick: async (btn) => {
        btn.disabled = true;
        btn.textContent = "...";
        await rbxJoinGame(g.placeId);
        btn.textContent = rbxT("Opening");
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = rbxT("Join");
        }, 3000);
      },
    },
  });

  const favGroup = (state) => {
    if (!state) return null;
    if (state.status === "loading") return [rbxT("Favorites"), [], rbxT("Loading...")];
    if (state.status === "logged_out") return [rbxT("Favorites"), [], rbxT("You're not logged in to Roblox.")];
    if (state.status === "empty") return [rbxT("Favorites"), [], rbxT("No favorite games yet.")];
    if (state.status === "error") return [rbxT("Favorites"), [], rbxT("Couldn't load favorite games.")];
    return [rbxT("Favorites"), (state.items || []).map(favRow)];
  };

  const open = async () => {
    const me = await rbxMyId();
    const m = rbxModal(rbxT("Quick search"));
    const input = document.createElement("input");
    input.placeholder = rbxT("Search games, limiteds, users or pages...");
    const list = document.createElement("div");
    m.body.append(input, list);
    input.focus();

    let items = [];
    let sel = 0;
    let seq = 0;
    const draw = (groups) => {
      list.replaceChildren();
      items = [];
      for (const [label, rows, note] of groups) {
        if (!rows.length && !note) continue;
        const s = document.createElement("div");
        s.className = "rbxs-sec";
        s.textContent = label;
        list.append(s);
        if (!rows.length) {
          const e = document.createElement("div");
          e.className = "rbxs-empty";
          e.style.padding = "8px";
          e.style.textAlign = "left";
          e.textContent = note;
          list.append(e);
          continue;
        }
        for (const r of rows) {
          const el = rbxListItem(r);
          el.onmouseenter = () => mark(items.indexOf(el));
          items.push(el);
          list.append(el);
        }
      }
      if (!items.length && !list.children.length) list.innerHTML = `<div class="rbxs-empty">${rbxT("No results")}</div>`;
      mark(0);
    };
    const mark = (i) => {
      items[sel]?.classList.remove("sel");
      sel = Math.max(0, Math.min(i, items.length - 1));
      items[sel]?.classList.add("sel");
      items[sel]?.scrollIntoView({ block: "nearest" });
    };

    const pages = (q) =>
      PAGES.map(([n, p]) => [rbxT(n), p])
        .filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
        .filter(([, p]) => me || !p.includes("{me}"))
        .map(([title, p]) => ({ title, sub: rbxT("Page"), href: "https://www.roblox.com" + p.replace("{me}", me) }));

    const actions = (q) => [
      { title: rbxT('Search Marketplace: "{q}"', { q }), sub: rbxT("Search items"), href: `https://www.roblox.com/catalog?Keyword=${encodeURIComponent(q)}` },
      { title: rbxT('Search games: "{q}"', { q }), sub: rbxT("Roblox search"), href: `https://www.roblox.com/discover/?Keyword=${encodeURIComponent(q)}` },
    ];

    const showFavs = !!rbxGetSettings().favoriteGames;
    let favState = showFavs ? { status: "loading", items: [] } : null;
    const drawEmpty = () => {
      const groups = [];
      const fg = favGroup(favState);
      if (fg) groups.push(fg);
      groups.push([rbxT("Pages"), pages("")]);
      draw(groups);
    };

    let t;
    input.oninput = () => {
      clearTimeout(t);
      const q = input.value.trim();
      if (!q) return drawEmpty();
      draw([[rbxT("Pages"), pages(q)], [rbxT("Search"), actions(q)]]);
      if (q.length < 2) return;
      const my = ++seq;
      t = setTimeout(async () => {
        const [games, limiteds, users] = await Promise.all([
          searchGames(q).catch(() => []),
          searchLimiteds(q).catch(() => []),
          q.length >= 3 ? searchUsers(q).catch(() => []) : [],
        ]);
        if (my === seq) draw([[rbxT("Games"), games], [rbxT("Limiteds"), limiteds], [rbxT("Users"), users], [rbxT("Pages"), pages(q)], [rbxT("Search"), actions(q)]]);
      }, 300);
    };
    // klavye olaylari sayfaya gitmesin diye common.js uzerinden gelir
    m.onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") return e.preventDefault(), m.close();
      if (e.key === "ArrowDown") mark(sel + 1);
      else if (e.key === "ArrowUp") mark(sel - 1);
      else if (e.key === "Enter" && items[sel]) {
        const href = items[sel].href || items[sel].dataset?.href;
        if (!href) return;
        if (e.ctrlKey) window.open(href);
        else location.href = href;
      } else return;
      e.preventDefault();
    };
    drawEmpty();
    if (showFavs) {
      rbxFavoriteGames({ userId: me }).then((res) => {
        favState = res;
        if (!input.value.trim()) drawEmpty();
      });
    }
  };

  document.addEventListener(
    "keydown",
    (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k" || e.shiftKey || e.altKey) return;
      if (!rbxGetSettings().quickSearch) return;
      e.preventDefault();
      e.stopPropagation();
      if (rbxActiveModal) return rbxActiveModal.close();
      open();
    },
    true
  );
  if (globalThis.__rbxsTest) Object.assign(globalThis.__rbxsTest, { open, favRow, favGroup });
})();
