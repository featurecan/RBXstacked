// Sol menunun her zaman acik kalmasi
(() => {
  const apply = () => {
    document.getElementById("rbxs-sidebar")?.remove();
    if (!rbxGetSettings().sidebarOpen) return;
    const st = document.createElement("style");
    st.id = "rbxs-sidebar";
    st.textContent = `
      .rbx-side-collapsible, .left-col { display: block !important; }
      .rbx-left-col-collapse { display: none !important; }
      .navigation, .rbx-menu { max-height: none !important; overflow: visible !important; }
    `;
    (document.head || document.documentElement).append(st);
  };
  window.addEventListener("rbxs-settings", apply);
  if (document.head) apply();
  else new MutationObserver((_, obs) => document.head && (apply(), obs.disconnect())).observe(document.documentElement, { childList: true });
})();
