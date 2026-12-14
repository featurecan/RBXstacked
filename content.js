(() => {
  // MAIN dunyada calisir: sayfaya global ceviri fonksiyonu eklememek icin kendi kucuk cevirisi
  const lang = rbxGetSettings().lang;
  const isTr = lang === "tr" || (lang !== "en" && /^tr/i.test(document.documentElement.lang || navigator.language));
  const L = (en, tr) => (isTr ? tr : en);
  let stack = localStorage.getItem("rbxplus-stack") !== "0";
  let busy = false;
  let csrf = document.querySelector("meta[name='csrf-token']")?.dataset.token || "";
  let userId = null;

  const fiberOf = (el) => {
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
    return key && el[key];
  };

  const findOpenFn = () => {
    const el = document.querySelector(".redraw-avatar");
    let fiber = el && fiberOf(el);
    if (!fiber) return null;
    while (fiber.return) fiber = fiber.return;
    const todo = [fiber];
    while (todo.length) {
      const f = todo.pop();
      const fn = f.memoizedProps?.openAdvancedAccessories;
      if (typeof fn === "function") return fn;
      if (f.sibling) todo.push(f.sibling);
      if (f.child) todo.push(f.child);
    }
    return null;
  };

  const assetIdFrom = (el) => {
    const link = el.closest("a[href*='/catalog/']") || el.closest("[class*='item']")?.querySelector("a[href*='/catalog/']");
    const m = link?.href.match(/\/catalog\/(\d+)/);
    if (m) return m[1];
    let f = fiberOf(el);
    for (let i = 0; f && i < 25; i++, f = f.return) {
      const p = f.memoizedProps || {};
      const id = p.assetId ?? p.item?.assetId ?? p.item?.id ?? p.asset?.id ?? p.itemId;
      const type = p.item?.itemType ?? p.itemType ?? p.item?.type;
      if (id && (!type || /asset/i.test(type))) return String(id);
    }
    return null;
  };

  // Sadece aksesuarlar ust uste takilir (sapka, sac, yuz/boyun/omuz/on/arka/bel, katmanli kiyafet, kas/kirpik).
  // Animasyon, emote, kiyafet, vucut parcasi gibi tek slotlu turler Roblox'un kendi tiklamasina birakilir;
  // yoksa ayni slota ikinci item eklenir, Roblox onu takmaz.
  const STACKABLE = new Set([8, 41, 42, 43, 44, 45, 46, 47, 64, 65, 66, 67, 68, 69, 70, 71, 72, 76, 77]);
  const types = new Map(); // assetId -> Promise<assetTypeId | null>
  const typeOf = (id) => {
    if (!types.has(id)) types.set(id, api(`https://economy.roblox.com/v2/assets/${id}/details`).then((d) => d.AssetTypeId ?? null, () => null));
    return types.get(id);
  };

  const api = async (url, method = "GET", body) => {
    const send = () =>
      fetch(url, {
        method,
        credentials: "include",
        headers: body ? { "Content-Type": "application/json", "x-csrf-token": csrf } : {},
        body: body && JSON.stringify(body),
      });
    let res = await send();
    if (res.status === 403 && res.headers.get("x-csrf-token")) {
      csrf = res.headers.get("x-csrf-token");
      res = await send();
    }
    if (!res.ok) throw new Error(`${method} ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json();
  };

  const toggleAsset = async (assetId) => {
    userId ??= (await api("https://users.roblox.com/v1/users/authenticated")).id;
    // v2: aksesuar ince ayari ve katman sirasi (meta) da gelir; geri yazarken korunur
    const worn = (await api("https://avatar.roblox.com/v2/avatar/avatar")).assets.map((a) => ({ id: a.id, meta: a.meta }));
    const added = !worn.some((a) => String(a.id) === assetId);
    const next = added ? [...worn, { id: Number(assetId) }] : worn.filter((a) => String(a.id) !== assetId);
    const body = (withMeta) => ({
      updateTypes: ["UpdateAssets"],
      avatarDefinition: { updateAvatarModel: { assets: next.map((a) => (withMeta && a.meta ? { id: a.id, meta: a.meta } : { id: a.id })) } },
    });
    // v4 meta'yi kabul etmezse eskisi gibi meta'siz dene
    await api("https://avatar.roblox.com/v4/avatar", "PATCH", body(true)).catch(() => api("https://avatar.roblox.com/v4/avatar", "PATCH", body(false)));
    const redraw = [...document.querySelectorAll(".redraw-avatar a, .redraw-avatar button, .redraw-avatar span")].find(
      (e) => /redraw/i.test(e.textContent.trim())
    );
    redraw?.click();
    // Roblox gercekten takti mi? Isareti tahmine gore degil sonuca gore koy
    const now = (await api(`https://avatar.roblox.com/v1/users/${userId}/currently-wearing`)).assetIds.map(String).includes(assetId);
    if (added && !now) toast(L("Roblox didn't equip this item (limit or incompatible type)", "Roblox bu item'ı takmadı (sınır ya da uyumsuz tür)"));
    return now;
  };

  const toast = (msg) => {
    const d = document.createElement("div");
    d.textContent = "RBXstacked: " + msg;
    d.style.cssText =
      "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:#191b1e;color:#fff;border:1px solid #393b3d;padding:8px 14px;border-radius:6px;z-index:99999;font:13px Arial";
    document.body.append(d);
    setTimeout(() => d.remove(), 4000);
  };

  const cardOf = (el) => el.closest("li.item-card");

  const markCard = (li, on) => {
    if (!li) return;
    li.dataset.rbxplus = on ? "on" : "off";
    li.querySelector(".rbxplus-eq")?.remove();
    if (on && !li.querySelector(".item-card-equipped")) {
      const eq = document.createElement("div");
      eq.className = "item-card-equipped rbxplus-eq";
      eq.innerHTML = '<span class="grow-0 shrink-0 basis-auto icon icon-filled-circle-check size-[var(--icon-size-medium)] item-card-equipped-icon"></span>';
      li.querySelector(".item-card-caption")?.prepend(eq);
    }
  };

  document.addEventListener(
    "click",
    (e) => {
      if (!stack || !e.isTrusted || (typeof rbxGetSettings === "function" && !rbxGetSettings().avatarStack)) return;
      if (e.target.closest(".redraw-avatar, [role='dialog'], nav, header")) return;
      const id = assetIdFrom(e.target);
      if (!id) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (busy) return;
      busy = true;
      const target = e.target;
      const card = cardOf(target);
      typeOf(id)
        .then(async (type) => {
          // tek slotlu tur: tiklamayi Roblox'a geri ver (isTrusted=false oldugu icin bu dinleyici tekrar yakalamaz)
          if (type != null && !STACKABLE.has(type)) return void target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
          markCard(card, await toggleAsset(id));
        })
        .catch((err) => toast(err.message))
        .finally(() => (busy = false));
    },
    true
  );

  const inject = () => {
    const redraw = document.querySelector(".redraw-avatar");
    if (!redraw || redraw.querySelector(".rbxplus-link")) return;

    const adv = document.createElement("a");
    adv.className = "text-link rbxplus-link";
    adv.textContent = "Advanced";
    adv.onclick = () => (findOpenFn() || (() => toast(L("Advanced menu not found", "Advanced menüsü bulunamadı"))))();

    const st = document.createElement("a");
    st.className = "text-link rbxplus-link";
    const render = () => {
      st.textContent = stack ? L("Stack: ON", "Stack: AÇIK") : L("Stack: OFF", "Stack: KAPALI");
      st.classList.toggle("rbxplus-stack-on", stack);
    };
    st.onclick = () => {
      stack = !stack;
      localStorage.setItem("rbxplus-stack", stack ? "1" : "0");
      render();
    };
    render();

    redraw.append(adv, st);
  };

  new MutationObserver(inject).observe(document.documentElement, { childList: true, subtree: true });
  inject();

  // Stacking React ic yapisina bagli: Roblox degistirirse sessizce bozulmasin, bir kez uyar
  setTimeout(() => {
    const el = document.querySelector(".redraw-avatar");
    if (stack && el && !fiberOf(el)) toast(L("Roblox changed the avatar page, stacking may not work", "Roblox avatar sayfasını değiştirmiş, stacking çalışmayabilir"));
  }, 10000);
})();
