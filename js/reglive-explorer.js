/* Registry values wired to real behaviour: explorer. See Registry.bind in js/regedit.js.
   File Explorer, the taskbar, Start and search.
   - Values that match a setting Windows 12 already has (File Explorer's view options, the taskbar
     layout, combine buttons, badges, Start's Recommended, Clipboard history) read and write that setting.
   - The others keep their data in State.data.appData.regExplorer and are shown with a class on
     <body> (the style rules are added below) or a small hook. */
(function () {
  "use strict";
  if (!window.Registry || !Registry.bind) return;

  const S = () => State.data;
  const AD = () => (S().appData || (S().appData = {}));
  const save = () => { try { State.save(); } catch (_) {} };
  const CV = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion";
  const ADV = CV + "\\Explorer\\Advanced";

  // ---------------- reading the data people type ----------------
  // A number from a DWORD, from a string ("1", "0x1") or from up to four bytes; null when it is not a number.
  function num(d) {
    if (typeof d === "number") return isFinite(d) && d >= 0 ? Math.floor(d) : null;
    if (typeof d === "string") { const s = d.trim(); if (/^0x[0-9a-f]{1,8}$/i.test(s)) return parseInt(s, 16); if (/^\d{1,10}$/.test(s)) return parseInt(s, 10); return null; }
    if (Array.isArray(d) && d.length === 1 && typeof d[0] === "string") return num(d[0]);
    if (Array.isArray(d) && d.length && d.length <= 4 && d.every((b) => typeof b === "number")) return d.reduce((s, b, i) => s + (b & 255) * Math.pow(256, i), 0);
    return null;
  }
  const bad = (name) => "Cannot edit " + name + ": Error writing the value's new contents.";

  // ---------------- tweaks that only the registry keeps ----------------
  // Each one holds the registry data itself; a missing entry means the default below.
  const DEF = {
    tbSize: 1,       // TaskbarSi: 0 small, 1 medium, 2 large
    taskView: 1,     // ShowTaskViewButton
    widgets: 1,      // TaskbarDa
    copilot: 1,      // ShowCopilotButton
    showDesk: 1,     // TaskbarSd
    seconds: 0,      // ShowSecondsInSystemClock
    noPeek: 0,       // DisablePreviewDesktop
    noShake: 0,      // DisallowShaking
    statusBar: 1,    // ShowStatusBar
    trackProgs: 1,   // Start_TrackProgs
    launchTo: 0,     // LaunchTo: 0 = not set (File Explorer reopens its last tabs)
    showRecent: 1,   // Explorer\ShowRecent
    searchMode: 2,   // SearchboxTaskbarMode
    webSearch: 1,    // BingSearchEnabled
  };
  function store() { const a = AD(); if (!a.regExplorer || typeof a.regExplorer !== "object") a.regExplorer = {}; return a.regExplorer; }
  function val(k) { try { const v = store()[k]; return typeof v === "number" ? v : DEF[k]; } catch (_) { return DEF[k]; } }
  function put(k, v) { const st = store(); if (v == null || v === DEF[k]) delete st[k]; else st[k] = v; save(); applyAll(); }

  // ---------------- style rules for the classes set on <body> ----------------
  // One taskbar size: H = height of the dock, I = icon size (the normal taskbar is 56 / 26).
  function sizeCss(c, H, I) {
    const B = Math.max(I + 4, Math.min(H - 8, I + 14)), pv = Math.max(0, Math.floor((H - 2 - B) / 2)), d = H - 56, R = Math.round;
    const b = "body." + c, f = b + ":not(.era-win10)";
    return `
      ${f} .taskbar.tb-float:not(.tb-compact) { height: ${H + 14}px; }
      ${f} .taskbar .tb-dock { padding-top: ${pv}px; padding-bottom: ${pv}px; }
      ${b} .taskbar .tb-apps > .tb-btn { height: ${B}px; }
      ${b} .taskbar .tb-apps > .tb-btn:not(.pz-lbl):not(.wh-tbl) { width: ${B}px; }
      ${b} .taskbar .tb-btn .ico-wrap, ${b} .taskbar .tb-btn .ico-wrap > .ico-img, ${b} .taskbar .tb-btn .ico-wrap > .ico-fallback,
      ${b} .taskbar .tb-copilot .ico-wrap, ${b} .taskbar .tb-copilot .ico-wrap > .ico-img, ${b} .taskbar .tb-copilot .ico-wrap > .ico-fallback { width: ${I}px !important; height: ${I}px !important; }
      ${b} .taskbar .tb-btn.wx-tv-btn > svg { width: ${R(I * 1.1)}px; height: ${R(I * 1.1)}px; }
      ${b} .taskbar .tb-btn .pz-tb-ic { width: ${I + 2}px; height: ${I + 2}px; }
      ${b} .taskbar .tb-btn .pz-tb-ic > * { max-width: ${I + 2}px; max-height: ${I + 2}px; }
      ${f} .taskbar .tb-search { height: ${B}px; border-radius: ${R(B / 2)}px; }
      ${f} .taskbar .tb-copilot { width: ${H - 10}px; height: ${H - 10}px; }
      ${f} .taskbar .tb-widgets { height: ${H - 10}px; border-radius: ${R((H - 10) / 2)}px; }
      ${f} .taskbar .tb-tray { bottom: ${R(14 + d / 2)}px; }
      ${f} .start-menu, ${f} .search-panel { bottom: ${56 + d}px; }
      ${b}.era-win10 .taskbar.tb-float, ${b}.era-win10 .tb-dock, ${b}.era-win10 .taskbar .tb-btn, ${b}.era-win10 .taskbar .tb-btn.start, ${b}.era-win10 .tb-tray { height: ${Math.max(36, H - 8)}px; }`;
  }
  function addCss() {
    if (document.getElementById("rl-explorer-css") || !document.head) return;
    const st = document.createElement("style"); st.id = "rl-explorer-css";
    st.textContent = `
      body.rl-no-taskview .taskbar .tb-btn.wx-tv-btn { display: none !important; }
      body.rl-no-widgets .taskbar .tb-widgets { display: none !important; }
      body.rl-no-copilot .taskbar .tb-copilot { display: none !important; }
      body.rl-no-showdesk .taskbar .ap-showdesktop { display: none !important; }
      body.rl-search-hide .taskbar .tb-search { display: none !important; }
      body.rl-search-icon .taskbar .tb-search .tb-search-lbl { display: none !important; }
      body.rl-search-icon .taskbar .tb-search { padding: 0 11px !important; }
      body.rl-no-web .search-panel .sp-tabs button[data-m="images"] { display: none !important; }
      body.rl-fx-nostatus .fx12-status { display: none !important; }
      body.rl-clock-sec .taskbar .tb-clock { font-variant-numeric: tabular-nums; }
      /* Left-aligned taskbar: the dock starts after the Widgets button instead of covering it. */
      body:not(.era-win10):not(.rl-no-widgets) .taskbar.tb-float.tb-classic { padding-left: var(--rl-classic-left, 112px); }
      ${sizeCss("rl-tb-small", 44, 20)}
      ${sizeCss("rl-tb-large", 68, 34)}`;
    document.head.appendChild(st);
  }

  // ---------------- applying the tweaks ----------------
  const tbEl = () => (window.WM && WM.taskbarEl && WM.taskbarEl()) || document.querySelector(".taskbar");
  let layT = 0;
  // Let the taskbar work out again which buttons fit.
  function relayout() {
    clearTimeout(layT);
    layT = setTimeout(() => {
      try { if (window.Personalize && Personalize.layoutTaskbar) Personalize.layoutTaskbar(); } catch (_) {}
      try { window.dispatchEvent(new Event("resize")); } catch (_) {}
    }, 30);
  }
  let lastSig = null;   // null: the desktop was just built
  function applyAll() {
    if (!document.body || !(window.State && State.data)) return;
    addCss();
    const c = document.body.classList, mode = val("searchMode"), size = val("tbSize");
    const flags = {
      "rl-no-taskview": !val("taskView"), "rl-no-widgets": !val("widgets"), "rl-no-copilot": !val("copilot"), "rl-no-showdesk": !val("showDesk"),
      "rl-no-peek": !!val("noPeek"), "rl-no-shake": !!val("noShake"), "rl-fx-nostatus": !val("statusBar"), "rl-no-trackprogs": !val("trackProgs"),
      "rl-no-recent": !val("showRecent"), "rl-no-web": !val("webSearch"), "rl-search-hide": mode === 0, "rl-search-icon": mode === 1,
      "rl-tb-small": size === 0, "rl-tb-large": size === 2, "rl-clock-sec": !!val("seconds"),
    };
    Object.keys(flags).forEach((k) => c.toggle(k, !!flags[k]));
    try { classicLeft(); } catch (_) {}
    try { applyClock(); } catch (_) {}
    try { applySearchText(); } catch (_) {}
    try { hookExplorer(); } catch (_) {}
    // The taskbar is laid out again only when something changed (never at start-up with nothing set).
    const sig = JSON.stringify(flags), first = lastSig === null, any = Object.keys(flags).some((k) => flags[k]);
    if (sig !== lastSig) { lastSig = sig; if (!first || any) relayout(); }
  }

  // Where the dock of a left-aligned taskbar starts: just after the Widgets button.
  function classicLeft() {
    const tb = tbEl(), w = tb && tb.querySelector(".tb-widgets"); if (!tb) return;
    if (w && w.offsetParent) tb.style.setProperty("--rl-classic-left", Math.round(w.getBoundingClientRect().right + 10) + "px");
    else tb.style.setProperty("--rl-classic-left", "8px");   // no Widgets button to make room for
  }

  // ---- taskbar clock with seconds ----
  // The shell writes "time<br>date" into #tbClock every second. While seconds are on, that text is swapped
  // right away for one with seconds. Text put there by something else (a clock mod) is left alone, so two
  // painters can never chase each other.
  let clockObs = null, clockEl = null, clockMine = "", burstT = 0, burstN = 0;
  const scratch = document.createElement("span");
  const asHtml = (h) => { scratch.innerHTML = h; return scratch.innerHTML; };
  const two = (n) => String(n).padStart(2, "0");
  const shellClock = () => { try { return asHtml(State.formatClock() + "<br>" + State.formatDate()); } catch (_) { return ""; } };
  function clockText() {
    let d; try { d = State.now ? State.now() : new Date(); } catch (_) { d = new Date(); }
    if (!(d instanceof Date)) d = new Date(d);
    let h = d.getHours(); const ms = ":" + two(d.getMinutes()) + ":" + two(d.getSeconds());
    const time = S().clock && S().clock.format24 ? two(h) + ms : (h % 12 || 12) + ms + " " + (h >= 12 ? "PM" : "AM");
    return asHtml(time + "<br>" + State.formatDate());
  }
  function paintClock() {
    const c = clockEl; if (!c || !c.isConnected || !val("seconds")) return;
    const cur = c.innerHTML;
    if (cur !== "" && cur !== clockMine && cur !== shellClock()) return;   // not the shell's text and not ours
    const want = clockText(); if (cur === want) return;
    // Safety net: never more than a few writes a second, whatever else is going on.
    const t = Date.now(); if (t - burstT > 1000) { burstT = t; burstN = 0; }
    if (++burstN > 8) return;
    c.innerHTML = want; clockMine = c.innerHTML;
    if (clockObs) clockObs.takeRecords();
  }
  function applyClock() {
    const c = document.getElementById("tbClock"), on = !!val("seconds");
    if (clockObs && (!on || c !== clockEl)) { clockObs.disconnect(); clockObs = null; }
    if (!on) {
      if (clockEl && clockEl.isConnected && clockMine && clockEl.innerHTML === clockMine) clockEl.innerHTML = State.formatClock() + "<br>" + State.formatDate();
      clockEl = null; clockMine = ""; return;
    }
    if (!c) return;
    if (c !== clockEl) clockMine = "";
    clockEl = c;
    if (!clockObs) { clockObs = new MutationObserver(paintClock); clockObs.observe(c, { childList: true, characterData: true, subtree: true }); }
    paintClock();
  }

  // ---- search without the web ----
  let spText = null;
  function applySearchText() {
    const inp = document.querySelector(".search-panel .sp-input"); if (!inp) return;
    if (spText == null) spText = inp.getAttribute("placeholder") || "";
    const off = !val("webSearch");
    inp.setAttribute("placeholder", off ? "Search for apps" : spText);
    // An open search panel shows the new result list at once.
    const panel = inp.closest(".search-panel"), all = panel && panel.querySelector('.sp-tabs button[data-m="all"]');
    if (panel && panel.classList.contains("open") && all && panel.dataset.rlWeb !== String(off)) all.click();
    if (panel) panel.dataset.rlWeb = String(off);
  }

  // ---- where File Explorer opens (LaunchTo) ----
  function startPlace() {
    if (window.FilesStartPath != null) return;   // something asked for a folder: leave it
    const lt = val("launchTo");
    if (lt === 1) window.FilesStartPath = "pc";
    else if (lt === 2) window.FilesStartPath = "quick";
    else if (lt === 3) { const r = AD().files && AD().files.root; window.FilesStartPath = !r || (r.Downloads && r.Downloads.type === "folder") ? ["Downloads"] : "pc"; }
  }
  function hookExplorer() {
    const R = window.AppRegistry; if (!R) return;
    ["files", "fileexplorer"].forEach((k) => {
      const o = R[k]; if (typeof o !== "function" || o.__rlLaunch) return;
      const w = function () { try { startPlace(); } catch (_) {} return o.apply(this, arguments); };
      w.__rlLaunch = true; R[k] = w;
    });
  }

  // ---- peek at the desktop (DisablePreviewDesktop) ----
  // The "Show desktop" sliver peeks on hover and Win+, / Ctrl+Alt+, peeks while held (js/aeropeek.js).
  // With peek turned off these never reach that code.
  const noPeek = () => document.body.classList.contains("rl-no-peek");
  document.addEventListener("pointerenter", (e) => {
    const t = e.target;
    if (noPeek() && t && t.nodeType === 1 && t.classList.contains("ap-showdesktop")) e.stopPropagation();
  }, true);
  window.addEventListener("keydown", (e) => {
    if (!noPeek()) return;
    const comma = e.key === "," || e.code === "Comma";
    if (comma && ((e.metaKey && !e.ctrlKey && !e.altKey) || (e.ctrlKey && e.altKey && !e.metaKey))) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  // ---- run again whenever the desktop is built (start-up, sign-in) ----
  (function () {
    let wrapped = false;
    function wrap() {
      if (wrapped || !window.WM || typeof WM.buildDesktop !== "function") return;
      wrapped = true;
      const orig = WM.buildDesktop;
      WM.buildDesktop = function () { const r = orig.apply(this, arguments); setTimeout(() => { try { lastSig = null; applyAll(); } catch (_) {} }, 0); return r; };
    }
    wrap();
    const ready = () => { wrap(); try { addCss(); hookExplorer(); if (document.querySelector(".taskbar")) applyAll(); } catch (_) {} };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else setTimeout(ready, 0);
    window.addEventListener("load", () => { try { hookExplorer(); } catch (_) {} });
  })();

  // ---------------- binding helpers ----------------
  // A 0/1 value kept in the store above. listed: the value is not in the tree, so give it its default.
  function ownFlag(path, name, key, listed) {
    Registry.bind(path, name, {
      type: "REG_DWORD", def: listed ? DEF[key] : undefined, boot: false,
      get: () => val(key),
      set: (d) => { if (d == null) { put(key, null); return; } const n = num(d); if (n == null) return bad(name); put(key, n ? 1 : 0); },
    });
  }
  // A 0/1 value that is a real setting: read() gives true/false, write(bool) saves and shows it.
  // def: the setting's own default (true = on). inv: data 1 means the setting is off. listed: not in the tree.
  function realFlag(path, name, o) {
    Registry.bind(path, name, {
      type: "REG_DWORD", def: o.listed ? (!!o.def !== !!o.inv ? 1 : 0) : undefined, boot: false,
      get: () => ((!!o.read()) !== !!o.inv ? 1 : 0),
      set: (d) => { if (d == null) { o.write(!!o.def); return; } const n = num(d); if (n == null) return bad(name); o.write((n !== 0) !== !!o.inv); },
    });
  }

  // ---------------- File Explorer ----------------
  function fview() { const a = AD(); if (!a.filesView || typeof a.filesView !== "object") a.filesView = {}; return a.filesView; }
  // Open File Explorer windows draw again when the file system reports a change.
  function redrawExplorer() { save(); try { window.dispatchEvent(new Event("vfs-change")); } catch (_) {} }

  // Hidden: 1 shows hidden files, 2 (or 0) does not. Same switch as View > Show > Hidden items.
  Registry.bind(ADV, "Hidden", {
    type: "REG_DWORD", boot: false,
    get: () => (fview().showHidden ? 1 : 2),
    set: (d) => {
      if (d == null) { fview().showHidden = false; redrawExplorer(); return; }
      const n = num(d); if (n == null) return bad("Hidden");
      if (n > 2) return "Hidden must be 1 (show hidden files, folders and drives) or 2 (don't show them).";
      fview().showHidden = n === 1; redrawExplorer();
    },
  });
  // HideFileExt: 1 hides file name extensions. Same switch as View > Show > File name extensions.
  realFlag(ADV, "HideFileExt", { inv: true, def: true, read: () => fview().showExt !== false, write: (on) => { fview().showExt = on; redrawExplorer(); } });
  // AutoCheckSelect: item check boxes.
  function checksDefault() { try { return matchMedia("(pointer: coarse)").matches; } catch (_) { return false; } }
  realFlag(ADV, "AutoCheckSelect", { listed: true, def: false, read: () => (typeof fview().checks === "boolean" ? fview().checks : checksDefault()), write: (on) => { fview().checks = on; redrawExplorer(); } });
  // ShowStatusBar: the bar at the bottom of File Explorer (item count, layout buttons).
  ownFlag(ADV, "ShowStatusBar", "statusBar", true);
  // LaunchTo: 1 This PC, 2 Home (Quick access), 3 Downloads. Until it is edited File Explorer reopens its last tabs.
  Registry.bind(ADV, "LaunchTo", {
    type: "REG_DWORD", boot: false,
    get: () => val("launchTo") || null,
    set: (d) => {
      if (d == null) { put("launchTo", null); return; }
      const n = num(d); if (n == null) return bad("LaunchTo");
      if (n > 3) return "LaunchTo must be 1 (This PC), 2 (Home) or 3 (Downloads).";
      put("launchTo", n || null);   // 0 (a value that was just created) means "not set"
    },
  });
  // Explorer\ShowRecent: the "Recent files" list in Quick access (hook in js/files12.js).
  Registry.bind(CV + "\\Explorer", "ShowRecent", {
    type: "REG_DWORD", def: 1, boot: false,
    get: () => val("showRecent"),
    set: (d) => { if (d == null) { put("showRecent", null); redrawExplorer(); return; } const n = num(d); if (n == null) return bad("ShowRecent"); put("showRecent", n ? 1 : 0); redrawExplorer(); },
  });

  // ---------------- taskbar ----------------
  const LAYOUTS = ["default", "joined", "classic", "compact"];
  function setLayout(name) {
    AD().taskbarLayout = name; save();
    const tb = tbEl(); if (tb) { LAYOUTS.forEach((l) => tb.classList.remove("tb-" + l)); tb.classList.add("tb-" + name.toLowerCase()); }
    try { classicLeft(); } catch (_) {}
    relayout();
  }
  // TaskbarAl: 0 left, 1 centre. Left is the "Classic" taskbar layout (appData.taskbarLayout).
  Registry.bind(ADV, "TaskbarAl", {
    type: "REG_DWORD", boot: false,
    get: () => (AD().taskbarLayout === "Classic" ? 0 : 1),
    set: (d) => {
      const n = d == null ? 1 : num(d); if (n == null) return bad("TaskbarAl");
      if (n !== 0 && n !== 1) return "TaskbarAl must be 0 (left) or 1 (center).";
      if (n === 0) setLayout("Classic"); else if (AD().taskbarLayout === "Classic") setLayout("Default");
    },
  });
  // TaskbarSi: 0 small, 1 medium, 2 large. TaskbarSmallIcons is the older switch for the same thing.
  Registry.bind(ADV, "TaskbarSi", {
    type: "REG_DWORD", def: 1, boot: false,
    get: () => val("tbSize"),
    set: (d) => {
      if (d == null) { put("tbSize", null); return; }
      const n = num(d); if (n == null) return bad("TaskbarSi");
      if (n > 2) return "TaskbarSi must be 0 (small), 1 (medium) or 2 (large).";
      put("tbSize", n);
    },
  });
  Registry.bind(ADV, "TaskbarSmallIcons", {
    type: "REG_DWORD", boot: false,
    get: () => (val("tbSize") === 0 ? 1 : 0),
    set: (d) => {
      const n = d == null ? 0 : num(d); if (n == null) return bad("TaskbarSmallIcons");
      if (n) put("tbSize", 0); else if (val("tbSize") === 0) put("tbSize", null);
    },
  });
  ownFlag(ADV, "ShowTaskViewButton", "taskView", true);   // the Task View button
  ownFlag(ADV, "TaskbarDa", "widgets", true);             // the Widgets (weather) button
  ownFlag(ADV, "ShowCopilotButton", "copilot", true);     // the Copilot button
  ownFlag(ADV, "TaskbarSd", "showDesk", true);            // the "Show desktop" sliver at the far corner
  ownFlag(ADV, "ShowSecondsInSystemClock", "seconds", true);
  ownFlag(ADV, "DisablePreviewDesktop", "noPeek", true);  // 1: no peek at the desktop
  ownFlag(ADV, "DisallowShaking", "noShake", true);       // 1: shaking a title bar does not minimise the other windows (hook in js/aeropeek.js)

  // TaskbarMn: the Chat button. Here it is the Messenger app pinned first on the taskbar.
  const CHAT = "messenger";
  const pins = () => { const a = AD(); return Array.isArray(a.taskbarPins) ? a.taskbarPins : (window.WM && WM.taskbarPins ? WM.taskbarPins() : []); };
  Registry.bind(ADV, "TaskbarMn", {
    type: "REG_DWORD", def: 0, boot: false,
    get: () => (pins().includes(CHAT) ? 1 : 0),
    set: (d) => {
      const n = d == null ? 0 : num(d); if (n == null) return bad("TaskbarMn");
      const has = pins().includes(CHAT);
      if (n && !has) {
        if (!(window.AppRegistry && AppRegistry[CHAT])) return "Chat can't be shown on the taskbar because the Messenger app is not available on this PC.";
        if (tbEl() && window.WM && WM.pinToTaskbar) WM.pinToTaskbar(CHAT, 0); else if (Array.isArray(AD().taskbarPins)) { AD().taskbarPins.unshift(CHAT); save(); }
      } else if (!n && has) {
        if (tbEl() && window.WM && WM.unpinFromTaskbar) WM.unpinFromTaskbar(CHAT); else { const a = AD().taskbarPins, i = a.indexOf(CHAT); if (i >= 0) a.splice(i, 1); save(); }
      }
      relayout();
    },
  });
  // TaskbarGlomLevel: 0 always combine, 1 combine when the taskbar is full, 2 never. Settings > Personalization > Taskbar.
  const GLOM = ["always", "full", "never"];
  Registry.bind(ADV, "TaskbarGlomLevel", {
    type: "REG_DWORD", def: 0, boot: false,
    get: () => Math.max(0, GLOM.indexOf(AD().taskbarCombine || "always")),
    set: (d) => {
      const n = d == null ? 0 : num(d); if (n == null) return bad("TaskbarGlomLevel");
      if (n > 2) return "TaskbarGlomLevel must be 0 (always combine), 1 (combine when the taskbar is full) or 2 (never combine).";
      AD().taskbarCombine = GLOM[n]; save();
      try { if (window.WM && WM.rebuildTaskButtons) WM.rebuildTaskButtons(); } catch (_) {}
      relayout();
    },
  });
  // TaskbarBadges: unread counts and progress on taskbar buttons. Settings > Personalization > Taskbar.
  function pz() { const a = AD(); if (!a.pz || typeof a.pz !== "object") a.pz = {}; return a.pz; }
  function pzStart() { const p = pz(); if (!p.start || typeof p.start !== "object") p.start = {}; return p.start; }
  realFlag(ADV, "TaskbarBadges", { listed: true, def: true, read: () => pz().badges !== false, write: (on) => { pz().badges = on; save(); try { if (window.Personalize && Personalize.paintBadges) Personalize.paintBadges(); } catch (_) {} } });

  // ---------------- Start ----------------
  const startRedraw = () => { save(); try { if (window.WM && WM.refreshStart) WM.refreshStart(); } catch (_) {} };
  // Start_TrackDocs: recently opened files in Start's Recommended list and in Jump Lists.
  realFlag(ADV, "Start_TrackDocs", { listed: true, def: true, read: () => pzStart().recFiles !== false, write: (on) => { pzStart().recFiles = on; startRedraw(); } });
  // Start_NotifyNewApps and Start\ShowRecentList: newly installed apps in Start's Recommended list.
  const newApps = { listed: true, def: true, read: () => pzStart().recentApps !== false, write: (on) => { pzStart().recentApps = on; startRedraw(); } };
  realFlag(ADV, "Start_NotifyNewApps", newApps);
  realFlag(CV + "\\Start", "ShowRecentList", newApps);
  // Start_Layout: 0 default, 1 more pins, 2 more recommendations.
  const SLAY = ["default", "pins", "recs"];
  Registry.bind(ADV, "Start_Layout", {
    type: "REG_DWORD", def: 0, boot: false,
    get: () => Math.max(0, SLAY.indexOf(pzStart().layout || "default")),
    set: (d) => {
      const n = d == null ? 0 : num(d); if (n == null) return bad("Start_Layout");
      if (n > 2) return "Start_Layout must be 0 (default), 1 (more pins) or 2 (more recommendations).";
      pzStart().layout = SLAY[n]; startRedraw();
    },
  });
  // Start_TrackProgs: 0 stops Windows keeping track of what you run, so the Run box has no history (hook in js/systools.js).
  ownFlag(ADV, "Start_TrackProgs", "trackProgs", false);

  // ---------------- search ----------------
  // SearchboxTaskbarMode: 0 hidden, 1 icon only, 2 search box, 3 icon and label.
  Registry.bind(CV + "\\Search", "SearchboxTaskbarMode", {
    type: "REG_DWORD", boot: false,
    get: () => val("searchMode"),
    set: (d) => {
      if (d == null) { put("searchMode", null); return; }
      const n = num(d); if (n == null) return bad("SearchboxTaskbarMode");
      if (n > 3) return "SearchboxTaskbarMode must be 0 (hidden), 1 (search icon only), 2 (search box) or 3 (search icon and label).";
      put("searchMode", n);
    },
  });
  // BingSearchEnabled: 0 keeps the web out of search (no web results, pictures or "Search the web"; hooks in js/wm.js).
  ownFlag(CV + "\\Search", "BingSearchEnabled", "webSearch", false);

  // ---------------- clipboard ----------------
  // EnableClipboardHistory: the same switch as in Clipboard history (Ctrl+Alt+V).
  function clip() { const a = AD(); if (!a.clipboard || typeof a.clipboard !== "object") a.clipboard = { enabled: true, items: [] }; return a.clipboard; }
  realFlag("HKCU\\Software\\Microsoft\\Clipboard", "EnableClipboardHistory", { def: true, read: () => clip().enabled !== false, write: (on) => { clip().enabled = on; save(); } });
})();
