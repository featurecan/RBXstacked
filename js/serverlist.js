// Oyun sayfasina sayfali server listesi paneli ekler
(() => {
  const PAGE = 10;
  const SORTS = {
    full: (a, b) => b.playing - a.playing,
    empty: (a, b) => a.playing - b.playing,
    ping: (a, b) => (a.ping ?? 9999) - (b.ping ?? 9999),
    fps: (a, b) => (b.fps ?? 0) - (a.fps ?? 0),
  };
  const P = "#rbxs-server-panel";
  const CSS = `
    ${P}{margin:16px 0;background:#232527!important;border:1px solid #393b3d;border-radius:8px;overflow:hidden;font:14px "Builder Sans",Arial,sans-serif;text-align:left}
    ${P} *{color:#fff!important;box-sizing:border-box}
    ${P} .rbxs-sl-head{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid #393b3d;cursor:pointer}
    ${P} .rbxs-sl-title{font-weight:700;font-size:16px}
    ${P} .rbxs-sl-info{opacity:.55;font-size:12px;font-weight:400;margin-left:8px}
    ${P} .rbxs-sl-ctrl{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
    ${P} button{border:none!important;border-radius:6px;padding:5px 12px;font-size:13px;font-weight:600;cursor:pointer;background:var(--rbxs-accent,#335fff)!important;white-space:nowrap;line-height:1.4}
    ${P} button:hover:not(:disabled){filter:brightness(1.1)}
    ${P} button:disabled{opacity:.4;cursor:default}
    ${P} .rbxs-sl-random{background:#00b06f!important}
    ${P} .rbxs-sl-refresh,${P} .rbxs-sl-copy,${P} .rbxs-sl-last{background:#393b3d!important}
    ${P} select{background:#191b1d!important;border:1px solid #393b3d!important;border-radius:6px;padding:4px 8px;font-size:13px;height:auto}
    ${P} select option{background:#232527!important}
    ${P} label{font-size:13px;display:flex;gap:5px;align-items:center;white-space:nowrap;margin:0 4px;font-weight:400}
    ${P} .rbxs-sl-row{display:flex;align-items:center;gap:10px;padding:10px 16px;border-bottom:1px solid #2d2f32}
    ${P} .rbxs-sl-row:hover{background:#2a2c2f!important}
    ${P} .rbxs-sl-meta{flex:1;min-width:0}
    ${P} .rbxs-sl-count{font-weight:600}
    ${P} .rbxs-sl-bar{height:4px;background:#393b3d!important;border-radius:2px;margin:5px 0;overflow:hidden;max-width:220px}
    ${P} .rbxs-sl-bar i{display:block;height:100%;background:#3fc679!important}
    ${P} .rbxs-sl-bar i.hi{background:#f5a623!important}
    ${P} .rbxs-sl-sub{opacity:.55;font-size:12px}
    ${P} .rbxs-sl-msg{padding:16px;opacity:.7}
    ${P} .rbxs-sl-pager{display:flex;gap:4px;padding:12px;justify-content:center}
    ${P} .rbxs-sl-pager button{background:#393b3d!important;min-width:32px}
    ${P} .rbxs-sl-pager button.on{background:var(--rbxs-accent,#335fff)!important}
    ${P} .rbxs-sl-err{padding:0 16px 10px;color:#ff6b6b!important;font-size:12px}
  `;

  const prefs = (() => {
    try {
      return { sort: "full", hideFull: true, ...JSON.parse(localStorage.getItem("rbxs-sl-prefs") || "{}") };
    } catch {
      return { sort: "full", hideFull: true };
    }
  })();
  const savePrefs = () => localStorage.setItem("rbxs-sl-prefs", JSON.stringify(prefs));

  // Roblox bu API'de cok sik 429 veriyor: her place+yon icin listeyi sakla, siralama degisince tekrar istek atma
  const states = new Map();
  let state = null;
  const pick = (placeId, fresh) => {
    const order = prefs.sort === "empty" ? "Asc" : "Desc";
    const key = placeId + ":" + order;
    if (fresh || !states.has(key)) states.set(key, { placeId, order, page: 1, servers: [], cursor: "", ended: false, loading: null, error: "" });
    state = states.get(key);
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const getJson = async (url, opts = {}) => {
    for (let i = 0; ; i++) {
      const res = await fetch(url, opts);
      if (res.ok) return res.json();
      if (res.status !== 429 || i >= 3) throw new Error(res.status === 429 ? rbxT("Roblox rate limit hit, wait 1 min and press ↻") : rbxT("Roblox API error") + " " + res.status);
      await sleep((+res.headers.get("retry-after") || 3 * (i + 1)) * 1000);
    }
  };

  const visible = (st = state) => {
    const list = prefs.hideFull ? st.servers.filter((s) => s.playing < s.maxPlayers) : st.servers.slice();
    return list.sort(SORTS[prefs.sort] || SORTS.full);
  };

  const fetchMore = async (st) => {
    const cur = st.cursor ? "&cursor=" + encodeURIComponent(st.cursor) : "";
    const d = await getJson(
      `https://games.roblox.com/v1/games/${st.placeId}/servers/Public?sortOrder=${st.order}&excludeFullGames=false&limit=100${cur}`,
      { credentials: "include" }
    );
    const seen = new Set(st.servers.map((s) => s.id));
    st.servers.push(...(d.data || []).filter((s) => s.id && !seen.has(s.id)));
    st.cursor = d.nextPageCursor || "";
    if (!st.cursor || !d.data?.length) st.ended = true;
  };

  // en az `count` gorunur server olana kadar yukler; ayni anda tek yukleme
  const ensure = (count) => {
    const st = state;
    if (st.loading) return st.loading;
    st.loading = (async () => {
      await null; // govde senkron biterse loading=null atamasi ezilmesin
      try {
        while (visible(st).length < count && !st.ended) await fetchMore(st);
        st.error = "";
      } catch (e) {
        st.error = e.message;
      }
      st.loading = null;
    })();
    return st.loading;
  };

  // Roblox'un kendi launcher'i (background MAIN dunyada cagirir), olmazsa roblox:// deep link
  const LAST = "rbxs-last-server";
  const lastServer = () => {
    try {
      const l = JSON.parse(localStorage.getItem(LAST) || "null");
      return l && Date.now() - l.t < 12 * 3600e3 ? l : null;
    } catch {
      return null;
    }
  };

  const join = (placeId, jobId) =>
    new Promise((resolve) => {
      localStorage.setItem(LAST, JSON.stringify({ placeId: String(placeId), jobId, t: Date.now() }));
      const fallback = () => {
        location.href = `roblox://experiences/start?placeId=${placeId}&gameInstanceId=${jobId}`;
        resolve();
      };
      try {
        chrome.runtime.sendMessage({ type: "rbxs-join", placeId, jobId }, (res) => {
          if (chrome.runtime.lastError || !res?.ok) fallback();
          else resolve();
        });
      } catch {
        fallback();
      }
    });

  const flash = (btn, text, back, ms = 2500) => {
    btn.textContent = text;
    setTimeout(() => (btn.textContent = back), ms);
  };

  const render = (panel) => {
    const list = panel.querySelector(".rbxs-sl-list");
    panel.querySelector(".rbxs-sl-last").style.display = lastServer()?.placeId === state.placeId ? "" : "none";
    const pager = panel.querySelector(".rbxs-sl-pager");
    const all = visible();
    const pages = Math.max(1, Math.ceil(all.length / PAGE));
    const slice = all.slice((state.page - 1) * PAGE, state.page * PAGE);

    panel.querySelector(".rbxs-sl-info").textContent = `${all.length}${state.ended ? "" : "+"} server`;
    panel.querySelector(".rbxs-sl-err").textContent = slice.length ? state.error : "";

    list.replaceChildren();
    if (!slice.length) {
      const msg = document.createElement("div");
      msg.className = "rbxs-sl-msg";
      msg.textContent = state.loading ? rbxT("Loading...") : state.error || rbxT("No servers found");
      list.append(msg);
    }
    for (const s of slice) {
      const row = document.createElement("div");
      row.className = "rbxs-sl-row";
      const fill = Math.min(100, Math.round((s.playing / s.maxPlayers) * 100));
      row.innerHTML = `
        <div class="rbxs-sl-meta">
          <div class="rbxs-sl-count"></div>
          <div class="rbxs-sl-bar"><i class="${fill >= 85 ? "hi" : ""}" style="width:${fill}%"></i></div>
          <div class="rbxs-sl-sub"></div>
        </div>`;
      row.querySelector(".rbxs-sl-count").textContent = rbxT("{n}/{max} players", { n: s.playing, max: s.maxPlayers });
      row.querySelector(".rbxs-sl-sub").textContent = `ping ${Math.round(s.ping ?? 0)} · fps ${Math.round(s.fps ?? 0)}`;

      const copy = document.createElement("button");
      copy.className = "rbxs-sl-copy";
      copy.textContent = "Link";
      copy.title = rbxT("Copy this server's invite link");
      copy.onclick = () =>
        navigator.clipboard
          .writeText(`https://www.roblox.com/games/start?placeId=${state.placeId}&gameInstanceId=${s.id}`)
          .then(() => flash(copy, rbxT("Copied"), "Link"), () => flash(copy, rbxT("Failed"), "Link"));

      const btn = document.createElement("button");
      btn.textContent = s.playing >= s.maxPlayers ? rbxT("Full") : rbxT("Join");
      btn.disabled = s.playing >= s.maxPlayers;
      btn.onclick = async () => {
        btn.textContent = "...";
        await join(state.placeId, s.id);
        flash(btn, rbxT("Opening"), rbxT("Join"), 3000);
      };
      row.append(copy, btn);
      list.append(row);
    }

    pager.replaceChildren();
    const last = pages + (state.ended ? 0 : 1);
    const mk = (label, page, on, disabled) => {
      const b = document.createElement("button");
      b.textContent = label;
      b.disabled = disabled || !!state.loading;
      if (on) b.className = "on";
      b.onclick = () => show(panel, page);
      pager.append(b);
    };
    mk("‹", state.page - 1, false, state.page <= 1);
    for (let p = Math.max(1, state.page - 2); p <= Math.min(last, state.page + 2); p++) mk(String(p), p, p === state.page, false);
    mk("›", state.page + 1, false, state.page >= last);
  };

  const show = async (panel, page) => {
    const st = state;
    st.page = Math.max(1, page);
    const loading = ensure(st.page * PAGE + 1);
    render(panel);
    await loading;
    if (st !== state) return;
    st.page = Math.min(st.page, Math.max(1, Math.ceil(visible().length / PAGE)));
    render(panel);
    sortWide(panel);
  };

  // Ping/FPS: sadece ilk sayfa degil, ilk 500 server arasindan siralansin. Arka arkaya degil, araliklarla yuklenir (429).
  const WIDE = 500;
  const sortWide = async (panel) => {
    const st = state;
    if (st.wide || st.ended || !["ping", "fps"].includes(prefs.sort) || st.servers.length >= WIDE) return;
    st.wide = true;
    try {
      while (!st.ended && st.servers.length < WIDE && st === state && ["ping", "fps"].includes(prefs.sort)) {
        await sleep(1200);
        while (st.loading) await st.loading;
        await fetchMore(st);
        if (st === state) render(panel);
      }
    } catch (e) {
      st.error = e.message;
      if (st === state) render(panel);
    }
    st.wide = false;
  };

  const buildPanel = () => {
    if (!document.getElementById("rbxs-sl-style")) {
      const style = document.createElement("style");
      style.id = "rbxs-sl-style";
      style.textContent = CSS;
      (document.head || document.documentElement).append(style);
    }
    const panel = document.createElement("div");
    panel.id = "rbxs-server-panel";
    panel.dataset.placeId = state.placeId;
    panel.innerHTML = `
      <div class="rbxs-sl-head">
        <span><span class="rbxs-sl-title">${rbxT("Server list")}</span><span class="rbxs-sl-info"></span></span>
        <span class="rbxs-sl-ctrl">
          <button class="rbxs-sl-random" title="${rbxT("Join a random open server")}">${rbxT("Random join")}</button>
          <button class="rbxs-sl-last" title="${rbxT("Go back to the last server you joined")}">${rbxT("Last server")}</button>
          <button class="rbxs-sl-refresh" title="${rbxT("Refresh list")}">↻</button>
          <label><input type="checkbox" class="rbxs-sl-hidefull"> ${rbxT("Hide full")}</label>
          <select class="rbxs-sl-sort">
            <option value="full">${rbxT("Most full")}</option>
            <option value="empty">${rbxT("Most empty")}</option>
            <option value="ping">${rbxT("Lowest ping")}</option>
            <option value="fps">${rbxT("Highest FPS")}</option>
          </select>
          
        </span>
      </div>
      <div class="rbxs-sl-body">
        <div class="rbxs-sl-list"></div>
        <div class="rbxs-sl-pager"></div>
        <div class="rbxs-sl-err"></div>
      </div>`;

    const body = panel.querySelector(".rbxs-sl-body");
    panel.querySelector(".rbxs-sl-head").onclick = (e) => {
      if (e.target.closest("button, select, label, input")) return;
      body.style.display = body.style.display === "none" ? "" : "none";
    };

    const sort = panel.querySelector(".rbxs-sl-sort");
    sort.value = prefs.sort;
    sort.onchange = () => {
      prefs.sort = sort.value;
      savePrefs();
      // en bos: API'den artan sirada ayri liste (bir kez yuklenir)
      pick(state.placeId);
      show(panel, 1);
    };

    const hide = panel.querySelector(".rbxs-sl-hidefull");
    hide.checked = prefs.hideFull;
    hide.onchange = () => {
      prefs.hideFull = hide.checked;
      savePrefs();
      show(panel, 1);
    };

    panel.querySelector(".rbxs-sl-refresh").onclick = () => {
      if (state.loading) return;
      pick(state.placeId, true);
      show(panel, 1);
    };

    const lastBtn = panel.querySelector(".rbxs-sl-last");
    lastBtn.onclick = async () => {
      const l = lastServer();
      if (!l) return;
      await join(l.placeId, l.jobId);
      flash(lastBtn, rbxT("Opening"), rbxT("Last server"), 3000);
    };

    const random = panel.querySelector(".rbxs-sl-random");
    random.onclick = async () => {
      random.disabled = true;
      random.textContent = "...";
      await ensure(PAGE);
      const pool = visible()
        .filter((s) => s.playing < s.maxPlayers)
        .slice(0, 30);
      random.disabled = false;
      if (!pool.length) return flash(random, rbxT("No servers"), rbxT("Random join"));
      const pick = pool[Math.floor(Math.random() * pool.length)];
      await join(state.placeId, pick.id);
      flash(random, rbxT("Opening"), rbxT("Random join"), 3000);
    };

    show(panel, 1);
    return panel;
  };

  // popup'taki rbxT("Join") buraya #rbxs-join=placeId:jobId ile gelir
  const hashJoin = () => {
    const h = location.hash.match(/rbxs-join=(\d+):([\w-]+)/);
    if (!h) return;
    history.replaceState(null, "", location.pathname + location.search);
    join(h[1], h[2]);
  };

  const run = () => {
    hashJoin();
    if (!rbxGetSettings().pagedServers) return document.getElementById("rbxs-server-panel")?.remove();
    const m = location.pathname.match(/\/games\/(\d+)/);
    if (m && !run.expected) {
      run.expected = true;
      rbxExpect(rbxT("Server list anchor"), () => document.getElementById("rbxs-server-panel"), 15000);
    }
    if (!m) return;
    const anchor =
      document.getElementById("game-instances") ||
      document.querySelector("#running-game-instances-container") ||
      document.querySelector(".game-description-container, [class*='game-description'], #about");
    if (!anchor) return;

    let panel = document.getElementById("rbxs-server-panel");
    if (panel && panel.dataset.placeId !== m[1]) {
      panel.remove();
      panel = null;
    }
    if (!panel) {
      if (state?.placeId !== m[1]) pick(m[1]);
      panel = buildPanel();
    }
    if (anchor.id === "game-instances" || anchor.id === "running-game-instances-container") {
      if (panel.parentElement !== anchor) anchor.prepend(panel);
    } else if (panel.nextElementSibling !== anchor) {
      anchor.before(panel);
    }
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(run, 600);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", run);
})();
