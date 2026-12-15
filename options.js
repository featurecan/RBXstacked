// Gorunum sayfasi: tema, cam rengi, arka plan (hazir / dosya), vurgu rengi + canli onizleme
const $ = (id) => document.getElementById(id);
const MAX = 15 * 1024 * 1024;
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || "");
const rgb = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(",");
};
let s = {};

const save = (patch) => {
  Object.assign(s, patch);
  chrome.storage.sync.set(patch).catch((e) => alert("Ayar kaydedilemedi: " + e.message));
  render();
};

const readDataUrl = (blob) =>
  new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = fail;
    r.readAsDataURL(blob);
  });

// Buyuk fotograflari 2560px'e kucult (GIF animasyonu bozulmasin diye GIF'e dokunma)
const shrink = async (file) => {
  if (file.type === "image/gif") return file;
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2560 / img.width);
  if (scale === 1 && file.size < 3e6) return file;
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const out = await new Promise((ok) => c.toBlob(ok, "image/webp", 0.9));
  return out && out.size < file.size ? out : file;
};

const info = (text, err) => {
  $("fileInfo").textContent = text;
  $("fileInfo").classList.toggle("err", !!err);
};

$("pick").onclick = () => $("file").click();
$("file").onchange = async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  if (file.size > MAX) return info(rbxT("File is {n} MB, max 15 MB.", { n: (file.size / 1048576).toFixed(1) }), true);
  const type = file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : null;
  if (!type) return info(rbxT("Unsupported file type."), true);
  info(rbxT("Preparing..."));
  try {
    const blob = type === "image" ? await shrink(file) : file;
    const data = await readDataUrl(blob);
    await chrome.storage.local.set({ bgMedia: { type, data, name: file.name, size: blob.size } });
    save({ bgMode: "custom", bgType: type, bgVersion: Date.now() });
    loadMedia();
  } catch (e) {
    info(rbxT("Couldn't load:") + " " + e.message, true);
  }
};
$("clear").onclick = async () => {
  await chrome.storage.local.remove("bgMedia");
  save({ bgMode: "none", bgVersion: 0 });
  loadMedia();
};

// Onizlemedeki dosya
let mediaUrl = null;
const loadMedia = async () => {
  const pv = $("pvMedia");
  pv.replaceChildren();
  if (mediaUrl) URL.revokeObjectURL(mediaUrl);
  mediaUrl = null;
  const { bgMedia } = await chrome.storage.local.get("bgMedia");
  if (!bgMedia?.data) return info(rbxT("No file yet."));
  info(`${bgMedia.name || rbxT("file")} · ${(bgMedia.size / 1048576).toFixed(1)} MB`);
  if (s.bgMode !== "custom") return;
  if (bgMedia.type === "video") {
    mediaUrl = URL.createObjectURL(await (await fetch(bgMedia.data)).blob());
    const v = document.createElement("video");
    Object.assign(v, { src: mediaUrl, autoplay: true, muted: true, loop: true, playsInline: true });
    pv.append(v);
  } else {
    const img = document.createElement("img");
    img.src = bgMedia.data;
    pv.append(img);
  }
};

const render = () => {
  for (const [id, key] of [["theme", "theme"], ["tint", "glassTint"], ["bgMode", "bgMode"]]) {
    for (const b of $(id).querySelectorAll("button")) b.classList.toggle("on", b.dataset.v === s[key]);
  }
  for (const b of $("presets").children) b.classList.toggle("on", b.dataset.v === s.bgPreset);
  for (const b of $("pets").children) b.classList.toggle("on", !!s[b.dataset.k]);
  $("hideGames").classList.toggle("on", !!s.hideGames);
  $("glassOpts").classList.toggle("hide", s.theme !== "glass");
  $("presets").classList.toggle("hide", s.bgMode !== "preset");
  $("customOpts").classList.toggle("hide", s.bgMode !== "custom");
  for (const id of ["glassAlpha", "glassBlur", "bgDim", "bgBlur", "petSize"]) {
    $(id).value = s[id];
    $(id).nextElementSibling.textContent = s[id] + (id.endsWith("Blur") || id === "petSize" ? "px" : "%");
  }
  $("glassColor").value = isHex(s.glassColor) ? s.glassColor : "#7c3aed";
  $("accent").value = isHex(s.accent) ? s.accent : "#335fff";
  document.documentElement.style.setProperty("--acc", isHex(s.accent) ? s.accent : "#335fff");

  // Onizleme
  const pv = $("pvMedia");
  if (s.bgMode === "preset") {
    pv.replaceChildren();
    pv.style.background = (RBX_BG_PRESETS[s.bgPreset] || RBX_BG_PRESETS.purple)[1];
  } else if (s.bgMode === "none") {
    pv.replaceChildren();
    pv.style.background = s.theme === "amoled" ? "#000" : s.theme === "glass" && s.glassTint === "light" ? "#e9ebef" : "#191b1d";
  } else {
    pv.style.background = "#000";
    if (!pv.children.length) loadMedia();
  }
  pv.style.filter = s.bgBlur > 0 ? `blur(${s.bgBlur}px)` : "";
  pv.style.transform = s.bgBlur > 0 ? "scale(1.06)" : "";
  $("pvDim").style.background = s.bgMode === "none" ? "transparent" : `rgba(0,0,0,${s.bgDim / 100})`;

  const lum = (h) => rgb(h).split(",").reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0) / 255;
  const light = s.theme === "glass" && (s.glassTint === "light" || (s.glassTint === "custom" && isHex(s.glassColor) && lum(s.glassColor) > 0.6));
  for (const el of document.querySelectorAll(".pv-glass")) {
    if (s.theme === "glass") {
      const tint = s.glassTint === "light" ? "255,255,255" : s.glassTint === "custom" && isHex(s.glassColor) ? rgb(s.glassColor) : "18,19,22";
      el.style.background = `rgba(${tint},${s.glassAlpha / 100})`;
      el.style.backdropFilter = s.glassBlur > 0 ? `blur(${s.glassBlur}px) saturate(160%)` : "";
      el.style.boxShadow = `inset 0 0 0 1px rgba(255,255,255,${light ? 0.5 : 0.1})`;
    } else {
      el.style.background = s.theme === "amoled" ? "#0b0b0d" : "#232527";
      el.style.backdropFilter = "";
      el.style.boxShadow = "none";
    }
    el.style.color = light ? "#111" : "#fff";
  }
};

rbxPageLang();
document.title = "RBXstacked · " + rbxT("Appearance");

(async () => {
  s = { ...RBX_DEFAULTS, ...(await chrome.storage.sync.get(null)) };

  for (const [k, [name, css]] of Object.entries(RBX_BG_PRESETS)) {
    const b = document.createElement("button");
    b.dataset.v = k;
    b.textContent = rbxT(name);
    b.style.background = css;
    b.onclick = () => save({ bgPreset: k, bgMode: "preset" });
    $("presets").append(b);
  }
  for (const [id, key] of [["theme", "theme"], ["tint", "glassTint"], ["bgMode", "bgMode"]]) {
    for (const b of $(id).querySelectorAll("button")) b.onclick = () => save({ [key]: b.dataset.v });
  }
  for (const b of $("pets").children) b.onclick = () => save({ [b.dataset.k]: !s[b.dataset.k] });
  // Kaydirmalar: surerken sadece onizleme, birakinca kaydet (sync yazma limiti)
  for (const id of ["glassAlpha", "glassBlur", "bgDim", "bgBlur", "petSize"]) {
    $(id).oninput = () => {
      s[id] = +$(id).value;
      render();
    };
    $(id).onchange = () => chrome.storage.sync.set({ [id]: +$(id).value });
  }
  $("glassColor").oninput = () => {
    Object.assign(s, { glassColor: $("glassColor").value, glassTint: "custom" });
    render();
  };
  $("glassColor").onchange = () => save({ glassColor: $("glassColor").value, glassTint: "custom" });
  $("accent").oninput = () => {
    s.accent = $("accent").value;
    render();
  };
  $("accent").onchange = () => save({ accent: $("accent").value });
  $("accentReset").onclick = () => save({ accent: "" });
  const parseHidden = (text) => [...new Set(text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
  $("hiddenGames").value = (Array.isArray(s.hiddenGames) ? s.hiddenGames : []).join("\n");
  $("hideGames").onclick = () => save({ hideGames: !s.hideGames });
  $("hideGamesSave").onclick = () => {
    const list = parseHidden($("hiddenGames").value);
    $("hiddenGames").value = list.join("\n");
    save({ hiddenGames: list });
    $("hideGamesNote").textContent = list.length ? rbxT("Saved ({n})", { n: list.length }) : rbxT("Saved");
  };
  $("hideGamesClear").onclick = () => {
    $("hiddenGames").value = "";
    save({ hiddenGames: [] });
    $("hideGamesNote").textContent = rbxT("Cleared");
  };

  render();
  loadMedia();
})();

// --- Tema paylasma kodu: RBXT1.<base64 json> ---
const THEME_KEYS = ["theme", "glassTint", "glassColor", "glassAlpha", "glassBlur", "bgPreset", "bgDim", "bgBlur", "accent"];
$("themeCopy").onclick = async () => {
  const t = Object.fromEntries(THEME_KEYS.map((k) => [k, s[k]]));
  t.bgMode = s.bgMode === "preset" ? "preset" : "none"; // kendi dosyan koda girmez
  const code = "RBXT1." + btoa(unescape(encodeURIComponent(JSON.stringify(t))));
  await navigator.clipboard.writeText(code);
  $("themeNote").textContent = rbxT("Code copied. Your friend can paste it in the box on this page and press Apply.");
};
$("themeApply").onclick = () => {
  try {
    const raw = $("themeCode").value.trim();
    if (!raw.startsWith("RBXT1.")) throw new Error(rbxT("code must start with RBXT1."));
    const t = JSON.parse(decodeURIComponent(escape(atob(raw.slice(6)))));
    const patch = {};
    for (const k of [...THEME_KEYS, "bgMode"]) if (k in t && typeof t[k] === typeof RBX_DEFAULTS[k]) patch[k] = t[k];
    if (patch.bgMode && !["none", "preset"].includes(patch.bgMode)) delete patch.bgMode;
    if (patch.bgPreset && !RBX_BG_PRESETS[patch.bgPreset]) delete patch.bgPreset;
    if (!Object.keys(patch).length) throw new Error(rbxT("no theme in code"));
    save(patch);
    $("themeNote").textContent = rbxT("Theme applied.");
  } catch (e) {
    $("themeNote").textContent = rbxT("Couldn't read code:") + " " + e.message;
  }
};

// --- Yedek: sync ayarlari + yerel listeler ---
const LOCAL_KEYS = ["wishlist", "outfits"];
$("backupSave").onclick = async () => {
  const data = { app: "RBXstacked", v: 1, sync: await chrome.storage.sync.get(null), local: await chrome.storage.local.get(LOCAL_KEYS) };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = `rbxstacked-yedek-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$("backupLoad").onclick = () => $("backupFile").click();
$("backupFile").onchange = async () => {
  const f = $("backupFile").files[0];
  $("backupFile").value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== "RBXstacked" || typeof d.sync !== "object") throw new Error(rbxT("not an RBXstacked backup"));
    if (!confirm(rbxT("Replace your current settings with the backup?"))) return;
    await chrome.storage.sync.set(d.sync);
    const local = Object.fromEntries(Object.entries(d.local || {}).filter(([k]) => LOCAL_KEYS.includes(k)));
    if (Object.keys(local).length) await chrome.storage.local.set(local);
    location.reload();
  } catch (e) {
    $("backupNote").textContent = rbxT("Couldn't load backup:") + " " + e.message;
  }
};
$("resetAll").onclick = async () => {
  if (!confirm(rbxT("Reset all settings to defaults? Watched friends, wishlist and outfits are kept."))) return;
  const { watchFriends } = await chrome.storage.sync.get("watchFriends");
  await chrome.storage.sync.clear();
  if (watchFriends) await chrome.storage.sync.set({ watchFriends });
  location.reload();
};
