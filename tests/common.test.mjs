// js/settings.js + js/common.js'deki saf fonksiyonlar. Tarayici API'leri yerine bos taklitler kullanilir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const load = () => {
  const store = new Map();
  const ctx = vm.createContext({
    console,
    setTimeout,
    Intl,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    chrome: { runtime: {} },
    window: { addEventListener() {} },
    addEventListener() {},
  });
  const src = ["js/settings.js", "js/i18n.js", "js/common.js"].map((f) => readFileSync(f, "utf8")).join("\n");
  vm.runInContext(src + "\n;globalThis.__t = { rbxPriceOf, rbxIsLimited, rbxRoliWarn, rbxRoliLine, rbxReqCache };", ctx);
  return ctx;
};

test("rbxRoliValue: deger yoksa RAP, talep ve uyarilar", () => {
  const c = load();
  const items = { 1: ["Dominus", "dv", 5000, -1, 5000, 3, 2, 1, 0, 1], 2: ["Hat", "", 100, 250, 250, 1, 3, 0, 1, 0] };
  const a = c.rbxRoliValue(items, 1);
  assert.equal(a.value, 5000);
  assert.equal(a.demand, "High");
  assert.equal(a.trend, "Stable");
  assert.equal(a.projected, true);
  assert.equal(a.rare, true);
  assert.equal(c.__t.rbxRoliWarn(a).length, 1);
  const b = c.rbxRoliValue(items, 2);
  assert.equal(b.value, 250);
  assert.equal(b.hyped, true);
  assert.equal(c.rbxRoliValue(items, 3), null);
  assert.match(c.__t.rbxRoliLine(b), /Value 250 · RAP 100/);
});

test("rbxPriceOf: limited en ucuz satisi, normal fiyat", () => {
  const { __t } = load();
  assert.equal(__t.rbxPriceOf({ itemRestrictions: ["Limited"], lowestPrice: 900, price: 100 }), 900);
  assert.equal(__t.rbxPriceOf({ itemRestrictions: [], price: 75 }), 75);
  assert.equal(__t.rbxPriceOf({ price: null }), 0);
  assert.equal(__t.rbxIsLimited({ itemRestrictions: ["Collectible"] }), true);
});

test("rbxOutfitCost: fiyatsiz parca paketten sayilir, satista olmayan ayrica", async () => {
  const c = load();
  c.rbxCatalogDetails = async (items) =>
    items[0].itemType === "Bundle"
      ? [{ id: 900, price: 250 }]
      : [
          { id: 1, price: 100 },
          { id: 2, priceStatus: "Off Sale", price: null },
          { id: 3 }, // fiyat alani yok: paket parcasi
          { id: 4, price: 0 },
        ];
  c.rbxGetCached = async () => ({ data: [{ id: 900, items: [{ id: 3 }, { id: 5 }] }] });
  const r = await c.rbxOutfitCost([1, 2, 3, 4]);
  assert.equal(r.total, 350);
  assert.equal(r.offsale, 1);
  assert.equal(r.prices.get(3), "bundle");
  assert.equal(r.prices.get(2), "offsale");
  assert.equal(r.prices.get(4), 0);
});

test("rbxGetCached: ttl icinde sessionStorage'dan doner, istek atmaz", async () => {
  const c = load();
  let calls = 0;
  c.fetch = async () => (calls++, { ok: true, status: 200, json: async () => ({ n: calls }) });
  const url = "https://x.test/a";
  assert.equal(JSON.stringify(await c.rbxGetCached(url, 60e3)), '{"n":1}');
  c.__t.rbxReqCache.clear(); // yeni sayfa gibi
  assert.equal(JSON.stringify(await c.rbxGetCached(url, 60e3)), '{"n":1}');
  assert.equal(calls, 1);
});

test("rbxGet: 429 sonrasi tekrar dener", async () => {
  const c = load();
  let calls = 0;
  c.fetch = async () => {
    calls++;
    if (calls === 1) return { ok: false, status: 429, headers: { get: () => "0.01" } };
    return { ok: true, status: 200, json: async () => ({ ok: 1 }) };
  };
  assert.deepEqual(await c.rbxGet("https://x.test/b"), { ok: 1 });
  assert.equal(calls, 2);
});

test("rbxT: Turkce secilince cevirir, degiskenleri doldurur, bilinmeyeni Ingilizce birakir", () => {
  const c = load();
  vm.runInContext('rbxLangSet = "tr"', c);
  assert.equal(c.rbxT("Save"), "Kaydet");
  assert.equal(c.rbxT("{n} mutual friends", { n: 3 }), "3 ortak arkadaş");
  assert.equal(c.rbxT("Something new"), "Something new");
  vm.runInContext('rbxLangSet = "en"', c);
  assert.equal(c.rbxT("{n} mutual friends", { n: 3 }), "3 mutual friends");
});

test("rbxListItem: tiklama sayfa tarafindan engellense de adrese gider", () => {
  const c = load();
  c.document = { createElement: () => ({ append() {}, dataset: {} }) };
  c.location = { href: "" };
  const el = c.rbxListItem({ title: "x", href: "https://www.roblox.com/games/1" });
  let prevented = false;
  el.onclick({ target: {}, preventDefault: () => (prevented = true), stopPropagation() {} });
  assert.equal(prevented, true);
  assert.equal(c.location.href, "https://www.roblox.com/games/1");
});
