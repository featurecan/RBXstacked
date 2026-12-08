// ISOLATED dunyada calisir: chrome.storage -> localStorage koprusu
(() => {
  const sync = () => {
    chrome.storage.sync.get(null, (stored) => {
      localStorage.setItem("rbxstacked-settings", JSON.stringify(stored));
    });
  };
  sync();
  chrome.storage.onChanged.addListener(sync);
})();
