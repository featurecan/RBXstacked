// Item/bundle linklerinin ustune gelince buyuk resim, fiyat, yapimci ve (limited ise) degerini gosterir
(() => {
  const cache = new Map(); // "Asset:123" -> Promise<{ x, img, roli }>
  const info = (type, id) => {
    const key = type + ":" + id;
    if (!cache.has(key)) {
      cache.set(
        key,
        Promise.all([rbxCatalogDetails([{ itemType: type, id: +id }]), rbxThumbs(type, [id], "420x420")]).then(async ([d, t]) => {
          const x = d[0];
          if (!x) return null;
          const lim = type === "Asset" && rbxIsLimited(x);
          const [roli, resale] = lim
            ? await Promise.all([rbxRolimons().then((r) => rbxRoliValue(r, id)), rbxGetCached(`https://economy.roblox.com/v1/assets/${id}/resale-data`, 10 * 60e3)])
            : [null, null];
          return { x, img: t.get(+id), roli, points: resale?.priceDataPoints || [] };
        })
      );
    }
    return cache.get(key);
  };

  let tip = null;
  let timer = null;
  let current = null;
  const hide = () => {
    clearTimeout(timer);
    tip?.remove();
    tip = current = null;
  };

  const show = (link, data, ev) => {
    tip?.remove();
    rbxStyle();
    const { x, img, roli, points } = data;
    tip = document.createElement("div");
    tip.className = "rbxs-tip";
    const im = document.createElement("img");
    if (img) im.src = img;
    const b = document.createElement("b");
    b.textContent = x.name;
    tip.append(im, b);
    const line = (text, cls) => {
      if (!text) return;
      const s = document.createElement("span");
      s.textContent = text;
      if (cls) s.className = cls;
      tip.append(s);
    };
    line(x.creatorName && rbxT("By {name}", { name: x.creatorName }));
    const price = rbxPriceOf(x);
    line(price > 0 ? `${rbxIsLimited(x) ? rbxT("Lowest") : rbxT("Price")}: ${rbxNum(price)} R$` : x.priceStatus === "Free" || x.price === 0 ? rbxT("Free") : rbxT("Off sale"), "v");
    if (roli) line(rbxRoliLine(roli));
    for (const w of rbxRoliWarn(roli)) line(rbxT("Warning:") + " " + w, "warn");
    const spark = points?.length > 1 && rbxSparkline(points);
    if (spark) {
      line(rbxT("Last {n} sales", { n: Math.min(90, points.length) }));
      tip.append(spark);
    }
    if (x.favoriteCount) line(rbxT("{n} favorites", { n: rbxNum(x.favoriteCount) }));
    document.body.append(tip);
    const r = link.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    let left = r.right + 10;
    if (left + w > innerWidth - 8) left = r.left - w - 10;
    if (left < 8) left = Math.min(ev.clientX + 16, innerWidth - w - 8);
    tip.style.left = left + "px";
    tip.style.top = Math.max(8, Math.min(r.top, innerHeight - h - 8)) + "px";
  };

  document.addEventListener("mouseover", (e) => {
    const link = e.target.closest?.("a[href*='/catalog/'], a[href*='/bundles/']");
    if (link === current) return;
    hide();
    if (!link || link.closest("#rbxs-modal, .rbxs-tip") || !rbxGetSettings().itemPreview) return;
    // katalog/marketplace liste sayfasinda kartlar zaten buyuk, gosterme
    if (/^\/(catalog|marketplace)\/?$/.test(location.pathname)) return;
    const m = link.href.match(/\/(catalog|bundles)\/(\d+)/);
    if (!m || location.pathname.includes(`/${m[1]}/${m[2]}`)) return;
    current = link;
    timer = setTimeout(async () => {
      const data = await info(m[1] === "bundles" ? "Bundle" : "Asset", m[2]).catch(() => null);
      if (data && current === link && link.isConnected) show(link, data, e);
    }, 450);
  });
  document.addEventListener("scroll", hide, true);
})();
