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
    btn.textContent = "...";
    const resp = await getTicket();
    const ticket = resp?.ticket;
    if (!ticket) {
      btn.title = "ticket yok, status: " + (resp?.status ?? chrome.runtime.lastError?.message ?? "bilinmiyor");
      btn.textContent = "Hata";
      setTimeout(() => (btn.textContent = "Katıl"), 3000);
      return;
    }
    const placeLauncher = `https://assetgame.roblox.com/game/join.ashx?placeId=${placeId}&jobId=${jobId}`;
    const proto =
      "roblox-player:1+launchmode:play+gameinfo:" + ticket +
      "+launchtime:" + Date.now() +
      "+placelauncherurl:" + encodeURIComponent(placeLauncher) +
      "+browsertrackerid:0+robloxLocale:en_us+gameLocale:en_us";
    const ifr = document.createElement("iframe");
    ifr.style.display = "none";
    ifr.src = proto;
    document.body.append(ifr);
    setTimeout(() => ifr.remove(), 5000);
    btn.textContent = "Katıldın";
    setTimeout(() => (btn.textContent = "Katıl"), 4000);
  };

  const state = { page: 1, servers: [], cursor: "", cursors: [], loading: false, placeId: null, ended: false };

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
    const start = (state.page - 1) * PAGE;
    const slice = state.servers.slice(start, start + PAGE);
    const maxPage = Math.max(1, Math.ceil(state.servers.length / PAGE)) + (state.ended ? 0 : 1);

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

  const buildPanel = (anchor) => {
    if (document.getElementById("rbxs-server-panel")) return;
    const panel = document.createElement("div");
    panel.id = "rbxs-server-panel";
    panel.style.cssText = "margin:16px 0;background:#191b1e;border:1px solid #393b3d;border-radius:8px;overflow:hidden";
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid #393b3d;cursor:pointer" class="rbxs-sl-head">
        <span style="font-weight:700">Servers (Paged) — RBXstacked</span>
        <span class="rbxs-sl-toggle" style="opacity:.6">▾</span>
      </div>
      <div class="rbxs-sl-body">
        <div class="rbxs-sl-list"></div>
        <div class="rbxs-sl-pager" style="display:flex;gap:6px;padding:10px;justify-content:center"></div>
      </div>
    `;
    const head = panel.querySelector(".rbxs-sl-head");
    const body = panel.querySelector(".rbxs-sl-body");
    head.onclick = () => {
      body.style.display = body.style.display === "none" ? "" : "none";
    };
    anchor.parentElement.insertBefore(panel, anchor.nextSibling);
    load(panel, 1);
  };

  const run = () => {
    if (!rbxGetSettings().pagedServers) return;
    const m = location.pathname.match(/\/games\/(\d+)/);
    if (!m) return;
    state.placeId = m[1];
    if (document.getElementById("rbxs-server-panel")) return;
    // oyun istatistik alaninin yanina yerlestir
    const anchor =
      document.querySelector(".game-stats-container") ||
      document.querySelector("[class*='game-stats']") ||
      document.querySelector(".game-calls-to-action") ||
      document.querySelector("[class*='game-detail']");
    if (!anchor) return;
    buildPanel(anchor);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 800);
  }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(run, 2000);
})();
