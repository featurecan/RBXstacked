// Islemler sayfasinda gun / hafta / ay / yil icin kazanilan ve harcanan Robux ozeti
(() => {
  const FRAMES = ["Day", "Week", "Month", "Year"];
  const TTL = 5 * 60e3;
  const IN_KEYS = [
    "salesTotal",
    "affiliateSalesTotal",
    "groupPayoutsTotal",
    "currencyPurchasesTotal",
    "premiumStipendsTotal",
    "premiumPayoutsTotal",
    "groupPremiumPayoutsTotal",
    "subscriptionsPayoutsTotal",
    "groupSubscriptionsPayoutsTotal",
    "adsRevsharePayoutsTotal",
    "subscriptionsRevsharePayoutsTotal",
    "publishingAdvanceRebatesTotal",
    "creatorStoreSharedRevenueTotal",
  ];
  const OUT_KEYS = [
    "purchasesTotal",
    "adSpendTotal",
    "developerExchangeTotal",
    "individualToGroupTotal",
    "licensingPaymentTotal",
  ];
  const SIGNED_KEYS = ["tradeSystemRobuxTotal", "csAdjustmentTotal"];

  const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const summaryUrl = (userId, timeFrame) =>
    `https://economy.roblox.com/v2/users/${userId}/transaction-totals?timeFrame=${encodeURIComponent(timeFrame)}&transactionType=summary`;
  const isTransactionsPage = (pathname) =>
    /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?transactions(?:\/|$)|^\/my\/money\.aspx$/i.test(pathname || "");

  const calcSummary = (d) => {
    if (!d || typeof d !== "object" || Array.isArray(d)) return null;
    const allKeys = ["incomingRobuxTotal", "outgoingRobuxTotal", "pendingRobuxTotal", ...IN_KEYS, ...OUT_KEYS, ...SIGNED_KEYS];
    if (!allKeys.some((k) => num(d[k]) !== null)) return null;

    let earned;
    if (num(d.incomingRobuxTotal) !== null) {
      earned = Math.max(0, d.incomingRobuxTotal);
    } else {
      earned = IN_KEYS.reduce((t, k) => t + Math.max(0, num(d[k]) || 0), 0);
      for (const k of SIGNED_KEYS) {
        const v = num(d[k]);
        if (v > 0) earned += v;
      }
    }

    let spent;
    if (num(d.outgoingRobuxTotal) !== null) {
      spent = Math.abs(d.outgoingRobuxTotal);
    } else {
      spent = OUT_KEYS.reduce((t, k) => t + Math.abs(num(d[k]) || 0), 0);
      for (const k of SIGNED_KEYS) {
        const v = num(d[k]);
        if (v < 0) spent += -v;
      }
    }

    const pending = num(d.pendingRobuxTotal) !== null ? Math.max(0, d.pendingRobuxTotal) : 0;
    return { earned, spent, net: earned - spent, pending };
  };

  const formatRobux = (amount, s = rbxGetSettings(), sign = false) => {
    const prefix = sign && amount > 0 ? "+" : amount < 0 ? "-" : "";
    const main = `${prefix}${rbxNum(Math.abs(amount))} R$`;
    const cash = s?.robuxCash && typeof rbxCash === "function" ? `(${rbxCash(amount, s)})` : "";
    return cash ? `${main} ${cash}` : main;
  };

  const fetchSummaries = async (userId) => {
    if (!userId) return [];
    const list = await Promise.all(FRAMES.map((frame) => rbxGetCached(summaryUrl(userId, frame), TTL)));
    return FRAMES.map((frame, i) => ({ frame, data: calcSummary(list[i]) }));
  };

  const P = "#rbxs-robux-summary";
  const CSS = `
    ${P}{margin:12px 0;background:#232527;border:1px solid #393b3d;border-radius:8px;overflow:hidden;font:13px "Builder Sans",Arial,sans-serif;color:#fff;max-width:760px}
    ${P} *{box-sizing:border-box}
    ${P} .rs-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #393b3d;border-top:2px solid var(--rbxs-accent,#335fff)}
    ${P} .rs-title{font-weight:700;font-size:14px;color:#fff}
    ${P} .rs-pend{font-size:12px;color:#b8bbc0}
    ${P} .rs-wrap{overflow-x:auto}
    ${P} table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
    ${P} th,${P} td{padding:7px 14px;text-align:right;white-space:nowrap}
    ${P} th:first-child,${P} td:first-child{text-align:left;font-weight:600;color:#fff}
    ${P} th{font-size:11px;font-weight:600;color:#9ea2a8;border-bottom:1px solid #393b3d}
    ${P} tr+tr td{border-top:1px solid #2d2f32}
    ${P} .pos{color:#3fc679;font-weight:600}
    ${P} .neg{color:#ff6b6b;font-weight:600}
    ${P} .zero{color:#9ea2a8}
    ${P} .cash{color:#9ea2a8;font-size:11px;font-weight:400}
    ${P} .rs-msg{padding:12px 14px;color:#9ea2a8}
  `;

  const ensureStyle = () => {
    if (document.getElementById("rbxs-robux-summary-style")) return;
    const st = document.createElement("style");
    st.id = "rbxs-robux-summary-style";
    st.textContent = CSS;
    (document.head || document.documentElement).append(st);
  };

  const findAnchor = () => {
    const h1 = [...document.querySelectorAll("h1")].find((el) => !el.closest("nav, aside, #navigation, .rbx-left-col, [id^='rbxs-']"));
    if (h1) return { el: h1, mode: "after" };
    const box = document.querySelector(".transactions-page-container, .my-transactions-container, #transactions-page, .content, main");
    return box ? { el: box, mode: "prepend" } : null;
  };

  const makeCell = (amount, cls, s, sign = false) => {
    const td = document.createElement("td");
    td.className = cls;
    const prefix = sign && amount > 0 ? "+" : amount < 0 ? "-" : "";
    td.append(document.createTextNode(`${prefix}${rbxNum(Math.abs(amount))} R$`));
    if (s.robuxCash && typeof rbxCash === "function") {
      const sp = document.createElement("span");
      sp.className = "cash";
      sp.textContent = `(${rbxCash(amount, s)})`;
      td.append(" ", sp);
    }
    return td;
  };

  const renderPanel = (rows, s, loading = false) => {
    const box = document.createElement("div");
    box.id = "rbxs-robux-summary";

    const head = document.createElement("div");
    head.className = "rs-head";
    const title = document.createElement("span");
    title.className = "rs-title";
    title.textContent = rbxT("Robux summary");
    head.append(title);

    const pending = rows.find((r) => r.data && r.data.pending > 0)?.data.pending || 0;
    if (pending > 0) {
      const pend = document.createElement("span");
      pend.className = "rs-pend";
      pend.textContent = rbxT("Pending: {n}", { n: formatRobux(pending, s) });
      head.append(pend);
    }
    box.append(head);

    if (loading) {
      const msg = document.createElement("div");
      msg.className = "rs-msg";
      msg.textContent = rbxT("Loading...");
      box.append(msg);
      return box;
    }

    if (!rows.some((r) => r.data)) {
      const msg = document.createElement("div");
      msg.className = "rs-msg";
      msg.textContent = rbxT("Couldn't load summary");
      box.append(msg);
      return box;
    }

    const wrap = document.createElement("div");
    wrap.className = "rs-wrap";
    const table = document.createElement("table");
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    for (const label of [rbxT("Period"), rbxT("Earned"), rbxT("Spent"), rbxT("Net")]) {
      const th = document.createElement("th");
      th.textContent = label;
      hr.append(th);
    }
    thead.append(hr);

    const tbody = document.createElement("tbody");
    for (const { frame, data } of rows) {
      const tr = document.createElement("tr");
      const tdPeriod = document.createElement("td");
      tdPeriod.textContent = rbxT(frame);
      tr.append(tdPeriod);
      if (!data) {
        for (let i = 0; i < 3; i++) {
          const td = document.createElement("td");
          td.className = "zero";
          td.textContent = "—";
          tr.append(td);
        }
      } else {
        tr.append(
          makeCell(data.earned, data.earned > 0 ? "pos" : "zero", s),
          makeCell(data.spent, data.spent > 0 ? "neg" : "zero", s),
          makeCell(data.net, data.net > 0 ? "pos" : data.net < 0 ? "neg" : "zero", s, true)
        );
      }
      tbody.append(tr);
    }
    table.append(thead, tbody);
    wrap.append(table);
    box.append(wrap);
    return box;
  };

  let busy = false;
  const run = async () => {
    const s = rbxGetSettings();
    const old = document.getElementById("rbxs-robux-summary");
    if (!s.robuxSummary || !isTransactionsPage(location.pathname)) return old?.remove();
    const sig = `${s.robuxCash}:${s.cashCurrency}:${s.cashRate}:${s.cashFx}:${rbxLang()}`;
    if (busy || old?.dataset.sig === sig) return;

    const anchor = findAnchor();
    if (!anchor) return;

    busy = true;
    try {
      const me = await rbxMyId();
      if (!me || !isTransactionsPage(location.pathname)) return document.getElementById("rbxs-robux-summary")?.remove();

      ensureStyle();
      if (!document.getElementById("rbxs-robux-summary")) {
        const placeholder = renderPanel([], s, true);
        anchor.mode === "after" ? anchor.el.after(placeholder) : anchor.el.prepend(placeholder);
      }

      const rows = await fetchSummaries(me);
      if (!rbxGetSettings().robuxSummary || !isTransactionsPage(location.pathname)) {
        return document.getElementById("rbxs-robux-summary")?.remove();
      }
      const cur = rbxGetSettings();
      const panel = renderPanel(rows, cur);
      panel.dataset.sig = `${cur.robuxCash}:${cur.cashCurrency}:${cur.cashRate}:${cur.cashFx}:${rbxLang()}`;
      const existing = document.getElementById("rbxs-robux-summary");
      if (existing) existing.replaceWith(panel);
      else if (anchor.el.isConnected) anchor.mode === "after" ? anchor.el.after(panel) : anchor.el.prepend(panel);
    } finally {
      busy = false;
    }
  };

  if (typeof document !== "undefined") rbxObserve(run);
  if (globalThis.__rbxsTest) Object.assign(globalThis.__rbxsTest, { FRAMES, summaryUrl, isTransactionsPage, calcSummary, formatRobux, fetchSummaries });
})();
