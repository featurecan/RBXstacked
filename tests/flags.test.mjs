// Uzak ozellik kapatma (flags.json): ayristirma, ayarlara uygulama, bridge ve background davranislari.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const makeLocalStorage = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    _map: m,
  };
};

const loadSettings = (lsInit = {}) => {
  const localStorage = makeLocalStorage(lsInit);
  const ctx = vm.createContext({ console, localStorage });
  vm.runInContext(
    readFileSync("js/settings.js", "utf8") + "\n;globalThis.__t = { RBX_DEFAULTS, rbxIsBoolKey, rbxParseFlags, rbxApplyFlags, rbxGetSettings };",
    ctx
  );
  return { ...ctx.__t, localStorage };
};

const loadBridge = ({ sync = {}, local = {} } = {}) => {
  const localStorage = makeLocalStorage();
  const events = [];
  const listeners = [];
  const syncStore = { ...sync };
  const localStore = { ...local };
  const get = (store) => (keys, cb) => {
    let res;
    if (keys == null) res = { ...store };
    else if (typeof keys === "string") res = keys in store ? { [keys]: store[keys] } : {};
    else res = Object.fromEntries(keys.filter((k) => k in store).map((k) => [k, store[k]]));
    if (cb) cb(res);
    return Promise.resolve(res);
  };
  const ctx = vm.createContext({
    console,
    localStorage,
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    window: { dispatchEvent: (e) => events.push(e.type) },
    chrome: {
      storage: {
        sync: { get: get(syncStore) },
        local: { get: get(localStore) },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    },
  });
  const src = readFileSync("js/settings.js", "utf8") + "\n" + readFileSync("js/bridge.js", "utf8");
  vm.runInContext(src + "\n;globalThis.__t = { rbxGetSettings };", ctx);
  return {
    rbxGetSettings: ctx.__t.rbxGetSettings,
    localStorage,
    events,
    syncStore,
    localStore,
    emitChange: (ch, area) => listeners.forEach((fn) => fn(ch, area)),
  };
};

const loadBackground = ({ sync = {}, local = {}, session = {}, fetchImpl } = {}) => {
  const stores = { sync: { ...sync }, local: { ...local }, session: { ...session } };
  const makeArea = (name) => ({
    get(keys, cb) {
      const s = stores[name];
      let res;
      if (keys == null) res = { ...s };
      else if (typeof keys === "string") res = keys in s ? { [keys]: s[keys] } : {};
      else res = Object.fromEntries(keys.filter((k) => k in s).map((k) => [k, s[k]]));
      if (cb) cb(res);
      return Promise.resolve(res);
    },
    set(obj) {
      Object.assign(stores[name], obj);
      return Promise.resolve();
    },
    remove(k) {
      delete stores[name][k];
      return Promise.resolve();
    },
  });
  const hooks = { onInstalled: [], onStartup: [], onAlarm: [], onMenuClick: [], onChanged: [] };
  const executed = [];
  const ctx = vm.createContext({
    console,
    fetch: fetchImpl || (async () => ({ ok: true, json: async () => ({ disabled: [] }) })),
    importScripts(...files) {
      for (const f of files) vm.runInContext(readFileSync(f, "utf8"), ctx);
    },
    chrome: {
      runtime: {
        onInstalled: { addListener: (fn) => hooks.onInstalled.push(fn) },
        onStartup: { addListener: (fn) => hooks.onStartup.push(fn) },
        onMessage: { addListener() {} },
        getManifest: () => ({ version: "1.14.0" }),
        getURL: (p) => "chrome-extension://test/" + p,
      },
      storage: {
        sync: makeArea("sync"),
        local: makeArea("local"),
        session: makeArea("session"),
        onChanged: { addListener: (fn) => hooks.onChanged.push(fn) },
      },
      alarms: {
        create() {},
        get: (_name, cb) => cb?.({ periodInMinutes: 0.5 }),
        onAlarm: { addListener: (fn) => hooks.onAlarm.push(fn) },
      },
      contextMenus: {
        create() {},
        onClicked: { addListener: (fn) => hooks.onMenuClick.push(fn) },
      },
      notifications: { create() {}, clear() {}, onClicked: { addListener() {} } },
      tabs: { create() {}, query: async () => [] },
      i18n: { getMessage: () => "" },
      scripting: { executeScript: (opts) => executed.push(opts) },
    },
  });
  vm.runInContext(readFileSync("background.js", "utf8") + "\n;globalThis.__t = { fetchFlags, settings, FLAGS_URL };", ctx);
  return { ...ctx.__t, stores, hooks, executed, ctx };
};

test("flags.json: gecerli JSON ve bos disabled dizisi", () => {
  const data = JSON.parse(readFileSync("flags.json", "utf8"));
  assert.deepEqual(data, { disabled: [] });
});

test("rbxParseFlags: sadece bilinen boolean anahtarlari alir, bozuk veriyi reddeder", () => {
  const { rbxParseFlags } = loadSettings();
  assert.deepEqual([...rbxParseFlags({ disabled: [] })], []);
  assert.deepEqual(
    [
      ...rbxParseFlags({
        disabled: ["hideAds", "hideAds", "playtime", "lang", "theme", "cashFx", "friendInterval", "unknown", "__proto__", "constructor", "toString", 123, null, {}],
        enabled: ["petCat"],
        theme: "amoled",
        petCat: true,
      }),
    ],
    ["hideAds", "playtime"]
  );
  for (const bad of [null, undefined, "hideAds", 42, [], {}, { disabled: null }, { disabled: "hideAds" }, { disabled: { hideAds: true } }]) {
    assert.equal(rbxParseFlags(bad), null);
  }
});

test("rbxGetSettings ve rbxApplyFlags: sadece kapatir, kullanici tercihini bozmaz", () => {
  const userPrefs = JSON.stringify({ hideAds: true, petCat: false, theme: "amoled", lang: "tr" });
  const { rbxGetSettings, rbxApplyFlags, RBX_DEFAULTS, localStorage } = loadSettings({
    "rbxstacked-settings": userPrefs,
    "rbxstacked-flags": JSON.stringify(["hideAds", "petCat", "theme", "lang", "unknown", "__proto__"]),
  });
  const s = rbxGetSettings();
  assert.equal(s.hideAds, false);
  assert.equal(s.petCat, false);
  assert.equal(s.theme, "amoled");
  assert.equal(s.lang, "tr");
  assert.equal("unknown" in s, false);
  assert.equal(localStorage.getItem("rbxstacked-settings"), userPrefs);

  // Bayrak kaldirilinca kullanici tercihi geri doner
  localStorage.setItem("rbxstacked-flags", "[]");
  assert.equal(rbxGetSettings().hideAds, true);

  // Bozuk localStorage bayragi ayarlari bozmaz
  localStorage.setItem("rbxstacked-flags", "{broken");
  assert.equal(rbxGetSettings().hideAds, true);
  assert.equal(rbxGetSettings().theme, "amoled");

  // rbxApplyFlags girdi nesnesini degistirmez
  const base = { ...RBX_DEFAULTS, avatarStack: true };
  const next = rbxApplyFlags(base, ["avatarStack"]);
  assert.equal(next.avatarStack, false);
  assert.equal(base.avatarStack, true);
});

test("bridge.js: local disabledFlags degisince localStorage ve event guncellenir, sync degismez", () => {
  const b = loadBridge({ sync: { hideAds: true, avatarStack: true }, local: { disabledFlags: [] } });
  assert.equal(b.rbxGetSettings().hideAds, true);
  const initialEvents = b.events.length;

  // Ilgisiz local degisiklik event atmaz
  b.localStore.playtime = { g1: { minutes: 5 } };
  b.emitChange({ playtime: { newValue: b.localStore.playtime } }, "local");
  assert.equal(b.events.length, initialEvents);

  // disabledFlags guncellenince ozellik kapanir, kullanici sync verisi korunur
  b.localStore.disabledFlags = ["hideAds", "theme", "unknown"];
  b.emitChange({ disabledFlags: { newValue: b.localStore.disabledFlags } }, "local");
  assert.equal(b.events.length, initialEvents + 1);
  assert.equal(b.rbxGetSettings().hideAds, false);
  assert.equal(b.rbxGetSettings().avatarStack, true);
  assert.equal(b.syncStore.hideAds, true);
  assert.equal(JSON.parse(b.localStorage.getItem("rbxstacked-settings")).hideAds, true);
  assert.deepEqual(JSON.parse(b.localStorage.getItem("rbxstacked-flags")), ["hideAds"]);

  // Bayrak temizlenince tekrar acilir
  b.localStore.disabledFlags = [];
  b.emitChange({ disabledFlags: { newValue: [] } }, "local");
  assert.equal(b.rbxGetSettings().hideAds, true);
});

test("background.js: fetchFlags basarida kaydeder, hata veya bozuk veride son listeyi korur", async () => {
  const seen = [];
  let response = async () => ({ ok: true, json: async () => ({ disabled: ["playtime", "copyId", "theme", "bogus"] }) });
  const bg = loadBackground({
    sync: { playtime: true, copyId: true, theme: "amoled" },
    fetchImpl: async (url, opts) => {
      seen.push({ url, opts });
      return response();
    },
  });

  assert.equal(bg.FLAGS_URL, "https://raw.githubusercontent.com/featurecan/RBXstacked/master/flags.json");
  assert.deepEqual([...(await bg.fetchFlags())], ["playtime", "copyId"]);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);
  assert.equal(seen[0].url, bg.FLAGS_URL);
  assert.equal(seen[0].opts.cache, "no-store");

  // settings() kapatilanlari false doner, sync'i degistirmez
  const s = await bg.settings();
  assert.equal(s.playtime, false);
  assert.equal(s.copyId, false);
  assert.equal(s.theme, "amoled");
  assert.equal(bg.stores.sync.playtime, true);
  assert.equal(bg.stores.sync.copyId, true);

  // Ag hatasi -> son liste korunur
  response = async () => {
    throw new Error("offline");
  };
  assert.equal(await bg.fetchFlags(), null);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);

  // HTTP 500 -> son liste korunur
  response = async () => ({ ok: false, status: 500, json: async () => ({ disabled: [] }) });
  assert.equal(await bg.fetchFlags(), null);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);

  // Bozuk JSON -> son liste korunur
  response = async () => ({
    ok: true,
    json: async () => {
      throw new SyntaxError("bad json");
    },
  });
  assert.equal(await bg.fetchFlags(), null);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);

  // Bozuk sema -> son liste korunur
  response = async () => ({ ok: true, json: async () => ({ disabled: "playtime" }) });
  assert.equal(await bg.fetchFlags(), null);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);

  response = async () => ({ ok: true, json: async () => ({}) });
  assert.equal(await bg.fetchFlags(), null);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["playtime", "copyId"]);

  // Bos gecerli liste -> temizler ve kullanici ayarlari geri doner
  response = async () => ({ ok: true, json: async () => ({ disabled: [] }) });
  assert.deepEqual([...(await bg.fetchFlags())], []);
  assert.deepEqual([...bg.stores.local.disabledFlags], []);
  assert.equal((await bg.settings()).playtime, true);
});

test("background.js: copyId menusu kill switch kapaliyken calismaz", async () => {
  const bg = loadBackground({
    sync: { copyId: true },
    local: { disabledFlags: ["copyId"] },
  });
  const click = bg.hooks.onMenuClick[0];
  await click({ menuItemId: "rbxs-copyid", linkUrl: "https://www.roblox.com/catalog/12345/hat" }, { id: 7 });
  assert.equal(bg.executed.length, 0);

  bg.stores.local.disabledFlags = [];
  await click({ menuItemId: "rbxs-copyid", linkUrl: "https://www.roblox.com/catalog/12345/hat" }, { id: 7 });
  assert.equal(bg.executed.length, 1);
});

test("background.js: install, startup ve 720. tick alarminda flags.json cekilir", async () => {
  const urls = [];
  const bg = loadBackground({
    sync: { playtime: false, friendNotify: false, robuxCash: false, updateCheck: false, priceAlerts: false, tradeNotify: false },
    fetchImpl: async (url) => {
      urls.push(url);
      if (url.endsWith("flags.json")) return { ok: true, json: async () => ({ disabled: ["hideAds"] }) };
      return { ok: true, json: async () => ({ version: "1.14.0" }) };
    },
  });

  bg.hooks.onInstalled[0]({ reason: "update" });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(urls.filter((u) => u === bg.FLAGS_URL).length, 1);
  assert.deepEqual([...bg.stores.local.disabledFlags], ["hideAds"]);

  bg.hooks.onStartup[0]();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(urls.filter((u) => u === bg.FLAGS_URL).length, 2);

  bg.stores.session.tick = 720;
  await bg.hooks.onAlarm[0]({ name: "rbxs-tick" });
  assert.equal(urls.filter((u) => u === bg.FLAGS_URL).length, 3);
});
