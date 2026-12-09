// Sag tik menusu: ID kopyala + server katilim (Roblox'un kendi launcher'i)
const PATTERNS = [
  /roblox\.com\/(?:catalog|bundles)\/(\d+)/,
  /roblox\.com\/games\/(\d+)/,
  /roblox\.com\/users\/(\d+)/,
  /roblox\.com\/(?:communities|groups)\/(\d+)/,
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
  if (info.menuItemId !== "rbxs-copyid" || !tab?.id) return;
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

// Content script sayfanin window.Roblox nesnesine erisemez; MAIN dunyada cagiriyoruz
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type !== "rbxs-join" || !sender.tab?.id) return;
  chrome.scripting
    .executeScript({
      target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
      world: "MAIN",
      func: (placeId, jobId) => {
        const gl = window.Roblox?.GameLauncher;
        if (typeof gl?.joinGameInstance !== "function") return false;
        gl.joinGameInstance(Number(placeId), jobId);
        return true;
      },
      args: [msg.placeId, msg.jobId],
    })
    .then(([r]) => sendResponse({ ok: r?.result === true }))
    .catch(() => sendResponse({ ok: false }));
  return true;
});
