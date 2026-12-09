// Chat penceresini kucultur: mesaj listesini gizler, sadece cubuk kalir
(() => {
  const apply = () => {
    document.getElementById("rbxs-chat")?.remove();
    if (!rbxGetSettings().minimizeChat) return;
    const st = document.createElement("style");
    st.id = "rbxs-chat";
    st.textContent = `
      #chat-container .chat-windows, #chat-container .chat-window,
      .chat-main, .rbx-chat-body, .chat-body { display: none !important; }
      #chat-container .chat-header { max-height: 32px; }
    `;
    (document.head || document.documentElement).append(st);
  };
  window.addEventListener("rbxs-settings", apply);
  if (document.head) apply();
  else new MutationObserver((_, obs) => document.head && (apply(), obs.disconnect())).observe(document.documentElement, { childList: true });
})();
