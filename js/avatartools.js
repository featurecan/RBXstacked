// Avatar editoru: karakterin altinda giyilenler + kombin maliyeti, boyut, aksesuar ince ayari, ten rengi.
// Kaydedince sayfa yenilenir: Roblox'un editoru kendi durumunu bastan yuklesin, sonra eski degerleri geri yazmasin.
(() => {
  const AV = "https://avatar.roblox.com";
  const TAB_KEY = "rbxs-avtools-tab";
  const TABS = [
    ["wear", rbxT("Worn")],
    ["scale", rbxT("Scale")],
    ["fit", rbxT("Fine tune")],
    ["skin", rbxT("Skin color")],
  ];
  const SCALES = [
    ["height", rbxT("Height")],
    ["width", rbxT("Width")],
    ["head", rbxT("Head")],
    ["proportion", rbxT("Proportion")],
    ["bodyType", rbxT("Body type")],
  ];
  const BODY = [
    ["headColor3", rbxT("Head")],
    ["torsoColor3", rbxT("Torso")],
    ["leftArmColor3", rbxT("Left arm")],
    ["rightArmColor3", rbxT("Right arm")],
    ["leftLegColor3", rbxT("Left leg")],
    ["rightLegColor3", rbxT("Right leg")],
  ];

  const CSS = `
    #rbxs-avtools{margin-top:12px;border:1px solid rgba(128,128,128,.3);border-radius:8px;font-size:13px}
    #rbxs-avtools .tabs{display:flex;border-bottom:1px solid rgba(128,128,128,.3)}
    #rbxs-avtools .tabs button{flex:1;background:none;border:0;border-bottom:2px solid transparent;color:inherit;padding:8px 4px;font-weight:600;font-size:12px;cursor:pointer;opacity:.65}
    #rbxs-avtools .tabs button.on{opacity:1;border-bottom-color:var(--rbxs-accent,#335fff)}
    #rbxs-avtools .body{padding:10px;max-height:340px;overflow-y:auto}
    #rbxs-avtools .foot{display:flex;align-items:center;gap:8px;padding:8px 10px;border-top:1px solid rgba(128,128,128,.3)}
    #rbxs-avtools .foot span{flex:1;opacity:.75;font-size:12px}
    #rbxs-avtools .save{background:var(--rbxs-accent,#335fff);color:#fff;border:0;border-radius:6px;padding:5px 12px;font-weight:600;cursor:pointer}
    #rbxs-avtools .save:disabled{opacity:.4;cursor:default}
    #rbxs-avtools .note{opacity:.7;font-size:12px}
    #rbxs-avtools .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}
    #rbxs-avtools .it{position:relative;cursor:pointer;text-align:center;border-radius:6px;padding:3px;border:1px solid transparent}
    #rbxs-avtools .it:hover{border-color:rgba(128,128,128,.5)}
    #rbxs-avtools .it img{width:100%;aspect-ratio:1;border-radius:6px;background:rgba(128,128,128,.2);display:block}
    #rbxs-avtools .it small{display:block;font-size:11px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    #rbxs-avtools .it.out{opacity:.35}
    #rbxs-avtools .it.out:after{content:"${rbxT("Removing")}";position:absolute;top:24px;left:0;right:0;font-size:11px;font-weight:700;color:#ff6b6b}
    #rbxs-avtools .row{display:flex;align-items:center;gap:8px;margin:6px 0}
    #rbxs-avtools .row label{width:76px;flex-shrink:0}
    #rbxs-avtools .row input[type=range]{flex:1;accent-color:var(--rbxs-accent,#335fff)}
    #rbxs-avtools .row b{width:52px;text-align:right;font-weight:600}
    #rbxs-avtools details{border-bottom:1px solid rgba(128,128,128,.2);padding:4px 0}
    #rbxs-avtools summary{cursor:pointer;font-weight:600;padding:4px 0}
    #rbxs-avtools .mini{background:none;border:1px solid rgba(128,128,128,.5);color:inherit;border-radius:6px;padding:2px 8px;font-size:12px;cursor:pointer}
    #rbxs-avtools input[type=color]{width:40px;height:26px;border:0;padding:0;background:none;cursor:pointer}`;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  const slider = (label, min, max, step, value, fmt, onInput) => {
    const row = el("div", "row");
    const input = Object.assign(el("input"), { type: "range", min, max, step, value });
    const out = el("b", null, fmt(value));
    input.oninput = () => {
      out.textContent = fmt(+input.value);
      onInput(+input.value);
    };
    row.append(el("label", null, label), input, out);
    return row;
  };

  const pct = (v) => Math.round(v * 100) + "%";
  const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  const metaOf = (a) => ({
    ...a.meta,
    version: a.meta?.version ?? 1,
    position: { X: 0, Y: 0, Z: 0, ...a.meta?.position },
    rotation: { X: 0, Y: 0, Z: 0, ...a.meta?.rotation },
    scale: { X: 1, Y: 1, Z: 1, ...a.meta?.scale },
  });
  const wearBody = (assets) => ({ assets: assets.map((a) => (a.meta ? { id: a.id, meta: a.meta } : { id: a.id })) });

  // set-wearing-assets basarisiz olsa bile 200 donebilir
  const setWearing = async (assets) => {
    const r = await rbxPost(`${AV}/v2/avatar/set-wearing-assets`, wearBody(assets));
    if (r.success === false) throw new Error(rbxT("Roblox rejected it") + (r.invalidAssetIds?.length ? ` (${r.invalidAssetIds.join(", ")})` : ""));
  };

  // Kayit sonrasi: Roblox editoru tazelensin
  const commit = async (btn, fn) => {
    btn.disabled = true;
    btn.textContent = rbxT("Saving...");
    try {
      await fn();
      location.reload();
    } catch (e) {
      rbxToast(rbxT("Couldn't save:") + " " + e.message);
      btn.disabled = false;
      btn.textContent = rbxT("Save");
    }
  };

  // --- Sekmeler ---
  const wearTab = async (data, foot) => {
    const box = el("div");
    const ids = data.avatar.assets.map((a) => a.id);
    if (!ids.length) return box.append(el("div", "note", rbxT("You're not wearing any items."))), box;
    box.append(el("div", "note", rbxT("Loading...")));
    const out = new Set();
    Promise.all([rbxThumbs("Asset", ids, "110x110"), rbxOutfitCost(ids)]).then(([thumbs, cost]) => {
      const grid = el("div", "grid");
      for (const a of data.avatar.assets) {
        const p = cost.prices.get(a.id);
        const it = el("div", "it");
        it.title = `${a.name} · ${a.assetType?.name || ""}\n${rbxT("Click: mark to remove")}`;
        const img = el("img");
        img.src = thumbs.get(a.id) || "";
        it.append(img, el("small", null, p > 0 ? `${rbxShort(p)} R$` : p === "bundle" ? rbxT("Bundle") : p === "offsale" ? rbxT("Off sale") : p === 0 ? rbxT("Free") : "—"));
        it.onclick = () => {
          out.has(a.id) ? out.delete(a.id) : out.add(a.id);
          it.classList.toggle("out", out.has(a.id));
          foot.save.disabled = !out.size;
          foot.save.textContent = out.size ? rbxT("Remove {n} items", { n: out.size }) : rbxT("Save");
        };
        grid.append(it);
      }
      foot.info.textContent = rbxT("Outfit: {n} R$", { n: rbxNum(cost.total) }) + (cost.offsale ? " " + rbxT("(+{n} off sale)", { n: cost.offsale }) : "");
      box.replaceChildren(grid);
    });
    foot.save.onclick = () => commit(foot.save, () => setWearing(data.avatar.assets.filter((a) => !out.has(a.id))));
    return box;
  };

  const scaleTab = (data, foot) => {
    const box = el("div");
    if (data.avatar.playerAvatarType !== "R15") {
      box.append(el("div", "note", rbxT("Scale settings only work on R15 avatars. Switch your avatar to R15, then come back.")));
      return box;
    }
    const next = { ...data.avatar.scales };
    for (const [k, label] of SCALES) {
      const r = data.rules.scales?.[k];
      if (!r || next[k] == null) continue;
      box.append(
        slider(label, r.min, r.max, r.increment || 0.01, next[k], pct, (v) => {
          next[k] = v;
          foot.save.disabled = false;
        })
      );
    }
    box.append(el("div", "note", rbxT("Within the smallest and largest values Roblox allows.")));
    foot.save.onclick = () => commit(foot.save, () => rbxPost(`${AV}/v1/avatar/set-scales`, next));
    return box;
  };

  // Aksesuar sinirlari: avatar-rules tur adina gore verir ("Hat", "HairAccessory" ...)
  const boundsFor = (rules, typeId) => {
    const type = rules.wearableAssetTypes?.find((t) => t.id === typeId);
    const norm = (s) => s.replace(/\s/g, "").toLowerCase();
    const key = type && Object.keys(rules.accessoryRefinementLowerBounds || {}).find((k) => norm(k) === norm(type.name) || norm(k) === norm(type.name) + "accessory");
    if (!key) return null;
    const out = {};
    for (const [cat, vals] of Object.entries(rules.accessoryRefinementLowerBounds[key])) {
      out[cat] = {};
      for (const [k, min] of Object.entries(vals)) out[cat][k[0].toUpperCase()] = { min, max: rules.accessoryRefinementUpperBounds[key][cat][k] };
    }
    return out;
  };

  const fitTab = (data, foot) => {
    const box = el("div");
    const types = data.rules.accessoryRefinementTypes || [];
    const assets = data.avatar.assets.map((a) => ({ ...a }));
    const list = assets.filter((a) => types.includes(a.assetType?.id) && boundsFor(data.rules, a.assetType.id));
    if (!list.length) {
      box.append(el("div", "note", types.length ? rbxT("You're not wearing any adjustable accessories.") : rbxT("Roblox hasn't enabled accessory adjustment on this account.")));
      return box;
    }
    const dirty = () => (foot.save.disabled = false);
    for (const a of list) {
      const b = boundsFor(data.rules, a.assetType.id);
      a.meta = metaOf(a);
      const d = el("details");
      d.append(el("summary", null, a.name));
      const draw = () => {
        d.querySelectorAll(".row,.mini").forEach((x) => x.remove());
        for (const ax of ["X", "Y", "Z"]) {
          if (b.position?.[ax]) d.append(slider(`${rbxT("Position")} ${ax}`, b.position[ax].min, b.position[ax].max, 0.01, a.meta.position[ax], (v) => v.toFixed(2), (v) => ((a.meta.position[ax] = round(v)), dirty())));
        }
        for (const ax of ["X", "Y", "Z"]) {
          if (b.rotation?.[ax]) d.append(slider(`${rbxT("Rotation")} ${ax}`, b.rotation[ax].min, b.rotation[ax].max, 1, a.meta.rotation[ax], (v) => Math.round(v) + "°", (v) => ((a.meta.rotation[ax] = Math.round(v)), dirty())));
        }
        if (b.scale?.X) {
          d.append(
            slider(rbxT("Scale"), b.scale.X.min, b.scale.X.max, 0.01, a.meta.scale.X, pct, (v) => {
              a.meta.scale = { X: round(v), Y: round(v), Z: round(v) };
              dirty();
            })
          );
        }
        const reset = el("button", "mini", rbxT("Reset"));
        reset.onclick = () => {
          a.meta = metaOf({ meta: { version: a.meta.version, order: a.meta.order, puffiness: a.meta.puffiness } });
          dirty();
          draw();
        };
        d.append(reset);
      };
      draw();
      box.append(d);
    }
    foot.save.onclick = () => commit(foot.save, () => setWearing(assets));
    return box;
  };

  const skinTab = (data, foot) => {
    const box = el("div");
    const colors = { ...data.avatar.bodyColor3s };
    if (!colors.headColor3) return box.append(el("div", "note", rbxT("Couldn't load skin color."))), box;
    const inputs = {};
    const set = (k, hex) => {
      colors[k] = hex.replace("#", "").toUpperCase();
      inputs[k].value = "#" + colors[k];
      foot.save.disabled = false;
    };
    const all = Object.assign(el("input"), { type: "color", value: "#" + colors.headColor3 });
    all.oninput = () => BODY.forEach(([k]) => set(k, all.value));
    const top = el("div", "row");
    top.append(el("label", null, rbxT("All")), all, el("span", "note", rbxT("Pick any color, not just the palette")));
    box.append(top);
    for (const [k, label] of BODY) {
      const row = el("div", "row");
      inputs[k] = Object.assign(el("input"), { type: "color", value: "#" + colors[k] });
      inputs[k].oninput = () => set(k, inputs[k].value);
      row.append(el("label", null, label), inputs[k]);
      box.append(row);
    }
    foot.save.onclick = () => commit(foot.save, () => rbxPost(`${AV}/v2/avatar/set-body-colors`, colors));
    return box;
  };

  const BUILD = { wear: wearTab, scale: scaleTab, fit: fitTab, skin: skinTab };

  let dataP = null;
  const load = () =>
    (dataP ||= Promise.all([rbxGet(`${AV}/v2/avatar/avatar`), rbxGet(`${AV}/v1/avatar-rules`)])
      .then(([avatar, rules]) => ({ avatar, rules }))
      .catch((e) => {
        dataP = null;
        throw e;
      }));

  const build = (anchor) => {
    if (!document.getElementById("rbxs-avtools-style")) {
      const s = el("style");
      s.id = "rbxs-avtools-style";
      s.textContent = CSS;
      document.head.append(s);
    }
    const root = el("div");
    root.id = "rbxs-avtools";
    const tabs = el("div", "tabs");
    const body = el("div", "body");
    const foot = el("div", "foot");
    foot.info = el("span");
    foot.save = el("button", "save", rbxT("Save"));
    foot.append(foot.info, foot.save);

    const show = async (key) => {
      sessionStorage.setItem(TAB_KEY, key);
      tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.k === key));
      foot.info.textContent = "";
      foot.save.disabled = true;
      foot.save.textContent = rbxT("Save");
      foot.save.onclick = null;
      body.replaceChildren(el("div", "note", rbxT("Loading...")));
      try {
        const data = await load();
        if (sessionStorage.getItem(TAB_KEY) !== key) return; // bu arada baska sekmeye gecildi
        body.replaceChildren(await BUILD[key](data, foot));
      } catch (e) {
        body.replaceChildren(el("div", "note", rbxT("Couldn't load avatar:") + " " + e.message));
      }
    };
    for (const [k, label] of TABS) {
      const b = el("button", null, label);
      b.dataset.k = k;
      b.onclick = () => show(k);
      tabs.append(b);
    }
    root.append(tabs, body, foot);
    anchor.after(root);
    show(TABS.some(([k]) => k === sessionStorage.getItem(TAB_KEY)) ? sessionStorage.getItem(TAB_KEY) : "wear");
  };

  const run = () => {
    const on = rbxGetSettings().avatarTools && location.pathname.startsWith("/my/avatar");
    const old = document.getElementById("rbxs-avtools");
    if (!on) return old?.remove();
    if (!run.expected) {
      run.expected = true;
      rbxExpect("Avatar editor (.redraw-avatar)", () => document.querySelector(".redraw-avatar"), 15000);
    }
    const anchor = document.querySelector(".redraw-avatar");
    if (anchor && !old) build(anchor);
  };

  rbxObserve(run);
})();
