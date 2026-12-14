// Avatar sayfasi: sinirsiz kiyafet kaydet / giy / paylas (link ya da JSON)
(() => {
  const AV = "https://avatar.roblox.com";
  const getOutfits = async () => (await chrome.storage.local.get("outfits")).outfits || [];
  const setOutfits = (outfits) => chrome.storage.local.set({ outfits });

  const snapshot = async () => {
    const a = await rbxGet(`${AV}/v2/avatar/avatar`);
    return {
      playerAvatarType: a.playerAvatarType,
      scales: a.scales,
      bodyColor3s: a.bodyColor3s,
      assets: (a.assets || []).map((x) => ({ id: x.id, ...(x.meta ? { meta: x.meta } : {}) })),
    };
  };

  const wear = async (av) => {
    if (av.playerAvatarType) await rbxPost(`${AV}/v1/avatar/set-player-avatar-type`, { playerAvatarType: av.playerAvatarType }).catch(() => {});
    if (av.scales) await rbxPost(`${AV}/v1/avatar/set-scales`, av.scales).catch(() => {});
    if (av.bodyColor3s) await rbxPost(`${AV}/v2/avatar/set-body-colors`, av.bodyColor3s).catch(() => {});
    const r = await rbxPost(`${AV}/v2/avatar/set-wearing-assets`, { assets: av.assets || [] });
    return (r.invalidAssetIds || r.invalidAssets || []).length;
  };

  // Paylasim linki: /my/avatar#rbxs-outfit=<base64url json>. Eklentisi olan acinca kayitlara eklenir.
  const HASH = "#rbxs-outfit=";
  const toLink = (o) => {
    const b = btoa(unescape(encodeURIComponent(JSON.stringify({ name: o.name, avatar: o.avatar }))));
    return "https://www.roblox.com/my/avatar" + HASH + b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const parseCode = (raw) => {
    raw = raw.trim();
    const i = raw.indexOf(HASH);
    if (i < 0) return JSON.parse(raw);
    const b = raw.slice(i + HASH.length).replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(b))));
  };
  const addShared = async (o) => {
    if (!Array.isArray(o.avatar?.assets)) throw new Error(rbxT("invalid code"));
    const list = await getOutfits();
    list.unshift({ name: String(o.name || rbxT("Imported")).slice(0, 40), created: Date.now(), thumb: null, avatar: o.avatar });
    await setOutfits(list.slice(0, 300));
  };

  const open = async () => {
    const m = rbxModal(rbxT("My outfits"));
    const draw = async () => {
      const outfits = await getOutfits();
      m.body.replaceChildren();

      const save = document.createElement("div");
      save.className = "rbxs-row";
      save.innerHTML = `<input placeholder="${rbxT("Outfit name (e.g. Winter fit)")}" maxlength="40"><button class="rbxs-btn">${rbxT("Save")}</button><button class="rbxs-btn ghost" title="${rbxT("Paste a code a friend shared")}">${rbxT("Import")}</button>`;
      const [name, saveBtn, importBtn] = save.children;
      saveBtn.onclick = async () => {
        saveBtn.disabled = true;
        try {
          const avatar = await snapshot();
          const me = await rbxMyId();
          const thumb = me ? (await rbxThumbs("User", [me], "150x150")).get(me) : null;
          const list = await getOutfits();
          list.unshift({ name: name.value.trim() || rbxT("Outfit {n}", { n: list.length + 1 }), created: Date.now(), thumb, avatar });
          await setOutfits(list.slice(0, 300));
          rbxToast(rbxT("Saved"));
          draw();
        } catch (e) {
          rbxToast(rbxT("Couldn't save:") + " " + e.message);
          saveBtn.disabled = false;
        }
      };
      m.onKey = (e) => e.key === "Enter" && e.target === name && saveBtn.click();
      importBtn.onclick = () => {
        const box = document.createElement("div");
        box.className = "rbxs-row";
        box.innerHTML = `<textarea rows="3" placeholder="${rbxT("Paste the shared outfit link or code here")}"></textarea><button class="rbxs-btn">${rbxT("Add")}</button>`;
        box.lastChild.onclick = async () => {
          try {
            await addShared(parseCode(box.firstChild.value));
            draw();
          } catch (e) {
            rbxToast(rbxT("Failed:") + " " + e.message);
          }
        };
        save.after(box);
      };
      m.body.append(save);

      const sec = document.createElement("div");
      sec.className = "rbxs-sec";
      sec.textContent = rbxT("Saved ({n})", { n: outfits.length });
      m.body.append(sec);
      if (!outfits.length) {
        const e = document.createElement("div");
        e.className = "rbxs-empty";
        e.textContent = rbxT("Nothing saved yet. Dress your avatar, name it and save.");
        m.body.append(e);
      }

      outfits.forEach((o, i) => {
        const li = rbxListItem({ img: o.thumb, title: o.name, sub: rbxT("{n} items", { n: o.avatar.assets.length }) + " · " + rbxAgo(o.created) });
        li.style.cursor = "default";
        const btn = (text, cls, fn, title) => {
          const b = document.createElement("button");
          b.className = "rbxs-btn" + (cls ? " " + cls : "");
          b.textContent = text;
          if (title) b.title = title;
          b.onclick = fn;
          li.append(b);
          return b;
        };
        const w = btn(rbxT("Wear"), "", async () => {
          w.disabled = true;
          w.textContent = "...";
          try {
            const bad = await wear(o.avatar);
            rbxToast(bad ? rbxT("Worn ({n} items are no longer yours). Reloading page...", { n: bad }) : rbxT("Worn! Reloading page..."));
            setTimeout(() => location.reload(), 1200);
          } catch (e) {
            rbxToast(rbxT("Couldn't wear:") + " " + e.message);
            w.disabled = false;
            w.textContent = rbxT("Wear");
          }
        });
        btn(rbxT("Share"), "ghost", () => navigator.clipboard.writeText(toLink(o)).then(() => rbxToast(rbxT("Outfit link copied, send it to a friend"))), rbxT("Copy share link"));
        btn("✕", "ghost", async () => {
          const list = await getOutfits();
          list.splice(i, 1);
          await setOutfits(list);
          draw();
        }, rbxT("Delete"));
        m.body.append(li);
      });
    };
    draw();
  };

  // Paylasilan link ile gelindiyse: onaylatip kayitlara ekle
  // Roblox editoru hash'i degistirebilir: betik yuklenirken yakala
  const sharedHash = location.hash.startsWith(HASH) ? location.hash : "";
  if (sharedHash) history.replaceState(null, "", location.pathname + location.search);
  const fromHash = async () => {
    if (!sharedHash || !rbxGetSettings().outfits) return;
    const raw = sharedHash;
    try {
      const o = parseCode(raw);
      if (!confirm(rbxT('Add the outfit "{name}" to your saved outfits? ({n} items)', { name: String(o.name || rbxT("Outfit")).slice(0, 40), n: o.avatar?.assets?.length || 0 }))) return;
      await addShared(o);
      rbxToast(rbxT("Outfit added. Wear it from My outfits."));
      open();
    } catch (e) {
      rbxToast(rbxT("Couldn't read outfit link:") + " " + e.message);
    }
  };
  if (/^\/my\/avatar/.test(location.pathname)) setTimeout(fromHash, 1500);

  const run = () => {
    const btn = document.getElementById("rbxs-outfit-btn");
    const want = rbxGetSettings().outfits && /^\/my\/avatar/.test(location.pathname);
    if (!want) return btn?.remove();
    if (btn || !document.body) return;
    rbxStyle();
    const b = document.createElement("button");
    b.id = "rbxs-outfit-btn";
    b.className = "rbxs-btn";
    b.textContent = rbxT("My outfits");
    b.style.cssText = "position:fixed;right:24px;bottom:84px;z-index:9999;padding:9px 16px;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.35)";
    b.onclick = open;
    document.body.append(b);
  };

  rbxObserve(run, 800);
})();
