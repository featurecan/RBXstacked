// Avatar sayfasi: sinirsiz kiyafet kaydet / giy / paylas (JSON)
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

  const open = async () => {
    const m = rbxModal("Kıyafetlerim");
    const draw = async () => {
      const outfits = await getOutfits();
      m.body.replaceChildren();

      const save = document.createElement("div");
      save.className = "rbxs-row";
      save.innerHTML = `<input placeholder="Kıyafet adı (ör. Kış kombini)" maxlength="40"><button class="rbxs-btn">Kaydet</button><button class="rbxs-btn ghost" title="Arkadaşının paylaştığı kodu yapıştır">İçe aktar</button>`;
      const [name, saveBtn, importBtn] = save.children;
      saveBtn.onclick = async () => {
        saveBtn.disabled = true;
        try {
          const avatar = await snapshot();
          const me = await rbxMyId();
          const thumb = me ? (await rbxThumbs("User", [me], "150x150")).get(me) : null;
          const list = await getOutfits();
          list.unshift({ name: name.value.trim() || `Kıyafet ${list.length + 1}`, created: Date.now(), thumb, avatar });
          await setOutfits(list.slice(0, 300));
          rbxToast("Kaydedildi");
          draw();
        } catch (e) {
          rbxToast("Kaydedilemedi: " + e.message);
          saveBtn.disabled = false;
        }
      };
      m.onKey = (e) => e.key === "Enter" && e.target === name && saveBtn.click();
      importBtn.onclick = () => {
        const box = document.createElement("div");
        box.className = "rbxs-row";
        box.innerHTML = `<textarea rows="3" placeholder="Paylaşılan kıyafet kodunu buraya yapıştır"></textarea><button class="rbxs-btn">Ekle</button>`;
        box.lastChild.onclick = async () => {
          try {
            const o = JSON.parse(box.firstChild.value);
            if (!Array.isArray(o.avatar?.assets)) throw new Error("geçersiz kod");
            const list = await getOutfits();
            list.unshift({ name: String(o.name || "İçe aktarılan").slice(0, 40), created: Date.now(), thumb: null, avatar: o.avatar });
            await setOutfits(list);
            draw();
          } catch (e) {
            rbxToast("Olmadı: " + e.message);
          }
        };
        save.after(box);
      };
      m.body.append(save);

      const sec = document.createElement("div");
      sec.className = "rbxs-sec";
      sec.textContent = `Kayıtlı (${outfits.length})`;
      m.body.append(sec);
      if (!outfits.length) {
        const e = document.createElement("div");
        e.className = "rbxs-empty";
        e.textContent = "Henüz kayıt yok. Avatarını giydir, ad ver ve kaydet.";
        m.body.append(e);
      }

      outfits.forEach((o, i) => {
        const li = rbxListItem({ img: o.thumb, title: o.name, sub: `${o.avatar.assets.length} item · ${rbxAgo(o.created)}` });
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
        const w = btn("Giy", "", async () => {
          w.disabled = true;
          w.textContent = "...";
          try {
            const bad = await wear(o.avatar);
            rbxToast(bad ? `Giyildi (${bad} item artık sende yok). Sayfa yenileniyor...` : "Giyildi! Sayfa yenileniyor...");
            setTimeout(() => location.reload(), 1200);
          } catch (e) {
            rbxToast("Giyilemedi: " + e.message);
            w.disabled = false;
            w.textContent = "Giy";
          }
        });
        btn("Paylaş", "ghost", () => navigator.clipboard.writeText(JSON.stringify({ name: o.name, avatar: o.avatar })).then(() => rbxToast("Kıyafet kodu kopyalandı, arkadaşına at")), "Paylaşım kodunu kopyala");
        btn("✕", "ghost", async () => {
          const list = await getOutfits();
          list.splice(i, 1);
          await setOutfits(list);
          draw();
        }, "Sil");
        m.body.append(li);
      });
    };
    draw();
  };

  const run = () => {
    const btn = document.getElementById("rbxs-outfit-btn");
    const want = rbxGetSettings().outfits && /^\/my\/avatar/.test(location.pathname);
    if (!want) return btn?.remove();
    if (btn || !document.body) return;
    rbxStyle();
    const b = document.createElement("button");
    b.id = "rbxs-outfit-btn";
    b.className = "rbxs-btn";
    b.textContent = "Kıyafetlerim";
    b.style.cssText = "position:fixed;right:24px;bottom:84px;z-index:9999;padding:9px 16px;font-size:14px;box-shadow:0 4px 12px rgba(0,0,0,.35)";
    b.onclick = open;
    document.body.append(b);
  };

  rbxObserve(run, 800);
})();
