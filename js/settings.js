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
  embedInventory: false,
  compactBadges: true,
  pagedServers: true,
  cashRate: "499-500", // cent per robux paketi: 499 cent / 500 robux
};

function rbxGetSettings() {
  try {
    return { ...RBX_DEFAULTS, ...JSON.parse(localStorage.getItem("rbxstacked-settings") || "{}") };
  } catch {
    return { ...RBX_DEFAULTS };
  }
}
