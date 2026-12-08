// Sag tik menusu: ID kopyala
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
