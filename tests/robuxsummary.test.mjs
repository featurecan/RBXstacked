// js/robuxsummary.js: Robux ozet hesaplamasi, nakit cevirisi, URL/sayfa eslesmesi ve onbellekleme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const load = (fetchImpl) => {
  const store = new Map();
  const ctx = vm.createContext({
    console,
    setTimeout,
    Intl,
    __rbxsTest: {},
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    chrome: { runtime: {} },
    window: { addEventListener() {} },
    addEventListener() {},
    fetch: fetchImpl || (async () => ({ ok: true, status: 200, json: async () => ({}) })),
  });
  const src = ["js/settings.js", "js/i18n.js", "js/common.js", "js/robux.js", "js/robuxsummary.js"]
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  vm.runInContext(src + "\n;globalThis.__t = { RBX_DEFAULTS, rbxIsBoolKey, rbxReqCache };", ctx);
  return ctx;
};

test("robuxSummary ayari varsayilan acik ve boolean bayrak olarak gecerli", () => {
  const { __t } = load();
  assert.equal(__t.RBX_DEFAULTS.robuxSummary, true);
  assert.equal(__t.rbxIsBoolKey("robuxSummary"), true);
});

const plain = (x) => JSON.parse(JSON.stringify(x));

test("calcSummary: incoming/outgoing toplamlari, negatif outgoing ve pending degeri", () => {
  const { calcSummary } = load().__rbxsTest;

  const neg = calcSummary({ incomingRobuxTotal: 1850, outgoingRobuxTotal: -450, pendingRobuxTotal: 120 });
  assert.deepEqual(plain(neg), { earned: 1850, spent: 450, net: 1400, pending: 120 });

  const pos = calcSummary({ incomingRobuxTotal: 1850, outgoingRobuxTotal: 450, pendingRobuxTotal: 0 });
  assert.deepEqual(plain(pos), { earned: 1850, spent: 450, net: 1400, pending: 0 });

  const zeros = calcSummary({ incomingRobuxTotal: 0, outgoingRobuxTotal: 0, pendingRobuxTotal: 0 });
  assert.deepEqual(plain(zeros), { earned: 0, spent: 0, net: 0, pending: 0 });
});

test("calcSummary: ust toplamlar yoksa alt kalemlerden hesaplar, gecersiz veride null doner", () => {
  const { calcSummary } = load().__rbxsTest;

  const breakdown = calcSummary({
    salesTotal: 500,
    groupPayoutsTotal: 250,
    currencyPurchasesTotal: 1000,
    purchasesTotal: -600,
    adSpendTotal: -100,
    tradeSystemRobuxTotal: -50,
    pendingRobuxTotal: 80,
  });
  assert.deepEqual(plain(breakdown), { earned: 1750, spent: 750, net: 1000, pending: 80 });

  const tradeGain = calcSummary({
    salesTotal: 100,
    tradeSystemRobuxTotal: 200,
    purchasesTotal: 50,
  });
  assert.deepEqual(plain(tradeGain), { earned: 300, spent: 50, net: 250, pending: 0 });

  assert.equal(calcSummary(null), null);
  assert.equal(calcSummary(undefined), null);
  assert.equal(calcSummary({}), null);
  assert.equal(calcSummary([]), null);
});

test("summaryUrl ve isTransactionsPage: dogru endpoint ve sayfa eslesmesi", () => {
  const { summaryUrl, isTransactionsPage, FRAMES } = load().__rbxsTest;
  assert.deepEqual([...FRAMES], ["Day", "Week", "Month", "Year"]);
  assert.equal(
    summaryUrl(12345, "Month"),
    "https://economy.roblox.com/v2/users/12345/transaction-totals?timeFrame=Month&transactionType=summary"
  );

  assert.equal(isTransactionsPage("/transactions"), true);
  assert.equal(isTransactionsPage("/transactions/"), true);
  assert.equal(isTransactionsPage("/tr/transactions"), true);
  assert.equal(isTransactionsPage("/My/Money.aspx"), true);
  assert.equal(isTransactionsPage("/groups/123/transactions"), false);
  assert.equal(isTransactionsPage("/users/123/profile"), false);
  assert.equal(isTransactionsPage("/home"), false);
});

test("formatRobux: nakit ayari kapaliyken sadece Robux, acikken secili para birimi", () => {
  const ctx = load();
  vm.runInContext('rbxLangSet = "en"', ctx);
  const { formatRobux } = ctx.__rbxsTest;

  assert.equal(formatRobux(1500, { robuxCash: false }), "1,500 R$");
  assert.equal(formatRobux(250, { robuxCash: false }, true), "+250 R$");
  assert.equal(formatRobux(-250, { robuxCash: false }, true), "-250 R$");

  const usd = formatRobux(1000, { robuxCash: true, cashRate: "500-500", cashCurrency: "USD", cashFx: 1 });
  assert.equal(usd, "1,000 R$ ($10.00)");

  const eur = formatRobux(1000, { robuxCash: true, cashRate: "500-500", cashCurrency: "EUR", cashFx: 0.9 });
  assert.match(eur, /^1,000 R\$ \(€9\.00\)$/);
});

test("fetchSummaries: 4 donemi onbellekli ceker ve kismi hatayi tolere eder", async () => {
  const calls = [];
  const ctx = load(async (url) => {
    calls.push(url);
    if (url.includes("timeFrame=Year")) return { ok: false, status: 500, json: async () => ({}) };
    const map = {
      Day: { incomingRobuxTotal: 100, outgoingRobuxTotal: -40, pendingRobuxTotal: 15 },
      Week: { incomingRobuxTotal: 500, outgoingRobuxTotal: -200, pendingRobuxTotal: 15 },
      Month: { incomingRobuxTotal: 1200, outgoingRobuxTotal: -900, pendingRobuxTotal: 15 },
    };
    const frame = new URL(url).searchParams.get("timeFrame");
    return { ok: true, status: 200, json: async () => map[frame] };
  });

  const first = await ctx.__rbxsTest.fetchSummaries(42);
  assert.equal(calls.length, 4);
  assert.deepEqual(plain(first[0]), { frame: "Day", data: { earned: 100, spent: 40, net: 60, pending: 15 } });
  assert.deepEqual(plain(first[1]), { frame: "Week", data: { earned: 500, spent: 200, net: 300, pending: 15 } });
  assert.deepEqual(plain(first[2]), { frame: "Month", data: { earned: 1200, spent: 900, net: 300, pending: 15 } });
  assert.deepEqual(plain(first[3]), { frame: "Year", data: null });

  // Ikinci cagri onbellekten doner, yeni istek atmaz
  await ctx.__rbxsTest.fetchSummaries(42);
  assert.equal(calls.length, 4);

  // Giris yapilmamissa istek atmaz
  assert.deepEqual(plain(await ctx.__rbxsTest.fetchSummaries(null)), []);
  assert.equal(calls.length, 4);
});
