// Oyun sayfasinda basligin altina begeni yuzdesi, tam ziyaret, aktif oyuncu ve guncelleme bilgisi ekler
(() => {
  const getJson = (url) => fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))));
  const cache = new Map(); // placeId -> Promise<{ game, votes } | null>
  const info = (placeId) => {
    if (!cache.has(placeId)) {
      cache.set(
        placeId,
        (async () => {
          const { universeId } = await getJson(`https://apis.roblox.com/universes/v1/places/${placeId}/universe`);
          const [g, v] = await Promise.all([
            getJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`),
            getJson(`https://games.roblox.com/v1/games/votes?universeIds=${universeId}`),
          ]);
          return { game: g.data?.[0], votes: v.data?.[0] };
        })().catch(() => null)
      );
    }
    return cache.get(placeId);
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

    const { game, votes } = d;
    const n = (x) => x.toLocaleString("tr-TR");
    const parts = [];
    const total = (votes?.upVotes || 0) + (votes?.downVotes || 0);
    if (total) parts.push(`👍 %${((votes.upVotes * 100) / total).toFixed(1)} beğeni`);
    parts.push(`${n(game.visits)} ziyaret`, `${n(game.playing)} aktif`);
    if (game.updated) parts.push(`güncellendi ${rbxAgo(game.updated)}`);

    document.getElementById("rbxs-game-stats")?.remove();
    const el = document.createElement("div");
    el.id = "rbxs-game-stats";
    el.dataset.placeId = m[1];
    el.style.cssText = "font-size:13px;opacity:.75;margin:4px 0 8px";
    el.textContent = parts.join(" · ");
    if (game.created) el.title = "Oluşturulma: " + new Date(game.created).toLocaleDateString("tr-TR");
    title.after(el);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 500);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", run);
})();
