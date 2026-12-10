// Trade sayfalari: her limited'in yanina Rolimons degeri, her teklifin toplami ve kazanc/zarar
(() => {
  // Bilinen Roblox teklif kutulari; yoksa genel adaylardan en icteki 2 kutu
  const KNOWN = ".trade-request-window-offer, .trade-list-detail-offer";
  const GENERIC = "[class*='trade-offer'], [class*='TradeOffer'], [class*='offer-container']";
  const hasItems = (b) => b.querySelector("a[href*='/catalog/']");
  const offerBoxes = () => {
    const known = [...document.querySelectorAll(KNOWN)].filter(hasItems);
    if (known.length) return known;
    const cand = [...document.querySelectorAll(GENERIC)].filter(hasItems);
    const inner = cand.filter((b) => !cand.some((o) => o !== b && b.contains(o)));
    return inner.length === 2 ? inner : []; // emin degilsek toplam gosterme, sadece rozet
  };

  const idsIn = (box) => {
    const cards = new Map(); // kart elementi -> assetId (ayni item'dan 2 tane olabilir, kart basina say)
    for (const a of box.querySelectorAll("a[href*='/catalog/']")) {
      const m = a.href.match(/\/catalog\/(\d+)/);
      if (!m) continue;
      const card = a.closest("li, .item-card-container, [class*='item-card']") || a;
      if (!cards.has(card)) cards.set(card, +m[1]);
    }
    return cards;
  };

  const badge = (card, v) => {
    if (card.querySelector(".rbxs-tv")) return;
    const b = document.createElement("span");
    b.className = "rbxs-tv";
    b.textContent = rbxShort(v.value);
    b.title = `Değer ${rbxNum(v.value)} · RAP ${rbxNum(v.rap)}${v.demand ? " · Talep " + v.demand : ""}`;
    b.style.cssText =
      "position:absolute;top:4px;right:4px;z-index:5;padding:1px 6px;border-radius:4px;font:700 11px Arial;color:#fff;background:#00b06f;pointer-events:none";
    if (getComputedStyle(card).position === "static") card.style.position = "relative";
    card.append(b);
  };

  let busy = false;
  const run = async () => {
    if (!rbxGetSettings().tradeValues || busy) return;
    if (!/\/trades|\/trade\b|\/users\/\d+\/trade/.test(location.pathname)) return;
    if (!hasItems(document.body)) return;

    busy = true;
    const roli = await rbxRolimons();
    busy = false;
    if (!roli) return;

    for (const [card, id] of idsIn(document.body)) {
      const v = rbxRoliValue(roli, id);
      if (v) badge(card, v);
    }
    const totals = offerBoxes().map((box) => {
      let value = 0;
      let rap = 0;
      for (const id of idsIn(box).values()) {
        const v = rbxRoliValue(roli, id);
        if (!v) continue;
        value += v.value;
        rap += v.rap;
      }
      return { box, value, rap };
    });

    totals.forEach(({ box, value, rap }, i) => {
      let sum = box.querySelector(":scope > .rbxs-trade-sum");
      if (!sum) {
        sum = document.createElement("div");
        sum.className = "rbxs-trade-sum";
        sum.style.cssText = "margin:6px 0;padding:6px 10px;border-radius:6px;font:600 13px 'Builder Sans',Arial;color:#fff;background:#232527;border:1px solid #393b3d";
        box.prepend(sum);
      }
      let text = `Değer: ${rbxNum(value)} · RAP: ${rbxNum(rap)}`;
      // 2 teklif varsa ilki senin verdigin, ikincisi alacagin kabul edilir
      if (totals.length === 2 && i === 1) {
        const diff = value - totals[0].value;
        text += diff >= 0 ? `  ·  +${rbxNum(diff)} kazanç` : `  ·  ${rbxNum(diff)} zarar`;
      }
      if (sum.textContent !== text) sum.textContent = text;
    });
  };

  rbxObserve(run, 700);
})();
