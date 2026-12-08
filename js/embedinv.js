// Profil sayfasina envanter iframe'i yerlestirir
(() => {
  const uid = () => location.pathname.match(/\/users\/(\d+)\/profile/)?.[1];

  const cleanFrame = (frame) => {
    try {
      const doc = frame.contentDocument;
      if (!doc || doc.getElementById("rbxs-inv-css")) return;
      const st = doc.createElement("style");
      st.id = "rbxs-inv-css";
      st.textContent = `
        header, nav, .rbx-header, #header, .rbx-footer, footer,
        #chat-container, .chat-container, .rbx-navbar, .navbar,
        #navigation, .left-col, .right-col, .notification-stream-icon-container { display: none !important; }
        body { margin: 0 !important; }
        .content { padding: 8px !important; margin: 0 !important; }
      `;
      doc.head.append(st);
    } catch {}
  };

  const build = async () => {
    if (!rbxGetSettings().embedInventory) return;
    const id = uid();
    if (!id || document.getElementById("rbxs-inv-section")) return;
    const container = document.querySelector(".profile-content");
    if (!container) return;

    try {
      const res = await fetch(`https://inventory.roblox.com/v1/users/${id}/can-view-inventory`, { credentials: "include" });
      const d = await res.json();
      if (!d.canView) return;
    } catch {
      return;
    }

    const section = document.createElement("div");
    section.id = "rbxs-inv-section";
    section.style.cssText = "margin-top:16px";
    section.innerHTML = `<h3 style="margin:8px 0">Inventory</h3>`;
    const frame = document.createElement("iframe");
    frame.id = "rbxs-inv-frame";
    frame.sandbox = "allow-scripts allow-same-origin allow-forms allow-popups";
    frame.src = `/users/${id}/inventory`;
    frame.style.cssText = "width:100%;height:600px;border:1px solid #393b3d;border-radius:8px;background:#232527";
    frame.addEventListener("load", () => cleanFrame(frame));
    section.append(frame);
    container.append(section);
  };

  let t;
  new MutationObserver(() => {
    clearTimeout(t);
    t = setTimeout(() => {
      // react sildiyse geri ekle, sayfa degistiyse temizle
      if (!uid()) {
        document.getElementById("rbxs-inv-section")?.remove();
        return;
      }
      build();
    }, 600);
  }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(build, 1500);
})();
