// Paylasilan ayarlar: popup chrome.storage'a yazar, bridge.js localStorage'a kopyalar.
// MAIN/ISOLATED tum scriptler buradan okur.
const RBX_DEFAULTS = {
  avatarStack: true,
  hideAds: true,
  copyId: true,
  higherRobux: true,
  fastSearch: true,
  sidebarOpen: false,
  robuxCash: false,
  showOwned: true,
  itemInfo: true,
  minimizeChat: false,
  compactBadges: true,
  pagedServers: true,
  gameStats: true,
  profileInfo: true,
  cashRate: "499-500", // cent per robux paketi: 499 cent / 500 robux
};

function rbxGetSettings() {
  try {
    return { ...RBX_DEFAULTS, ...JSON.parse(localStorage.getItem("rbxstacked-settings") || "{}") };
  } catch {
    return { ...RBX_DEFAULTS };
  }
}

// "3 gün önce" gibi goreli zaman
function rbxAgo(iso) {
  const s = (new Date(iso) - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat("tr", { numeric: "auto" });
  for (const [u, sec] of [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]]) {
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), u);
  }
  return "az önce";
}

// Sayfada tam olarak `text` yazan en buyuk fontlu elementi bulur (Roblox sinif adlarina baglanmamak icin)
function rbxFindText(text, root = document.body) {
  let best = null;
  let size = 0;
  for (const el of root.querySelectorAll("*")) {
    if (el.textContent.trim() !== text || el.closest("nav, aside, #navigation, .rbx-left-col, [id^='rbxs-']")) continue;
    if ([...el.children].some((c) => c.textContent.trim() === text)) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize) || 0;
    if (fs > size) [best, size] = [el, fs];
  }
  return best;
}
