// js/hidegames.js: kural ayristirma, eslestirme, sayfa tespiti, kill switch ve DOM gizleme/geri yukleme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const loadPure = () => {
  const ctx = vm.createContext({
    console,
    __rbxsTest: {},
    localStorage: { getItem: () => null, setItem() {} },
  });
  const src = readFileSync("js/settings.js", "utf8") + "\n" + readFileSync("js/hidegames.js", "utf8");
  vm.runInContext(src + "\n;globalThis.__s = { RBX_DEFAULTS, rbxParseFlags, rbxApplyFlags };", ctx);
  return { ...ctx.__rbxsTest, ...ctx.__s };
};

test("parseHideList: kelimeler kucuk harfe, sayilar ve Roblox oyun linkleri ID'ye cevrilir", () => {
  const { parseHideList } = loadPure();
  const empty = parseHideList([]);
  assert.equal(empty.empty, true);
  assert.equal(parseHideList(["  ", "", null, undefined]).empty, true);

  const r = parseHideList([
    "  Obby ",
    "OBBY",
    "2753915549",
    2753915549,
    "https://www.roblox.com/games/920587237/Adopt-Me",
    "Brainrot",
  ]);
  assert.equal(r.empty, false);
  assert.deepEqual([...r.ids].sort(), ["2753915549", "920587237"]);
  assert.deepEqual([...r.keywords], ["obby", "brainrot"]);

  const fromStr = parseHideList("simulator\n1818\r\n");
  assert.deepEqual([...fromStr.ids], ["1818"]);
  assert.deepEqual([...fromStr.keywords], ["simulator"]);
});

test("shouldHideGame: buyuk/kucuk harf duyarsiz baslik ve tam place/universe ID eslesmesi", () => {
  const { parseHideList, shouldHideGame } = loadPure();
  const empty = parseHideList([]);
  assert.equal(shouldHideGame({ title: "Blox Fruits", placeId: "2753915549", universeId: "994732206" }, empty), false);

  const rules = parseHideList(["Obby", "skibidi", "2753915549", "383310974"]);
  // Baslik eslesmesi (case-insensitive)
  assert.equal(shouldHideGame({ title: "Mega Fun OBBY!", placeId: "1", universeId: "2" }, rules), true);
  assert.equal(shouldHideGame({ title: "Skibidi Tower Defense", placeId: "1" }, rules), true);
  // Place ID ve universe ID tam eslesmesi
  assert.equal(shouldHideGame({ title: "Blox Fruits", placeId: "2753915549", universeId: "994732206" }, rules), true);
  assert.equal(shouldHideGame({ title: "Adopt Me", placeId: 920587237, universeId: 383310974 }, rules), true);
  // Kismi ID eslesmesi olmamali
  assert.equal(shouldHideGame({ title: "Other", placeId: "27539155490", universeId: "3833109741" }, rules), false);
  // Eslesmeyen oyun
  assert.equal(shouldHideGame({ title: "Natural Disaster Survival", placeId: "189707", universeId: "65241" }, rules), false);
  assert.equal(shouldHideGame(null, rules), false);
});

test("extractIdsFromHref: /games/:id ve refer query parametrelerini okur", () => {
  const { extractIdsFromHref } = loadPure();
  assert.deepEqual({ ...extractIdsFromHref("https://www.roblox.com/games/2753915549/Blox-Fruits") }, { placeId: "2753915549", universeId: null });
  assert.deepEqual({ ...extractIdsFromHref("/games/refer?PlaceId=920587237&Position=1&PageType=Home") }, { placeId: "920587237", universeId: null });
  assert.deepEqual({ ...extractIdsFromHref("/games/refer?PlaceId=111&UniverseId=222") }, { placeId: "111", universeId: "222" });
  assert.deepEqual({ ...extractIdsFromHref("/discover/?Keyword=obby") }, { placeId: null, universeId: null });
  assert.deepEqual({ ...extractIdsFromHref("") }, { placeId: null, universeId: null });
});

test("isTargetPage: sadece home, charts, discover ve search sayfalari", () => {
  const { isTargetPage } = loadPure();
  for (const p of ["/home", "/home/", "/charts", "/charts/top-playing-now", "/discover", "/discover/", "/search", "/search/experiences", "/tr/home", "/en-us/charts"]) {
    assert.equal(isTargetPage(p), true, p);
  }
  for (const p of ["/", "/games/2753915549/Blox-Fruits", "/users/1/profile", "/catalog/123", "/my/avatar", "/homebase"]) {
    assert.equal(isTargetPage(p), false, p);
  }
});

test("hideGames ayari varsayilan true ve remote kill switch ile kapatilabilir", () => {
  const { RBX_DEFAULTS, rbxParseFlags, rbxApplyFlags } = loadPure();
  assert.equal(RBX_DEFAULTS.hideGames, true);
  assert.deepEqual([...RBX_DEFAULTS.hiddenGames], []);
  assert.deepEqual([...rbxParseFlags({ disabled: ["hideGames", "hiddenGames"] })], ["hideGames"]);
  const applied = rbxApplyFlags({ ...RBX_DEFAULTS, hiddenGames: ["obby"] }, ["hideGames"]);
  assert.equal(applied.hideGames, false);
  assert.deepEqual([...applied.hiddenGames], ["obby"]);
});

test("DOM gizleme ve liste degisince kartlari geri yukleme", () => {
  let settings = { hideGames: true, hiddenGames: [] };
  let pathname = "/home";
  const listeners = new Map();
  let observed = false;
  let styleEl = null;

  const makeTile = ({ title, href, universeId }) => {
    const tile = {
      tagName: "LI",
      isConnected: true,
      dataset: {},
      attrs: {},
      getAttribute: (k) => tile.attrs[k] ?? null,
      closest: (sel) => (sel.includes("li.game-card") ? tile : null),
      matches: () => false,
    };
    const nameEl = {
      getAttribute: (k) => (k === "title" ? title : null),
      textContent: title,
    };
    const link = {
      tagName: "A",
      isConnected: true,
      getAttribute: (k) => (k === "href" ? href : k === "id" ? universeId || null : null),
      closest: (sel) => (sel.includes("li.game-card") ? tile : null),
      matches: (sel) => sel.includes("a[href*='/games/']"),
    };
    tile.querySelector = (sel) => {
      if (sel.includes("a.game-card-link") || sel.includes("a[href*='/games/']")) return link;
      if (sel.includes(".game-card-name")) return nameEl;
      return null;
    };
    return { tile, link };
  };

  const t1 = makeTile({ title: "Super Obby", href: "/games/101/Super-Obby", universeId: "501" });
  const t2 = makeTile({ title: "Blox Fruits", href: "/games/2753915549/Blox-Fruits", universeId: "994732206" });
  const t3 = makeTile({ title: "Doors", href: "/games/6516141723/DOORS", universeId: "2440500124" });
  const tiles = [t1, t2, t3];

  const document = {
    readyState: "complete",
    documentElement: { append: (el) => (styleEl = el) },
    head: { append: (el) => (styleEl = el) },
    getElementById: (id) => (styleEl && styleEl.id === id ? styleEl : null),
    createElement: (tag) => ({
      tagName: tag.toUpperCase(),
      id: "",
      textContent: "",
      remove() {
        if (styleEl === this) styleEl = null;
      },
    }),
    querySelectorAll: (sel) => {
      if (sel === "a[href*='/games/']") return tiles.map((t) => t.link);
      if (sel === "[data-rbxs-hidden]") return tiles.map((t) => t.tile).filter((t) => t.dataset.rbxsHidden);
      return [];
    },
    addEventListener() {},
  };

  const ctx = vm.createContext({
    console,
    setTimeout,
    clearTimeout,
    __rbxsTest: {},
    document,
    location: { get pathname() { return pathname; } },
    window: {
      addEventListener: (type, fn) => listeners.set(type, fn),
    },
    MutationObserver: class {
      observe() { observed = true; }
      disconnect() { observed = false; }
    },
    rbxGetSettings: () => settings,
  });
  vm.runInContext(readFileSync("js/hidegames.js", "utf8"), ctx);

  // Bos liste: hicbir islem yok, observer kapali
  assert.equal(observed, false);
  assert.equal(styleEl, null);
  assert.equal(t1.tile.dataset.rbxsHidden, undefined);

  // Liste eklendi: kelime ve universeId eslesenler gizlenir
  settings = { hideGames: true, hiddenGames: ["obby", "994732206"] };
  listeners.get("rbxs-settings")();
  assert.equal(observed, true);
  assert.ok(styleEl);
  assert.equal(t1.tile.dataset.rbxsHidden, "1");
  assert.equal(t2.tile.dataset.rbxsHidden, "1");
  assert.equal(t3.tile.dataset.rbxsHidden, undefined);

  // Liste guncellendi ("obby" kaldirildi): t1 geri gelir, t2 gizli kalir
  settings = { hideGames: true, hiddenGames: ["994732206"] };
  listeners.get("rbxs-settings")();
  assert.equal(t1.tile.dataset.rbxsHidden, undefined);
  assert.equal(t2.tile.dataset.rbxsHidden, "1");

  // Kill switch / ayar kapatildi: hepsi geri gelir, observer ve stil kalkar
  settings = { hideGames: false, hiddenGames: ["994732206"] };
  listeners.get("rbxs-settings")();
  assert.equal(t2.tile.dataset.rbxsHidden, undefined);
  assert.equal(observed, false);
  assert.equal(styleEl, null);

  // Oyun detay sayfasinda gizleme yapmaz
  pathname = "/games/2753915549/Blox-Fruits";
  settings = { hideGames: true, hiddenGames: ["994732206"] };
  listeners.get("rbxs-settings")();
  assert.equal(t2.tile.dataset.rbxsHidden, undefined);
});
