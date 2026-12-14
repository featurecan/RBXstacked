// js/achievements.js (rozet seviyesi, seri) ve js/pet3d.js (3D iskelet siniflandirici).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const load = (file, local = {}) => {
  const ctx = vm.createContext({
    console,
    Intl,
    __rbxsTest: {},
    localStorage: { getItem: () => null, setItem() {} },
    chrome: { runtime: { onMessage: { addListener() {} } }, storage: { local: { get: async (k) => ({ [k]: local[k] }) } } },
    window: { addEventListener() {} },
    rbxGetSettings: () => ({ lang: "en" }),
    rbxObserve() {},
  });
  vm.runInContext(readFileSync("js/i18n.js", "utf8") + "\n" + readFileSync(file, "utf8") + '\n;if (typeof rbxAvatar3D !== "undefined") globalThis.rbxAvatar3D = rbxAvatar3D;', ctx);
  return ctx;
};

test("rozet seviyesi: esiklere gore 0-3, altinda kilitli, ozel rozet 0/1", () => {
  const { tierOf, DEFS } = load("js/achievements.js").__rbxsTest;
  const d = { steps: [1, 3, 5, 10] };
  assert.equal(tierOf(d, 0.5), -1);
  assert.equal(tierOf(d, 1), 0);
  assert.equal(tierOf(d, 4), 1);
  assert.equal(tierOf(d, 10), 3);
  assert.equal(tierOf(d, 999), 3);
  assert.equal(tierOf(d, null), -1);
  const sp = DEFS.find((x) => x.special);
  assert.equal(tierOf(sp, 1), 0);
  assert.equal(tierOf(sp, 0), -1);
  for (const x of DEFS) if (!x.special) assert.equal(x.steps.length, 4, x.name);
});

const day = (i) => new Date(Date.now() - i * 864e5).toLocaleDateString("sv");

test("seri: bugun oynanmadiysa dunden sayar, bosluk seriyi bitirir", async () => {
  const run = async (days) => load("js/achievements.js", { playDaily: Object.fromEntries(days.map((i) => [day(i), 10])) }).__rbxsTest.streak();
  assert.equal(await run([0, 1, 2]), 3);
  assert.equal(await run([1, 2]), 2);
  assert.equal(await run([0, 2, 3]), 1);
  assert.equal(await run([2, 3]), 0);
  assert.equal(await run([]), 0);
});

// Kutu: iki kose noktasi, boxOf bunlardan min/max cikarir
const box = (x0, y0, z0, x1, y1, z1) => ({ p: [x0, y0, z0, x1, y1, z1] });
const groups = (parts) => new Map(Object.entries(parts).map(([n, b]) => [n, new Map([["0", b]])]));
const R6 = {
  torso: box(-1, 2, -0.5, 1, 4, 0.5),
  head: box(-0.5, 4, -0.5, 0.5, 5, 0.5),
  armL: box(1, 2, -0.5, 2, 4, 0.5),
  armR: box(-2, 2, -0.5, -1, 4, 0.5),
  legL: box(0, 0, -0.5, 1, 2, 0.5),
  legR: box(-1, 0, -0.5, 0, 2, 0.5),
};
const names = (rig) => Object.fromEntries(Object.entries(rig.parts).map(([k, v]) => [k, v.map((g) => g.name).sort()]));

test("3D iskelet: isimsiz parcalar konumdan siniflanir", () => {
  const { rbxAvatar3D } = load("js/pet3d.js");
  const g = groups({ a: R6.torso, b: R6.head, c: R6.armL, d: R6.armR, e: R6.legL, f: R6.legR });
  const r = rbxAvatar3D.rig(g);
  assert.deepEqual(JSON.parse(JSON.stringify(names(r))), { body: ["a"], head: ["b"], armL: ["c"], armR: ["d"], legL: ["e"], legR: ["f"] });
  assert.equal(r.H, 5);
  assert.equal(r.hipH, 2);
});

test("3D iskelet: isimler konumdan once gelir, aksesuar konumdan siniflanir", () => {
  const { rbxAvatar3D } = load("js/pet3d.js");
  // Kollar yer degistirmis ama isimleri dogru: isim kazanir
  const g = groups({
    UpperTorso: R6.torso,
    Head: R6.head,
    LeftUpperArm: R6.armR,
    RightUpperArm: R6.armL,
    LeftUpperLeg: R6.legL,
    RightUpperLeg: R6.legR,
    Handle: box(-0.6, 4.8, -0.6, 0.6, 5.4, 0.6), // sapka
  });
  const r = rbxAvatar3D.rig(g);
  const n = names(r);
  assert.deepEqual([...n.armL], ["LeftUpperArm"]);
  assert.deepEqual([...n.armR], ["RightUpperArm"]);
  assert.deepEqual([...n.head], ["Handle", "Head"]);
  assert.deepEqual([...n.body], ["UpperTorso"]);
});
