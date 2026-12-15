// Paylasilan ayarlar: popup chrome.storage'a yazar, bridge.js localStorage'a kopyalar.
// Content scriptler, popup ve background buradan okur.
const RBX_DEFAULTS = {
  avatarStack: true,
  hideAds: true,
  hideGames: true,
  hiddenGames: [],
  copyId: true,
  higherRobux: true,
  fastSearch: true,
  sidebarOpen: false,
  robuxCash: false,
  robuxSummary: true,
  cashCurrency: "USD", // nakit gosterilecek para birimi
  cashFx: 1, // 1 USD = cashFx birim (gunluk guncellenir)
  showOwned: true,
  itemInfo: true,
  minimizeChat: false,
  compactBadges: true,
  pagedServers: true,
  gameStats: true,
  profileInfo: true,
  profileBadges: true,
  playtime: true,
  priceAlerts: true,
  friendNotify: true,
  notifyAllFriends: false, // takip edilenler yerine tum arkadaslar (ilk 200)
  updateCheck: true, // GitHub'da yeni surum var mi
  tradeValues: true,
  tradeNotify: true, // yeni gelen trade teklifi
  tradeGuard: true, // degeri dusuk trade gonderirken/kabul ederken uyar
  itemPreview: true,
  outfits: true,
  avatarTools: true,
  quickSearch: true,
  favoriteGames: true,
  lang: "auto", // auto | en | tr
  debugMode: false, // yutulan hatalari konsola yaz
  friendInterval: 30, // arkadas durumu kontrolu (sn)
  theme: "default", // default | amoled | glass
  accent: "", // bos = Roblox mavisi
  glassTint: "dark", // dark | light | custom
  glassColor: "#7c3aed",
  glassAlpha: 55, // cam opakligi %
  glassBlur: 16, // px
  bgMode: "none", // none | preset | custom
  bgPreset: "purple",
  bgType: "image", // custom icin: image | video
  bgVersion: 0, // custom dosya her yuklendiginde degisir
  bgDim: 35, // karartma %
  bgBlur: 0, // px
  petAvatar: false, // sayfada dolasanlar
  petCat: false,
  petBug: false,
  petSize: 150, // 3D avatar boyu (px)
  cashRate: "499-500", // cent per robux paketi: 499 cent / 500 robux
};

const rbxIsBoolKey = (k) => typeof k === "string" && Object.hasOwn(RBX_DEFAULTS, k) && typeof RBX_DEFAULTS[k] === "boolean";

function rbxParseFlags(data) {
  if (!data || typeof data !== "object" || Array.isArray(data) || !Array.isArray(data.disabled)) return null;
  return [...new Set(data.disabled.filter(rbxIsBoolKey))];
}

function rbxApplyFlags(settings, disabled) {
  const out = { ...settings };
  if (Array.isArray(disabled)) {
    for (const k of disabled) if (rbxIsBoolKey(k)) out[k] = false;
  }
  return out;
}

function rbxGetSettings() {
  let stored = {};
  let flags = [];
  try {
    const s = JSON.parse(localStorage.getItem("rbxstacked-settings") || "{}");
    if (s && typeof s === "object" && !Array.isArray(s)) stored = s;
  } catch {}
  try {
    flags = JSON.parse(localStorage.getItem("rbxstacked-flags") || "[]");
  } catch {}
  return rbxApplyFlags({ ...RBX_DEFAULTS, ...stored }, flags);
}

// Hazir arka planlar (sadece CSS, telifli gorsel yok)
const RBX_BG_PRESETS = {
  purple: ["Purple night", "radial-gradient(circle at 20% 20%,#6d28d9 0,transparent 45%),radial-gradient(circle at 80% 75%,#be185d 0,transparent 45%),#0f0a1f"],
  ocean: ["Ocean", "linear-gradient(160deg,#0f2027,#203a43 50%,#2c5364)"],
  sunset: ["Sunset", "linear-gradient(160deg,#2b1055,#7c2a6b 45%,#d1495b 75%,#f6a04d)"],
  aurora: ["Aurora", "radial-gradient(ellipse at 30% 10%,#0f9b8e 0,transparent 50%),radial-gradient(ellipse at 75% 35%,#2563eb 0,transparent 50%),radial-gradient(ellipse at 50% 95%,#7e22ce 0,transparent 55%),#060b16"],
  forest: ["Forest", "linear-gradient(160deg,#0b1d13,#14532d 55%,#1f2d1a)"],
  mono: ["Gray", "linear-gradient(160deg,#101010,#2a2a2a)"],
  sky: ["Light sky", "linear-gradient(160deg,#dbeafe,#e0e7ff 50%,#fce7f3)"],
};
