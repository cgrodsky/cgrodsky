/* Registry values wired to real behaviour: policies. See Registry.bind in js/regedit.js.
   Policy values only exist once someone creates them (New > DWORD / String value). Setting one to 0,
   or deleting it, always undoes it. Most restrictions work from both hives:
     HKCU or HKLM \Software\Microsoft\Windows\CurrentVersion\Policies\Explorer
        NoDesktop, NoRun, NoControlPanel, NoClose, NoViewContextMenu, NoTrayContextMenu, HideClock, NoFind,
        NoRecentDocsHistory, NoWinKeys, NoTrayItemsDisplay, NoLogoff, DisallowRun (+ the DisallowRun key)
     HKCU or HKLM ...\Policies\System
        DisableTaskMgr, DisableRegistryTools, NoDispCPL, DisableLockWorkstation, DisableChangePassword,
        HideFastUserSwitching, Wallpaper, WallpaperStyle
     HKLM ...\Policies\System
        PromptOnSecureDesktop, legalnoticecaption, legalnoticetext, shutdownwithoutlogon, dontdisplaylastusername
     ...\Policies\ActiveDesktop NoChangingWallPaper, ...\Policies\Microsoft\Windows\System DisableCMD
     HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Winlogon  Shell, LegalNoticeCaption, LegalNoticeText
     HKLM\SOFTWARE\Policies\Microsoft\...  DisableNotificationCenter, NoLockScreen, LockScreenImage, NoAutoUpdate,
        AllowCortana, DisableWebSearch, TurnOffWindowsCopilot, AllowNewsAndInterests, RemoveWindowsStore
   Ways back when a tool is switched off: the terminal `reg` command added here (it also runs in the
   Recovery environment's Command Prompt), Run (Win+R / Ctrl+Alt+R), Ctrl+Shift+Esc and Task Manager's
   "Run new task". Advanced startup (recovery) is always reachable: Shift + Restart, or press and hold
   Restart, on the sign-in screen's power button, and, while any restriction is on, restarting the PC
   three times in a row within a few seconds (like switching a PC off while it starts). */
(function () {
  "use strict";
  if (!window.Registry || !Registry.bind) return;

  const S = () => State.data;
  const HKCU = "HKEY_CURRENT_USER", HKLM = "HKEY_LOCAL_MACHINE";
  const CV = "\\Software\\Microsoft\\Windows\\CurrentVersion", POL = "\\Software\\Policies\\Microsoft";
  const BOTH = (tail) => [HKCU + tail, HKLM + tail];
  const P_EXPLORER = BOTH(CV + "\\Policies\\Explorer"), P_SYSTEM = BOTH(CV + "\\Policies\\System");
  const P_SYSTEM_LM = HKLM + CV + "\\Policies\\System";
  const P_WINLOGON = HKLM + "\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon";
  const P_WINLOGON_CU = HKCU + "\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon";
  const RESTRICT = "This operation has been cancelled due to restrictions in effect on this computer. Please contact your system administrator.";
  const APPLE = /Mac|iPhone|iPad|iPod/.test(navigator.platform || "") || (/Macintosh/.test(navigator.userAgent || "") && "ontouchend" in document);

  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  const screenEl = () => document.getElementById("screen") || document.body;
  const desktopEl = () => document.querySelector("#screen > .desktop");
  const desktopReady = () => !!desktopEl() && !document.querySelector(".lock-screen, .boot-layer, .rgp-legal");
  const log = (level, msg) => { try { if (window.EventLog) EventLog.add("Application", level, "Group Policy", 1502, msg); } catch (_) {} };

  // ---------------------------------------------------------------- value parsing
  // A DWORD, or a number typed into a string / binary value. Empty counts as 0; anything else is not a number.
  function num(d) {
    if (typeof d === "number") return isFinite(d) ? d : null;
    if (Array.isArray(d)) {
      if (!d.length) return 0;
      if (typeof d[0] === "number") { let n = 0; for (let i = Math.min(4, d.length) - 1; i >= 0; i--) n = n * 256 + (d[i] & 255); return n; }
      d = d[0];
    }
    const s = String(d == null ? "" : d).trim();
    if (!s) return 0;
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
  }
  const str = (d) => (Array.isArray(d) ? (typeof d[0] === "number" ? "" : d.join("\n")) : String(d == null ? "" : d));

  // ---------------------------------------------------------------- the policy table
  const cur = {};      // current data of every bound value (null = the value does not exist)
  const SEEDS = [];    // every bound value, to read the saved registry at start-up
  const FLAGS = {};    // on/off policies: key -> { src, isOn, cls, apply }
  const vid = (path, name) => (path + "\\" + name).toLowerCase();
  const on = (key) => { const f = FLAGS[key]; return !!f && f.src.some((k) => cur[k] != null && f.isOn(cur[k])); };
  const setCls = (cls, v) => { if (document.body) document.body.classList.toggle(cls, !!v); };
  function refresh(key, info) {
    const f = FLAGS[key]; if (!f) return;
    const v = on(key);
    if (f.cls) setCls(f.cls, v);
    if (f.apply) { try { f.apply(v, info || {}); } catch (_) {} }
  }
  // An on/off policy. o: { cls (class on <body> while on), apply(on, info), isOn(n), def }
  function flag(key, paths, name, o) {
    o = o || {};
    const f = FLAGS[key] || (FLAGS[key] = { src: [], isOn: o.isOn || ((n) => !!n), cls: o.cls, apply: o.apply });
    [].concat(paths).forEach((path) => {
      const k = vid(path, name); f.src.push(k); SEEDS.push({ k, path, name, conv: num });
      Registry.bind(path, name, { type: "REG_DWORD", def: o.def, set(data, info) {
        let n = null;
        if (data != null) { n = num(data); if (n == null) return name + " must be a number: 1 turns this policy on and 0 turns it off."; }
        cur[k] = n; refresh(key, info);
      } });
    });
  }
  // A text policy. o: { check(s) -> error text, apply(info), def }
  function text(paths, name, o) {
    [].concat(paths).forEach((path) => {
      const k = vid(path, name); SEEDS.push({ k, path, name, conv: str });
      Registry.bind(path, name, { type: "REG_SZ", def: o.def, set(data, info) {
        const s = data == null ? null : str(data);
        const e = s != null && o.check ? o.check(s) : null; if (e) return e;
        cur[k] = s; try { o.apply(info || {}); } catch (_) {}
      } });
    });
  }
  const firstText = (paths, name) => { for (const p of [].concat(paths)) { const v = cur[vid(p, name)]; if (v != null && String(v).trim()) return String(v); } return ""; };

  // Small store for the settings a policy changed, so turning it off puts them back.
  const mine = (make) => { const a = S().appData || (S().appData = {}); return a.regPolicies || (make ? (a.regPolicies = {}) : {}); };
  const save = () => { try { State.save(); } catch (_) {} };

  // ---------------------------------------------------------------- message boxes
  const ICONS = {
    error: '<svg viewBox="0 0 32 32" width="32" height="32"><circle cx="16" cy="16" r="14" fill="#d13438"/><path d="M11 11l10 10M21 11L11 21" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>',
    info: '<svg viewBox="0 0 32 32" width="32" height="32"><circle cx="16" cy="16" r="14" fill="#0067c0"/><path d="M16 14v9" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/><circle cx="16" cy="9.5" r="1.8" fill="#fff"/></svg>',
  };
  function box(o) {
    const same = [...document.querySelectorAll(".rgp-mask")].find((m) => m.dataset.msg === o.text);
    if (same) return same;
    const m = el(`<div class="rgp-mask" role="alertdialog" aria-modal="true"><div class="rgp-box"><div class="rgp-box-t"><span></span><button type="button" class="rgp-box-x" aria-label="Close">&#10005;</button></div><div class="rgp-box-b"><span class="rgp-box-ic">${ICONS[o.icon || "error"]}</span><div class="rgp-box-msg"></div></div><div class="rgp-box-f"><button type="button" class="rgp-box-ok">OK</button></div></div></div>`);
    m.dataset.msg = o.text; m.setAttribute("aria-label", o.title || "");
    m.querySelector(".rgp-box-t span").textContent = o.title || "";
    m.querySelector(".rgp-box-msg").textContent = o.text;
    const close = () => m.remove();
    m.querySelector(".rgp-box-ok").onclick = close; m.querySelector(".rgp-box-x").onclick = close;
    m.addEventListener("keydown", (e) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.stopPropagation(); close(); } });
    screenEl().appendChild(m);
    setTimeout(() => { try { m.querySelector(".rgp-box-ok").focus(); } catch (_) {} }, 30);
    return m;
  }
  function refuse(m) { box({ title: m.title, text: m.text }); log("Warning", "A policy stopped this action: " + m.text); }
  let toastAt = 0;
  function managedToast(body) {
    if (Date.now() - toastAt < 3000) return; toastAt = Date.now();
    try { if (window.Notify) Notify.show({ icon: window.Icon ? Icon.mini("settings", "Settings") : "", title: "Personalization", body }); } catch (_) {}
  }

  // ---------------------------------------------------------------- app gates
  // GATES[appId] = tests that return { title, text } to refuse, or null to let the app open.
  const GATES = {}, AFTER = {};
  function gate(ids, test) { [].concat(ids).forEach((id) => (GATES[id] = GATES[id] || []).push(test)); }
  function blockedMsg(id) { const g = GATES[id]; if (!g) return null; for (const t of g) { let m = null; try { m = t(); } catch (_) {} if (m) return m; } return null; }
  function hookApps() {
    const AR = window.AppRegistry; if (!AR) return;
    Object.keys(GATES).concat(Object.keys(AFTER)).forEach((id) => {
      const orig = AR[id]; if (typeof orig !== "function" || orig.__rgp) return;
      const w = function () {
        const m = blockedMsg(id); if (m) { refuse(m); return undefined; }
        const r = orig.apply(this, arguments);
        if (AFTER[id]) { try { AFTER[id](); } catch (_) {} }
        return r;
      };
      Object.keys(orig).forEach((k) => { try { w[k] = orig[k]; } catch (_) {} });
      w.__rgp = true; AR[id] = w;
    });
  }
  const restricted = (key) => () => (on(key) ? { title: "Restrictions", text: RESTRICT } : null);
  gate("run", restricted("norun"));
  gate(["settings", "controlpanel"], restricted("nocpl"));
  gate("taskmanager", () => (on("notaskmgr") ? { title: "Task Manager", text: "Task Manager has been disabled by your administrator." } : null));
  gate(["regedit", "regedt32"], () => (on("noregedit") ? { title: "Registry Editor", text: "Registry editing has been disabled by your administrator." } : null));
  gate(["terminal", "cmd"], () => (on("nocmd") ? { title: "Command Prompt", text: "The command prompt has been disabled by your administrator." } : null));
  gate("copilot", () => (on("nocopilot") || on("nocopilot2") ? { title: "Restrictions", text: RESTRICT } : null));
  gate(["store", "store__"], restricted("nostore"));
  // Windows that are opened without going through their app entry (Control Panel pages from Run, for example).
  const WINGATE = { controlpanel: "nocpl", settings: "nocpl" };

  // The apps an id stands for: the id itself, its built-in key, and its name without spaces.
  function appKeys(id) {
    const out = [String(id || "").toLowerCase()];
    try { const a = window.Catalog && Catalog.storeApps.find((x) => x.id === id || x.builtin === id); if (a) { out.push(String(a.id).toLowerCase()); if (a.builtin) out.push(String(a.builtin).toLowerCase()); out.push(String(a.name || "").toLowerCase().replace(/\s+/g, "")); } } catch (_) {}
    if (out.includes("files") || out.includes("fileexplorer")) out.push("files", "fileexplorer");
    return out;
  }
  const EXE = { calc: "calculator", mspaint: "paint", cmd: "terminal", wt: "terminal", windowsterminal: "terminal", explorer: "fileexplorer", msedge: "edge", winword: "word", powerpnt: "powerpoint", taskmgr: "taskmanager", regedt32: "regedit", control: "controlpanel", systemsettings: "settings", wmplayer: "mediaplayer", pwsh: "powershell", snippingtool: "snip", "ms-settings": "settings" };
  const exeName = (s) => String(s || "").trim().replace(/^"|"$/g, "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
  // DisallowRun: the programs listed in the DisallowRun key do not start.
  function disallowed(id) {
    if (!on("disallowrun")) return false;
    const keys = appKeys(id); let hit = false;
    P_EXPLORER.forEach((p) => {
      try {
        const node = Registry.nodeAt(p + "\\DisallowRun"); if (!node) return;
        Registry.valuesOf(node, node.path).forEach((v) => { if (v.kind === "default" || v.data == null) return; const n = exeName(str(v.data)); if (n && (keys.includes(n) || keys.includes(EXE[n]))) hit = true; });
      } catch (_) {}
    });
    return hit;
  }

  // ---------------------------------------------------------------- hooks into the window manager
  // The window manager's open() calls RegPolicies.beforeOpen before any app starts, whichever way it was
  // started (Start, taskbar, desktop icon, search, Run). Returning false stops the app.
  function beforeOpen(id) {
    hookApps();
    if (disallowed(id)) { refuse({ title: "Restrictions", text: RESTRICT }); return false; }
    // Like starting explorer.exe by hand: File Explorer brings the missing shell back for this session.
    if (noShell() && appKeys(id).includes("fileexplorer")) { sessionShell = true; applyShell(); }
    return true;
  }
  window.RegPolicies = {
    beforeOpen(id) { try { return beforeOpen(id); } catch (_) { return true; } },
    // NoRecentDocsHistory: the window manager keeps no list of recently opened apps while this is true.
    noRecent() { try { return on("norecent"); } catch (_) { return false; } },
  };
  if (window.WM && typeof WM.createWindow === "function" && !WM.createWindow.__rgp) {
    const o = WM.createWindow;
    const w = function (opts) {
      const ref = o.apply(this, arguments);
      try {
        const key = opts && WINGATE[opts.appId];
        if (key && on(key) && ref && ref.win) { ref.win.style.display = "none"; setTimeout(() => { try { ref.close(); } catch (_) {} }, 0); refuse({ title: "Restrictions", text: RESTRICT }); }
      } catch (_) {}
      return ref;
    };
    Object.keys(o).forEach((k) => { try { w[k] = o[k]; } catch (_) {} });
    w.__rgp = true; WM.createWindow = w;
  }
  if (window.WM && typeof WM.buildDesktop === "function" && !WM.buildDesktop.__rgp) {
    const o = WM.buildDesktop;
    const w = function () { const r = o.apply(this, arguments); try { onDesktop(); } catch (_) {} return r; };
    Object.keys(o).forEach((k) => { try { w[k] = o[k]; } catch (_) {} });
    w.__rgp = true; WM.buildDesktop = w;
  }
  // The wallpaper cannot be changed while NoChangingWallPaper is on: a change is put back before it is drawn.
  function wrapWallpaper(obj, name) {
    try {
      const o = obj && obj[name]; if (typeof o !== "function" || o.__rgp) return;
      const w = function () {
        let undone = false;
        try { undone = on("nowallchange") && guardWall(); } catch (_) {}
        const r = o.apply(this, arguments);
        if (undone) managedToast("Your organization doesn't allow changing the desktop background.");
        return r;
      };
      w.__rgp = true; obj[name] = w;
    } catch (_) {}
  }
  wrapWallpaper(window, "applyWallpaper"); wrapWallpaper(window.WM, "applyWallpaper");

  // ---------------------------------------------------------------- Explorer restrictions
  flag("nodesktop", P_EXPLORER, "NoDesktop", { cls: "rgp-nodesktop" });
  flag("norun", P_EXPLORER, "NoRun");
  flag("nocpl", P_EXPLORER, "NoControlPanel");
  flag("noclose", P_EXPLORER, "NoClose", { cls: "rgp-noclose" });
  flag("noviewctx", P_EXPLORER, "NoViewContextMenu", { cls: "rgp-noviewctx" });
  flag("notrayctx", P_EXPLORER, "NoTrayContextMenu", { cls: "rgp-notrayctx" });
  flag("hideclock", P_EXPLORER, "HideClock", { cls: "rgp-hideclock" });
  flag("nofind", P_EXPLORER, "NoFind", { cls: "rgp-nofind" });
  flag("notray", P_EXPLORER, "NoTrayItemsDisplay", { cls: "rgp-notray" });
  flag("nologoff", P_EXPLORER, "NoLogoff", { cls: "rgp-nologoff" });
  flag("disallowrun", P_EXPLORER, "DisallowRun");
  flag("nowinkeys", P_EXPLORER, "NoWinKeys", { apply: patchMeta });
  // NoRecentDocsHistory: recent files and apps are not kept or shown (the real switch in Settings > Personalization > Start).
  flag("norecent", P_EXPLORER, "NoRecentDocsHistory", { apply(v) {
    const a = S().appData || {}, st = a.pz && a.pz.start, m = mine(v);
    if (v) {
      let ch = false;
      if (st) { if (m.recFiles === undefined) { m.recFiles = st.recFiles !== false; ch = true; } if (st.recFiles !== false) { st.recFiles = false; ch = true; } }
      if (a.pz && a.pz.opens && Object.keys(a.pz.opens).length) { a.pz.opens = {}; ch = true; }
      if (a.recentApps && a.recentApps.length) { a.recentApps.length = 0; ch = true; }
      if (ch) { save(); if (window.WM && WM.refreshStart) WM.refreshStart(); }
    } else if (m.recFiles !== undefined) {
      if (st) st.recFiles = m.recFiles;
      delete m.recFiles; save(); if (window.WM && WM.refreshStart) WM.refreshStart();
    }
    refreshSettings();
  } });

  // NoWinKeys: Windows-key shortcuts stop working. Shortcut handlers read event.metaKey, so it reads false while on.
  let metaDesc = null;
  function patchMeta(v) {
    try {
      const proto = window.KeyboardEvent && KeyboardEvent.prototype; if (!proto || APPLE) return;
      if (v && !metaDesc) {
        const d = Object.getOwnPropertyDescriptor(proto, "metaKey"); if (!d || !d.get || !d.configurable) return;
        metaDesc = d;
        Object.defineProperty(proto, "metaKey", { configurable: true, enumerable: d.enumerable, get() { const real = d.get.call(this); return real && on("nowinkeys") ? false : real; } });
      } else if (!v && metaDesc) { Object.defineProperty(proto, "metaKey", metaDesc); metaDesc = null; }
    } catch (_) {}
  }
  const realMeta = (e) => { try { return metaDesc ? !!metaDesc.get.call(e) : !!e.metaKey; } catch (_) { return false; } };
  ["keydown", "keyup"].forEach((t) => window.addEventListener(t, (e) => { if (on("nowinkeys") && !APPLE && realMeta(e)) e.stopImmediatePropagation(); }, true));

  // Right-click menus on the desktop and the taskbar.
  window.addEventListener("contextmenu", (e) => {
    const t = e.target; if (!t || !t.closest) return;
    if ((on("noviewctx") || on("nodesktop") || noShell()) && t.closest("#screen > .desktop")) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (on("notrayctx") && t.closest("#screen > .taskbar")) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ---------------------------------------------------------------- System restrictions
  flag("notaskmgr", P_SYSTEM, "DisableTaskMgr", { cls: "rgp-notaskmgr" });
  flag("noregedit", P_SYSTEM, "DisableRegistryTools");
  flag("nodispcpl", P_SYSTEM, "NoDispCPL", { apply: refreshSettings });
  flag("nolock", P_SYSTEM, "DisableLockWorkstation", { cls: "rgp-nolock" });
  flag("nochangepw", P_SYSTEM, "DisableChangePassword", { cls: "rgp-nochangepw", apply: refreshSettings });
  flag("noswitch", P_SYSTEM, "HideFastUserSwitching", { cls: "rgp-noswitch" });
  flag("nocmd", BOTH(POL + "\\Windows\\System"), "DisableCMD");
  flag("nowallchange", BOTH(CV + "\\Policies\\ActiveDesktop"), "NoChangingWallPaper", { apply(v) { wallSnap = v ? (wallSnap || JSON.stringify(wallState())) : null; refreshSettings(); } });

  // ---- forced wallpaper (Policies\System\Wallpaper + WallpaperStyle)
  const WALL_HELP = " Use C:\\Windows\\Web\\Wallpaper\\Windows\\img0.jpg or wall2.jpg … wall6.jpg, a color like #0067c0, or an https:// image URL.";
  // The CSS for a wallpaper value: { color } or { img }, null when the picture is not known.
  function wallCss(v) {
    v = String(v || "").trim().replace(/^"|"$/g, ""); let m;
    if (/(^|[\\/])img0\.jpg$/i.test(v) || /^default$/i.test(v)) return { img: "assets/wall3.jpg" };
    if ((m = v.match(/(?:^|[\\/])(wall[2-6]\.jpg|xp_wallpaper\.png)$/i))) return { img: "assets/" + m[1].toLowerCase() };
    if (/^#[0-9a-f]{6}$/i.test(v)) return { color: v.toLowerCase() };
    if (/^https:\/\/[^\s"'()\\]+$/i.test(v)) return { img: v };
    return null;
  }
  const checkWall = (s) => (!s.trim() || wallCss(s) ? null : "Windows can't find the picture '" + s + "'." + WALL_HELP);
  function applyForcedWall() {
    const v = firstText(P_SYSTEM, "Wallpaper"), c = v ? wallCss(v) : null;
    if (!c) { setCls("rgp-wall", false); if (document.body) document.body.style.removeProperty("--rgp-wall"); refreshSettings(); return; }
    const style = num(firstText(P_SYSTEM, "WallpaperStyle") || "4");
    const fit = { 0: "center / auto no-repeat", 1: "0 0 / auto repeat", 2: "0 0 / 100% 100% no-repeat", 3: "center / contain no-repeat" }[style] || "center / cover no-repeat";
    const css = c.color ? c.color : 'url("' + c.img + '") ' + fit + " #000";
    if (document.body) document.body.style.setProperty("--rgp-wall", css);
    setCls("rgp-wall", true); refreshSettings();
  }
  text(P_SYSTEM, "Wallpaper", { check: checkWall, apply: applyForcedWall });
  text(P_SYSTEM, "WallpaperStyle", { check: (s) => (!s.trim() || /^[0-5]$/.test(s.trim()) ? null : "WallpaperStyle must be 0 (center), 1 (tile), 2 (stretch), 3 (fit), 4 (fill) or 5 (span)."), apply: applyForcedWall });

  // ---- NoChangingWallPaper: remember the background and put it back when something changes it
  let wallSnap = null;
  function wallState() {
    const d = S().desktop || {}, b = (S().appData && S().appData.pz && S().appData.pz.bg) || {}, ss = b.slideshow || {};
    return { wallpaper: d.wallpaper == null ? null : d.wallpaper, xp: !!d.xpTheme, mode: b.mode || "picture", fit: b.fit || "fill", fitColor: b.fitColor || "#1f1f1f", wpMark: b.wpMark == null ? null : b.wpMark,
      source: ss.source || "pack", images: ss.images || [], folder: ss.folder || ["Pictures"], interval: ss.interval || 30, shuffle: !!ss.shuffle };
  }
  function guardWall() {
    if (!wallSnap || JSON.stringify(wallState()) === wallSnap) return false;
    const w = JSON.parse(wallSnap), d = S().desktop || (S().desktop = {});
    if (w.wallpaper == null) delete d.wallpaper; else d.wallpaper = w.wallpaper;
    d.xpTheme = w.xp; setCls("xp-theme", w.xp);
    const b = S().appData && S().appData.pz && S().appData.pz.bg;
    if (b) { b.mode = w.mode; b.fit = w.fit; b.fitColor = w.fitColor; b.wpMark = w.wpMark; const ss = b.slideshow || (b.slideshow = {}); ss.source = w.source; ss.images = w.images; ss.folder = w.folder; ss.interval = w.interval; ss.shuffle = w.shuffle; }
    save();
    return true;
  }

  // ---------------------------------------------------------------- machine policies (HKLM)
  flag("uacnodim", P_SYSTEM_LM, "PromptOnSecureDesktop", { cls: "rgp-uac-nodim", isOn: (n) => n === 0 });
  flag("nopowerbtn", P_SYSTEM_LM, "shutdownwithoutlogon", { cls: "rgp-nopowerbtn", isOn: (n) => n === 0, def: 1 });
  flag("nolastuser", P_SYSTEM_LM, "dontdisplaylastusername");
  const noop = () => {};
  text(P_SYSTEM_LM, "legalnoticecaption", { apply: noop });
  text(P_SYSTEM_LM, "legalnoticetext", { apply: noop });
  text(P_WINLOGON, "LegalNoticeCaption", { apply: noop });
  text(P_WINLOGON, "LegalNoticeText", { apply: noop });
  flag("nonotif", BOTH(POL + "\\Windows\\Explorer"), "DisableNotificationCenter", { cls: "rgp-nonotif" });
  flag("nolockscreen", HKLM + POL + "\\Windows\\Personalization", "NoLockScreen", { cls: "rgp-nolockscreen" });
  function applyLockImg() {
    const v = firstText(HKLM + POL + "\\Windows\\Personalization", "LockScreenImage"), c = v ? wallCss(v) : null;
    if (document.body) { if (c) document.body.style.setProperty("--rgp-lockimg", c.color ? c.color : 'url("' + c.img + '") center / cover no-repeat'); else document.body.style.removeProperty("--rgp-lockimg"); }
    setCls("rgp-lockimg", !!c);
  }
  text(HKLM + POL + "\\Windows\\Personalization", "LockScreenImage", { check: checkWall, apply: applyLockImg });
  // NoAutoUpdate: the quiet background check a minute after start-up (Windows Update > "Get the latest updates...").
  flag("noautoupdate", HKLM + POL + "\\Windows\\WindowsUpdate\\AU", "NoAutoUpdate", { apply(v) {
    const a = S().appData || (S().appData = {}), m = mine(v);
    if (v) { const w = a.winupdate || (a.winupdate = {}); let ch = false; if (m.wuLatest === undefined) { m.wuLatest = w.latest !== false; ch = true; } if (w.latest !== false) { w.latest = false; ch = true; } if (ch) save(); }
    else if (m.wuLatest !== undefined) { (a.winupdate || (a.winupdate = {})).latest = m.wuLatest; delete m.wuLatest; save(); }
    watchUpdate();
  } });
  // The switch in the Windows Update window shows the real setting and is locked while NoAutoUpdate is on.
  function watchUpdate() {
    if (!window.WM || !WM.windows) return;
    WM.windows().forEach((e) => {
      if (!e || e.appId !== "windowsupdate" || !e.win) return;
      const fix = () => {
        try {
          const locked = on("noautoupdate"), w = S().appData && S().appData.winupdate, real = !!(w && w.latest !== false);
          e.win.querySelectorAll(".pt-wu-row").forEach((row) => {
            const b = row.querySelector(".pt-wu-rt b"), sw = row.querySelector(".pt-switch");
            if (!b || !sw || !/^Get the latest updates/.test(b.textContent.trim())) return;
            if (sw.classList.contains("on") !== real) { sw.classList.toggle("on", real); sw.setAttribute("aria-checked", String(real)); }
            if (row.classList.contains("rgp-lock") !== locked) { row.classList.toggle("rgp-lock", locked); try { row.inert = locked; } catch (_) {} row.title = locked ? MANAGED : ""; }
          });
        } catch (_) {}
      };
      if (!e.win.__rgpWU) { e.win.__rgpWU = true; try { new MutationObserver(fix).observe(e.win, { childList: true, subtree: true }); } catch (_) {} }
      fix();
    });
  }
  AFTER.windowsupdate = watchUpdate;
  flag("noweb", HKLM + POL + "\\Windows\\Windows Search", "DisableWebSearch", { cls: "rgp-noweb", apply: tagWeb });
  // The assistant button on the taskbar: AllowCortana = 0 and TurnOffWindowsCopilot = 1 both switch it off.
  flag("nocopilot", HKLM + POL + "\\Windows\\Windows Search", "AllowCortana", { isOn: (n) => n === 0, apply: offCopilot });
  flag("nocopilot2", BOTH(POL + "\\Windows\\WindowsCopilot"), "TurnOffWindowsCopilot", { apply: offCopilot });
  function offCopilot() { setCls("rgp-nocopilot", on("nocopilot") || on("nocopilot2")); }
  flag("nowidgets", HKLM + POL + "\\Dsh", "AllowNewsAndInterests", { cls: "rgp-nowidgets", isOn: (n) => n === 0 });
  flag("nostore", HKLM + POL + "\\WindowsStore", "RemoveWindowsStore");

  // DisableWebSearch: search keeps apps, files and the dictionary; web results, pictures and web cards go.
  const WEB_HEADS = ["top result", "images", "search the web"];
  function tagWeb() {
    const sm = document.querySelector("#screen > .start-menu");
    if (sm && !sm.__rgpObs) { sm.__rgpObs = true; try { new MutationObserver(tagWeb).observe(sm, { childList: true, subtree: true }); } catch (_) {} }
    const body = document.querySelector(".search-panel .sp-body");
    if (body && !body.__rgpObs) { body.__rgpObs = true; try { new MutationObserver(tagWeb).observe(body, { childList: true }); } catch (_) {} }
    if (!on("noweb")) return;
    if (sm) sm.querySelectorAll(".sm12-app:not(.rgp-web)").forEach((b) => { if (/^Search the web for/.test(b.textContent.trim())) b.classList.add("rgp-web"); });
    if (!body) return;
    body.querySelectorAll(":scope > .sp-head:not(.rgp-web)").forEach((h) => {
      if (WEB_HEADS.indexOf(h.textContent.trim().toLowerCase()) < 0) return;
      h.classList.add("rgp-web"); if (h.nextElementSibling) h.nextElementSibling.classList.add("rgp-web");
    });
    const tab = body.closest(".search-panel").querySelector('.sp-tabs button.on[data-m="images"]');
    if (tab) { const all = body.closest(".search-panel").querySelector('.sp-tabs button[data-m="all"]'); if (all) all.click(); }
  }

  // ---------------------------------------------------------------- Winlogon\Shell
  let sessionShell = false;   // File Explorer was started by hand, so the shell runs until the next sign-in
  const progOf = (tok) => { const m = /^"([^"]+)"/.exec(tok) || /^(.*?\.exe)(?=\s|$)/i.exec(tok); return exeName(m ? m[1] : tok); };
  function shellTokens() {
    const cu = cur[vid(P_WINLOGON_CU, "Shell")], lm = cur[vid(P_WINLOGON, "Shell")];
    const v = cu != null && String(cu).trim() ? cu : lm == null ? "explorer.exe" : lm;
    return String(v).split(",").map((s) => s.trim()).filter(Boolean);
  }
  const shellIsExplorer = () => shellTokens().some((t) => progOf(t) === "explorer");
  // Safe Mode always starts the normal shell, so a bad Shell value can be repaired from there too.
  function noShell() { return !sessionShell && !window.WIN12_SAFE_MODE && !shellIsExplorer(); }
  function applyShell() {
    const off = noShell();
    setCls("rgp-noshell", off);
    if (off) { try { if (window.WM && WM.closeShellFlyouts) WM.closeShellFlyouts(); } catch (_) {} }
  }
  // At sign-in without the shell: start the program the value names, if it is a real app.
  function startShellProgram() {
    const d = desktopEl(); if (!d || d.__rgpShell || !noShell()) return;
    d.__rgpShell = true;
    setTimeout(() => {
      if (!noShell()) return;
      shellTokens().forEach((t) => { try { const p = progOf(t); if (p && window.SysRun) SysRun(p); } catch (_) {} });
    }, 400);
  }
  const shellSet = { apply(info) { if (!info.boot) sessionShell = false; applyShell(); if (info.boot) startShellProgram(); } };
  text(P_WINLOGON, "Shell", shellSet);
  text(P_WINLOGON_CU, "Shell", shellSet);

  // ---------------------------------------------------------------- Settings pages
  const TITLES = { display: ["Display", "Skärm"], background: ["Background", "Bakgrund"], signin: ["Sign-in options", "Inloggningsalternativ"], start: ["Start"] };
  const MANAGED = "Some of these settings are managed by your organization.";
  function pageTitle(page) {
    const h1 = page.querySelector(":scope > h1.w12s-title"); if (!h1) return "";
    return ((h1.querySelector(".w12s-crumb") ? h1.lastChild && h1.lastChild.textContent : h1.textContent) || "").trim();
  }
  function decorate(page) {
    const t = pageTitle(page), lists = [...page.querySelectorAll(":scope > .w12s-list")];
    let want = "", msg = "";
    if (TITLES.display.includes(t) && on("nodispcpl")) { want = "display"; msg = "Your system administrator has disabled launching of the Display Control Panel."; }
    else if (TITLES.background.includes(t) && (on("nowallchange") || document.body.classList.contains("rgp-wall"))) { want = "background"; msg = MANAGED; }
    else if (TITLES.signin.includes(t) && on("nochangepw")) { want = "signin"; msg = MANAGED; }
    else if (TITLES.start.includes(t) && on("norecent")) { want = "start"; msg = MANAGED; }
    const note = page.querySelector(":scope > .rgp-managed");
    if ((note ? note.dataset.k : "") !== want) {
      if (note) note.remove();
      if (want) { const n = el(`<div class="rgp-managed" role="status"></div>`); n.dataset.k = want; n.textContent = msg; const h1 = page.querySelector(":scope > h1.w12s-title"); if (h1) h1.after(n); else page.prepend(n); }
    }
    // A locked part is greyed out and cannot be clicked or reached with the keyboard.
    const lock = (n, v) => { if (n.classList.contains("rgp-lock") === v) return; n.classList.toggle("rgp-lock", v); try { n.inert = v; } catch (_) {} };
    lists.forEach((l) => {
      l.classList.toggle("rgp-hide", want === "display");
      lock(l, want === "background");
      const cards = [];
      const card = (i) => { let c = i; while (c.parentElement && c.parentElement !== l) c = c.parentElement; if (c.parentElement === l && cards.indexOf(c) < 0) cards.push(c); };
      if (want === "signin") l.querySelectorAll('input[type="password"]').forEach(card);
      // NoRecentDocsHistory: the "recommended files" switch shows the real setting and cannot be turned back on
      if (TITLES.start.includes(t)) l.querySelectorAll('input[aria-label="Show recommended files"]').forEach((i) => {
        try { const st = S().appData && S().appData.pz && S().appData.pz.start; if (st) i.checked = st.recFiles !== false; } catch (_) {}
        if (want === "start") card(i);
      });
      [...l.children].forEach((c) => lock(c, cards.indexOf(c) >= 0));
    });
  }
  function watchSettings() {
    document.querySelectorAll(".win .w12s-page").forEach((page) => {
      if (!page.__rgp) { page.__rgp = true; try { new MutationObserver(() => { try { decorate(page); } catch (_) {} }).observe(page, { childList: true }); } catch (_) {} }
      try { decorate(page); } catch (_) {}
    });
  }
  function refreshSettings() { try { watchSettings(); } catch (_) {} }
  AFTER.settings = watchSettings;

  // ---------------------------------------------------------------- Task Manager: "Run new task", Ctrl+Shift+Esc
  AFTER.taskmanager = function () {
    document.querySelectorAll(".win .tm-host").forEach((host) => {
      if (host.__rgpRun) return; host.__rgpRun = true;
      const put = () => {
        const tabs = host.querySelector(".tm-tabs"); if (!tabs || tabs.querySelector(".rgp-tm-run")) return;
        const b = el(`<button type="button" class="rgp-tm-run">Run new task</button>`);
        b.onclick = () => { if (window.AppRegistry && AppRegistry.run) AppRegistry.run(); };
        tabs.appendChild(b);
      };
      put(); try { new MutationObserver(put).observe(host, { childList: true }); } catch (_) {}
    });
  };
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !e.ctrlKey || !e.shiftKey || e.altKey) return;
    if (!desktopReady() || !window.WM) return;
    e.preventDefault(); e.stopPropagation();
    try { WM.open("taskmanager"); } catch (_) {}
  }, true);

  // ---------------------------------------------------------------- the lock and sign-in screen
  function legalNotice() {
    const caption = firstText([P_SYSTEM_LM], "legalnoticecaption") || firstText([P_WINLOGON], "LegalNoticeCaption");
    const body = firstText([P_SYSTEM_LM], "legalnoticetext") || firstText([P_WINLOGON], "LegalNoticeText");
    return caption.trim() || body.trim() ? { caption: caption.trim(), body: body.trim() } : null;
  }
  // The message people must accept before they can sign in.
  function showLegal(n, then) {
    const ov = el(`<div class="rgp-legal" role="alertdialog" aria-modal="true"><div class="rgp-legal-in"><h1 class="rgp-legal-cap"></h1><p class="rgp-legal-text"></p><button type="button" class="rgp-legal-ok">OK</button></div></div>`);
    ov.querySelector(".rgp-legal-cap").textContent = n.caption;
    ov.querySelector(".rgp-legal-text").textContent = n.body;
    let done = false;
    const ok = () => { if (done) return; done = true; ov.remove(); then(); };
    ov.querySelector(".rgp-legal-ok").onclick = ok;
    ov.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); ok(); } });
    screenEl().appendChild(ov);
    setTimeout(() => { try { ov.querySelector(".rgp-legal-ok").focus(); } catch (_) {} }, 50);
  }
  const POWER_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 4v8"/><path d="M6.3 7.3a8 8 0 1 0 11.4 0"/></svg>';
  const USER_SVG = '<svg viewBox="0 0 48 48" width="64" height="64"><circle cx="24" cy="24" r="24" fill="#5b6470"/><circle cx="24" cy="19" r="8" fill="#e8eaed"/><path d="M8 42c2-9 9-13 16-13s14 4 16 13" fill="#e8eaed"/></svg>';
  function decorateLock(signIn) {
    const layers = document.querySelectorAll(".lock-screen"), layer = layers[layers.length - 1];
    if (!layer || layer.__rgp) return; layer.__rgp = true;
    // shutdownwithoutlogon: the power button on the sign-in screen (hidden by a class when the value is 0)
    const pb = el(`<div class="rgp-lock-power"><div class="rgp-lock-pw" hidden><button type="button" data-p="restart">Restart</button><button type="button" data-p="shutdown">Shut down</button></div><button type="button" class="rgp-lock-pb" title="Power" aria-label="Power">${POWER_SVG}</button></div>`);
    const menu = pb.querySelector(".rgp-lock-pw");
    pb.querySelector(".rgp-lock-pb").onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; };
    // Shift + Restart (or press and hold Restart) goes to Advanced startup, the way back when the desktop is unusable.
    const rs = menu.querySelector('[data-p="restart"]'); let held = false, holdTimer = 0;
    rs.title = "Hold Shift (or press and hold) to restart into Advanced startup";
    rs.addEventListener("pointerdown", () => { held = false; clearTimeout(holdTimer); holdTimer = setTimeout(() => { held = true; }, 750); });
    ["pointerup", "pointerleave", "pointercancel"].forEach((t) => rs.addEventListener(t, () => clearTimeout(holdTimer)));
    menu.onclick = (e) => {
      const b = e.target.closest("[data-p]"); if (!b) return;
      if (b === rs && (e.shiftKey || held) && window.Recovery && Recovery.restartToWinRE) { try { Recovery.restartToWinRE(); return; } catch (_) {} }
      location.reload();
    };
    layer.addEventListener("click", () => { menu.hidden = true; });
    layer.appendChild(pb);
    // dontdisplaylastusername: no name or picture, and the user name must be typed
    if (signIn && on("nolastuser")) {
      const name = layer.querySelector(".lock-name"), ava = layer.querySelector(".lock-avatar"), method = layer.querySelector(".lock-method"), err = layer.querySelector(".lock-err");
      if (!name || !method) return;
      const real = name.textContent.trim().toLowerCase();
      layer.classList.add("rgp-nolastuser");
      name.textContent = "Other user"; if (ava) ava.innerHTML = USER_SVG;
      const inp = el(`<input type="text" class="rgp-user-in" placeholder="User name" aria-label="User name" autocomplete="off" autocapitalize="off" spellcheck="false">`);
      method.before(inp);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { const p = method.querySelector("input"); if (p) p.focus(); } });
      setTimeout(() => { try { inp.focus(); } catch (_) {} }, 120);
      const wrong = () => inp.value.trim().toLowerCase() !== real;
      const stop = (e) => { e.preventDefault(); e.stopPropagation(); if (err) err.textContent = "The user name or password is incorrect. Try again."; try { inp.focus(); } catch (_) {} };
      layer.addEventListener("submit", (e) => { if (wrong()) stop(e); }, true);
      // "Skip (test mode)" is left alone: it only shows when this PC does not ask for sign-in at all, and it
      // is a way back for someone who forgot the user name.
      layer.addEventListener("click", (e) => { if (e.target.closest(".lock-webauthn, .lock-touchid, .lock-forgot") && wrong()) stop(e); }, true);
    }
  }
  function hookLock() {
    if (!window.Lock || typeof Lock.run !== "function" || Lock.run.__rgp) return;
    const orig = Lock.run;
    const w = function () {
      const self = this, args = arguments, atDesktop = !!desktopEl();
      if (atDesktop && on("nolock")) return undefined;   // DisableLockWorkstation: the PC cannot be locked
      const go = () => { const r = orig.apply(self, args); try { decorateLock(!atDesktop); } catch (_) {} return r; };
      let n = null; try { n = !atDesktop && legalNotice(); } catch (_) {}
      if (n) { showLegal(n, go); return undefined; }
      return go();
    };
    Object.keys(orig).forEach((k) => { try { w[k] = orig[k]; } catch (_) {} });
    w.__rgp = true; Lock.run = w;
  }

  // ---------------------------------------------------------------- terminal: reg query / add / delete
  const NOT_FOUND = "ERROR: The system was unable to find the specified registry key or value.";
  async function regCmd(c) {
    const io = c.io, a = (c.a || []).slice(), op = String(a.shift() || "").toLowerCase();
    const usage = "REG Operation [Parameter List]\n\n  Operation  [ QUERY | ADD | DELETE ]\n\n  REG QUERY KeyName [/v ValueName | /ve]\n  REG ADD KeyName [/v ValueName | /ve] [/t Type] [/d Data] [/f]\n  REG DELETE KeyName [/v ValueName | /ve | /va] [/f]\n\nExample:\n  REG ADD HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System /v DisableRegistryTools /t REG_DWORD /d 0 /f";
    if (!op || op === "/?" || op === "help") { io.out(usage); return 0; }
    const bad = () => { io.err('ERROR: Invalid syntax.\nType "REG /?" for usage.'); return 1; };
    const key = a.shift(); if (!key || /^\//.test(key) || ["query", "add", "delete"].indexOf(op) < 0) return bad();
    const o = { v: null, t: "REG_SZ", d: null, f: false, va: false };
    for (let i = 0; i < a.length; i++) {
      const s = String(a[i]).toLowerCase();
      if (s === "/v") { if (a[i + 1] == null) return bad(); o.v = String(a[++i]); }
      else if (s === "/ve") o.v = "";
      else if (s === "/va") o.va = true;
      else if (s === "/t") { if (a[i + 1] == null) return bad(); o.t = String(a[++i]).toUpperCase(); }
      else if (s === "/d") { if (a[i + 1] == null) return bad(); o.d = String(a[++i]); }
      else if (s === "/f") o.f = true;
      else if (s === "/s" || s === "/reg:64" || s === "/reg:32") { /* accepted, nothing to do */ }
      else return bad();
    }
    const path = Registry.normPath(key);
    let node = Registry.nodeAt(path);
    const show = (v) => "    " + (v.name === "" ? "(Default)" : v.name) + "    " + v.type + "    " + (v.type === "REG_DWORD" ? "0x" + (Number(v.data) >>> 0).toString(16) : Registry.fmtData(v.type, v.data));
    if (op === "query") {
      if (!node) { io.err(NOT_FOUND); return 1; }
      let vals = Registry.valuesOf(node, node.path).filter((v) => v.kind !== "default" && v.data != null);
      if (o.v != null) { vals = vals.filter((v) => v.name.toLowerCase() === o.v.toLowerCase()); if (!vals.length) { io.err(NOT_FOUND); return 1; } }
      io.out("\n" + node.path + (vals.length ? "\n" + vals.map(show).join("\n") : "") + "\n");
      if (o.v == null) {
        let subs = [];
        try { const pre = "[" + node.path + "\\"; subs = Registry.exportText(node.path).split(/\r?\n/).filter((l) => l.startsWith(pre) && l.slice(pre.length, -1).indexOf("\\") < 0).map((l) => l.slice(1, -1)); } catch (_) {}
        if (subs.length) io.out(subs.join("\n") + "\n");
      }
      return 0;
    }
    if (op === "add") {
      if (!node) {
        const segs = path.split("\\"); let acc = segs[0];
        for (let i = 1; i < segs.length; i++) { const nxt = acc + "\\" + segs[i]; if (!Registry.nodeAt(nxt)) { const r = Registry.createKey(Registry.nodeAt(acc) ? Registry.nodeAt(acc).path : acc, segs[i]); if (r && r.err) { io.err("ERROR: Access is denied."); return 1; } } acc = nxt; }
        node = Registry.nodeAt(path); if (!node) { io.err("ERROR: Access is denied."); return 1; }
      }
      if (o.v == null) { io.out("The operation completed successfully."); return 0; }
      const types = ["REG_SZ", "REG_EXPAND_SZ", "REG_MULTI_SZ", "REG_DWORD", "REG_QWORD", "REG_BINARY"];
      if (types.indexOf(o.t) < 0) return bad();
      let data = o.d == null ? "" : o.d;
      if (o.t === "REG_DWORD" || o.t === "REG_QWORD") { data = num(data); if (data == null) { io.err("ERROR: Invalid syntax. Specify a valid numeric value for '/d'.\nType \"REG ADD /?\" for usage."); return 1; } }
      else if (o.t === "REG_MULTI_SZ") data = String(data).split("\\0").filter((x) => x !== "");
      else if (o.t === "REG_BINARY") { if (!/^([0-9a-f]{2})*$/i.test(data)) return bad(); data = (data.match(/../g) || []).map((x) => parseInt(x, 16)); }
      const e = Registry.setValue(node.path, o.v, o.t, data);
      if (e) { io.err("ERROR: " + e); return 1; }
      io.out("The operation completed successfully."); return 0;
    }
    // delete
    if (!node) { io.err(NOT_FOUND); return 1; }
    if (o.v != null) {
      if (Registry.read(node.path, o.v) === undefined) { io.err(NOT_FOUND); return 1; }
      const e = Registry.deleteValue(node.path, o.v); if (e) { io.err("ERROR: " + e); return 1; }
    } else if (o.va) {
      Registry.valuesOf(node, node.path).filter((v) => v.kind !== "default").forEach((v) => { try { Registry.deleteValue(node.path, v.name); } catch (_) {} });
    } else {
      if (!o.f && io.ask) { const ans = await io.ask("Permanently delete the registry key " + node.path + " (Yes/No)? "); if (!/^y/i.test(String(ans || "").trim())) { io.out("The operation was cancelled by the user."); return 0; } }
      const e = Registry.deleteKey(node.path); if (e) { io.err("ERROR: Access is denied."); return 1; }
    }
    io.out("The operation completed successfully."); return 0;
  }
  function hookTerminal() {
    try {
      window.TerminalExt = window.TerminalExt || { cmd: {}, ps: {} };
      TerminalExt.cmd = TerminalExt.cmd || {};
      if (!TerminalExt.cmd.reg) TerminalExt.cmd.reg = regCmd;
    } catch (_) {}
  }

  // ---------------------------------------------------------------- styles
  function css() {
    if (document.getElementById("rgp-style")) return;
    const st = document.createElement("style"); st.id = "rgp-style";
    st.textContent = `
body.rgp-nodesktop #screen > .desktop > .desktop-icons, body.rgp-nodesktop #screen > .desktop > .desk-appgroup, body.rgp-noshell #screen > .desktop > .desktop-icons, body.rgp-noshell #screen > .desktop > .desk-appgroup { display: none !important; }
body.rgp-noshell #screen > .taskbar, body.rgp-noshell #screen > .start-menu, body.rgp-noshell #screen > .search-panel, body.rgp-noshell .sh2-wb, body.rgp-noshell .sh2-nc, body.rgp-noshell #qsPanel, body.rgp-noshell #notifPanel, body.rgp-noshell #widgetsPanel, body.rgp-noshell .dx-layer, body.rgp-noshell .dx-fab { display: none !important; }
body.rgp-noclose .start-powmenu [data-a="shutdown"], body.rgp-noclose .start-powmenu [data-a="restart"], body.rgp-noclose .start-powmenu [data-a="sleep"], body.rgp-noclose .start-powmenu [data-a="hibernate"], body.rgp-noclose .cad-power, body.rgp-noclose .cad-pw-menu { display: none !important; }
body.rgp-noviewctx .desk-ctx, body.rgp-nodesktop .desk-ctx, body.rgp-noshell .desk-ctx { display: none !important; }
body.rgp-notrayctx .jumplist, body.rgp-notrayctx .tb-layoutmenu { display: none !important; }
body.rgp-hideclock .taskbar .tb-clock { display: none !important; }
body.rgp-nofind .taskbar .tb-search, body.rgp-nofind .start-menu .sm12-search, body.rgp-nofind .search-panel { display: none !important; }
body.rgp-notray .taskbar .tb-tray > :not(.tb-clock) { display: none !important; }
body.rgp-nologoff .rc-usermenu [data-a="signout"], body.rgp-nologoff .cad-opt[data-a="signout"] { display: none !important; }
body.rgp-notaskmgr .cad-opt[data-a="taskmgr"] { display: none !important; }
body.rgp-nolock .start-powmenu [data-a="lock"], body.rgp-nolock .rc-usermenu [data-a="lock"], body.rgp-nolock .cad-opt[data-a="lock"] { display: none !important; }
body.rgp-nochangepw .cad-opt[data-a="password"] { display: none !important; }
body.rgp-noswitch .cad-opt[data-a="switch"], body.rgp-noswitch .rc-usermenu .rc-um-sep, body.rgp-noswitch .rc-usermenu .rc-um-sub, body.rgp-noswitch .rc-usermenu .rc-um-user, body.rgp-noswitch .lock-screen .rc-users { display: none !important; }
body.rgp-uac-nodim .uac-mask, body.rgp-uac-nodim .rc-uac-dim { background: transparent !important; }
body.rgp-nonotif .sh2-bell, body.rgp-nonotif .sh2-nc .sh2-nc-notifs { display: none !important; }
body.rgp-nolockscreen .lock-screen .lock-time, body.rgp-nolockscreen .lock-screen .lock-date { display: none !important; }
body.rgp-lockimg .lock-screen .lock-bg { background: var(--rgp-lockimg) !important; }
body.rgp-wall #screen > .desktop { background: var(--rgp-wall) !important; }
body.rgp-wall #screen > .desktop > .pz-bgfade, body.rgp-wall .pz-spot-chip, body.rgp-wall .pz-spot-card { display: none !important; }
body.rgp-nocopilot .taskbar .tb-copilot { display: none !important; }
body.rgp-nowidgets .taskbar .tb-widgets, body.rgp-nowidgets .sh2-wb { display: none !important; }
body.rgp-noweb .search-panel .rgp-web, body.rgp-noweb .start-menu .rgp-web, body.rgp-noweb .search-panel .sp-tabs [data-m="images"] { display: none !important; }
body.rgp-nopowerbtn .rgp-lock-power { display: none !important; }
.lock-screen.rgp-nolastuser .rc-users { display: none !important; }
.rgp-user-in { display: block; width: 100%; box-sizing: border-box; margin: 0 0 8px; padding: 9px 12px; border-radius: 6px; border: 1px solid rgba(255,255,255,.3); background: rgba(0,0,0,.35); color: #fff; font: inherit; outline: none; }
.rgp-user-in:focus { border-color: var(--accent, #4aa3ff); }
.rgp-user-in::placeholder { color: rgba(255,255,255,.6); }
.rgp-lock-power { position: absolute; right: 78px; bottom: 24px; display: flex; flex-direction: column; align-items: flex-end; gap: 10px; z-index: 5; }
.rgp-lock-pb { width: 44px; height: 44px; border-radius: 8px; border: 0; background: rgba(255,255,255,.12); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; }
.rgp-lock-pb:hover, .rgp-lock-pb:focus-visible { background: rgba(255,255,255,.26); outline: none; }
.rgp-lock-pw { display: flex; flex-direction: column; min-width: 150px; padding: 4px; border-radius: 8px; background: rgba(32,32,32,.92); border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 30px rgba(0,0,0,.4); }
.rgp-lock-pw[hidden] { display: none; }
.rgp-lock-pw button { text-align: left; padding: 8px 12px; border: 0; border-radius: 5px; background: none; color: #fff; font: inherit; font-size: .9rem; cursor: pointer; }
.rgp-lock-pw button:hover { background: rgba(255,255,255,.12); }
.rgp-legal { position: absolute; inset: 0; z-index: 7500; display: flex; align-items: center; justify-content: center; background: #0b3a6b; color: #fff; padding: 24px; }
.rgp-legal-in { max-width: 640px; width: 100%; }
.rgp-legal-cap { margin: 0 0 16px; font-size: 1.7rem; font-weight: 300; overflow-wrap: anywhere; }
.rgp-legal-text { margin: 0 0 28px; font-size: 1rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 50vh; overflow: auto; }
.rgp-legal-ok { min-width: 120px; padding: 9px 20px; border: 2px solid #fff; border-radius: 3px; background: rgba(255,255,255,.14); color: #fff; font: inherit; cursor: pointer; }
.rgp-legal-ok:hover, .rgp-legal-ok:focus-visible { background: rgba(255,255,255,.28); outline: none; }
.rgp-mask { position: absolute; inset: 0; z-index: 8800; display: flex; align-items: center; justify-content: center; padding: 12px; background: rgba(0,0,0,.2); }
.rgp-box { width: 420px; max-width: 100%; border-radius: 8px; overflow: hidden; background: #f9f9f9; color: #1b1b1b; border: 1px solid rgba(0,0,0,.2); box-shadow: 0 16px 48px rgba(0,0,0,.35); font-size: .9rem; }
.rgp-box-t { display: flex; align-items: center; justify-content: space-between; padding: 8px 6px 8px 14px; font-size: .82rem; }
.rgp-box-x { width: 30px; height: 26px; border: 0; border-radius: 4px; background: none; color: inherit; cursor: pointer; }
.rgp-box-x:hover { background: #c42b1c; color: #fff; }
.rgp-box-b { display: flex; gap: 14px; align-items: flex-start; padding: 10px 18px 20px; line-height: 1.45; }
.rgp-box-ic { flex: none; display: flex; }
.rgp-box-msg { overflow-wrap: anywhere; }
.rgp-box-f { display: flex; justify-content: flex-end; padding: 12px 16px; background: #f0f0f0; border-top: 1px solid rgba(0,0,0,.08); }
.rgp-box-ok { min-width: 86px; padding: 6px 16px; border-radius: 4px; border: 1px solid var(--accent, #0067c0); background: var(--accent, #0067c0); color: #fff; font: inherit; cursor: pointer; }
body.dark .rgp-box { background: #2b2b2b; color: #f2f2f2; border-color: rgba(255,255,255,.14); }
body.dark .rgp-box-f { background: #202020; border-top-color: rgba(255,255,255,.08); }
.rgp-managed { margin: 0 0 12px; padding: 10px 14px; border-radius: 6px; font-size: .88rem; color: #c42b1c; background: rgba(196,43,28,.08); border: 1px solid rgba(196,43,28,.25); }
body.dark .rgp-managed { color: #ff99a4; background: rgba(255,153,164,.08); border-color: rgba(255,153,164,.25); }
.w12s-list.rgp-hide { display: none !important; }
.w12s-list.rgp-lock, .w12s-list > .rgp-lock, .pt-wu-row.rgp-lock { pointer-events: none; opacity: .5; user-select: none; }
.rgp-tm-run { margin-left: auto; padding: 5px 12px; border-radius: 5px; border: 1px solid rgba(128,128,128,.4); background: none; color: inherit; font: inherit; font-size: .82rem; cursor: pointer; }
.rgp-tm-run:hover { background: rgba(128,128,128,.18); }
`;
    document.head.appendChild(st);
  }

  // ---------------------------------------------------------------- start-up
  // Read every bound value from the saved registry and apply it. Runs before sign-in and at each desktop build.
  function seed() {
    const keys = {};   // key path -> its values by lower-case name (each key is read once)
    SEEDS.forEach((s) => {
      try {
        let vals = keys[s.path];
        if (!vals) { vals = keys[s.path] = {}; const node = Registry.nodeAt(s.path); if (node) Registry.valuesOf(node, node.path).forEach((v) => { if (v.kind !== "default") vals[v.name.toLowerCase()] = v.data; }); }
        const d = vals[s.name.toLowerCase()];
        cur[s.k] = d === undefined || d === null ? null : s.conv(d);
      } catch (_) {}
    });
    Object.keys(FLAGS).forEach((k) => refresh(k, { boot: true }));
    try { applyForcedWall(); applyLockImg(); applyShell(); } catch (_) {}
  }
  function hooks() { try { hookApps(); hookLock(); hookTerminal(); } catch (_) {} }
  function onDesktop() {
    hooks(); seed(); tagWeb(); watchSettings();
    if (on("nowallchange")) wallSnap = JSON.stringify(wallState());
    startShellProgram();
  }
  // The last way back. While a restriction is on, three restarts in a row within a few seconds open Advanced
  // startup (Command Prompt with `reg`, Safe Mode, System Restore), like a real PC that fails to start.
  function quickRestarts() {
    try {
      const key = "win12_rgp_restarts" + (window.WIN12_VM_DEPTH ? "__vm" + window.WIN12_VM_DEPTH : "");
      if (!Object.keys(FLAGS).some(on) && !noShell()) { sessionStorage.removeItem(key); return; }
      const now = Date.now(); let last = null;
      try { last = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (_) {}
      const n = last && now - last.t < 3000 ? (last.n | 0) + 1 : 1;
      // The start-up code reads this mark a moment later (or at the next start) and opens Advanced startup.
      if (n >= 3 && window.Recovery && Recovery.patchCfg) { sessionStorage.removeItem(key); Recovery.patchCfg((c) => { c.winre = true; }); return; }
      sessionStorage.setItem(key, JSON.stringify({ n, t: now }));
    } catch (_) {}
  }
  function start() { try { css(); hooks(); seed(); quickRestarts(); } catch (_) {} }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("load", hooks);
})();
