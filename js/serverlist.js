// Oyun sayfasina sayfali server listesi paneli ekler
(() => {
  const PAGE = 10;
  let csrf = document.querySelector("meta[name='csrf-token']")?.dataset.token || "";

  const api = async (url, method = "GET", body) => {
    const send = () =>
      fetch(url, {
        method,
        credentials: "include",
        headers: body || method !== "GET" ? { "Content-Type": "application/json", "x-csrf-token": csrf } : {},
        body: body && JSON.stringify(body),
      });
    let res = await send();
    if (res.status === 403 && res.headers.get("x-csrf-token")) {
      csrf = res.headers.get("x-csrf-token");
      res = await send();
    }
    return res;
  };

  const getTicket = () =>
    new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: "rbxs-join-ticket" }, (res) => resolve(res || null));
      } catch {
        resolve(null);
      }
    });

  const joinServer = async (placeId, jobId, btn) => {
    btn = btn || { textContent: "", closest: () => document.getElementById("rbxs-server-panel") };
    btn.textContent = "...";
    const proto2 = "roblox://experiences/start?placeId=" + placeId + "&gameInstanceId=" + jobId;
    const ifr = document.createElement("iframe");
    ifr.style.display = "none";
    ifr.src = proto2;
    document.body.append(ifr);
    setTimeout(() => ifr.remove(), 5000);
    btn.textContent = "Katıldın";
    setTimeout(() => (btn.textContent = "Katıl"), 3000);
  };

  const state = { page: 1, servers: [], cursor: "", cursors: [], loading: false, placeId: null, ended: false, sort: "full" };

  const sortServers = () => {
    const cmp = {
      full: (a, b) => b.playing - a.playing,
      empty: (a, b) => a.playing - b.playing,
      ping: (a, b) => (a.ping ?? 9999) - (b.ping ?? 9999),
      fps: (a, b) => (b.fps ?? 0) - (a.fps ?? 0),
    }[state.sort];
    if (cmp) state.servers.sort(cmp);
  };

  const load = async (panel, pageIndex) => {
    if (state.loading) return;
    state.loading = true;
    render(panel);
    try {
      const needIndex = pageIndex - 1;
      while (state.servers.length < pageIndex * PAGE && !state.ended) {
        const cursor = state.cursors[state.cursors.length - 1] || "";
        const url = `https://games.roblox.com/v1/games/${state.placeId}/servers/Public?sortOrder=Desc&excludeFullGames=false&limit=100${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`;
        const res = await fetch(url, { credentials: "include" });
        if (!res.ok) throw new Error("API " + res.status);
        const d = await res.json();
        state.servers.push(...(d.data || []));
        if (d.nextPageCursor && d.data.length) {
          state.cursors.push(d.nextPageCursor);
        } else {
          state.ended = true;
        }
      }
    } catch (e) {
      panel.querySelector(".rbxs-sl-status").textContent = "Hata: " + e.message;
    }
    state.loading = false;
    state.page = pageIndex;
    render(panel);
  };

  const render = (panel) => {
    const list = panel.querySelector(".rbxs-sl-list");
    const pager = panel.querySelector(".rbxs-sl-pager");
    sortServers();
    const hideFull = panel.querySelector(".rbxs-sl-hidefull")?.checked;
    const visible = hideFull ? state.servers.filter((x) => x.playing < x.maxPlayers) : state.servers;
    const start = (state.page - 1) * PAGE;
    const slice = visible.slice(start, start + PAGE);
    const totalNow = panel.querySelector(".rbxs-sl-hidefull")?.checked ? state.servers.filter((x) => x.playing < x.maxPlayers).length : state.servers.length;
    const maxPage = Math.max(1, Math.ceil(totalNow / PAGE)) + (state.ended ? 0 : 1);

    list.innerHTML = "";
    if (state.loading && !slice.length) {
      list.innerHTML = `<div class="rbxs-sl-status" style="padding:12px;opacity:.7">Yükleniyor...</div>`;
    }
    for (const s of slice) {
      const row = document.createElement("div");
      row.style.cssText = "display:flex;align-items:center;gap:10px;padding:8px 10px;border-bottom:1px solid #242729;font-size:13px";
      const thumbs = (s.playerTokens || []).slice(0, 5).map(() => "").join("");
      row.innerHTML = `
        <div style="flex:1">
          <div style="font-weight:600">${s.playing}/${s.maxPlayers} oyuncu</div>
          <div style="opacity:.6;font-size:11px">ping ${Math.round(s.ping ?? 0)} · fps ${Math.round(s.fps ?? 0)}</div>
        </div>
      `;
      const btn = document.createElement("button");
      btn.textContent = "Katıl";
      btn.style.cssText = "background:#335fff;color:#fff;border:none;border-radius:6px;padding:6px 14px;font-weight:600;cursor:pointer";
      btn.onclick = () => joinServer(state.placeId, s.id, btn);
      row.append(btn);
      list.append(row);
    }

    pager.innerHTML = "";
    const mkBtn = (label, page, active, disabled) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.disabled = disabled;
      b.style.cssText = `padding:4px 10px;border-radius:5px;border:1px solid #393b3d;background:${active ? "#335fff" : "#242729"};color:#fff;cursor:pointer;font-size:12px`;
      if (!disabled) b.onclick = () => load(panel, page);
      return b;
    };
    pager.append(mkBtn("‹", Math.max(1, state.page - 1), false, state.page === 1));
    const windowPages = [];
    for (let p = Math.max(1, state.page - 2); p <= Math.min(maxPage, state.page + 2); p++) windowPages.push(p);
    for (const p of windowPages) pager.append(mkBtn(String(p), p, p === state.page, false));
    pager.append(mkBtn("›", state.page + 1, false, state.ended && state.page >= Math.ceil(state.servers.length / PAGE)));
  };

  const buildPanelGet = () => {
    if (document.getElementById("rbxs-server-panel")) return document.getElementById("rbxs-server-panel");
    const panel = document.createElement("div");
    panel.id = "rbxs-server-panel";
    panel.style.cssText = "margin:16px 0;background:#191b1e;border:1px solid #393b3d;border-radius:8px;overflow:hidden";
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid #393b3d;cursor:pointer" class="rbxs-sl-head">
        <span style="font-weight:700">Servers (Paged) — RBXstacked</span>
        <span style="display:flex;gap:8px;align-items:center">
          <button class="rbxs-sl-random" style="background:#00b06f;color:#fff;border:none;border-radius:5px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap">🎲 Rastgele</button>
          <label style="font-size:11px;opacity:.8;display:flex;gap:4px;align-items:center;white-space:nowrap"><input type="checkbox" class="rbxs-sl-hidefull"> Dolu gizle</label>
          <select class="rbxs-sl-sort" style="background:#242729;color:#fff;border:1px solid #393b3d;border-radius:5px;padding:3px 6px;font-size:12px">
            <option value="full">En dolu</option>
            <option value="empty">En boş</option>
            <option value="ping">En düşük ping</option>
            <option value="fps">En yüksek FPS</option>
          </select>
          <span class="rbxs-sl-toggle" style="opacity:.6">▾</span>
        </span>
      </div>
      <div class="rbxs-sl-body">
        <div class="rbxs-sl-list"></div>
        <div class="rbxs-sl-pager" style="display:flex;gap:6px;padding:10px;justify-content:center"></div>
        <div class="rbxs-sl-err" style="padding:4px 12px 10px;color:#f66;font-size:11px;min-height:14px"></div>
      </div>
    `;
    const head = panel.querySelector(".rbxs-sl-head");
    const body = panel.querySelector(".rbxs-sl-body");
    head.onclick = (e) => {
      if (e.target.closest(".rbxs-sl-sort")) return;
      body.style.display = body.style.display === "none" ? "" : "none";
    };
    panel.querySelector(".rbxs-sl-sort").onchange = (e) => {
      state.sort = e.target.value;
      state.page = 1;
      render(panel);
    };
    panel.querySelector(".rbxs-sl-hidefull").onchange = () => {
      state.page = 1;
      render(panel);
    };
    panel.querySelector(".rbxs-sl-random").onclick = async (e) => {
      const btn = e.target;
      const hideFull = panel.querySelector(".rbxs-sl-hidefull")?.checked;
      let pool = state.servers.filter((x) => x.id);
      if (hideFull) pool = pool.filter((x) => x.playing < x.maxPlayers);
      pool = pool.filter((x) => x.playing < x.maxPlayers); // dolu servera zaten girilemez
      if (!pool.length) {
        btn.textContent = "Yükleniyor...";
        await load(panel, state.page + 1);
        pool = state.servers.filter((x) => x.playing < x.maxPlayers);
      }
      if (!pool.length) {
        btn.textContent = "Server yok";
        setTimeout(() => (btn.textContent = "🎲 Rastgele"), 2000);
        return;
      }
      // siralama tercihine gore agirlik: full = en dolulardan, empty = en boslardan, digerleri esit
      sortServers();
      let pick;
      if (state.sort === "full") {
        pool = pool.filter((x) => state.servers.includes(x)).sort((a, b) => b.playing - a.playing);
        pick = pool[Math.floor(Math.random() * Math.min(20, pool.length))];
      } else if (state.sort === "empty") {
        pool = pool.sort((a, b) => a.playing - b.playing);
        pick = pool[Math.floor(Math.random() * Math.min(20, pool.length))];
      } else if (state.sort === "ping") {
        pool = pool.sort((a, b) => (a.ping ?? 9999) - (b.ping ?? 9999));
        pick = pool[Math.floor(Math.random() * Math.min(20, pool.length))];
      } else {
        pool = pool.sort((a, b) => (b.fps ?? 0) - (a.fps ?? 0));
        pick = pool[Math.floor(Math.random() * Math.min(20, pool.length))];
      }
      btn.textContent = "🎲 ...";
      joinServer(state.placeId, pick.id, null);
      setTimeout(() => (btn.textContent = "🎲 Rastgele"), 3000);
    };
    load(panel, 1);
    return panel;
  };

  const run = () => {
    if (!rbxGetSettings().pagedServers) return;
    const m = location.pathname.match(/\/games\/(\d+)/);
    if (!m) return;
    state.placeId = m[1];
    if (document.getElementById("rbxs-server-panel")) return;
    // oyun istatistik alaninin yanina yerlestir
    const anchor =
      document.querySelector(".game-description-container") ||
      document.querySelector("[class*='game-description']") ||
      document.querySelector("#about") ||
      document.querySelector(".game-stats-container") ||
      document.querySelector("[class*='game-stats']") ||
      document.querySelector("[class*='game-detail']");
    if (!anchor) return;
    anchor.parentElement.insertBefore(buildPanelGet(), anchor);
    return;
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 800);
  }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(run, 2000);
})();
