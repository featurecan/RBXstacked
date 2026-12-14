// 3D avatar: Roblox'un 3D avatar modeli (OBJ) + kendi iskeletimiz ve animasyonlarimiz.
// Yurur, kosar, oturur, uyur, emote yapar; tutup surukle, firlat, tikla-zipla, sag tik emote menusu.
// three.js sadece bu acilinca yuklenir. Basarisiz olursa start() false doner, pets.js 2D resme gecer.
const rbxAvatar3D = (() => {
  let session = 0;
  let pet = null;
  let cache = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
  const cdn = (h) => {
    if (/^https?:/.test(h)) return h;
    let i = 31;
    for (const c of h) i ^= c.charCodeAt(0);
    return `https://t${i % 8}.rbxcdn.com/${h}`;
  };

  const loadThree = async () => {
    if (typeof THREE !== "undefined") return true;
    const r = await chrome.runtime.sendMessage({ type: "rbxs-three" }).catch(() => null);
    return !!r?.ok && typeof THREE !== "undefined";
  };

  // rbxcdn adresleri icerik hash'i: degismez, kalici onbellege alinabilir. Avatar degisince eskiler silinir.
  const cdnFetch = async (url, fresh) => {
    try {
      const c = await caches.open("rbxs-3d");
      if (fresh) for (const k of await c.keys()) await c.delete(k);
      let r = await c.match(url);
      if (!r) {
        r = await fetch(url);
        if (r.ok) await c.put(url, r.clone());
      }
      return r;
    } catch {
      return fetch(url);
    }
  };

  // Isletim sisteminde "hareketi azalt" aciksa sadece durur, oturur, uyur
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  const fetchModel = async () => {
    if (cache) return cache;
    const me = await rbxMyId();
    if (!me) return null;
    for (let i = 0; i < 8; i++) {
      const t = await rbxGet(`https://thumbnails.roblox.com/v1/users/avatar-3d?userId=${me}`).catch(() => null);
      if (t?.state === "Completed" && t.imageUrl) {
        const fresh = localStorage.getItem("rbxs-3d-model") !== t.imageUrl;
        const meta = await (await cdnFetch(t.imageUrl, fresh)).json();
        const [obj, mtl] = await Promise.all([meta.obj, meta.mtl].map(async (h) => (await cdnFetch(cdn(h))).text()));
        localStorage.setItem("rbxs-3d-model", t.imageUrl);
        return (cache = { meta, obj, mtl });
      }
      if (t?.state === "Blocked" || t?.state === "Error") return null;
      await sleep(1500);
    }
    return null;
  };

  // --- OBJ / MTL ---
  const parseObj = (text, rot) => {
    const V = [];
    const N = [];
    const U = [];
    const groups = new Map(); // grup -> malzeme -> {p, n, u}
    let g = "default";
    let mtl = "";
    let cur = null;
    let hasN = true;
    const at = (s, len) => {
      const n = +s;
      return n < 0 ? len + n : n - 1;
    };
    for (const line of text.split("\n")) {
      const q = line.trim().split(/\s+/);
      const k = q[0];
      if (k === "v") V.push(+q[1], +q[2], +q[3]);
      else if (k === "vn") N.push(+q[1], +q[2], +q[3]);
      else if (k === "vt") U.push(+q[1], +q[2]);
      else if (k === "g" || k === "o") (g = q.slice(1).join(" ") || "default"), (cur = null);
      else if (k === "usemtl") (mtl = q[1] || ""), (cur = null);
      else if (k === "f") {
        if (!cur) {
          if (!groups.has(g)) groups.set(g, new Map());
          const m = groups.get(g);
          if (!m.has(mtl)) m.set(mtl, { p: [], n: [], u: [] });
          cur = m.get(mtl);
        }
        const idx = q.slice(1).map((s) => s.split("/"));
        for (let i = 1; i + 1 < idx.length; i++) {
          for (const [vi, ti, ni] of [idx[0], idx[i], idx[i + 1]]) {
            const a = at(vi, V.length / 3) * 3;
            const x = V[a];
            const z = V[a + 2];
            cur.p.push(x * rot.c + z * rot.s, V[a + 1], -x * rot.s + z * rot.c);
            if (ti) {
              const b = at(ti, U.length / 2) * 2;
              cur.u.push(U[b], U[b + 1]);
            } else cur.u.push(0, 0);
            if (ni) {
              const c = at(ni, N.length / 3) * 3;
              cur.n.push(N[c] * rot.c + N[c + 2] * rot.s, N[c + 1], -N[c] * rot.s + N[c + 2] * rot.c);
            } else {
              cur.n.push(0, 1, 0);
              hasN = false;
            }
          }
        }
      }
    }
    return { groups, hasN };
  };

  const parseMtl = (text) => {
    const out = {};
    let m = null;
    for (const line of text.split("\n")) {
      const [k, ...r] = line.trim().split(/\s+/);
      if (k === "newmtl") out[r.join(" ")] = m = { kd: [1, 1, 1], d: 1 };
      else if (!m) continue;
      else if (k === "Kd") m.kd = r.slice(0, 3).map(Number);
      else if (k === "d") m.d = +r[0];
      else if (k === "map_Kd") m.map = r[r.length - 1];
    }
    return out;
  };

  const boxOf = (arr) => {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < arr.length; i += 3) {
      for (let j = 0; j < 3; j++) {
        if (arr[i + j] < min[j]) min[j] = arr[i + j];
        if (arr[i + j] > max[j]) max[j] = arr[i + j];
      }
    }
    return { min, max };
  };
  const union = (boxes) => {
    const min = [0, 1, 2].map((j) => Math.min(...boxes.map((b) => b.min[j])));
    const max = [0, 1, 2].map((j) => Math.max(...boxes.map((b) => b.max[j])));
    return { min, max, c: [0, 1, 2].map((j) => (min[j] + max[j]) / 2) };
  };

  // Govde parcalarini bul. Isimler varsa (Head, LeftUpperArm...) onlari kullan, yoksa konumdan tahmin et.
  // Model bize (+Z) bakiyor: karakterin solu +X.
  const rig = (groups) => {
    const list = [...groups].map(([name, subs]) => {
      const b = union([...subs.values()].map((s) => boxOf(s.p)));
      return { name, subs, b };
    });
    const isAcc = (g) => /handle|accessory/i.test(g.name);
    let body = list.filter((g) => !isAcc(g));
    if (!body.length) body = list;
    const U = union(body.map((g) => g.b));
    const H = U.max[1] - U.min[1];
    const [x0, , z0] = U.c;
    const y0 = U.min[1];
    const byName = (n) =>
      /head|face/i.test(n) ? "head"
      : /left.*(arm|hand)/i.test(n) ? "armL"
      : /right.*(arm|hand)/i.test(n) ? "armR"
      : /left.*(leg|foot)/i.test(n) ? "legL"
      : /right.*(leg|foot)/i.test(n) ? "legR"
      : /torso/i.test(n) ? "body"
      : null;
    const named = body.filter((g) => byName(g.name)).length >= 4;
    const spans = (g) => g.b.min[0] < x0 && g.b.max[0] > x0;
    const vol = (g) => (g.b.max[0] - g.b.min[0]) * (g.b.max[1] - g.b.min[1]) * (g.b.max[2] - g.b.min[2]);
    const torso = (named ? body.filter((g) => /upper.?torso|^torso/i.test(g.name)) : body.filter((g) => spans(g) && g.b.c[1] > y0 + 0.35 * H && g.b.c[1] < y0 + 0.82 * H)).sort((a, b) => vol(b) - vol(a))[0];

    let neckY = y0 + 0.78 * H;
    let hipY = y0 + 0.42 * H;
    let half = 0.17 * H;
    if (torso) {
      neckY = torso.b.max[1];
      half = Math.max(torso.b.max[0] - x0, x0 - torso.b.min[0]);
      const lower = body.filter((g) => g !== torso && spans(g) && g.b.c[1] < torso.b.c[1] && g.b.c[1] > torso.b.min[1] - 0.15 * H && g.b.max[0] - g.b.min[0] > half * 1.2);
      hipY = Math.min(torso.b.min[1], ...lower.map((g) => g.b.min[1]));
    }
    const side = (g) => (g.b.c[0] > x0 ? "L" : "R");
    const cls = (g) => {
      const n = named && !isAcc(g) && byName(g.name);
      if (n) return n;
      const [cx, cy] = g.b.c;
      const dx = Math.abs(cx - x0);
      if (cy > neckY - 0.02 * H && dx < half * 1.6) return "head";
      if (dx > half * 0.85 && cy < neckY) return "arm" + side(g);
      if (cy < hipY) return "leg" + side(g);
      return "body";
    };
    const parts = { body: [], head: [], armL: [], armR: [], legL: [], legR: [] };
    for (const g of list) parts[cls(g)].push(g);

    const zc = torso ? torso.b.c[2] : z0;
    const piv = { body: [x0, hipY, zc], head: [x0, neckY, zc] };
    for (const s of ["L", "R"]) {
      const a = parts["arm" + s].length && union(parts["arm" + s].map((g) => g.b));
      const w = a ? a.max[0] - a.min[0] : 0;
      piv["arm" + s] = a ? [a.c[0] + (s === "L" ? -0.2 : 0.2) * w, a.max[1] - 0.45 * Math.min(w, 0.25 * H), a.c[2]] : [x0 + (s === "L" ? half : -half), neckY - 0.1 * H, zc];
      const l = parts["leg" + s].length && union(parts["leg" + s].map((g) => g.b));
      piv["leg" + s] = l ? [l.c[0], Math.min(l.max[1], hipY), l.c[2]] : [x0 + (s === "L" ? half / 2 : -half / 2), hipY, zc];
    }
    const legs = [...parts.legL, ...parts.legR];
    const legDepth = legs.length ? union(legs.map((g) => g.b)).max[2] - union(legs.map((g) => g.b)).min[2] : 0.2 * H;
    return { parts, piv, H, origin: [x0, y0, z0], hipH: hipY - y0, legDepth };
  };

  // --- Animasyonlar: (tau sn, hedef poz, u = 0..1 ilerleme, U = boy olcegi) ---
  const EMOTES = {
    wave: ["Wave", 2.6, (t, T) => {
      T.armR[2] = -2.75 + Math.sin(t * 11) * 0.35;
      T.armR[0] = -0.2;
      T.head[2] = 0.12;
    }],
    dance: ["Dance", 4.5, (t, T, u, U) => {
      const b = t * 7.5;
      const s = Math.sin(b);
      T.rootY = Math.abs(s) * 0.25 * U;
      T.body[2] = Math.sin(b / 2) * 0.14;
      T.body[1] = Math.sin(b / 2) * 0.3;
      T.armL[2] = 0.5 + Math.max(0, s) * 2;
      T.armR[2] = -(0.5 + Math.max(0, -s) * 2);
      T.legL[0] = -Math.max(0, s) * 0.6;
      T.legR[0] = -Math.max(0, -s) * 0.6;
      T.head[2] = s * 0.15;
      T.yaw = Math.sin(t * 1.6) * 0.5;
    }],
    cheer: ["Cheer", 2.4, (t, T, u, U) => {
      const s = Math.sin(t * 14) * 0.25;
      T.armL[2] = 2.6 + s;
      T.armR[2] = -2.6 + s;
      T.rootY = Math.abs(Math.sin(t * 6)) * 0.6 * U;
      T.head[0] = -0.2;
    }],
    clap: ["Clap", 2.4, (t, T) => {
      const s = (1 + Math.sin(t * 16)) / 2;
      T.armL[0] = T.armR[0] = -1.25;
      T.armL[2] = -(0.1 + 0.3 * s);
      T.armR[2] = 0.1 + 0.3 * s;
      T.head[2] = Math.sin(t * 4) * 0.1;
    }],
    bow: ["Bow", 2.2, (t, T, u) => {
      const a = Math.sin(Math.PI * Math.min(1, u * 1.15));
      T.body[0] = 0.9 * a;
      T.armR[0] = -0.4 * a;
      T.armR[2] = 0.5 * a;
    }],
    spin: ["Spin", 1.8, (t, T, u) => {
      T.yaw = Math.PI * 2 * ease(u);
      T.armL[2] = 1.4;
      T.armR[2] = -1.4;
    }],
    flip: ["Flip", 1.4, (t, T, u, U) => {
      const a = Math.sin(Math.PI * u);
      T.rootY = 4 * 1.4 * U * u * (1 - u);
      T.sx = -Math.PI * 2 * ease(u);
      T.legL[0] = T.legR[0] = -1.3 * a;
      T.armL[0] = T.armR[0] = -1.1 * a;
    }],
    yawn: ["Yawn", 2.6, (t, T, u) => {
      const a = Math.sin(Math.PI * Math.min(1, u * 1.1));
      T.armL[2] = 2.6 * a;
      T.armR[2] = -2.6 * a;
      T.head[0] = -0.45 * a;
      T.body[0] = -0.15 * a;
    }],
  };

  const night = () => {
    const h = new Date().getHours();
    return h >= 23 || h < 6;
  };

  const CSS = `
    #rbxs-pet3d{position:fixed;left:0;bottom:0;z-index:99990;pointer-events:none;transition:opacity .4s}
    #rbxs-pet3d canvas{display:block;pointer-events:none;cursor:grab;touch-action:none}
    #rbxs-pet3d .z{position:absolute;color:#fff;font:700 15px/1 "Builder Sans",Arial,sans-serif;text-shadow:0 1px 3px #000;display:none;animation:rbxs-z 2.4s linear infinite}
    #rbxs-pet3d .z.on{display:block}
    @keyframes rbxs-z{0%{transform:translate(0,0);opacity:0}20%{opacity:1}100%{transform:translate(14px,-34px);opacity:0}}
    #rbxs-pet3d-shadow{position:fixed;left:0;bottom:1px;height:12px;z-index:99989;pointer-events:none;border-radius:50%;background:rgba(0,0,0,.28);filter:blur(4px)}
    #rbxs-pet-menu{position:fixed;z-index:99999;background:#232527;border:1px solid #393b3d;border-radius:8px;padding:4px;min-width:150px;font:13px "Builder Sans",Arial,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.4)}
    #rbxs-pet-menu button{display:block;width:100%;text-align:left;background:none;border:0;color:#fff;padding:7px 10px;border-radius:5px;cursor:pointer;font:inherit}
    #rbxs-pet-menu button:hover{background:#393b3d}
    #rbxs-pet-menu hr{border:0;border-top:1px solid #393b3d;margin:4px 2px}
    #rbxs-pet-menu .off{color:#ff8a8a}
    #rbxs-pet3d .bubble{position:absolute;left:0;bottom:0;max-width:230px;background:#fff;color:#141518;border-radius:12px;padding:8px 22px 8px 12px;font:13px/1.35 "Builder Sans",Arial,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35);pointer-events:auto;display:none;width:max-content}
    #rbxs-pet3d .bubble.on{display:block}
    #rbxs-pet3d .bubble b{display:block;font-weight:700;margin-bottom:2px}
    #rbxs-pet3d .bubble a{display:inline-block;margin-top:6px;background:#335fff;color:#fff;border-radius:6px;padding:3px 12px;font-weight:600;text-decoration:none}
    #rbxs-pet3d .bubble .x{position:absolute;top:3px;right:8px;cursor:pointer;color:#888;font-size:15px}
    #rbxs-pet3d .bubble:after{content:"";position:absolute;left:var(--tail,50%);bottom:-7px;margin-left:-7px;border:7px solid transparent;border-bottom:0;border-top-color:#fff}
    .rbxs-heart{position:fixed;z-index:99991;color:#ff5c8a;font:700 18px Arial,sans-serif;pointer-events:none;transition:transform .9s ease-out,opacity .9s ease-out}`;

  const build = (model, size) => {
    const { meta, obj, mtl } = model;
    // Modeli bize baktir: kamera (thumbnail) hangi yondeyse karakterin onu orasi; 90 dereceye yuvarla
    let phi = Math.PI;
    const cam = meta.camera?.position;
    const ab = meta.aabb;
    if (cam && ab) phi = Math.atan2(cam.x - (ab.min.x + ab.max.x) / 2, cam.z - (ab.min.z + ab.max.z) / 2);
    phi = Math.round(phi / (Math.PI / 2)) * (Math.PI / 2);
    const { groups, hasN } = parseObj(obj, { c: Math.cos(-phi), s: Math.sin(-phi) });
    if (!groups.size) throw new Error("bos model");
    const mats = parseMtl(mtl);
    const R = rig(groups);
    const { H } = R;
    const U = H / 5.2;

    // Sahne
    const P = size; // ayaktan basa piksel
    const s = P / H; // piksel / stud
    const W = Math.round(P * 1.3);
    const Hc = Math.round(P * 1.55);
    const m = 6;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.setSize(W, Hc);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(-2, 4, 5);
    scene.add(sun);
    const camera = new THREE.OrthographicCamera(-W / 2 / s, W / 2 / s, (Hc - m) / s, -m / s, 0.1, 500);
    camera.position.set(0, 0, 100);

    const manager = new THREE.LoadingManager();
    const loader = new THREE.TextureLoader(manager);
    loader.setCrossOrigin("anonymous");
    const matCache = new Map();
    const matFor = (name) => {
      if (!matCache.has(name)) {
        const d = mats[name] || { kd: [1, 1, 1], d: 1 };
        const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, transparent: d.d < 1, opacity: d.d });
        mat.color.setRGB(d.kd[0], d.kd[1], d.kd[2], THREE.SRGBColorSpace);
        if (d.map) {
          mat.map = loader.load(cdn(d.map));
          mat.map.colorSpace = THREE.SRGBColorSpace;
          mat.alphaTest = 0.05;
        }
        matCache.set(name, mat);
      }
      return matCache.get(name);
    };

    // Iskelet: spin (takla/donus/egilme, govde ortasinda) > root > body > head, kollar ; root > bacaklar
    const spin = new THREE.Group();
    spin.rotation.order = "YXZ";
    spin.position.y = H / 2;
    const root = new THREE.Group();
    const [ox, oy, oz] = R.origin;
    const baseY = -oy - H / 2;
    root.position.set(-ox, baseY, -oz);
    spin.add(root);
    scene.add(spin);
    const bones = {};
    for (const n of ["body", "head", "armL", "armR", "legL", "legR"]) bones[n] = new THREE.Group();
    const place = (n, parent) => {
      const p = R.piv[n];
      const q = parent === root ? [0, 0, 0] : R.piv.body;
      bones[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      parent.add(bones[n]);
    };
    place("body", root);
    for (const n of ["head", "armL", "armR"]) place(n, bones.body);
    place("legL", root);
    place("legR", root);
    for (const [n, list] of Object.entries(R.parts)) {
      const p = R.piv[n];
      for (const g of list) {
        for (const [mname, sub] of g.subs) {
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.Float32BufferAttribute(sub.p, 3));
          geo.setAttribute("normal", new THREE.Float32BufferAttribute(sub.n, 3));
          geo.setAttribute("uv", new THREE.Float32BufferAttribute(sub.u, 2));
          if (!hasN) geo.computeVertexNormals();
          geo.translate(-p[0], -p[1], -p[2]);
          bones[n].add(new THREE.Mesh(geo, matFor(mname)));
        }
      }
    }
    return { renderer, scene, camera, manager, spin, root, baseY, bones, P, s, W, Hc, m, H, U, sitDrop: Math.max(0, R.hipH - R.legDepth / 2), hipPx: R.hipH * s };
  };

  const run = (B, my) => {
    const { renderer, scene, camera, spin, root, baseY, bones, P, W, Hc, m, U } = B;
    if (!document.getElementById("rbxs-pet-style")) {
      const st = document.createElement("style");
      st.id = "rbxs-pet-style";
      st.textContent = CSS;
      document.documentElement.append(st);
    }
    const box = document.createElement("div");
    box.id = "rbxs-pet3d";
    box.style.cssText = `width:${W}px;height:${Hc}px;opacity:0`;
    const canvas = renderer.domElement;
    canvas.title = rbxT("Drag, throw, click, right-click");
    const zz = document.createElement("span");
    zz.className = "z";
    zz.textContent = "z Z";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    box.append(canvas, zz, bubble);
    const shadow = document.createElement("div");
    shadow.id = "rbxs-pet3d-shadow";
    document.body.append(shadow, box);
    const show = () => (box.style.opacity = "1");
    B.manager.onLoad = show;
    setTimeout(show, 4000);

    const saved = +sessionStorage.getItem("rbxs-pet3d-x");
    const st = { x: Number.isFinite(saved) && saved > 0 ? saved : rand(0, Math.max(0, innerWidth - W)), y: 0, vx: 0, vy: 0, dir: 1, mode: "idle", t0: 0, until: 0, emote: null, tumble: 0, swing: 0, dvx: 0, plat: null, relX: 0, surf: innerHeight, yOff: 0, ignore: null, ignoreUntil: 0, edgeTurn: true, pending: null };
    const cur = { rootY: 0 };
    const mouse = { x: -1e4, y: -1e4, t: 0 };
    let last = 0;
    let raf = 0;
    let now = performance.now();
    const G = 0.0025; // yercekimi px/ms^2
    const feetY = () => innerHeight - st.y - m; // ayaklarin ekran Y'si
    const feetX = () => st.x + W / 2;

    // --- Sayfadaki zeminler: oyun kartlari, resimler, butonlar, paneller. Ustlerine cikip durabilir. ---
    const PLAT_SEL = "img,video,button,[role='button'],[class*='card'],[class*='tile'],[class*='thumbnail'],[data-rbxs-g]";
    let plats = [];
    let platsAt = -1e9;
    const platforms = () => {
      if (now - platsAt > 1200) {
        platsAt = now;
        plats = [...document.body.querySelectorAll(PLAT_SEL)].filter((el) => !el.closest("[id^='rbxs-']"));
      }
      const out = [];
      for (const el of plats) {
        const r = el.getBoundingClientRect();
        if (r.width >= 70 && r.height >= 28 && r.width < innerWidth * 0.9 && r.top > 60 && r.top < innerHeight - 30 && r.right > 0 && r.left < innerWidth) out.push({ el, r });
      }
      return out;
    };
    const surfaceBelow = (list) => {
      const f = feetY();
      const x = feetX();
      let y = innerHeight;
      for (const p of list) if (p.r.top >= f - 2 && p.r.top < y && x > p.r.left && x < p.r.right) y = p.r.top;
      return y;
    };

    const setMode = (mode, ms, emote = null) => {
      spin.rotation.x = wrap(spin.rotation.x);
      spin.rotation.y = wrap(spin.rotation.y);
      Object.assign(st, { mode, emote, t0: now, until: now + ms });
      zz.classList.toggle("on", mode === "sleep");
    };
    const doEmote = (k) => setMode("emote", EMOTES[k][1] * 1000, k);

    // --- Konusma balonu ---
    let bubbleUntil = 0;
    const say = (title, text = "", url = "", ms = 8000) => {
      const x = document.createElement("span");
      x.className = "x";
      x.textContent = "×";
      x.onclick = () => (bubbleUntil = 0);
      bubble.replaceChildren(x);
      if (title) {
        const b = document.createElement("b");
        b.textContent = title;
        bubble.append(b);
      }
      if (text) bubble.append(text);
      if (url) {
        const a = document.createElement("a");
        a.href = url;
        a.textContent = url.includes("#rbxs-join=") || url.includes("/games/") ? rbxT("Join") : rbxT("Open");
        bubble.append(document.createElement("br"), a);
      }
      bubbleUntil = now + ms;
    };
    const leavePlat = (ignoreMs) => {
      st.ignore = st.plat;
      st.ignoreUntil = now + (ignoreMs || 0);
      st.plat = null;
    };
    // Once comelip sonra ziplar
    const launch = (vx, vy, ignoreMs = 0) => {
      if (st.mode === "air" || st.mode === "drag") return;
      st.pending = { vx, vy, ignoreMs };
      if (Math.abs(vx) > 0.05) st.dir = Math.sign(vx);
      setMode("crouch", 200);
    };
    const jump = () => launch(0, 0.95 * Math.sqrt(P / 150));
    // Ekran Y'si "top" olan bir yuzeyde x = tx noktasina inecek sekilde zipla (yukari ya da asagi)
    const jumpTo = (top, tx) => {
      const dy = feetY() - top;
      const h = Math.max(dy, 0) + 50;
      const vy = Math.sqrt(2 * G * h);
      const T = vy / G + Math.sqrt((2 * (h - dy)) / G);
      launch(clamp((tx - feetX()) / T, -1.5, 1.5), vy, st.plat ? 500 : 0);
    };
    // Kartin dibine yuruyup tirman; yurunebilecek aralik kartla kesismiyorsa false
    const climbTo = (p, tx) => {
      const sr = st.plat?.getBoundingClientRect();
      const a = Math.max(p.r.left + 25, sr ? sr.left + 8 : W / 2);
      const b = Math.min(p.r.right - 25, sr ? sr.right - 8 : innerWidth - W / 2);
      if (a > b || p.r.top > feetY() - 30 || p.r.top <= Hc) return false;
      Object.assign(st, { target: p.el, tRel: clamp(tx, a, b) - p.r.left, edgeTurn: true });
      setMode("toClimb", 9000);
      return true;
    };
    // Ulasilabilir bir zemine cik: yuksekse tirman, alcaksa zipla
    const climb = (force) => {
      const f = feetY();
      const x = feetX();
      const opts = platforms().filter((p) => p.el !== st.plat && p.r.width >= 90 && p.r.top > Hc && p.r.top < f - 30 && f - p.r.top < innerHeight * 0.75 && Math.abs(p.r.left + p.r.width / 2 - x) < 700);
      if (!opts.length) return false;
      const p = opts[Math.floor(Math.random() * opts.length)];
      if ((force || f - p.r.top > P * 0.9 || Math.random() < 0.3) && climbTo(p, x + (Math.random() - 0.5) * 80)) return true;
      jumpTo(p.r.top, p.r.left + 30 + Math.random() * Math.max(0, p.r.width - 60));
      return true;
    };
    // Cift tiklanan yere git: kartsa tirman/zipla, bos yerse kos
    const goTo = (cx, cy) => {
      if (["air", "drag", "crouch", "climb", "mantle"].includes(st.mode)) return;
      const hit = platforms()
        .filter((p) => cx >= p.r.left && cx <= p.r.right && cy >= p.r.top && cy <= p.r.bottom)
        .sort((a, b) => a.r.width * a.r.height - b.r.width * b.r.height)[0];
      if (hit && hit.el !== st.plat) {
        if (!climbTo(hit, cx)) jumpTo(hit.r.top, clamp(cx, hit.r.left + 20, hit.r.right - 20));
        return;
      }
      if (st.plat && !hit) {
        const r = st.plat.getBoundingClientRect();
        if (cx < r.left || cx > r.right) return jumpTo(innerHeight - m, cx); // karttan yere
      }
      const r = st.plat?.getBoundingClientRect();
      st.gx = r ? clamp(cx, r.left + 8, r.right - 8) : clamp(cx, W / 2, innerWidth - W / 2);
      st.edgeTurn = true;
      setMode("goto", 10000);
    };
    // Bulundugu zeminden en yakin kenara atla
    const hopDown = () => {
      if (!st.plat) return false;
      const r = st.plat.getBoundingClientRect();
      const x = feetX();
      launch(x - r.left < r.right - x ? -0.35 : 0.35, 0.55, 700);
      return true;
    };
    const room = () => (st.plat ? st.plat.getBoundingClientRect().width - 12 : innerWidth);

    const next = () => {
      if (calm()) return setMode(["idle", "sit", "sleep"][Math.floor(Math.random() * 3)], rand(6000, 12000));
      const late = night();
      if (st.mode === "sit" && Math.random() < (late ? 0.75 : 0.35)) {
        if (late && !sessionStorage.getItem("rbxs-pet3d-gn")) {
          sessionStorage.setItem("rbxs-pet3d-gn", "1");
          say("", rbxT("I'm sleepy... good night!"), "", 5000);
        }
        return setMode("sleep", rand(8000, 15000) * (late ? 2 : 1));
      }
      if (late && Math.random() < 0.15) return doEmote("yawn");
      // kedi yakindaysa sev
      const cat = globalThis.rbxCat?.pos();
      if (cat != null && !st.plat && st.y <= 1 && Math.abs(cat - feetX()) < 130 && Math.random() < 0.35) {
        Object.assign(st, { catDir: Math.sign(cat - feetX()) || 1, petted: false });
        return setMode("petCat", 2600);
      }
      const r = Math.random() * (late ? 0.7 : 1) + (late ? 0.3 : 0); // gece daha az hareket
      if (r < 0.15 && climb()) return;
      if (st.plat && r < 0.3 && hopDown()) return;
      const maxX = Math.max(0, innerWidth - W);
      const wide = room() > 60;
      if (r < 0.5 && wide) {
        st.dir = !st.plat && st.x < 60 ? 1 : !st.plat && st.x > maxX - 60 ? -1 : Math.random() < 0.5 ? 1 : -1;
        st.edgeTurn = Math.random() < 0.65;
        setMode("walk", rand(4000, 9000));
      } else if (r < 0.66) setMode("idle", rand(2000, 5000));
      else if (r < 0.84) {
        const keys = Object.keys(EMOTES);
        doEmote(keys[Math.floor(Math.random() * keys.length)]);
      } else if (r < 0.93 || !wide) setMode(st.plat && Math.random() < 0.6 ? "edgeSit" : "sit", rand(5000, 9000));
      else {
        st.dir = st.plat ? (Math.random() < 0.5 ? 1 : -1) : st.x < maxX / 2 ? 1 : -1;
        st.edgeTurn = true;
        setMode("run", rand(1500, 3000));
      }
    };

    const update = (dt) => {
      const maxX = Math.max(0, innerWidth - W);
      const maxY = Math.max(0, innerHeight - Hc);
      const walking = ["walk", "run", "toClimb", "goto"].includes(st.mode);
      const speed = (st.mode === "run" || st.mode === "goto" ? 0.16 : 0.055) * (P / 150);
      // kenarda otururken govde kartin kenarina iner (bacaklar onden sarkar)
      st.yOff = st.plat ? st.yOff + ((st.mode === "edgeSit" ? B.hipPx * 0.92 : 0) - st.yOff) * Math.min(1, dt / 120) : 0;
      if (st.mode === "petCat" && !st.petted && now - st.t0 > 900) {
        st.petted = true;
        globalThis.rbxCat?.petted();
      }

      if (st.mode === "crouch" && now > st.until) {
        const p = st.pending;
        if (st.plat) leavePlat(p.ignoreMs);
        Object.assign(st, { vx: p.vx, vy: p.vy, pending: null });
        setMode("air", 1e9);
      }

      if (st.mode === "toClimb") {
        const tr = st.target?.isConnected && st.target.getBoundingClientRect();
        if (!tr || !tr.width || tr.top < 40 || now > st.until) setMode("idle", 1500);
        else {
          const dx = tr.left + st.tRel - feetX();
          if (Math.abs(dx) < 4) {
            // duvara (sayfaya) tutun, kartin ust kenarina kadar tirman
            Object.assign(st, { relX: st.x - tr.left, climbOff: feetY() - tr.top, plat: null });
            setMode("climb", 1e9);
          } else st.dir = Math.sign(dx);
        }
      }

      if (st.mode === "goto") {
        const dx = st.gx - feetX();
        if (Math.abs(dx) < 6) doEmote("wave");
        else st.dir = Math.sign(dx);
      }

      if (st.mode === "climb" || st.mode === "mantle") {
        const r = st.target?.isConnected && st.target.getBoundingClientRect();
        if (!r || !r.width || r.top < 40 || r.top > innerHeight) {
          st.target = null;
          st.vx = st.vy = 0;
          setMode("air", 1e9);
        } else {
          if (st.mode === "climb") {
            st.climbOff -= 0.07 * (P / 150) * (0.45 + 0.55 * Math.abs(Math.sin(now / 143))) * dt;
            if (st.climbOff <= P * 0.55) {
              st.mantle0 = Math.max(0, st.climbOff);
              setMode("mantle", 650);
            }
          } else {
            const u = clamp((now - st.t0) / 650, 0, 1);
            st.climbOff = st.mantle0 * (1 - ease(u));
            if (u >= 1) {
              Object.assign(st, { plat: st.target, target: null, climbOff: 0 });
              setMode("land", 250);
            }
          }
          st.x = r.left + st.relX;
          st.y = innerHeight - (r.top + Math.max(0, st.climbOff)) - m;
          st.surf = innerHeight;
        }
      } else if (st.mode === "air") {
        const prev = feetY();
        st.vy -= G * dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        if (st.x < 0 || st.x > maxX) {
          st.x = clamp(st.x, 0, maxX);
          st.vx *= -0.5;
        }
        if (st.y > maxY) {
          st.y = maxY;
          st.vy = -Math.abs(st.vy) * 0.3;
        }
        const list = platforms();
        if (st.vy < 0) {
          // inerken bir zeminin ust kenarindan gectiyse ustune kon
          const f = feetY();
          const x = feetX();
          let hit = null;
          for (const p of list) {
            if (p.el === st.ignore && now < st.ignoreUntil) continue;
            if (p.r.top >= prev - 1 && p.r.top <= f && x > p.r.left + 6 && x < p.r.right - 6 && (!hit || p.r.top < hit.r.top)) hit = p;
          }
          if (hit) {
            Object.assign(st, { plat: hit.el, relX: st.x - hit.r.left, y: innerHeight - hit.r.top - m, vx: 0, vy: 0, tumble: 0 });
            setMode("land", 280);
          }
        }
        if (st.mode === "air" && st.y <= 0) {
          st.y = 0;
          if (st.vy < -0.7) {
            st.vy = -st.vy * 0.35;
            st.vx *= 0.6;
          } else {
            st.vx = st.vy = st.tumble = 0;
            setMode("land", 280);
          }
        }
        st.surf = st.plat ? feetY() : surfaceBelow(list);
      } else if (st.mode === "drag") {
        st.surf = surfaceBelow(platforms());
      } else if (st.plat) {
        // zeminin ustunde: sayfa kayinca / kart kayinca onunla gider
        const r = st.plat.getBoundingClientRect();
        if (!st.plat.isConnected || !r.width || r.top < 40) {
          leavePlat(300);
          st.vx = st.vy = 0;
          setMode("air", 1e9);
        } else if (r.top > innerHeight - m) {
          st.plat = null; // zemin ekranin altina indi: yere birak
          st.y = 0;
        } else {
          if (walking) st.relX += st.dir * speed * dt;
          const lo = 6 - W / 2;
          const hi = r.width - 6 - W / 2;
          if (st.relX < lo || st.relX > hi) {
            if (walking && !st.edgeTurn) {
              leavePlat(400);
              Object.assign(st, { vx: st.dir * speed * 1.5, vy: 0.25 });
              setMode("air", 1e9);
            } else {
              st.relX = clamp(st.relX, lo, Math.max(lo, hi));
              if (walking) st.dir *= -1;
            }
          }
          if (st.plat) {
            st.x = r.left + st.relX;
            st.y = innerHeight - r.top - m - st.yOff;
            st.surf = r.top;
          }
        }
      } else {
        if (walking) {
          st.x += st.dir * speed * dt;
          if (st.x < 0 || st.x > maxX) st.dir *= -1;
        }
        st.surf = innerHeight;
      }
      const busy = ["drag", "air", "crouch", "toClimb", "climb", "mantle"].includes(st.mode);
      if (st.mode !== "drag" && st.mode !== "climb" && st.mode !== "mantle" && !st.plat) st.x = clamp(st.x, 0, maxX);
      if (!busy && now > st.until) next();
    };

    const pose = (dt) => {
      const t = now / 1000;
      const tau = (now - st.t0) / 1000;
      const T = { yaw: 0, sx: 0, sz: 0, rootY: 0, body: [Math.sin(t * 2) * 0.02, 0, 0], head: [0, 0, 0], armL: [0, 0, 0.06 + Math.sin(t * 2) * 0.02], armR: [0, 0, -0.06 - Math.sin(t * 2) * 0.02], legL: [0, 0, 0], legR: [0, 0, 0] };
      let lookable = false;
      switch (st.mode) {
        case "climb": {
          // sirti bize donuk, kollar sirayla uzanir, bacaklar iter
          const c = Math.sin(t * 7);
          T.yaw = Math.PI;
          T.armL[0] = -2.45 - c * 0.5;
          T.armR[0] = -2.45 + c * 0.5;
          T.armL[2] = 0.25;
          T.armR[2] = -0.25;
          T.legL[0] = -0.4 - Math.max(0, c) * 0.7;
          T.legR[0] = -0.4 - Math.max(0, -c) * 0.7;
          T.body[0] = 0.12;
          T.head[0] = -0.3;
          break;
        }
        case "mantle": {
          // kenara tutunup kendini yukari cek
          const u = clamp(tau / 0.65, 0, 1);
          T.yaw = Math.PI;
          T.armL[0] = T.armR[0] = -2.7 + 2.3 * u;
          T.legL[0] = T.legR[0] = -1.2 * Math.sin(Math.PI * u);
          T.body[0] = 0.55 * Math.sin(Math.PI * u);
          break;
        }
        case "walk":
        case "toClimb":
        case "goto":
        case "run": {
          const runs = st.mode === "run" || st.mode === "goto";
          const p = t * (runs ? 13 : 7.5);
          const s = Math.sin(p);
          const A = runs ? 1 : 0.55;
          T.yaw = st.dir * 1.25;
          T.armL[0] = s * A;
          T.armR[0] = -s * A;
          T.legL[0] = -s * A;
          T.legR[0] = s * A;
          T.rootY = Math.abs(Math.cos(p)) * (runs ? 0.18 : 0.08) * U;
          T.body[0] = runs ? 0.25 : 0.05;
          break;
        }
        case "edgeSit": {
          // kartin kenarinda oturur, bacaklar sallanir
          T.legL[0] = -0.3 + Math.sin(t * 2.6) * 0.3;
          T.legR[0] = -0.3 - Math.sin(t * 2.6 + 0.7) * 0.3;
          T.armL[2] = 0.25;
          T.armR[2] = -0.25;
          lookable = true;
          break;
        }
        case "petCat": {
          const a = Math.sin(Math.PI * clamp((tau / 2.6) * 1.25, 0, 1));
          T.yaw = st.catDir * 1.2;
          T.body[0] = 0.8 * a;
          T.head[0] = 0.25 * a;
          T.armR[0] = (-0.9 + Math.sin(t * 9) * 0.2) * a;
          T.armL[0] = (-0.9 + Math.sin(t * 9 + 1) * 0.2) * a;
          T.rootY = -0.2 * U * a;
          break;
        }
        case "idle":
          T.head[1] = Math.sin(t * 0.7) * 0.35;
          lookable = true;
          break;
        case "sit":
        case "sleep":
          T.legL[0] = T.legR[0] = -1.5;
          T.rootY = -B.sitDrop;
          T.armL[0] = T.armR[0] = -0.6;
          if (st.mode === "sleep") {
            T.head[0] = 0.5 + Math.sin(t * 1.6) * 0.04;
            T.body[0] = 0.15;
            T.armL[0] = T.armR[0] = -0.3;
          } else lookable = true;
          break;
        case "land":
        case "crouch":
          T.rootY = -0.25 * U;
          T.legL[0] = T.legR[0] = -0.35;
          T.body[0] = 0.2;
          T.armL[2] = 0.4;
          T.armR[2] = -0.4;
          break;
        case "air":
          T.armL[2] = 2.3 + Math.sin(t * 16) * 0.2;
          T.armR[2] = -2.3 - Math.sin(t * 16 + 1) * 0.2;
          T.legL[0] = -0.5;
          T.legR[0] = 0.3;
          T.sz = clamp(-st.vx * 0.3, -0.6, 0.6);
          if (Math.abs(st.vx) > 0.15 && !st.tumble) T.yaw = Math.sign(st.vx) * 0.9;
          break;
        case "drag":
          st.swing += (clamp(-st.dvx * 0.35, -0.8, 0.8) - st.swing) * Math.min(1, dt / 120);
          T.armL[2] = 2.4 + Math.sin(t * 17) * 0.35;
          T.armR[2] = -2.4 - Math.sin(t * 17 + 1.3) * 0.35;
          T.legL[0] = Math.sin(t * 13) * 0.6;
          T.legR[0] = -Math.sin(t * 13) * 0.6;
          T.head[0] = -0.25;
          T.sz = st.swing;
          break;
        case "emote": {
          const e = EMOTES[st.emote];
          e[2](tau, T, clamp(tau / e[1], 0, 1), U);
          break;
        }
      }
      // fare yakindaysa ona bak
      if (lookable && now - mouse.t < 4000) {
        const cx = st.x + W / 2;
        const hy = innerHeight - st.y - m - P * 0.9;
        if (Math.abs(mouse.x - cx) < 600) {
          T.head[1] = clamp((mouse.x - cx) / 350, -0.8, 0.8);
          T.head[0] = clamp((mouse.y - hy) / 500, -0.35, 0.35);
        }
      }
      const k = 1 - Math.exp(-dt / 70);
      for (const n of ["body", "head", "armL", "armR", "legL", "legR"]) {
        const r = bones[n].rotation;
        r.x += (T[n][0] - r.x) * k;
        r.y += (T[n][1] - r.y) * k;
        r.z += (T[n][2] - r.z) * k;
      }
      spin.rotation.y += (T.yaw - spin.rotation.y) * k;
      spin.rotation.z += (T.sz - spin.rotation.z) * k;
      if (st.tumble) spin.rotation.x += st.tumble * dt;
      else spin.rotation.x += (T.sx - spin.rotation.x) * k;
      cur.rootY += (T.rootY - cur.rootY) * k;
      root.position.y = baseY + cur.rootY;
    };

    let drawn = 0;
    const frame = (t) => {
      if (my !== session) return;
      // uyurken / otururken daha az ciz (pil): 20 ve 30 fps
      const slow = bubbleUntil <= t && !st.plat ? { sleep: 50, sit: 33, idle: 33 }[st.mode] : 0;
      if (slow && t - drawn < slow) {
        raf = requestAnimationFrame(frame);
        return;
      }
      drawn = t;
      now = t;
      const dt = Math.min(50, t - (last || t));
      last = t;
      update(dt);
      pose(dt);
      renderer.render(scene, camera);
      box.style.transform = `translate3d(${st.x}px,${-st.y}px,0)`;
      const above = Math.max(0, st.surf - feetY());
      const sw = W * 0.42 * (1 - Math.min(0.6, above / 400));
      shadow.style.width = sw + "px";
      shadow.style.bottom = innerHeight - st.surf - 4 + "px";
      shadow.style.transform = `translateX(${st.x + W / 2 - sw / 2}px)`;
      shadow.style.opacity = String(1 - Math.min(0.8, above / 500));
      const talking = bubbleUntil > now;
      bubble.classList.toggle("on", talking);
      if (talking) {
        const bw = bubble.offsetWidth;
        const bh = bubble.offsetHeight;
        const left = clamp(st.x + W / 2 - bw / 2, 8, innerWidth - bw - 8) - st.x;
        const low = ["sit", "sleep", "edgeSit", "petCat"].includes(st.mode);
        bubble.style.left = left + "px";
        bubble.style.setProperty("--tail", clamp(W / 2 - left, 14, bw - 14) + "px");
        bubble.style.bottom = Math.max(0, Math.min(m + P * (low ? 0.75 : 1.02) + 10, innerHeight - st.y - bh - 8)) + "px";
      }
      zz.style.left = W * 0.6 + "px";
      zz.style.top = Hc - m - P + B.sitDrop * B.s - 6 + "px";
      raf = requestAnimationFrame(frame);
    };

    // --- Fare: sadece karakterin ustundeyken tiklanir, bos kisimlar arkadaki sayfaya gecer ---
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let lastHit = 0;
    let press = null;
    let samples = [];
    const onMove = (e) => {
      Object.assign(mouse, { x: e.clientX, y: e.clientY, t: now });
      if (press || e.timeStamp - lastHit < 40) return;
      const r = canvas.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        canvas.style.pointerEvents = "none";
        return;
      }
      lastHit = e.timeStamp;
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      canvas.style.pointerEvents = ray.intersectObject(spin, true).length ? "auto" : "none";
    };
    addEventListener("pointermove", onMove, { capture: true, passive: true });

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      closeMenu();
      canvas.setPointerCapture(e.pointerId);
      press = { x: e.clientX, y: e.clientY, gx: e.clientX - st.x, gy: e.clientY - (innerHeight - st.y - Hc), moved: false };
      samples = [[e.timeStamp, e.clientX, e.clientY]];
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!press) return;
      if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) < 5) return;
      if (!press.moved) {
        press.moved = true;
        st.tumble = 0;
        st.plat = null;
        st.pending = null;
        st.target = null;
        setMode("drag", 1e9);
        canvas.style.cursor = "grabbing";
      }
      st.x = clamp(e.clientX - press.gx, -W / 3, innerWidth - (W * 2) / 3);
      st.y = clamp(innerHeight - Hc - (e.clientY - press.gy), 0, Math.max(0, innerHeight - Hc));
      samples.push([e.timeStamp, e.clientX, e.clientY]);
      if (samples.length > 8) samples.shift();
      const a = samples[0];
      st.dvx = (e.clientX - a[1]) / Math.max(16, e.timeStamp - a[0]);
    });
    const release = (e, cancel) => {
      if (!press) return;
      const p = press;
      press = null;
      canvas.style.cursor = "";
      if (!p.moved) return cancel || jump();
      const a = samples.find((q) => e.timeStamp - q[0] < 100) || samples[0];
      const dt = Math.max(16, e.timeStamp - a[0]);
      st.vx = cancel ? 0 : clamp((e.clientX - a[1]) / dt, -3, 3);
      st.vy = cancel ? 0 : clamp(-(e.clientY - a[2]) / dt, -3, 3);
      st.tumble = Math.hypot(st.vx, st.vy) > 1.3 ? -Math.sign(st.vx || 1) * 0.012 : 0;
      setMode("air", 1e9);
    };
    canvas.addEventListener("pointerup", (e) => release(e, false));
    canvas.addEventListener("pointercancel", (e) => release(e, true));

    // --- Sag tik menusu ---
    let menu = null;
    const closeMenu = () => {
      menu?.remove();
      menu = null;
    };
    const onOutside = (e) => menu && !menu.contains(e.target) && closeMenu();
    const onKey = (e) => e.key === "Escape" && closeMenu();
    addEventListener("pointerdown", onOutside, true);
    addEventListener("keydown", onKey, true);
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      closeMenu();
      menu = document.createElement("div");
      menu.id = "rbxs-pet-menu";
      const add = (label, fn, cls) => {
        const b = document.createElement("button");
        b.textContent = label;
        if (cls) b.className = cls;
        // havadayken / tutulurken hareket komutu verme
        b.onclick = () => (closeMenu(), cls || !["air", "drag", "crouch", "climb", "mantle"].includes(st.mode) ? fn() : null);
        menu.append(b);
      };
      for (const [k, [label]] of Object.entries(EMOTES)) add(rbxT(label), () => doEmote(k));
      menu.append(document.createElement("hr"));
      add(rbxT("Jump"), jump);
      add(rbxT("Climb a card"), () => climb(true) || climb() || jump());
      if (st.plat) add(rbxT("Jump down"), hopDown);
      add(rbxT("Run"), () => {
        st.dir = st.plat ? (Math.random() < 0.5 ? 1 : -1) : st.x < innerWidth / 2 ? 1 : -1;
        st.edgeTurn = true;
        setMode("run", 2500);
      });
      add(rbxT("Sit"), () => setMode("sit", 9000));
      if (st.plat) add(rbxT("Sit on the edge"), () => setMode("edgeSit", 12000));
      add(rbxT("Sleep"), () => setMode("sleep", 15000));
      menu.append(document.createElement("hr"));
      add(rbxT("Turn off"), () => chrome.storage.sync.set({ petAvatar: false }), "off");
      document.body.append(menu);
      const r = menu.getBoundingClientRect();
      menu.style.left = clamp(e.clientX, 8, innerWidth - r.width - 8) + "px";
      menu.style.top = clamp(e.clientY - r.height, 8, innerHeight - r.height - 8) + "px";
    });

    const savePos = () => sessionStorage.setItem("rbxs-pet3d-x", String(Math.round(st.x)));
    addEventListener("pagehide", savePos);
    // cift tiklanan bos yere gelsin (yazi secimi / link / form degilse)
    const onDbl = (e) => {
      if (e.target.closest?.("a,button,input,textarea,select,[contenteditable],[id^='rbxs-']") || String(getSelection()).trim()) return;
      goTo(e.clientX, e.clientY);
    };
    addEventListener("dblclick", onDbl, true);

    setMode("idle", 1500);
    raf = requestAnimationFrame(frame);
    if (!sessionStorage.getItem("rbxs-pet3d-hi")) {
      sessionStorage.setItem("rbxs-pet3d-hi", "1");
      setTimeout(() => my === session && say(night() ? rbxT("Good night!") : rbxT("Hi!"), night() ? rbxT("It's late, I'm a bit sleepy.") : rbxT("You can drag me, right-click for emotes, or double-click an empty spot to call me."), "", 7000), 2500);
    }

    return {
      size: P,
      // arkadas oyuna girdi / fiyat alarmi: balonla soyle, emote yap
      event({ kind, title, message, url }) {
        say(title, message, url, 9000);
        if (["air", "drag", "crouch", "climb", "mantle"].includes(st.mode)) return;
        if (kind === "friend") doEmote("wave");
        else if (kind === "price") doEmote("cheer");
        else if (kind === "trade") doEmote("clap");
      },
      feet: () => ({ x: st.x + W / 2, ground: !st.plat && st.y <= 1 && !["air", "drag", "climb", "mantle", "crouch"].includes(st.mode) }),
      stop() {
        savePos();
        cancelAnimationFrame(raf);
        removeEventListener("pointermove", onMove, true);
        removeEventListener("pointerdown", onOutside, true);
        removeEventListener("keydown", onKey, true);
        removeEventListener("pagehide", savePos);
        removeEventListener("dblclick", onDbl, true);
        closeMenu();
        box.remove();
        shadow.remove();
        scene.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        });
        renderer.dispose();
      },
    };
  };

  const sizeOf = () => clamp(+rbxGetSettings().petSize || 150, 90, 260);

  const start = async () => {
    if (pet) return true;
    const my = ++session;
    try {
      if (!(await loadThree()) || my !== session) return false;
      const model = await fetchModel();
      if (!model || my !== session || !document.body) return false;
      const B = build(model, sizeOf());
      if (my !== session) {
        B.renderer.dispose();
        return false;
      }
      pet = run(B, my);
      return true;
    } catch (e) {
      console.warn("[RBXstacked] 3D avatar failed to load:", e);
      return false;
    }
  };

  const stop = () => {
    session++;
    pet?.stop();
    pet = null;
  };

  // Boyut degisince yeniden kur
  window.addEventListener("rbxs-settings", () => {
    if (pet && pet.size !== sizeOf() && rbxGetSettings().petAvatar) {
      stop();
      start();
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "rbxs-event") pet?.event(msg);
  });

  return { start, stop, feet: () => pet?.feet() || null, rig };
})();
