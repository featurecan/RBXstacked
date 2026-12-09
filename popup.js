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
  compactBadges: "Kompakt Rozet İstatistikleri",
  pagedServers: "Sayfalı Server Listesi",
  gameStats: "Oyun İstatistikleri",
  profileInfo: "Profil İstatistikleri",
};

chrome.storage.sync.get(null, (stored) => {
  const s = { ...RBX_DEFAULTS, ...stored };
  const list = document.getElementById("list");
  for (const [key, label] of Object.entries(LABELS)) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML = `<span></span>`;
    row.firstChild.textContent = label;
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
  sel.value = s.cashRate;
  if (!sel.value) sel.value = RBX_DEFAULTS.cashRate;
  sel.onchange = () => chrome.storage.sync.set({ cashRate: sel.value });
});

// Oyundaki arkadaslar
let csrf = "";
const api = async (url, body) => {
  const send = () =>
    fetch(url, body
      ? { method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(body) }
      : { credentials: "include" });
  let r = await send();
  if (r.status === 403 && r.headers.get("x-csrf-token")) {
    csrf = r.headers.get("x-csrf-token");
    r = await send();
  }
  if (!r.ok) throw new Error(r.status);
  return r.json();
};

const friendIds = async (uid) => {
  try {
    const d = await api(`https://friends.roblox.com/v1/users/${uid}/friends`);
    if (d.data?.length) return d.data.map((x) => x.id);
  } catch {}
  const ids = [];
  let cursor = "";
  for (let i = 0; i < 10; i++) {
    const d = await api(`https://friends.roblox.com/v1/users/${uid}/friends/find?limit=50${cursor ? "&cursor=" + encodeURIComponent(cursor) : ""}`);
    ids.push(...(d.PageItems || []).map((x) => x.id));
    cursor = d.NextCursor;
    if (!cursor) break;
  }
  return ids;
};

const loadFriends = async () => {
  const box = document.getElementById("friends");
  const msg = (text) => {
    box.replaceChildren();
    const d = document.createElement("div");
    d.className = "muted";
    d.textContent = text;
    box.append(d);
  };
  try {
    const me = await api("https://users.roblox.com/v1/users/authenticated").catch(() => null);
    if (!me?.id) return msg("Roblox'a giriş yapmamışsın.");
    const ids = await friendIds(me.id);
    const pres = [];
    for (let i = 0; i < ids.length; i += 50) {
      pres.push(...((await api("https://presence.roblox.com/v1/presence/users", { userIds: ids.slice(i, i + 50) })).userPresences || []));
    }
    const inGame = pres.filter((p) => p.userPresenceType === 2);
    if (!inGame.length) return msg("Şu an oyunda arkadaşın yok.");

    const uids = inGame.map((p) => p.userId);
    const [users, heads] = await Promise.all([
      api("https://users.roblox.com/v1/users", { userIds: uids, excludeBannedUsers: false }).catch(() => ({ data: [] })),
      api(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${uids.join(",")}&size=48x48&format=Png`).catch(() => ({ data: [] })),
    ]);
    const name = new Map((users.data || []).map((u) => [u.id, u.displayName || u.name]));
    const head = new Map((heads.data || []).map((h) => [h.targetId, h.imageUrl]));

    box.replaceChildren();
    for (const p of inGame) {
      const row = document.createElement("div");
      row.className = "friend";
      const img = document.createElement("img");
      if (head.get(p.userId)) img.src = head.get(p.userId);
      const info = document.createElement("div");
      info.className = "finfo";
      const n = document.createElement("b");
      n.textContent = name.get(p.userId) || p.userId;
      const g = document.createElement("span");
      g.textContent = p.lastLocation || "Gizli oyun";
      info.append(n, g);
      const btn = document.createElement("button");
      const page = p.rootPlaceId || p.placeId;
      btn.textContent = page ? "Katıl" : "Gizli";
      btn.disabled = !page;
      btn.onclick = () =>
        chrome.tabs.create({ url: `https://www.roblox.com/games/${page}${p.gameId && p.placeId ? `#rbxs-join=${p.placeId}:${p.gameId}` : ""}` });
      row.append(img, info, btn);
      box.append(row);
    }
  } catch (e) {
    msg("Arkadaşlar yüklenemedi (" + e.message + ")");
  }
};
loadFriends();
