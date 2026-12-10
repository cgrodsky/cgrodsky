/* Windhawk mods for Windows 12 — windows, title bars, menus, File Explorer, desktop, input and fun.

   Each block below is ONE self-contained mod: `window.Windhawk && Windhawk.registerMod({ ... });`
   The runtime (js/windhawk.js) runs a mod while it is installed + turned on (and Safe mode is off),
   gives it a ctx — ctx.css / ctx.on / ctx.observe / ctx.interval / ctx.timeout / ctx.onDesktop /
   ctx.onCleanup / ctx.patch / ctx.log / ctx.screen() — and undoes everything when it is turned off or
   uninstalled. Every mod here also returns a cleanup that puts back what CSS alone can't (classes,
   inline styles, text it rewrote, layers it added). A mod that throws is turned off with a
   notification; the sim keeps running.

   Mods that need to react on every animation frame route the frame through a private EventTarget
   that is wired with ctx.on(), so the frame work is guarded by the runtime like any other callback.

   The mod code is original, written for this simulation; author names are generic handles.
   Real Windows 12 sim class names used here (from js/wm.js, js/files12.js, css/style.css):
   - Windows: #screen > .win (inline left / top / width / height / z-index, display:none when
     minimized, .maximized) > .win-titlebar > .title (> span icon, .t-text) + .win-controls
     (.ctl-min, .ctl-max, .ctl-close), .win-body. Edge (.eg-win) and Terminal (.tx-win) draw their
     own title bars. Task View previews are .wx-clone copies inside .wx-pv.
   - Menus: .desk-ctx (.desk-rightclick, .desk-submenu, .dctx-ic, .dctx-lbl, .dctx-sep), .fx12-pop
     (File Explorer: .fx-pop-strip, .fx-pop-ic, .fx-pop-t, .fx12-pop-sep), .start-ctx, .jumplist,
     .tb-layoutmenu (.jl-head, .jl-sep), .dx-menu (.dx-menu-h, .dx-menu-sep), .start-powmenu.
   - File Explorer: .win .fx12.fx-root > .fx12-tabs, .fx12-nav, .fx12-main > .fx12-side (.fx12-card,
     .fx12-si) + .fx12-pane (.fx12-tools, .fx12-body > .fx12-sec > .fx12-grid > .fx12-item |
     .fx12-list > .fx12-row with .fx12-row-s size cells; data-k = "path/to/name"), .fx12-status.
   - Desktop: #screen > .desktop (inline background = wallpaper) > .desktop-icons (.dx-align-grid)
     > .dicon > .glyph .ico-wrap + .label. Wallpapers: assets/wall1-6.jpg, assets/pz/*.jpg.
   - Theme: body.dark, html --accent, html.fx-noanim (Settings: animation effects off).

   To add a mod: append another block at the end of this file. */

// ---------------------------------------------------------------------------------------------
//  Centered window titles
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "centered-window-titles",
  name: "Centered window titles",
  author: "w12-community",
  version: "1.1.0",
  updated: "2026-11-08",
  category: "Windows",
  description: "Put the title in the middle of every window's title bar, with size and icon options.",
  installs: 158200,
  rating: 4.5,
  readme: `## Centered window titles

Moves the title of every window to the middle of its title bar, the way Windows 8 did it.

- **Center on** — the middle of the whole title bar (lines up with the window), or the middle of the space left of the Minimize, Maximize and Close buttons.
- **Show the app icon** — keep or hide the small icon in front of the title.
- **Bold title** and **Title size**.

Long titles end with "…" so they never run under the window buttons.

### Notes
- Microsoft Edge and Terminal show tabs in their title bar, so they keep their own layout.
- Dragging a window, double-clicking the title bar and snapping work just like before.`,
  changelog: [
    { version: "1.1.0", date: "2026-11-08", notes: ["New: center on the whole title bar or on the free space.", "Long titles end with … instead of running under the buttons."] },
    { version: "1.0.0", date: "2026-05-19", notes: ["First release."] },
  ],
  settings: [
    { key: "centerOn", label: "Center on", type: "select", default: "bar", options: [{ value: "bar", label: "The whole title bar" }, { value: "space", label: "The space left of the buttons" }] },
    { key: "showIcon", label: "Show the app icon", type: "boolean", default: true },
    { key: "bold", label: "Bold title", type: "boolean", default: false },
    { key: "fontSize", label: "Title size", type: "number", default: 13, min: 11, max: 18, step: 1, unit: "px", description: "Windows 12 uses 13." },
  ],
  apply(settings, ctx) {
    // Edge and Terminal draw tabs in the title bar: leave them alone.
    const T = ".win:not(.eg-win):not(.tx-win) > .win-titlebar";
    const rules = [
      `${T} > .title { justify-content: center; min-width: 0; font-size: ${settings.fontSize}px; }`,
      `${T} > .title > .t-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: ${settings.bold ? 600 : "inherit"}; }`,
    ];
    if (settings.centerOn === "bar") {
      // Take the title out of the flow and center it across the whole bar; the buttons (and
      // anything other tools add next to them) stay on the right.
      rules.push(
        `${T} { position: relative; justify-content: flex-end; }`,
        `${T} > .title { position: absolute; left: 0; right: 0; top: 0; bottom: 0; padding: 0 146px; pointer-events: none; }`,
        `${T} > :not(.title) { position: relative; z-index: 1; }`
      );
    }
    if (!settings.showIcon) rules.push(`${T} > .title > span:not(.t-text) { display: none; }`);
    ctx.css(rules.join("\n"));
    ctx.log("Titles centered on " + (settings.centerOn === "bar" ? "the whole title bar" : "the free space") + ", " + settings.fontSize + " px.");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Accent-colored title bars
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "accent-title-bars",
  name: "Accent-colored title bars",
  author: "ramen-labs-sim",
  version: "1.3.0",
  updated: "2026-11-21",
  category: "Windows",
  description: "Paint the title bar of the window you're using in your accent color, so it stands out.",
  installs: 231700,
  rating: 4.7,
  readme: `## Accent-colored title bars

Colors the title bar of the **active window** (the one you last clicked) with your accent color, like the *Show accent color on title bars* option in Windows. The text and buttons switch between white and black so they stay readable.

- **Color** — follow the accent color from Settings › Personalization › Colors (it updates as soon as you change it), or pick your own.
- **Windows in the background** — keep their normal look, show a pale tint of the color, or use the full color too.
- **Color the window border** — a thin outline in the same color.
- **Soft gradient** — a subtle top-to-bottom shade.

Clicking the desktop makes no window active, just like Windows.

> Microsoft Edge and Terminal paint their own tab strip, so they aren't colored.`,
  changelog: [
    { version: "1.3.0", date: "2026-11-21", notes: ["Follows accent color changes right away.", "New: soft gradient."] },
    { version: "1.2.0", date: "2026-08-30", notes: ["New: pale tint for windows in the background.", "Clicking the desktop makes no window active."] },
    { version: "1.0.0", date: "2026-04-02", notes: ["First release."] },
  ],
  settings: [
    { key: "source", label: "Color", type: "select", default: "accent", options: [{ value: "accent", label: "Windows accent color" }, { value: "custom", label: "My own color" }] },
    { key: "color", label: "My own color", type: "color", default: "#6b4fbb", description: "Used when Color is set to My own color." },
    { key: "inactive", label: "Windows in the background", type: "select", default: "faded", options: [{ value: "neutral", label: "Normal title bar" }, { value: "faded", label: "Pale tint" }, { value: "same", label: "Same color" }] },
    { key: "border", label: "Color the window border", type: "boolean", default: true },
    { key: "gradient", label: "Soft gradient", type: "boolean", default: false },
  ],
  apply(settings, ctx) {
    const scr = ctx.screen();
    const W = ".win:not(.eg-win):not(.tx-win)";
    // ---- colors ----
    const pen = document.createElement("canvas").getContext("2d");
    function rgb(c) {
      try { pen.fillStyle = "#000"; pen.fillStyle = String(c || "").trim() || "#0067c0"; } catch (e) {}
      const s = String(pen.fillStyle);
      if (s[0] === "#") return [1, 3, 5].map((i) => parseInt(s.substr(i, 2), 16));
      const m = s.match(/[\d.]+/g);
      return m ? m.slice(0, 3).map(Number) : [0, 103, 192];
    }
    const hex = (a) => "#" + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const lum = (a) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(a[0]) + 0.7152 * f(a[1]) + 0.0722 * f(a[2]); };
    const darkText = (a) => (lum(a) + 0.05) / 0.05 > 1.05 / (lum(a) + 0.05);   // black text has more contrast than white
    const vars = ctx.css("");
    let lastVars = "";
    function paintVars() {
      const dark = ctx.isDark();
      const base = rgb(settings.source === "custom" ? settings.color : getComputedStyle(document.documentElement).getPropertyValue("--accent"));
      const fgDark = darkText(base);
      const bg = settings.gradient ? `linear-gradient(${hex(mix(base, [255, 255, 255], 0.1))}, ${hex(mix(base, [0, 0, 0], 0.14))})` : hex(base);
      const pale = mix(base, dark ? [40, 40, 40] : [246, 246, 246], dark ? 0.7 : 0.78);
      const css = `:root {
        --wh-atb-bg: ${bg}; --wh-atb-fg: ${fgDark ? "#141414" : "#ffffff"};
        --wh-atb-hover: ${fgDark ? "rgba(0, 0, 0, .1)" : "rgba(255, 255, 255, .2)"};
        --wh-atb-edge: ${hex(base)}; --wh-atb-pale: ${hex(pale)};
      }`;
      if (css !== lastVars) { lastVars = css; vars.update(css); }
    }
    const on = `${W}.wh-atb-on`;
    const rules = [
      `${on} > .win-titlebar { background: var(--wh-atb-bg) !important; color: var(--wh-atb-fg) !important; }`,
      `${on} > .win-titlebar .win-controls button:not(:disabled) { color: var(--wh-atb-fg) !important; }`,
      `${on} > .win-titlebar .win-controls button:not(.close):not(:disabled):hover { background: var(--wh-atb-hover) !important; }`,
    ];
    if (settings.inactive === "faded") rules.push(`${W}:not(.wh-atb-on) > .win-titlebar { background: var(--wh-atb-pale) !important; }`);
    if (settings.inactive === "same") rules.push(
      `${W} > .win-titlebar { background: var(--wh-atb-bg) !important; color: var(--wh-atb-fg) !important; }`,
      `${W} > .win-titlebar .win-controls button:not(:disabled) { color: var(--wh-atb-fg) !important; }`
    );
    if (settings.border) rules.push(`${on}:not(.maximized) { border-color: var(--wh-atb-edge) !important; }`);
    ctx.css(rules.join("\n"));

    // ---- which window is active: the top visible window on this desktop, unless the desktop was clicked ----
    let deskFocus = false;
    const lastZ = new WeakMap(), watched = new WeakSet();
    const onThisDesk = (e) => !window.WinX || typeof WinX.onActive !== "function" || WinX.onActive(e);
    function sync() {
      paintVars();
      let top = null, tz = -Infinity;
      (window.WM && WM.windows ? WM.windows() : []).forEach((e) => {
        const w = e.win;
        if (!w || !w.isConnected || w.style.display === "none" || !onThisDesk(e)) return;
        const z = +w.style.zIndex || 0;
        if (z > tz) { tz = z; top = w; }
      });
      if (deskFocus) top = null;
      document.querySelectorAll(".win.wh-atb-on").forEach((w) => { if (w !== top) w.classList.remove("wh-atb-on"); });
      if (top && !top.classList.contains("wh-atb-on")) top.classList.add("wh-atb-on");
    }
    const bus = new EventTarget();
    let raf = 0;
    ctx.on(bus, "sync", sync);
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; bus.dispatchEvent(new Event("sync")); }); };
    function watch(w) {
      if (watched.has(w) || !mo) return;
      watched.add(w); lastZ.set(w, +w.style.zIndex || 0);
      mo.observe(w, { attributes: true, attributeFilter: ["style"] });
    }
    // One observer: new / closed windows on #screen, and each window's own style (z-index = focus).
    const mo = ctx.observe(scr, { childList: true }, (muts) => {
      muts.forEach((m) => {
        if (m.type === "childList") m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains("win")) { watch(n); deskFocus = false; } });
        else if (m.type === "attributes") {
          const z = +m.target.style.zIndex || 0;
          if (z !== lastZ.get(m.target)) { lastZ.set(m.target, z); deskFocus = false; }
        }
      });
      later();
    });
    scr.querySelectorAll(":scope > .win").forEach(watch);
    ctx.on(document, "pointerdown", (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest(".win")) deskFocus = false;
      else if (t.closest(".desktop")) deskFocus = true;
      later();
    }, true);
    // Accent color (html style) and light / dark mode (body class) changes.
    ctx.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] }, later);
    ctx.observe(document.body, { attributes: true, attributeFilter: ["class"] }, later);
    ctx.interval(sync, 2000);
    sync();
    ctx.log("Title bars use " + (settings.source === "custom" ? settings.color : "the accent color") + "; background windows: " + settings.inactive + ".");
    return function cleanup() {
      cancelAnimationFrame(raf);
      document.querySelectorAll(".win.wh-atb-on").forEach((w) => w.classList.remove("wh-atb-on"));
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Window open and close animations
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "window-animations",
  name: "Window open and close animations",
  author: "w12-community",
  version: "2.1.0",
  updated: "2026-11-27",
  category: "Windows",
  description: "Windows pop, slide or zoom in when they open, and shrink into the taskbar when you minimize them.",
  installs: 274600,
  rating: 4.6,
  readme: `## Window open and close animations

Adds smooth animations to windows:

- **Opening** — the window pops, slides, fades or zooms in.
- **Closing** — the window fades away with the reverse animation.
- **Minimize and restore** — the window shrinks into its taskbar button and grows back out of it.

### Settings
- **Style** — *Pop* (grow a little), *Slide up*, *Fade* or *Zoom from the taskbar*.
- **Speed** — *Fast*, *Normal*, *Slow* or *Extra bouncy* (overshoots a little, then settles).
- Turn each kind of animation on or off.
- **Follow the animation setting** — when *Animation effects* is off in Settings, or your device asks for reduced motion, the mod stays still.

Animations never block clicks: you can use a window while it's still animating.`,
  changelog: [
    { version: "2.1.0", date: "2026-11-27", notes: ["New speed: Extra bouncy.", "Closing keeps the window's picture while it fades."] },
    { version: "2.0.0", date: "2026-07-15", notes: ["Minimize and restore animate into the taskbar button.", "New styles: Slide up and Zoom from the taskbar."] },
    { version: "1.0.0", date: "2026-02-28", notes: ["First release: pop and fade."] },
  ],
  settings: [
    { key: "style", label: "Style", type: "select", default: "pop", options: [{ value: "pop", label: "Pop" }, { value: "slide", label: "Slide up" }, { value: "fade", label: "Fade" }, { value: "zoom", label: "Zoom from the taskbar" }] },
    { key: "speed", label: "Speed", type: "select", default: "normal", options: [{ value: "fast", label: "Fast" }, { value: "normal", label: "Normal" }, { value: "slow", label: "Slow" }, { value: "bouncy", label: "Extra bouncy" }] },
    { key: "open", label: "Animate opening", type: "boolean", default: true },
    { key: "close", label: "Animate closing", type: "boolean", default: true },
    { key: "minimize", label: "Animate minimize and restore", type: "boolean", default: true },
    { key: "followSystem", label: "Follow the animation setting", type: "boolean", default: true, description: "Stay still when Animation effects is off or the device asks for reduced motion." },
  ],
  apply(settings, ctx) {
    const scr = ctx.screen();
    const MS = { fast: 150, normal: 260, slow: 480, bouncy: 640 }[settings.speed] || 260;
    const EASE_IN = settings.speed === "bouncy" ? "cubic-bezier(.3, 1.7, .55, 1)" : "cubic-bezier(.16, 1, .3, 1)";
    const EASE_OUT = "cubic-bezier(.4, 0, .9, .6)";
    const still = () => {
      if (!settings.followSystem) return false;
      if (document.documentElement.classList.contains("fx-noanim")) return true;
      try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
    };
    ctx.css(`.wh-wa-ghost { position: absolute; display: flex; flex-direction: column; overflow: hidden; pointer-events: none !important; box-sizing: border-box; }
      .wh-wa-ghost * { pointer-events: none !important; }`);

    const looks = new WeakMap();    // win -> its colors, border and taskbar button, kept while it's open
    const shown = new WeakMap();    // win -> was it visible at the last check (minimize / restore)
    const live = new Set();         // running animations, finished on cleanup
    const entryOf = (w) => { try { return window.WM && WM.entryFor ? WM.entryFor(w) : null; } catch (e) { return null; } };
    function remember(w) {
      if (!w.isConnected) return;
      const cs = getComputedStyle(w), e = entryOf(w), old = looks.get(w) || {};
      looks.set(w, { background: cs.backgroundColor, border: cs.border, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow, color: cs.color, btn: (e && e.taskBtn) || old.btn || null, z: w.style.zIndex });
    }
    function buttonRect(w) {
      const e = entryOf(w), L = looks.get(w) || {}, b = (e && e.taskBtn) || L.btn;
      if (b && b.isConnected) { const r = b.getBoundingClientRect(); if (r.width) return r; }
      return { left: innerWidth / 2 - 20, top: innerHeight - 44, width: 40, height: 40 };
    }
    function toButton(w, rect) {
      const b = buttonRect(w);
      const dx = b.left + b.width / 2 - (rect.left + rect.width / 2), dy = b.top + b.height / 2 - (rect.top + rect.height / 2);
      return { opacity: 0, transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(.1)` };
    }
    function hidden(w, rect) {
      if (settings.style === "zoom") return toButton(w, rect);
      if (settings.style === "slide") return { opacity: 0, transform: "translateY(40px)" };
      if (settings.style === "fade") return { opacity: 0 };
      return { opacity: 0, transform: "scale(.86)" };
    }
    function run(node, frames, ms, easing, done) {
      if (!node.animate) { if (done) done(); return; }
      const a = node.animate(frames, { duration: ms, easing });
      live.add(a);
      const end = () => { live.delete(a); if (done) done(); };
      a.onfinish = end; a.oncancel = end;
    }
    // A stand-in for a window that has just closed or minimized: a picture-like copy without the
    // "win" class (so no other script mistakes it for a window), ids, form names or live media.
    function ghost(w) {
      const L = looks.get(w) || {};
      const g = w.cloneNode(true);
      g.classList.remove("win", "wh-atb-on");
      g.classList.add("wh-wa-ghost");
      g.setAttribute("aria-hidden", "true"); g.setAttribute("inert", "");
      g.removeAttribute("id");
      g.querySelectorAll("[id]").forEach((x) => x.removeAttribute("id"));
      g.querySelectorAll("[name]").forEach((x) => x.removeAttribute("name"));
      g.querySelectorAll("iframe, video, audio, object, embed").forEach((x) => {
        const d = document.createElement("div");
        d.className = x.className; d.style.cssText = x.style.cssText; d.style.background = L.background || "#808080";
        x.replaceWith(d);
      });
      const from = w.querySelectorAll("canvas"), to = g.querySelectorAll("canvas");
      to.forEach((c, i) => { const s = from[i]; try { if (s && s.width && s.height) c.getContext("2d").drawImage(s, 0, 0); } catch (e) {} });
      g.style.cssText = w.style.cssText;
      g.style.display = "flex"; g.style.transform = ""; g.style.transition = "none";
      ["background", "border", "borderRadius", "boxShadow", "color"].forEach((k) => { if (L[k]) g.style[k] = L[k]; });
      return g;
    }
    function playOut(w, toTaskbar) {
      if (!w || still()) return;
      const g = ghost(w);
      scr.appendChild(g);
      const r = g.getBoundingClientRect();
      if (!r.width) { g.remove(); return; }
      const end = toTaskbar ? toButton(w, r) : hidden(w, r);
      run(g, [{ opacity: 1, transform: "none" }, end], Math.round(MS * 0.8), EASE_OUT, () => g.remove());
    }
    function playIn(w, fromTaskbar) {
      if (still() || !w.isConnected || w.style.display === "none") return;
      const r = w.getBoundingClientRect();
      if (!r.width) return;
      run(w, [fromTaskbar ? toButton(w, r) : hidden(w, r), { opacity: 1, transform: "none" }], MS, EASE_IN);
    }

    const isWin = (n) => n && n.nodeType === 1 && n.classList.contains("win") && !n.classList.contains("wx-clone");
    function track(w) {
      if (shown.has(w)) return;
      shown.set(w, w.style.display !== "none");
      remember(w);
      mo.observe(w, { attributes: true, attributeFilter: ["style"] });
    }
    const mo = ctx.observe(scr, { childList: true }, (muts) => {
      muts.forEach((m) => {
        if (m.type === "attributes") {
          const w = m.target;
          if (!isWin(w) || !w.isConnected) return;
          const vis = w.style.display !== "none", was = shown.get(w);
          shown.set(w, vis);
          if (was && !vis) { if (settings.minimize) playOut(w, true); }
          else if (was === false && vis) { remember(w); if (settings.minimize) playIn(w, true); }
          else if (vis && (looks.get(w) || {}).z !== w.style.zIndex) remember(w);   // focused: refresh its look
          return;
        }
        m.addedNodes.forEach((n) => {
          if (!isWin(n)) return;
          track(n);
          if (settings.open) playIn(n, false);
        });
        m.removedNodes.forEach((n) => {
          if (!isWin(n) || n.isConnected) return;
          if (settings.close && shown.get(n) !== false) playOut(n, false);
        });
      });
    });
    scr.querySelectorAll(":scope > .win").forEach(track);
    ctx.log("Style " + settings.style + ", speed " + settings.speed + " (" + MS + " ms).");
    return function cleanup() {
      live.forEach((a) => { try { a.cancel(); } catch (e) {} });
      live.clear();
      document.querySelectorAll(".wh-wa-ghost").forEach((g) => g.remove());
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Mica everywhere
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "mica-everywhere",
  name: "Mica everywhere",
  author: "ramen-labs-sim",
  version: "1.4.0",
  updated: "2026-10-30",
  category: "Windows",
  description: "See-through, blurred window backgrounds that let your wallpaper glow through every app.",
  installs: 305900,
  rating: 4.4,
  readme: `## Mica everywhere

Gives every window a frosted-glass background: the wallpaper and the windows behind it shine through, softly blurred, like the Mica and Acrylic materials in Windows.

- **Opacity** — how solid the window background is. Lower is clearer.
- **Blur** — how much the things behind the window are blurred.
- **Tint** — follow light / dark mode, or mix in a little of your accent color.
- **See-through app backgrounds** — also makes the panels inside apps (File Explorer, Settings and most others) translucent. Turn it off to only change the window frame and title bar.
- **Maximized windows too** — off keeps maximized windows solid.

### Tips
- For readable text, keep opacity at 50% or higher with a blur of 20 px or more.
- Pairs nicely with **Transparent taskbar**.
- Blur takes some graphics power; on an older iPad, try a lower blur.`,
  changelog: [
    { version: "1.4.0", date: "2026-10-30", notes: ["New tint: accent color.", "File Explorer's panels turn translucent too."] },
    { version: "1.2.0", date: "2026-06-11", notes: ["New: Maximized windows too."] },
    { version: "1.0.0", date: "2026-03-04", notes: ["First release."] },
  ],
  settings: [
    { key: "opacity", label: "Opacity", type: "number", default: 62, min: 15, max: 95, step: 1, unit: "%" },
    { key: "blur", label: "Blur", type: "number", default: 28, min: 0, max: 60, step: 1, unit: "px" },
    { key: "tint", label: "Tint", type: "select", default: "theme", options: [{ value: "theme", label: "Follow light / dark mode" }, { value: "accent", label: "Accent color" }] },
    { key: "apps", label: "See-through app backgrounds", type: "boolean", default: true },
    { key: "maximized", label: "Maximized windows too", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const pen = document.createElement("canvas").getContext("2d");
    function rgb(c) {
      try { pen.fillStyle = "#000"; pen.fillStyle = String(c || "").trim() || "#0067c0"; } catch (e) {}
      const s = String(pen.fillStyle);
      if (s[0] === "#") return [1, 3, 5].map((i) => parseInt(s.substr(i, 2), 16));
      const m = s.match(/[\d.]+/g);
      return m ? m.slice(0, 3).map(Number) : [0, 103, 192];
    }
    const W = ".win:not(.wx-clone)" + (settings.maximized ? "" : ":not(.maximized)");
    const a = settings.opacity / 100;
    const blur = settings.blur > 0 ? `blur(${settings.blur}px) saturate(1.5)` : "saturate(1.2)";
    const style = ctx.css("");
    let last = "";
    function paint() {
      const dark = ctx.isDark();
      let base = dark ? [30, 31, 36] : [246, 246, 248];
      if (settings.tint === "accent") { const ac = rgb(getComputedStyle(document.documentElement).getPropertyValue("--accent")); base = base.map((v, i) => Math.round(v + (ac[i] - v) * (dark ? 0.22 : 0.16))); }
      const c = (alpha) => `rgba(${base.join(", ")}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
      const panel = dark ? "rgba(255, 255, 255, " : "rgba(255, 255, 255, ";
      const rules = [
        `${W} { background: ${c(a)} !important; -webkit-backdrop-filter: ${blur} !important; backdrop-filter: ${blur} !important; }`,
        `${W} > .win-titlebar { background: transparent !important; }`,
      ];
      if (settings.apps) {
        // Most apps paint with the theme variables; make them translucent inside windows.
        rules.push(
          `${W} { --window-bg: transparent; --bg: ${c(a * 0.35)}; --bg-elev: ${panel}${dark ? 0.06 : 0.42}); }`,
          `${W} > .win-body { background: transparent !important; }`,
          `${W} .fx12 { --fx-bg: transparent !important; --fx-card: ${panel}${dark ? 0.06 : 0.45}) !important; }`,
          `${W} .fx12, ${W} .fx12-nav, ${W} .fx12-pane { background-color: transparent !important; }`,
          `${W} .fx12-card, ${W} .fx12-pane { background-color: ${panel}${dark ? 0.05 : 0.4}) !important; }`
        );
      }
      const css = rules.join("\n");
      if (css !== last) { last = css; style.update(css); }
    }
    paint();
    // Light / dark mode and accent color changes.
    ctx.observe(document.body, { attributes: true, attributeFilter: ["class"] }, paint);
    ctx.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] }, paint);
    ctx.log("Opacity " + settings.opacity + "%, blur " + settings.blur + " px, tint " + settings.tint + ".");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Classic context menus
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "classic-context-menus",
  name: "Classic context menus",
  author: "taskbar-tinkerer",
  version: "1.2.1",
  updated: "2026-11-12",
  category: "Windows",
  description: "Flat Windows 10, Windows 7 or Windows 2000 style right-click menus, with a denser layout.",
  installs: 196300,
  rating: 4.6,
  readme: `## Classic context menus

Swaps the rounded, roomy Windows 12 menus for the crisp look of older Windows.

- **Style**
  - *Windows 10* — flat, square, light or dark to match your theme.
  - *Windows 7* — pale menu with an icon column and soft blue highlights.
  - *Windows 2000* — grey 3D frame and a navy highlight.
- **Denser spacing** — fits more items on screen (touch screens keep a comfortable tap size).
- **Show icons** — turn off for text-only menus.
- **Drop shadow**.

### Which menus change
- The desktop and desktop icon menus (and their submenus).
- File Explorer's right-click and toolbar menus.
- Taskbar jump lists, the taskbar layout menu, Start menu app menus and the power menu.`,
  changelog: [
    { version: "1.2.1", date: "2026-11-12", notes: ["Fixed submenu arrows in the Windows 2000 style."] },
    { version: "1.2.0", date: "2026-09-05", notes: ["New style: Windows 2000.", "Touch screens keep a comfortable tap size."] },
    { version: "1.0.0", date: "2026-03-22", notes: ["First release: Windows 10 and Windows 7 styles."] },
  ],
  settings: [
    { key: "style", label: "Style", type: "select", default: "win10", options: [{ value: "win10", label: "Windows 10" }, { value: "win7", label: "Windows 7" }, { value: "win2k", label: "Windows 2000" }] },
    { key: "dense", label: "Denser spacing", type: "boolean", default: false },
    { key: "icons", label: "Show icons", type: "boolean", default: true },
    { key: "shadow", label: "Drop shadow", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const M = [".desk-ctx", ".fx12-pop", ".start-ctx", ".jumplist", ".tb-layoutmenu", ".dx-menu", ".start-powmenu"];
    // A selector list for every menu x every part (optionally only in dark mode).
    const sel = (parts, dark) => { const out = []; M.forEach((m) => [].concat(parts).forEach((p) => out.push((dark ? "body.dark " : "") + m + p))); return out.join(", "); };
    const MENU = sel(""), ITEM = sel(" > button"), HOVER = sel(" > button:hover:not(:disabled)");
    const SEPS = [[".desk-ctx", ".dctx-sep"], [".fx12-pop", ".fx12-pop-sep"], [".jumplist", ".jl-sep"], [".tb-layoutmenu", ".jl-sep"], [".dx-menu", ".dx-menu-sep"]];
    const SEP = SEPS.map((x) => x.join(" ")).join(", "), DSEP = SEPS.map((x) => "body.dark " + x.join(" ")).join(", ");
    const HEAD = ".jumplist .jl-head, .tb-layoutmenu .jl-head, .start-ctx .jl-head, .dx-menu .dx-menu-h";
    const ICON = ".desk-ctx .dctx-ic, .fx12-pop .fx-pop-ic, .desk-ctx img.dctx-cp";
    const pv = settings.dense ? 3 : 6;
    const st = settings.style;
    let skin;
    if (st === "win7") {
      skin = `
        ${MENU} { background: #f0f0f0 !important; color: #000 !important; border: 1px solid #979797 !important; padding: 2px !important;
          background-image: linear-gradient(90deg, transparent 27px, #e2e3e3 27px, #e2e3e3 28px, #fff 28px, #fff 29px, transparent 29px) !important; }
        ${ITEM} { border: 1px solid transparent !important; border-radius: 3px !important; padding-left: 6px !important; color: #000 !important; }
        ${HOVER} { background: linear-gradient(#fafbfd, #ebf3fd) !important; border-color: #aeccf1 !important; }
        ${SEP} { background: #e0e0e0 !important; margin: 3px 2px 3px 30px !important; box-shadow: 0 1px 0 #fff; }`;
    } else if (st === "win2k") {
      skin = `
        ${MENU} { background: #d4d0c8 !important; color: #000 !important; padding: 2px !important; border: 0 !important;
          box-shadow: inset -1px -1px #404040, inset 1px 1px #fff, inset -2px -2px #808080, inset 2px 2px #d4d0c8${settings.shadow ? ", 2px 2px 0 rgba(0, 0, 0, .3)" : ""} !important;
          font-family: Tahoma, Verdana, "Segoe UI", sans-serif !important; }
        ${ITEM} { border-radius: 0 !important; color: #000 !important; }
        ${sel([" > button:hover:not(:disabled)", " > button:focus-visible"])} { background: #0a246a !important; color: #fff !important; }
        ${sel([" > button:hover .dctx-arrow", " > button:hover .fx12-check", " > button:hover .fx-pop-ic", " > button:hover .fx-kbd"])} { color: #fff !important; opacity: 1 !important; }
        ${SEP} { background: #808080 !important; box-shadow: 0 1px 0 #fff; margin: 3px 1px !important; }`;
    } else {
      skin = `
        ${MENU} { background: #f2f2f2 !important; color: #000 !important; border: 1px solid #ccc !important; padding: 3px 0 !important; }
        ${sel("", true)} { background: #2b2b2b !important; color: #fff !important; border-color: #3f3f3f !important; }
        ${ITEM} { border-radius: 0 !important; color: inherit !important; }
        ${HOVER} { background: #dadada !important; }
        ${sel(" > button:hover:not(:disabled)", true)} { background: #414141 !important; }
        ${SEP} { background: #ccc !important; margin: 3px 0 !important; }
        ${DSEP} { background: #555 !important; }`;
    }
    const shadow = settings.shadow ? (st === "win2k" ? "" : `${MENU} { box-shadow: 2px 3px 6px rgba(0, 0, 0, .28) !important; }`) : `${MENU} { box-shadow: none !important; }`;
    ctx.css(`
      ${MENU} { border-radius: 0 !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; min-width: 200px; }
      ${ITEM} { border-radius: 0 !important; padding-top: ${pv}px !important; padding-bottom: ${pv}px !important; font-size: .8rem !important; min-height: 0 !important; gap: 8px !important; }
      .fx12-pop .fx-pop-strip { border-bottom: 1px solid rgba(127, 127, 127, .3); margin: 0 0 2px !important; padding: 2px !important; border-radius: 0 !important; background: transparent !important; }
      .fx12-pop .fx-pop-strip button { border-radius: 0 !important; }
      ${HEAD} { text-transform: none !important; font-weight: 700; font-size: .74rem !important; padding: 5px 10px 3px !important; opacity: .75; }
      ${skin}
      ${shadow}
      ${settings.icons ? "" : `${ICON} { visibility: hidden !important; }`}
      @media (pointer: coarse) { ${ITEM} { min-height: 36px !important; } }
    `);
    ctx.log("Menus use the " + ({ win10: "Windows 10", win7: "Windows 7", win2k: "Windows 2000" }[st] || st) + " style" + (settings.dense ? ", dense." : "."));
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Wobbly windows
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "wobbly-windows",
  name: "Wobbly windows",
  author: "jelly-shell-lab",
  version: "0.9.2",
  updated: "2026-11-30",
  category: "Fun",
  description: "Windows swing and jiggle like jelly while you drag them around, then settle back.",
  installs: 88400,
  rating: 4.8,
  readme: `## Wobbly windows

A bit of fun from the old Linux desktop effects: windows **lean into the motion** while you drag them by the title bar, and **jiggle back into place** when you let go.

- **Wobble** — how far a window leans when you move it quickly.
- **Bounciness** — how long it keeps jiggling after you let go.
- **Stretch** — windows also squash and stretch a little when you drag them up and down.

Works with the mouse and with touch. Snapping, maximizing and everything else work as normal; the effect is only a picture effect and never moves the window.`,
  changelog: [
    { version: "0.9.2", date: "2026-11-30", notes: ["Smoother on touch screens.", "The window hangs from the point you grabbed."] },
    { version: "0.9.0", date: "2026-10-06", notes: ["First public preview."] },
  ],
  settings: [
    { key: "wobble", label: "Wobble", type: "number", default: 6, min: 1, max: 10, step: 1 },
    { key: "bounce", label: "Bounciness", type: "number", default: 60, min: 0, max: 90, step: 5, unit: "%" },
    { key: "stretch", label: "Stretch", type: "boolean", default: true, description: "Squash and stretch when dragging up and down." },
  ],
  apply(settings, ctx) {
    const maxTilt = 1.5 + settings.wobble * 0.9;             // degrees: 6.9 at the default, 10.5 at most
    const damping = 0.6 + (settings.bounce / 100) * 0.34;    // velocity kept per frame
    const pull = 0.18;                                        // spring strength
    const items = new Map();   // win -> { a, va, s, vs, ta, ts, lx, ly, lt, drag }
    let raf = 0;
    const bus = new EventTarget();
    function paint(w, it) {
      if (Math.abs(it.a) < 0.02 && Math.abs(it.s) < 0.0005 && !it.drag) {
        w.style.transform = ""; w.style.transformOrigin = "";
        items.delete(w);
        return;
      }
      const sy = settings.stretch ? 1 + it.s : 1, sx = settings.stretch ? 1 - it.s * 0.5 : 1;
      w.style.transform = `rotate(${it.a.toFixed(3)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }
    function frame() {
      items.forEach((it, w) => {
        if (!w.isConnected) { items.delete(w); return; }
        // Targets fade back to 0 so a window you stop moving straightens up even mid-drag.
        it.ta *= 0.82; it.ts *= 0.82;
        it.va = (it.va + (it.ta - it.a) * pull) * damping; it.a += it.va;
        it.vs = (it.vs + (it.ts - it.s) * pull) * damping; it.s += it.vs;
        paint(w, it);
      });
      if (items.size) schedule();
    }
    ctx.on(bus, "frame", frame);
    function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; bus.dispatchEvent(new Event("frame")); }); }

    let cur = null;
    ctx.on(document, "pointerdown", (e) => {
      const t = e.target;
      if (!t || !t.closest || (e.button && e.pointerType === "mouse")) return;
      const bar = t.closest(".win-titlebar");
      if (!bar || t.closest(".win-controls, button, input, select, textarea, a")) return;
      const w = bar.closest(".win");
      if (!w || w.classList.contains("wx-clone")) return;
      const r = w.getBoundingClientRect();
      const it = items.get(w) || { a: 0, va: 0, s: 0, vs: 0, ta: 0, ts: 0 };
      it.drag = true; it.lx = e.clientX; it.ly = e.clientY; it.lt = performance.now(); it.pid = e.pointerId;
      w.style.transformOrigin = `${Math.round(e.clientX - r.left)}px ${Math.round(e.clientY - r.top)}px`;
      items.set(w, it);
      cur = w;
    }, true);
    ctx.on(window, "pointermove", (e) => {
      const it = cur && items.get(cur);
      if (!it || !it.drag || e.pointerId !== it.pid) return;
      const now = performance.now(), dt = Math.max(8, now - it.lt);
      const vx = (e.clientX - it.lx) / dt, vy = (e.clientY - it.ly) / dt;   // px per ms
      it.lx = e.clientX; it.ly = e.clientY; it.lt = now;
      // The window hangs from where you grabbed it, so the rest of it trails behind the motion.
      it.ta = Math.max(-maxTilt, Math.min(maxTilt, vx * maxTilt * 0.9));
      it.ts = Math.max(-0.06, Math.min(0.06, vy * 0.035 * (settings.wobble / 6)));
      schedule();
    }, { passive: true });
    const release = (e) => {
      const it = cur && items.get(cur);
      if (!it || (e && e.pointerId !== it.pid)) return;
      it.drag = false; it.ta = 0; it.ts = 0;
      // A little kick so it jiggles when you let go.
      it.va -= it.a * 0.25;
      cur = null;
      schedule();
    };
    ctx.on(window, "pointerup", release, { passive: true });
    ctx.on(window, "pointercancel", release, { passive: true });
    ctx.log("Wobble " + settings.wobble + ", bounciness " + settings.bounce + "%.");
    return function cleanup() {
      cancelAnimationFrame(raf);
      items.forEach((it, w) => { w.style.transform = ""; w.style.transformOrigin = ""; });
      items.clear();
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Better file sizes in Explorer
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "explorer-file-sizes",
  name: "Better file sizes in Explorer",
  author: "w12-community",
  version: "1.3.0",
  updated: "2026-11-16",
  category: "File Explorer",
  description: "Readable sizes in KB, MB or GB, folder sizes in Details view, and sizes under icons.",
  installs: 167500,
  rating: 4.8,
  readme: `## Better file sizes in Explorer

File Explorer shows every file in KB ("1 KB", "20,481 KB") and leaves the Size column empty for folders. This mod fixes both.

- **Units**
  - *Readable* — bytes, KB, MB or GB with one decimal: \`512 bytes\`, \`1.4 KB\`, \`23.5 MB\`.
  - *Always KB* — the classic Explorer look, rounded up.
  - *Exact bytes* — \`1,433 bytes\`.
- **KB size** — 1 KB = 1,024 bytes like Windows, or 1,000 bytes like phones and Macs.
- **Folders in Details view** — show the total size of everything inside, the number of items, both, or nothing (like Windows).
- **Sizes under icons** — in the icon views, show each file's size (and each folder's item count) under its name.

Point at a size to see the exact number of bytes. Sizes update as soon as you add, delete or edit files.`,
  changelog: [
    { version: "1.3.0", date: "2026-11-16", notes: ["New: sizes under icons in the icon views.", "New: folder item counts."] },
    { version: "1.2.0", date: "2026-08-19", notes: ["New: 1 KB = 1,000 bytes option."] },
    { version: "1.0.0", date: "2026-04-11", notes: ["First release: readable sizes and folder sizes."] },
  ],
  settings: [
    { key: "units", label: "Units", type: "select", default: "auto", options: [{ value: "auto", label: "Readable (KB, MB, GB)" }, { value: "kb", label: "Always KB" }, { value: "bytes", label: "Exact bytes" }] },
    { key: "base", label: "KB size", type: "select", default: "1024", options: [{ value: "1024", label: "1 KB = 1,024 bytes (Windows)" }, { value: "1000", label: "1 KB = 1,000 bytes" }] },
    { key: "folders", label: "Folders in Details view", type: "select", default: "size", options: [{ value: "size", label: "Total size" }, { value: "items", label: "Number of items" }, { value: "both", label: "Size and items" }, { value: "none", label: "Nothing (like Windows)" }] },
    { key: "underIcons", label: "Sizes under icons", type: "boolean", default: true, description: "In the icon views, show sizes under file names." },
  ],
  apply(settings, ctx) {
    const scr = ctx.screen();
    const K = settings.base === "1000" ? 1000 : 1024;
    const num = (n) => Math.round(n).toLocaleString("en-US");
    function fmt(b) {
      if (settings.units === "bytes") return num(b) + (b === 1 ? " byte" : " bytes");
      if (settings.units === "kb") return num(Math.ceil(b / K)) + " KB";
      if (b < K) return num(b) + (b === 1 ? " byte" : " bytes");
      const u = ["KB", "MB", "GB", "TB"];
      let v = b / K, i = 0;
      while (v >= K && i < u.length - 1) { v /= K; i++; }
      return (v >= 100 ? String(Math.round(v)) : v.toFixed(1)) + " " + u[i];
    }
    // Same byte count File Explorer uses for its own Properties.
    function bytes(n) {
      if (!n || n.type === "folder") return 0;
      if (n.blob && typeof n.size === "number") return n.size;
      if (typeof n.content === "string" && n.content.length) {
        if (n.content.length > 300000) return n.content.length;
        try { return new TextEncoder().encode(n.content).length; } catch (e) { return n.content.length; }
      }
      if (n.src && /^data:/.test(n.src)) { if (typeof n.size === "number" && n.size) return n.size; return Math.round((n.src.length - n.src.indexOf(",") - 1) * 0.75); }
      return typeof n.size === "number" ? n.size : 0;
    }
    function stats(node, cache) {
      if (cache.has(node)) return cache.get(node);
      const s = { bytes: 0, files: 0, folders: 0, items: 0 };
      let budget = 20000;
      (function rec(x) {
        Object.keys(x.children || {}).forEach((k) => {
          const c = x.children[k];
          if (!c || budget-- <= 0) return;
          if (c.type === "folder") { s.folders++; rec(c); } else { s.files++; s.bytes += bytes(c); }
        });
      })(node);
      s.items = Object.keys(node.children || {}).filter((k) => node.children[k]).length;
      cache.set(node, s);
      return s;
    }
    const plural = (n, w) => num(n) + " " + w + (n === 1 ? "" : "s");
    const nodeOf = (el) => {
      const k = (el && el.dataset && el.dataset.k) || "";
      if (!k || /^(bin|zip):/.test(k) || !window.FilesHelper || !FilesHelper.nodeAt) return null;
      try { return FilesHelper.nodeAt(k.split("/")); } catch (e) { return null; }
    };
    const orig = new WeakMap();   // size cell -> its original { text, title }
    function setText(cell, text, title) {
      if (!orig.has(cell)) orig.set(cell, { text: cell.textContent, title: cell.getAttribute("title") });
      if (cell.textContent !== text) cell.textContent = text;
      if (title && cell.getAttribute("title") !== title) cell.setAttribute("title", title);
      if (!cell.classList.contains("wh-fsz-c")) cell.classList.add("wh-fsz-c");
    }
    function paint(fx) {
      const cache = new Map();
      fx.querySelectorAll(".fx12-row.fx-it").forEach((row) => {
        const cell = row.querySelector(".fx12-row-s"), n = nodeOf(row);
        if (!cell || !n) return;
        if (n.type === "folder") {
          if (settings.folders === "none") return;
          const s = stats(n, cache);
          const text = settings.folders === "items" ? plural(s.items, "item") : settings.folders === "both" ? fmt(s.bytes) + " · " + num(s.items) : fmt(s.bytes);
          setText(cell, text, plural(s.files, "file") + ", " + plural(s.folders, "folder") + " · " + num(s.bytes) + " bytes");
        } else {
          const b = bytes(n);
          setText(cell, fmt(b), num(b) + " bytes");
        }
      });
      if (!settings.underIcons) return;
      fx.querySelectorAll(".fx12-item.fx-it").forEach((it) => {
        const n = nodeOf(it);
        if (!n) return;
        const text = n.type === "folder" ? plural(stats(n, cache).items, "item") : fmt(bytes(n));
        let sub = it.querySelector(":scope > .wh-fsz-sub");
        if (!sub) { sub = document.createElement("span"); sub.className = "wh-fsz-sub"; const name = it.querySelector(".fx12-item-n"); if (name) name.after(sub); else it.appendChild(sub); }
        if (sub.textContent !== text) sub.textContent = text;
      });
    }
    ctx.css(`.fx12-item > .wh-fsz-sub { font-size: .72rem; line-height: 1.1; color: var(--fx-sub, #6e6e78); margin-top: -3px; white-space: nowrap; pointer-events: none; }
      .fx12-row-s.wh-fsz-c { font-variant-numeric: tabular-nums; }`);
    // Watch every File Explorer window (new ones too) and repaint once per frame after it redraws.
    const watched = new WeakSet(), dirty = new Set();
    let raf = 0;
    const bus = new EventTarget();
    ctx.on(bus, "paint", () => { dirty.forEach((fx) => { if (fx.isConnected) paint(fx); }); dirty.clear(); });
    const later = (fx) => { dirty.add(fx); if (!raf) raf = requestAnimationFrame(() => { raf = 0; bus.dispatchEvent(new Event("paint")); }); };
    let fxObs = null;
    function scan() {
      scr.querySelectorAll(".win .fx-root").forEach((fx) => {
        if (watched.has(fx)) return;
        watched.add(fx);
        if (!fxObs) fxObs = ctx.observe(fx, { childList: true, subtree: true }, (muts) => { const seen = new Set(); muts.forEach((m) => { const r = m.target.closest && m.target.closest(".fx-root"); if (r && !seen.has(r)) { seen.add(r); later(r); } }); });
        else fxObs.observe(fx, { childList: true, subtree: true });
        later(fx);
      });
    }
    ctx.observe(scr, { childList: true }, () => ctx.timeout(scan, 60));
    scan();
    // Files can change without Explorer redrawing (an app saves a file): refresh every few seconds.
    ctx.interval(() => scr.querySelectorAll(".win .fx-root").forEach(later), 4000);
    ctx.log("Units: " + settings.units + ", folders: " + settings.folders + ".");
    return function cleanup() {
      cancelAnimationFrame(raf);
      document.querySelectorAll(".wh-fsz-sub").forEach((s) => s.remove());
      document.querySelectorAll(".wh-fsz-c").forEach((cell) => {
        const o = orig.get(cell);
        if (o) { cell.textContent = o.text; if (o.title == null) cell.removeAttribute("title"); else cell.setAttribute("title", o.title); }
        cell.classList.remove("wh-fsz-c");
      });
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Explorer compact view
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "explorer-compact-view",
  name: "Explorer compact view",
  author: "ramen-labs-sim",
  version: "1.1.0",
  updated: "2026-10-09",
  category: "File Explorer",
  description: "Tighter rows, smaller icons and a slimmer toolbar so File Explorer shows more files at once.",
  installs: 142900,
  rating: 4.5,
  readme: `## Explorer compact view

File Explorer in Windows 12 is roomy. This mod packs it tighter so you see more files without scrolling.

- **Density** — *Compact* or *Extra compact* rows in Details view.
- **Icon size** — the size of icons in the Medium icons view (Large icons keep their size).
- **Compact navigation pane** — tighter Pinned / Folders / Label lists on the left.
- **Compact toolbar and address bar** — slimmer tabs, address bar and command bar.
- **Row stripes** — shade every other row in Details view, handy for wide lists.

On touch screens rows stay at least 30 px tall so they're still easy to tap.`,
  changelog: [
    { version: "1.1.0", date: "2026-10-09", notes: ["New: row stripes.", "Toolbar and address bar can be compact too."] },
    { version: "1.0.0", date: "2026-05-02", notes: ["First release."] },
  ],
  settings: [
    { key: "density", label: "Density", type: "select", default: "compact", options: [{ value: "compact", label: "Compact" }, { value: "extra", label: "Extra compact" }] },
    { key: "iconSize", label: "Icon size", type: "number", default: 32, min: 20, max: 48, step: 2, unit: "px", description: "Icons in the Medium icons view. Windows 12 uses 48." },
    { key: "nav", label: "Compact navigation pane", type: "boolean", default: true },
    { key: "toolbar", label: "Compact toolbar and address bar", type: "boolean", default: true },
    { key: "stripes", label: "Row stripes", type: "boolean", default: false },
  ],
  apply(settings, ctx) {
    const R = ".win .fx-root";
    const extra = settings.density === "extra";
    const pv = extra ? 1 : 3, ri = extra ? 16 : 18, gi = settings.iconSize;
    const G = `${R} .fx12-grid:not(.fx-large)`;
    const rules = [
      // Details view
      `${R} .fx12-row { padding-top: ${pv}px; padding-bottom: ${pv}px; gap: 8px; font-size: ${extra ? 0.78 : 0.82}rem; border-radius: 3px; }`,
      `${R} .fx12-row-h { padding-top: 2px; padding-bottom: 4px; }`,
      `${R} .fx12-row-ic { width: ${ri}px; height: ${ri}px; }`,
      `${R} .fx12-row-ic img, ${R} .fx12-row-ic svg, ${R} .fx12-row-ic .ico-wrap, ${R} .fx12-row-ic .ico-wrap > * { width: ${ri}px !important; height: ${ri}px !important; }`,
      // Icon view
      `${G} { grid-template-columns: repeat(auto-fill, minmax(${gi + 46}px, 1fr)); gap: 2px; }`,
      `${G} .fx12-item { padding: 5px 3px 4px; gap: 3px; border-radius: 4px; }`,
      `${G} .fx12-item-ic { height: ${gi + 4}px !important; }`,
      `${G} .fx12-item-ic img, ${G} .fx12-item-ic svg, ${G} .fx12-item-ic .ico-wrap, ${G} .fx12-item-ic .ico-wrap > * { width: ${gi}px !important; height: ${gi}px !important; }`,
      `${G} .fx12-item-n { font-size: .78rem; }`,
      `${R} .fx12-body { padding: 8px 10px; }`,
      `${R} .fx12-sec { margin-bottom: 10px; }`,
      `${R} .fx12-sec-h { margin-bottom: 5px; font-size: .88rem; }`,
      `${R} .fx12-drives { gap: 8px; }`,
      `${R} .fx12-drive { padding: 8px 12px; }`,
      `@media (pointer: coarse) { ${R} .fx12-row.fx-it { min-height: 30px; } }`,
    ];
    if (settings.nav) rules.push(
      `${R} .fx12-main { gap: 8px; padding: 8px; }`,
      `${R} .fx12-side { gap: 8px; width: 196px; }`,
      `${R} .fx12-card { padding: 4px 4px 6px; border-radius: 6px; }`,
      `${R} .fx12-card-h { padding: 4px 8px; font-size: .86rem; }`,
      `${R} .fx12-si { padding-top: 3px; padding-bottom: 3px; font-size: .84rem; }`,
      `${R} .fx12-si img, ${R} .fx12-si svg { width: 16px !important; height: 16px !important; }`
    );
    if (settings.toolbar) rules.push(
      `${R} .fx12-tabs { min-height: 32px; padding-top: 4px; }`,
      `${R} .fx12-tab { height: 28px; }`,
      `${R} .fx12-nav { padding: 4px 10px; }`,
      `${R} .fx12-nav .fx12-ib { width: 28px; height: 28px; }`,
      `${R} .fx12-addr, ${R} .fx12-search { height: 28px; }`,
      `${R} .fx12-tools { padding: 3px 8px; }`,
      `${R} .fx12-tb { height: 28px; padding: 0 7px; }`,
      `${R} .fx12-status { padding: 2px 12px; }`
    );
    if (settings.stripes) rules.push(`${R} .fx12-list > .fx12-row.fx-it:nth-child(odd):not(.sel):not(:hover) { background: rgba(127, 127, 127, .075); }`);
    ctx.css(rules.join("\n"));
    ctx.log((extra ? "Extra compact" : "Compact") + " rows, " + gi + " px icons.");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Desktop icon size and spacing
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "desktop-icon-layout",
  name: "Desktop icon size and spacing",
  author: "w12-community",
  version: "1.2.0",
  updated: "2026-09-24",
  category: "Desktop",
  description: "Any icon size you like, tighter or looser spacing, label options and row-by-row layout.",
  installs: 212800,
  rating: 4.6,
  readme: `## Desktop icon size and spacing

Windows 12 gives you three desktop icon sizes. This mod lets you pick **any size** and tune the grid.

- **Icon size** — from tiny 24 px icons to huge 96 px ones.
- **Spacing** — the gap between icons.
- **Label width** and **Label lines** — how much of each name is shown.
- **Label shadow** — none, soft or strong (strong reads well on bright wallpapers).
- **Hide labels** — icons only, for a clean look.
- **Arrange** — top to bottom in columns (like Windows) or left to right in rows.

The mod replaces the *View › Large / Medium / Small icons* choice while it's on; turn it off to go back to your choice. App groups and the Recycle Bin follow the same size.`,
  changelog: [
    { version: "1.2.0", date: "2026-09-24", notes: ["New: arrange icons in rows.", "App group folders follow the icon size."] },
    { version: "1.1.0", date: "2026-06-30", notes: ["New: label lines and label shadow."] },
    { version: "1.0.0", date: "2026-03-09", notes: ["First release."] },
  ],
  settings: [
    { key: "iconSize", label: "Icon size", type: "number", default: 44, min: 24, max: 96, step: 2, unit: "px", description: "Windows 12's Medium icons are 64 px." },
    { key: "spacing", label: "Spacing", type: "number", default: 10, min: 0, max: 40, step: 1, unit: "px" },
    { key: "labelWidth", label: "Label width", type: "number", default: 80, min: 56, max: 140, step: 2, unit: "px" },
    { key: "labelLines", label: "Label lines", type: "select", default: "2", options: [{ value: "1", label: "1 line" }, { value: "2", label: "2 lines" }, { value: "3", label: "3 lines" }] },
    { key: "shadow", label: "Label shadow", type: "select", default: "soft", options: [{ value: "none", label: "None" }, { value: "soft", label: "Soft" }, { value: "strong", label: "Strong" }] },
    { key: "hideLabels", label: "Hide labels", type: "boolean", default: false },
    { key: "direction", label: "Arrange", type: "select", default: "columns", options: [{ value: "columns", label: "Top to bottom (columns)" }, { value: "rows", label: "Left to right (rows)" }] },
  ],
  apply(settings, ctx) {
    const I = settings.iconSize, lines = +settings.labelLines || 2;
    const W = Math.max(I + 12, settings.labelWidth);
    const D = "#screen > .desktop";
    const ICO = [".glyph .ico-wrap", ".glyph .ico-wrap > .ico-img", ".glyph .ico-wrap > .ico-fallback", ".glyph > img", ".glyph > svg"].map((s) => `${D} .dicon ${s}`).join(", ");
    const shadow = { none: "none", soft: "0 1px 2px rgba(0, 0, 0, .7)", strong: "0 0 3px #000, 0 1px 3px #000, 0 0 8px rgba(0, 0, 0, .6)" }[settings.shadow] || "none";
    const rules = [
      `${D} .desktop-icons { gap: ${settings.spacing}px !important; ${settings.direction === "rows" ? "flex-direction: row !important; align-content: flex-start;" : ""} }`,
      `${D} .dicon { width: ${W}px !important; padding: 6px 3px !important; }`,
      `${D} .desktop-icons.dx-align-grid .dicon { height: auto !important; min-height: ${I + 14 + (settings.hideLabels ? 0 : lines * 15)}px; }`,
      `${D} .dicon .glyph { display: flex; justify-content: center; font-size: 0; }`,
      `${ICO} { width: ${I}px !important; height: ${I}px !important; }`,
      `${D} .dicon .glyph .ico-fallback { font-size: ${Math.round(I * 0.36)}px !important; }`,
      `${D} .dicon.dgroup .grp-folder-lg { width: ${Math.round(I * 0.82)}px; height: ${Math.round(I * 0.82)}px; border-radius: ${Math.round(I * 0.22)}px; padding: ${Math.max(2, Math.round(I * 0.08))}px; }`,
      `${D} .dicon .label { text-shadow: ${shadow}; margin-top: 3px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${lines}; word-break: break-word; }`,
      `${D} .dicon:hover .label, ${D} .dicon.selected .label { -webkit-line-clamp: ${Math.max(lines, 3)}; }`,
    ];
    if (settings.hideLabels) rules.push(`${D} .dicon .label { display: none !important; }`);
    ctx.css(rules.join("\n"));
    ctx.log("Icons " + I + " px, spacing " + settings.spacing + " px, " + settings.direction + ".");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Wallpaper slideshow
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "wallpaper-slideshow",
  name: "Wallpaper slideshow",
  author: "taskbar-tinkerer",
  version: "1.0.4",
  updated: "2026-11-25",
  category: "Desktop",
  description: "Cycle through the built-in Windows 12 wallpapers with a smooth fade, on a timer you choose.",
  installs: 119300,
  rating: 4.5,
  readme: `## Wallpaper slideshow

Shows a new desktop background every few minutes, picked from the pictures that come with Windows 12, with a soft cross-fade between them.

- **Pictures** — Windows 12 classics, landscapes, abstract art, the times-of-day set, or all of them.
- **Change picture every** — from 15 seconds to an hour.
- **Shuffle** — a random order instead of going through them in turn.
- **Fade between pictures** — or switch at once.
- **Desktop menu item** — adds *Next desktop background* to the desktop's right-click menu.

The slideshow keeps going after a restart, and your own wallpaper setting is never changed: turn the mod off and your wallpaper is back.`,
  changelog: [
    { version: "1.0.4", date: "2026-11-25", notes: ["The next picture loads before it fades in, so there's no flash."] },
    { version: "1.0.0", date: "2026-08-08", notes: ["First release."] },
  ],
  settings: [
    { key: "set", label: "Pictures", type: "select", default: "all", options: [{ value: "classic", label: "Windows 12 classics" }, { value: "landscapes", label: "Landscapes" }, { value: "abstract", label: "Abstract" }, { value: "day", label: "Times of day" }, { value: "all", label: "All pictures" }] },
    { key: "every", label: "Change picture every", type: "select", default: "300", options: [{ value: "15", label: "15 seconds" }, { value: "60", label: "1 minute" }, { value: "300", label: "5 minutes" }, { value: "600", label: "10 minutes" }, { value: "1800", label: "30 minutes" }, { value: "3600", label: "1 hour" }] },
    { key: "shuffle", label: "Shuffle", type: "boolean", default: false },
    { key: "fade", label: "Fade between pictures", type: "boolean", default: true },
    { key: "menu", label: "Desktop menu item", type: "boolean", default: true, description: "Adds Next desktop background to the desktop's right-click menu." },
  ],
  apply(settings, ctx) {
    const P = (n) => "assets/pz/" + n + ".jpg";
    const SETS = {
      classic: ["assets/wall3.jpg", "assets/wall4.jpg", "assets/wall5.jpg", "assets/wall6.jpg", "assets/wall2.jpg", "assets/wall1.jpg"],
      landscapes: ["spot_alpine", "spot_coast", "spot_aurora", "spot_hills", "spot_dunes", "spot_forest", "spot_milkyway", "spot_ridges"].map(P),
      abstract: ["win11_bloom", "flow1", "glow1", "motion1", "flow2", "glow2", "win10_hero", "motion2", "flow3", "glow3", "motion3"].map(P),
      day: ["dyn_sunrise", "dyn_day", "dyn_sunset", "dyn_night"].map(P),
    };
    SETS.all = SETS.classic.concat(SETS.landscapes, SETS.abstract, SETS.day);
    const pics = SETS[settings.set] || SETS.all;
    const period = (+settings.every || 300) * 1000;
    let skip = 0;   // "Next desktop background" presses
    // The picture follows the clock, so the slideshow carries on after a restart without saving anything.
    function pick() {
      const slot = Math.floor(Date.now() / period) + skip;
      if (!settings.shuffle) return slot % pics.length;
      let h = Math.imul(slot | 0, 2654435761) >>> 0; h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 2246822519) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
      return h % pics.length;
    }
    ctx.css(`.desktop > .wh-wps { position: absolute; left: 0; top: 0; right: 0; bottom: 0; z-index: 0; pointer-events: none; overflow: hidden; }
      .wh-wps > i { position: absolute; left: 0; top: 0; right: 0; bottom: 0; background: center / cover no-repeat; opacity: 0; transition: opacity ${settings.fade ? "1.4s" : "0s"} ease; }
      .wh-wps > i.wh-on { opacity: 1; }
      .desk-ctx .wh-wps-next .dctx-ic svg { display: block; }`);
    let layer = null, showing = -1, want = -1;
    // Image loads and menu clicks come back through this bus, so the runtime guards them like any ctx callback.
    const bus = new EventTarget();
    const put = (i, now) => {
      if (!layer || !layer.isConnected || want !== i) return;
      const url = pics[i];
      const top = layer.querySelector(":scope > i.wh-on"), next = layer.querySelector(":scope > i:not(.wh-on)") || layer.appendChild(document.createElement("i"));
      next.style.backgroundImage = `url("${url}")`;
      if (now) next.style.transition = "none";
      next.classList.add("wh-on");
      if (top) top.classList.remove("wh-on");
      if (now) { void next.offsetWidth; next.style.transition = ""; }
      showing = i;
      ctx.log("Showing " + String(url).split("/").pop() + ".");
    };
    ctx.on(bus, "loaded", (e) => put(e.detail.i, e.detail.now));
    function show(i, now) {
      if (!layer || !layer.isConnected || !pics[i]) return;
      want = i;
      const img = new Image();
      img.onload = img.onerror = () => bus.dispatchEvent(new CustomEvent("loaded", { detail: { i, now } }));
      img.src = pics[i];
    }
    ctx.onDesktop((tb, desk) => {
      if (!desk) return undefined;
      layer = document.createElement("div");
      layer.className = "wh-wps"; layer.setAttribute("aria-hidden", "true");
      layer.appendChild(document.createElement("i")); layer.appendChild(document.createElement("i"));
      desk.prepend(layer);
      showing = -1;
      show(pick(), true);
      const mine = layer;
      return () => { mine.remove(); if (layer === mine) layer = null; };
    });
    ctx.interval(() => { const i = pick(); if (i !== showing && i !== want) show(i, false); }, 1000);
    ctx.on(bus, "next", () => next());
    function next() {
      const was = pick(); let n = 0;
      do { skip++; n++; } while (pick() === was && n < 8);
      show(pick(), false);
    }
    if (settings.menu) {
      const ICON = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="15" height="12" rx="2"/><path d="M3 14l4-4 4 4 3-3 4 4"/><path d="M19 9l2 2.5-2 2.5"/></svg>';
      const addItem = (menu) => {
        if (!menu.classList.contains("desk-rightclick") || menu.querySelector(".wh-wps-next")) return;
        const b = document.createElement("button");
        b.type = "button"; b.className = "wh-wps-next";
        b.innerHTML = `<span class="dctx-ic">${ICON}</span><span class="dctx-lbl">Next desktop background</span>`;
        b.addEventListener("click", () => { document.querySelectorAll(".desk-ctx, .desk-submenu").forEach((m) => m.remove()); bus.dispatchEvent(new Event("next")); });
        b.addEventListener("mouseenter", () => document.querySelectorAll(".desk-submenu, .dx-submenu").forEach((m) => m.remove()));
        const sep = menu.querySelector(":scope > .dctx-sep");
        menu.insertBefore(b, sep || null);
        // The menu was placed before this item existed: keep it on screen.
        const r = menu.getBoundingClientRect();
        if (r.bottom > innerHeight - 6) menu.style.top = Math.max(6, innerHeight - menu.offsetHeight - 10) + "px";
      };
      ctx.observe(ctx.screen(), { childList: true }, (muts) => muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1 && n.classList.contains("desk-ctx")) addItem(n); })));
    }
    ctx.log(pics.length + " pictures, a new one every " + (period / 1000) + " s.");
    return function cleanup() {
      document.querySelectorAll(".wh-wps, .wh-wps-next").forEach((n) => n.remove());
      layer = null;
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Click ripples
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "click-ripples",
  name: "Click ripples",
  author: "jelly-shell-lab",
  version: "1.2.0",
  updated: "2026-10-21",
  category: "Input",
  description: "A soft ripple wherever you click or tap: great for demos, screen recordings and teaching.",
  installs: 97200,
  rating: 4.7,
  readme: `## Click ripples

Draws a ripple at every click and tap, so people watching your screen (or a recording of it) can see exactly where you pressed.

- **Color** — your accent color, a color of your own, or a rainbow that changes with every click.
- **Size** and **Duration**.
- **Shape** — a ring, a filled circle, or both.
- **Show for** — every click and tap, only touch, or only the mouse and pen.

Ripples are only a picture on top of the screen: they never get in the way of what you click.`,
  changelog: [
    { version: "1.2.0", date: "2026-10-21", notes: ["New: rainbow color.", "New: choose touch or mouse only."] },
    { version: "1.0.0", date: "2026-05-27", notes: ["First release."] },
  ],
  settings: [
    { key: "colorMode", label: "Color", type: "select", default: "accent", options: [{ value: "accent", label: "Accent color" }, { value: "custom", label: "My own color" }, { value: "rainbow", label: "Rainbow" }] },
    { key: "color", label: "My own color", type: "color", default: "#ff5a8c" },
    { key: "size", label: "Size", type: "number", default: 64, min: 24, max: 160, step: 4, unit: "px" },
    { key: "duration", label: "Duration", type: "number", default: 550, min: 200, max: 1500, step: 50, unit: "ms" },
    { key: "shape", label: "Shape", type: "select", default: "both", options: [{ value: "ring", label: "Ring" }, { value: "fill", label: "Filled circle" }, { value: "both", label: "Ring and fill" }] },
    { key: "who", label: "Show for", type: "select", default: "all", options: [{ value: "all", label: "Every click and tap" }, { value: "touch", label: "Touch only" }, { value: "mouse", label: "Mouse and pen only" }] },
  ],
  apply(settings, ctx) {
    const S = settings.size, D = settings.duration;
    const ring = settings.shape !== "fill", fill = settings.shape !== "ring";
    ctx.css(`.wh-rip-layer { position: fixed; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; z-index: 2147483000; overflow: hidden; }
      .wh-rip { position: absolute; width: ${S}px; height: ${S}px; margin: ${-S / 2}px 0 0 ${-S / 2}px; border-radius: 50%; box-sizing: border-box; pointer-events: none;
        ${ring ? `border: ${Math.max(2, Math.round(S / 22))}px solid var(--wh-rip);` : ""}
        ${fill ? "background: radial-gradient(circle, transparent 0, var(--wh-rip-fill) 70%);" : ""}
        animation: wh-rip-k ${D}ms cubic-bezier(.2, .7, .3, 1) forwards; }
      html.fx-noanim .wh-rip { animation-duration: ${D}ms !important; }
      @keyframes wh-rip-k { from { transform: scale(.12); opacity: .95; } 60% { opacity: .55; } to { transform: scale(1); opacity: 0; } }`);
    const layer = document.createElement("div");
    layer.className = "wh-rip-layer"; layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
    let hue = Math.floor(Math.random() * 360);
    const pen = document.createElement("canvas").getContext("2d");
    function rgba(c, a) {
      try { pen.fillStyle = "#000"; pen.fillStyle = String(c || "").trim() || "#0067c0"; } catch (e) {}
      const s = String(pen.fillStyle);
      const v = s[0] === "#" ? [1, 3, 5].map((i) => parseInt(s.substr(i, 2), 16)) : (s.match(/[\d.]+/g) || [0, 103, 192]).slice(0, 3);
      return `rgba(${v.join(", ")}, ${a})`;
    }
    ctx.on(document, "pointerdown", (e) => {
      const touch = e.pointerType === "touch";
      if ((settings.who === "touch" && !touch) || (settings.who === "mouse" && touch)) return;
      let c;
      if (settings.colorMode === "rainbow") { hue = (hue + 47) % 360; c = `hsl(${hue}, 90%, 58%)`; }
      else c = settings.colorMode === "custom" ? settings.color : getComputedStyle(document.documentElement).getPropertyValue("--accent");
      const r = document.createElement("span");
      r.className = "wh-rip";
      r.style.left = e.clientX + "px"; r.style.top = e.clientY + "px";
      r.style.setProperty("--wh-rip", settings.colorMode === "rainbow" ? c : rgba(c, 0.9));
      r.style.setProperty("--wh-rip-fill", settings.colorMode === "rainbow" ? c.replace("hsl(", "hsla(").replace(")", ", .35)") : rgba(c, 0.32));
      r.dataset.t = String(Date.now());
      r.addEventListener("animationend", () => r.remove());
      layer.appendChild(r);
      while (layer.childElementCount > 24) layer.firstElementChild.remove();
    }, { capture: true, passive: true });
    // Fallback sweep (a ripple whose animation never ends, e.g. in a background tab).
    ctx.interval(() => { const old = Date.now() - D - 400; layer.querySelectorAll(".wh-rip").forEach((r) => { if (+r.dataset.t < old) r.remove(); }); }, 1500);
    ctx.log("Ripples " + S + " px, " + D + " ms, " + settings.colorMode + ".");
    return function cleanup() { layer.remove(); };
  },
});

// ---------------------------------------------------------------------------------------------
//  Cursor trail
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "cursor-trail",
  name: "Cursor trail",
  author: "jelly-shell-lab",
  version: "1.1.0",
  updated: "2026-11-04",
  category: "Fun",
  description: "Leave a trail of glowing dots, sparkles or a comet tail behind the mouse pointer.",
  installs: 76800,
  rating: 4.4,
  readme: `## Cursor trail

Remember *pointer trails* in old Windows? This is the fancy version: the mouse pointer leaves a fading trail behind it.

- **Style** — *Dots*, *Comet* (one smooth tapering tail), *Sparkles* (little stars that drift and twinkle) or *Rainbow dots*.
- **Color** — any color you like (Rainbow ignores it).
- **Length** — how long the trail is.
- **Size** — how big the dots and sparkles are.

The trail follows a **mouse, trackpad or pen** only. Finger taps on a touch screen don't leave a trail; plug in a mouse or trackpad (an iPad with a Magic Keyboard works) to see it.

The trail is drawn on a see-through layer on top of the screen and never blocks clicks.`,
  changelog: [
    { version: "1.1.0", date: "2026-11-04", notes: ["New style: Sparkles.", "The drawing layer is only created once a mouse moves."] },
    { version: "1.0.0", date: "2026-06-17", notes: ["First release: dots, comet and rainbow."] },
  ],
  settings: [
    { key: "style", label: "Style", type: "select", default: "comet", options: [{ value: "dots", label: "Dots" }, { value: "comet", label: "Comet" }, { value: "sparkles", label: "Sparkles" }, { value: "rainbow", label: "Rainbow dots" }] },
    { key: "color", label: "Color", type: "color", default: "#4cc2ff" },
    { key: "length", label: "Length", type: "number", default: 18, min: 4, max: 40, step: 1 },
    { key: "size", label: "Size", type: "number", default: 7, min: 2, max: 16, step: 1, unit: "px" },
  ],
  apply(settings, ctx) {
    const life = settings.length * 28;   // ms a point stays visible
    const pts = [];
    let cv = null, g = null, dpr = 1, raf = 0, hue = 0;
    const bus = new EventTarget();
    function ensure() {
      if (cv) return;
      cv = document.createElement("canvas");
      cv.className = "wh-trail"; cv.setAttribute("aria-hidden", "true");
      cv.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147482999";
      document.body.appendChild(cv);
      g = cv.getContext("2d");
      size();
    }
    function size() {
      if (!cv) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr);
    }
    function star(x, y, r) {
      g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.38 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    function draw() {
      const now = performance.now();
      while (pts.length && now - pts[0].t > life) pts.shift();
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, innerWidth, innerHeight);
      const S = settings.size;
      if (settings.style === "comet" && pts.length > 1) {
        g.lineCap = "round"; g.strokeStyle = settings.color;
        for (let i = 1; i < pts.length; i++) {
          const k = 1 - (now - pts[i].t) / life;
          g.globalAlpha = Math.max(0, k) * 0.9; g.lineWidth = Math.max(0.5, S * k);
          g.beginPath(); g.moveTo(pts[i - 1].x, pts[i - 1].y); g.lineTo(pts[i].x, pts[i].y); g.stroke();
        }
      } else {
        pts.forEach((p) => {
          const k = Math.max(0, 1 - (now - p.t) / life);
          g.globalAlpha = k;
          g.fillStyle = settings.style === "rainbow" ? `hsl(${p.h}, 95%, 60%)` : settings.color;
          if (settings.style === "sparkles") {
            p.x += p.vx; p.y += p.vy; p.vy += 0.02;
            star(p.x, p.y, S * (0.5 + 0.7 * k) * (0.75 + 0.25 * Math.sin(now / 60 + p.h)));
          } else { g.beginPath(); g.arc(p.x, p.y, Math.max(0.5, (S / 2) * (0.35 + 0.65 * k)), 0, Math.PI * 2); g.fill(); }
        });
      }
      g.globalAlpha = 1;
      if (pts.length) schedule();
    }
    ctx.on(bus, "frame", draw);
    function schedule() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; bus.dispatchEvent(new Event("frame")); }); }
    ctx.on(window, "pointermove", (e) => {
      if (e.pointerType === "touch") return;   // mouse, trackpad and pen only
      ensure();
      hue = (hue + 9) % 360;
      const list = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : [];
      (list.length ? list : [e]).forEach((p) => pts.push({ x: p.clientX, y: p.clientY, t: performance.now(), h: hue, vx: (Math.random() - 0.5) * 0.8, vy: (Math.random() - 0.7) * 0.8 }));
      if (pts.length > 400) pts.splice(0, pts.length - 400);
      schedule();
    }, { passive: true });
    ctx.on(window, "resize", size);
    let fine = false;
    try { fine = matchMedia("(any-pointer: fine)").matches; } catch (e) {}
    ctx.log(fine ? "Trail: " + settings.style + ", length " + settings.length + "." : "No mouse found yet: the trail shows when you use a mouse, trackpad or pen.");
    return function cleanup() {
      cancelAnimationFrame(raf);
      if (cv) cv.remove();
      cv = null; g = null; pts.length = 0;
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  System font changer
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "system-font",
  name: "System font changer",
  author: "w12-community",
  version: "1.5.0",
  updated: "2026-11-10",
  category: "System",
  description: "Change the font Windows 12 uses everywhere — clean, serif, typewriter, casual or rounded — and its size.",
  installs: 248300,
  rating: 4.3,
  readme: `## System font changer

Replaces **Segoe UI**, the font Windows 12 uses for its taskbar, Start menu, windows and most apps, with another font on your device.

- **Font**
  - *System font* — your device's own interface font (San Francisco on iPad and Mac, Roboto on Android).
  - *Clean sans* — Helvetica / Arial.
  - *Serif* — Georgia, for a bookish look.
  - *Typewriter* — Courier.
  - *Casual* — Comic Sans style handwriting.
  - *Rounded* — friendly rounded letters where your device has them.
  - *My own font* — type the name of any font installed on your device.
- **Text size** — make all text a bit smaller or larger.
- **Apps' own Segoe UI too** — also swap Segoe UI where an app asks for it by name. Fonts apps pick on purpose (code editors, games) never change.

If a font isn't on your device, the next one in its family is used, so text always shows.`,
  changelog: [
    { version: "1.5.0", date: "2026-11-10", notes: ["New: Rounded.", "Apps that ask for Segoe UI by name follow the new font too."] },
    { version: "1.3.0", date: "2026-07-07", notes: ["New: My own font."] },
    { version: "1.0.0", date: "2026-02-14", notes: ["First release."] },
  ],
  settings: [
    { key: "font", label: "Font", type: "select", default: "serif", options: [{ value: "system", label: "System font" }, { value: "sans", label: "Clean sans (Helvetica / Arial)" }, { value: "serif", label: "Serif (Georgia)" }, { value: "mono", label: "Typewriter (Courier)" }, { value: "casual", label: "Casual" }, { value: "rounded", label: "Rounded" }, { value: "custom", label: "My own font" }] },
    { key: "custom", label: "My own font", type: "string", default: "", placeholder: "Like: Verdana", description: "The name of a font installed on your device. Used when Font is My own font." },
    { key: "size", label: "Text size", type: "number", default: 100, min: 85, max: 125, step: 5, unit: "%" },
    { key: "remap", label: "Apps' own Segoe UI too", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    // [CSS font stack, local font names for the Segoe UI remap]
    const FONTS = {
      system: ['system-ui, -apple-system, "SF Pro Text", Roboto, Ubuntu, "Helvetica Neue", sans-serif', ["SF Pro Text", ".SF NS", "Roboto", "Ubuntu", "Cantarell", "Noto Sans", "Helvetica Neue", "DejaVu Sans"]],
      sans: ['"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif', ["Helvetica Neue", "HelveticaNeue", "Helvetica", "Arial", "Liberation Sans", "Arimo", "DejaVu Sans"]],
      serif: ['Georgia, "Times New Roman", "Liberation Serif", "DejaVu Serif", serif', ["Georgia", "Times New Roman", "Liberation Serif", "Tinos", "DejaVu Serif", "Noto Serif"]],
      mono: ['"Courier New", Courier, "Liberation Mono", "DejaVu Sans Mono", monospace', ["Courier New", "Courier", "Liberation Mono", "Cousine", "DejaVu Sans Mono", "Noto Sans Mono"]],
      casual: ['"Comic Sans MS", "Comic Neue", "Chalkboard SE", "Chalkboard", "Marker Felt", "Comic Relief", cursive', ["Comic Sans MS", "Chalkboard SE", "ChalkboardSE-Regular", "Comic Neue", "Marker Felt", "Comic Relief"]],
      rounded: ['ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, "Varela Round", "Quicksand", sans-serif', ["SF Pro Rounded", "Arial Rounded MT Bold", "Nunito", "Varela Round", "Quicksand"]],
    };
    let stack, locals;
    const own = String(settings.custom || "").replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);   // a plain font name, nothing else
    if (settings.font === "custom" && own) { stack = `"${own}", ${FONTS.sans[0]}`; locals = [own].concat(FONTS.sans[1]); }
    else { const f = FONTS[settings.font] || FONTS.serif; stack = f[0]; locals = f[1]; }
    const k = settings.size / 100;
    const rules = [
      `html, body { font-family: ${stack} !important; }`,
      `body button, body input, body select, body textarea { font-family: inherit; }`,
    ];
    if (k !== 1) rules.push(`html, body { font-size: calc(16px * var(--scale, 1) * ${k}) !important; }`);
    if (settings.remap) {
      const src = locals.map((n) => `local("${n}")`).join(", ");
      ["Segoe UI", "Segoe UI Variable", "Segoe UI Variable Text", "Segoe UI Variable Display"].forEach((fam) => {
        rules.push(`@font-face { font-family: "${fam}"; src: ${src}; font-weight: 100 900; font-style: normal; }`);
      });
    }
    ctx.css(rules.join("\n"));
    ctx.log("Font: " + (settings.font === "custom" && own ? own : settings.font) + ", size " + settings.size + "%.");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Grayscale and night tint
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "screen-tint",
  name: "Grayscale and night tint",
  author: "ramen-labs-sim",
  version: "1.2.0",
  updated: "2026-10-26",
  category: "System",
  description: "Turn the whole screen grayscale, warm it up for the evening, or try sepia, dim and inverted colors.",
  installs: 133600,
  rating: 4.5,
  readme: `## Grayscale and night tint

A color filter over the whole Windows 12 screen.

- **Filter**
  - *Grayscale* — no colors. Some people find their screen less distracting this way.
  - *Night tint* — a warm orange glow that cuts blue light in the evening.
  - *Sepia* — an old-photo look.
  - *Dim* — darker than the lowest brightness.
  - *Inverted colors* — light becomes dark; pictures keep their colors as much as possible.
- **Strength** — from a hint to the full effect.
- **When** — all the time, or only in the evening and at night (7 PM to 7 AM, by the Windows 12 clock).

The filter is only a picture effect: everything keeps working as normal, and turning the mod off puts the colors back at once.`,
  changelog: [
    { version: "1.2.0", date: "2026-10-26", notes: ["New: evening schedule.", "New filters: Dim and Inverted colors."] },
    { version: "1.0.0", date: "2026-04-21", notes: ["First release: grayscale and night tint."] },
  ],
  settings: [
    { key: "mode", label: "Filter", type: "select", default: "grayscale", options: [{ value: "grayscale", label: "Grayscale" }, { value: "night", label: "Night tint" }, { value: "sepia", label: "Sepia" }, { value: "dim", label: "Dim" }, { value: "invert", label: "Inverted colors" }] },
    { key: "strength", label: "Strength", type: "number", default: 100, min: 10, max: 100, step: 5, unit: "%" },
    { key: "when", label: "When", type: "select", default: "always", options: [{ value: "always", label: "All the time" }, { value: "evening", label: "Evening and night (7 PM to 7 AM)" }] },
  ],
  apply(settings, ctx) {
    const s = settings.strength / 100;
    const F = {
      grayscale: `grayscale(${s})`,
      sepia: `sepia(${s}) saturate(${(1 - s * 0.2).toFixed(2)})`,
      dim: `brightness(${(1 - s * 0.55).toFixed(2)})`,
      invert: `invert(${s}) hue-rotate(${Math.round(180 * s)}deg)`,
    };
    const css = settings.mode === "night"
      ? `.wh-tint-night { position: fixed; left: 0; top: 0; right: 0; bottom: 0; pointer-events: none; z-index: 2147482990; background: rgba(255, 138, 36, ${(0.42 * s).toFixed(3)}); mix-blend-mode: multiply; }`
      : `#screen, #notifications { filter: ${F[settings.mode] || F.grayscale}; }`;
    const style = ctx.css("");
    let night = null, on = null;
    const now = () => (window.State && typeof State.now === "function" ? State.now() : new Date());
    function check() {
      const h = now().getHours();
      const want = settings.when !== "evening" || h >= 19 || h < 7;
      if (want === on) return;
      on = want;
      style.update(want ? css : "");
      if (settings.mode === "night") {
        if (want && !night) { night = document.createElement("div"); night.className = "wh-tint-night"; night.setAttribute("aria-hidden", "true"); document.body.appendChild(night); }
        if (!want && night) { night.remove(); night = null; }
      }
      ctx.log(want ? "Filter on: " + settings.mode + " " + settings.strength + "%." : "Waiting for the evening (7 PM).");
    }
    check();
    ctx.interval(check, 30000);
    return function cleanup() { if (night) night.remove(); night = null; };
  },
});
