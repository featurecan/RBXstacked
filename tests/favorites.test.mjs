// Favori oyunlar hizli baslatma: ayar, API/ayristirma, onbellek, katilim, Ctrl+K, popup ve ceviriler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const plain = (x) => JSON.parse(JSON.stringify(x));

const makeLocalArea = (init = {}) => {
  const store = { ...init };
  return {
    store,
    get(keys, cb) {
      let res;
      if (keys == null) res = { ...store };
      else if (typeof keys === "string") res = keys in store ? { [keys]: store[keys] } : {};
      else res = Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]));
      if (cb) cb(res);
      return Promise.resolve(res);
    },
    set(obj) {
      Object.assign(store, obj);
      return Promise.resolve();
    },
    remove(k) {
      for (const key of Array.isArray(k) ? k : [k]) delete store[key];
      return Promise.resolve();
    },
  };
};

const loadCommon = ({ fetchImpl, sendMessage, localInit = {} } = {}) => {
  const local = makeLocalArea(localInit);
  const ss = new Map();
  const loc = { protocol: "https:", href: "https://www.roblox.com/home" };
  const ctx = vm.createContext({
    console,
    setTimeout: (fn, ms) => (ms >= 1000 ? 0 : setTimeout(fn, ms)),
    clearTimeout,
    Intl,
    URL,
    location: loc,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: (k) => ss.get(k) ?? null, setItem: (k, v) => ss.set(k, v) },
    chrome: {
      runtime: {
        lastError: null,
        sendMessage: sendMessage || ((_msg, cb) => cb?.({ ok: true })),
      },
      storage: { local },
    },
    window: { addEventListener() {} },
    addEventListener() {},
    fetch: fetchImpl || (async () => ({ ok: true, status: 200, json: async () => ({}) })),
  });
  const src = ["js/settings.js", "js/i18n.js", "js/common.js"].map((f) => readFileSync(f, "utf8")).join("\n");
  vm.runInContext(
    src +
      "\n;globalThis.__t = { RBX_DEFAULTS, rbxIsBoolKey, rbxParseFlags, rbxApplyFlags, rbxFavoritesUrl, rbxParseFavorites, rbxFavoriteGames, rbxJoinGame, rbxFavMem, RBX_TR };",
    ctx
  );
  return { ...ctx.__t, ctx, local, loc };
};

// Basit DOM taklidi: quick.js ve popup.js testleri icin
const makeEl = (tag) => {
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    children: [],
    dataset: {},
    style: {},
    attrs: {},
    disabled: false,
    value: "",
    href: "",
    _text: "",
    get className() {
      return [...classes].join(" ");
    },
    set className(v) {
      classes.clear();
      for (const c of String(v || "").split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
      toggle: (c, on) => (on === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : on ? classes.add(c) : classes.delete(c)),
    },
    get textContent() {
      return this._text || this.children.map((c) => c.textContent).join("");
    },
    set textContent(v) {
      this._text = String(v ?? "");
      this.children = [];
    },
    set innerHTML(v) {
      this._text = String(v ?? "");
      this.children = [];
    },
    setAttribute(k, v) {
      this.attrs[k] = String(v);
    },
    getAttribute(k) {
      return this.attrs[k] ?? null;
    },
    append(...nodes) {
      for (const n of nodes) {
        if (n && typeof n === "object") {
          n.parentElement = this;
          this.children.push(n);
        }
      }
    },
    after(...nodes) {
      if (this.parentElement) this.parentElement.append(...nodes);
    },
    insertBefore(node) {
      this.append(node);
    },
    replaceChildren(...nodes) {
      this.children = [];
      this._text = "";
      this.append(...nodes);
    },
    focus() {},
    scrollIntoView() {},
    remove() {
      if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((c) => c !== this);
    },
    closest: (sel) => (sel === "button" && tag.toLowerCase() === "button" ? el : null),
  };
  return el;
};

const findAll = (root, pred, out = []) => {
  for (const c of root.children || []) {
    if (pred(c)) out.push(c);
    findAll(c, pred, out);
  }
  return out;
};

test("favoriteGames ayari varsayilan true ve remote kill switch ile kapatilabilir", () => {
  const { RBX_DEFAULTS, rbxIsBoolKey, rbxParseFlags, rbxApplyFlags } = loadCommon();
  assert.equal(RBX_DEFAULTS.favoriteGames, true);
  assert.equal(rbxIsBoolKey("favoriteGames"), true);
  assert.deepEqual([...rbxParseFlags({ disabled: ["favoriteGames"] })], ["favoriteGames"]);
  assert.equal(rbxApplyFlags({ ...RBX_DEFAULTS }, ["favoriteGames"]).favoriteGames, false);
});

test("rbxFavoritesUrl ve rbxParseFavorites: dogru endpoint, ayristirma ve tekillestirme", () => {
  const { rbxFavoritesUrl, rbxParseFavorites } = loadCommon();
  assert.equal(
    rbxFavoritesUrl(12345),
    "https://games.roblox.com/v2/users/12345/favorite/games?accessFilter=2&limit=50&sortOrder=Desc"
  );
  const parsed = rbxParseFavorites({
    data: [
      { id: 994732206, name: "Blox Fruits", creator: { name: "Gamer Robot Inc" }, rootPlace: { id: 2753915549, name: "Blox Fruits" }, placeVisits: 40000000000 },
      { id: 994732206, name: "Duplicate", rootPlace: { id: 2753915549 } },
      { id: 383310974, name: "", rootPlace: { id: 920587237, name: "Adopt Me!" } },
      { id: 111, name: "Missing place", rootPlace: null },
      { name: "Missing universe", rootPlace: { id: 222 } },
    ],
  });
  assert.deepEqual(plain(parsed), [
    { universeId: 994732206, placeId: 2753915549, name: "Blox Fruits", creator: "Gamer Robot Inc", visits: 40000000000 },
    { universeId: 383310974, placeId: 920587237, name: "Adopt Me!", creator: "", visits: 0 },
  ]);
});

test("rbxFavoriteGames: oturum kapali, bos liste, basarili onbellek, kullanici degisimi ve hata durumlari", async () => {
  const calls = [];
  let mode = "ok";
  const c = loadCommon({
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.includes("/favorite/games")) {
        if (mode === "401") return { ok: false, status: 401, json: async () => ({}) };
        if (mode === "500") return { ok: false, status: 500, json: async () => ({}) };
        if (mode === "empty") return { ok: true, status: 200, json: async () => ({ data: [] }) };
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [{ id: 500, name: "DOORS", creator: { name: "LSPLASH" }, rootPlace: { id: 6516141723, name: "DOORS" }, placeVisits: 5000 }],
          }),
        };
      }
      if (url.includes("thumbnails.roblox.com")) {
        return { ok: true, status: 200, json: async () => ({ data: [{ targetId: 500, imageUrl: "https://tr.rbxcdn.com/doors.png" }] }) };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    },
  });

  // Oturum kapali: hic istek atmaz
  assert.deepEqual(plain(await c.rbxFavoriteGames({ userId: null })), { status: "logged_out", items: [] });
  assert.equal(calls.length, 0);

  // Basarili cekim + ikon
  const r1 = await c.rbxFavoriteGames({ userId: 7 });
  assert.equal(r1.status, "ok");
  assert.equal(r1.cached, false);
  assert.equal(r1.items.length, 1);
  assert.equal(r1.items[0].icon, "https://tr.rbxcdn.com/doors.png");
  assert.equal(calls.length, 2);

  // Bellek onbelleginden doner (ek istek yok)
  const r2 = await c.rbxFavoriteGames({ userId: 7 });
  assert.equal(r2.cached, true);
  assert.equal(calls.length, 2);

  // Bellek temizlense bile chrome.storage.local onbelleginden doner
  c.rbxFavMem.clear();
  const r3 = await c.rbxFavoriteGames({ userId: 7 });
  assert.equal(r3.cached, true);
  assert.equal(r3.items[0].placeId, 6516141723);
  assert.equal(calls.length, 2);

  // Baska kullanici icin eski onbellek donmez
  mode = "empty";
  const r4 = await c.rbxFavoriteGames({ userId: 8 });
  assert.deepEqual(plain(r4), { status: "empty", items: [], cached: false });
  assert.equal(calls.length, 3); // Bos listede thumbnail istegi atilmaz

  // Bos liste de onbelleklenir
  const r5 = await c.rbxFavoriteGames({ userId: 8 });
  assert.equal(r5.cached, true);
  assert.equal(calls.length, 3);

  // force: true onbellegi atlar, 401 oturum kapali doner
  mode = "401";
  const r6 = await c.rbxFavoriteGames({ userId: 8, force: true });
  assert.deepEqual(plain(r6), { status: "logged_out", items: [] });

  // HTTP 500 hata durumu
  mode = "500";
  const r7 = await c.rbxFavoriteGames({ userId: 8, force: true });
  assert.equal(r7.status, "error");
  assert.equal(r7.error, "HTTP 500");
});

test("rbxJoinGame ve background.js: jobId olmadan joinMultiplayerGame, varsa joinGameInstance ve fallback", async () => {
  // 1) background.js MAIN-world calistiricisini test et
  const executed = [];
  let messageHandler = null;
  const bgCtx = vm.createContext({
    console,
    fetch: async () => ({ ok: true, json: async () => ({ disabled: [] }) }),
    importScripts(...files) {
      for (const f of files) vm.runInContext(readFileSync(f, "utf8"), bgCtx);
    },
    chrome: {
      runtime: {
        onInstalled: { addListener() {} },
        onStartup: { addListener() {} },
        onMessage: { addListener: (fn) => (messageHandler = fn) },
        getManifest: () => ({ version: "1.14.0" }),
        getURL: (p) => "chrome-extension://test/" + p,
      },
      storage: {
        sync: makeLocalArea(),
        local: makeLocalArea(),
        session: makeLocalArea(),
        onChanged: { addListener() {} },
      },
      alarms: { create() {}, get: (_n, cb) => cb?.({ periodInMinutes: 0.5 }), onAlarm: { addListener() {} } },
      contextMenus: { create() {}, onClicked: { addListener() {} } },
      notifications: { create() {}, clear() {}, onClicked: { addListener() {} } },
      tabs: { create() {}, query: async () => [] },
      i18n: { getMessage: () => "" },
      scripting: {
        executeScript: async (opts) => {
          executed.push(opts);
          return [{ result: true }];
        },
      },
    },
  });
  vm.runInContext(readFileSync("background.js", "utf8"), bgCtx);

  const sendBg = (msg) => new Promise((resolve) => messageHandler(msg, { tab: { id: 5 }, frameId: 0 }, resolve));

  // jobId olmadan favori oyun katilimi -> joinMultiplayerGame
  const res1 = await sendBg({ type: "rbxs-join", placeId: 2753915549 });
  assert.equal(res1.ok, true);
  assert.equal(executed[0].world, "MAIN");
  const mpCalls = [];
  const instCalls = [];
  const runMain = (call, gl) =>
    vm.runInNewContext(`(${call.func.toString()})(...args)`, {
      window: { Roblox: { GameLauncher: gl } },
      args: call.args,
    });
  assert.equal(
    runMain(executed[0], {
      joinMultiplayerGame: (p) => mpCalls.push(p),
      joinGameInstance: (p, j) => instCalls.push([p, j]),
    }),
    true
  );
  assert.deepEqual(mpCalls, [2753915549]);
  assert.deepEqual(instCalls, []);

  // jobId ile mevcut server katilimi -> joinGameInstance
  const res2 = await sendBg({ type: "rbxs-join", placeId: 2753915549, jobId: "srv-1" });
  assert.equal(res2.ok, true);
  assert.equal(
    runMain(executed[1], {
      joinMultiplayerGame: (p) => mpCalls.push(p),
      joinGameInstance: (p, j) => instCalls.push([p, j]),
    }),
    true
  );
  assert.deepEqual(instCalls, [[2753915549, "srv-1"]]);

  // GameLauncher yoksa false doner
  assert.equal(runMain(executed[0], {}), false);

  // 2) rbxJoinGame fallback davranisi
  const sent = [];
  let reply = { ok: true };
  const c = loadCommon({
    sendMessage: (msg, cb) => {
      sent.push(msg);
      cb?.(reply);
    },
  });
  assert.equal(await c.rbxJoinGame(2753915549), true);
  assert.deepEqual(plain(sent[0]), { type: "rbxs-join", placeId: 2753915549 });
  assert.equal(c.loc.href, "https://www.roblox.com/home");

  reply = { ok: false };
  assert.equal(await c.rbxJoinGame(2753915549), false);
  assert.equal(c.loc.href, "roblox://experiences/start?placeId=2753915549");

  assert.equal(await c.rbxJoinGame(2753915549, "abc-123"), false);
  assert.equal(c.loc.href, "roblox://experiences/start?placeId=2753915549&gameInstanceId=abc-123");
});

test("serverlist.js hashJoin: #rbxs-join=placeId ve #rbxs-join=placeId:jobId desteklenir", () => {
  const joined = [];
  const ls = new Map();
  const loc = { hash: "#rbxs-join=2753915549", pathname: "/games/2753915549", search: "" };
  const replaced = [];
  const ctx = vm.createContext({
    console,
    setTimeout: (fn, ms) => (ms >= 1000 ? 0 : setTimeout(fn, ms)),
    clearTimeout,
    __rbxsTest: {},
    location: loc,
    history: { replaceState: (_s, _t, u) => replaced.push(u) },
    localStorage: { getItem: (k) => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
    document: { documentElement: {}, getElementById: () => null, querySelector: () => null },
    window: { addEventListener() {} },
    MutationObserver: class { observe() {} },
    rbxGetSettings: () => ({ pagedServers: false }),
    rbxT: (s) => s,
    rbxExpect() {},
    rbxJoinGame: (p, j) => (joined.push([p, j]), Promise.resolve(true)),
  });
  vm.runInContext(readFileSync("js/serverlist.js", "utf8"), ctx);

  ctx.__rbxsTest.hashJoin();
  assert.deepEqual(joined, [["2753915549", undefined]]);
  assert.equal(replaced[0], "/games/2753915549");
  assert.equal(ls.has("rbxs-last-server"), false);

  loc.hash = "#rbxs-join=2753915549:job-99";
  ctx.__rbxsTest.hashJoin();
  assert.deepEqual(joined[1], ["2753915549", "job-99"]);
  assert.equal(JSON.parse(ls.get("rbxs-last-server")).jobId, "job-99");
});

test("quick.js: bos aramada favorileri gosterir, Join tek tikla baslatir, ayar kapaliyken gizler", async () => {
  let settings = { quickSearch: true, favoriteGames: true };
  let favRes = {
    status: "ok",
    items: [{ universeId: 10, placeId: 2753915549, name: "Blox Fruits", creator: "Gamer Robot", icon: "https://img/bf.png" }],
  };
  let favCalls = 0;
  const joined = [];
  let modalBody = null;

  const ctx = vm.createContext({
    console,
    setTimeout: (fn, ms) => (ms >= 1000 ? 0 : setTimeout(fn, ms)),
    clearTimeout,
    crypto: { randomUUID: () => "uuid-1" },
    __rbxsTest: {},
    location: { href: "https://www.roblox.com/home" },
    window: { open() {} },
    document: {
      createElement: makeEl,
      addEventListener() {},
    },
    rbxGetSettings: () => settings,
    rbxMyId: async () => 42,
    rbxT: (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s),
    rbxShort: (n) => String(n),
    rbxGet: async () => ({}),
    rbxThumbs: async () => new Map(),
    rbxRolimons: async () => null,
    rbxJoinGame: async (pid) => (joined.push(pid), true),
    rbxFavoriteGames: async () => {
      favCalls++;
      return favRes;
    },
    rbxModal: () => {
      modalBody = makeEl("div");
      return { body: modalBody, close() {}, onKey: null };
    },
    rbxListItem: (o) => {
      const row = makeEl(o.href && !o.action ? "a" : "div");
      row.className = "rbxs-li";
      if (o.href) {
        if (o.action) row.dataset.href = o.href;
        else row.href = o.href;
      }
      const b = makeEl("b");
      b.textContent = o.title;
      row.append(b);
      if (o.action) {
        const btn = makeEl("button");
        btn.className = "rbxs-btn";
        btn.textContent = o.action.label;
        btn.onclick = (e) => {
          e?.preventDefault?.();
          e?.stopPropagation?.();
          o.action.onClick(btn, e);
        };
        row.append(btn);
      }
      return row;
    },
  });
  vm.runInContext(readFileSync("js/quick.js", "utf8"), ctx);

  // Acik + basarili liste: Favorites bolumu Pages'in ustunde, Join butonu calisir
  await ctx.__rbxsTest.open();
  await new Promise((r) => setTimeout(r, 0));
  const list = modalBody.children[1];
  const secs = list.children.filter((c) => c.classList.contains("rbxs-sec")).map((c) => c.textContent);
  assert.deepEqual(secs, ["Favorites", "Pages"]);
  const joinBtn = findAll(list, (c) => c.tagName === "BUTTON" && c.textContent === "Join")[0];
  assert.ok(joinBtn);
  joinBtn.onclick({ preventDefault() {}, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(joined, [2753915549]);

  // Oturum kapali ve bos durumlar
  favRes = { status: "logged_out", items: [] };
  await ctx.__rbxsTest.open();
  await new Promise((r) => setTimeout(r, 0));
  assert.match(modalBody.children[1].textContent, /not logged in/i);

  favRes = { status: "empty", items: [] };
  await ctx.__rbxsTest.open();
  await new Promise((r) => setTimeout(r, 0));
  assert.match(modalBody.children[1].textContent, /No favorite games yet/);

  // Ayar kapaliyken favoriler cekilmez ve gosterilmez
  const before = favCalls;
  settings = { quickSearch: true, favoriteGames: false };
  await ctx.__rbxsTest.open();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(favCalls, before);
  const secsOff = modalBody.children[1].children.filter((c) => c.classList.contains("rbxs-sec")).map((c) => c.textContent);
  assert.deepEqual(secsOff, ["Pages"]);
});

test("popup.html ve popup.js: Favoriler sekmesi, tek tikla Join ve ayar anahtari", async () => {
  const html = readFileSync("popup.html", "utf8");
  assert.match(html, /data-tab="favs"/);
  assert.match(html, /id="favs"/);

  const tabsOpened = [];
  const syncArea = makeLocalArea({ favoriteGames: true });
  const localArea = makeLocalArea({});
  const sections = Object.fromEntries(["friends", "favs", "time", "wish", "settings"].map((id) => [id, Object.assign(makeEl("section"), { id })]));
  const buttons = ["friends", "favs", "time", "wish", "settings"].map((t) => {
    const b = makeEl("button");
    b.dataset.tab = t;
    return b;
  });
  const ver = makeEl("small");
  const openRoblox = makeEl("button");
  const openFeatures = makeEl("button");
  let favRes = {
    status: "ok",
    items: [{ universeId: 10, placeId: 920587237, name: "Adopt Me!", creator: "Uplift Games", icon: "https://img/am.png" }],
  };

  const ctx = vm.createContext({
    console,
    setTimeout,
    Intl,
    localStorage: { getItem: (k) => (k === "rbxs-tab" ? "favs" : null), setItem() {} },
    document: {
      documentElement: { lang: "en", style: { setProperty() {} } },
      createElement: makeEl,
      querySelector: (sel) => ({ "#ver": ver, "#openRoblox": openRoblox, "#openFeatures": openFeatures, "#friends": sections.friends, "#favs": sections.favs, "#time": sections.time, "#wish": sections.wish, "#settings": sections.settings }[sel] || null),
      querySelectorAll: (sel) => (sel === ".tabs button" ? buttons : sel === ".tab" ? Object.values(sections) : []),
    },
    chrome: {
      runtime: { getManifest: () => ({ version: "1.14.0" }), getURL: (p) => p, openOptionsPage() {}, sendMessage() {} },
      tabs: { create: ({ url }) => tabsOpened.push(url) },
      storage: { sync: syncArea, local: localArea },
    },
    rbxPageLang() {},
    rbxFavoriteGames: async () => favRes,
  });

  const src = ["js/settings.js", "js/i18n.js", "popup.js"].map((f) => readFileSync(f, "utf8")).join("\n");
  vm.runInContext(src + "\n;globalThis.__p = { loadFavs, loadSettings, GROUPS };", ctx);
  await new Promise((r) => setTimeout(r, 10));

  // Favoriler listelendi ve Join #rbxs-join=placeId ile sekme aciyor
  const joinBtn = findAll(sections.favs, (c) => c.tagName === "BUTTON" && c.textContent === "Join")[0];
  assert.ok(joinBtn);
  joinBtn.onclick();
  assert.deepEqual(tabsOpened, ["https://www.roblox.com/games/920587237#rbxs-join=920587237"]);

  // Ayarlar grubunda favoriteGames anahtari var
  const gamesGroup = ctx.__p.GROUPS.find(([name]) => name === "Games and servers");
  assert.equal(gamesGroup[1].favoriteGames, "Favorite games quick launch");

  // Bos ve oturum kapali durumlari
  favRes = { status: "empty", items: [] };
  await ctx.__p.loadFavs();
  assert.match(sections.favs.textContent, /No favorite games yet/);

  favRes = { status: "logged_out", items: [] };
  await ctx.__p.loadFavs();
  assert.match(sections.favs.textContent, /not logged in/i);

  // Ayar kapatilinca kapali mesaji gosterilir
  syncArea.store.favoriteGames = false;
  await ctx.__p.loadFavs();
  assert.match(sections.favs.textContent, /is off/i);
});

test("js/i18n.js: yeni favori cevirileri mevcut ve RBX_TR alfabetik sirali", () => {
  const { RBX_TR } = loadCommon();
  for (const key of [
    "Couldn't load favorite games.",
    "Favorite game",
    "Favorite games quick launch",
    "Favorite games quick launch is off (turn it on in Settings).",
    "Favorites",
    "No favorite games yet.",
  ]) {
    assert.ok(RBX_TR[key], `missing translation: ${key}`);
  }
  const keys = Object.keys(RBX_TR);
  const sorted = [...keys].sort((a, b) => a.localeCompare(b, "en"));
  assert.deepEqual(keys, sorted);
});
