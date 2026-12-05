/* Windhawk mods for Windows 12 — taskbar & shell.

   Each block below is ONE self-contained mod: `window.Windhawk && Windhawk.registerMod({ ... });`
   The runtime (js/windhawk.js) runs a mod while it is installed + turned on (and Safe mode is off),
   gives it a ctx — ctx.css / ctx.on / ctx.observe / ctx.interval / ctx.timeout / ctx.onDesktop /
   ctx.onCleanup / ctx.patch / ctx.log / ctx.taskbar() — and undoes everything when it is turned
   off or uninstalled. A mod that throws is turned off with a notification; the sim keeps running.

   The mod code is original, written for this simulation; author names are generic handles.
   Real Windows 12 sim class names used here: .taskbar (.tb-float), .tb-dock, .tb-apps > .tb-btn
   (.start, .wx-tv-btn, [data-open] pins, [data-app] running), .tb-search, .tb-widgets, .tb-copilot,
   .tb-tray (.tb-qs, #tbClock.tb-clock, .sh2-bell), .start-menu.sm12, .search-panel, .win, .desk-ctx …

   Shared between mods (CSS custom properties): "Taskbar position" sets --wh-tbp on :root (how far down a
   top taskbar reaches); "Start menu styler" sets --wh-sm-ava: 0px on .start-menu when it hides the account
   picture, so a top taskbar's Start can sit closer. Other mods find a top taskbar with
   taskbar.offsetTop < screen height / 2 (offsetTop ignores the auto-hide slide transform).

   To add a mod: append another block at the end of this file (or in another windhawk-mods-*.js). */

// ---------------------------------------------------------------------------------------------
//  Taskbar height and icon size
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "taskbar-height",
  name: "Taskbar height and icon size",
  author: "w12-community",
  version: "1.2.0",
  updated: "2026-10-14",
  category: "Taskbar",
  description: "Make the taskbar taller or slimmer and choose how big its icons are.",
  installs: 412300,
  rating: 4.7,
  readme: `## Taskbar height and icon size

Resize the Windows 12 taskbar dock and the icons in it.

- **Taskbar height** — the height of the dock. Windows 12 uses **56 px**.
- **Icon size** — the size of every app icon on the taskbar. Windows 12 uses **26 px**.
- **Space between buttons** — the gap between app buttons.

The Start menu and the notification toasts move up or down with the taskbar, so nothing overlaps.

### Tips
- A slim taskbar (44–48 px) with 22 px icons gives you more room on small screens.
- Big icons (36 px and up) are easier to tap on a touch screen.
- Works with the Windows 10 theme's full-width taskbar too (icon size and height).`,
  changelog: [
    { version: "1.2.0", date: "2026-10-14", notes: ["Start menu and toasts now follow the taskbar height.", "New setting: space between buttons."] },
    { version: "1.1.0", date: "2026-07-02", notes: ["Support for the Windows 10 theme's taskbar.", "Labelled taskbar buttons keep their width."] },
    { version: "1.0.0", date: "2026-03-18", notes: ["First release."] },
  ],
  settings: [
    { key: "height", label: "Taskbar height", type: "number", default: 64, min: 40, max: 88, step: 2, unit: "px", description: "Height of the taskbar dock. Windows 12 uses 56." },
    { key: "iconSize", label: "Icon size", type: "number", default: 32, min: 16, max: 44, step: 1, unit: "px", description: "Windows 12 uses 26." },
    { key: "spacing", label: "Space between buttons", type: "number", default: 4, min: 0, max: 16, step: 1, unit: "px" },
  ],
  apply(settings, ctx) {
    const H = settings.height, I = settings.iconSize, gap = settings.spacing;
    const B = Math.max(I + 4, Math.min(H - 8, I + 14));     // square button around each icon
    const pv = Math.max(0, Math.floor((H - 2 - B) / 2));    // dock padding above / below the buttons
    const d = H - 56;                                        // change from the stock height
    const R = (n) => Math.round(n);
    const css = `
      /* floating Windows 12 dock (default) */
      body:not(.era-win10) .taskbar.tb-float:not(.tb-compact) { height: ${H + 14}px; }
      body:not(.era-win10) .taskbar .tb-dock { padding-top: ${pv}px; padding-bottom: ${pv}px; }
      .taskbar .tb-apps { gap: ${gap}px; }
      .taskbar .tb-apps > .tb-btn { height: ${B}px; }
      .taskbar .tb-apps > .tb-btn:not(.pz-lbl):not(.wh-tbl) { width: ${B}px; }
      .taskbar .tb-btn .ico-wrap, .taskbar .tb-btn .ico-wrap > .ico-img, .taskbar .tb-btn .ico-wrap > .ico-fallback,
      .taskbar .tb-copilot .ico-wrap, .taskbar .tb-copilot .ico-wrap > .ico-img, .taskbar .tb-copilot .ico-wrap > .ico-fallback { width: ${I}px !important; height: ${I}px !important; }
      .taskbar .tb-btn.wx-tv-btn > svg { width: ${R(I * 1.1)}px; height: ${R(I * 1.1)}px; }
      .taskbar .tb-btn .pz-tb-ic { width: ${I + 2}px; height: ${I + 2}px; }
      .taskbar .tb-btn .pz-tb-ic > * { max-width: ${I + 2}px; max-height: ${I + 2}px; }
      body:not(.era-win10) .taskbar .tb-search { height: ${B}px; border-radius: ${R(B / 2)}px; }
      .taskbar .tb-search-ic, .taskbar .tb-search-ic svg, .taskbar .tb-search-ic .ico-wrap, .taskbar .tb-search-ic .ico-fallback { width: ${R(I * 0.72)}px !important; height: ${R(I * 0.72)}px !important; }
      body:not(.era-win10) .taskbar .tb-copilot { width: ${H - 10}px; height: ${H - 10}px; }
      body:not(.era-win10) .taskbar .tb-widgets { height: ${H - 10}px; border-radius: ${R((H - 10) / 2)}px; }
      body:not(.era-win10) .taskbar .tb-tray { bottom: ${R(14 + d / 2)}px; }
      ${d ? `body:not(.era-win10) .start-menu, body:not(.era-win10) .search-panel, #notifications { bottom: ${56 + d}px; }` : ""}
      /* Windows 10 theme: full-width bar */
      body.era-win10 .taskbar.tb-float, body.era-win10 .tb-dock, body.era-win10 .taskbar .tb-btn,
      body.era-win10 .taskbar .tb-btn.start, body.era-win10 .tb-tray { height: ${Math.max(36, H - 8)}px; }
    `;
    ctx.css(css);
    ctx.log("Taskbar " + H + " px high, icons " + I + " px.");
    // Let the taskbar re-check which buttons fit (overflow "…" button).
    const relayout = () => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} };
    ctx.timeout(relayout, 30);
    return function cleanup() { setTimeout(relayout, 30); };
  },
});

// ---------------------------------------------------------------------------------------------
//  Taskbar clock customization
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "taskbar-clock",
  name: "Taskbar clock customization",
  author: "taskbar-tinkerer",
  version: "1.4.1",
  updated: "2026-11-02",
  category: "Taskbar",
  description: "Seconds, 24-hour time, the weekday, other date formats and an extra line of your own text.",
  installs: 356800,
  rating: 4.8,
  readme: `## Taskbar clock customization

Change what the clock in the corner of the taskbar shows.

- **Show seconds** — the clock ticks every second.
- **Hour format** — follow Windows, or force 12-hour / 24-hour time.
- **Weekday** — add *Wed* or *Wednesday* in front of the date.
- **Date format** — Windows default, \`Dec 2, 2026\`, \`2026-12-02\` (ISO) or \`02.12.2026\`, or no date at all.
- **Extra line** — a third line with any short text, like a reminder or your name.
- **Text size** and **Bold time**.

Turning the mod off puts the stock clock back right away.

> The clock still opens the notification center when you tap it.`,
  changelog: [
    { version: "1.4.1", date: "2026-11-02", notes: ["Fixed the clock missing a second now and then."] },
    { version: "1.4.0", date: "2026-09-21", notes: ["New: extra line of your own text.", "New: text size and bold time."] },
    { version: "1.3.0", date: "2026-06-08", notes: ["New date formats: ISO and day.month.year."] },
    { version: "1.0.0", date: "2026-02-11", notes: ["First release: seconds, weekday, 24-hour time."] },
  ],
  settings: [
    { key: "showSeconds", label: "Show seconds", type: "boolean", default: true },
    { key: "hourFormat", label: "Hour format", type: "select", default: "system", options: [{ value: "system", label: "Follow Windows" }, { value: "12", label: "12-hour (1:05 PM)" }, { value: "24", label: "24-hour (13:05)" }] },
    { key: "weekday", label: "Weekday", type: "select", default: "short", options: [{ value: "none", label: "Don't show" }, { value: "short", label: "Short (Wed)" }, { value: "long", label: "Long (Wednesday)" }] },
    { key: "dateFormat", label: "Date format", type: "select", default: "system", options: [{ value: "system", label: "Windows default (12/2/2026)" }, { value: "long", label: "Month name (Dec 2, 2026)" }, { value: "iso", label: "ISO (2026-12-02)" }, { value: "dmy", label: "Day first (02.12.2026)" }, { value: "none", label: "Don't show a date" }] },
    { key: "extraLine", label: "Extra line", type: "string", default: "", placeholder: "Like: Focus time", description: "Shown under the date. Leave it empty to hide it." },
    { key: "textSize", label: "Text size", type: "number", default: 100, min: 70, max: 130, step: 5, unit: "%" },
    { key: "boldTime", label: "Bold time", type: "boolean", default: false },
  ],
  apply(settings, ctx) {
    const pad = (n) => String(n).padStart(2, "0");
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const now = () => (window.State && typeof State.now === "function" ? State.now() : new Date());
    const use24 = () => settings.hourFormat === "24" || (settings.hourFormat === "system" && !!(State.data.clock && State.data.clock.format24));
    // On a narrow taskbar (an iPad in portrait) a long clock would slide the tray over Copilot and
    // the dock. These steps shorten it, in order, until it fits; the clock grows back when there
    // is room again (wider screen, fewer tray icons).
    const STEPS = [
      (s) => { if (s.weekday === "long") s.weekday = "short"; },
      (s) => { if (s.dateFormat === "long") s.dateFormat = "system"; },
      (s) => { s.weekday = "none"; },
      (s) => { if (s.dateFormat !== "none") s.dateFormat = "md"; },
      (s) => { s.showSeconds = false; },
    ];
    let level = 0;
    const eff = () => { const s = Object.assign({}, settings); for (let i = 0; i < level; i++) STEPS[i](s); return s; };
    function timeText(d, s) {
      const m = pad(d.getMinutes()), sec = s.showSeconds ? ":" + pad(d.getSeconds()) : "";
      if (use24()) return pad(d.getHours()) + ":" + m + sec;
      const h = d.getHours();
      return (h % 12 || 12) + ":" + m + sec + " " + (h >= 12 ? "PM" : "AM");
    }
    function dateText(d, s) {
      let ds = "";
      if (s.dateFormat === "iso") ds = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
      else if (s.dateFormat === "dmy") ds = pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
      else if (s.dateFormat === "long") ds = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
      else if (s.dateFormat === "md") ds = d.toLocaleDateString(undefined, { month: "numeric", day: "numeric" });
      else if (s.dateFormat !== "none") ds = d.toLocaleDateString(undefined, { month: "numeric", day: "numeric", year: "numeric" });
      const wd = s.weekday === "none" ? "" : d.toLocaleDateString("en-US", { weekday: s.weekday });
      return [wd, ds].filter(Boolean).join(s.dateFormat === "long" ? ", " : " ");
    }
    function html() {
      const d = now(), s = eff(), out = [`<span class="wh-clk-time">${esc(timeText(d, s))}</span>`];
      const dt = dateText(d, s); if (dt) out.push(`<span class="wh-clk-date">${esc(dt)}</span>`);
      const x = String(settings.extraLine || "").trim(); if (x) out.push(`<span class="wh-clk-x">${esc(x)}</span>`);
      return out.join("<br>");
    }
    const three = !!String(settings.extraLine || "").trim();
    ctx.css(`
      .taskbar .tb-tray .tb-clock.wh-clk { font-size: ${settings.textSize}%; white-space: nowrap; line-height: ${three ? 1.04 : 1.18}; font-variant-numeric: tabular-nums; ${three ? "padding-top: 2px; padding-bottom: 2px;" : ""} }
      .taskbar .tb-clock.wh-clk .wh-clk-time { font-weight: ${settings.boldTime ? 650 : 400}; }
      .taskbar .tb-clock.wh-clk .wh-clk-x { display: inline-block; max-width: 11em; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; font-size: .84em; opacity: .85; }
    `);
    const vis = (e) => !!(e && e.offsetParent && e.getBoundingClientRect().width > 0);
    const relayoutNow = () => { try { if (window.Personalize && Personalize.layoutTaskbar) Personalize.layoutTaskbar(); else window.dispatchEvent(new Event("resize")); } catch (e) {} };
    // Space left between the tray and the smallest the dock can get (every app button moved into
    // the "..." menu), keeping room for one app button.
    function room(tb) {
      if (tb.offsetHeight > tb.offsetWidth || tb.classList.contains("tb-classic") || document.body.classList.contains("era-win10")) return 1;
      const tray = tb.querySelector(".tb-tray"), dock = tb.querySelector(".tb-dock"), apps = tb.querySelector(".tb-apps");
      if (!vis(tray) || !vis(dock) || !apps) return 1;
      const first = [...tray.children].find(vis);
      const limit = (first || tray).getBoundingClientRect().left - 10;
      const cs = getComputedStyle(apps), gap = parseFloat(cs.columnGap || cs.gap) || 4;
      let removable = 0, ovf = false;
      apps.querySelectorAll(":scope > .tb-btn").forEach((b) => {
        if (b.classList.contains("pz-ovf-btn")) { ovf = vis(b); return; }
        if (b.classList.contains("start") || b.classList.contains("wx-tv-btn") || !vis(b)) return;
        removable += b.offsetWidth + gap;
      });
      const dr = dock.getBoundingClientRect().right;
      let right = dr - removable + (ovf ? 0 : 44 + gap);
      const cop = tb.querySelector(".tb-copilot");
      if (vis(cop)) right += cop.getBoundingClientRect().right - dr;
      return limit - right - 48;
    }
    // The clock must also stay inside the taskbar's height (an extra line, a big text size).
    function fitHeight(tb, clock) {
      clock.style.removeProperty("font-size");
      if (tb.offsetHeight > tb.offsetWidth) return;
      const t = tb.getBoundingClientRect();
      for (let k = 0; k < 8; k++) {
        const r = clock.getBoundingClientRect();
        if (r.top >= t.top + 1 && r.bottom <= t.bottom - 1) return;
        clock.style.fontSize = Math.round(settings.textSize * (0.92 - k * 0.06)) + "%";
      }
    }
    // The taskbar redraws its clock every second; repaint ours right after it (before the next
    // frame) and on our own 250 ms tick so the seconds stay exact.
    ctx.onDesktop((taskbar) => {
      const clock = taskbar.querySelector(".tb-clock"); if (!clock) return undefined;
      const tray = taskbar.querySelector(".tb-tray");
      let want = "", seen = "", trayW = -1;
      const paint = () => {
        if (!clock.isConnected) return;
        const h = html();
        if (h === want && clock.innerHTML === seen) return;
        clock.innerHTML = h; want = h; seen = clock.innerHTML;
      };
      const fit = () => {
        if (!clock.isConnected) return;
        level = 0; paint();
        fitHeight(taskbar, clock);
        while (level < STEPS.length && room(taskbar) < 0) { level++; paint(); }
        trayW = tray ? tray.offsetWidth : 0;
        relayoutNow();
      };
      clock.classList.add("wh-clk");
      fit();
      const mo = ctx.observe(clock, { childList: true, characterData: true, subtree: true }, paint);
      const t = ctx.interval(paint, 250);
      // Re-fit when the tray changes width (other tray icons, the time growing a digit) or the screen resizes.
      let ro = null, q = 0;
      const later = () => { if (!q) q = ctx.timeout(() => { q = 0; fit(); }, 40); };
      if (tray && window.ResizeObserver) { ro = new ResizeObserver(() => { if (tray.offsetWidth !== trayW) later(); }); ro.observe(tray); }
      ctx.on(window, "resize", later);
      return () => {
        if (mo) mo.disconnect(); clearInterval(t); if (ro) ro.disconnect();
        clock.classList.remove("wh-clk"); clock.style.removeProperty("font-size");
        if (clock.isConnected && window.State && State.formatClock) clock.innerHTML = State.formatClock() + "<br>" + State.formatDate();
        setTimeout(relayoutNow, 30);
      };
    });
    ctx.log("Clock: " + (settings.showSeconds ? "seconds on" : "no seconds") + ", " + settings.hourFormat + " hour format, date " + settings.dateFormat + ".");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Disable rounded corners
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "disable-rounded-corners",
  name: "Disable rounded corners",
  author: "ramen-labs-sim",
  version: "1.1.0",
  updated: "2026-08-27",
  category: "Windows",
  description: "Square corners for windows, menus, flyouts and the Start menu — a sharper, classic look.",
  installs: 287500,
  rating: 4.5,
  readme: `## Disable rounded corners

Turns the rounded corners of Windows 12 into square ones.

Choose what to square off:

1. **Windows** — every app window.
2. **Start menu and search** — the Start menu, its cards and the search panel.
3. **Flyouts** — Quick settings, the notification center, widgets, notifications and tray flyouts.
4. **Menus** — right-click menus, jump lists and File Explorer menus.
5. **Taskbar** — the dock, the search box and the buttons (off by default).

Maximized and snapped windows are already square, so they don't change.`,
  changelog: [
    { version: "1.1.0", date: "2026-08-27", notes: ["Choose each part separately.", "Covers File Explorer menus and tray flyouts."] },
    { version: "1.0.0", date: "2026-04-30", notes: ["First release."] },
  ],
  settings: [
    { key: "windows", label: "Windows", type: "boolean", default: true },
    { key: "startMenu", label: "Start menu and search", type: "boolean", default: true },
    { key: "flyouts", label: "Flyouts and notifications", type: "boolean", default: true, description: "Quick settings, notification center, widgets, toasts and tray flyouts." },
    { key: "menus", label: "Menus", type: "boolean", default: true, description: "Right-click menus, jump lists and File Explorer menus." },
    { key: "taskbar", label: "Taskbar", type: "boolean", default: false, description: "The dock, the search box and the taskbar buttons." },
  ],
  apply(settings, ctx) {
    const sel = [];
    if (settings.windows) sel.push(".win", ".win > .win-titlebar", ".wx-snap-preview");
    if (settings.startMenu) sel.push(".start-menu", ".start-menu .sm12-card", ".start-menu .sm12-search", ".start-menu .sm12-pill", ".start-menu .sm12-app", ".start-menu .sm12-ib",
      ".search-panel", ".search-panel .sp-bar", ".search-panel .sp-row", ".search-panel .sp-know");
    if (settings.flyouts) sel.push(".qs-panel", ".qs-panel .qs-tile", ".sh2-nc", ".sh2-wb", ".widgets-panel", ".notif", ".notif-panel", ".notif-item",
      ".ptz-fly", ".wh-fly", ".wh-fly-r", ".pz-ovf-fly", ".rl-fly", ".il2-fly", ".cast-flyout", ".pt-fly");
    if (settings.menus) sel.push(".desk-ctx", ".desk-ctx button", ".jumplist", ".jumplist button", ".tb-layoutmenu", ".tb-layoutmenu button", ".start-ctx", ".start-powmenu",
      ".fx-pop", ".fx12-pop", ".files-pop", ".sh2-menu", ".ptz-menu", ".tbp-ctx", ".dx-menu");
    if (settings.taskbar) sel.push(".taskbar", ".taskbar .tb-dock", ".taskbar .tb-search", ".taskbar .tb-widgets", ".taskbar .tb-copilot", ".taskbar .tb-btn", ".taskbar .tb-qs", ".taskbar .tb-clock", ".taskbar .sh2-bell");
    if (sel.length) ctx.css(sel.join(",\n") + " { border-radius: 0 !important; }");
    ctx.log("Square corners on " + sel.length + " kinds of elements.");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Transparent taskbar
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "transparent-taskbar",
  name: "Transparent taskbar",
  author: "w12-community",
  version: "2.0.2",
  updated: "2026-11-19",
  category: "Taskbar",
  description: "See your wallpaper through the taskbar. Set how see-through it is and how much it blurs.",
  installs: 523900,
  rating: 4.6,
  readme: `## Transparent taskbar

Makes the taskbar dock see-through so your wallpaper shows behind it.

- **Opacity** — 0% is fully clear, 100% is solid.
- **Blur** — how much the wallpaper behind the taskbar is blurred. 0 turns blur off.
- **Show border** and **Show shadow** — keep or remove the outline and drop shadow.
- **Widgets and Copilot buttons too** — make the round buttons on each side match.

Works in light and dark mode, and with the Windows 10 theme's full-width taskbar.`,
  changelog: [
    { version: "2.0.2", date: "2026-11-19", notes: ["The search box stays readable at low opacity."] },
    { version: "2.0.0", date: "2026-08-03", notes: ["Separate opacity and blur settings.", "Border and shadow options."] },
    { version: "1.0.0", date: "2026-01-25", notes: ["First release."] },
  ],
  settings: [
    { key: "opacity", label: "Opacity", type: "number", default: 15, min: 0, max: 100, step: 5, unit: "%" },
    { key: "blur", label: "Blur", type: "number", default: 6, min: 0, max: 40, step: 1, unit: "px" },
    { key: "border", label: "Show border", type: "boolean", default: true },
    { key: "shadow", label: "Show shadow", type: "boolean", default: false },
    { key: "buttons", label: "Widgets and Copilot buttons too", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const a = Math.max(0, Math.min(1, settings.opacity / 100));
    const t = [".taskbar .tb-dock"].concat(settings.buttons ? [".taskbar .tb-widgets", ".taskbar .tb-copilot"] : []);
    // The floating Windows 12 dock (and the round buttons beside it); the Windows 10 theme's
    // full-width bar is handled on its own below.
    const list = (prefix) => t.map((s) => prefix + s).join(", ");
    const blur = settings.blur > 0 ? `blur(${settings.blur}px) saturate(1.2)` : "none";
    const search = Math.min(1, a + 0.35).toFixed(2);
    ctx.css(`
      ${list("body:not(.era-win10) ")} { background: rgba(243, 243, 243, ${a}) !important; -webkit-backdrop-filter: ${blur} !important; backdrop-filter: ${blur} !important; }
      ${list("body.dark:not(.era-win10) ")} { background: rgba(32, 32, 32, ${a}) !important; }
      body:not(.era-win10) .taskbar .tb-dock .tb-search { background: rgba(255, 255, 255, ${search}) !important; }
      body.dark:not(.era-win10) .taskbar .tb-dock .tb-search { background: rgba(43, 43, 43, ${search}) !important; }
      body.era-win10 .taskbar.tb-float, .taskbar:not(.tb-float) { background: rgba(22, 24, 30, ${a}) !important; -webkit-backdrop-filter: ${blur} !important; backdrop-filter: ${blur} !important; }
      ${settings.border ? "" : `${list("body:not(.era-win10) ")} { border-color: transparent !important; }`}
      ${settings.shadow ? "" : `${list("body:not(.era-win10) ")} { box-shadow: none !important; }`}
    `);
    ctx.log("Opacity " + settings.opacity + "%, blur " + settings.blur + " px.");
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Hide taskbar buttons
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "hide-taskbar-buttons",
  name: "Hide taskbar buttons",
  author: "taskbar-tinkerer",
  version: "1.3.0",
  updated: "2026-09-30",
  category: "Taskbar",
  description: "Remove Search, Task View, Widgets, Copilot or the notification bell from the taskbar.",
  installs: 298100,
  rating: 4.4,
  readme: `## Hide taskbar buttons

Clean up the taskbar by hiding the buttons you don't use.

- **Search** — show the full box, only the magnifier icon, or hide it.
- **Task View** — the button next to Start.
- **Widgets** — the weather button on the left.
- **Copilot** — the round button right of the dock.
- **Notification bell** — the bell next to the clock.

Hidden buttons still work from the keyboard: Ctrl+Alt+Up opens Task View, and tapping the clock opens notifications.`,
  changelog: [
    { version: "1.3.0", date: "2026-09-30", notes: ["Search can show just its icon.", "New: hide the notification bell."] },
    { version: "1.2.0", date: "2026-05-14", notes: ["New: hide Copilot."] },
    { version: "1.0.0", date: "2026-02-20", notes: ["First release."] },
  ],
  settings: [
    { key: "search", label: "Search", type: "select", default: "hide", options: [{ value: "show", label: "Show the search box" }, { value: "icon", label: "Icon only" }, { value: "hide", label: "Hide" }] },
    { key: "taskView", label: "Hide Task View", type: "boolean", default: true },
    { key: "widgets", label: "Hide Widgets (weather)", type: "boolean", default: false },
    { key: "copilot", label: "Hide Copilot", type: "boolean", default: true },
    { key: "bell", label: "Hide the notification bell", type: "boolean", default: false },
  ],
  apply(settings, ctx) {
    const rules = [];
    if (settings.search === "hide") rules.push(".taskbar .tb-search { display: none !important; }");
    if (settings.search === "icon") rules.push(".taskbar .tb-search .tb-search-lbl { display: none !important; }", ".taskbar .tb-search { padding: 0 11px !important; }");
    if (settings.taskView) rules.push(".taskbar .tb-btn.wx-tv-btn { display: none !important; }");
    if (settings.widgets) rules.push(".taskbar .tb-widgets { display: none !important; }");
    if (settings.copilot) rules.push(".taskbar .tb-copilot { display: none !important; }");
    if (settings.bell) rules.push(".taskbar .sh2-bell { display: none !important; }");
    ctx.css(rules.join("\n"));
    const relayout = () => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} };
    ctx.timeout(relayout, 30);
    ctx.log(rules.length ? "Hiding " + rules.length + " taskbar item(s)." : "Nothing hidden — every option is off.");
    return function cleanup() { setTimeout(relayout, 30); };
  },
});

// ---------------------------------------------------------------------------------------------
//  Taskbar labels
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "taskbar-labels",
  name: "Taskbar labels",
  author: "ramen-labs-sim",
  version: "1.0.3",
  updated: "2026-10-28",
  category: "Taskbar",
  description: "Show each running app's window title next to its taskbar icon, like classic Windows.",
  installs: 189400,
  rating: 4.6,
  readme: `## Taskbar labels

Shows the title of the app's window next to its icon on the taskbar, so you can tell windows apart at a glance.

- **Label width** — longer titles are cut off with "…".
- **Text size** — the size of the labels.
- **Only the focused window** — label just the window you're using.
- **Text color** — follow the Windows theme, or force light or dark text.

Pinned apps that aren't running keep a plain icon. When several windows of one app share a button, the label shows the one on top.

If you set *Combine taskbar buttons* to **Never** in Settings › Personalization › Taskbar, Windows 12 adds its own labels; this mod then only applies the width and text size to them.`,
  changelog: [
    { version: "1.0.3", date: "2026-10-28", notes: ["Labels follow window titles that change, like browser tabs.", "New: text color, for see-through taskbars."] },
    { version: "1.0.2", date: "2026-08-12", notes: ["Works with Windows 12's own labels (Combine: Never)."] },
    { version: "1.0.0", date: "2026-06-21", notes: ["First release."] },
  ],
  settings: [
    { key: "maxWidth", label: "Label width", type: "number", default: 140, min: 60, max: 320, step: 10, unit: "px", description: "The longest a label can be." },
    { key: "fontSize", label: "Text size", type: "number", default: 13, min: 10, max: 16, step: 1, unit: "px" },
    { key: "focusedOnly", label: "Only the focused window", type: "boolean", default: false },
    { key: "textColor", label: "Text color", type: "select", default: "auto", description: "Light text reads better on a see-through taskbar over a dark wallpaper.", options: [{ value: "auto", label: "Follow the Windows theme" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }] },
  ],
  apply(settings, ctx) {
    const SKIP = ["start", "wx-tv-btn", "pz-ovf-btn"];
    const onDesk = (e) => !window.WinX || typeof WinX.onActive !== "function" || WinX.onActive(e);
    const z = (e) => +e.win.style.zIndex || 0;
    function focusedBtn() {
      const ws = (WM.windows ? WM.windows() : []).filter((e) => e.win.style.display !== "none" && onDesk(e)).sort((a, b) => z(b) - z(a));
      return ws[0] ? ws[0].taskBtn : null;
    }
    function titleFor(btn) {
      const info = WM.taskBtnApp ? WM.taskBtnApp(btn) : null;
      const ents = info && info.entries ? info.entries.filter(onDesk) : [];
      if (!ents.length) return "";
      const shown = ents.filter((e) => e.win.style.display !== "none");
      const top = (shown.length ? shown : ents).slice().sort((a, b) => z(b) - z(a))[0];
      const t = top.win.querySelector(".win-titlebar .t-text");
      return ((t && t.textContent) || top.title || "").trim();
    }
    const W = settings.maxWidth, F = settings.fontSize;
    const LIGHT = "color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, .55);", DARK = "color: #1b1b1b; text-shadow: 0 0 4px rgba(255, 255, 255, .7);";
    const color = settings.textColor === "light" ? LIGHT : settings.textColor === "dark" ? DARK : "color: var(--text);";
    // Fitting: wide labels can push the dock or Copilot under the tray (narrow screens, an iPad in
    // portrait). After labelling, the taskbar re-checks which buttons fit; if the dock still runs
    // into the tray, labels get narrower step by step, then only the focused window keeps one,
    // then none. A change in windows, titles or screen size starts again from the full width.
    let cap = W, mode = settings.focusedOnly ? 1 : 0, sig = "";
    const vis = (e) => !!(e && e.offsetParent && e.getBoundingClientRect().width > 0);
    function overlap(tb) {
      const tray = tb.querySelector(".tb-tray"); if (!vis(tray) || tb.offsetHeight > tb.offsetWidth) return -1;
      const first = [...tray.children].find(vis);
      const limit = (first || tray).getBoundingClientRect().left - 10;
      const dock = tb.querySelector(".tb-dock"), cop = tb.querySelector(".tb-copilot");
      const right = Math.max(vis(dock) ? dock.getBoundingClientRect().right : 0, vis(cop) ? cop.getBoundingClientRect().right : 0);
      return right - limit;
    }
    const relayoutNow = () => { try { if (window.Personalize && Personalize.layoutTaskbar) Personalize.layoutTaskbar(); else window.dispatchEvent(new Event("resize")); } catch (e) {} };
    function label(tb, apps) {
      const fb = mode >= 1 ? focusedBtn() : null;
      tb.style.setProperty("--wh-tbl-w", cap + "px");
      apps.querySelectorAll(":scope > .tb-btn").forEach((btn) => {
        if (SKIP.some((c) => btn.classList.contains(c))) return;
        let title = btn.classList.contains("pz-lbl") ? "" : titleFor(btn);   // Windows 12 labels it itself
        if (mode >= 2 || (mode === 1 && btn !== fb)) title = "";
        const mine = btn.querySelectorAll(".wh-tbl-t");
        if (!title) {
          mine.forEach((n) => n.remove());
          if (btn.classList.contains("wh-tbl")) btn.classList.remove("wh-tbl");
          return;
        }
        let lab = btn.querySelector(":scope > .wh-tbl-t");
        mine.forEach((n) => { if (n !== lab) n.remove(); });
        if (!lab) { lab = document.createElement("span"); lab.className = "wh-tbl-t"; btn.appendChild(lab); }
        if (lab.textContent !== title) lab.textContent = title;
        if (!btn.classList.contains("wh-tbl")) btn.classList.add("wh-tbl");
      });
    }
    function signature(tb, apps) {
      const fb = focusedBtn();
      const tray = tb.querySelector(".tb-tray");
      return [innerWidth, innerHeight, tray ? tray.offsetWidth : 0, tb.classList.contains("tb-classic") ? 1 : 0].join(",") + "|" +
        [...apps.querySelectorAll(":scope > .tb-btn")].map((b) => (b === fb ? "*" : "") + (SKIP.some((c) => b.classList.contains(c)) ? "-" : titleFor(b))).join("|");
    }
    function sync(force) {
      const tb = ctx.taskbar(), apps = tb && tb.querySelector(".tb-apps"); if (!apps) return;
      const sg = signature(tb, apps);
      const fresh = force === true || sg !== sig;
      if (fresh) { cap = W; mode = settings.focusedOnly ? 1 : 0; }
      label(tb, apps);
      if (fresh) relayoutNow();
      for (let n = 0; n < 30 && overlap(tb) > 0; n++) {
        if (cap > 56) cap = Math.max(56, cap - 24);
        else if (mode < 2) { mode++; cap = W; }
        else break;
        label(tb, apps); relayoutNow();
      }
      sig = signature(tb, apps);
    }
    let queued = 0;
    const later = () => { if (!queued) queued = ctx.timeout(() => { queued = 0; sync(); }, 16); };
    ctx.on(window, "resize", () => { sig = ""; later(); });
    ctx.css(`
      .taskbar .tb-apps > .tb-btn.wh-tbl { width: auto !important; min-width: 40px; padding: 0 12px 0 7px; gap: 7px; justify-content: flex-start; }
      .taskbar .tb-btn.wh-tbl > .wh-tbl-t { max-width: var(--wh-tbl-w, ${W}px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: ${F}px; line-height: 1.2; ${color} pointer-events: none; }
      .taskbar .tb-btn.pz-lbl .pz-tb-lbl { ${settings.textColor === "auto" ? "" : color} }
      .taskbar .tb-btn.pz-lbl { max-width: ${W + 50}px; }
      .taskbar .tb-btn.pz-lbl .pz-tb-lbl { max-width: ${W}px; font-size: ${F}px; }
      body.era-win10 .taskbar .tb-btn.wh-tbl > .wh-tbl-t { color: #fff; }
      .pz-ovf-fly .wh-tbl-t { display: none; }
    `);
    ctx.onDesktop((taskbar) => {
      const apps = taskbar.querySelector(".tb-apps");
      if (apps) ctx.observe(apps, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }, later);
      sig = ""; sync(true);
      return () => {
        taskbar.querySelectorAll(".wh-tbl-t").forEach((n) => n.remove());
        taskbar.querySelectorAll(".wh-tbl").forEach((b) => b.classList.remove("wh-tbl"));
        taskbar.style.removeProperty("--wh-tbl-w");
      };
    });
    ctx.interval(sync, 1000);   // window titles change (browser tabs, documents)
    const relayout = () => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} };
    ctx.log("Labels up to " + W + " px wide" + (settings.focusedOnly ? ", focused window only." : "."));
    return function cleanup() {
      document.querySelectorAll(".wh-tbl-t").forEach((n) => n.remove());
      document.querySelectorAll(".tb-btn.wh-tbl").forEach((b) => b.classList.remove("wh-tbl"));
      setTimeout(relayout, 30);
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Taskbar position
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "taskbar-position",
  name: "Taskbar position",
  author: "taskbar-tinkerer",
  version: "1.3.0",
  updated: "2026-11-24",
  category: "Taskbar",
  description: "Move the taskbar to the top of the screen. Start, flyouts and maximized windows follow it.",
  installs: 268400,
  rating: 4.5,
  readme: `## Taskbar position

Put the taskbar at the **top** of the screen, like a menu bar, or keep it at the bottom.

When the taskbar is at the top:
- **Start**, **Search**, **Quick settings**, the **notification center**, **widgets**, jump lists and tray flyouts open just below it.
- **Maximized windows** start below the taskbar, so their title bars stay easy to reach. Snapped windows move down too.
- New windows never open under the taskbar, and a window you drag under it slides back down.
- Desktop icons and app groups move down to make room.
- The empty part of the taskbar lets clicks and taps through to the window behind it.

### Settings
- **Position**: Top, or Bottom (the Windows default).
- **Notification banners at the top**: pop-up notifications show in the top-right corner, under the taskbar.
- **Keep windows below the taskbar**: turn it off to let maximized windows use the space behind the taskbar.

### Works with
- **Taskbar height and icon size**: the space under the taskbar follows its height.
- **Taskbar auto-hide**: the taskbar slides up out of view instead of down.
- **Notification banners position**: if you use it, it decides where banners go.
- The Windows 10 theme's full-width bar.`,
  changelog: [
    { version: "1.3.0", date: "2026-11-24", notes: ["Snapped windows and desktop app groups move below the taskbar.", "Windows dragged under the taskbar slide back down."] },
    { version: "1.2.0", date: "2026-09-09", notes: ["Jump lists, the overflow menu and window previews open below a top taskbar.", "Works with the Windows 10 theme."] },
    { version: "1.0.0", date: "2026-05-02", notes: ["First release: top or bottom."] },
  ],
  settings: [
    { key: "position", label: "Position", type: "select", default: "top", options: [{ value: "top", label: "Top" }, { value: "bottom", label: "Bottom (Windows default)" }] },
    { key: "toastsTop", label: "Notification banners at the top", type: "boolean", default: true, description: "Pop-up notifications show in the top-right corner, under the taskbar." },
    { key: "reserve", label: "Keep windows below the taskbar", type: "boolean", default: true, description: "Maximized and snapped windows start under the taskbar instead of behind it." },
  ],
  apply(settings, ctx) {
    if (settings.position !== "top") {
      ctx.log("The taskbar stays at the bottom.");
      return function cleanup() {};
    }
    // --wh-tbp = how far down the taskbar reaches (measured, so it follows other mods and themes).
    let T = 68;
    const vars = ctx.css(":root { --wh-tbp: 68px; }");
    const ok = "body:not(.kiosk-mode)";
    ctx.css(`
      /* the bar itself */
      ${ok} #screen > .taskbar { top: 0 !important; bottom: auto !important; }
      ${ok} #screen > .taskbar.tb-float { padding-top: 0 !important; padding-bottom: 0 !important; pointer-events: none; }
      ${ok} #screen > .taskbar.tb-float > * { pointer-events: auto; }
      ${ok} #screen > .taskbar:not(.tb-float), body.era-win10 #screen > .taskbar.tb-float { border-top: 0; border-bottom: 1px solid rgba(255, 255, 255, .08); }
      ${ok} #screen > .taskbar .tb-tray, ${ok} #screen > .taskbar .tb-widgets { top: 50% !important; bottom: auto !important; transform: translateY(-50%); }
      /* Start, Search and the flyouts open below it */
      ${ok} .start-menu, ${ok} .search-panel { top: calc(var(--wh-tbp) + 6px) !important; bottom: auto !important; }
      /* Windows 12's account picture sticks out above Start; --wh-sm-ava is 0 when a styler hides it */
      ${ok} .start-menu.sm12 { top: calc(var(--wh-tbp) + 6px + var(--wh-sm-ava, 64px)) !important; max-height: calc(100% - var(--wh-tbp) - 18px - var(--wh-sm-ava, 64px)) !important; }
      @media (max-width: 820px) {
        ${ok} .start-menu.sm12 { top: calc(var(--wh-tbp) + 6px) !important; max-height: calc(100% - var(--wh-tbp) - 18px) !important; }
      }
      ${ok} .qs-panel, ${ok} .notif-panel, ${ok} .widgets-panel, ${ok} .cast-flyout, ${ok} .ptz-fly, ${ok} .rl-fly,
      ${ok} .il2-fly, ${ok} .il2-switch, ${ok} .wh-fly, ${ok} .wh-sv-osd, ${ok} .sh2-nc { top: calc(var(--wh-tbp) + 8px) !important; bottom: auto !important; }
      ${ok} .sh2-nc { max-height: calc(100% - var(--wh-tbp) - 20px) !important; }
      ${ok} .sh2-nc:not(.sh2-open) { transform: translateY(-18px); }
      ${ok} .sh2-wb { top: calc(var(--wh-tbp) + 8px) !important; bottom: 12px !important; }
      ${ok} .jumplist, ${ok} .tb-layoutmenu, ${ok} .pz-ovf-fly { top: calc(var(--wh-tbp) + 6px) !important; bottom: auto !important; max-height: calc(100% - var(--wh-tbp) - 20px) !important; }
      ${ok} .tbp-preview { top: calc(var(--wh-tbp) + 6px) !important; }
      ${ok} .osk { bottom: 12px !important; }
      /* the desktop makes room */
      ${ok} #screen > .desktop > .desktop-icons { top: calc(var(--wh-tbp) + 10px) !important; bottom: 16px !important; }
      ${ok} #screen > .desktop > .desk-appgroup { margin-top: calc(var(--wh-tbp) - 12px); }
      ${ok} #screen > .desktop > .dx-fab { bottom: 16px !important; }
      ${settings.toastsTop ? `${ok} > #notifications { top: calc(var(--wh-tbp) + 8px) !important; bottom: auto !important; flex-direction: column-reverse; }` : ""}
      ${settings.reserve ? `
      ${ok} .win.maximized { top: var(--wh-tbp) !important; height: calc(100% - var(--wh-tbp)) !important; }
      ${ok} .win.wx-snapped { margin-top: var(--wh-tbp); max-height: calc(100% - var(--wh-tbp)); }` : ""}
    `);

    function measure() {
      const tb = ctx.taskbar(); if (!tb || !tb.offsetHeight) return;
      const tr = tb.getBoundingClientRect();
      let b = 0;
      if (document.body.classList.contains("era-win10") || !tb.classList.contains("tb-float")) b = tb.offsetHeight;
      else tb.querySelectorAll(":scope > .tb-dock, :scope > .tb-copilot, :scope > .tb-tray, :scope > .tb-widgets").forEach((n) => {
        if (!n.offsetWidth) return;
        const r = n.getBoundingClientRect();
        b = Math.max(b, r.bottom - tr.top);
      });
      const t = Math.round(b ? (b >= tb.offsetHeight - 1 ? b : b + 6) : tb.offsetHeight);
      if (t !== T && t > 20 && t < 200) { T = t; vars.update(":root { --wh-tbp: " + T + "px; }"); }
    }

    // New windows never open under the taskbar, and a window dragged under it slides back down.
    const moved = new Map();   // win -> { orig, set }
    function keepClear(w) {
      if (!w || !w.classList || !w.classList.contains("win") || w.classList.contains("maximized") || w.classList.contains("wx-snapped")) return;
      if (document.body.classList.contains("kiosk-mode") || w.style.display === "none" || !w.isConnected) return;
      if (w.offsetTop >= T) return;
      const rec = moved.get(w) || { orig: w.style.top };
      w.style.top = T + "px"; rec.set = w.style.top;
      moved.set(w, rec);
    }
    const all = () => {
      moved.forEach((rec, w) => { if (!w.isConnected) moved.delete(w); });   // forget closed windows
      document.querySelectorAll("#screen > .win").forEach(keepClear);
    };
    ctx.onDesktop(() => { measure(); all(); });
    ctx.observe(ctx.screen(), { childList: true }, (muts) => muts.forEach((m) => m.addedNodes.forEach(keepClear)));
    let upT = 0;   // a plain timer: this runs on every pointer release
    ctx.on(window, "pointerup", () => { clearTimeout(upT); upT = setTimeout(() => { try { all(); } catch (e) {} }, 30); });
    ctx.on(window, "resize", measure);
    ctx.interval(() => { measure(); all(); }, 1000);
    ctx.timeout(measure, 60);
    ctx.log("Taskbar at the top. Windows start " + T + " px down.");
    return function cleanup() {
      clearTimeout(upT);
      // Put back windows this mod nudged down, if nothing moved them since.
      moved.forEach((rec, w) => { if (w.isConnected && w.style.top === rec.set) w.style.top = rec.orig; });
      moved.clear();
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Taskbar auto-hide
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "taskbar-autohide",
  name: "Taskbar auto-hide",
  author: "w12-community",
  version: "2.1.0",
  updated: "2026-11-11",
  category: "Taskbar",
  description: "The taskbar slides out of sight when you're not using it. Point at the screen edge or tap the handle to bring it back.",
  installs: 331700,
  rating: 4.6,
  readme: `## Taskbar auto-hide

Gives your apps the whole screen. The taskbar slides away and comes back when you need it.

### Bring it back
- **Mouse**: move the pointer to the very bottom edge of the screen.
- **Touch**: tap or swipe the small **handle** at the bottom of the screen.
- It also shows while Start, Search, Quick settings, the notification center or any taskbar menu is open.

### Settings
- **When to hide**: always, or only while a window is maximized.
- **Hide after**: how long the taskbar waits before it slides away.
- **Slide speed**: 0 makes it disappear at once.
- **Handle**: on touch screens only (automatic), always, or never. Without the handle on a touch screen, tap the bottom edge of the screen.
- **Maximized windows use the full screen**: windows grow into the space the taskbar leaves.

> Works with **Taskbar position**: a taskbar at the top slides up instead of down.`,
  changelog: [
    { version: "2.1.0", date: "2026-11-11", notes: ["Touch handle to bring the taskbar back on tablets.", "Stays up while a jump list or tray flyout is open."] },
    { version: "2.0.0", date: "2026-08-19", notes: ["New: hide only while a window is maximized.", "Maximized windows can use the full screen."] },
    { version: "1.0.0", date: "2026-03-30", notes: ["First release."] },
  ],
  settings: [
    { key: "when", label: "When to hide", type: "select", default: "always", options: [{ value: "always", label: "Always" }, { value: "maximized", label: "Only while a window is maximized" }] },
    { key: "delay", label: "Hide after", type: "number", default: 500, min: 0, max: 3000, step: 100, unit: "ms" },
    { key: "speed", label: "Slide speed", type: "number", default: 220, min: 0, max: 800, step: 20, unit: "ms", description: "How long the slide takes. 0 hides it at once." },
    { key: "handle", label: "Handle", type: "select", default: "auto", description: "A small bar at the screen edge that brings the taskbar back with a tap. With Never on a touch screen, tap the bottom edge of the screen instead.", options: [{ value: "auto", label: "On touch screens" }, { value: "always", label: "Always" }, { value: "never", label: "Never" }] },
    { key: "fullMax", label: "Maximized windows use the full screen", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const touchy = () => { try { return matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0; } catch (e) { return false; } };
    const useHandle = settings.handle === "always" || (settings.handle === "auto" && touchy());
    const sp = settings.speed;
    ctx.css(`
      #screen > .taskbar.wh-ah { transition: transform ${sp}ms cubic-bezier(.2, .8, .2, 1), opacity ${sp}ms ease; }
      #screen > .taskbar.wh-ah.wh-ah-hid { transform: translateY(calc(100% + 6px)); opacity: 0; }
      #screen > .taskbar.wh-ah.wh-ah-top.wh-ah-hid { transform: translateY(calc(-100% - 6px)); }
      #screen > .taskbar.wh-ah.wh-ah-hid, #screen > .taskbar.wh-ah.wh-ah-hid * { pointer-events: none !important; }
      ${settings.fullMax ? "body:not(.kiosk-mode) #screen > .win.maximized { top: 0 !important; height: 100% !important; }" : ""}
      .wh-ah-edge { position: fixed; left: 0; right: 0; bottom: 0; height: 3px; z-index: 9400; display: none; }
      .wh-ah-handle { position: fixed; left: 50%; bottom: 0; z-index: 9401; display: none; width: 160px; height: 30px; margin-left: -80px; padding: 0; border: 0; background: none; cursor: pointer; touch-action: none; -webkit-tap-highlight-color: transparent; }
      .wh-ah-handle > i { position: absolute; left: 50%; bottom: 8px; width: 76px; height: 6px; margin-left: -38px; border-radius: 3px; background: rgba(40, 40, 46, .78); box-shadow: 0 0 0 1.5px rgba(255, 255, 255, .85), 0 2px 8px rgba(0, 0, 0, .35); }
      .wh-ah-edge.wh-ah-touch { height: 24px; }
      .wh-ah-edge.wh-ah-at-top, .wh-ah-handle.wh-ah-at-top { top: 0; bottom: auto; }
      .wh-ah-handle.wh-ah-at-top > i { top: 8px; bottom: auto; }
      .wh-ah-edge.wh-ah-show, .wh-ah-handle.wh-ah-show { display: block; }
      body.kiosk-mode .wh-ah-edge, body.kiosk-mode .wh-ah-handle { display: none !important; }
    `);
    const mk = (cls, html) => { const n = document.createElement(cls === "wh-ah-handle" ? "button" : "div"); n.className = cls; n.innerHTML = html || ""; return n; };
    const edge = mk("wh-ah-edge");
    // No handle on a touch screen: a finger can't hit a 3 px strip, so the edge zone gets taller.
    if (!useHandle && touchy()) edge.classList.add("wh-ah-touch");
    const handle = mk("wh-ah-handle", "<i></i>");
    handle.type = "button"; handle.title = "Show the taskbar"; handle.setAttribute("aria-label", "Show the taskbar");
    const place = () => { const s = ctx.screen(); if (!edge.isConnected) s.appendChild(edge); if (!handle.isConnected) s.appendChild(handle); };

    const FLY = ".start-menu.open, .search-panel.open, #qsPanel, #notifPanel, .sh2-nc.sh2-open, .sh2-wb.sh2-open, .widgets-panel, .jumplist, .tb-layoutmenu, .pz-ovf-fly, .pz-tb-ghost, .wh-fly, .tbp-preview, .tbp-ctx, .ptz-fly, .cast-flyout, .rl-fly, .il2-fly, .wh-sv-osd.wh-sv-in";
    const onDesk = (e) => !window.WinX || typeof WinX.onActive !== "function" || WinX.onActive(e);
    const maxed = () => (WM.windows ? WM.windows() : []).some((e) => e.win.classList.contains("maximized") && e.win.style.display !== "none" && onDesk(e));
    let hovered = false, holdUntil = 0, hideAt = 0;

    function setHidden(tb, h) {
      const top = tb.offsetTop < ctx.screen().clientHeight / 2;
      tb.classList.toggle("wh-ah-top", top);
      tb.classList.toggle("wh-ah-hid", h);
      edge.classList.toggle("wh-ah-at-top", top); handle.classList.toggle("wh-ah-at-top", top);
      edge.classList.toggle("wh-ah-show", h);
      handle.classList.toggle("wh-ah-show", h && useHandle);
    }
    function tick() {
      const tb = ctx.taskbar(); if (!tb) return;
      place();
      if (!tb.classList.contains("wh-ah")) tb.classList.add("wh-ah");
      // The taskbar moved (Taskbar position) while hidden: move the edge zone and handle with it.
      if ((tb.offsetTop < ctx.screen().clientHeight / 2) !== tb.classList.contains("wh-ah-top")) setHidden(tb, tb.classList.contains("wh-ah-hid"));
      const now = Date.now();
      const need = settings.when === "always" || maxed();
      const show = !need || hovered || now < holdUntil || !!document.querySelector(FLY) || document.body.classList.contains("kiosk-mode");
      if (show) { hideAt = 0; if (tb.classList.contains("wh-ah-hid")) setHidden(tb, false); return; }
      if (!hideAt) hideAt = now + settings.delay;
      if (now >= hideAt && !tb.classList.contains("wh-ah-hid")) setHidden(tb, true);
    }
    function reveal(ms) { holdUntil = Date.now() + ms; hideAt = 0; tick(); }

    ctx.onDesktop((tb) => {
      tb.classList.add("wh-ah");
      ctx.on(tb, "pointerenter", (e) => { if (e.pointerType === "mouse") { hovered = true; tick(); } });
      ctx.on(tb, "pointerleave", (e) => { if (e.pointerType === "mouse") { hovered = false; hideAt = 0; } });
      // touch / pen: stay up a few seconds after each tap on the taskbar
      ctx.on(tb, "pointerdown", (e) => { if (e.pointerType !== "mouse") holdUntil = Date.now() + 3500; });
      tick();
      return () => tb.classList.remove("wh-ah", "wh-ah-hid", "wh-ah-top");
    });
    ctx.on(edge, "pointerenter", (e) => { if (e.pointerType === "mouse") reveal(900); });
    ctx.on(edge, "pointerdown", () => reveal(3500));
    ctx.on(handle, "pointerdown", (e) => { e.preventDefault(); reveal(3500); });
    ctx.on(handle, "click", (e) => { e.preventDefault(); reveal(3500); });
    // a tap somewhere else lets a touch-revealed taskbar hide again
    ctx.on(document, "pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      const t = e.target;
      if (t && t.closest && (t.closest(".taskbar") || t.closest(".wh-ah-handle") || t.closest(".wh-ah-edge"))) return;
      if (holdUntil) holdUntil = Math.min(holdUntil, Date.now() + 400);
    }, true);
    ctx.interval(tick, 150);
    ctx.log("Auto-hide on: " + (settings.when === "always" ? "always" : "while a window is maximized") + ", after " + settings.delay + " ms.");
    return function cleanup() {
      edge.remove(); handle.remove();
      document.querySelectorAll(".taskbar.wh-ah").forEach((t) => t.classList.remove("wh-ah", "wh-ah-hid", "wh-ah-top"));
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Start menu styler
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "start-menu-styler",
  name: "Start menu styler",
  author: "ramen-labs-sim",
  version: "1.5.0",
  updated: "2026-11-28",
  category: "Start menu",
  description: "Restyle Start: a compact or wide layout, hide Recommended, a glass or accent background, and rounder or squarer corners.",
  installs: 447200,
  rating: 4.7,
  readme: `## Start menu styler

Make the Windows 12 Start menu yours.

### Layout
- **Windows 12**: the stock layout.
- **Compact**: a smaller menu without the big account picture. Good on small screens.
- **Wide pinned grid**: a wider menu with a narrower app list, so more pinned apps fit on each row.

### Look
- **Hide Recommended**: pinned apps get the room instead.
- **Background**: the stock gradient, **Glass** (see-through and blurred), **Solid**, or **Accent tint**.
- **Accent color**: used by the *All* and *More* buttons, the search box and the accent tint.
- **Corner radius**: 0 for square corners. Windows 12 uses 22.

Changes show the next time you open Start, or right away if it's open.`,
  changelog: [
    { version: "1.5.0", date: "2026-11-28", notes: ["New background: Accent tint.", "Compact layout works on narrow screens."] },
    { version: "1.4.0", date: "2026-09-02", notes: ["New layout: Wide pinned grid."] },
    { version: "1.2.0", date: "2026-06-15", notes: ["Hide Recommended.", "Corner radius setting."] },
    { version: "1.0.0", date: "2026-02-27", notes: ["First release: Compact and Glass."] },
  ],
  settings: [
    { key: "layout", label: "Layout", type: "select", default: "compact", options: [{ value: "stock", label: "Windows 12" }, { value: "compact", label: "Compact" }, { value: "wide", label: "Wide pinned grid" }] },
    { key: "hideRecommended", label: "Hide Recommended", type: "boolean", default: true },
    { key: "background", label: "Background", type: "select", default: "glass", options: [{ value: "stock", label: "Windows 12 gradient" }, { value: "glass", label: "Glass" }, { value: "solid", label: "Solid" }, { value: "accent", label: "Accent tint" }] },
    { key: "accent", label: "Accent color", type: "color", default: "#0f6cbd" },
    { key: "radius", label: "Corner radius", type: "number", default: 12, min: 0, max: 32, step: 1, unit: "px" },
  ],
  apply(settings, ctx) {
    const SM = ".start-menu.sm12";
    const hex = settings.accent;
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
    const R = settings.radius, r2 = Math.round(R * 0.64);
    const css = [
      `${SM} { border-radius: ${R}px !important; }`,
      `${SM} .sm12-card { border-radius: ${r2}px !important; }`,
      `${SM} .sm12-app, ${SM} .sm12-tile, ${SM} .sm12-file, ${SM} .sm12-folder, ${SM} .sm12-search input { border-radius: ${Math.min(10, r2)}px !important; }`,
      `${SM} .sm12-pill { background: rgb(${rgb}) !important; box-shadow: 0 2px 8px rgba(${rgb}, .35) !important; }`,
      `${SM} .sm12-search input:focus { border-bottom-color: rgb(${rgb}) !important; }`,
    ];
    if (settings.background === "glass") css.push(
      `${SM} { background: rgba(248, 248, 252, .42) !important; -webkit-backdrop-filter: blur(26px) saturate(1.8) !important; backdrop-filter: blur(26px) saturate(1.8) !important; border-color: rgba(255, 255, 255, .5) !important; }`,
      `body.dark ${SM} { background: rgba(22, 22, 30, .5) !important; border-color: rgba(255, 255, 255, .12) !important; }`,
      `${SM} .sm12-card { background: rgba(255, 255, 255, .3) !important; }`,
      `body.dark ${SM} .sm12-card { background: rgba(255, 255, 255, .05) !important; }`);
    if (settings.background === "solid") css.push(
      `${SM} { background: #f3f3f3 !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; border-color: rgba(0, 0, 0, .08) !important; }`,
      `body.dark ${SM} { background: #202020 !important; border-color: rgba(255, 255, 255, .08) !important; }`,
      `${SM} .sm12-card { background: #fff !important; box-shadow: 0 1px 3px rgba(0, 0, 0, .08) !important; }`,
      `body.dark ${SM} .sm12-card { background: #2b2b2b !important; }`);
    if (settings.background === "accent") css.push(
      `${SM} { background: linear-gradient(140deg, rgba(${rgb}, .34), rgba(${rgb}, .12) 60%, rgba(255, 255, 255, .5)), rgba(246, 246, 250, .93) !important; }`,
      `body.dark ${SM} { background: linear-gradient(140deg, rgba(${rgb}, .42), rgba(${rgb}, .14) 60%, rgba(0, 0, 0, .2)), rgba(26, 26, 34, .93) !important; }`);
    if (settings.hideRecommended) css.push(`${SM} .sm12-sugg { display: none !important; }`);
    if (settings.layout === "compact") css.push(
      `${SM}, ${SM}.sm12-big { width: min(820px, 96vw) !important; height: min(560px, calc(100% - 110px)) !important; padding: 14px !important; gap: 14px !important; }`,
      `${SM} .sm12-ava { display: none !important; }`,
      `${SM} { --wh-sm-ava: 0px; }`,   // tells "Taskbar position" there's no account picture sticking out above Start
      `${SM} .sm12-left { padding-top: 0 !important; }`,
      `${SM} .sm12-name { font-size: 1.15rem !important; margin: 4px 6px 10px !important; text-align: left !important; }`,
      `${SM} .sm12-time { font-size: 1.9rem !important; }`,
      `${SM} .sm12-date { font-size: .9rem !important; }`,
      `${SM} .sm12-folder img { width: 36px !important; height: 36px !important; }`,
      `${SM} .sm12-folder { font-size: .76rem !important; padding: 6px 2px !important; }`,
      `${SM} .sm12-folders { gap: 2px !important; padding: 8px 6px !important; }`,
      `${SM} .sm12-app { font-size: .94rem !important; padding: 5px 10px !important; }`,
      `${SM} .sm12-grid { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)) !important; }`,
      `@media (min-width: 821px) { ${SM} .sm12-left { width: min(300px, 38%) !important; } }`,
      // Narrow screens (an iPad in portrait): Start stacks its columns, so use the height that's
      // there, drop the big clock (the taskbar shows the time) and keep at least two rows of pins.
      `@media (max-width: 820px) {
        ${SM}, ${SM}.sm12-big { height: min(780px, calc(100% - 110px)) !important; }
        ${SM} .sm12-list { max-height: 150px !important; }
        ${SM} .sm12-clockbox { display: none !important; }
        ${SM} .sm12-right { overflow-y: auto !important; min-height: 0 !important; }
        ${SM} .sm12-pins { flex: 1 0 auto !important; min-height: 220px !important; }
        ${SM} .sm12-grid { min-height: 180px !important; }
      }`);
    if (settings.layout === "wide") css.push(
      `${SM} { width: min(1240px, 98vw) !important; }`,
      `${SM} .sm12-grid { grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)) !important; }`,
      `@media (min-width: 821px) { ${SM} .sm12-left { width: min(320px, 28%) !important; } }`);
    ctx.css(css.join("\n"));
    ctx.log("Start: " + settings.layout + " layout, " + settings.background + " background, " + R + " px corners" + (settings.hideRecommended ? ", no Recommended." : "."));
    return function cleanup() {};
  },
});

// ---------------------------------------------------------------------------------------------
//  Middle-click to close
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "middle-click-close",
  name: "Middle-click to close",
  author: "taskbar-tinkerer",
  version: "1.2.0",
  updated: "2026-10-21",
  category: "Taskbar",
  description: "Middle-click a taskbar button to close that app. On touch screens, flick the button up.",
  installs: 214600,
  rating: 4.8,
  readme: `## Middle-click to close

Close apps straight from the taskbar, like closing a browser tab.

- **Mouse**: click a taskbar button with the **middle button** (the scroll wheel).
- **Touch**: **flick the button up**, away from the taskbar. (Flick down when the taskbar is at the top.)

Apps close through their own close button, so an app can still ask you to save first.

### Settings
- **What to close**: every window of the app on this desktop, or only the window on top.
- **Flick to close on touch screens**: turn it off if you flick by accident.
- **Animate the button**: a small fly-away effect when an app closes.

Start, Task View and pinned apps that aren't running are left alone. A normal tap or click still works as before, and so does press-and-hold for the jump list.`,
  changelog: [
    { version: "1.2.0", date: "2026-10-21", notes: ["Flick a button up to close it on touch screens.", "Works with a taskbar at the top (flick down)."] },
    { version: "1.1.0", date: "2026-07-08", notes: ["New: close only the window on top."] },
    { version: "1.0.0", date: "2026-04-04", notes: ["First release."] },
  ],
  settings: [
    { key: "what", label: "What to close", type: "select", default: "all", options: [{ value: "all", label: "All of the app's windows" }, { value: "top", label: "Only the window on top" }] },
    { key: "swipe", label: "Flick to close on touch screens", type: "boolean", default: true, description: "Flick a taskbar button up, away from the taskbar." },
    { key: "animate", label: "Animate the button", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const onDesk = (e) => !window.WinX || typeof WinX.onActive !== "function" || WinX.onActive(e);
    const z = (e) => +e.win.style.zIndex || 0;
    const appBtn = (t) => {
      const b = t && t.closest ? t.closest(".tb-btn") : null;
      if (!b || !b.parentElement || !b.parentElement.classList.contains("tb-apps")) return null;
      return b.classList.contains("start") || b.classList.contains("wx-tv-btn") || b.classList.contains("pz-ovf-btn") ? null : b;
    };
    let flyT = 0;
    function closeFor(btn, how) {
      const info = WM.taskBtnApp ? WM.taskBtnApp(btn) : null;
      const ents = info && info.entries ? info.entries.filter(onDesk) : [];
      if (!ents.length) return false;
      const list = settings.what === "top" ? [ents.slice().sort((a, b) => z(b) - z(a))[0]] : ents.slice();
      if (settings.animate) {
        btn.classList.remove("wh-mcc-fly"); void btn.offsetWidth; btn.classList.add("wh-mcc-fly");
        clearTimeout(flyT); flyT = setTimeout(() => { try { document.querySelectorAll(".wh-mcc-fly").forEach((b) => b.classList.remove("wh-mcc-fly")); } catch (e) {} }, 450);
      }
      const name = btn.title || (info && info.appId) || "an app";
      list.forEach((e) => { const c = e.win.querySelector(".win-titlebar .ctl-close"); if (c && !c.disabled) c.click(); else if (e.close) e.close(); });
      ctx.log(how + ": closed " + list.length + " window" + (list.length === 1 ? "" : "s") + " of " + name + ".");
      return true;
    }
    ctx.css(`
      @keyframes wh-mcc-fly { 0% { transform: none; opacity: 1; } 45% { transform: translateY(-12px) scale(.7); opacity: 0; } 46% { transform: translateY(6px) scale(.7); opacity: 0; } 100% { transform: none; opacity: 1; } }
      .taskbar .tb-btn.wh-mcc-fly > :first-child { animation: wh-mcc-fly .42s ease; }
    `);
    let mid = null, sw = null, swallowUntil = 0;
    ctx.onDesktop((tb) => {
      // Mouse: middle button down + up on the same app button.
      ctx.on(tb, "mousedown", (e) => { if (e.button === 1 && appBtn(e.target)) e.preventDefault(); });   // no auto-scroll
      ctx.on(tb, "pointerdown", (e) => {
        swallowUntil = 0;   // only the click that ends a flick is swallowed, never the next tap
        if (e.pointerType === "mouse") { mid = e.button === 1 ? appBtn(e.target) : null; return; }
        if (!settings.swipe || !e.isPrimary) return;
        const b = appBtn(e.target); if (!b) return;
        sw = { b, id: e.pointerId, x: e.clientX, y: e.clientY, t: Date.now(), dir: tb.offsetTop < ctx.screen().clientHeight / 2 ? 1 : -1 };
      });
      ctx.on(tb, "pointerup", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 1) return;
        const b = appBtn(e.target), m = mid; mid = null;
        if (b && b === m) { e.preventDefault(); closeFor(b, "Middle-click"); }
      });
      // The tap that ends a flick must not also open the app.
      ctx.on(tb, "click", (e) => { if (Date.now() < swallowUntil) { swallowUntil = 0; e.stopPropagation(); e.preventDefault(); } }, true);
      ctx.on(tb, "auxclick", (e) => { if (e.button === 1 && appBtn(e.target)) e.preventDefault(); });
    });
    // Touch: a quick flick away from the taskbar (before press-and-hold kicks in).
    ctx.on(window, "pointermove", (e) => {
      if (!sw || e.pointerId !== sw.id) return;
      const dx = e.clientX - sw.x, dy = (e.clientY - sw.y) * sw.dir;    // > 0 = away from the taskbar
      const dt = Date.now() - sw.t;
      if (dt > 450 || Math.abs(dx) > 40 || dy < -12) { sw = null; return; }
      if (dy > 38) { const b = sw.b; sw = null; swallowUntil = Date.now() + 600; closeFor(b, "Flick"); }
    }, { passive: true });
    const end = (e) => { if (sw && e.pointerId === sw.id) sw = null; };
    ctx.on(window, "pointerup", end);
    ctx.on(window, "pointercancel", end);
    ctx.log("Middle-click" + (settings.swipe ? " or flick" : "") + " a taskbar button to close " + (settings.what === "top" ? "its top window." : "the app."));
    return function cleanup() {
      clearTimeout(flyT);
      document.querySelectorAll(".wh-mcc-fly").forEach((b) => b.classList.remove("wh-mcc-fly"));
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Scroll to change volume
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "scroll-volume",
  name: "Scroll to change volume",
  author: "w12-community",
  version: "1.4.0",
  updated: "2026-11-06",
  category: "Taskbar",
  description: "Scroll over the tray icons to turn the volume up or down, with an on-screen volume meter.",
  installs: 302900,
  rating: 4.7,
  readme: `## Scroll to change volume

Change the Windows 12 volume without opening Quick settings.

- **Scroll up** over the Wi-Fi, speaker and battery icons to turn it up, **scroll down** to turn it down.
- **Middle-click** the icons to mute, and again to unmute.
- **Touch**: press the icons and **drag up or down**. A plain tap still opens Quick settings.
- A small **volume meter** shows the new level for a moment.

It changes the same volume as the slider in Quick settings, so apps that follow the system volume follow it too.

### Settings
- **Where to scroll**: over the system icons, or anywhere on the taskbar.
- **Volume step**: how much each notch of the wheel changes the volume.
- **Show the volume meter**, **Middle-click to mute**, and **Drag on touch screens**.`,
  changelog: [
    { version: "1.4.0", date: "2026-11-06", notes: ["Drag up or down on the icons on touch screens.", "The meter opens below a taskbar at the top."] },
    { version: "1.3.0", date: "2026-08-14", notes: ["Smooth scrolling on touchpads.", "New: scroll anywhere on the taskbar."] },
    { version: "1.0.0", date: "2026-02-09", notes: ["First release."] },
  ],
  settings: [
    { key: "area", label: "Where to scroll", type: "select", default: "tray", options: [{ value: "tray", label: "Over the system icons" }, { value: "taskbar", label: "Anywhere on the taskbar" }] },
    { key: "step", label: "Volume step", type: "number", default: 5, min: 1, max: 20, step: 1, unit: "%" },
    { key: "osd", label: "Show the volume meter", type: "boolean", default: true },
    { key: "middleMute", label: "Middle-click to mute", type: "boolean", default: true },
    { key: "touchDrag", label: "Drag on touch screens", type: "boolean", default: true, description: "Press the system icons and drag up or down." },
  ],
  apply(settings, ctx) {
    const qs = () => (State.data.appData && State.data.appData.quickSettings) || null;
    const vol = () => { const q = qs(); return q && typeof q.volume === "number" ? Math.max(0, Math.min(100, Math.round(q.volume))) : 55; };
    const SP = (w) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.6 9.4v5.2h3.7l4.9 3.9V5.5L7.3 9.4z"/>${w}</svg>`;
    const IC = { mute: SP('<path d="M15.6 9.6l4.8 4.8M20.4 9.6l-4.8 4.8"/>'), low: SP('<path d="M15.4 9.2a4.1 4.1 0 0 1 0 5.6"/>'), high: SP('<path d="M15.4 9.2a4.1 4.1 0 0 1 0 5.6"/><path d="M17.9 6.6a7.7 7.7 0 0 1 0 10.8"/>') };
    const icFor = (v) => (v <= 0 ? IC.mute : v < 34 ? IC.low : IC.high);
    let lastOn = vol() > 0 ? vol() : 50, osdT = 0, shownMuted = vol() <= 0;
    // The tray speaker shows "muted" or "on"; keep the sim's own drawing for whichever state it started in.
    const trayOrig = new Map();   // .tb-vol element -> { html, muted }
    function paintTray(v) {
      document.querySelectorAll(".taskbar .tb-vol").forEach((el) => {
        if (!trayOrig.has(el)) trayOrig.set(el, { html: el.innerHTML, muted: shownMuted });
        const o = trayOrig.get(el), muted = v <= 0;
        const html = muted === o.muted ? o.html : (muted ? IC.mute : IC.high);
        if (el.innerHTML !== html) el.innerHTML = html;
      });
      shownMuted = v <= 0;
    }
    function osd(v) {
      if (!settings.osd) return;
      let o = document.querySelector(".wh-sv-osd");
      if (!o) {
        o = document.createElement("div"); o.className = "wh-sv-osd"; o.setAttribute("role", "status"); o.setAttribute("aria-live", "polite");
        o.innerHTML = '<span class="wh-sv-ic"></span><span class="wh-sv-bar"><i></i></span><b class="wh-sv-n"></b>';
        ctx.screen().appendChild(o);
      }
      o.querySelector(".wh-sv-ic").innerHTML = icFor(v);
      o.querySelector(".wh-sv-bar > i").style.width = v + "%";
      o.querySelector(".wh-sv-n").textContent = v;
      o.setAttribute("aria-label", "Volume " + v);
      const s = ctx.screen(), tb = ctx.taskbar(), a = tb && tb.querySelector(".tb-qs");
      const r = a && a.offsetWidth ? a.getBoundingClientRect() : null;
      const W = s.clientWidth, H = s.clientHeight, top = !!tb && tb.offsetTop < H / 2;
      o.style.right = Math.max(8, Math.round(r ? W - r.right - 30 : 12)) + "px";
      if (top) { o.style.top = Math.round((r ? r.bottom : 64) + 12) + "px"; o.style.bottom = "auto"; }
      else { o.style.bottom = Math.round(H - (r ? r.top : H - 64) + 12) + "px"; o.style.top = "auto"; }
      o.classList.add("wh-sv-in");
      clearTimeout(osdT); osdT = setTimeout(() => { try { o.classList.remove("wh-sv-in"); } catch (e) {} }, 1300);
    }
    function setVol(v) {
      v = Math.max(0, Math.min(100, Math.round(v)));
      const q = qs(); if (!q) return;
      if (v > 0) lastOn = v;
      const slider = document.querySelector("#qsPanel .qs-volume");
      if (slider) { slider.value = v; slider.dispatchEvent(new Event("input", { bubbles: true })); shownMuted = v <= 0; }   // Quick settings updates the tray itself
      else {
        q.volume = v;
        try { State.save(); } catch (e) {}
        paintTray(v);
      }
      osd(v);
    }
    ctx.css(`
      .wh-sv-osd { position: fixed; z-index: 9650; display: flex; align-items: center; gap: 10px; width: 210px; box-sizing: border-box; padding: 11px 14px; border-radius: 12px;
        background: rgba(249, 249, 251, .96); color: #1b1b1f; border: 1px solid rgba(0, 0, 0, .08); box-shadow: 0 12px 32px rgba(0, 0, 0, .28);
        -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); font: 600 13px/1 "Segoe UI", system-ui, sans-serif;
        opacity: 0; transform: translateY(6px); transition: opacity .16s ease, transform .16s ease; pointer-events: none; }
      .wh-sv-osd.wh-sv-in { opacity: 1; transform: none; }
      body.dark .wh-sv-osd { background: rgba(40, 40, 44, .96); color: #f3f3f5; border-color: rgba(255, 255, 255, .1); }
      .wh-sv-ic { display: inline-flex; flex: none; }
      .wh-sv-bar { flex: 1; height: 4px; border-radius: 2px; background: rgba(127, 127, 127, .35); overflow: hidden; }
      .wh-sv-bar > i { display: block; height: 100%; border-radius: 2px; background: var(--accent, #0067c0); transition: width .1s ease; }
      .wh-sv-n { min-width: 26px; text-align: right; font-variant-numeric: tabular-nums; }
      ${settings.touchDrag ? ".taskbar .tb-qs { touch-action: none; }" : ""}
    `);
    let acc = 0, accT = 0, mid = false, drag = null, swallowUntil = 0;
    ctx.onDesktop((tb) => {
      const zone = (t) => (settings.area === "taskbar" ? tb.contains(t) : !!(t && t.closest && t.closest(".tb-qs")));
      ctx.on(tb, "wheel", (e) => {
        if (!zone(e.target)) return;
        e.preventDefault();
        let d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (e.deltaMode === 1) d *= 40; else if (e.deltaMode === 2) d *= 400;
        if (Date.now() - accT > 400) acc = 0;
        accT = Date.now(); acc += d;
        if (Math.abs(acc) < 50) return;
        const dir = acc < 0 ? 1 : -1; acc = 0;
        setVol(vol() + dir * settings.step);
      }, { passive: false });
      ctx.on(tb, "mousedown", (e) => { if (e.button === 1 && settings.middleMute && e.target.closest && e.target.closest(".tb-qs")) e.preventDefault(); });
      ctx.on(tb, "pointerdown", (e) => {
        swallowUntil = 0;   // only the click that ends a drag is swallowed, never the next tap
        const onIcons = !!(e.target.closest && e.target.closest(".tb-qs"));
        if (e.pointerType === "mouse") { mid = e.button === 1 && settings.middleMute && onIcons; return; }
        if (settings.touchDrag && onIcons && e.isPrimary) drag = { id: e.pointerId, y: e.clientY, v: vol(), on: false };
      });
      ctx.on(tb, "pointerup", (e) => {
        if (e.pointerType !== "mouse" || e.button !== 1 || !mid) return;
        mid = false;
        if (!(e.target.closest && e.target.closest(".tb-qs"))) return;
        e.preventDefault();
        const v = vol();
        setVol(v > 0 ? 0 : lastOn || 50);
        ctx.log(v > 0 ? "Muted." : "Unmuted.");
      });
      // a drag must not also open Quick settings
      ctx.on(tb, "click", (e) => { if (Date.now() < swallowUntil) { swallowUntil = 0; e.stopPropagation(); e.preventDefault(); } }, true);
      paintTray(vol());
      return undefined;
    });
    ctx.on(window, "pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dy = drag.y - e.clientY;   // up = louder
      if (!drag.on && Math.abs(dy) < 8) return;
      drag.on = true;
      const v = Math.max(0, Math.min(100, Math.round(drag.v + dy / 1.6)));
      if (v !== vol()) setVol(v); else osd(v);
    }, { passive: true });
    const end = (e) => { if (drag && e.pointerId === drag.id) { if (drag.on) { swallowUntil = Date.now() + 500; ctx.log("Volume " + vol() + " (drag)."); } drag = null; } };
    ctx.on(window, "pointerup", end);
    ctx.on(window, "pointercancel", end);
    ctx.log("Scroll " + (settings.area === "taskbar" ? "anywhere on the taskbar" : "over the system icons") + " to change the volume by " + settings.step + "%.");
    return function cleanup() {
      clearTimeout(osdT);
      document.querySelectorAll(".wh-sv-osd").forEach((o) => o.remove());
      // Put the sim's own speaker drawing back where the state still matches it.
      const v = vol();
      trayOrig.forEach((o, el) => { if (el.isConnected) el.innerHTML = (v <= 0) === o.muted ? o.html : (v <= 0 ? IC.mute : IC.high); });
      trayOrig.clear();
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Taskbar battery percentage
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "battery-percentage",
  name: "Taskbar battery percentage",
  author: "ramen-labs-sim",
  version: "1.1.2",
  updated: "2026-10-09",
  category: "Taskbar",
  description: "Show how much battery is left, like 84%, right next to the battery icon on the taskbar.",
  installs: 176300,
  rating: 4.6,
  readme: `## Taskbar battery percentage

Adds the battery level as a number next to the battery icon in the corner of the taskbar, so you don't have to open Quick settings to check it.

- A small **charging mark** shows while the device charges.
- The number turns **red** (or a color you choose) when the battery runs low.
- Show it **all the time**, **only on battery**, or **only when the battery is low**.

The level is the same one Quick settings shows: your device's real battery when the browser shares it, otherwise the Windows 12 battery.`,
  changelog: [
    { version: "1.1.2", date: "2026-10-09", notes: ["The number follows the level right away when it changes."] },
    { version: "1.1.0", date: "2026-07-22", notes: ["New: show only on battery, or only when low.", "New: low-battery color."] },
    { version: "1.0.0", date: "2026-03-05", notes: ["First release."] },
  ],
  settings: [
    { key: "show", label: "When to show it", type: "select", default: "always", options: [{ value: "always", label: "Always" }, { value: "battery", label: "Only on battery" }, { value: "low", label: "Only when the battery is low" }] },
    { key: "lowAt", label: "Low battery level", type: "number", default: 20, min: 5, max: 50, step: 5, unit: "%" },
    { key: "lowColor", label: "Low battery color", type: "color", default: "#ff6b6b" },
    { key: "bolt", label: "Show a charging mark", type: "boolean", default: true },
    { key: "place", label: "Position", type: "select", default: "after", options: [{ value: "after", label: "Right of the battery icon" }, { value: "before", label: "Left of the battery icon" }] },
  ],
  apply(settings, ctx) {
    const relayout = () => { try { if (window.Personalize && Personalize.layoutTaskbar) Personalize.layoutTaskbar(); else window.dispatchEvent(new Event("resize")); } catch (e) {} };
    const BOLT = '<svg class="wh-bp-bolt" viewBox="0 0 10 14" width="8" height="11" aria-hidden="true"><path d="M6.2 .8L1.4 7.6h3.1l-.9 5.6 4.9-7.2H5.4z" fill="currentColor"/></svg>';
    ctx.css(`
      .taskbar .tb-qs > .wh-bp { display: inline-flex; align-items: center; gap: 1px; font-size: .76rem; font-weight: 600; line-height: 1; color: inherit; letter-spacing: .1px;
        font-variant-numeric: tabular-nums; text-shadow: 0 1px 2px rgba(0, 0, 0, .45); white-space: nowrap; margin: 0 -2px; }
      .taskbar .tb-qs > .wh-bp.wh-bp-off { display: none; }
      .taskbar .tb-qs > .wh-bp.wh-bp-low { color: ${settings.lowColor}; }
      .taskbar .tb-qs > .wh-bp .wh-bp-bolt { color: #ffd84d; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .45)); }
      body.era-win10 .taskbar .tb-qs > .wh-bp { text-shadow: none; }
    `);
    function paint(span) {
      const b = window.WM && WM.battery ? WM.battery() : null;
      if (!b || !isFinite(b.level)) { span.classList.add("wh-bp-off"); return; }
      const pct = Math.round(Math.max(0, Math.min(1, b.level)) * 100);
      const low = pct <= settings.lowAt && !b.charging;
      const show = settings.show === "always" || (settings.show === "battery" && !b.charging) || (settings.show === "low" && pct <= settings.lowAt);
      span.classList.toggle("wh-bp-off", !show);
      span.classList.toggle("wh-bp-low", low);
      const html = (b.charging && settings.bolt ? BOLT : "") + pct + "%";
      if (span.__whHtml !== html) { span.innerHTML = html; span.__whHtml = html; }
      const t = "Battery " + pct + "%" + (b.charging ? ", charging" : "");
      if (span.title !== t) span.title = t;
    }
    ctx.onDesktop((tb) => {
      const q = tb.querySelector(".tb-qs"); if (!q) return undefined;
      q.querySelectorAll(":scope > .wh-bp").forEach((n) => n.remove());
      const span = document.createElement("span"); span.className = "wh-bp";
      const batt = q.querySelector(":scope > .tb-batt");
      if (batt) { if (settings.place === "before") batt.before(span); else batt.after(span); } else q.appendChild(span);
      paint(span);
      const t = ctx.interval(() => paint(span), 2000);
      const mo = batt ? ctx.observe(batt, { childList: true, subtree: true }, () => paint(span)) : null;
      // The number makes the tray wider: let the taskbar re-check which buttons fit whenever it changes.
      const tray = tb.querySelector(".tb-tray");
      let ro = null, w = -1, rq = 0;
      const check = () => { if (!tray || tray.offsetWidth === w) return; w = tray.offsetWidth; if (!rq) rq = ctx.timeout(() => { rq = 0; relayout(); }, 30); };
      if (tray && window.ResizeObserver) { ro = new ResizeObserver(check); ro.observe(tray); } else ctx.timeout(relayout, 30);
      return () => { clearInterval(t); if (mo) mo.disconnect(); if (ro) ro.disconnect(); span.remove(); setTimeout(relayout, 30); };
    });
    const b = window.WM && WM.battery ? WM.battery() : null;
    ctx.log("Battery " + (b ? Math.round(b.level * 100) + "%" + (b.charging ? ", charging" : "") : "level unknown") + ". Showing it " + settings.show + ".");
    return function cleanup() { document.querySelectorAll(".taskbar .wh-bp").forEach((n) => n.remove()); };
  },
});

// ---------------------------------------------------------------------------------------------
//  Notification banners position
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "notification-position",
  name: "Notification banners position",
  author: "w12-community",
  version: "1.2.1",
  updated: "2026-11-15",
  category: "System",
  description: "Show pop-up notifications in another corner or at the top center, make them wider and choose how long they stay.",
  installs: 158900,
  rating: 4.5,
  readme: `## Notification banners position

Move the pop-up notification banners (toasts) away from the bottom-right corner.

- **Position**: any corner, or the top or bottom center. Banners slide in from the nearest edge.
- **Banner width**: Windows 12 uses 320 px.
- **Banners stay for**: Windows 12 shows each banner for 7 seconds. Pick a shorter time if they get in the way.

The newest banner is always the one closest to the edge of the screen. Banners you miss are still in the notification center.

> If the taskbar is at the top (see **Taskbar position**), top banners open just below it.`,
  changelog: [
    { version: "1.2.1", date: "2026-11-15", notes: ["Top banners stay clear of a taskbar at the top."] },
    { version: "1.2.0", date: "2026-08-30", notes: ["New positions: top center and bottom center.", "New: banner width."] },
    { version: "1.0.0", date: "2026-04-18", notes: ["First release."] },
  ],
  settings: [
    { key: "position", label: "Position", type: "select", default: "top-right", options: [
      { value: "bottom-right", label: "Bottom right (Windows default)" }, { value: "top-right", label: "Top right" }, { value: "top-center", label: "Top center" },
      { value: "bottom-center", label: "Bottom center" }, { value: "top-left", label: "Top left" }, { value: "bottom-left", label: "Bottom left" }] },
    { key: "width", label: "Banner width", type: "number", default: 320, min: 260, max: 440, step: 10, unit: "px" },
    { key: "duration", label: "Banners stay for", type: "select", default: "7", options: [{ value: "7", label: "7 seconds (Windows default)" }, { value: "5", label: "5 seconds" }, { value: "3", label: "3 seconds" }] },
  ],
  apply(settings, ctx) {
    const [v, h] = settings.position.split("-");
    const from = h === "right" ? "translateX(110%)" : h === "left" ? "translateX(-110%)" : v === "top" ? "translateY(-130%)" : "translateY(130%)";
    const N = "html body > #notifications";
    const vars = ctx.css(":root { --wh-nb-top: 12px; --wh-nb-bottom: 56px; }");
    ctx.css(`
      ${N} { top: ${v === "top" ? "var(--wh-nb-top)" : "auto"} !important; bottom: ${v === "bottom" ? "var(--wh-nb-bottom)" : "auto"} !important;
        left: ${h === "left" ? "12px" : h === "center" ? "50%" : "auto"} !important; right: ${h === "right" ? "12px" : "auto"} !important;
        transform: ${h === "center" ? "translateX(-50%)" : "none"} !important; flex-direction: ${v === "top" ? "column-reverse" : "column"} !important;
        align-items: ${h === "left" ? "flex-start" : h === "right" ? "flex-end" : "center"}; }
      ${N} > .notif { width: ${settings.width}px; max-width: calc(100vw - 54px); animation-name: wh-nb-in !important; }
      ${N} > .notif.closing { animation-name: wh-nb-out !important; }
      @keyframes wh-nb-in { from { transform: ${from}; opacity: 0; } to { transform: none; opacity: 1; } }
      @keyframes wh-nb-out { to { transform: ${from}; opacity: 0; } }
    `);
    // Stay clear of the taskbar wherever it is.
    let last = "";
    function measure() {
      let top = 12, bottom = 56;
      const tb = ctx.taskbar();
      if (tb && tb.offsetHeight && !document.body.classList.contains("kiosk-mode") && tb.offsetTop < ctx.screen().clientHeight / 2) {
        const tr = tb.getBoundingClientRect();
        let b = tb.offsetHeight;
        if (tb.classList.contains("tb-float") && !document.body.classList.contains("era-win10")) {
          b = 0; tb.querySelectorAll(":scope > .tb-dock, :scope > .tb-tray").forEach((n) => { if (n.offsetWidth) b = Math.max(b, n.getBoundingClientRect().bottom - tr.top); });
        }
        top = Math.round(b + 8); bottom = 12;
      }
      const css = ":root { --wh-nb-top: " + top + "px; --wh-nb-bottom: " + bottom + "px; }";
      if (css !== last) { last = css; vars.update(css); }
    }
    measure();
    ctx.onDesktop(measure);
    ctx.interval(measure, 1000);
    // Shorter banners: dismiss them the same way Windows 12 does, just sooner.
    const secs = +settings.duration;
    const timers = new Set();
    const host = document.getElementById("notifications");
    if (host && secs < 7) {
      ctx.observe(host, { childList: true }, (muts) => muts.forEach((m) => m.addedNodes.forEach((n) => {
        if (!n.classList || !n.classList.contains("notif")) return;
        const t = setTimeout(() => {
          timers.delete(t);
          try { if (n.isConnected && !n.classList.contains("closing")) { n.classList.add("closing"); setTimeout(() => n.remove(), 300); } } catch (e) {}
        }, secs * 1000);
        timers.add(t);
      })));
    }
    ctx.log("Banners: " + settings.position + ", " + settings.width + " px wide, " + secs + " s.");
    return function cleanup() { timers.forEach((t) => clearTimeout(t)); timers.clear(); };
  },
});

// ---------------------------------------------------------------------------------------------
//  Classic Start button
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "classic-start-button",
  name: "Classic Start button",
  author: "retro-shell-club",
  version: "1.3.0",
  updated: "2026-11-02",
  category: "Start menu",
  description: "Swap the Start icon for a shiny round orb, a flat tile or a Start button with a label.",
  installs: 239800,
  rating: 4.4,
  readme: `## Classic Start button

Give the taskbar a Start button with a classic feel.

- **Glass orb**: a round, glossy button that glows while Start is open.
- **Flat tile**: a square tile in one solid color.
- **Start label**: a pill with the logo and the word *Start*.

Pick any **color** and **size**. The button still opens Start with a click or tap, and the Windows key still works.

The orb is drawn by this mod; it isn't a picture from any Windows version.`,
  changelog: [
    { version: "1.3.0", date: "2026-11-02", notes: ["New style: Start label.", "Glow while Start is open."] },
    { version: "1.2.0", date: "2026-07-17", notes: ["New style: flat tile.", "Pick any color."] },
    { version: "1.0.0", date: "2026-03-12", notes: ["First release: the glass orb."] },
  ],
  settings: [
    { key: "style", label: "Style", type: "select", default: "orb", options: [{ value: "orb", label: "Glass orb" }, { value: "tile", label: "Flat tile" }, { value: "label", label: "Start label" }] },
    { key: "color", label: "Color", type: "color", default: "#1f74d6" },
    { key: "size", label: "Size", type: "number", default: 40, min: 28, max: 52, step: 2, unit: "px" },
    { key: "glow", label: "Glow while Start is open", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const c = settings.color, S = settings.size;
    const mix = (hex, t) => "#" + [1, 3, 5].map((i) => { const x = parseInt(hex.slice(i, i + 2), 16); return Math.round(t >= 0 ? x + (255 - x) * t : x * (1 + t)); }).map((x) => x.toString(16).padStart(2, "0")).join("");
    const uid = "whcsb" + Math.random().toString(36).slice(2, 8);
    const panes = (x, y, s, g, fill) => `<g fill="${fill}"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${s * 0.16}"/><rect x="${x + s + g}" y="${y}" width="${s}" height="${s}" rx="${s * 0.16}"/><rect x="${x}" y="${y + s + g}" width="${s}" height="${s}" rx="${s * 0.16}"/><rect x="${x + s + g}" y="${y + s + g}" width="${s}" height="${s}" rx="${s * 0.16}"/></g>`;
    let art;
    if (settings.style === "orb") art = `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="${uid}a" cx="50%" cy="36%" r="64%"><stop offset="0" stop-color="${mix(c, 0.5)}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, -0.6)}"/></radialGradient>
        <radialGradient id="${uid}b" cx="50%" cy="100%" r="58%"><stop offset="0" stop-color="${mix(c, 0.75)}" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${uid}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30.5" fill="${mix(c, -0.7)}"/>
      <circle cx="32" cy="32" r="29" fill="url(#${uid}a)"/>
      <circle cx="32" cy="32" r="27" fill="url(#${uid}b)"/>
      <g transform="translate(0 1) skewY(-4) translate(0 2)">${panes(19.5, 19.5, 11.5, 2.4, "#fff")}</g>
      <ellipse cx="32" cy="17.5" rx="20" ry="11" fill="url(#${uid}c)"/>
    </svg>`;
    else if (settings.style === "tile") art = `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true"><rect x="2" y="2" width="60" height="60" rx="9" fill="${c}"/><rect x="2" y="2" width="60" height="30" rx="9" fill="#fff" opacity=".08"/>${panes(17, 17, 13.5, 3, "#fff")}</svg>`;
    else art = `<svg viewBox="0 0 64 64" width="18" height="18" aria-hidden="true">${panes(4, 4, 26, 4, "#fff")}</svg><b>Start</b>`;
    const pad = Math.round((40 - S) / 2);
    ctx.css(`
      .taskbar .tb-btn.start.wh-csb > :not(.wh-csb-art) { display: none !important; }
      .taskbar .tb-btn.start.wh-csb { overflow: visible; background: transparent !important; }
      .taskbar .tb-btn.start.wh-csb::after { display: none; }
      .wh-csb-art { display: flex; align-items: center; justify-content: center; flex: none; pointer-events: none; transition: filter .18s ease, transform .18s ease; }
      .taskbar .tb-btn.start.wh-csb-orb .wh-csb-art, .taskbar .tb-btn.start.wh-csb-tile .wh-csb-art { width: ${S}px; height: ${S}px; margin: ${pad}px; filter: drop-shadow(0 2px 4px rgba(0, 0, 0, .35)); }
      .taskbar .tb-btn.start.wh-csb-label { width: auto !important; padding: 0 4px; }
      .taskbar .tb-btn.start.wh-csb-label .wh-csb-art { gap: 7px; height: ${Math.max(28, Math.min(40, S - 4))}px; padding: 0 14px 0 11px; border-radius: ${S}px; color: #fff;
        background: linear-gradient(180deg, ${mix(c, 0.22)}, ${c} 55%, ${mix(c, -0.25)}); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .35), 0 2px 6px rgba(0, 0, 0, .3);
        font: italic 700 ${Math.round(Math.max(13, Math.min(17, S * 0.38)))}px/1 "Segoe UI", system-ui, sans-serif; letter-spacing: .2px; text-shadow: 0 1px 2px rgba(0, 0, 0, .35); }
      @media (hover: hover) and (pointer: fine) { .taskbar .tb-btn.start.wh-csb:hover .wh-csb-art { filter: brightness(1.12) drop-shadow(0 2px 4px rgba(0, 0, 0, .35)); } }
      ${settings.glow ? `.taskbar .tb-btn.start.wh-csb.wh-csb-open .wh-csb-art { filter: brightness(1.15) drop-shadow(0 0 7px ${mix(c, 0.45)}) drop-shadow(0 0 2px ${mix(c, 0.7)}); }` : ""}
    `);
    ctx.onDesktop((tb) => {
      const btn = tb.querySelector(".tb-btn.start"); if (!btn) return undefined;
      btn.querySelectorAll(":scope > .wh-csb-art").forEach((n) => n.remove());
      const span = document.createElement("span"); span.className = "wh-csb-art"; span.innerHTML = art;
      btn.appendChild(span);
      btn.classList.add("wh-csb", "wh-csb-" + settings.style);
      const sm = WM.startMenuEl ? WM.startMenuEl() : document.querySelector(".start-menu");
      const sync = () => btn.classList.toggle("wh-csb-open", !!(sm && sm.classList.contains("open")));
      sync();
      const mo = sm ? ctx.observe(sm, { attributes: true, attributeFilter: ["class"] }, sync) : null;
      // The sim redraws the Start icon for some themes; keep ours on top.
      const mo2 = ctx.observe(btn, { childList: true }, () => { if (!span.isConnected || span.parentNode !== btn) btn.appendChild(span); });
      ctx.timeout(() => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }, 30);
      return () => {
        if (mo) mo.disconnect(); if (mo2) mo2.disconnect();
        span.remove();
        btn.classList.remove("wh-csb", "wh-csb-orb", "wh-csb-tile", "wh-csb-label", "wh-csb-open");
      };
    });
    ctx.log("Start button: " + settings.style + ", " + c + ", " + S + " px.");
    return function cleanup() {
      document.querySelectorAll(".wh-csb-art").forEach((n) => n.remove());
      document.querySelectorAll(".tb-btn.wh-csb").forEach((b) => b.classList.remove("wh-csb", "wh-csb-orb", "wh-csb-tile", "wh-csb-label", "wh-csb-open"));
      setTimeout(() => { try { window.dispatchEvent(new Event("resize")); } catch (e) {} }, 30);
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Running app indicators
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "running-indicators",
  name: "Running app indicators",
  author: "taskbar-tinkerer",
  version: "1.1.0",
  updated: "2026-10-30",
  category: "Taskbar",
  description: "Change the little marks under running apps: a dot per window, a wide pill, a glow, or nothing at all.",
  installs: 121700,
  rating: 4.5,
  readme: `## Running app indicators

Windows 12 draws a short line under an app's taskbar button while it has a window open. This mod lets you choose how running apps are marked.

- **Line**: like Windows, but minimized apps get a short dim line too.
- **Dots**: one dot for each open window (up to three).
- **Pill**: a small dot that stretches into a wide pill for the app you're using.
- **Glow**: a soft colored glow under the icon.
- **None**: no marks at all, for a minimal taskbar.

### Settings
- **Color**: any color, so the marks stand out on your wallpaper and taskbar.
- **Mark minimized apps**: show a dimmer mark when all of an app's windows are minimized.
- **Highlight the app you're using**: the app with the window on top gets a bigger, brighter mark.

Only windows on the current desktop count, like the taskbar itself.`,
  changelog: [
    { version: "1.1.0", date: "2026-10-30", notes: ["New style: glow.", "Counts only windows on the current desktop."] },
    { version: "1.0.0", date: "2026-06-03", notes: ["First release: line, dots, pill and none."] },
  ],
  settings: [
    { key: "style", label: "Style", type: "select", default: "dots", options: [{ value: "line", label: "Line" }, { value: "dots", label: "A dot per window" }, { value: "pill", label: "Pill" }, { value: "glow", label: "Glow" }, { value: "none", label: "None" }] },
    { key: "color", label: "Color", type: "color", default: "#3b8eea" },
    { key: "minimized", label: "Mark minimized apps", type: "boolean", default: true },
    { key: "focus", label: "Highlight the app you're using", type: "boolean", default: true },
  ],
  apply(settings, ctx) {
    const col = settings.color, st = settings.style;
    const B = ".taskbar .tb-apps > .tb-btn";
    const styles = {
      line: `${B} > .wh-ri > i:not(:first-child) { display: none; } ${B} > .wh-ri > i { width: 7px; opacity: .55; } ${B} > .wh-ri.wh-ri-vis > i { width: 14px; opacity: .85; } ${B} > .wh-ri.wh-ri-foc > i { width: 20px; opacity: 1; }`,
      dots: `${B} > .wh-ri > i { width: 5px; height: 5px; border-radius: 50%; opacity: .55; } ${B} > .wh-ri.wh-ri-n1 > i:nth-child(n+2), ${B} > .wh-ri.wh-ri-n2 > i:nth-child(3) { display: none; } ${B} > .wh-ri.wh-ri-vis > i { opacity: .9; } ${B} > .wh-ri.wh-ri-foc > i { opacity: 1; width: 7px; border-radius: 3px; }`,
      pill: `${B} > .wh-ri > i:not(:first-child) { display: none; } ${B} > .wh-ri > i { width: 5px; height: 4px; opacity: .6; } ${B} > .wh-ri.wh-ri-vis > i { width: 9px; opacity: .9; } ${B} > .wh-ri.wh-ri-foc > i { width: 26px; opacity: 1; }`,
      glow: `${B} > .wh-ri { bottom: -3px; } ${B} > .wh-ri > i:not(:first-child) { display: none; } ${B} > .wh-ri > i { width: 26px; height: 9px; border-radius: 50%; filter: blur(4px); opacity: .45; } ${B} > .wh-ri.wh-ri-vis > i { opacity: .7; } ${B} > .wh-ri.wh-ri-foc > i { width: 34px; height: 11px; opacity: 1; }`,
      none: `${B} > .wh-ri { display: none !important; }`,
    };
    ctx.css(`
      ${B}.wh-ri-btn::after, ${B}.wh-ri-btn.pz-multi:not(.active)::before { display: none !important; }
      ${B} > .wh-ri { position: absolute; left: 50%; bottom: 1px; transform: translateX(-50%); display: none; gap: 3px; align-items: center; pointer-events: none; z-index: 1; }
      ${B} > .wh-ri.wh-ri-show { display: flex; }
      ${B} > .wh-ri > i { display: block; height: 3px; border-radius: 2px; background: ${col}; box-shadow: 0 0 0 .5px rgba(0, 0, 0, .15); transition: width .18s ease, opacity .18s ease; }
      ${styles[st] || styles.dots}
    `);
    const onDesk = (e) => !window.WinX || typeof WinX.onActive !== "function" || WinX.onActive(e);
    const z = (e) => +e.win.style.zIndex || 0;
    const SKIP = ["start", "wx-tv-btn", "pz-ovf-btn"];
    function sync() {
      const tb = ctx.taskbar(); if (!tb) return;
      const wins = (WM.windows ? WM.windows() : []).filter(onDesk);
      const shown = wins.filter((e) => e.win.style.display !== "none");
      const top = shown.length ? shown.reduce((a, b) => (z(b) > z(a) ? b : a)) : null;
      tb.querySelectorAll(".tb-apps > .tb-btn").forEach((btn) => {
        if (SKIP.some((c) => btn.classList.contains(c))) return;
        const ents = wins.filter((e) => e.taskBtn === btn);
        const n = ents.length, vis = ents.some((e) => e.win.style.display !== "none");
        const foc = settings.focus && !!top && top.taskBtn === btn;
        const all = btn.querySelectorAll(".wh-ri");
        let sp = all[0];
        all.forEach((x, i) => { if (i) x.remove(); });
        if (!sp) { sp = document.createElement("span"); sp.setAttribute("aria-hidden", "true"); sp.innerHTML = "<i></i><i></i><i></i>"; }
        if (sp.parentNode !== btn) btn.appendChild(sp);
        const cls = "wh-ri" + (n && (vis || settings.minimized) ? " wh-ri-show" : "") + (vis ? " wh-ri-vis" : "") + (foc ? " wh-ri-foc" : "") + " wh-ri-n" + Math.min(3, n);
        if (sp.className !== cls) sp.className = cls;
        if (!btn.classList.contains("wh-ri-btn")) btn.classList.add("wh-ri-btn");
      });
    }
    let raf = 0;
    const later = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; try { sync(); } catch (e) { ctx.log("Sync failed: " + e.message, "warn"); } }); };
    ctx.onDesktop((tb) => {
      const apps = tb.querySelector(".tb-apps");
      if (apps) ctx.observe(apps, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] }, later);
      sync();
      return () => {
        tb.querySelectorAll(".wh-ri").forEach((n) => n.remove());
        tb.querySelectorAll(".wh-ri-btn").forEach((b) => b.classList.remove("wh-ri-btn"));
      };
    });
    ctx.interval(sync, 700);   // windows minimized or focused without a taskbar change
    ctx.log("Indicators: " + st + " in " + col + ".");
    return function cleanup() {
      cancelAnimationFrame(raf);
      document.querySelectorAll(".taskbar .wh-ri").forEach((n) => n.remove());
      document.querySelectorAll(".taskbar .wh-ri-btn").forEach((b) => b.classList.remove("wh-ri-btn"));
    };
  },
});

// ---------------------------------------------------------------------------------------------
//  Dock magnification and bounce
// ---------------------------------------------------------------------------------------------
window.Windhawk && Windhawk.registerMod({
  id: "dock-magnify",
  name: "Dock magnification and bounce",
  author: "w12-community",
  version: "1.0.4",
  updated: "2026-11-20",
  category: "Fun",
  description: "Taskbar icons grow as the mouse passes over them, and an app's icon bounces while it opens.",
  installs: 98400,
  rating: 4.3,
  readme: `## Dock magnification and bounce

Turns the Windows 12 taskbar into a playful dock.

- **Magnification**: move the mouse along the taskbar and the icons under it grow, with their neighbors growing a little less.
- **Bounce**: when you open an app, its taskbar icon hops while the window appears. This works with touch too.

### Settings
- **Magnify icons under the mouse** and **Largest size**: how big the icon right under the pointer gets.
- **Spread**: how many neighbors grow along with it.
- **Bounce when an app opens** and **Bounces**.

Magnification follows the mouse only; touch screens don't have a pointer hovering over the taskbar. With the taskbar at the top, icons grow downward.`,
  changelog: [
    { version: "1.0.4", date: "2026-11-20", notes: ["Icons grow downward when the taskbar is at the top."] },
    { version: "1.0.2", date: "2026-10-01", notes: ["Smoother growth near the ends of the taskbar."] },
    { version: "1.0.0", date: "2026-08-08", notes: ["First release."] },
  ],
  settings: [
    { key: "magnify", label: "Magnify icons under the mouse", type: "boolean", default: true },
    { key: "scale", label: "Largest size", type: "number", default: 150, min: 110, max: 200, step: 5, unit: "%" },
    { key: "spread", label: "Spread", type: "number", default: 2, min: 1, max: 4, step: 1, description: "How many neighbors on each side grow too." },
    { key: "bounce", label: "Bounce when an app opens", type: "boolean", default: true },
    { key: "bounces", label: "Bounces", type: "number", default: 2, min: 1, max: 4, step: 1 },
  ],
  apply(settings, ctx) {
    const MAX = settings.scale / 100, SPREAD = settings.spread;
    const IC = ".taskbar.wh-dm .tb-apps > .tb-btn > :first-child";
    ctx.css(`
      ${IC} { transform: translateY(calc((1 - var(--wh-dm, 1)) * 12px)) scale(var(--wh-dm, 1)); transform-origin: 50% 100%; transition: transform .11s ease-out; }
      .taskbar.wh-dm.wh-dm-top .tb-apps > .tb-btn > :first-child { transform: translateY(calc((var(--wh-dm, 1) - 1) * 12px)) scale(var(--wh-dm, 1)); transform-origin: 50% 0; }
      @keyframes wh-dm-up { 0%, 100% { transform: translateY(0); } 30% { transform: translateY(-15px); } 55% { transform: translateY(0); } 75% { transform: translateY(-5px); } }
      @keyframes wh-dm-down { 0%, 100% { transform: translateY(0); } 30% { transform: translateY(15px); } 55% { transform: translateY(0); } 75% { transform: translateY(5px); } }
      .taskbar .tb-apps > .tb-btn.wh-dm-b > :first-child { animation: wh-dm-up .6s ease-in-out ${settings.bounces}; }
      .taskbar.wh-dm-top .tb-apps > .tb-btn.wh-dm-b > :first-child { animation-name: wh-dm-down; }
    `);
    function reset(tb) { tb.querySelectorAll(".tb-apps > .tb-btn").forEach((b) => { b.style.removeProperty("--wh-dm"); b.style.removeProperty("z-index"); }); }
    function magnify(tb, x) {
      const btns = Array.from(tb.querySelectorAll(".tb-apps > .tb-btn")).filter((b) => b.offsetWidth);
      btns.forEach((b) => {
        const r = b.getBoundingClientRect();
        const d = Math.abs(x - (r.left + r.width / 2)) / Math.max(24, r.width + 4);
        const f = Math.max(0, 1 - d / (SPREAD + 0.5));
        const sc = 1 + (MAX - 1) * f * f * (3 - 2 * f);
        b.style.setProperty("--wh-dm", sc.toFixed(3));
        if (sc > 1.001) b.style.zIndex = String(Math.round(sc * 10)); else b.style.removeProperty("z-index");   // the biggest icon draws on top
      });
    }
    let raf = 0, px = 0, bounceT = 0;
    ctx.onDesktop((tb) => {
      tb.classList.add("wh-dm");
      tb.classList.toggle("wh-dm-top", tb.offsetTop < ctx.screen().clientHeight / 2);
      if (settings.magnify) {
        ctx.on(tb, "pointermove", (e) => {
          if (e.pointerType !== "mouse") return;
          const apps = tb.querySelector(".tb-apps");
          if (!apps || !(e.target.closest && e.target.closest(".tb-apps"))) { if (!raf) reset(tb); return; }
          px = e.clientX;
          if (!raf) raf = requestAnimationFrame(() => { raf = 0; try { tb.classList.toggle("wh-dm-top", tb.offsetTop < ctx.screen().clientHeight / 2); magnify(tb, px); } catch (err) {} });
        });
        ctx.on(tb, "pointerleave", () => { cancelAnimationFrame(raf); raf = 0; reset(tb); });
      }
      return () => { reset(tb); tb.classList.remove("wh-dm", "wh-dm-top"); tb.querySelectorAll(".wh-dm-b").forEach((b) => b.classList.remove("wh-dm-b")); };
    });
    if (settings.bounce) {
      const dur = 600 * settings.bounces + 40;
      ctx.observe(ctx.screen(), { childList: true }, (muts) => muts.forEach((m) => m.addedNodes.forEach((n) => {
        if (!n.classList || !n.classList.contains("win")) return;
        const e = WM.entryFor ? WM.entryFor(n) : null, b = e && e.taskBtn;
        if (!b || !b.isConnected) return;
        b.classList.remove("wh-dm-b"); void b.offsetWidth; b.classList.add("wh-dm-b");
        clearTimeout(bounceT);
        bounceT = setTimeout(() => { try { document.querySelectorAll(".wh-dm-b").forEach((x) => x.classList.remove("wh-dm-b")); } catch (err) {} }, dur);
      })));
    }
    ctx.log((settings.magnify ? "Magnify up to " + settings.scale + "%" : "No magnification") + (settings.bounce ? ", bounce " + settings.bounces + "x." : ", no bounce."));
    return function cleanup() {
      cancelAnimationFrame(raf); clearTimeout(bounceT);
      document.querySelectorAll(".taskbar.wh-dm").forEach((tb) => { reset(tb); tb.classList.remove("wh-dm", "wh-dm-top"); });
      document.querySelectorAll(".wh-dm-b").forEach((b) => b.classList.remove("wh-dm-b"));
    };
  },
});
