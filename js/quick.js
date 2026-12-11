// Ctrl+K: oyun, kullanici ve sayfa arama; ok tuslari + Enter ile git
(() => {
  const PAGES = [
    ["Ana Sayfa", "/home"],
    ["Listeler (Charts)", "/charts"],
    ["Marketplace", "/catalog"],
    ["Avatar", "/my/avatar"],
    ["Envanter", "/users/{me}/inventory"],
    ["Profilim", "/users/{me}/profile"],
    ["Arkadaşlar", "/users/friends"],
    ["Trade", "/trades"],
    ["Gruplar", "/communities"],
    ["Robux", "/upgrades/robux"],
    ["İşlemler", "/transactions"],
    ["Ayarlar", "/my/account"],
  ];
  const sessionId = crypto.randomUUID();

  const searchGames = async (q) => {
    const d = await rbxGet(`https://apis.roblox.com/search-api/omni-search?searchQuery=${encodeURIComponent(q)}&sessionId=${sessionId}&pageType=all`);
    const games = (d.searchResults || []).filter((g) => /game/i.test(g.contentGroupType)).flatMap((g) => g.contents || []).slice(0, 6);
    const icons = await rbxThumbs("Game", games.map((g) => g.universeId), "50x50");
    return games.map((g) => ({
      img: icons.get(g.universeId),
      title: g.name,
      sub: `Oyun · ${rbxShort(g.playerCount)} aktif${g.totalUpVotes ? ` · %${Math.round((g.totalUpVotes * 100) / (g.totalUpVotes + g.totalDownVotes || 1))} beğeni` : ""}`,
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
      sub: `Limited · değer ${rbxShort(v)} · RAP ${rbxShort(it[2])}`,
      href: `https://www.roblox.com/catalog/${id}`,
    }));
  };

  const open = async () => {
    const me = await rbxMyId();
    const m = rbxModal("Hızlı arama");
    const input = document.createElement("input");
    input.placeholder = "Oyun, limited, kullanıcı veya sayfa ara...";
    const list = document.createElement("div");
    m.body.append(input, list);
    input.focus();

    let items = [];
    let sel = 0;
    let seq = 0;
    const draw = (groups) => {
      list.replaceChildren();
      items = [];
      for (const [label, rows] of groups) {
        if (!rows.length) continue;
        const s = document.createElement("div");
        s.className = "rbxs-sec";
        s.textContent = label;
        list.append(s);
        for (const r of rows) {
          const el = rbxListItem(r);
          el.onmouseenter = () => mark(items.indexOf(el));
          items.push(el);
          list.append(el);
        }
      }
      if (!items.length) list.innerHTML = `<div class="rbxs-empty">Sonuç yok</div>`;
      mark(0);
    };
    const mark = (i) => {
      items[sel]?.classList.remove("sel");
      sel = Math.max(0, Math.min(i, items.length - 1));
      items[sel]?.classList.add("sel");
      items[sel]?.scrollIntoView({ block: "nearest" });
    };

    const pages = (q) =>
      PAGES.filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
        .filter(([, p]) => me || !p.includes("{me}"))
        .map(([title, p]) => ({ title, sub: "Sayfa", href: "https://www.roblox.com" + p.replace("{me}", me) }));

    const actions = (q) => [
      { title: `Marketplace'te ara: "${q}"`, sub: "Item ara", href: `https://www.roblox.com/catalog?Keyword=${encodeURIComponent(q)}` },
      { title: `Oyunlarda ara: "${q}"`, sub: "Roblox araması", href: `https://www.roblox.com/discover/?Keyword=${encodeURIComponent(q)}` },
    ];

    let t;
    input.oninput = () => {
      clearTimeout(t);
      const q = input.value.trim();
      if (!q) return draw([["Sayfalar", pages("")]]);
      draw([["Sayfalar", pages(q)], ["Ara", actions(q)]]);
      if (q.length < 2) return;
      const my = ++seq;
      t = setTimeout(async () => {
        const [games, limiteds, users] = await Promise.all([
          searchGames(q).catch(() => []),
          searchLimiteds(q).catch(() => []),
          q.length >= 3 ? searchUsers(q).catch(() => []) : [],
        ]);
        if (my === seq) draw([["Oyunlar", games], ["Limited'ler", limiteds], ["Kullanıcılar", users], ["Sayfalar", pages(q)], ["Ara", actions(q)]]);
      }, 300);
    };
    // klavye olaylari sayfaya gitmesin diye common.js uzerinden gelir
    m.onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") return e.preventDefault(), m.close();
      if (e.key === "ArrowDown") mark(sel + 1);
      else if (e.key === "ArrowUp") mark(sel - 1);
      else if (e.key === "Enter" && items[sel]) {
        if (e.ctrlKey) window.open(items[sel].href);
        else location.href = items[sel].href;
      } else return;
      e.preventDefault();
    };
    draw([["Sayfalar", pages("")]]);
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
})();
