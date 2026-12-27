/* ============================================================
   GTA KANPUR — UP-78 OPEN WORLD
   js/main.js · vanilla JS, zero dependencies, all-device ready
   ============================================================ */

/* ════════════════════════════════════════════════════════════
   ⚙️  CONFIG — SIRF YEH SECTION EDIT KAREIN
   ════════════════════════════════════════════════════════════ */
const CONFIG = {
  /* Live browser game entry page */
  gameUrl: "play.html",

  /* Optional YouTube gameplay/trailer link ("" chhodne par toast dikhega) */
  trailerUrl: "",

  /* Navbar status badge version */
  appVersion: "v1.0",
};

/* ── tiny helpers ──────────────────────────────────────────── */
const $  = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const IS_TOUCH = "ontouchstart" in window || navigator.maxTouchPoints > 0;

/* analytics — safe no-op until PostHog key is added in js/analytics.js */
const track = (event, props = {}) => {
  if (window.GTAAnalytics?.capture) window.GTAAnalytics.capture(event, props);
  else if (window.gtaTrack) window.gtaTrack(event, props);
};

/* ============================================================
   TOAST
   ============================================================ */
const toastEl = $("#toast");
let toastTimer;
function toast(msg, ms = 2800) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
}

/* ============================================================
   LIVE STATUS & DEVICE / WEBGL COMPATIBILITY CHECK
   ============================================================ */
function detectWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (c.getContext("webgl2") || c.getContext("webgl") || c.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

const navTimerEl = $("#navTimer");
const compactEl  = $("#cdCompact");
const installBtn = $("#installBtn") || $(".js-install-btn");

const hasWebGL = detectWebGL();
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const deviceRam = typeof navigator.deviceMemory === "number" ? navigator.deviceMemory : null;
const isStandalone =
  window.matchMedia("(display-mode: standalone)").matches ||
  window.matchMedia("(display-mode: fullscreen)").matches ||
  Boolean(window.navigator.standalone);

if (navTimerEl) navTimerEl.textContent = `LIVE · ${CONFIG.appVersion}`;

const recommendedMode = !hasWebGL
  ? "2D Lite Fallback Ready"
  : (isMobile || (deviceRam && deviceRam <= 4))
    ? "3D Smooth Mobile Mode Ready"
    : "3D High Quality Mode Ready";

if (compactEl) {
  const inputLabel = IS_TOUCH ? "Touch HUD" : "Keyboard";
  const ramText = deviceRam ? ` · ~${deviceRam}GB RAM` : "";
  compactEl.textContent = `${inputLabel} · ${recommendedMode}${ramText}`;
}

/* ============================================================
   PLAY, GAMEPLAY TRAILER, PWA INSTALL & SHARE BUTTONS
   ============================================================ */
$$(".js-play-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const placement = btn.closest("#download") ? "download_section" : "hero";
    track("play_game_clicked", {
      placement,
      mode_hint: recommendedMode,
      webgl: hasWebGL,
      touch: IS_TOUCH,
    });
  });
});

$$(".js-trailer-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const trailerUrl = CONFIG.trailerUrl.trim();
    const placement = btn.closest("#media") ? "media_section" : "hero";
    track("trailer_clicked", { has_trailer_url: Boolean(trailerUrl), placement });

    if (trailerUrl) {
      window.open(trailerUrl, "_blank", "noopener,noreferrer");
      return;
    }
    toast(btn.dataset.toast || "🎬 Gameplay video jald add hoga — tab tak Play Live Now dabao!");
  });
});

/* PWA Service Worker registration (http/https only) */
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}

let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredPrompt = e;
});

if (installBtn && isStandalone) {
  installBtn.textContent = "APP INSTALLED — READY TO PLAY";
}

if (installBtn) {
  installBtn.addEventListener("click", async () => {
    track("pwa_install_clicked", { standalone: isStandalone, has_prompt: Boolean(deferredPrompt), ios: isIOS });

    if (isStandalone) {
      toast("✓ GTA Kanpur pehle se aapke home screen par installed hai!");
      return;
    }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => null);
      deferredPrompt = null;
      if (choice?.outcome === "accepted") {
        installBtn.textContent = "APP INSTALLED — READY TO PLAY";
        toast("✓ GTA Kanpur aapke home screen par add ho gaya!");
        track("pwa_install_accepted");
      } else {
        toast("Kabhi bhi browser menu se Install kar sakte hain.");
      }
      return;
    }
    if (isIOS) {
      toast("iPhone/iPad: Safari me Share icon → 'Add to Home Screen' dabaiye.", 4000);
    } else {
      toast("Browser menu (⋮) kholiye → 'Install app' ya 'Add to Home screen' dabaiye.", 3800);
    }
  });
}

/* Share button — Web Share API + clipboard fallback */
const shareBtn = $(".js-share-btn");
if (shareBtn) {
  shareBtn.addEventListener("click", async () => {
    const data = {
      title: "GTA KANPUR — UP-78 Open World",
      text: "Barra 2 se Ganga Barrage tak — realistic GTA Kanpur seedha browser me khelo, bina APK download ke!",
      url: location.href,
    };
    track("share_clicked", { method: navigator.share ? "native" : "clipboard" });
    try {
      if (navigator.share) {
        await navigator.share(data);
        track("share_completed", { method: "native" });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(location.href);
        track("share_completed", { method: "clipboard" });
        toast("🔗 Link copy ho gaya — doston ko share karo!");
      } else {
        toast("Address bar se URL copy karke share karo!");
      }
    } catch (err) {
      if (err?.name !== "AbortError") track("share_failed", { reason: err?.name || "unknown" });
    }
  });
}

/* ============================================================
   PRELOADER (Fast live launch — max ~3s failsafe)
   ============================================================ */
const PL_TIPS = [
  "TIP: GOVIND NAGAR CROSSINGS PAR LEFT LANE PAKDO, UP-112 TEZ CHASE KARTI HAI.",
  "TIP: WANTED STARS HATANE KE LIYE BARRA 2 KE GREEN PAINT GARAGE ME GHUSO.",
  "TIP: PHONE KO LANDSCAPE (SIDEWAYS) KARNE SE SABSE ACCHA ROAD VIEW MILTA HAI.",
  "TIP: LOW-END PHONE YA PURANE LAPTOP PAR 'LOW' YA '2D LITE' MODE SELECT KAREIN.",
  "TIP: SUNSET AUR NIGHT MODE SWITCH KARNE KE LIYE 'T' YA SKY BUTTON DABAYEIN.",
];
const PL_STAGES = [
  "BARRA 2 & YADAV MARKET LOAD HO RAHA HAI…",
  "LEFT-SIDE TRAFFIC AUR UP-78 VEHICLES SET HO RAHE HAIN…",
  "Z SQUARE & MALL ROAD LIGHTS ON HO RAHI HAIN…",
  "GANGA BARRAGE SKYLINE AUR CHASE AI READY…",
  "WELCOME TO UP-78 KANPUR.",
];

(function preloader() {
  const box  = $("#preloader");
  const fill = $("#plBarFill");
  const pct  = $("#plPct");
  const stat = $("#plStatusTxt");
  const tip  = $("#plTip");
  if (!box) {
    document.body.classList.remove("is-preloading");
    bootHero();
    return;
  }

  let p = 0, stage = 0, tipIdx = 0, doneFlag = false;
  const t0 = performance.now();
  if (tip) tip.textContent = PL_TIPS[0];

  const tipTimer = setInterval(() => {
    tipIdx = (tipIdx + 1) % PL_TIPS.length;
    if (tip) tip.textContent = PL_TIPS[tipIdx];
  }, 1450);

  function paint() {
    if (fill) fill.style.width = p + "%";
    if (pct)  pct.textContent  = Math.round(p) + "%";
  }

  function finish() {
    if (doneFlag) return;
    doneFlag = true;
    clearInterval(grow);
    clearInterval(tipTimer);
    if (fill) fill.style.width = "100%";
    if (pct)  pct.textContent  = "100%";
    if (stat) stat.textContent = "WELCOME TO UP-78 KANPUR.";
    setTimeout(() => {
      box.classList.add("done");
      document.body.classList.remove("is-preloading");
      bootHero();
    }, 240);
  }

  const grow = setInterval(() => {
    p = Math.min(p + 10 + Math.random() * 12, 92);
    paint();
    const nextStage = Math.min(Math.floor(p / 22), PL_STAGES.length - 1);
    if (nextStage !== stage && stat) {
      stage = nextStage;
      stat.textContent = PL_STAGES[stage];
    }
  }, 95);

  window.addEventListener("load", () => {
    const wait = Math.max(0, 680 - (performance.now() - t0));
    p = 100;
    paint();
    setTimeout(finish, wait);
  });
  setTimeout(finish, 3000); // Hard fallback so slow mobile data never gets stuck
})();

/* ============================================================
   TEXT SPLITTER (mask-reveal headings + Safari/Chrome gradient fix)
   ============================================================ */
let wordSeed = 0;
function splitWords(root) {
  const walk = (node, inGrad) => {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(part => {
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
          if (!part) return;
          const w = document.createElement("span");
          w.className = "word";
          w.style.setProperty("--wi", wordSeed++);
          const i = document.createElement("i");
          i.textContent = part;
          if (inGrad) i.className = "grad-text";
          w.appendChild(i);
          frag.appendChild(w);
        });
        node.replaceChild(frag, ch);
      } else if (ch.nodeType === 1 && ch.tagName !== "BR") {
        const childGrad = inGrad || ch.classList.contains("grad-text");
        if (ch.classList.contains("grad-text")) ch.classList.remove("grad-text");
        walk(ch, childGrad);
      }
    });
  };
  walk(root, root.classList.contains("grad-text"));
}
$$("[data-split]").forEach(splitWords);

/* ============================================================
   SCROLL REVEALS (also fixes non-hero [data-split] headings)
   ============================================================ */
function revealElement(el) {
  el.classList.add("rv-in");
  if (el.matches(".stat")) runCounter(el);
  if (el.matches(".lg-card")) {
    $$(".bar b", el).forEach(b => { b.style.width = (b.dataset.bar || 0) + "%"; });
  }
}

const io = "IntersectionObserver" in window
  ? new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        revealElement(e.target);
        io.unobserve(e.target);
      });
    }, { threshold: 0.14, rootMargin: "0px 0px -5% 0px" })
  : null;

function observeReveals() {
  $$("[data-reveal], [data-split]").forEach(el => {
    if (el.closest(".hero")) return;
    if (el.classList.contains("rv-in")) return;
    if (!io) { revealElement(el); return; }

    const sibs = el.parentElement
      ? $$("[data-reveal]", el.parentElement).indexOf(el)
      : 0;
    if (sibs > 0) el.style.setProperty("--rd", (Math.min(sibs, 6) * 85) + "ms");
    io.observe(el);
  });
}

function runCounter(statEl) {
  const num = statEl.querySelector("[data-count]");
  if (!num || num.dataset.done) return;
  num.dataset.done = "1";
  const target = parseInt(num.dataset.count, 10) || 0;
  const pre  = num.dataset.prefix || "";
  const suf  = num.dataset.suffix || "";
  const padL = parseInt(num.dataset.pad || "0", 10);
  if (target === 0) {
    num.textContent = pre + (padL ? "0".padStart(padL, "0") : "0") + suf;
    return;
  }
  const dur = 1350, t0 = performance.now();
  (function frame(t) {
    const k = Math.min((t - t0) / dur, 1);
    const eased = 1 - Math.pow(1 - k, 3);
    let v = String(Math.round(target * eased));
    if (padL) v = v.padStart(padL, "0");
    num.textContent = pre + v + suf;
    if (k < 1) requestAnimationFrame(frame);
  })(t0);
}

/* ============================================================
   NAV — solid on scroll, hide on scroll-down, anchors, burger
   ============================================================ */
const nav = $("#siteNav");
const burger = $("#burger");
let lastY = scrollY, navTick = false;

function navOnScroll() {
  const y = scrollY;
  if (!navTick) {
    navTick = true;
    requestAnimationFrame(() => {
      navTick = false;
      if (nav) {
        nav.classList.toggle("nav-solid", y > 30);
        const goingDown = y > lastY + 6 && y > 420;
        const goingUp   = y < lastY - 6;
        if (goingDown && !document.body.classList.contains("menu-open"))
          nav.classList.add("nav-hidden");
        else if (goingUp) nav.classList.remove("nav-hidden");
      }
      lastY = y;
    });
  }
}
addEventListener("scroll", navOnScroll, { passive: true });

if (burger) {
  burger.addEventListener("click", () => {
    const open = document.body.classList.toggle("menu-open");
    burger.setAttribute("aria-expanded", String(open));
  });
}
$$(".mmenu-links a").forEach(a => a.addEventListener("click", () => {
  document.body.classList.remove("menu-open");
  if (burger) burger.setAttribute("aria-expanded", "false");
}));

/* smooth anchor jumps */
$$(".js-anchor").forEach(a => {
  a.addEventListener("click", ev => {
    const sel = a.dataset.target;
    if (!sel) return;
    ev.preventDefault();
    const t = $(sel);
    track("nav_clicked", { target: sel, label: a.textContent.trim() });
    if (t) t.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
  });
});

/* active-section highlighting (#kanpur updated from #bhauti) */
const seenSections = new Set();
if ("IntersectionObserver" in window) {
  const secObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const id = "#" + e.target.id;
    $$(".nav-links a").forEach(a => a.classList.toggle("active", a.dataset.target === id));
    if (!seenSections.has(e.target.id)) {
      seenSections.add(e.target.id);
      track("section_viewed", { section: e.target.id });
    }
  }), { rootMargin: "-42% 0px -52% 0px" });

  ["game", "kanpur", "legends", "media", "download", "faq"].forEach(id => {
    const s = document.getElementById(id);
    if (s) secObs.observe(s);
  });
}

/* ============================================================
   MARQUEE — duplicate content for seamless infinite loop
   ============================================================ */
(function marquee() {
  const tr = $("#marqueeTrack");
  if (!tr || !tr.firstElementChild) return;
  tr.appendChild(tr.firstElementChild.cloneNode(true));
})();

/* ============================================================
   PARALLAX (lightweight rAF — skips glow math on touch phones)
   ============================================================ */
const pxTargets = $$("[data-parallax]");
const heroBg = $("[data-hero-bg]");
const glow = IS_TOUCH ? null : $("#heroGlow");
const prog = document.querySelector(".scroll-progress i");
let mouseX = innerWidth / 2, mouseY = innerHeight / 2, gx = mouseX, gy = mouseY;

if (glow && !REDUCED) {
  addEventListener("pointermove", e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });
} else if ($("#heroGlow") && IS_TOUCH) {
  $("#heroGlow").style.display = "none";
}

function raf() {
  const vh = innerHeight;

  if (!REDUCED) {
    pxTargets.forEach(m => {
      const r = m.getBoundingClientRect();
      if (r.bottom < -100 || r.top > vh + 100) return;
      const pct = (r.top + r.height / 2 - vh / 2) / vh;
      m.style.setProperty("--py", (pct * -6).toFixed(2));
    });

    if (heroBg) {
      const y = Math.min(scrollY, vh);
      heroBg.style.transform = `translateY(${(y * 0.16).toFixed(1)}px) scale(1.02)`;
    }

    if (glow) {
      gx += (mouseX - gx) * 0.08;
      gy += (mouseY - gy) * 0.08;
      glow.style.transform = `translate(${gx.toFixed(1)}px, ${gy.toFixed(1)}px)`;
    }
  }

  if (prog) {
    const max = document.documentElement.scrollHeight - innerHeight;
    prog.style.transform = `scaleX(${max > 0 ? Math.min(1, scrollY / max).toFixed(4) : 0})`;
  }

  requestAnimationFrame(raf);
}
requestAnimationFrame(raf);

/* ============================================================
   SCREENSHOT LIGHTBOX (Keyboard + Mobile Swipe Support)
   ============================================================ */
(function lightboxInit() {
  const shots = $$(".shot");
  const data = shots.map(sh => {
    const im = sh.querySelector("img");
    return im ? {
      el: sh,
      src: im.getAttribute("src"),
      cap: (sh.querySelector("figcaption")?.textContent || "").trim(),
    } : null;
  }).filter(Boolean);
  if (!data.length) return;

  const lb = document.createElement("div");
  lb.id = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-label", "Screenshot viewer");
  lb.innerHTML =
    '<figure class="lb-figure">' +
      '<img id="lbImg" alt="GTA KANPUR screenshot" />' +
      '<figcaption class="lb-cap" id="lbCap"></figcaption>' +
      '<button type="button" class="lb-btn lb-close" aria-label="Close">&#215;</button>' +
      '<button type="button" class="lb-btn lb-prev"  aria-label="Previous">&#8249;</button>' +
      '<button type="button" class="lb-btn lb-next"  aria-label="Next">&#8250;</button>' +
    '</figure>';
  document.body.appendChild(lb);

  const img = $("#lbImg", lb), cap = $("#lbCap", lb);
  let idx = 0, lastFocus = null, touchStartX = 0;

  function render() {
    const it = data[idx];
    img.src = it.src;
    img.alt = it.cap || "GTA KANPUR capture";
    cap.textContent = it.cap;
    [idx + 1, idx - 1].forEach(n => {
      const nxt = data[((n % data.length) + data.length) % data.length];
      if (nxt) { const pre = new Image(); pre.src = nxt.src; }
    });
  }
  function open() {
    lastFocus = document.activeElement;
    lb.classList.add("open");
    document.body.style.overflow = "hidden";
    render();
  }
  function close() {
    lb.classList.remove("open");
    document.body.style.overflow = "";
    lastFocus?.focus?.();
  }
  function step(d) {
    idx = (idx + d + data.length) % data.length;
    render();
  }

  data.forEach((it, i) => it.el.addEventListener("click", () => {
    idx = i;
    track("screenshot_opened", { index: i + 1, caption: it.cap });
    open();
  }));
  $(".lb-close", lb).addEventListener("click", close);
  $(".lb-prev",  lb).addEventListener("click", () => step(-1));
  $(".lb-next",  lb).addEventListener("click", () => step(1));
  lb.addEventListener("click", e => {
    if (e.target === lb || e.target === img.parentElement) close();
  });
  lb.addEventListener("touchstart", e => {
    touchStartX = e.changedTouches[0]?.clientX || 0;
  }, { passive: true });
  lb.addEventListener("touchend", e => {
    const dx = (e.changedTouches[0]?.clientX || 0) - touchStartX;
    if (Math.abs(dx) > 48) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  addEventListener("keydown", e => {
    if (!lb.classList.contains("open")) return;
    if (e.key === "Escape") close();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  });
})();

/* ============================================================
   FAQ — track opened items
   ============================================================ */
$$(".faq-item").forEach(item => {
  item.addEventListener("toggle", () => {
    if (!item.open) return;
    track("faq_opened", {
      question: (item.querySelector("summary")?.textContent || "").trim(),
    });
  });
});

/* ============================================================
   BOOT — trigger hero reveals once preloader clears
   ============================================================ */
function bootHero() {
  const heroSeq = $$(".hero [data-reveal], .hero [data-split]");
  heroSeq.forEach((el, i) => el.style.setProperty("--rd", (i * 95) + "ms"));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => heroSeq.forEach(el => el.classList.add("rv-in")))
  );
  observeReveals();
}

/* Wire non-hero reveals immediately */
observeReveals();

track("site_loaded", {
  launch_phase: "live",
  webgl: hasWebGL,
  touch: IS_TOUCH,
  standalone: isStandalone,
});
