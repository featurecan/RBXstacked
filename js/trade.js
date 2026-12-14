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
    const warn = rbxRoliWarn(v);
    b.title = rbxRoliLine(v) + (warn.length ? "\n" + rbxT("Warning:") + " " + warn.join(", ") : "");
    if (warn.length) b.textContent += " !";
    b.style.cssText = `position:absolute;top:4px;right:4px;z-index:5;padding:1px 6px;border-radius:4px;font:700 11px Arial;color:#fff;background:${warn.length ? "#d9822b" : "#00b06f"};pointer-events:none`;
    if (getComputedStyle(card).position === "static") card.style.position = "relative";
    card.append(b);
  };

  // Hangi teklif senin: kutuda (ya da hemen ustundeki baslikta) kendi profil linkin var mi.
  // Bulunamazsa sadece istek penceresinde Roblox'un sirasina guvenilir (ilk kutu senin teklifin).
  const mineIndex = (boxes, me) => {
    if (me) {
      const sel = `a[href*="/users/${me}/"]`;
      const hit = boxes.map((b) => [b, b.previousElementSibling, b.parentElement].some((e) => e && !boxes.some((o) => o !== b && e.contains(o)) && (e.matches(sel) || e.querySelector(sel))));
      if (hit.filter(Boolean).length === 1) return hit.indexOf(true);
    }
    return /\/users\/\d+\/trade/.test(location.pathname) ? 0 : -1;
  };

  // Gonder / kabul et: senin verdigin, aldigindan %10'dan fazla degerliyse onay iste (otomatik islem yok)
  let guard = null; // { give, get }
  document.addEventListener(
    "click",
    (e) => {
      if (!guard || !rbxGetSettings().tradeGuard || !e.isTrusted) return;
      if (!e.target.closest?.(".btn-cta-md, .btn-cta-lg, .btn-cta-sm, .btn-cta-xs")) return;
      const loss = guard.give - guard.get;
      if (loss <= 0 || loss / (guard.give || 1) <= 0.1) return;
      const ok = confirm(
        "RBXstacked: " +
          rbxT("You lose about {loss} value in this trade ({p}%).\nYou give: {give} · You get: {get}\n\nContinue anyway?", {
            loss: rbxNum(loss),
            p: Math.round((loss / guard.give) * 100),
            give: rbxNum(guard.give),
            get: rbxNum(guard.get),
          })
      );
      if (!ok) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  let busy = false;
  const run = async () => {
    if (!rbxGetSettings().tradeValues || busy) return;
    if (!/\/trades|\/trade\b|\/users\/\d+\/trade/.test(location.pathname)) return;
    if (!hasItems(document.body)) return;

    busy = true;
    const [roli, me] = await Promise.all([rbxRolimons(), rbxMyId()]);
    busy = false;
    if (!roli) {
      for (const box of offerBoxes()) {
        if (box.querySelector(":scope > .rbxs-trade-sum")) continue;
        const sum = document.createElement("div");
        sum.className = "rbxs-trade-sum";
        sum.style.cssText = "margin:6px 0;padding:6px 10px;border-radius:6px;font:600 13px 'Builder Sans',Arial;color:#fff;background:#3a2326;border:1px solid #5a3236";
        sum.textContent = rbxT("Couldn't reach Rolimons, values unavailable");
        box.prepend(sum);
      }
      return;
    }

    for (const [card, id] of idsIn(document.body)) {
      const v = rbxRoliValue(roli, id);
      if (v) badge(card, v);
    }
    const totals = offerBoxes().map((box) => {
      let value = 0;
      let rap = 0;
      let warns = 0;
      for (const id of idsIn(box).values()) {
        const v = rbxRoliValue(roli, id);
        if (!v) continue;
        value += v.value;
        rap += v.rap;
        if (rbxRoliWarn(v).length) warns++;
      }
      return { box, value, rap, warns };
    });

    const mine = totals.length === 2 ? mineIndex(totals.map((t) => t.box), me) : -1;
    guard = mine >= 0 ? { give: totals[mine].value, get: totals[1 - mine].value } : null;
    totals.forEach(({ box, value, rap, warns }, i) => {
      let sum = box.querySelector(":scope > .rbxs-trade-sum");
      if (!sum) {
        sum = document.createElement("div");
        sum.className = "rbxs-trade-sum";
        sum.style.cssText = "margin:6px 0;padding:6px 10px;border-radius:6px;font:600 13px 'Builder Sans',Arial;color:#fff;background:#232527;border:1px solid #393b3d";
        box.prepend(sum);
      }
      let text = `${rbxT("Value")}: ${rbxNum(value)} · RAP: ${rbxNum(rap)}`;
      if (totals.length === 2 && mine >= 0 && i !== mine) {
        const diff = value - totals[mine].value;
        text += "  ·  " + (diff >= 0 ? rbxT("+{n} gain", { n: rbxNum(diff) }) : rbxT("{n} loss", { n: rbxNum(diff) }));
      } else if (totals.length === 2 && mine < 0 && i === 1) {
        text += "  ·  " + rbxT("difference {n}", { n: rbxNum(Math.abs(value - totals[0].value)) }); // taraf belli degil
      }
      if (warns) text += "  ·  " + rbxT("{n} items projected/hyped!", { n: warns });
      if (sum.textContent !== text) sum.textContent = text;
    });
  };

  rbxObserve(run, 700);
})();
