const DEFAULTS = {
  avatarStack: true, hideAds: true, copyId: true, higherRobux: true,
  fastSearch: true, sidebarOpen: false, robuxCash: false, cashRate: "499-500", showOwned: true, itemInfo: true, minimizeChat: false, embedInventory: false, compactBadges: true, pagedServers: true,
};
const LABELS = {
  avatarStack: "Avatar Stacking",
  hideAds: "Reklamları Gizle",
  copyId: "Sağ Tık: ID Kopyala",
  higherRobux: "Tam Robux Sayısı",
  fastSearch: "Hızlı Kullanıcı Arama",
  sidebarOpen: "Sol Menü Hep Açık",
  robuxCash: "Robux → Nakit Göster",
  showOwned: "Sahip Olduklarını İşaretle",
  itemInfo: "İtem Satış/Tarih Bilgisi",
  minimizeChat: "Chat'i Küçült",
  embedInventory: "Profilde Envanter",
  compactBadges: "Kompakt Rozet İstatistikleri",
  pagedServers: "Sayfalı Server Listesi",
};

chrome.storage.sync.get(null, (stored) => {
  const s = { ...DEFAULTS, ...stored };
  const list = document.getElementById("list");
  for (const [key, label] of Object.entries(LABELS)) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `<span>${label}</span>`;
    const t = document.createElement("div");
    t.className = "toggle" + (s[key] ? " on" : "");
    t.onclick = () => {
      s[key] = !s[key];
      t.classList.toggle("on", s[key]);
      chrome.storage.sync.set({ [key]: s[key] });
    };
    row.append(t);
    list.append(row);
  }
  const sel = document.getElementById("rate");
  sel.value = s.cashRate in sel ? s.cashRate : "499-500";
  sel.value = s.cashRate;
  sel.onchange = () => chrome.storage.sync.set({ cashRate: sel.value });
});
