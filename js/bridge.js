// ISOLATED dunyada calisir: chrome.storage -> localStorage koprusu
// Kopyaladiktan sonra "rbxs-settings" olayi atar; scriptler sayfa yenilenmeden yeniden uygular.
(() => {
  const sync = () => {
    chrome.storage.sync.get(null, (stored) => {
      chrome.storage.local.get("disabledFlags", (loc) => {
        const next = JSON.stringify(stored || {});
        const flags = JSON.stringify(rbxParseFlags({ disabled: loc?.disabledFlags }) || []);
        const changed = localStorage.getItem("rbxstacked-settings") !== next || localStorage.getItem("rbxstacked-flags") !== flags;
        localStorage.setItem("rbxstacked-settings", next);
        localStorage.setItem("rbxstacked-flags", flags);
        if (changed) window.dispatchEvent(new Event("rbxs-settings"));
      });
    });
  };
  sync();
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area === "sync" || (area === "local" && "disabledFlags" in ch)) sync();
  });
})();
