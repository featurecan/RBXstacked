// Oyun sayfasinda basligin altina begeni yuzdesi, tam ziyaret, aktif oyuncu ve guncelleme bilgisi ekler
(() => {
  const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
  const cache = new Map(); // placeId -> Promise<{ game, votes } | null>
  const fetchStats = async (universeId) => {
    const [g, v] = await Promise.all([
      getJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`),
      getJson(`https://games.roblox.com/v1/games/votes?universeIds=${universeId}`),
    ]);
    return { universeId, game: g.data?.[0], votes: v.data?.[0] };
  };
  const info = (placeId) => {
    if (!cache.has(placeId)) {
      cache.set(
        placeId,
        getJson(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`)
          .then(({ universeId }) => fetchStats(universeId))
          .catch(() => null)
      );
    }
    return cache.get(placeId);
  };

  const n = (x) => (x || 0).toLocaleString(rbxLocale());
  const textOf = ({ game, votes }) => {
    const parts = [];
    const total = (votes?.upVotes || 0) + (votes?.downVotes || 0);
    if (total) parts.push(rbxT("{p}% liked ({up} / {down})", { p: ((votes.upVotes * 100) / total).toFixed(1), up: n(votes.upVotes), down: n(votes.downVotes) }));
    parts.push(rbxT("{n} visits", { n: n(game.visits) }), rbxT("{n} playing", { n: n(game.playing) }));
    if (game.updated) parts.push(rbxT("updated {ago}", { ago: rbxAgo(game.updated) }));
    return parts.join(" · ");
  };

  // Canli: begeni, ziyaret ve aktif oyuncu 20 sn'de bir tazelenir (sekme gorunurken)
  let live = 0;
  const startLive = (placeId, universeId) => {
    clearInterval(live);
    live = setInterval(async () => {
      const el = document.getElementById("rbxs-game-stats");
      if (!el || el.dataset.placeId !== placeId) return clearInterval(live);
      if (document.hidden) return;
      const d = await fetchStats(universeId).catch(() => null);
      if (d?.game && el.isConnected) {
        el.textContent = textOf(d);
        cache.set(placeId, Promise.resolve(d));
      }
    }, 20000);
  };

  let busy = false;
  const run = async () => {
    const old = document.getElementById("rbxs-game-stats");
    if (!rbxGetSettings().gameStats) return old?.remove();
    const m = location.pathname.match(/\/games\/(\d+)/);
    if (busy || !m || old?.dataset.placeId === m[1]) return;

    busy = true;
    const d = await info(m[1]);
    busy = false;
    if (!d?.game) return;
    const title = document.querySelector("h1.game-name, .game-title-container h1, #game-detail-page h1") || rbxFindText(d.game.name);
    if (!title) return;

    const { game } = d;

    document.getElementById("rbxs-game-stats")?.remove();
    const el = document.createElement("div");
    el.id = "rbxs-game-stats";
    el.dataset.placeId = m[1];
    el.style.cssText = "font-size:13px;opacity:.75;margin:4px 0 8px";
    el.textContent = textOf(d);
    el.title = rbxT("Likes (likes / dislikes), visits and players update every 20 s");
    if (game.created) el.title += "\n" + rbxT("Created:") + " " + new Date(game.created).toLocaleDateString(rbxLocale());
    title.after(el);
    startLive(m[1], d.universeId);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", run);
})();
