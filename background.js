// Sag tik menusu: ID kopyala + server katilim ticket servisi
const PATTERNS = [
  /roblox\.com\/(?:catalog|bundles)\/(\d+)/,
  /roblox\.com\/games\/(\d+)/,
  /roblox\.com\/users\/(\d+)/,
  /roblox\.com\/communities\/(\d+)/,
];

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "rbxs-copyid",
    title: "ID'yi Kopyala",
    contexts: ["link"],
    targetUrlPatterns: ["*://*.roblox.com/*"],
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "rbxs-copyid") return;
  const stored = await chrome.storage.sync.get("copyId");
  if (stored.copyId === false) return;
  const url = info.linkUrl || "";
  const m = PATTERNS.map((p) => url.match(p)).find(Boolean);
  if (!m) return;
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: (id) => navigator.clipboard.writeText(id),
    args: [m[1]],
  });
});

// Server katilim: auth ticket background'dan alinir (CORS yok)
let cachedCsrf = "";
async function rbxPost(url) {
  const send = () =>
    fetch(url, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", "x-csrf-token": cachedCsrf },
    });
  let res = await send();
  const first = res.status + (res.headers.get("x-csrf-token") ? "+token" : "-token");
  if (res.status === 403 && res.headers.get("x-csrf-token")) {
    cachedCsrf = res.headers.get("x-csrf-token");
    res = await send();
  }
  res.firstAttempt = first;
  return res;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "rbxs-join-ticket") return;
  (async () => {
    try {
      const res = await rbxPost("https://auth.roblox.com/v1/authentication-ticket");
      const ticket = res.headers.get("rbx-authentication-ticket");
      sendResponse({ ticket, status: res.status + " ilk:" + (res.firstAttempt || "-") });
    } catch (e) {
      sendResponse({ ticket: null, error: e.message });
    }
  })();
  return true;
});
