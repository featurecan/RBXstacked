// ISOLATED dunyada calisir: chrome.storage -> localStorage koprusu
// Kopyaladiktan sonra "rbxs-settings" olayi atar; scriptler sayfa yenilenmeden yeniden uygular.
(() => {
  const sync = () => {
    chrome.storage.sync.get(null, (stored) => {
      const next = JSON.stringify(stored);
      const changed = localStorage.getItem("rbxstacked-settings") !== next;
      localStorage.setItem("rbxstacked-settings", next);
      if (changed) window.dispatchEvent(new Event("rbxs-settings"));
    });
  };
  sync();
  chrome.storage.onChanged.addListener(sync);
})();
