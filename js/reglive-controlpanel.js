/* Registry values wired to real behaviour: controlpanel. See Registry.bind in js/regedit.js.
   HKCU\Control Panel (Desktop, Colors, Cursors, Mouse, Keyboard, Accessibility, Sound, International,
   Personalization), the two ColorPrevalence values, EnableAeroPeek and Keyboard Layout\Preload.
   Values that already have a setting in Windows 12 read and write that setting. The others switch on
   a small effect built here: a class or CSS variable with a style rule, or an event hook. */
(function () {
  "use strict";
  if (!window.Registry || !Registry.bind) return;

  const S = () => State.data;
  const save = () => { try { State.save(); } catch (_) {} };
  const root = document.documentElement;
  const CP = "HKEY_CURRENT_USER\\Control Panel\\";
  const ERR = (n) => "Cannot edit " + (n || "(Default)") + ": Error writing the value's new contents.";
  // People type numbers into string values and strings into DWORDs: read both, decimal or 0x hex.
  function num(v) {
    if (typeof v === "number") return isFinite(v) ? Math.trunc(v) : null;
    const s = String(v == null ? "" : v).trim();
    if (/^-?\d+$/.test(s)) return parseInt(s, 10);
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    return null;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const AX = () => (window.A11y && A11y.get && A11y.set ? A11y : null);
  function axGet(key) { const a = AX(); if (!a) return undefined; try { return a.get(key); } catch (_) { return undefined; } }
  function axSet(key, val) { const a = AX(); if (!a) return false; try { a.set(key, val, { now: true }); return true; } catch (_) { return false; } }

  // ---------------- style rules for the effects built here ----------------
  let styleEl = null;
  function css() {
    if (styleEl && styleEl.isConnected) return;
    styleEl = document.createElement("style"); styleEl.id = "rl-controlpanel-style";
    styleEl.textContent = [
      // window frame: border width and title bar height
      "body.rl-border .win:not(.maximized) { border-width: var(--rl-border) !important; }",
      "body.rl-caption .win:not(.eg-win):not(.tx-win) > .win-titlebar { height: var(--rl-caption) !important; min-height: var(--rl-caption) !important; }",
      "body.rl-caption .win:not(.eg-win):not(.tx-win) > .win-titlebar .win-controls button { height: var(--rl-caption) !important; }",
      // classic colours: they apply inside windows only, so the taskbar, Start and menus keep the theme's look
      "body.rl-c-window .win { --window-bg: var(--rl-window); }",
      "body.rl-c-text .win { --text: var(--rl-wintext); }",
      "body.rl-c-gray .win { --text-dim: var(--rl-graytext); }",
      "body.rl-c-face .win { --bg-elev: var(--rl-face); }",
      // classic button face on the standard push buttons
      "body.rl-btnface .win :is(.w12s-btn:not(.w12s-btn-accent):not(.w12s-btn-danger), .st-btn:not(.st-btn-def), .fx-btn, button.tm-end) { background: var(--rl-face) !important; }",
      // accent colour on the taskbar and Start
      "body.rl-accent-bar .taskbar { --taskbar: color-mix(in srgb, var(--accent) 86%, transparent); --border: color-mix(in srgb, var(--accent) 70%, #000); }",
      // (the search box keeps its own light look, so only the other parts get the readable text colour)
      "body.rl-accent-bar .taskbar :is(.tb-widgets, .tb-copilot, .tb-apps), body.rl-accent-bar .taskbar:not(.tb-float) .tb-tray { --text: var(--rl-on-accent, #fff); --text-dim: var(--rl-on-accent, #fff); color: var(--rl-on-accent, #fff); }",
      "body.rl-accent-bar .start-menu { background: linear-gradient(140deg, color-mix(in srgb, var(--accent) 78%, #fff), var(--accent) 55%, color-mix(in srgb, var(--accent) 78%, #000)) !important; color: var(--rl-on-accent, #fff) !important; }",
      // accent colour on title bars and window borders
      "body.rl-accent-title .win:not(.eg-win):not(.tx-win) > .win-titlebar { background: var(--accent) !important; color: var(--rl-on-accent, #fff) !important; }",
      "body.rl-accent-title .win:not(.eg-win):not(.tx-win) > .win-titlebar .win-controls button:not(:disabled) { color: var(--rl-on-accent, #fff) !important; }",
      "body.rl-accent-title .win:not(.eg-win):not(.tx-win):not(.maximized) { border-color: var(--accent) !important; }",
      // font smoothing off (browsers only honour this on Apple devices)
      "html.rl-nosmooth, html.rl-nosmooth * { -webkit-font-smoothing: none !important; }",
      // text cursor drawn by Windows 12 so its blink rate can change
      ".rl-caretbar { position: fixed; z-index: 2147482951; pointer-events: none; display: none; width: 1px; animation: rl-blink var(--rl-blink, 1060ms) steps(1) infinite; }",
      "@keyframes rl-blink { 50% { opacity: 0; } }",
      // (the blink rate also holds while "animation effects" are off, like the real text cursor)
      "html.rl-caret .rl-caretbar, html.rl-caret .ax-caretbar { animation-duration: var(--rl-blink, 1060ms) !important; animation-iteration-count: infinite !important; }",
      "html.rl-caret-solid .rl-caretbar, html.rl-caret-solid .ax-caretbar { animation: none !important; }",
      'html.rl-caret-drawn :is(input, textarea, [contenteditable=""], [contenteditable="true"]):focus { caret-color: transparent !important; }',
    ].join("\n");
    document.head.appendChild(styleEl);
  }
  function bodyClass(name, on) { css(); if (document.body) document.body.classList.toggle(name, !!on); }
  function bodyVar(name, val) { if (!document.body) return; if (val == null) document.body.style.removeProperty(name); else document.body.style.setProperty(name, val); }

  // =====================================================================
  //  Desktop: wallpaper fit (the real "Choose a fit" setting of Personalization > Background)
  // =====================================================================
  function bg() {
    const a = S().appData || (S().appData = {}), p = a.pz || (a.pz = {});
    const b = p.bg || (p.bg = { mode: "picture", fit: "fill" });
    if (!b.slideshow) b.slideshow = { source: "pack", images: [], folder: ["Pictures"], interval: 30, shuffle: false, idx: 0, last: 0 };
    return b;
  }
  const STYLE_OF = { fill: "10", fit: "6", stretch: "2", tile: "0", center: "0", span: "22" };
  function setFit(f) {
    const b = bg(); if (b.fit === f) return;
    b.fit = f; save();
    try { if (window.WM && WM.applyWallpaper) WM.applyWallpaper(); } catch (_) {}
  }
  Registry.bind(CP + "Desktop", "WallpaperStyle", { type: "REG_SZ", boot: false,
    get: () => STYLE_OF[bg().fit || "fill"] || "10",
    set(data) {
      if (data == null) { setFit("fill"); return; }
      const n = num(data), cur = bg().fit || "fill";
      const f = n === 10 ? "fill" : n === 6 ? "fit" : n === 2 ? "stretch" : n === 22 ? "span" : n === 0 ? (cur === "tile" ? "tile" : "center") : null;
      if (!f) return "WallpaperStyle must be 0 (Center or Tile), 2 (Stretch), 6 (Fit), 10 (Fill) or 22 (Span).";
      setFit(f);
    } });
  Registry.bind(CP + "Desktop", "TileWallpaper", { type: "REG_SZ", boot: false,
    get: () => (bg().fit === "tile" ? "1" : "0"),
    set(data) {
      const n = data == null ? 0 : num(data);
      if (n !== 0 && n !== 1) return "TileWallpaper must be 0 or 1.";
      if (n === 1) setFit("tile"); else if (bg().fit === "tile") setFit("center");
    } });

  // =====================================================================
  //  Desktop Slideshow: how often the picture changes, and shuffle
  // =====================================================================
  const SLIDE = CP + "Personalization\\Desktop Slideshow";
  Registry.bind(SLIDE, "Interval", { type: "REG_DWORD", boot: false,
    get: () => Math.round((bg().slideshow.interval || 30) * 60000),
    set(data) {
      const n = data == null ? 1800000 : num(data);
      if (n == null || n < 10000 || n > 86400000) return "Interval must be from 10000 (10 seconds) to 86400000 (1 day), in milliseconds.";
      const ss = bg().slideshow; ss.interval = n / 60000; ss.last = Date.now(); save();
    } });
  Registry.bind(SLIDE, "Shuffle", { type: "REG_DWORD", def: 0, boot: false,
    get: () => (bg().slideshow.shuffle ? 1 : 0),
    set(data) { const n = data == null ? 0 : num(data); if (n == null) return ERR("Shuffle"); bg().slideshow.shuffle = !!n; save(); } });

  // =====================================================================
  //  Desktop: MenuShowDelay. Submenus of the desktop and File Explorer menus wait this long.
  // =====================================================================
  let menuDelay = null, menuHooked = false;
  function hookMenus() {
    if (menuHooked) return; menuHooked = true;
    const later = (t, fn) => {
      clearTimeout(t.__rlMenuT); t.__rlMenuFn = fn;
      t.__rlMenuT = setTimeout(() => { t.__rlMenuFn = null; try { if (t.isConnected && t.matches(":hover")) fn(); } catch (_) {} }, menuDelay);
    };
    document.addEventListener("mouseenter", (e) => {
      if (menuDelay == null) return;
      const t = e.target; if (!t || t.nodeType !== 1 || !t.classList.contains("has-sub") || typeof t.onmouseenter !== "function" || !t.closest(".desk-ctx")) return;
      e.stopImmediatePropagation();
      const open = t.onmouseenter; later(t, () => open.call(t, e));
    }, true);
    document.addEventListener("pointerenter", (e) => {
      if (menuDelay == null || e.pointerType !== "mouse") return;
      const t = e.target; if (!t || t.nodeType !== 1 || !t.classList.contains("fx-has-sub")) return;
      e.stopImmediatePropagation();
      later(t, () => { if (!t.classList.contains("open")) t.click(); });
    }, true);
    // A click on a desktop menu item that is still waiting opens its submenu at once, like Windows.
    document.addEventListener("click", (e) => {
      const t = e.target && e.target.closest ? e.target.closest(".desk-ctx .has-sub") : null;
      if (!t || !t.__rlMenuFn) return;
      const fn = t.__rlMenuFn; t.__rlMenuFn = null; clearTimeout(t.__rlMenuT);
      try { fn(); } catch (_) {}
    }, true);
  }
  Registry.bind(CP + "Desktop", "MenuShowDelay", { type: "REG_SZ",
    set(data) {
      const n = data == null ? 400 : num(data);
      if (n == null || n < 0 || n > 4000) return "MenuShowDelay must be a number from 0 to 4000 (milliseconds).";
      menuDelay = n === 400 ? null : n;   // 400 is the default: menus behave as they always did
      if (menuDelay != null) hookMenus();
    } });

  // =====================================================================
  //  Desktop: FontSmoothing
  // =====================================================================
  // Only browsers on Apple devices can switch text smoothing off. On every other device the value
  // would change nothing, so there it stays a plain value and is not linked.
  let canSmooth = false;
  try { canSmooth = !!(window.A11y && A11y.isApple) && !!(window.CSS && CSS.supports && CSS.supports("-webkit-font-smoothing", "none")); } catch (_) {}
  if (canSmooth) Registry.bind(CP + "Desktop", "FontSmoothing", { type: "REG_SZ",
    set(data) {
      const n = data == null ? 2 : num(data);
      if (n !== 0 && n !== 1 && n !== 2) return "FontSmoothing must be 0 (off), 1 (standard) or 2 (ClearType).";
      css(); root.classList.toggle("rl-nosmooth", n === 0);
    } });

  // =====================================================================
  //  Desktop: CursorBlinkRate (and CaretWidth). The text cursor of a web page always blinks at
  //  the browser's own rate, so for any other rate Windows 12 hides it and draws its own.
  // =====================================================================
  let blink = null, caretBar = null, caretRaf = 0, caretIv = 0, caretHooked = false;
  function hideCaret() { if (caretBar) caretBar.style.display = "none"; root.classList.remove("rl-caret-drawn"); }
  function paintCaret() {
    caretRaf = 0;
    if (blink == null) { hideCaret(); return; }
    const ax = AX();
    // The thick text cursor of Accessibility is already a drawn one: only its blink rate changes.
    if (!ax || !ax.caretRect || (axGet("caret.thick") || 1) > 1) { hideCaret(); return; }
    let r = null;
    try {
      const a = document.activeElement;
      const field = a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && /^(text|search|url|tel|password|email|number|)$/i.test(a.type || "")));
      let collapsed = true;
      if (field) { try { collapsed = a.selectionStart == null || a.selectionStart === a.selectionEnd; } catch (_) {} }
      else { const s = document.getSelection(); collapsed = !s || s.isCollapsed; }
      if (a && (field || a.isContentEditable) && collapsed && !a.closest("#ax-layer")) r = ax.caretRect(a);
    } catch (_) { r = null; }
    if (!r) { hideCaret(); return; }
    if (!caretBar || !caretBar.isConnected) { caretBar = document.createElement("div"); caretBar.className = "rl-caretbar"; caretBar.setAttribute("aria-hidden", "true"); (ax.layer ? ax.layer() : root).appendChild(caretBar); }
    const st = caretBar.style, w = Math.max(1, Math.round(r.scale || 1));
    const moved = st.left !== r.left + "px" || st.top !== r.top + "px" || st.display !== "block";
    st.left = r.left + "px"; st.top = r.top + "px"; st.width = w + "px"; st.height = r.height + "px"; st.background = r.color || "#000"; st.display = "block";
    if (moved) { st.animation = "none"; void caretBar.offsetWidth; st.animation = ""; }   // show it solid right after it moves
    root.classList.add("rl-caret-drawn");
  }
  const scheduleCaret = () => { if (blink != null && !caretRaf) caretRaf = requestAnimationFrame(paintCaret); };
  function setBlink(ms) {
    css();
    blink = ms;
    root.classList.toggle("rl-caret", ms != null);
    root.classList.toggle("rl-caret-solid", ms === -1);
    if (ms != null && ms > 0) root.style.setProperty("--rl-blink", (ms * 2) + "ms"); else root.style.removeProperty("--rl-blink");
    if (ms == null) { clearInterval(caretIv); caretIv = 0; hideCaret(); return; }
    if (!caretHooked) {
      caretHooked = true;
      document.addEventListener("selectionchange", scheduleCaret);
      ["input", "keyup", "focusin", "focusout", "scroll", "resize", "pointerup"].forEach((t) => window.addEventListener(t, scheduleCaret, { capture: true, passive: true }));
    }
    if (!caretIv) caretIv = setInterval(scheduleCaret, 300);   // follows a window that is being moved
    scheduleCaret();
  }
  Registry.bind(CP + "Desktop", "CursorBlinkRate", { type: "REG_SZ",
    set(data) {
      let n = data == null ? 530 : num(data);
      if (n === 4294967295) n = -1;
      if (n == null || (n !== -1 && (n < 100 || n > 5000))) return "CursorBlinkRate must be a number of milliseconds from 100 to 5000, or -1 to stop the cursor from blinking.";
      setBlink(n === 530 ? null : n);
    } });
  Registry.bind(CP + "Desktop", "CaretWidth", { type: "REG_DWORD", def: 1, boot: false,
    get: () => { const v = axGet("caret.thick"); return v == null ? null : v; },
    set(data) {
      const n = data == null ? 1 : num(data);
      if (n == null || n < 1 || n > 20) return "CaretWidth must be from 1 to 20 (pixels).";
      if (!axSet("caret.thick", n)) return ERR("CaretWidth");
    } });

  // =====================================================================
  //  Desktop\WindowMetrics: border width, title bar height, minimise/maximise animation
  // =====================================================================
  const METRICS = CP + "Desktop\\WindowMetrics";
  Registry.bind(METRICS, "BorderWidth", { type: "REG_SZ",
    set(data) {
      const n = data == null ? -15 : num(data);
      if (n == null || n < -750 || n > 50) return "BorderWidth must be from 0 to -750 (-15 for each pixel).";
      const px = n < 0 ? Math.round(-n / 15) : n;
      bodyVar("--rl-border", px === 1 ? null : px + "px"); bodyClass("rl-border", px !== 1);
    } });
  Registry.bind(METRICS, "CaptionHeight", { type: "REG_SZ",
    set(data) {
      const n = data == null ? -330 : num(data);
      if (n == null || n > -120 || n < -1500) return "CaptionHeight must be from -120 to -1500 (-15 for each pixel).";
      const px = Math.round(-n / 15);                       // 22 is the default caption
      bodyVar("--rl-caption", px === 22 ? null : clamp(36 + (px - 22), 22, 114) + "px"); bodyClass("rl-caption", px !== 22);
    } });
  const fx = () => (window.SysTools && SysTools.fx ? SysTools.fx() : null);
  Registry.bind(METRICS, "MinAnimate", { type: "REG_SZ", def: "1", boot: false,
    get: () => { const f = fx(); return f ? (f.anim ? "1" : "0") : null; },
    set(data) {
      const n = data == null ? 1 : num(data), f = fx();
      if ((n !== 0 && n !== 1) || !f) return "MinAnimate must be 0 or 1.";
      f.anim = !!n; save(); try { if (window.applyUiFx) applyUiFx(); } catch (_) {}
    } });

  // =====================================================================
  //  Colors: the classic colours, applied only while they differ from the default
  // =====================================================================
  function rgb(v) {
    const p = String(v == null ? "" : v).trim().split(/[\s,]+/).map((x) => (/^\d+$/.test(x) ? parseInt(x, 10) : NaN));
    return p.length === 3 && p.every((x) => x >= 0 && x <= 255) ? p : null;
  }
  // The colours a person chose ([r, g, b]); null = not changed, the theme decides.
  const mine = { Window: null, WindowText: null, GrayText: null, ButtonFace: null };
  const COLVAR = { Window: ["--rl-window", "rl-c-window"], WindowText: ["--rl-wintext", "rl-c-text"], GrayText: ["--rl-graytext", "rl-c-gray"], ButtonFace: ["--rl-face", "rl-c-face"] };
  let colCtx = null, colMo = null, colTheme = "";
  // Any CSS colour as [r, g, b], or null.
  function toRgb(v) {
    try {
      v = String(v || "").trim(); if (!v) return null;
      colCtx = colCtx || document.createElement("canvas").getContext("2d");
      colCtx.fillStyle = "#010203"; colCtx.fillStyle = v;
      const out = String(colCtx.fillStyle);
      if (out === "#010203" && !/^#010203$|^rgb\(\s*1,\s*2,\s*3\s*\)$/i.test(v)) return null;
      let m = /^#([0-9a-f]{6})$/i.exec(out);
      if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
      m = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/.exec(out);
      return m ? [+m[1], +m[2], +m[3]] : null;
    } catch (_) { return null; }
  }
  function lumOf(c) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
  function ratio(a, b) { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // A little lighter or darker than c: the colour of bars next to a window background.
  function shade(c) { const to = lumOf(c) > 0.4 ? 0 : 255; return c.map((v) => Math.round(v + (to - v) * 0.1)); }
  // The colours of the current theme (the overrides sit on the windows, so the body still has the theme's own).
  function themeColours() {
    const cs = getComputedStyle(document.body);
    return { W: toRgb(cs.getPropertyValue("--window-bg")) || [249, 249, 249], B: toRgb(cs.getPropertyValue("--bg-elev")) || [255, 255, 255], T: toRgb(cs.getPropertyValue("--text")) || [27, 27, 27] };
  }
  // Text must stay readable in every window, or there would be no way to change the colours back.
  // Colours the person did not set give way: the text turns black, white or grey, or (when the
  // person chose the text colour) the window and its bars turn dark or light.
  function solveColours() {
    const th = themeColours(), auto = { Window: null, WindowText: null, ButtonFace: null };
    let W = mine.Window || th.W, B = mine.ButtonFace || th.B, T = mine.WindowText || th.T;
    const worst = (t) => Math.min(ratio(t, W), ratio(t, B));
    if (!mine.WindowText) {
      if (worst(T) < 2.2) auto.WindowText = [[0, 0, 0], [255, 255, 255], [128, 128, 128]].reduce((best, c) => (worst(c) > worst(best) ? c : best));
    } else {
      if (!mine.Window && ratio(T, W) < 2.2) W = auto.Window = mine.ButtonFace && ratio(T, B) >= 2.2 ? shade(B) : (lumOf(T) > 0.4 ? [32, 32, 32] : [249, 249, 249]);
      if (!mine.ButtonFace && ratio(T, B) < 2.2) auto.ButtonFace = shade(W);
    }
    return auto;
  }
  function paintColours() {
    if (!document.body) return;
    const any = !!(mine.Window || mine.WindowText || mine.GrayText || mine.ButtonFace);
    const auto = any ? solveColours() : {};
    Object.keys(COLVAR).forEach((k) => {
      const c = mine[k] || auto[k] || null;
      bodyVar(COLVAR[k][0], c ? "rgb(" + c.join(", ") + ")" : null); bodyClass(COLVAR[k][1], !!c);
    });
    bodyClass("rl-btnface", !!mine.ButtonFace);
    // A theme change (light, dark) moves the colours the person did not set: work the text colour out again.
    colTheme = JSON.stringify(themeColours());
    if (any && !colMo) { try { colMo = new MutationObserver(() => { if (JSON.stringify(themeColours()) !== colTheme) paintColours(); }); colMo.observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (_) {} }
    if (!any && colMo) { colMo.disconnect(); colMo = null; }
  }
  function colour(name, def) {
    Registry.bind(CP + "Colors", name, { type: "REG_SZ",
      set(data, info) {
        const p = data == null ? rgb(def) : rgb(data);
        if (!p) return name + " must be three numbers 0-255, like \"" + def + "\".";
        const before = mine[name];
        mine[name] = p.join(" ") === def ? null : p;
        // Text and background both chosen by the person, and (nearly) the same colour: refuse.
        const clash = mine.WindowText && ((mine.Window && ratio(mine.WindowText, mine.Window) < 1.5) || (mine.ButtonFace && ratio(mine.WindowText, mine.ButtonFace) < 1.5));
        if (clash && mine[name] && !(info && info.boot)) {
          mine[name] = before;
          return "Cannot edit " + name + ": text in windows could not be read, because WindowText would be almost the same colour as " + (name === "WindowText" ? "Window or ButtonFace" : name) + ". Change the other colour first.";
        }
        paintColours();
      } });
  }
  colour("Window", "255 255 255");        // window background
  colour("WindowText", "0 0 0");          // text in windows
  colour("GrayText", "109 109 109");      // dimmed text in windows
  colour("ButtonFace", "240 240 240");    // title bars, toolbars, panels and push buttons

  // =====================================================================
  //  Accent colour on Start and the taskbar / on title bars and window borders
  // =====================================================================
  const accent = { bar: false, title: false, mo: null };
  function onAccent() {
    const m = /^#?([0-9a-f]{6})$/i.exec(String((S() && S().accent) || root.style.getPropertyValue("--accent") || "#0067c0").trim());
    const n = m ? parseInt(m[1], 16) : 0x0067c0;
    return lumOf([(n >> 16) & 255, (n >> 8) & 255, n & 255]) > 0.4 ? "#141414" : "#ffffff";   // text that stays readable on the accent colour
  }
  function paintAccent() {
    bodyClass("rl-accent-bar", accent.bar); bodyClass("rl-accent-title", accent.title);
    const any = accent.bar || accent.title, want = any ? onAccent() : "";
    if (root.style.getPropertyValue("--rl-on-accent") !== want) { if (want) root.style.setProperty("--rl-on-accent", want); else root.style.removeProperty("--rl-on-accent"); }
    // The accent colour can change later (Settings, themes): keep the text colour right.
    if (any && !accent.mo) { try { accent.mo = new MutationObserver(() => { if (accent.bar || accent.title) paintAccent(); }); accent.mo.observe(root, { attributes: true, attributeFilter: ["style"] }); } catch (_) {} }
    if (!any && accent.mo) { accent.mo.disconnect(); accent.mo = null; }
  }
  const WINCUR = "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\";
  Registry.bind(WINCUR + "CurrentVersion\\Themes\\Personalize", "ColorPrevalence", { type: "REG_DWORD",
    set(data) { const n = data == null ? 0 : num(data); if (n == null) return ERR("ColorPrevalence"); accent.bar = !!n; paintAccent(); } });
  Registry.bind(WINCUR + "DWM", "ColorPrevalence", { type: "REG_DWORD",
    set(data) { const n = data == null ? 0 : num(data); if (n == null) return ERR("ColorPrevalence"); accent.title = !!n; paintAccent(); } });

  // =====================================================================
  //  DWM\EnableAeroPeek: 0 stops the "peek at the desktop" see-through look
  // =====================================================================
  let noPeek = false, peekMo = null;
  Registry.bind(WINCUR + "DWM", "EnableAeroPeek", { type: "REG_DWORD",
    set(data) {
      const n = data == null ? 1 : num(data); if (n == null) return ERR("EnableAeroPeek");
      noPeek = !n;
      const strip = () => { if (noPeek && document.body.classList.contains("ap-peek")) document.body.classList.remove("ap-peek", "ap-peek-instant"); };
      if (noPeek && !peekMo) { try { peekMo = new MutationObserver(strip); peekMo.observe(document.body, { attributes: true, attributeFilter: ["class"] }); } catch (_) {} strip(); }
      if (!noPeek && peekMo) { peekMo.disconnect(); peekMo = null; }
    } });

  // =====================================================================
  //  Cursors: the pointer scheme and size (Accessibility > Mouse pointer and touch)
  // =====================================================================
  const SCHEMES = { white: "Windows Default", black: "Windows Black", inverted: "Windows Inverted", custom: "Windows Custom" };
  Registry.bind(CP + "Cursors", "", { type: "REG_SZ", boot: false,
    get: () => { const s = axGet("ptr.style"); return s ? SCHEMES[s] || "Windows Default" : null; },
    set(data) {
      const v = String(data == null ? "Windows Default" : data).trim().toLowerCase();
      const s = /invert/.test(v) ? "inverted" : /black/.test(v) ? "black" : /custom/.test(v) ? "custom" : (!v || /default|aero|standard|white/.test(v)) ? "white" : null;
      if (!s) return "The pointer scheme \"" + String(data).trim() + "\" is not installed. Use Windows Default, Windows Black, Windows Inverted or Windows Custom.";
      if (!axSet("ptr.style", s)) return ERR("");
    } });
  Registry.bind(CP + "Cursors", "CursorBaseSize", { type: "REG_DWORD", boot: false,
    get: () => { const s = axGet("ptr.size"); return s == null ? null : 32 + (clamp(s, 1, 15) - 1) * 16; },
    set(data) {
      const n = data == null ? 32 : num(data);
      if (n == null || n < 32 || n > 256) return "CursorBaseSize must be from 32 to 256.";
      if (!axSet("ptr.size", clamp(Math.round((n - 32) / 16) + 1, 1, 15))) return ERR("CursorBaseSize");
    } });

  // =====================================================================
  //  Mouse: DoubleClickSpeed. Two clicks count as a double-click only inside this many milliseconds.
  // =====================================================================
  let dblMs = null, dblHooked = false;
  function hookDblClick() {
    if (dblHooked) return; dblHooked = true;
    let prev = null, lastGap = Infinity, native = false;
    window.addEventListener("click", (e) => {
      if (dblMs == null || !e.isTrusted || e.button !== 0) return;
      const now = e.timeStamp, near = prev && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= 8;
      lastGap = prev && near ? now - prev.t : Infinity;
      if (lastGap <= dblMs) {
        // A double-click by the registry's time. If the browser does not send one itself, send it.
        prev = null; native = false;
        const t = e.target, init = { bubbles: true, cancelable: true, view: window, detail: 2, button: 0, clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey };
        setTimeout(() => { if (!native && t && t.isConnected) { try { t.dispatchEvent(new MouseEvent("dblclick", init)); } catch (_) {} } }, 0);
      } else prev = { t: now, x: e.clientX, y: e.clientY };
    }, true);
    window.addEventListener("dblclick", (e) => {
      if (dblMs == null || !e.isTrusted) return;
      if (lastGap > dblMs) { e.stopImmediatePropagation(); e.preventDefault(); }   // too slow: two single clicks
      else native = true;
    }, true);
  }
  Registry.bind(CP + "Mouse", "DoubleClickSpeed", { type: "REG_SZ",
    set(data) {
      const n = data == null ? 500 : num(data);
      if (n == null || n < 100 || n > 5000) return "DoubleClickSpeed must be a number from 100 to 5000 (milliseconds).";
      dblMs = n === 500 ? null : n;
      if (dblMs != null) hookDblClick();
    } });

  // =====================================================================
  //  Keyboard: KeyboardDelay and KeyboardSpeed. A held key repeats after the delay, at the speed.
  //  A web page cannot make the keyboard repeat sooner or faster, only later and slower.
  // =====================================================================
  const kb = { delay: null, gap: null, hooked: false };
  function hookRepeat() {
    if (kb.hooked) return; kb.hooked = true;
    const downAt = {}, lastRep = {};
    window.addEventListener("keydown", (e) => {
      if ((kb.delay == null && kb.gap == null) || !e.isTrusted) return;
      const k = e.code || e.key, now = e.timeStamp;
      if (!e.repeat) { downAt[k] = now; lastRep[k] = 0; return; }
      if (downAt[k] == null) downAt[k] = now;
      const wait = kb.delay == null ? 0 : kb.delay, gap = kb.gap == null ? 0 : kb.gap;
      if (now - downAt[k] < wait - 20 || (lastRep[k] && now - lastRep[k] < gap - 8)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      lastRep[k] = now;
    }, true);
    window.addEventListener("keyup", (e) => { const k = e.code || e.key; delete downAt[k]; delete lastRep[k]; }, true);
  }
  Registry.bind(CP + "Keyboard", "KeyboardDelay", { type: "REG_SZ",
    set(data) {
      const n = data == null ? 1 : num(data);
      if (n == null || n < 0 || n > 3) return "KeyboardDelay must be a number from 0 (short) to 3 (long).";
      kb.delay = n === 1 ? null : 250 * (n + 1);
      if (kb.delay != null) hookRepeat();
    } });
  Registry.bind(CP + "Keyboard", "KeyboardSpeed", { type: "REG_SZ",
    set(data) {
      const n = data == null ? 31 : num(data);
      if (n == null || n < 0 || n > 31) return "KeyboardSpeed must be a number from 0 (slow) to 31 (fast).";
      kb.gap = n === 31 ? null : 1000 / (2.5 + n * (27.5 / 31));   // 2.5 to 30 characters a second
      if (kb.gap != null) hookRepeat();
    } });

  // =====================================================================
  //  Accessibility: Sticky keys, Filter keys, Toggle keys and Mouse keys flags
  // =====================================================================
  // bits: [bit, setting]. The other bits of the default ("available", "confirm"...) always read as set.
  function flags(key, def, bits, after, listed) {
    const mapped = bits.reduce((m, b) => m | b[0], 0), base = def & ~mapped;
    const o = { type: "REG_SZ", boot: false,
      get: () => { if (!AX()) return null; let n = base; bits.forEach((b) => { if (axGet(b[1])) n |= b[0]; }); return String(n); },
      set(data) {
        const n = data == null ? def : num(data);
        if (n == null || n < 0 || !AX()) return ERR("Flags");
        bits.forEach((b) => axSet(b[1], !!(n & b[0])));
        if (after) after(n);
      } };
    if (!listed) o.def = String(def);   // these two keys are not in the editor's own tree
    Registry.bind(CP + "Accessibility\\" + key, "Flags", o);
  }
  flags("StickyKeys", 510, [[1, "sticky.on"], [4, "sticky.shortcut"], [0x20, "sticky.tray"], [0x40, "sticky.sound"], [0x80, "sticky.lock"], [0x100, "sticky.offTwo"]], null, true);
  flags("Keyboard Response", 126, [[1, "filter.on"], [4, "filter.shortcut"], [0x20, "filter.tray"], [0x40, "filter.beep"]], (n) => {
    // Filter keys needs one of its three filters, like the switch in Settings.
    if ((n & 1) && !axGet("filter.slow") && !axGet("filter.bounce") && !axGet("filter.repeat")) axSet("filter.slow", true);
  }, true);
  flags("ToggleKeys", 62, [[1, "toggle.on"], [4, "toggle.shortcut"]]);
  flags("MouseKeys", 62, [[1, "mk.on"], [4, "mk.shortcut"], [0x20, "mk.tray"]]);
  // HighContrast\High Contrast Scheme: which contrast theme Accessibility > Contrast themes uses.
  const hcThemes = () => (window.A11y && A11y.vision && A11y.vision.THEMES) || null;
  const flat = (x) => String(x == null ? "" : x).toLowerCase().replace(/[^a-z0-9]/g, "");
  Registry.bind(CP + "Accessibility\\HighContrast", "High Contrast Scheme", { type: "REG_SZ", boot: false,
    get: () => {
      const T = hcThemes(), id = axGet("hc.theme"); if (!T || !id) return null;
      return T[id] ? T[id].name : String(id).replace(/^custom:/, "");
    },
    set(data) {
      const T = hcThemes(); if (!T) return ERR("High Contrast Scheme");
      const want = flat(data);
      let id = !want ? "aquatic" : Object.keys(T).find((k) => flat(k) === want || flat(T[k].name) === want);
      if (!id) { const own = Object.keys(axGet("hc.customs") || {}).find((n) => flat(n) === want); if (own) id = "custom:" + own; }
      if (!id) return "The contrast theme \"" + String(data).trim() + "\" is not installed. Use " + Object.keys(T).map((k) => T[k].name).join(", ") + ".";
      axSet("hc.theme", id);
    } });
  // Filter keys times. Settings offers these steps, so other numbers move to the nearest one.
  const STEPS = [300, 500, 700, 1000, 1400, 2000];
  const snap = (n) => STEPS.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), STEPS[0]);
  function filterTime(name, flag, ms) {
    Registry.bind(CP + "Accessibility\\Keyboard Response", name, { type: "REG_SZ", def: "0", boot: false,
      get: () => { if (!AX()) return null; return axGet(flag) ? String(axGet(ms) || 0) : "0"; },
      set(data) {
        const n = data == null ? 0 : num(data);
        if (n == null || n < 0 || n > 20000 || !AX()) return name + " must be a number of milliseconds from 0 to 20000.";
        if (n > 0) axSet(ms, snap(n));
        axSet(flag, n > 0);
      } });
  }
  filterTime("BounceTime", "filter.bounce", "filter.bounceMs");
  filterTime("DelayBeforeAcceptance", "filter.slow", "filter.slowMs");

  // =====================================================================
  //  Accessibility: MinimumHitRadius. A click that just misses a button still presses it.
  // =====================================================================
  let hitR = 0, hitHooked = false;
  const CLICKABLE = 'button, a[href], input, select, textarea, label, summary, [role="button"], [role="menuitem"], [role="tab"], [role="link"], [role="checkbox"], [role="switch"], [contenteditable=""], [contenteditable="true"], .dicon';
  // Did the click land on something that takes clicks itself (a list row, a tree item, a tile)?
  // Then it is not a miss, however close a button is.
  function takesClicks(t) {
    for (let n = t, i = 0; n && n.nodeType === 1 && i < 8; n = n.parentElement, i++) {
      if (n === document.body || n.matches(".win, .win-body, .win-titlebar, .desktop, .desktop-icons, .taskbar, .start-menu")) return false;
      if (typeof n.onclick === "function" || typeof n.ondblclick === "function" || typeof n.onmousedown === "function" || typeof n.onpointerdown === "function") return true;
      if (/^(TR|LI|OPTION|CANVAS|VIDEO|IFRAME)$/.test(n.tagName) || n.hasAttribute("tabindex") || n.hasAttribute("role") || n.hasAttribute("draggable")) return true;
      try { if (getComputedStyle(n).cursor === "pointer") return true; } catch (_) {}
    }
    return false;
  }
  function hookHit() {
    if (hitHooked) return; hitHooked = true;
    window.addEventListener("click", (e) => {
      if (!hitR || !e.isTrusted || e.button !== 0) return;
      const t = e.target; if (!t || t.nodeType !== 1 || t.closest(CLICKABLE) || t.closest("#ax-layer") || takesClicks(t)) return;
      let found = null;
      for (let r = 3; r <= hitR && !found; r += 3) {
        for (let i = 0; i < 12 && !found; i++) {
          const a = (i / 12) * Math.PI * 2, n = document.elementFromPoint(e.clientX + Math.cos(a) * r, e.clientY + Math.sin(a) * r);
          const c = n && n.closest ? n.closest(CLICKABLE) : null;
          if (c && !c.disabled && c.getAttribute("aria-disabled") !== "true") found = c;
        }
      }
      if (!found) return;
      e.stopImmediatePropagation(); e.preventDefault();
      try { if (found.matches('input, select, textarea, [contenteditable=""], [contenteditable="true"]')) found.focus(); found.click(); } catch (_) {}
    }, true);
  }
  Registry.bind(CP + "Accessibility", "MinimumHitRadius", { type: "REG_DWORD",
    set(data) {
      const n = data == null ? 0 : num(data);
      if (n == null || n < 0 || n > 100) return "MinimumHitRadius must be from 0 to 100 (pixels).";
      hitR = n; if (n) hookHit();
    } });

  // =====================================================================
  //  Sound: Beep. "no" silences the system beeps (accessibility key sounds, the Terminal bell).
  // =====================================================================
  try {
    if (window.A11y && typeof A11y.beep === "function" && !A11y.beep.__rl) {
      const beep = A11y.beep;
      A11y.beep = function () { if (window.SysBeepOff) return; return beep.apply(this, arguments); };
      A11y.beep.__rl = true;
    }
  } catch (_) {}
  Registry.bind(CP + "Sound", "Beep", { type: "REG_SZ",
    set(data) {
      const v = String(data == null ? "yes" : data).trim().toLowerCase();
      if (v !== "yes" && v !== "no") return "Beep must be \"yes\" or \"no\".";
      window.SysBeepOff = v === "no";
    } });

  // =====================================================================
  //  International: date pictures, number and currency symbols.
  //  While one of them is changed, the browser's own formatters are wrapped so every app follows.
  // =====================================================================
  const intl = { short: null, long: null, dec: null, grp: null, cur: null, on: false };
  const dtf = {};
  function part(d, opt, loc) {
    const k = JSON.stringify([opt, loc == null ? "" : loc]);
    try { return (dtf[k] || (dtf[k] = new Intl.DateTimeFormat(loc == null ? undefined : loc, opt))).format(d); } catch (_) { return ""; }
  }
  // A locale the browser would refuse still fails the way it did before the functions were wrapped.
  function checkLocale(loc) { if (loc != null) Intl.getCanonicalLocales(loc); }
  // Format a date with a Windows date picture such as "dddd, MMMM d, yyyy".
  function picture(d, pic, loc) {
    return String(pic).replace(/'([^']*)'|d{1,4}|M{1,4}|y{1,5}|g+/g, (m, lit) => {
      if (lit != null) return lit;
      const c = m[0], n = m.length;
      if (c === "d") return n === 1 ? String(d.getDate()) : n === 2 ? String(d.getDate()).padStart(2, "0") : part(d, { weekday: n === 3 ? "short" : "long" }, loc);
      if (c === "M") return n === 1 ? String(d.getMonth() + 1) : n === 2 ? String(d.getMonth() + 1).padStart(2, "0") : part(d, { month: n === 3 ? "short" : "long" }, loc);
      if (c === "y") return n === 1 ? String(d.getFullYear() % 100) : n === 2 ? String(d.getFullYear() % 100).padStart(2, "0") : String(d.getFullYear());
      return d.getFullYear() > 0 ? "A.D." : "B.C.";
    });
  }
  // Which picture a toLocale...String call asks for: the short date, the long date, or neither.
  function dateKind(opt) {
    if (opt == null) return intl.short;
    if (typeof opt !== "object") return null;
    const other = ["timeZone", "hour", "minute", "second", "era", "timeZoneName", "fractionalSecondDigits", "dayPeriod", "calendar", "numberingSystem"];
    for (let i = 0; i < other.length; i++) if (opt[other[i]] != null) return null;
    if (opt.dateStyle != null) return opt.dateStyle === "short" ? intl.short : opt.dateStyle === "full" ? intl.long : null;
    const w = opt.weekday, y = opt.year, m = opt.month, d = opt.day;
    if (w == null && y == null && m == null && d == null) return opt.timeStyle != null ? null : intl.short;
    if (w == null && y && d && (m === "numeric" || m === "2-digit")) return intl.short;
    if (w === "long" && m === "long" && y && d) return intl.long;
    return null;
  }
  function hookIntl() {
    if (intl.on) return; intl.on = true;
    const dateStr = Date.prototype.toLocaleDateString, allStr = Date.prototype.toLocaleString, timeStr = Date.prototype.toLocaleTimeString, numStr = Number.prototype.toLocaleString;
    Date.prototype.toLocaleDateString = function (loc, opt) {
      if (intl.short || intl.long) checkLocale(loc);
      try { if ((intl.short || intl.long) && !isNaN(this) && !(opt && opt.timeStyle != null)) { const p = dateKind(opt); if (p) return picture(this, p, loc); } } catch (_) {}
      return dateStr.apply(this, arguments);
    };
    Date.prototype.toLocaleString = function (loc, opt) {
      if (intl.short || intl.long) checkLocale(loc);
      try {
        if ((intl.short || intl.long) && !isNaN(this)) {
          if (opt == null) { if (intl.short) return picture(this, intl.short, loc) + " " + timeStr.call(this, loc); }
          else if (typeof opt === "object" && opt.dateStyle != null) {
            const o = Object.assign({}, opt), ts = o.timeStyle; delete o.dateStyle; delete o.timeStyle;
            const p = dateKind({ dateStyle: opt.dateStyle, timeZone: opt.timeZone, calendar: opt.calendar });
            if (p) return picture(this, p, loc) + (ts != null ? " " + timeStr.call(this, loc, Object.assign(o, { timeStyle: ts })) : "");
          }
        }
      } catch (_) {}
      return allStr.apply(this, arguments);
    };
    Number.prototype.toLocaleString = function (loc, opt) {
      try {
        if (intl.dec != null || intl.grp != null || intl.cur != null) {
          return new Intl.NumberFormat(loc, opt).formatToParts(Number(this)).map((p) => (p.type === "group" && intl.grp != null ? intl.grp : p.type === "decimal" && intl.dec != null ? intl.dec : p.type === "currency" && intl.cur != null ? intl.cur : p.value)).join("");
        }
      } catch (_) {}
      return numStr.apply(this, arguments);
    };
  }
  const INTL = CP + "International";
  function datePicture(name, key, def, label) {
    Registry.bind(INTL, name, { type: "REG_SZ",
      set(data) {
        const v = String(data == null ? def : data).trim();
        if (!v || v.length > 80 || !/[dMy]/.test(v.replace(/'[^']*'/g, ""))) return "The " + label + " format is not valid. Use d, M and y, like " + def + ".";
        intl[key] = v === def ? null : v;
        if (intl[key]) hookIntl();
      } });
  }
  datePicture("sShortDate", "short", "M/d/yyyy", "short date");
  datePicture("sLongDate", "long", "dddd, MMMM d, yyyy", "long date");
  function symbol(name, key, def, label, canBeEmpty) {
    Registry.bind(INTL, name, { type: "REG_SZ",
      set(data) {
        const v = String(data == null ? def : data);
        if ((!v && !canBeEmpty) || v.length > 5 || /\d/.test(v)) return "The " + label + " is not valid. Use up to 5 characters and no digits.";
        intl[key] = v === def ? null : v;
        if (intl[key] != null) hookIntl();
      } });
  }
  symbol("sDecimal", "dec", ".", "decimal symbol", false);
  symbol("sThousand", "grp", ",", "digit grouping symbol", true);
  symbol("sCurrency", "cur", "$", "currency symbol", false);

  // =====================================================================
  //  International\Geo: the home country or region (the same setting as Control Panel > Region)
  // =====================================================================
  const NATION = { US: 244, GB: 242, CA: 39, AU: 12, NZ: 183, IE: 68, SE: 221, NO: 177, DK: 61, FI: 77, DE: 94, FR: 84, ES: 217, IT: 118, NL: 176, BE: 21, CH: 223, AT: 14, PL: 191, PT: 193, BR: 32, MX: 166, AR: 11, JP: 122, KR: 134, CN: 45, IN: 113, SG: 215, ZA: 209, AE: 224, SA: 205, TR: 235, IL: 117, EG: 67, NG: 175, KE: 129, PH: 201, ID: 111, TH: 227, VN: 251, RU: 203, GR: 98, UA: 241, CZ: 75, HU: 109, RO: 200,
    IS: 110, LU: 147, BG: 35, HR: 108, EE: 70, LV: 140, LT: 141, SK: 143, SI: 212, MY: 167, PK: 190, CL: 46, CO: 51, PE: 187, HK: 104, TW: 237 };
  // Codes the browser can name that are not a country or region.
  const NOT_PLACES = { ZZ: 1, EU: 1, UN: 1, EZ: 1, QO: 1, XA: 1, XB: 1 };
  // Names that setup and Control Panel use for a place the browser calls something else.
  const ALIAS = { "turkey": "TR", "macau": "MO", "cabo verde": "CV", "czech republic": "CZ", "ivory coast": "CI", "burma": "MM", "swaziland": "SZ", "east timor": "TL", "saint vincent and the grenadines": "VC" };
  let regionNames = null, shortNames = null, codeOfName = null;
  function regionName(code) {
    if (NOT_PLACES[code]) return null;
    try { regionNames = regionNames || new Intl.DisplayNames(["en"], { type: "region" }); const n = regionNames.of(code); return n && n !== code ? n : null; } catch (_) { return null; }
  }
  // "St. Kitts & Nevis" and "Saint Kitts and Nevis" are the same place.
  function plain(name) {
    let s = String(name || "").toLowerCase();
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (_) {}
    return s.replace(/&/g, " and ").replace(/\bst\.?\s/g, "saint ").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function regionCode() {
    const cur = plain(S().region || "United States");
    if (!codeOfName) {
      codeOfName = {};
      try { shortNames = new Intl.DisplayNames(["en"], { type: "region", style: "short" }); } catch (_) { shortNames = null; }
      const put = (n, c) => { const k = plain(n); if (k && !codeOfName[k]) codeOfName[k] = c; };
      const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", add = (c) => {
        const n = regionName(c); if (!n) return;
        put(n, c);
        try { const sn = shortNames && shortNames.of(c); if (sn && sn !== c) put(sn, c); } catch (_) {}
      };
      Object.keys(NATION).forEach(add);   // the usual codes first: some places also answer to an old one (UK for GB)
      for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) add(A[i] + A[j]);
      Object.keys(ALIAS).forEach((n) => put(n, ALIAS[n]));
    }
    return codeOfName[cur] || null;
  }
  function setRegion(code) { const n = regionName(code); if (!n) return false; S().region = n; save(); return true; }
  // A home region with no known code or location ID reads as "XX" and "-1" (not available), never as stale data.
  Registry.bind(INTL + "\\Geo", "Name", { type: "REG_SZ", boot: false,
    get: () => regionCode() || "XX",
    set(data) {
      const c = String(data == null ? "US" : data).trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(c) || !setRegion(c)) return "\"" + String(data).trim() + "\" is not a two-letter country or region code, like US or SE.";
    } });
  Registry.bind(INTL + "\\Geo", "Nation", { type: "REG_SZ", boot: false,
    get: () => { const c = regionCode(); return c && NATION[c] ? String(NATION[c]) : "-1"; },
    set(data) {
      const n = data == null ? 244 : num(data), c = Object.keys(NATION).find((k) => NATION[k] === n);
      if (!c || !setRegion(c)) return "Nation " + String(data).trim() + " is not a known location ID. Examples: 244 (United States), 242 (United Kingdom), 221 (Sweden).";
    } });

  // =====================================================================
  //  Keyboard Layout\Preload: the installed input methods, in order. "1" is the default one.
  // =====================================================================
  const PRELOAD = "HKEY_CURRENT_USER\\Keyboard Layout\\Preload";
  const KLID = { "en-US": "00000409", "en-GB": "00000809", "sv-SE": "0000041d", "de-DE": "00000407", "fr-FR": "0000040c", "es-ES": "0000040a", "en-US-dvorak": "00010409", "ru-RU": "00000419", "el-GR": "00000408", "ja-JP": "00000411" };
  const IL = () => (window.InputLang && InputLang.list && InputLang.add ? InputLang : null);
  function layoutOf(data) {
    const v = String(data == null ? "" : data).trim().toLowerCase().replace(/^0x/, "").padStart(8, "0");
    return Object.keys(KLID).find((id) => KLID[id] === v) || null;
  }
  const NO_LAYOUT = (data) => "The keyboard layout " + String(data).trim() + " is not on this PC. Use one of: " + Object.keys(KLID).map((id) => KLID[id] + " (" + id + ")").join(", ") + ".";
  let syncing = false;
  // Values "2", "3"... follow the list in Settings > Time & language > Language & region.
  function syncPreload() {
    const il = IL(); if (syncing || !il || !window.State || !State.data || !State.data.appData) return;
    syncing = true;
    try {
      const list = il.list();
      for (let i = 1; i <= 10; i++) {
        const want = list[i - 1] ? KLID[list[i - 1]] : undefined, have = Registry.read(PRELOAD, String(i));
        if (i === 1 && !want) continue;
        if (want === have) continue;
        if (want) Registry.setValue(PRELOAD, String(i), "REG_SZ", want); else Registry.deleteValue(PRELOAD, String(i));
      }
    } catch (_) {}
    syncing = false;
  }
  // Put a layout at a place in the list. A layout that was not installed takes over that place.
  function placeLayout(il, id, pos) {
    let list = il.list();
    if (list.indexOf(id) < 0) { const old = list[pos]; il.add(id); if (old) il.remove(old); }
    list = il.list();
    const cur = list.indexOf(id), want = Math.min(pos, list.length - 1);
    if (cur !== want) il.move(id, want - cur);
  }
  Registry.bind(PRELOAD, "1", { type: "REG_SZ", boot: false,
    get: () => { const il = IL(); return il ? KLID[il.list()[0]] || null : null; },
    set(data) {
      if (syncing) return;
      const il = IL(), id = data == null ? "en-US" : layoutOf(data);
      if (!id) return NO_LAYOUT(data);
      if (!il) return ERR("1");
      placeLayout(il, id, 0);   // first in the list = default input method
      il.set(id);
      setTimeout(syncPreload, 0);
    },
    // Deleting "1" removes the default input method; the next one moves up. The last one cannot be
    // removed (as in Settings), so then the value simply comes back.
    del() {
      const il = IL(); if (syncing || !il) return;
      const list = il.list();
      if (list.length > 1) { il.remove(list[0]); const first = il.list()[0]; if (first) il.set(first); }
      setTimeout(syncPreload, 0);
    } });
  for (let i = 2; i <= 10; i++) {
    Registry.bind(PRELOAD, String(i), { type: "REG_SZ", boot: false,
      set(data) {
        if (syncing) return;
        const il = IL(); if (!il) return ERR(String(i));
        if (data == null) { const gone = il.list()[i - 1]; if (gone) il.remove(gone); setTimeout(syncPreload, 0); return; }
        const id = layoutOf(data);
        if (!id) return NO_LAYOUT(data);
        placeLayout(il, id, i - 1);
        setTimeout(syncPreload, 0);
      } });
  }
  window.addEventListener("load", () => {
    try { if (IL() && InputLang.on) InputLang.on(() => setTimeout(syncPreload, 0)); } catch (_) {}
    setTimeout(syncPreload, 2500);
  });
})();
