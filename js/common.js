// Ortak yardimcilar: Roblox API, Rolimons, modal, toast, stil. Content scriptler ve popup kullanir.
let rbxCsrf = "";

// Hata ayiklama modu: ayarlardan acilir, yutulan hatalar konsola (ve uyarilar ekrana) yazilir
const rbxDebug = () => typeof rbxGetSettings === "function" && !!rbxGetSettings().debugMode;
function rbxLog(...a) {
  if (rbxDebug()) console.warn("[RBXstacked]", ...a);
}
function rbxWarn(msg) {
  console.warn("[RBXstacked]", msg);
  if (rbxDebug() && typeof rbxToast === "function" && typeof document !== "undefined") rbxToast(msg);
}
// Roblox sayfa yapisini degistirirse: beklenen yer ms icinde bulunamadiysa bir kez uyar
const rbxWarned = new Set();
function rbxExpect(name, found, ms = 10000) {
  setTimeout(() => {
    if (found() || rbxWarned.has(name)) return;
    rbxWarned.add(name);
    rbxWarn(rbxT("{name} not found: Roblox may have changed the page", { name }));
  }, ms);
}

// 429 (istek siniri): Retry-After kadar ya da artan surelerle 2 kez daha dene
const rbxWait = (r, i) => new Promise((ok) => setTimeout(ok, (+r.headers.get("retry-after") || 0) * 1000 || 1500 * 2 ** i));

async function rbxGet(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { credentials: "include" });
    if (r.status === 429 && i < 2) {
      await rbxWait(r, i);
      continue;
    }
    if (!r.ok) {
      rbxLog("GET", r.status, url);
      throw new Error("HTTP " + r.status);
    }
    return r.json();
  }
}

// Ayni GET iki kez atilmasin. ttl verilirse sonuc sekme boyunca (sessionStorage) o kadar sure saklanir.
const rbxReqCache = new Map();
function rbxGetCached(url, ttl = 0) {
  if (!rbxReqCache.has(url)) {
    const key = "rbxs-c:" + url;
    let hit = null;
    try {
      hit = ttl && JSON.parse(sessionStorage.getItem(key) || "null");
    } catch {}
    if (hit && Date.now() - hit.t < ttl) rbxReqCache.set(url, Promise.resolve(hit.d));
    else {
      rbxReqCache.set(
        url,
        rbxGet(url).then(
          (d) => {
            if (ttl) {
              try {
                sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d }));
              } catch {} // dolarsa onbelleksiz devam
            }
            return d;
          },
          () => null
        )
      );
    }
  }
  return rbxReqCache.get(url);
}

// Kullanicinin limited'lari (envanter gizliyse bos liste)
function rbxCollectibles(id) {
  const key = "collectibles:" + id;
  if (!rbxReqCache.has(key)) {
    rbxReqCache.set(
      key,
      (async () => {
        const list = [];
        let cursor = "";
        for (let i = 0; i < 10; i++) {
          const d = await rbxGetCached(`https://inventory.roblox.com/v1/users/${id}/assets/collectibles?limit=100&sortOrder=Asc${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
          if (!d) break;
          list.push(...(d.data || []));
          cursor = d.nextPageCursor;
          if (!cursor) break;
        }
        return list;
      })()
    );
  }
  return rbxReqCache.get(key);
}

async function rbxPost(url, body) {
  if (!rbxCsrf && typeof document !== "undefined") rbxCsrf = document.querySelector("meta[name='csrf-token']")?.dataset.token || "";
  const go = () =>
    fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-csrf-token": rbxCsrf },
      body: JSON.stringify(body),
    });
  let r = await go();
  if (r.status === 403 && r.headers.get("x-csrf-token")) {
    rbxCsrf = r.headers.get("x-csrf-token");
    r = await go();
  }
  for (let i = 0; r.status === 429 && i < 2; i++) {
    await rbxWait(r, i);
    r = await go();
  }
  if (!r.ok) {
    rbxLog("POST", r.status, url);
    throw new Error("HTTP " + r.status);
  }
  return r.json().catch(() => ({}));
}

// Kendi kullanici id'n: sayfadaki meta'dan, yoksa API'den
let rbxMeP = null;
function rbxMyId() {
  const meta = typeof document !== "undefined" && document.querySelector("meta[name='user-data']")?.dataset.userid;
  if (meta) return Promise.resolve(+meta);
  return (rbxMeP ??= rbxGet("https://users.roblox.com/v1/users/authenticated").then((d) => d.id || null, () => null));
}

const rbxNum = (x) => Math.round(x || 0).toLocaleString(rbxLocale());
const rbxShort = (x) => Intl.NumberFormat(rbxLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(x || 0);

function rbxAgo(iso) {
  const s = (new Date(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(rbxLang(), { numeric: "auto" });
  for (const [u, sec] of [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), u);
  }
  return rbxT("just now");
}

// Sayfada tam olarak `text` yazan en buyuk fontlu elementi bulur (Roblox sinif adlarina baglanmamak icin)
function rbxFindText(text, root = document.body) {
  let best = null;
  let size = 0;
  for (const el of root.querySelectorAll("*")) {
    if (el.textContent.trim() !== text || el.closest("nav, aside, #navigation, .rbx-left-col, [id^='rbxs-']")) continue;
    if ([...el.children].some((c) => c.textContent.trim() === text)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 0;
    if (fs > size) [best, size] = [el, fs];
  }
  return best;
}

// Katalog fiyati: limited'larda en ucuz satici, digerlerinde magaza fiyati
const rbxIsLimited = (x) => (x.itemRestrictions || []).some((r) => /Limited|Collectible/.test(r));
const rbxPriceOf = (x) => (rbxIsLimited(x) ? x.lowestPrice || x.price || 0 : x.price || 0);

async function rbxCatalogDetails(items) {
  const out = [];
  for (let i = 0; i < items.length; i += 100) {
    out.push(...((await rbxPost("https://catalog.roblox.com/v1/catalog/items/details", { items: items.slice(i, i + 100) }).catch(() => null))?.data || []));
  }
  return out;
}

// Kombinin Robux degeri. Fiyati olmayan item genelde bir paketin parcasidir, o zaman paketin fiyati sayilir.
// prices: assetId -> fiyat | "bundle" | "offsale"
async function rbxOutfitCost(ids) {
  const prices = new Map();
  let total = 0;
  let offsale = 0;
  const loose = [];
  for (const a of await rbxCatalogDetails(ids.map((x) => ({ itemType: "Asset", id: x })))) {
    const price = rbxPriceOf(a);
    if (price > 0) {
      total += price;
      prices.set(a.id, price);
    } else if (a.price === undefined) loose.push(a.id);
    else if (a.priceStatus === "Off Sale") {
      offsale++;
      prices.set(a.id, "offsale");
    } else prices.set(a.id, 0);
  }
  const bundles = new Set();
  const covered = new Set();
  for (const assetId of loose.slice(0, 12)) {
    if (covered.has(assetId)) continue;
    const b = (await rbxGetCached(`https://catalog.roblox.com/v1/assets/${assetId}/bundles?limit=10`))?.data?.[0];
    if (!b) continue;
    for (const it of b.items || []) {
      covered.add(it.id);
      if (loose.includes(it.id)) prices.set(it.id, "bundle");
    }
    bundles.add(b.id);
  }
  for (const b of await rbxCatalogDetails([...bundles].map((x) => ({ itemType: "Bundle", id: x })))) {
    const price = rbxPriceOf(b);
    if (price > 0) total += price;
    else if (b.priceStatus === "Off Sale") offsale++;
  }
  return { total, offsale, prices };
}

// type: Asset | Bundle | User (kafa) | Avatar (tam boy) | Game(universe)
async function rbxThumbs(type, ids, size = "150x150") {
  const path = { Asset: "assets?assetIds", Bundle: "bundles/thumbnails?bundleIds", User: "users/avatar-headshot?userIds", Avatar: "users/avatar?userIds", Game: "games/icons?universeIds" }[type];
  const map = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const d = await rbxGet(`https://thumbnails.roblox.com/v1/${path}=${ids.slice(i, i + 100).join(",")}&size=${size}&format=Png`).catch(() => null);
    for (const t of d?.data || []) if (t.imageUrl) map.set(t.targetId, t.imageUrl);
  }
  return map;
}

// Oyun baslatma: once MAIN dunyada Roblox.GameLauncher, olmazsa roblox:// derin baglantisi
function rbxJoinGame(placeId, jobId) {
  const pid = Number(placeId);
  if (!pid) return Promise.resolve(false);
  return new Promise((resolve) => {
    const url = `roblox://experiences/start?placeId=${pid}${jobId ? `&gameInstanceId=${encodeURIComponent(jobId)}` : ""}`;
    const fallback = () => {
      location.href = url;
      resolve(false);
    };
    try {
      const msg = { type: "rbxs-join", placeId: pid };
      if (jobId) msg.jobId = jobId;
      chrome.runtime.sendMessage(msg, (res) => {
        if (chrome.runtime.lastError || !res?.ok) fallback();
        else resolve(true);
      });
    } catch {
      fallback();
    }
  });
}

// Favori oyunlar (games.roblox.com v2) + 5 dk onbellek (bellek + chrome.storage.local)
const RBX_FAV_TTL = 5 * 60e3;
const rbxFavMem = new Map();
const rbxFavInFlight = new Map();

function rbxFavoritesUrl(userId, limit = 50) {
  return `https://games.roblox.com/v2/users/${userId}/favorite/games?accessFilter=2&limit=${limit}&sortOrder=Desc`;
}

function rbxParseFavorites(res) {
  const out = [];
  const seen = new Set();
  for (const g of res?.data || []) {
    const placeId = Number(g?.rootPlace?.id);
    const universeId = Number(g?.id);
    if (!placeId || !universeId || seen.has(placeId)) continue;
    seen.add(placeId);
    out.push({
      universeId,
      placeId,
      name: String(g.name || g.rootPlace?.name || rbxT("Unknown game")),
      creator: g.creator?.name ? String(g.creator.name) : "",
      visits: Number(g.placeVisits) || 0,
    });
  }
  return out;
}

async function rbxFavoriteGames({ userId, ttl = RBX_FAV_TTL, force = false } = {}) {
  const uid = userId !== undefined ? userId : await rbxMyId();
  if (!uid) return { status: "logged_out", items: [] };

  const now = Date.now();
  if (!force) {
    const mem = rbxFavMem.get(uid);
    if (mem && now - mem.t < ttl) return { status: mem.items.length ? "ok" : "empty", items: mem.items, cached: true };
    try {
      const stored = await chrome.storage?.local?.get?.("favGamesCache");
      const c = stored?.favGamesCache;
      if (c && c.userId === uid && Array.isArray(c.items) && now - c.t < ttl) {
        rbxFavMem.set(uid, { t: c.t, items: c.items });
        return { status: c.items.length ? "ok" : "empty", items: c.items, cached: true };
      }
    } catch {}
    if (rbxFavInFlight.has(uid)) return rbxFavInFlight.get(uid);
  }

  const run = (async () => {
    try {
      const res = await rbxGet(rbxFavoritesUrl(uid));
      const items = rbxParseFavorites(res);
      if (items.length) {
        const icons = await rbxThumbs("Game", items.map((g) => g.universeId), "50x50");
        for (const g of items) g.icon = icons.get(g.universeId) || "";
      }
      const entry = { userId: uid, t: Date.now(), items };
      rbxFavMem.set(uid, { t: entry.t, items });
      try {
        await chrome.storage?.local?.set?.({ favGamesCache: entry });
      } catch {}
      return { status: items.length ? "ok" : "empty", items, cached: false };
    } catch (e) {
      if (String(e?.message) === "HTTP 401") return { status: "logged_out", items: [] };
      return { status: "error", items: [], error: e?.message || String(e) };
    } finally {
      if (rbxFavInFlight.get(uid) === run) rbxFavInFlight.delete(uid);
    }
  })();

  if (!force) rbxFavInFlight.set(uid, run);
  return run;
}

// Rolimons deger listesi (background 30 dk cache'ler). item = [isim, kisaltma, rap, deger, varsayilan, talep, trend, projected, hyped, rare]
let rbxRoliP = null;
function rbxRolimons() {
  return (rbxRoliP ??= new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ type: "rbxs-rolimons" }, (r) => {
        const items = chrome.runtime.lastError ? null : r?.items || null;
        if (!items) rbxRoliP = null; // bir dahaki sefere tekrar dene
        resolve(items);
      });
    } catch {
      resolve(null);
    }
  }));
}
const RBX_DEMAND = { 0: "Terrible", 1: "Low", 2: "Normal", 3: "High", 4: "Amazing" };
function rbxRoliValue(items, id) {
  const it = items?.[id];
  if (!it) return null;
  return {
    rap: it[2],
    value: it[3] > 0 ? it[3] : it[2],
    demand: it[5] in RBX_DEMAND ? rbxT(RBX_DEMAND[it[5]]) : null,
    trend: it[6] in RBX_TREND ? rbxT(RBX_TREND[it[6]]) : null,
    projected: it[7] === 1,
    hyped: it[8] === 1,
    rare: it[9] === 1,
  };
}
const RBX_TREND = { 0: "Lowering", 1: "Unstable", 2: "Stable", 3: "Raising", 4: "Fluctuating" };
// Dikkat edilmesi gerekenler: projected = fiyati yapay sisirilmis, hyped = gecici ilgi
const rbxRoliWarn = (v) => [v?.projected && rbxT("Projected (price inflated)"), v?.hyped && rbxT("Hyped (temporary interest)")].filter(Boolean);
const rbxRoliLine = (v) =>
  [rbxT("Value {n}", { n: rbxNum(v.value) }), `RAP ${rbxNum(v.rap)}`, v.demand && rbxT("Demand {d}", { d: v.demand }), v.trend && rbxT("Trend {t}", { t: v.trend }), v.rare && rbxT("Rare")].filter(Boolean).join(" · ");

// Mini fiyat grafigi (SVG): points = [{ value, date }] yeniden eskiye
function rbxSparkline(points, w = 220, h = 44) {
  const pts = points.slice(0, 90).reverse();
  if (pts.length < 2) return null;
  const vals = pts.map((p) => p.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const d = pts.map((p, i) => `${((i / (pts.length - 1)) * w).toFixed(1)},${(h - 2 - ((p.value - lo) / (hi - lo || 1)) * (h - 4)).toFixed(1)}`).join(" ");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", "100%");
  svg.setAttribute("height", h);
  const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  line.setAttribute("points", d);
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", vals[vals.length - 1] >= vals[0] ? "#3fc679" : "#ff6b6b");
  line.setAttribute("stroke-width", "2");
  svg.append(line);
  return svg;
}

// Roblox'un koyu temasina uyan sade stil: duz renkler, ince kenarlik, emoji/gradyan yok
const RBX_CSS = `
  :root{--rbxs-accent:#335fff}
  #rbxs-modal{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:100000;display:flex;align-items:flex-start;justify-content:center;padding-top:10vh;font:14px "Builder Sans",Arial,sans-serif}
  #rbxs-modal *,.rbxs-tip *,#rbxs-toast{box-sizing:border-box;color:#fff!important}
  #rbxs-modal .rbxs-m-box{width:min(560px,92vw);max-height:76vh;display:flex;flex-direction:column;background:#232527;border:1px solid #393b3d;border-radius:8px;overflow:hidden}
  #rbxs-modal .rbxs-m-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid #393b3d}
  #rbxs-modal .rbxs-m-title{font-weight:700;font-size:16px}
  #rbxs-modal .rbxs-m-x{background:none;border:none;font-size:18px;line-height:1;opacity:.6;cursor:pointer;padding:4px}
  #rbxs-modal .rbxs-m-x:hover{opacity:1}
  #rbxs-modal .rbxs-m-body{overflow-y:auto;padding:8px}
  #rbxs-modal input,#rbxs-modal textarea,#rbxs-modal select{background:#191b1d;border:1px solid #393b3d;border-radius:6px;padding:8px 10px;font:inherit;outline:none;width:100%}
  #rbxs-modal input:focus,#rbxs-modal textarea:focus{border-color:#666}
  .rbxs-li{display:flex;align-items:center;gap:10px;padding:8px;border-radius:6px;text-decoration:none!important;cursor:pointer}
  .rbxs-li:hover,.rbxs-li.sel{background:#2d2f32}
  .rbxs-li img{width:42px;height:42px;border-radius:6px;background:#393b3d;flex-shrink:0;object-fit:cover}
  .rbxs-li .t{flex:1;min-width:0}
  .rbxs-li .t b{display:block;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .rbxs-li .t span{display:block;font-size:12px;opacity:.6}
  #rbxs-modal .rbxs-li .v,.rbxs-tip .v{font-weight:600;color:#3fc679!important;white-space:nowrap}
  .rbxs-btn{background:var(--rbxs-accent);border:none;border-radius:6px;padding:6px 12px;font:600 13px "Builder Sans",Arial,sans-serif;cursor:pointer;color:#fff!important;white-space:nowrap}
  .rbxs-btn:hover{filter:brightness(1.1)}
  .rbxs-btn.ghost{background:#393b3d}
  .rbxs-btn:disabled{opacity:.5;cursor:default}
  .rbxs-sec{font-size:12px;font-weight:600;opacity:.6;padding:12px 8px 4px}
  .rbxs-empty{padding:18px;opacity:.6;text-align:center}
  .rbxs-row{display:flex;gap:8px;align-items:center;padding:6px 8px}
  .rbxs-tip{position:fixed;z-index:100001;width:240px;background:#232527;border:1px solid #393b3d;border-radius:8px;box-shadow:0 6px 20px rgba(0,0,0,.4);padding:10px;font:13px "Builder Sans",Arial,sans-serif;pointer-events:none}
  .rbxs-tip img{width:100%;aspect-ratio:1;border-radius:6px;background:#393b3d;display:block}
  .rbxs-tip b{display:block;margin:8px 0 2px;font-size:14px;font-weight:600}
  .rbxs-tip .warn{color:#ffb84d!important;font-weight:600}
  .rbxs-tip span{display:block;font-size:12px;opacity:.75;margin-top:2px}
  #rbxs-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#232527;border:1px solid #393b3d;padding:9px 16px;border-radius:6px;z-index:100002;font:13px "Builder Sans",Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.4)}
  .rbxs-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;margin:2px 6px 2px 0;border-radius:6px;background:rgba(127,127,127,.16);color:inherit;text-decoration:none;white-space:nowrap;font-size:12px;font-weight:500}
  a.rbxs-chip:hover,button.rbxs-chip:hover{background:rgba(127,127,127,.28)}
  button.rbxs-chip{border:none;cursor:pointer;font-family:inherit}
  .rbxs-chip.on,button.rbxs-chip.on:hover{background:var(--rbxs-accent);color:#fff}
  .rbxs-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#777}
  .rbxs-dot.g{background:#3fc679}.rbxs-dot.b{background:#4c8dff}.rbxs-dot.o{background:#f5a623}
`;

function rbxStyle() {
  if (document.getElementById("rbxs-common-style")) return;
  const st = document.createElement("style");
  st.id = "rbxs-common-style";
  st.textContent = RBX_CSS;
  (document.head || document.documentElement).append(st);
}

function rbxToast(msg) {
  rbxStyle();
  document.getElementById("rbxs-toast")?.remove();
  const d = document.createElement("div");
  d.id = "rbxs-toast";
  d.textContent = msg;
  document.body.append(d);
  setTimeout(() => d.remove(), 3500);
}

// Roblox bazi sayfalarda (or. avatar) klavye/fare/odak olaylarini yakaliyor, inputlara yazilamiyor.
// Bizim pencereden gelen olaylari sayfa scriptlerinden once (document_start, window capture) yakalayip durduruyoruz;
// klavyeyi aktif pencerenin onKey'ine biz iletiyoruz.
let rbxActiveModal = null;
if (typeof location !== "undefined" && location.protocol.startsWith("http")) {
  for (const type of ["keydown", "keyup", "keypress", "focusin", "focusout", "mousedown", "pointerdown", "touchstart", "wheel", "paste", "copy", "cut"]) {
    window.addEventListener(
      type,
      (e) => {
        if (!e.target?.closest?.("#rbxs-modal")) return;
        if (type === "keydown" && rbxActiveModal) {
          if (e.key === "Escape") rbxActiveModal.close();
          else rbxActiveModal.onKey?.(e);
        }
        e.stopImmediatePropagation();
      },
      true
    );
  }
}

function rbxModal(title) {
  rbxStyle();
  rbxActiveModal?.close();
  const wrap = document.createElement("div");
  wrap.id = "rbxs-modal";
  wrap.innerHTML = `<div class="rbxs-m-box"><div class="rbxs-m-head"><span class="rbxs-m-title"></span><button class="rbxs-m-x" title="${rbxT("Close")}">✕</button></div><div class="rbxs-m-body"></div></div>`;
  wrap.querySelector(".rbxs-m-title").textContent = title;
  // odak pencerede degilken Esc
  const esc = (e) => e.key === "Escape" && modal.close();
  const modal = {
    body: wrap.querySelector(".rbxs-m-body"),
    head: wrap.querySelector(".rbxs-m-head"),
    onKey: null,
    close() {
      wrap.remove();
      document.removeEventListener("keydown", esc, true);
      if (rbxActiveModal === modal) rbxActiveModal = null;
    },
  };
  wrap.onclick = (e) => e.target === wrap && modal.close();
  wrap.querySelector(".rbxs-m-x").onclick = modal.close;
  document.addEventListener("keydown", esc, true);
  document.body.append(wrap);
  rbxActiveModal = modal;
  return modal;
}

// Liste satiri: { img, title, sub, value, href, onClick, action }; img anahtari yoksa resim kutusu cizilmez
function rbxListItem(o) {
  const { img, title, sub, value, href, onClick, action } = o;
  const el = document.createElement(href && !action ? "a" : "div");
  el.className = "rbxs-li";
  if (href) {
    if (action) el.dataset.href = href;
    else el.href = href;
    // Roblox sayfasi link tiklamalarini iptal edebiliyor: gezinmeyi kendimiz yapiyoruz
    if (!onClick) {
      el.onclick = (e) => {
        if (e.target.closest?.("button")) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey || e.shiftKey) window.open(href);
        else location.href = href;
      };
    }
  }
  if (onClick) el.onclick = onClick;
  if ("img" in o) {
    const im = document.createElement("img");
    if (img) im.src = img;
    el.append(im);
  }
  const t = document.createElement("div");
  t.className = "t";
  const b = document.createElement("b");
  b.textContent = title;
  t.append(b);
  if (sub) {
    const s = document.createElement("span");
    s.textContent = sub;
    t.append(s);
  }
  el.append(t);
  if (value != null) {
    const v = document.createElement("div");
    v.className = "v";
    v.textContent = value;
    el.append(v);
  }
  if (action) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "rbxs-btn";
    btn.textContent = action.label;
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      action.onClick?.(btn, e);
    };
    el.append(btn);
  }
  return el;
}

// Debounce'lu MutationObserver: fn her DOM degisikliginden `ms` sonra calisir
function rbxObserve(fn, ms = 500) {
  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(fn, ms);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", fn);
}
