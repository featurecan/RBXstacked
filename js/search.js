// Hizli kullanici arama: navbar aramasinin altina kullanici sonuclari
(() => {
  if (document.getElementById("rbxs-search-box")) return;
  let box, timer;

  const close = () => { box?.remove(); box = null; };

  const show = (users, x, y, w) => {
    close();
    box = document.createElement("div");
    box.id = "rbxs-search-box";
    box.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;background:#191b1e;border:1px solid #393b3d;border-radius:8px;z-index:99999;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,.5)`;
    for (const u of users.slice(0, 5)) {
      const a = document.createElement("a");
      a.href = `https://www.roblox.com/users/${u.id}/profile`;
      a.style.cssText = "display:flex;gap:8px;align-items:center;padding:8px 12px;color:#fff;text-decoration:none;font-size:13px";
      a.onmouseenter = () => (a.style.background = "#242729");
      a.onmouseleave = () => (a.style.background = "");
      a.innerHTML = `<span style="font-weight:600">${u.name}</span><span style="opacity:.5">@${u.displayName}</span>`;
      box.append(a);
    }
    document.body.append(box);
  };

  document.addEventListener("input", (e) => {
    if (!rbxGetSettings().fastSearch) return;
    const input = e.target;
    if (!input.matches("input[type='search'], input[placeholder*='Search'], input[name*='search' i]")) return;
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3) return close();
    timer = setTimeout(async () => {
      try {
        const res = await fetch(`https://users.roblox.com/v1/users/search?keyword=${encodeURIComponent(q)}&limit=10`, { credentials: "include" });
        const data = await res.json();
        if (!data.data?.length) return close();
        const r = input.getBoundingClientRect();
        show(data.data, r.left, r.bottom + 4, Math.max(r.width, 260));
      } catch {}
    }, 250);
  });

  document.addEventListener("click", (e) => !box?.contains(e.target) && close(), true);
  document.addEventListener("keydown", (e) => e.key === "Escape" && close());
})();
