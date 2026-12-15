// Firefox MV3 tek manifest ve arka plan (Event Page vs Service Worker) uyumluluk testleri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const loadBackgroundEnv = ({ firefox = false } = {}) => {
  const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
  const stores = { sync: { copyId: true }, local: {}, session: {} };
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
  const notifications = [];
  const menus = [];
  const executed = [];
  const hooks = { onInstalled: [], onMenuClick: [], onMessage: [] };
  const base = firefox ? "moz-extension://test-uuid/" : "chrome-extension://test-id/";

  const ctx = vm.createContext({
    console,
    fetch: async () => ({ ok: true, json: async () => ({ disabled: [] }) }),
    ...(firefox
      ? {}
      : {
          importScripts(...files) {
            for (const f of files) vm.runInContext(readFileSync(f, "utf8"), ctx);
          },
        }),
    chrome: {
      runtime: {
        lastError: null,
        onInstalled: { addListener: (fn) => hooks.onInstalled.push(fn) },
        onStartup: { addListener() {} },
        onMessage: { addListener: (fn) => hooks.onMessage.push(fn) },
        getManifest: () => ({ version: manifest.version }),
        getURL: (p) => base + p,
      },
      storage: {
        sync: makeArea("sync"),
        local: makeArea("local"),
        session: makeArea("session"),
        onChanged: { addListener() {} },
      },
      alarms: {
        create() {},
        get: (_name, cb) => cb?.({ periodInMinutes: 0.5 }),
        onAlarm: { addListener() {} },
      },
      contextMenus: {
        create: (opts, cb) => {
          menus.push({ opts, hasCb: typeof cb === "function" });
          cb?.();
        },
        onClicked: { addListener: (fn) => hooks.onMenuClick.push(fn) },
      },
      notifications: {
        create: (id, opts) => notifications.push({ id, opts: JSON.parse(JSON.stringify(opts)) }),
        clear() {},
        onClicked: { addListener() {} },
      },
      tabs: { create() {}, query: async () => [] },
      i18n: { getMessage: () => "" },
      scripting: { executeScript: (opts) => executed.push(opts) },
    },
  });

  if (firefox) {
    for (const f of manifest.background.scripts) vm.runInContext(readFileSync(f, "utf8"), ctx);
  } else {
    vm.runInContext(readFileSync(manifest.background.service_worker, "utf8"), ctx);
  }
  return { ctx, notifications, menus, executed, hooks };
};

test("manifest.json: tek dosyada hem Chrome service_worker hem Firefox scripts ve gecko ayarlari", () => {
  const m = JSON.parse(readFileSync("manifest.json", "utf8"));
  assert.equal(m.manifest_version, 3);
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
  assert.equal(m.background.service_worker, "background.js");
  assert.deepEqual(m.background.scripts, ["js/settings.js", "js/i18n.js", "background.js"]);
  for (const f of m.background.scripts) assert.equal(existsSync(f), true, f);
  assert.equal(m.minimum_chrome_version, "121");
  assert.match(m.browser_specific_settings.gecko.id, /^[a-z0-9._-]+@[a-z0-9._-]+$/i);
  assert.equal(m.browser_specific_settings.gecko.strict_min_version, "140.0");
  assert.deepEqual(m.browser_specific_settings.gecko.data_collection_permissions, { required: ["none"] });
});

test("background.js: Firefox Event Page ortaminda importScripts olmadan yuklenir ve priority gondermez", async () => {
  const ff = loadBackgroundEnv({ firefox: true });
  const cr = loadBackgroundEnv({ firefox: false });

  ff.hooks.onInstalled[0]({ reason: "update" });
  assert.equal(ff.menus.length, 1);
  assert.equal(ff.menus[0].hasCb, true);

  await new Promise((resolve) => ff.hooks.onMessage[0]({ type: "rbxs-test" }, {}, resolve));
  await new Promise((resolve) => cr.hooks.onMessage[0]({ type: "rbxs-test" }, {}, resolve));

  assert.equal(ff.notifications.length, 1);
  assert.equal("priority" in ff.notifications[0].opts, false);
  assert.equal(cr.notifications.length, 1);
  assert.equal(cr.notifications[0].opts.priority, 1);
});

test("background.js: Copy ID writeText reddedilirse textarea execCommand yedegine duser", async () => {
  const ff = loadBackgroundEnv({ firefox: true });
  await ff.hooks.onMenuClick[0]({ menuItemId: "rbxs-copyid", linkUrl: "https://www.roblox.com/games/1818/Classic" }, { id: 3 });
  assert.equal(ff.executed.length, 1);
  const { func, args } = ff.executed[0];
  assert.deepEqual([...args], ["1818"]);

  let copied = "";
  let removed = false;
  const runFunc = (writeText) => {
    let textVal = "";
    const fnCtx = vm.createContext({
      navigator: { clipboard: { writeText } },
      document: {
        body: { append() {} },
        createElement: () => ({
          get value() {
            return textVal;
          },
          set value(v) {
            textVal = v;
          },
          style: {},
          select() {},
          remove() {
            removed = true;
          },
        }),
        execCommand(cmd) {
          if (cmd === "copy") copied = "fallback:" + textVal;
          return true;
        },
      },
    });
    return vm.runInContext(`(${func.toString()})(${JSON.stringify(args[0])})`, fnCtx);
  };

  await runFunc(async (v) => {
    copied = "async:" + v;
  });
  assert.equal(copied, "async:1818");
  assert.equal(removed, false);

  await runFunc(async () => {
    throw new Error("NotAllowedError");
  });
  assert.equal(copied, "fallback:1818");
  assert.equal(removed, true);
});

test("scripts/pack.mjs: kok dizinli RBXstacked-firefox-<version>.zip ve --release destegi", () => {
  const src = readFileSync("scripts/pack.mjs", "utf8");
  assert.match(src, /RBXstacked-firefox-\$\{version\}\.zip/);
  const re = /^RBXstacked(?:-firefox)?-\d+\.\d+\.\d+\.(rar|zip)$/;
  assert.equal(re.test("RBXstacked-1.15.0.rar"), true);
  assert.equal(re.test("RBXstacked-1.15.0.zip"), true);
  assert.equal(re.test("RBXstacked-firefox-1.15.0.zip"), true);
  assert.equal(re.test("RBXstacked-firefox"), false);
  assert.match(src, /execFileSync\(WINRAR,\s*\[\.\.\.baseArgs,\s*"-afzip",\s*firefoxTarget,/);
  assert.match(src, /"release",\s*"create",\s*`v\$\{version\}`,\s*zipTarget,\s*firefoxTarget,\s*"--notes"/);
});
