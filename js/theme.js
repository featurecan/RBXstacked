// Tema: AMOLED / liquid glass (koyu, acik, ozel renk) + arka plan (hazir, gorsel, GIF, video) + vurgu rengi
(() => {
  const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
  const rgb = (h) => {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(",");
  };
  const clamp = (v, lo, hi, def) => Math.min(hi, Math.max(lo, Number.isFinite(+v) ? +v : def));

  // Sayfa zemini seffaf olsun ki arkadaki katman gorunsun
  const CLEAR = `body,#wrap,#container-main,.container-main,#content,.content,.dark-theme,.light-theme{background:transparent!important}`;
  const PANELS = [
    "#header", ".rbx-header", "#navigation", ".rbx-left-col", ".section-content", ".dropdown-menu", ".modal-content", ".popover",
    "#rbxs-server-panel", "#rbxs-modal .rbxs-m-box", ".rbxs-tip", "#rbxs-toast",
  ].join(",");
  const AMOLED = `${PANELS}{background-color:#0b0b0d!important}
    .dark-theme .form-control,.dark-theme input,.dark-theme select{background-color:#111214!important}`;

  const lum = (h) => {
    const [r, g, b] = rgb(h).split(",").map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  // Cam acik mi koyu mu: yazi rengi buna gore secilir
  const tintTone = (s) => (s.glassTint === "light" || (s.glassTint === "custom" && isHex(s.glassColor) && lum(s.glassColor) > 0.6) ? "l" : "d");

  const glassCss = (s) => {
    const light = tintTone(s) === "l";
    const tint = s.glassTint === "light" ? "255,255,255" : s.glassTint === "custom" && isHex(s.glassColor) ? rgb(s.glassColor) : "18,19,22";
    const a = clamp(s.glassAlpha, 5, 95, 55) / 100;
    const blur = clamp(s.glassBlur, 0, 40, 16);
    const w = (x) => `rgba(255,255,255,${x})`;
    // ust kenarda isik yansimasi + ince parlak kenar + hafif golge
    return `${PANELS},[data-rbxs-g]{background-color:rgba(${tint},${a})!important;background-image:linear-gradient(180deg,${w(light ? 0.45 : 0.08)},${w(0)} 60%)!important;${blur ? `backdrop-filter:blur(${blur}px) saturate(180%)!important;` : ""}box-shadow:inset 0 1px 0 ${w(light ? 0.85 : 0.2)},inset 0 0 0 1px ${w(light ? 0.4 : 0.08)},0 6px 20px rgba(0,0,0,${light ? 0.08 : 0.2})!important;border-color:${w(light ? 0.45 : 0.1)}!important}`;
  };

  // Gri yazilar: zemin koyuysa acilir, aciksa koyulasir (k: c = sayfa zemini, g = panel)
  const textCss = (k, tone) =>
    tone === "d"
      ? `[data-rbxs-t=${k}d1]{color:#f2f3f5!important;text-shadow:0 1px 2px rgba(0,0,0,.35)}[data-rbxs-t=${k}d2]{color:#b8bbbf!important}`
      : tone === "l"
        ? `[data-rbxs-t=${k}l1]{color:#141518!important}[data-rbxs-t=${k}l2]{color:#575a5f!important}`
        : "";

  const accentCss = (c) => `
    :root{--rbxs-accent:${c}!important}
    .btn-primary-md,.btn-primary-lg,.btn-primary-sm,.btn-primary-xs,.btn-cta-md,.btn-cta-lg,.btn-cta-sm,
    .btn-growth-md,.btn-growth-lg,.btn-growth-sm,.btn-secondary-md.active{background-color:${c}!important;border-color:${c}!important}
    .text-link,a.text-link{color:${c}!important}
    .rbx-tab.active .rbx-tab-heading,.nav-tabs>li.active>a{border-bottom-color:${c}!important}`;

  // --- Arka plan katmani ---
  const toBlob = (dataUrl) => {
    const [head, b64] = dataUrl.split(",");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: head.slice(5).split(";")[0] });
  };

  // Gorsel: data URL (sitenin CSP'si img icin blob'a izin vermiyor). Video: blob, Cache API'de saklanir.
  const loadMedia = async (s) => {
    if (s.bgType === "video") {
      const key = `/rbxs-bg-${s.bgVersion}`;
      try {
        const c = await caches.open("rbxs-bg");
        let res = await c.match(key);
        if (!res) {
          const { bgMedia } = await chrome.storage.local.get("bgMedia");
          if (!bgMedia?.data) return null;
          for (const old of await c.keys()) await c.delete(old);
          await c.put(key, new Response(toBlob(bgMedia.data)));
          res = await c.match(key);
        }
        return URL.createObjectURL(await res.blob());
      } catch {
        const { bgMedia } = await chrome.storage.local.get("bgMedia");
        return bgMedia?.data ? URL.createObjectURL(toBlob(bgMedia.data)) : null;
      }
    }
    const { bgMedia } = await chrome.storage.local.get("bgMedia");
    return bgMedia?.data || null;
  };

  let mediaUrl = null;
  const applyBg = async (s) => {
    let layer = document.getElementById("rbxs-bg");
    const key = s.bgMode === "preset" ? "p:" + s.bgPreset : s.bgMode === "custom" && s.bgVersion ? `c:${s.bgType}:${s.bgVersion}` : "";
    if (!key) return layer?.remove();
    if (!layer) {
      layer = document.createElement("div");
      layer.id = "rbxs-bg";
      layer.style.cssText = "position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden";
      layer.innerHTML = `<div class="m" style="position:absolute;inset:0;background-size:cover;background-position:center"></div><div class="o" style="position:absolute;inset:0"></div>`;
      document.documentElement.append(layer);
    }
    const blur = clamp(s.bgBlur, 0, 20, 0);
    layer.querySelector(".o").style.background = `rgba(0,0,0,${clamp(s.bgDim, 0, 90, 35) / 100})`;
    const fx = blur ? `filter:blur(${blur}px);transform:scale(1.06);` : "";
    if (layer.dataset.key === key) {
      layer.querySelector(".m").style.filter = blur ? `blur(${blur}px)` : "";
      layer.querySelector(".m").style.transform = blur ? "scale(1.06)" : "";
      return;
    }
    layer.dataset.key = key;
    const m = layer.querySelector(".m");
    m.replaceChildren();
    m.style.cssText = `position:absolute;inset:0;background-size:cover;background-position:center;${fx}`;
    if (s.bgMode === "preset") return void (m.style.background = (RBX_BG_PRESETS[s.bgPreset] || RBX_BG_PRESETS.purple)[1]);
    if (mediaUrl?.startsWith("blob:")) URL.revokeObjectURL(mediaUrl);
    mediaUrl = await loadMedia(s);
    if (!mediaUrl || layer.dataset.key !== key) return;
    if (s.bgType === "video") {
      const v = document.createElement("video");
      Object.assign(v, { src: mediaUrl, autoplay: true, muted: true, loop: true, playsInline: true });
      v.style.cssText = "width:100%;height:100%;object-fit:cover";
      m.append(v);
      v.play().catch(() => {});
    } else {
      m.style.backgroundImage = `url("${mediaUrl}")`;
    }
  };

  // Roblox'un yeni arayuzunde sinif adlari belirsiz: renge bakiyoruz (Roblox'un kendi renkleri, bizim CSS kapaliyken okunur).
  // Her elemanin zemini: c = sayfa zemini, g = cam panel, null = kendi opak zemini (buton, rozet, resim).
  // Buyuk opak yuzey: ekrani kaplayan -> seffaf, ust bar / sol menu / acilir menu -> panel,
  // ustundekiyle (yoksa sayfayla) ayni renkte -> seffaf, digerleri -> panel.
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const same = (x, y) => Math.abs(x.r - y.r) + Math.abs(x.g - y.g) + Math.abs(x.b - y.b) < 14;
  const hasText = (el) =>
    !el.firstElementChild || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.querySelector(":scope > svg") || [...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  const isButton = (el) => el.tagName === "BUTTON" || el.getAttribute("role") === "button" || [...el.classList].some((c) => /^btn/.test(c));
  const SKIP = new Set(["SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT", "TEMPLATE", "IMG", "VIDEO", "CANVAS", "IFRAME", "BR", "PICTURE", "SOURCE"]);
  const info = new WeakMap(); // el -> { k, x }
  let pageColor = null;

  const mark = (el) => {
    const up = el.parentElement;
    const p = up && up !== document.body ? info.get(up) || mark(up) : null;
    if (p?.x || el.id.startsWith("rbxs-") || el.classList.contains("rbxs-tip")) {
      const me = { k: null, x: true }; // kendi arayuzumuz: dokunma
      info.set(el, me);
      return me;
    }
    const cs = getComputedStyle(el);
    let k = p ? p.k : "c";
    const bg = parse(cs.backgroundColor);
    if (cs.backgroundImage !== "none") k = null;
    else if (bg && bg.a >= 0.9 && isButton(el)) k = null; // buton: kendi rengi kalsin (yazisi renkli olabilir)
    else if (bg && bg.a >= 0.9) {
      const r = el.getBoundingClientRect();
      if (r.width >= 150 && r.height >= 34) {
        const vw = innerWidth;
        const vh = innerHeight;
        const ref = up?.closest("[data-rbxs-bg]");
        const pc = ref ? parse(`rgb(${ref.dataset.rbxsBg})`) : pageColor;
        const pinned = cs.position === "fixed" || cs.position === "sticky" || scrollY < 1;
        const bar = (r.left <= 1 && r.height > vh * 0.5 && r.width < vw * 0.4) || (pinned && r.top <= 1 && r.height < 120 && r.width > vw * 0.5);
        const floating = cs.position === "absolute" || cs.position === "fixed";
        el.dataset.rbxsBg = `${bg.r},${bg.g},${bg.b}`;
        if ((r.width > vw * 0.6 && r.height > vh * 0.6) || (!bar && !floating && pc && same(bg, pc))) {
          el.dataset.rbxsC = "";
          k ||= "c";
        } else {
          el.dataset.rbxsG = "";
          k = "g";
        }
      } else if (r.width && r.height) k = null;
    }
    const c = parse(cs.color);
    if (k && c && c.a > 0.3 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) < 40 && hasText(el)) {
      const L = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
      el.dataset.rbxsT = k + (L < 0.3 ? "d1" : L < 0.5 ? "d2" : L > 0.75 ? "l1" : "l2");
    }
    const me = { k };
    info.set(el, me);
    return me;
  };

  const hasBgOf = (s) => s.bgMode === "preset" || (s.bgMode === "custom" && s.bgVersion);
  // roots verilirse sadece o alt agaclar taranir (yeni eklenenler); verilmezse tum sayfa
  const scan = (roots) => {
    const s = rbxGetSettings();
    if (!document.body || (s.theme === "default" && !hasBgOf(s))) return;
    const todo = [];
    const consider = (el) => {
      if (!info.has(el) && !SKIP.has(el.tagName) && !(el instanceof SVGElement) && el.getClientRects().length) todo.push(el);
    };
    for (const root of Array.isArray(roots) ? roots : [document.body]) {
      if (!root.isConnected) continue;
      if (root !== document.body) consider(root);
      for (const el of root.getElementsByTagName("*")) consider(el);
    }
    if (!todo.length) return;
    const st = document.getElementById("rbxs-theme");
    if (st) st.disabled = true;
    pageColor = [document.body, document.documentElement].map((e) => parse(getComputedStyle(e).backgroundColor)).find((c) => c && c.a >= 0.9) || { r: 255, g: 255, b: 255 };
    for (const el of todo) if (!info.has(el)) mark(el);
    if (st) st.disabled = false;
  };

  const apply = () => {
    const s = rbxGetSettings();
    const hasBg = hasBgOf(s);
    const clearMarked = "[data-rbxs-c]{background-color:transparent!important}";
    let css = "";
    let tone = { c: hasBg ? "d" : "", g: "" }; // zemin tonu: d = koyu, l = acik
    if (hasBg) css += CLEAR + "html{background:#000!important}";
    if (s.theme === "amoled") {
      if (!hasBg) css += "html,body,#wrap,#container-main,.content{background-color:#000!important}";
      css += AMOLED + "[data-rbxs-g]{background-color:#0b0b0d!important}";
      tone = { c: "d", g: "d" };
    }
    if (s.theme === "glass") {
      const t = tintTone(s);
      if (!hasBg) css += CLEAR + `html{background:${t === "l" ? "#e9ebef" : "#0d0e10"}!important}`;
      css += glassCss(s);
      tone = { c: hasBg ? "d" : t, g: t };
    }
    if (s.theme !== "default" || hasBg) css += clearMarked + textCss("c", tone.c) + textCss("g", tone.g);
    if (isHex(s.accent)) css += accentCss(s.accent);

    let st = document.getElementById("rbxs-theme");
    if (!css) st?.remove();
    else {
      if (!st) {
        st = document.createElement("style");
        st.id = "rbxs-theme";
      }
      st.textContent = css;
      (document.head || document.documentElement).append(st); // en sona: Roblox CSS'ini ezsin
    }
    applyBg(s);
  };

  window.addEventListener("rbxs-settings", apply);
  apply();
  document.addEventListener("DOMContentLoaded", () => (apply(), scan()));
  // Yeni eklenenler hemen, tum sayfa en fazla 2,5 sn'de bir (gizliyken eklenip sonra gorunen elemanlar icin)
  const added = new Set();
  let addT = 0;
  let lastFull = 0;
  let fullT = 0;
  new MutationObserver((recs) => {
    for (const r of recs) for (const n of r.addedNodes) if (n.nodeType === 1) added.add(n);
    clearTimeout(addT);
    addT = setTimeout(() => {
      const full = Date.now() - lastFull > 2500;
      if (full) lastFull = Date.now();
      const roots = [...added];
      added.clear();
      scan(full ? undefined : roots);
      // degisiklik durduktan sonra bir kez daha tam tarama
      clearTimeout(fullT);
      if (!full) fullT = setTimeout(() => ((lastFull = Date.now()), scan()), 2600);
    }, 300);
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("rbxs-settings", () => scan());
  window.addEventListener("load", () => scan());
  addEventListener("pointerup", () => setTimeout(() => scan(), 80), true); // acilan menuler
})();
