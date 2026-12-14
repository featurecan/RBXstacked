// Sayfanin altinda dolasan evcil hayvanlar: kendi avatarin, piksel kedi, ugur bocegi. Tiklayinca ziplar.
(() => {
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KINDS = {
    cat: {
      key: "petCat",
      w: 84,
      speed: 0.055, // px/ms
      frames: RBX_PET_SPRITES.cat,
    },
    bug: {
      key: "petBug",
      w: 44,
      speed: 0.02,
      frames: RBX_PET_SPRITES.bug,
    },
    avatar: { key: "petAvatar", w: 96, speed: 0.04, frames: null },
  };

  const pets = new Map(); // kind -> durum
  let raf = 0;
  let last = 0;

  const spawn = (kind, src) => {
    const k = KINDS[kind];
    const el = document.createElement("img");
    el.id = "rbxs-pet-" + kind;
    el.src = src;
    el.draggable = false;
    el.title = rbxT("Click to make it jump");
    el.style.cssText = `position:fixed;left:0;bottom:0;width:${k.w}px;z-index:99990;cursor:pointer;image-rendering:pixelated;user-select:none;will-change:transform`;
    document.body.append(el);
    const p = { el, k, x: Math.random() * Math.max(0, innerWidth - k.w), dir: Math.random() < 0.5 ? 1 : -1, rest: 0, jump: 0, tick: 0, frame: 0 };
    el.onclick = () => p.jump || (p.jump = 0.001);
    pets.set(kind, p);
  };

  const step = (now) => {
    const dt = Math.min(50, now - (last || now));
    last = now;
    for (const p of pets.values()) {
      if (!p || p.three) continue; // yukleniyor / 3D kendi dongusunde
      const { k } = p;
      // kedi yerdeki avatarin pesinden gider, yanina gelince oturur
      const av = k === KINDS.cat && rbxAvatar3D.feet();
      if (av?.ground) {
        const dx = av.x - (p.x + k.w / 2);
        if (Math.abs(dx) > 150) {
          p.dir = Math.sign(dx);
          p.rest = 0;
        } else if (Math.abs(dx) < 90 && p.rest <= 0) p.rest = 1200;
      }
      if (calm()) p.rest = Math.max(p.rest, 500); // "hareketi azalt" acik: yerinde durur
      if (p.rest > 0) p.rest -= dt;
      else {
        p.x += p.dir * k.speed * dt;
        const max = innerWidth - k.w;
        if (p.x < 0 || p.x > max) {
          p.dir *= -1;
          p.x = Math.max(0, Math.min(p.x, max));
        }
        if (Math.random() < dt / 9000) p.rest = 1500 + Math.random() * 4000; // ara sira durup dinlen
        if (Math.random() < dt / 15000) p.dir *= -1;
        p.tick += dt;
        if (k.frames && p.tick > 180) {
          p.tick = 0;
          p.frame ^= 1;
          p.el.src = k.frames[p.frame];
        }
      }
      let y = 0;
      if (p.jump) {
        p.jump += dt / 600;
        y = Math.sin(Math.min(p.jump, 1) * Math.PI) * 70;
        if (p.jump >= 1) p.jump = 0;
      } else if (!k.frames && p.rest <= 0) {
        y = Math.abs(Math.sin(now / 140)) * 5; // avatar yururken hafif sekme
      }
      // cizimler saga bakiyor; sola giderken aynala
      p.el.style.transform = `translate(${p.x}px,${-y}px) scaleX(${p.dir})`;
    }
    raf = pets.size ? requestAnimationFrame(step) : 0;
  };

  const sync = async () => {
    if (!document.body) return;
    const s = rbxGetSettings();
    for (const [kind, k] of Object.entries(KINDS)) {
      const want = !!s[k.key];
      if (!want && pets.get(kind)) {
        const p = pets.get(kind);
        if (p.three) rbxAvatar3D.stop();
        else p.el.remove();
        pets.delete(kind);
      }
      if (want && !pets.has(kind)) {
        if (k.frames) spawn(kind, k.frames[0]);
        else {
          pets.set(kind, null); // yukleniyor, iki kere ekleme
          if (await rbxAvatar3D.start()) {
            if (rbxGetSettings()[k.key]) pets.set(kind, { three: true });
            else {
              rbxAvatar3D.stop();
              pets.delete(kind);
            }
            continue;
          }
          // 3D olmadi: duz resim
          const me = await rbxMyId();
          const url = me && (await rbxThumbs("Avatar", [me], "150x150")).get(me);
          pets.delete(kind);
          if (url && rbxGetSettings()[k.key]) spawn(kind, url);
        }
      }
    }
    if (pets.size && !raf) {
      last = 0;
      raf = requestAnimationFrame(step);
    }
  };

  // Avatar kediyi sevince: kedi ziplar, kalp cikar
  globalThis.rbxCat = {
    pos: () => {
      const p = pets.get("cat");
      return p ? p.x + p.k.w / 2 : null;
    },
    petted: () => {
      const p = pets.get("cat");
      if (!p) return;
      p.jump ||= 0.001;
      const h = document.createElement("span");
      h.className = "rbxs-heart";
      h.textContent = "♥";
      h.style.left = p.x + p.k.w / 2 - 6 + "px";
      h.style.bottom = "50px";
      document.body.append(h);
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          h.style.transform = "translateY(-50px)";
          h.style.opacity = "0";
        })
      );
      setTimeout(() => h.remove(), 1000);
    },
  };

  window.addEventListener("rbxs-settings", sync);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync);
  else sync();
})();
