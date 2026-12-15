// Ana Sayfa, Listeler/Kesfet ve Arama'da kelime veya place/universe ID'sine gore oyun kartlarini gizler
(() => {
  const STYLE_ID = "rbxs-hidegames";
  const ON_PAGE = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:home|charts|discover|search)(?:\/|$)/i;
  const LINK_SEL = "a[href*='/games/']";
  const TILE_OUTER = "li.game-card, li.grid-item-container, li.game-tile, .hover-game-tile, .grid-tile, .featured-game-container, [data-testid='game-tile']";
  const TILE_INNER = ".game-card-container, .game-card, [class*='game-tile']";
  const SKIP_CTX = "nav, header, #header, #navigation, .rbx-left-col, [id^='rbxs-'], .friend-tile, .avatar-card, [class*='friend-tile'], [class*='friends-carousel']";
  const NAME_SEL = ".game-card-name, .game-name-title, [data-testid='game-tile-game-title'], .featured-game-name";

  const isTargetPage = (pathname) => ON_PAGE.test(pathname || "");

  const parseHideList = (list) => {
    const ids = new Set();
    const keywords = [];
    const seenKw = new Set();
    const items = Array.isArray(list) ? list : typeof list === "string" ? list.split(/\r?\n/) : [];
    for (const raw of items) {
      if (typeof raw !== "string" && typeof raw !== "number") continue;
      const s = String(raw).trim();
      if (!s) continue;
      if (/^\d+$/.test(s)) {
        ids.add(s);
        continue;
      }
      const m = s.match(/^https?:\/\/[^/]*roblox\.com\/games\/(\d+)/i);
      if (m) {
        ids.add(m[1]);
        continue;
      }
      const kw = s.toLowerCase();
      if (!seenKw.has(kw)) {
        seenKw.add(kw);
        keywords.push(kw);
      }
    }
    return { ids, keywords, empty: ids.size === 0 && keywords.length === 0 };
  };

  const shouldHideGame = (game, rules) => {
    if (!rules || rules.empty || !game) return false;
    if (game.placeId != null && rules.ids.has(String(game.placeId))) return true;
    if (game.universeId != null && rules.ids.has(String(game.universeId))) return true;
    if (game.title && rules.keywords.length) {
      const title = String(game.title).toLowerCase();
      for (const kw of rules.keywords) if (title.includes(kw)) return true;
    }
    return false;
  };

  const extractIdsFromHref = (href) => {
    if (!href) return { placeId: null, universeId: null };
    const place = href.match(/\/games\/(\d+)/i) || href.match(/[?&]placeId=(\d+)/i);
    const univ = href.match(/[?&]universeId=(\d+)/i);
    return { placeId: place ? place[1] : null, universeId: univ ? univ[1] : null };
  };

  const attrId = (el, name) => {
    const v = el?.getAttribute?.(name);
    return v && /^\d+$/.test(v) ? v : null;
  };

  const extractTitle = (tile, link) => {
    const nameEl = tile.querySelector?.(NAME_SEL);
    if (nameEl) return (nameEl.getAttribute?.("title") || nameEl.textContent || "").trim();
    return (
      link?.getAttribute?.("title") ||
      link?.getAttribute?.("aria-label") ||
      tile.querySelector?.("[title]")?.getAttribute?.("title") ||
      link?.textContent ||
      ""
    ).trim();
  };

  const inspectTile = (tile, fallbackLink) => {
    const link = tile.querySelector?.("a.game-card-link[href*='/games/'], a[href*='/games/']") || fallbackLink;
    const ids = extractIdsFromHref(link?.getAttribute?.("href") || "");
    const placeId =
      ids.placeId ||
      attrId(link, "data-place-id") ||
      attrId(tile, "data-place-id") ||
      attrId(tile.querySelector?.("[data-place-id]"), "data-place-id");
    const universeId =
      ids.universeId ||
      attrId(link, "data-universe-id") ||
      attrId(tile, "data-universe-id") ||
      attrId(tile.querySelector?.("[data-universe-id]"), "data-universe-id") ||
      attrId(link, "id") ||
      attrId(tile, "id");
    return { title: extractTitle(tile, link), placeId, universeId };
  };

  const findTile = (el) => {
    if (!el?.closest || el.closest(SKIP_CTX)) return null;
    const outer = el.closest(TILE_OUTER);
    if (outer) return outer;
    const card = el.closest(TILE_INNER);
    if (card) return card.parentElement?.tagName === "LI" ? card.parentElement : card;
    if (el.matches?.("a.game-card-link")) return el.closest("li") || el;
    return null;
  };

  let rules = parseHideList([]);
  let rulesKey = "";
  let active = false;
  let observing = false;
  let lastPath = "";
  const pending = new Set();
  let timer = 0;

  const ensureStyle = () => {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent = "[data-rbxs-hidden]{display:none!important}";
    (document.head || document.documentElement).append(st);
  };

  const restoreAll = () => {
    for (const el of document.querySelectorAll("[data-rbxs-hidden]")) delete el.dataset.rbxsHidden;
  };

  const checkTile = (tile, link) => {
    if (shouldHideGame(inspectTile(tile, link), rules)) {
      if (!tile.dataset.rbxsHidden) tile.dataset.rbxsHidden = "1";
    } else if (tile.dataset.rbxsHidden) {
      delete tile.dataset.rbxsHidden;
    }
  };

  const scanRoot = (root, seen) => {
    if (!root || !root.isConnected) return;
    if (root.matches?.(LINK_SEL)) {
      const tile = findTile(root);
      if (tile && !seen.has(tile)) {
        seen.add(tile);
        checkTile(tile, root);
      }
    }
    const ownTile = findTile(root);
    if (ownTile && !seen.has(ownTile)) {
      seen.add(ownTile);
      checkTile(ownTile);
    }
    if (root.querySelectorAll) {
      for (const a of root.querySelectorAll(LINK_SEL)) {
        const tile = findTile(a);
        if (!tile || seen.has(tile)) continue;
        seen.add(tile);
        checkTile(tile, a);
      }
    }
  };

  const scanAll = () => {
    if (!active || !isTargetPage(location.pathname)) {
      restoreAll();
      return;
    }
    ensureStyle();
    const seen = new Set();
    for (const a of document.querySelectorAll(LINK_SEL)) {
      const tile = findTile(a);
      if (!tile || seen.has(tile)) continue;
      seen.add(tile);
      checkTile(tile, a);
    }
    for (const el of document.querySelectorAll("[data-rbxs-hidden]")) {
      if (!seen.has(el)) delete el.dataset.rbxsHidden;
    }
  };

  const flush = () => {
    timer = 0;
    if (!active) return pending.clear();
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      pending.clear();
      return scanAll();
    }
    if (!isTargetPage(location.pathname)) return pending.clear();
    const roots = [...pending];
    pending.clear();
    ensureStyle();
    const seen = new Set();
    for (const root of roots) scanRoot(root, seen);
  };

  const observer =
    typeof MutationObserver === "function"
      ? new MutationObserver((recs) => {
          if (!active) return;
          for (const r of recs) {
            if (r.type === "attributes") {
              if (r.target?.nodeType === 1) pending.add(r.target);
            } else {
              for (const n of r.addedNodes) {
                const el = n.nodeType === 1 ? n : n.parentElement;
                if (el) pending.add(el);
              }
            }
          }
          if (!pending.size) return;
          clearTimeout(timer);
          timer = setTimeout(flush, 200);
        })
      : null;

  const sync = () => {
    const s = rbxGetSettings();
    const nextRules = s.hideGames ? parseHideList(s.hiddenGames) : parseHideList([]);
    const nextActive = !nextRules.empty;
    const nextKey = nextActive ? JSON.stringify([[...nextRules.ids], nextRules.keywords]) : "";
    const changed = nextActive !== active || nextKey !== rulesKey;
    rules = nextRules;
    active = nextActive;
    rulesKey = nextKey;

    if (!active) {
      clearTimeout(timer);
      timer = 0;
      pending.clear();
      if (observing && observer) {
        observer.disconnect();
        observing = false;
      }
      if (changed || document.getElementById(STYLE_ID)) {
        document.getElementById(STYLE_ID)?.remove();
        restoreAll();
      }
      return;
    }

    if (observer && !observing && document.documentElement) {
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["href", "title"],
      });
      observing = true;
    }
    if (changed || location.pathname !== lastPath) {
      lastPath = location.pathname;
      scanAll();
    }
  };

  if (typeof document !== "undefined") {
    window.addEventListener("rbxs-settings", sync);
    window.addEventListener("popstate", () => active && scanAll());
    sync();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => active && scanAll(), { once: true });
    }
  }

  if (globalThis.__rbxsTest) {
    Object.assign(globalThis.__rbxsTest, {
      isTargetPage,
      parseHideList,
      shouldHideGame,
      extractIdsFromHref,
      extractTitle,
      inspectTile,
      findTile,
      sync,
      scanAll,
    });
  }
})();
