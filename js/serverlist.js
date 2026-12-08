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
    const panel = btn.closest("#rbxs-server-panel");
    const errEl = panel?.querySelector(".rbxs-sl-err");
    if (!ticket) {
      const detail = "status: " + (resp?.status ?? "yok") + " err: " + (resp?.error ?? chrome.runtime.lastError?.message ?? "bilinmiyor");
      if (errEl) errEl.textContent = "Ticket hatası — " + detail;
      // yedek: roblox:// deep link
      const proto2 = "roblox://experiences/start?placeId=" + placeId + "&gameInstanceId=" + jobId;
      const ifr2 = document.createElement("iframe");
      ifr2.style.display = "none";
      ifr2.src = proto2;
      document.body.append(ifr2);
      setTimeout(() => ifr2.remove(), 5000);
      btn.textContent = "Denendi";
      setTimeout(() => (btn.textContent = "Katıl"), 3000);
      return;
    }
    if (errEl) errEl.textContent = "";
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

  const buildPanelGet = () => {
    if (document.getElementById("rbxs-server-panel")) return document.getElementById("rbxs-server-panel");
    const panel = document.createElement("div");
    panel.id = "rbxs-server-panel";
    panel.style.cssText = "margin:16px 0;background:#191b1e;border:1px solid #393b3d;border-radius:8px;overflow:hidden";
    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid #393b3d;cursor:pointer" class="rbxs-sl-head">
        <span style="font-weight:700">Servers (Paged) — RBXstacked</span>
        <span style="display:flex;gap:8px;align-items:center">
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
      render(panel);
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
