/* Windhawk for Windows 12 — a recreation of Windhawk (windhawk.net, by Ramen Software), the free,
   open-source Windows customization tool, as an app inside this Windows 12 simulation.

   What it does here:
   - Browse a catalog of community "mods" (Explore), install them, turn them on / off, change their
     settings, read their Details (readme), Source code and Changelog, and see each mod's log.
   - A mod is a small piece of JavaScript that REALLY changes this simulated Windows 12 (taskbar, clock,
     corners, Start, …) live, without a reload, and fully reverts when it is turned off or uninstalled.
   - Tray icon + quick flyout (like PowerToys), Safe mode (pauses every mod), Hide tray icon,
     simulated "Check for updates", Clear logs, About.
   - Not installed by default: get it from the Store (Utilities). While the Windhawk app itself is
     not installed, no mod runs (uninstalling Windhawk from the Store stops every mod; their data is
     kept for a reinstall).

   Mods are registered by later script files (js/windhawk-mods-*.js) through the runtime API:

     Windhawk.registerMod({
       id: "taskbar-height", name: "Taskbar height and icon size", author: "w12-community",
       version: "1.2.0", updated: "2026-10-14", category: "Taskbar",   // see CATEGORIES below
       description: "one line", readme: "markdown-ish", changelog: [{ version, date, notes }],
       installs: 123456, rating: 4.7,
       settings: [{ key, label, type: "boolean"|"number"|"string"|"select"|"color", default,
                    min, max, step, options: [{ value, label }], description }],
       source: "optional; generated from apply/onSettingsChanged when omitted",
       apply(settings, ctx) { …; return function cleanup() { … } },   // idempotent; cleanup fully reverts
       onSettingsChanged(settings, ctx) { … }                           // optional; default = cleanup + apply
     });

   ctx (one per running mod; everything it creates is undone automatically when the mod stops):
     ctx.id, ctx.settings (current values)
     ctx.css(cssText)                      -> remover();  remover.update(newCss), remover.element (<style data-wh-mod=id>)
     ctx.on(target, type, handler, opts)   -> remover()
     ctx.observe(root, options, callback)  -> the MutationObserver (disconnected on cleanup)
     ctx.interval(fn, ms) / ctx.timeout(fn, ms) -> timer id (cleared on cleanup)
     ctx.onDesktop(fn)                     -> fn(taskbarEl, desktopEl) now if the taskbar exists and again
                                              whenever the desktop / taskbar is rebuilt; fn may return a
                                              cleanup for that taskbar. Returns remover().
     ctx.onCleanup(fn)                     -> extra cleanup, run after the mod's own cleanup
     ctx.patch(obj, name, make)            -> obj[name] = make(original); restored on cleanup (safe even when
                                              another script wrapped it later: the wrapper then just passes through)
     ctx.log(msg, level?)                  -> shown on the mod's Log tab ("info" | "warn" | "error")
     ctx.taskbar(), ctx.desktop(), ctx.screen(), ctx.isDark()
   Every callback given to ctx (and apply / cleanup / onSettingsChanged) runs inside try/catch: a
   throwing mod is stopped, turned off and reported ("… crashed and was disabled"); the sim keeps running.

   State: State.data.appData.windhawk = { v, mods: { [id]: { installed, enabled, settings, installedAt,
          version, crashed? } }, safeMode, hideTray, lastCheck, sort, cat }.
   Styles: css/windhawk.css (every class prefixed wh-). Icon: assets/windhawk.png (+ Icon.register fallback). */
(function () {
  "use strict";
  if (window.Windhawk && window.Windhawk.__core) return;

  // =====================================================================
  //  Helpers
  // =====================================================================
  const APP_ID = "windhawk";
  const VERSION = "1.6";
  const CATEGORIES = ["Taskbar", "Start menu", "Windows", "File Explorer", "Desktop", "Input", "Fun", "System"];
  const S = () => State.data;
  const scr = () => document.getElementById("screen") || document.body;
  const save = () => { try { State.save(); } catch (e) {} };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const isDark = () => document.body.classList.contains("dark");
  const coarse = () => { try { return matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } };
  function el(html) { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; }
  const appIcon = (size) => (window.Icon ? (size ? Icon.box(APP_ID, "Windhawk", size) : Icon.mini(APP_ID, "Windhawk")) : "");
  const noop = () => {};
  const clone = (o) => { try { return JSON.parse(JSON.stringify(o)); } catch (e) { return Object.assign({}, o); } };
  const SCRIPT_V = (() => { try { const s = document.currentScript && document.currentScript.src; const m = s && s.match(/[?&]v=([^&#]+)/); return m ? m[1] : ""; } catch (e) { return ""; } })();
  const PNG = "assets/windhawk.png" + (SCRIPT_V ? "?v=" + SCRIPT_V : "");

  function ensureCss() {
    if (document.querySelector('link[href*="windhawk.css"]') || document.getElementById("wh-css")) return;
    const l = document.createElement("link"); l.id = "wh-css"; l.rel = "stylesheet"; l.href = "css/windhawk.css" + (SCRIPT_V ? "?v=" + SCRIPT_V : ""); document.head.appendChild(l);
  }

  // Dates are "YYYY-MM-DD" (local, no time zone shift).
  function parseDay(s) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || "")); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function fmtDay(s) { const d = parseDay(s); return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; }
  function today() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function fmtCount(n) {
    n = +n || 0;
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "K";
    return String(Math.round(n));
  }
  function cmpVer(a, b) {
    const pa = String(a || "0").split(/[.\-]/).map((x) => parseInt(x, 10) || 0), pb = String(b || "0").split(/[.\-]/).map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d > 0 ? 1 : -1; }
    return 0;
  }
  function fmtTime(t) { const d = new Date(t); return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }); }

  // ---------- icons (inline SVG, never emoji) ----------
  const svg = (d, size, extra) => `<svg viewBox="0 0 24 24" width="${size || 18}" height="${size || 18}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ""}>${d}</svg>`;
  const IC = {
    home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M5.5 9.5V20h4.8v-6h3.4v6h4.8V9.5"/>',
    explore: '<circle cx="12" cy="12" r="8.8"/><path d="M15.6 8.4l-2.2 5-5 2.2 2.2-5z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    back: '<path d="M14.5 18l-6-6 6-6"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.9-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14.3c1.7.6 2.8 2.2 3.1 4.7"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14"/>',
    trash: '<path d="M4 7h16M9.5 7V4.8h5V7M6.5 7l1 12.5h9l1-12.5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    power: '<path d="M12 3.5v8"/><path d="M6.3 7a8 8 0 1 0 11.4 0"/>',
    code: '<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5"/>',
    info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 11v5.5M12 7.6v.4"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.4-7.5 9.5-4.3-1.1-7.5-4.9-7.5-9.5V6z"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/>',
    history: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5V9h4.5"/><path d="M12 8v4.5l3 2"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    up: '<path d="M12 20V8.5M7 13l5-5 5 5M5 4.5h14"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  };
  const ic = (k, size) => svg(IC[k] || "", size);
  const CAT = {
    "Taskbar": { color: "#1677ff", d: '<rect x="3" y="15" width="18" height="5" rx="1.5"/><path d="M7 17.5h1.5M11 17.5h2M15.5 17.5H17"/><rect x="5" y="4" width="14" height="8" rx="1.5" opacity=".55"/>' },
    "Start menu": { color: "#722ed1", d: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>' },
    "Windows": { color: "#08979c", d: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9h18M6 6.8h.01M8.5 6.8h.01"/>' },
    "File Explorer": { color: "#d48806", d: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.4l2 2h8.6A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>' },
    "Desktop": { color: "#c41d7f", d: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/>' },
    "Input": { color: "#389e0d", d: '<rect x="2.5" y="7" width="19" height="11" rx="2"/><path d="M6 10.5h1M9.5 10.5h1M13 10.5h1M16.5 10.5h1M7.5 14.5h9"/>' },
    "Fun": { color: "#d4380d", d: '<path d="M12 3l2.2 5.3 5.8.5-4.4 3.8 1.4 5.6L12 15.3 7 18.2l1.4-5.6L4 8.8l5.8-.5z"/>' },
    "System": { color: "#595959", d: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9.5 9.5h5v5h-5zM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>' },
  };
  const catIc = (cat, size) => { const c = CAT[cat] || CAT.System; return `<span class="wh-cat-ic" style="--wh-cat:${c.color};width:${size || 36}px;height:${size || 36}px" aria-hidden="true">${svg(c.d, Math.round((size || 36) * 0.56), ' stroke-width="1.7"')}</span>`; };
  const STAR = '<path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5-4.9-4.5 6.6-.8z"/>';
  function stars(r) {
    const row = (cls) => `<svg class="${cls}" viewBox="0 0 120 24" width="70" height="14" aria-hidden="true">${[0, 1, 2, 3, 4].map((i) => `<g transform="translate(${i * 24} 0)">${STAR}</g>`).join("")}</svg>`;
    const pct = clamp((+r || 0) / 5, 0, 1) * 100;
    return `<span class="wh-stars" role="img" aria-label="Rated ${(+r || 0).toFixed(1)} out of 5">${row("wh-stars-bg")}<span class="wh-stars-fg" style="width:${pct.toFixed(1)}%">${row("")}</span></span>`;
  }

  // =====================================================================
  //  Store  (State.data.appData.windhawk)
  // =====================================================================
  const SORTS = [["popular", "Most popular"], ["rating", "Top rated"], ["newest", "Newest"], ["updated", "Last updated"], ["name", "Alphabetical"]];
  function ad() { const d = S(); if (!d.appData || typeof d.appData !== "object") d.appData = {}; return d.appData; }
  function store() {
    const a = ad();
    let w = a.windhawk; if (!w || typeof w !== "object") w = a.windhawk = {};
    if (!w.v) w.v = 1;
    if (!w.mods || typeof w.mods !== "object") w.mods = {};
    Object.keys(w.mods).forEach((id) => { const r = w.mods[id]; if (!r || typeof r !== "object" || !r.installed) delete w.mods[id]; });
    if (typeof w.safeMode !== "boolean") w.safeMode = false;
    if (typeof w.hideTray !== "boolean") w.hideTray = false;
    if (typeof w.lastCheck !== "number") w.lastCheck = 0;
    if (!SORTS.some((s) => s[0] === w.sort)) w.sort = "popular";
    if (w.cat !== "All" && CATEGORIES.indexOf(w.cat) < 0) w.cat = "All";
    return w;
  }
  const recOf = (id) => { const r = store().mods[id]; return r && r.installed ? r : null; };

  // Is the Windhawk app itself installed? (Store install; same rule as the Store / Start menu.)
  function hostInstalled() {
    try {
      if (window.SettingsParts && typeof SettingsParts.isInstalled === "function") return !!SettingsParts.isInstalled(APP_ID);
      return (window.EXTRA_DEFAULT_APPS || []).indexOf(APP_ID) >= 0 || (S().installedApps || []).indexOf(APP_ID) >= 0;
    } catch (e) { return false; }
  }

  // =====================================================================
  //  Registry
  // =====================================================================
  const REG = new Map();          // id -> normalized mod definition (registration order)
  const TYPES = ["boolean", "number", "string", "select", "color"];
  const str = (v, max) => (v == null ? "" : String(v)).slice(0, max || 4000);
  function normOptions(opts) {
    if (!Array.isArray(opts)) return [];
    return opts.map((o) => (o && typeof o === "object" ? { value: o.value, label: str(o.label != null ? o.label : o.value, 120) } : { value: o, label: str(o, 120) })).filter((o) => o.value != null);
  }
  function normSetting(s) {
    if (!s || typeof s !== "object" || !/^[A-Za-z_$][\w$]*$/.test(String(s.key || ""))) return null;
    let type = TYPES.indexOf(s.type) >= 0 ? s.type : typeof s.default === "boolean" ? "boolean" : typeof s.default === "number" ? "number" : Array.isArray(s.options) ? "select" : "string";
    const o = { key: String(s.key), label: str(s.label || s.key, 120), type, description: str(s.description, 400) };
    if (type === "number") {
      o.min = isFinite(+s.min) && s.min !== null && s.min !== "" ? +s.min : null;
      o.max = isFinite(+s.max) && s.max !== null && s.max !== "" ? +s.max : null;
      o.step = isFinite(+s.step) && +s.step > 0 ? +s.step : 1;
      o.default = isFinite(+s.default) ? +s.default : (o.min != null ? o.min : 0);
      o.unit = str(s.unit, 12);
    } else if (type === "boolean") o.default = !!s.default;
    else if (type === "select") { o.options = normOptions(s.options); o.default = o.options.some((x) => x.value === s.default) ? s.default : (o.options[0] ? o.options[0].value : ""); }
    else if (type === "color") o.default = /^#[0-9a-f]{6}$/i.test(s.default || "") ? s.default.toLowerCase() : "#0078d4";
    else { o.default = str(s.default, 500); o.placeholder = str(s.placeholder, 120); }
    return o;
  }
  function normDef(d) {
    if (!d || typeof d !== "object") throw new Error("registerMod needs an object");
    const id = String(d.id || "").trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('A mod id must be kebab-case, like "taskbar-height" (got "' + id + '")');
    if (typeof d.apply !== "function") throw new Error('Mod "' + id + '" needs an apply(settings, ctx) function');
    const settings = (Array.isArray(d.settings) ? d.settings : []).map(normSetting).filter(Boolean);
    const changelog = (Array.isArray(d.changelog) ? d.changelog : []).filter((c) => c && typeof c === "object").map((c) => ({ version: str(c.version, 20), date: parseDay(c.date) ? c.date : "", notes: Array.isArray(c.notes) ? c.notes.map((n) => str(n, 400)) : str(c.notes, 2000) }));
    const updated = parseDay(d.updated) ? d.updated : (changelog[0] && changelog[0].date) || today();
    const dates = changelog.map((c) => c.date).filter(Boolean).sort();
    return {
      id, name: str(d.name || id, 120), author: str(d.author || "w12-community", 60), version: str(d.version || "1.0.0", 20),
      updated, published: dates[0] || updated,
      category: CATEGORIES.indexOf(d.category) >= 0 ? d.category : "System",
      description: str(d.description, 300), readme: str(d.readme, 20000), changelog,
      installs: Math.max(0, Math.round(+d.installs || 0)), rating: clamp(+d.rating || 0, 0, 5),
      settings, source: typeof d.source === "string" && d.source.trim() ? d.source : null,
      apply: d.apply, onSettingsChanged: typeof d.onSettingsChanged === "function" ? d.onSettingsChanged : null,
    };
  }
  function registerMod(d) {
    let def;
    try { def = normDef(d); } catch (e) { console.warn("[Windhawk] registerMod:", e.message); return false; }
    if (REG.has(def.id)) { console.warn('[Windhawk] mod "' + def.id + '" was registered twice; the newer one replaces it.'); stop(def.id, "replaced"); }
    REG.set(def.id, def);
    log(def.id, "Registered (v" + def.version + ")", "debug");
    sync();                      // applied now if installed + enabled (mods registered after boot)
    changed(def.id, "register");
    return true;
  }

  // ---------- settings values ----------
  function defaultsOf(def) { const o = {}; def.settings.forEach((s) => { o[s.key] = s.default; }); return o; }
  function coerce(s, v) {
    switch (s.type) {
      case "boolean": return typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : s.default;
      case "number": {
        let n = typeof v === "number" ? v : parseFloat(v);
        if (!isFinite(n)) return s.default;
        if (s.min != null) n = Math.max(s.min, n);
        if (s.max != null) n = Math.min(s.max, n);
        if (s.step) { const base = s.min != null ? s.min : 0; n = base + Math.round((n - base) / s.step) * s.step; n = +n.toFixed(6); }
        return n;
      }
      case "select": { const o = s.options.find((x) => String(x.value) === String(v)); return o ? o.value : s.default; }
      case "color": return /^#[0-9a-f]{6}$/i.test(String(v || "")) ? String(v).toLowerCase() : s.default;
      default: return v == null ? s.default : String(v).slice(0, 500);
    }
  }
  function sanitize(def, obj) { const o = {}; obj = obj && typeof obj === "object" ? obj : {}; def.settings.forEach((s) => { o[s.key] = s.key in obj ? coerce(s, obj[s.key]) : s.default; }); return o; }
  function effSettings(id) { const def = REG.get(id), r = recOf(id); return def ? sanitize(def, r && r.settings) : {}; }

  // =====================================================================
  //  Logs (in memory; Clear logs in Settings)
  // =====================================================================
  const LOGS = {};
  function log(id, msg, level) {
    const L = LOGS[id] || (LOGS[id] = []);
    L.push({ t: Date.now(), level: level || "info", msg: str(msg, 600) });
    if (L.length > 250) L.splice(0, L.length - 250);
    if (App.showingLog(id)) App.queue();
  }

  // =====================================================================
  //  Runtime
  // =====================================================================
  const RUN = new Map();          // id -> running instance
  let booted = false;             // the desktop / taskbar has appeared at least once
  let lastTb = null;              // the taskbar the desktop hooks last ran for

  function currentTaskbar() {
    try { const t = window.WM && WM.taskbarEl && WM.taskbarEl(); if (t && t.isConnected) return t; } catch (e) {}
    const all = document.querySelectorAll("#screen > .taskbar");
    return all.length ? all[all.length - 1] : null;
  }
  const currentDesktop = () => { const all = document.querySelectorAll("#screen > .desktop"); return all.length ? all[all.length - 1] : null; };

  function shouldRunAll() { return booted && hostInstalled() && !store().safeMode; }
  function shouldRun(id, all) { const r = recOf(id); return !!(all && REG.has(id) && r && r.enabled); }

  // Start / stop every mod so the running set matches the stored state.
  let syncing = false, resync = false;
  function sync() {
    if (syncing) { resync = true; return; }
    syncing = true;
    try {
      do {
        resync = false;
        const all = shouldRunAll();
        RUN.forEach((inst, id) => { if (!shouldRun(id, all) || REG.get(id) !== inst.def) stop(id, all ? "off" : "paused"); });
        REG.forEach((def, id) => { if (shouldRun(id, all) && !RUN.has(id)) start(id); });
      } while (resync);
    } finally { syncing = false; }
  }

  function guard(inst, fn, where) {
    return function () {
      if (!inst.alive) return undefined;
      try { return fn.apply(this, arguments); } catch (e) { crash(inst, e, where); return undefined; }
    };
  }
  function makeCtx(inst) {
    const id = inst.id;
    const add = (kind, fn) => {
      const d = { kind, fn };
      inst.disposers.push(d);
      if (inst.scope) inst.scope.push(d);   // created inside an onDesktop hook: released with that hook
      return function remove() {
        const i = inst.disposers.indexOf(d); if (i < 0) return;
        inst.disposers.splice(i, 1);
        try { fn(); } catch (e) { log(id, "Cleanup step failed: " + (e && e.message), "warn"); }
      };
    };
    const ctx = {
      id,
      get settings() { return Object.assign({}, inst.settings); },
      css(text) {
        if (!inst.alive) { const r = noop.bind(null); r.update = noop; return r; }
        const st = document.createElement("style");
        st.setAttribute("data-wh-mod", id); st.textContent = String(text == null ? "" : text);
        document.head.appendChild(st);
        const rm = add("style", () => st.remove());
        rm.update = (t) => { st.textContent = String(t == null ? "" : t); };
        rm.element = st;
        return rm;
      },
      on(target, type, handler, opts) {
        if (!inst.alive || !target || typeof target.addEventListener !== "function" || typeof handler !== "function") return noop;
        const h = guard(inst, handler, type + " handler");
        target.addEventListener(type, h, opts);
        return add("passive", () => target.removeEventListener(type, h, opts));
      },
      observe(root, options, callback) {
        if (!inst.alive || !root || typeof callback !== "function") return null;
        const mo = new MutationObserver(guard(inst, callback, "observer"));
        mo.observe(root, options || { childList: true, subtree: true });
        add("passive", () => mo.disconnect());
        return mo;
      },
      interval(fn, ms) {
        if (!inst.alive || typeof fn !== "function") return 0;
        const t = setInterval(guard(inst, fn, "interval"), Math.max(16, +ms || 1000));
        add("passive", () => clearInterval(t));
        return t;
      },
      timeout(fn, ms) {
        if (!inst.alive || typeof fn !== "function") return 0;
        const g = guard(inst, fn, "timeout");
        let d = null;
        const t = setTimeout(function () {
          // Fired: drop its own disposer (nothing left to clear) so the list does not grow.
          const i = inst.disposers.indexOf(d); if (i >= 0) inst.disposers.splice(i, 1);
          return g.apply(this, arguments);
        }, Math.max(0, +ms || 0));
        add("passive", () => clearTimeout(t));
        d = inst.disposers[inst.disposers.length - 1];
        return t;
      },
      onDesktop(fn) {
        if (!inst.alive || typeof fn !== "function") return noop;
        const hook = { fn: guard(inst, fn, "onDesktop"), cleanup: null, tb: null };
        inst.hooks.push(hook);
        const tb = currentTaskbar();
        if (tb) runHook(inst, hook, tb);
        return () => { const i = inst.hooks.indexOf(hook); if (i >= 0) inst.hooks.splice(i, 1); endHook(inst, hook); };
      },
      onCleanup(fn) { return typeof fn === "function" && inst.alive ? add("final", fn) : noop; },
      patch(obj, name, make) {
        if (!inst.alive || !obj || typeof make !== "function") return noop;
        const orig = obj[name];
        const repl = make(orig);
        if (typeof repl !== "function") return noop;
        let on = true;
        const safeRepl = guard(inst, repl, "patched " + name);
        const wrapper = function () { return on && inst.alive ? safeRepl.apply(this, arguments) : (typeof orig === "function" ? orig.apply(this, arguments) : undefined); };
        obj[name] = wrapper;
        return add("final", () => { on = false; if (obj[name] === wrapper) obj[name] = orig; });
      },
      log(msg, level) { log(id, msg, level === "warn" || level === "error" ? level : "info"); },
      taskbar: currentTaskbar,
      desktop: currentDesktop,
      screen: scr,
      isDark,
    };
    return ctx;
  }
  function runHook(inst, hook, tb) {
    endHook(inst, hook);
    if (!inst.alive) return;
    hook.tb = tb;
    const prev = inst.scope;
    inst.scope = hook.res = [];
    let r;
    try { r = hook.fn(tb, currentDesktop()); } finally { inst.scope = prev; }
    if (typeof r === "function") hook.cleanup = r;
  }
  // Release what one run of a hook created (ctx.on / observe / css / timers inside it) and its cleanup.
  function endHook(inst, hook) {
    const res = hook.res || []; hook.res = null;
    const release = (kind) => {
      for (let i = res.length - 1; i >= 0; i--) {
        const d = res[i]; if (kind && d.kind !== kind) continue;
        res.splice(i, 1);
        const j = inst.disposers.indexOf(d); if (j < 0) continue;
        inst.disposers.splice(j, 1);
        try { d.fn(); } catch (e) { log(inst.id, "Cleanup step failed: " + (e && e.message), "warn"); }
      }
    };
    release("passive");
    const c = hook.cleanup; hook.cleanup = null; hook.tb = null;
    if (c) { try { c(); } catch (e) { if (inst.alive) crash(inst, e, "onDesktop cleanup"); else log(inst.id, "Desktop cleanup failed: " + (e && e.message), "warn"); } }
    release(null);
  }

  function start(id) {
    const def = REG.get(id); if (!def || RUN.has(id)) return;
    const inst = { id, def, alive: true, crashed: false, disposers: [], hooks: [], cleanup: null, settings: effSettings(id) };
    inst.ctx = makeCtx(inst);
    RUN.set(id, inst);
    let ret;
    try { ret = def.apply(Object.assign({}, inst.settings), inst.ctx); }
    catch (e) { crash(inst, e, "apply"); return; }
    if (typeof ret === "function") inst.cleanup = ret;
    if (!inst.alive) { // crashed inside apply through one of its callbacks: undo what apply did
      if (typeof ret === "function") { try { ret(); } catch (e) {} }
      return;
    }
    log(id, "Mod loaded", "info");
  }
  // Undo everything a running instance did. Returns the error its cleanup threw, if any.
  function teardown(inst) {
    inst.alive = false;
    let err = null;
    const run = (kind) => {
      for (let i = inst.disposers.length - 1; i >= 0; i--) {
        const d = inst.disposers[i]; if (kind && d.kind !== kind) continue;
        inst.disposers.splice(i, 1);
        try { d.fn(); } catch (e) { log(inst.id, "Cleanup step failed: " + (e && e.message), "warn"); }
      }
    };
    run("passive");                                          // listeners, observers, timers first: nothing reacts to the revert
    inst.hooks.splice(0).forEach((h) => endHook(inst, h));  // per-taskbar cleanups
    if (inst.cleanup) { const c = inst.cleanup; inst.cleanup = null; try { c(); } catch (e) { err = e; } }
    run(null);                                               // styles, patches, onCleanup
    return err;
  }
  function stop(id, reason) {
    const inst = RUN.get(id); if (!inst) return;
    RUN.delete(id);
    const err = teardown(inst);
    if (err) { disableCrashed(inst, err, "cleanup"); return; }
    log(id, reason === "paused" ? "Mod paused" : "Mod unloaded", "info");
  }
  function crash(inst, err, where) {
    const msg = (err && err.message) || String(err);
    if (inst.crashed) { log(inst.id, "Error after crash (" + where + "): " + msg, "error"); return; }
    inst.crashed = true;
    try { console.warn("[Windhawk] mod \"" + inst.id + "\" crashed in " + where + ":", err); } catch (e) {}
    if (RUN.get(inst.id) === inst) RUN.delete(inst.id);
    if (inst.alive) { const e2 = teardown(inst); if (e2) log(inst.id, "Its cleanup failed too: " + (e2 && e2.message), "error"); }
    disableCrashed(inst, err, where);
  }
  function disableCrashed(inst, err, where) {
    inst.crashed = true;
    const msg = ((err && err.message) || String(err)).slice(0, 300);
    log(inst.id, "Crashed in " + where + ": " + msg + " — the mod was turned off.", "error");
    const r = recOf(inst.id);
    if (r) { r.enabled = false; r.crashed = { at: Date.now(), where, msg }; save(); }
    try { if (window.Notify) Notify.show({ icon: appIcon(), title: esc('Mod "' + inst.def.name + '" crashed and was disabled'), body: esc(msg), onClick: () => App.open("mod:" + inst.id + ":log") }); } catch (e) {}
    changed(inst.id, "crash");
  }

  // ---------- desktop detection ----------
  // The runtime watches #screen for a (new) .taskbar: the first one boots the mods, a new one
  // (WM.buildDesktop re-run) re-runs every ctx.onDesktop hook. A 1 s poll backs the observer up.
  function desktopCheck() {
    const tb = currentTaskbar();
    if (tb && !booted) { booted = true; sync(); }
    if (tb !== lastTb) {
      lastTb = tb;
      RUN.forEach((inst) => inst.hooks.slice().forEach((h) => { if (h.tb !== tb) { if (tb) runHook(inst, h, tb); else endHook(inst, h); } }));
      Tray.ensure();
    }
  }
  // Every second: notice a new taskbar, Windhawk being uninstalled / reinstalled from the Store, or
  // State.data being swapped (account switch), and bring the running mods in line with the store.
  let hostWas = null;
  function poll() {
    desktopCheck();
    const h = hostInstalled();
    sync();
    if (h !== hostWas) { const first = hostWas === null; hostWas = h; if (!first) changed(null, "host"); }
    Tray.ensure();
  }
  function watchScreen() {
    const s = document.getElementById("screen");
    if (!s) return false;
    try { new MutationObserver(() => desktopCheck()).observe(s, { childList: true }); } catch (e) {}
    desktopCheck();
    return true;
  }

  // ---------- change notifications (UI + other scripts) ----------
  function changed(id, what) {
    App.queue(); Tray.refresh();
    try { window.dispatchEvent(new CustomEvent("windhawk-change", { detail: { id: id || null, what: what || "" } })); } catch (e) {}
  }

  // =====================================================================
  //  Public mutators
  // =====================================================================
  function install(id) {
    const def = REG.get(id); if (!def) return false;
    const w = store();
    if (!recOf(id)) {
      w.mods[id] = { installed: true, enabled: true, settings: defaultsOf(def), installedAt: Date.now(), version: def.version };
      save(); log(id, "Installed v" + def.version, "info");
    } else if (!w.mods[id].enabled) { w.mods[id].enabled = true; delete w.mods[id].crashed; save(); }
    sync(); changed(id, "install");
    return true;
  }
  function uninstall(id) {
    const w = store(); if (!w.mods[id]) return false;
    stop(id, "uninstall");
    delete w.mods[id]; save();
    log(id, "Uninstalled", "info");
    sync(); changed(id, "uninstall");
    return true;
  }
  function enable(id, on) {
    const r = recOf(id); if (!r) return false;
    on = on === undefined ? true : !!on;
    r.enabled = on; if (on) delete r.crashed;
    save(); log(id, on ? "Enabled" : "Disabled", "info");
    sync(); changed(id, "enable");
    return true;
  }
  function setSettings(id, obj) {
    const def = REG.get(id), r = recOf(id); if (!def || !r) return false;
    r.settings = sanitize(def, Object.assign({}, effSettings(id), obj && typeof obj === "object" ? obj : {}));
    save(); log(id, "Settings saved", "info");
    const inst = RUN.get(id);
    if (inst) {
      inst.settings = Object.assign({}, r.settings);
      if (def.onSettingsChanged) {
        try { def.onSettingsChanged(Object.assign({}, inst.settings), inst.ctx); } catch (e) { crash(inst, e, "onSettingsChanged"); }
      } else { stop(id, "reload"); sync(); }
    }
    changed(id, "settings");
    return true;
  }
  function updateMod(id) {
    const def = REG.get(id), r = recOf(id); if (!def || !r) return false;
    r.version = def.version; save(); log(id, "Updated to v" + def.version, "info");
    if (RUN.has(id)) { stop(id, "reload"); sync(); }
    changed(id, "update");
    return true;
  }
  function setSafeMode(on) {
    if (on === undefined) return store().safeMode;
    store().safeMode = !!on; save(); sync(); changed(null, "safeMode");
    return store().safeMode;
  }
  function setHideTray(on) { store().hideTray = !!on; save(); Tray.ensure(); changed(null, "hideTray"); return store().hideTray; }
  const hasUpdate = (id) => { const def = REG.get(id), r = recOf(id); return !!(def && r && r.version && cmpVer(def.version, r.version) > 0); };
  function publicInfo(def) {
    const r = recOf(def.id);
    return {
      id: def.id, name: def.name, author: def.author, version: def.version, installedVersion: r ? r.version : null,
      category: def.category, description: def.description, updated: def.updated, published: def.published,
      installs: def.installs, rating: def.rating, installed: !!r, enabled: !!(r && r.enabled), active: RUN.has(def.id),
      crashed: r && r.crashed ? Object.assign({}, r.crashed) : null, hasUpdate: hasUpdate(def.id),
      settings: effSettings(def.id), schema: clone(def.settings),
    };
  }

  // =====================================================================
  //  Text rendering: readme (markdown-ish) + source code (highlighted)
  // =====================================================================
  function mdInline(s) {
    const codes = [];
    s = esc(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`);
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  }
  function md(src) {
    const lines = String(src || "").replace(/\r/g, "").split("\n"), out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (/^\s*```/.test(line)) {
        const buf = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
        i++; out.push(`<pre class="wh-md-pre"><code>${esc(buf.join("\n"))}</code></pre>`); continue;
      }
      let m = /^(#{1,4})\s+(.*)$/.exec(line);
      if (m) { const n = Math.min(5, m[1].length + 1); out.push(`<h${n}>${mdInline(m[2])}</h${n}>`); i++; continue; }
      if (/^\s*[-*]\s+/.test(line)) { const it = []; while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*[-*]\s+/, "")); out.push(`<ul>${it.map((x) => `<li>${mdInline(x)}</li>`).join("")}</ul>`); continue; }
      if (/^\s*\d+[.)]\s+/.test(line)) { const it = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) it.push(lines[i++].replace(/^\s*\d+[.)]\s+/, "")); out.push(`<ol>${it.map((x) => `<li>${mdInline(x)}</li>`).join("")}</ol>`); continue; }
      if (/^>\s?/.test(line)) { const it = []; while (i < lines.length && /^>\s?/.test(lines[i])) it.push(lines[i++].replace(/^>\s?/, "")); out.push(`<blockquote>${mdInline(it.join(" "))}</blockquote>`); continue; }
      if (!line.trim()) { i++; continue; }
      const p = [];
      while (i < lines.length && lines[i].trim() && !/^\s*(```|#{1,4}\s|[-*]\s|\d+[.)]\s|>)/.test(lines[i])) p.push(lines[i++].trim());
      if (!p.length) { out.push(`<p>${mdInline(line)}</p>`); i++; continue; }
      out.push(`<p>${mdInline(p.join(" "))}</p>`);
    }
    return out.join("");
  }

  const KW = new Set("const let var function return if else for while do of in new true false null undefined this typeof instanceof try catch finally throw break continue switch case default class extends async await void delete yield".split(" "));
  function highlight(src) {
    const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)/g;
    const toks = []; let last = 0, m;
    src = String(src || "").replace(/\t/g, "  ").replace(/\r/g, "");
    while ((m = re.exec(src))) {
      if (m.index > last) toks.push(["", src.slice(last, m.index)]);
      let cls = "";
      if (m[1]) cls = "com"; else if (m[2]) cls = "str"; else if (m[3]) cls = "num";
      else if (m[4]) cls = KW.has(m[4]) ? "kw" : /^\s*\(/.test(src.slice(re.lastIndex, re.lastIndex + 40)) ? "fn" : "";
      toks.push([cls, m[0]]); last = re.lastIndex;
    }
    if (last < src.length) toks.push(["", src.slice(last)]);
    const lines = [[]];
    toks.forEach(([cls, text]) => text.split("\n").forEach((part, k) => { if (k) lines.push([]); if (part) lines[lines.length - 1].push(cls ? `<span class="wh-tk-${cls}">${esc(part)}</span>` : esc(part)); }));
    return lines.map((l, n) => `<div class="wh-cl"><span class="wh-cn">${n + 1}</span><span class="wh-cc">${l.join("") || " "}</span></div>`).join("");
  }
  function dedent(fnText) {
    const lines = String(fnText).replace(/\r/g, "").split("\n");
    if (lines.length < 2) return fnText;
    const ind = lines.slice(1).filter((l) => l.trim()).reduce((m, l) => Math.min(m, l.match(/^ */)[0].length), 99);
    return [lines[0]].concat(lines.slice(1).map((l) => l.slice(Math.min(ind, l.match(/^ */)[0].length)))).join("\n");
  }
  function fnSource(name, f) {
    let t = dedent(Function.prototype.toString.call(f));
    if (/^(async\s+)?function\b/.test(t)) t = t.replace(/^(async\s+)?function\s*[\w$]*\s*\(/, "$1function " + name + "(");
    else if (/^(async\s+)?\(?[\w$,\s]*\)?\s*=>/.test(t)) t = "const " + name + " = " + t + ";";
    else t = t.replace(/^(async\s+)?[\w$]+\s*\(/, (x, a) => (a || "") + "function " + name + "(");
    return t;
  }
  function sourceOf(def) {
    if (def.source) return def.source;
    const head = ["// ==WindhawkMod==", "// @id           " + def.id, "// @name         " + def.name, "// @description  " + def.description,
      "// @version      " + def.version, "// @author       " + def.author, "// @category     " + def.category, "// @target       windows12-shell", "// ==/WindhawkMod=="];
    const set = def.settings.length ? ["", "// ==WindhawkModSettings==", "/*"].concat(def.settings.map((s) => {
      const v = s.type === "string" || s.type === "color" ? JSON.stringify(s.default) : String(s.default);
      const rows = ["- " + s.key + ": " + v, "  $name: " + s.label];
      if (s.description) rows.push("  $description: " + s.description);
      if (s.type === "select") rows.push("  $options:", ...s.options.map((o) => "  - " + JSON.stringify(o.value) + ": " + o.label));
      if (s.type === "number" && (s.min != null || s.max != null)) rows.push("  $range: [" + (s.min != null ? s.min : "") + ", " + (s.max != null ? s.max : "") + "]");
      return rows.join("\n");
    }), ["*/", "// ==/WindhawkModSettings=="]) : [];
    const body = ["", "// Runs when the mod is turned on. The function it returns undoes every change", "// when the mod is turned off or uninstalled.", fnSource("apply", def.apply)];
    if (def.onSettingsChanged) body.push("", "// Runs when you save new settings while the mod is on.", fnSource("onSettingsChanged", def.onSettingsChanged));
    return head.concat(set, body).join("\n") + "\n";
  }

  // =====================================================================
  //  App window
  // =====================================================================
  const App = (function () {
    let ref = null, root = null, main = null, queued = false;
    const ui = { page: "home", mod: null, tab: "details", back: "home", q: "", draft: {}, check: null };
    const installing = {}; // id -> { step: 0 | 1, at }

    function queue() {
      if (!root || queued) return;
      queued = true;
      Promise.resolve().then(() => { queued = false; if (root && root.isConnected) refresh(); });
    }
    const showingLog = (id) => !!(root && ui.page === "mod" && ui.mod === id && ui.tab === "log");

    function parseRoute(arg) {
      if (typeof arg !== "string" || !arg) return null;
      if (arg === "home" || arg === "explore" || arg === "settings") return { page: arg };
      if (arg === "about") return { page: "settings", about: true };
      let m = /^mod:([a-z0-9-]+)(?::(\w+))?$/.exec(arg);
      if (m) return { page: "mod", mod: m[1], tab: m[2] || "details" };
      if (REG.has(arg)) return { page: "mod", mod: arg, tab: "details" };
      return null;
    }

    function open(arg) {
      ensureCss();
      const r = parseRoute(arg);
      if (ref && ref.win.isConnected) { WM.focusWindow(ref.win); if (r) go(r); return ref; }
      const W = Math.min(1080, window.innerWidth - 24), H = Math.min(740, window.innerHeight - 96);
      ref = WM.createWindow({ title: "Windhawk", icon: appIcon(), width: Math.max(340, W), height: Math.max(360, H), appId: APP_ID, onClose: () => { ref = null; root = null; main = null; } });
      const win = ref.win;
      win.classList.add("wh-win");
      ref.body.classList.add("wh-host");
      ref.body.innerHTML = `<div class="wh-app">
        <header class="wh-top">
          <div class="wh-brand">${appIcon(26)}<b>Windhawk</b></div>
          <nav class="wh-nav" aria-label="Windhawk">
            <button class="wh-nav-b" data-go="home">${ic("home", 18)}<span>Home</span></button>
            <button class="wh-nav-b" data-go="explore">${ic("explore", 18)}<span>Explore</span></button>
            <button class="wh-nav-b" data-go="settings">${ic("gear", 18)}<span>Settings</span></button>
          </nav>
        </header>
        <div class="wh-banner-slot"></div>
        <main class="wh-main" tabindex="-1"></main>
      </div>`;
      root = ref.body.querySelector(".wh-app");
      main = root.querySelector(".wh-main");
      root.addEventListener("click", onClick);
      root.addEventListener("input", onInput);
      root.addEventListener("change", onChange);
      root.addEventListener("keydown", onKey);
      // Opens maximized on small screens (iPad portrait, phones) and on touch tablets in landscape.
      if (window.innerWidth < 900 || window.innerHeight < 560 || (coarse() && window.innerWidth < 1200)) {
        try { const e = WM.entryFor && WM.entryFor(win); if (e && e.setMaximized) e.setMaximized(true); else { const mx = win.querySelector(".win-controls .max"); if (mx) mx.click(); } } catch (e) {}
      }
      // Keep the bottom of the page clear of a floating taskbar that overlaps a maximized window.
      const fit = () => {
        if (!root) return;
        let b = 0;
        const tb = currentTaskbar();
        if (tb && win.classList.contains("maximized") && tb.offsetHeight) { const tr = tb.getBoundingClientRect(), wr = win.getBoundingClientRect(); if (tr.top > wr.top + 120) b = clamp(Math.round(wr.bottom - tr.top), 0, 120); }
        root.style.setProperty("--wh-safe-b", b + "px");
        root.classList.toggle("wh-narrow", root.clientWidth < 640);
      };
      if (window.ResizeObserver) new ResizeObserver(fit).observe(root);
      new MutationObserver(fit).observe(win, { attributes: true, attributeFilter: ["class", "style"] });
      fit();
      go(r || { page: "home" });
      return ref;
    }

    function go(r) {
      if (!root) return;
      if (r.page === "mod" && !REG.has(r.mod) && !recOf(r.mod)) r = { page: "explore" };
      if (r.page === "mod") {
        if (ui.page !== "mod") ui.back = ui.page;
        ui.mod = r.mod; ui.tab = r.tab || "details";
      }
      ui.page = r.page;
      render(true);
      if (r.about) { const a = main.querySelector("#wh-about"); if (a) a.scrollIntoView({ block: "start" }); }
    }

    // ---- page rendering ----
    function refresh() { render(false); }
    function render(fresh) {
      if (!root) return;
      root.querySelectorAll("[data-go]").forEach((b) => { if (!b.classList.contains("wh-nav-b")) return; const on = b.dataset.go === ui.page || (ui.page === "mod" && b.dataset.go === ui.back); b.classList.toggle("wh-on", on); b.setAttribute("aria-current", on ? "page" : "false"); });
      root.querySelector(".wh-banner-slot").innerHTML = banner();
      const st = main.scrollTop, focus = document.activeElement && main.contains(document.activeElement) ? focusKey(document.activeElement) : null;
      if (ui.page === "home") main.innerHTML = home();
      else if (ui.page === "explore") { main.innerHTML = explore(); }
      else if (ui.page === "mod") main.innerHTML = modPage();
      else main.innerHTML = settingsPage();
      main.scrollTop = fresh ? 0 : st;
      if (focus) { const f = main.querySelector(focus); if (f) { try { f.focus({ preventScroll: true }); if (f.setSelectionRange && f.type === "search") f.setSelectionRange(f.value.length, f.value.length); } catch (e) {} } }
    }
    function focusKey(n) {
      if (n.dataset.fk) return `[data-fk="${n.dataset.fk}"]${n.type === "range" ? '[type="range"]' : n.classList.contains("wh-hex") ? ".wh-hex" : n.type === "color" ? '[type="color"]' : n.tagName === "SELECT" ? "select" : n.type === "number" ? '[type="number"]' : ""}`;
      if (n.classList.contains("wh-search-in")) return ".wh-search-in";
      return null;
    }
    function banner() {
      if (!hostInstalled()) return `<div class="wh-banner wh-warn">${ic("alert", 18)}<span>Windhawk isn't installed, so mods can't run. Get it from the Store to use them.</span><button class="wh-btn wh-sm" data-act="store">Open Store</button></div>`;
      if (store().safeMode) return `<div class="wh-banner wh-warn">${ic("shield", 18)}<span><b>Safe mode is on.</b> Every mod is paused until you turn it off.</span><button class="wh-btn wh-sm" data-act="safe-off">Turn off</button></div>`;
      return "";
    }
    const sw = (on, attrs, label) => `<button class="wh-switch${on ? " wh-on" : ""}" type="button" role="switch" aria-checked="${!!on}" aria-label="${esc(label || "")}" ${attrs || ""}><i></i></button>`;

    // ---- Home ----
    function installedIds() { return Object.keys(store().mods).sort((a, b) => { const da = REG.get(a), db = REG.get(b); return (da ? da.name : a).localeCompare(db ? db.name : b); }); }
    function home() {
      const ids = installedIds();
      const cards = ids.map(installedCard).join("");
      const feat = Array.from(REG.values()).filter((d) => !recOf(d.id)).sort((a, b) => b.installs - a.installs).slice(0, 3);
      return `<div class="wh-page">
        <section class="wh-sec">
          <div class="wh-sec-h"><h2>Installed mods</h2>${ids.length ? `<span class="wh-count">${ids.length}</span>` : ""}<span class="wh-grow"></span><button class="wh-btn" data-go="explore">${ic("explore", 16)}<span>Explore mods</span></button></div>
          ${ids.length ? `<div class="wh-grid">${cards}</div>` : `<div class="wh-empty">${catIc("Taskbar", 56)}<h3>No mods installed yet</h3><p>Mods change how Windows 12 looks and works — the taskbar, the clock, window corners and more. You can turn any mod off again at any time.</p><button class="wh-btn wh-primary" data-go="explore">${ic("explore", 16)}<span>Explore mods</span></button></div>`}
        </section>
        ${feat.length ? `<section class="wh-sec"><div class="wh-sec-h"><h2>Popular mods</h2><span class="wh-grow"></span><button class="wh-btn wh-ghost" data-go="explore">See all</button></div><div class="wh-grid">${feat.map(exploreCard).join("")}</div></section>` : ""}
      </div>`;
    }
    function installedCard(id) {
      const def = REG.get(id), r = store().mods[id];
      if (!def) return `<div class="wh-card wh-icard wh-off"><div class="wh-card-top">${catIc("System", 36)}<div class="wh-card-tt"><b>${esc(id)}</b><span>Not available</span></div></div><p class="wh-desc">This mod isn't in the catalog any more, so it can't run.</p><div class="wh-card-f"><button class="wh-btn wh-danger-o" data-act="uninstall" data-id="${esc(id)}">${ic("trash", 16)}<span>Uninstall</span></button></div></div>`;
      const on = !!r.enabled, active = RUN.has(id);
      const state = !on ? (r.crashed ? "Crashed" : "Off") : store().safeMode ? "Paused" : !hostInstalled() ? "Not running" : active ? "On" : "Starting…";
      return `<div class="wh-card wh-icard${on ? "" : " wh-off"}" data-mod="${esc(id)}">
        <div class="wh-card-top">${catIc(def.category, 36)}<div class="wh-card-tt"><b>${esc(def.name)}</b><span>${esc(def.author)} · v${esc(r.version || def.version)}</span></div>${sw(on, `data-act="toggle" data-id="${esc(id)}"`, (on ? "Turn off " : "Turn on ") + def.name)}</div>
        <p class="wh-desc">${esc(def.description)}</p>
        ${r.crashed && !on ? `<div class="wh-note wh-err">${ic("alert", 15)}<span>Crashed: ${esc(r.crashed.msg)}</span></div>` : ""}
        ${hasUpdate(id) ? `<div class="wh-note wh-upd-n">${ic("up", 15)}<span>Version ${esc(def.version)} is available.</span><button class="wh-btn wh-sm wh-primary" data-act="update" data-id="${esc(id)}">Update</button></div>` : ""}
        <div class="wh-card-f"><span class="wh-state${on && active ? " wh-live" : ""}">${esc(state)}</span>
          <button class="wh-btn wh-sm" data-act="details" data-id="${esc(id)}">Details</button>
          ${def.settings.length ? `<button class="wh-btn wh-sm" data-act="settings" data-id="${esc(id)}">${ic("sliders", 15)}<span>Settings</span></button>` : ""}
        </div>
      </div>`;
    }

    // ---- Explore ----
    function filtered() {
      const w = store(), q = ui.q.trim().toLowerCase();
      let list = Array.from(REG.values());
      if (w.cat !== "All") list = list.filter((d) => d.category === w.cat);
      if (q) list = list.filter((d) => (d.name + " " + d.description + " " + d.author + " " + d.id + " " + d.category).toLowerCase().indexOf(q) >= 0);
      const by = {
        popular: (a, b) => b.installs - a.installs,
        rating: (a, b) => b.rating - a.rating || b.installs - a.installs,
        newest: (a, b) => b.published.localeCompare(a.published) || a.name.localeCompare(b.name),
        updated: (a, b) => b.updated.localeCompare(a.updated) || a.name.localeCompare(b.name),
        name: (a, b) => a.name.localeCompare(b.name),
      }[w.sort];
      return list.sort(by);
    }
    function explore() {
      const w = store();
      const cats = ["All"].concat(CATEGORIES.filter((c) => Array.from(REG.values()).some((d) => d.category === c)));
      return `<div class="wh-page">
        <div class="wh-ex-bar">
          <label class="wh-search">${ic("search", 17)}<input class="wh-search-in" type="search" placeholder="Search mods" aria-label="Search mods" value="${esc(ui.q)}" spellcheck="false" autocomplete="off"></label>
          <label class="wh-sort"><span>Sort</span><select class="wh-in" data-ctl="sort" aria-label="Sort mods">${SORTS.map(([v, n]) => `<option value="${v}"${w.sort === v ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        </div>
        <div class="wh-chips" role="group" aria-label="Category">${cats.map((c) => `<button class="wh-chip${w.cat === c ? " wh-on" : ""}" data-cat="${esc(c)}" aria-pressed="${w.cat === c}">${esc(c)}</button>`).join("")}</div>
        <div class="wh-ex-res">${exploreResults()}</div>
      </div>`;
    }
    function exploreResults() {
      const list = filtered();
      return `<div class="wh-ex-count">${list.length} mod${list.length === 1 ? "" : "s"}</div>` +
        (list.length ? `<div class="wh-grid">${list.map(exploreCard).join("")}</div>` : `<div class="wh-empty wh-empty-sm"><h3>No mods found</h3><p>Try another word or category.</p></div>`);
    }
    function exploreCard(def) {
      const inst = !!recOf(def.id), busy = installing[def.id];
      return `<button class="wh-card wh-ecard" type="button" data-open-mod="${esc(def.id)}" aria-label="${esc(def.name)}${inst ? ", installed" : ""}">
        <span class="wh-card-top">${catIc(def.category, 36)}<span class="wh-card-tt"><b>${esc(def.name)}</b><span>${esc(def.author)}</span></span>${busy ? `<span class="wh-badge wh-busy">Installing…</span>` : inst ? `<span class="wh-badge wh-inst">${ic("check", 13)}Installed</span>` : ""}</span>
        <span class="wh-desc">${esc(def.description)}</span>
        <span class="wh-card-meta"><span title="Users">${ic("users", 15)}${fmtCount(def.installs)}</span><span>${stars(def.rating)}<em>${def.rating.toFixed(1)}</em></span><span class="wh-upd">Updated ${esc(fmtDay(def.updated))}</span></span>
      </button>`;
    }

    // ---- Mod page ----
    function modPage() {
      const id = ui.mod, def = REG.get(id), r = recOf(id);
      if (!def) return `<div class="wh-page"><button class="wh-back" data-act="back">${ic("back", 18)}<span>Back</span></button><div class="wh-empty"><h3>This mod isn't available</h3><p>It's no longer in the catalog.</p>${r ? `<button class="wh-btn wh-danger-o" data-act="uninstall" data-id="${esc(id)}">${ic("trash", 16)}<span>Uninstall</span></button>` : ""}</div></div>`;
      const tabs = [["details", "Details", "doc"]];
      if (r) tabs.push(["settings", "Settings", "sliders"]);
      tabs.push(["source", "Source code", "code"], ["changelog", "Changelog", "history"]);
      if (r) tabs.push(["log", "Log", "list"]);
      if (!tabs.some((t) => t[0] === ui.tab)) ui.tab = "details";
      const busy = installing[id];
      let acts;
      if (busy) acts = `<div class="wh-prog" role="progressbar" aria-label="Installing" aria-valuemin="0" aria-valuemax="100"><div class="wh-prog-l">${busy.step ? "Compiling mod…" : "Installing…"}</div><div class="wh-prog-bar"><i class="${busy.step ? "wh-p2" : "wh-p1"}"></i></div></div>`;
      else if (!r) acts = `<button class="wh-btn wh-primary wh-big" data-act="install" data-id="${esc(id)}">${ic("download", 18)}<span>Install</span></button>`;
      else acts = `${hasUpdate(id) ? `<button class="wh-btn wh-primary" data-act="update" data-id="${esc(id)}">${ic("up", 16)}<span>Update to v${esc(def.version)}</span></button>` : ""}
        <button class="wh-btn${r.enabled ? "" : " wh-primary"}" data-act="toggle" data-id="${esc(id)}">${ic("power", 16)}<span>${r.enabled ? "Disable" : "Enable"}</span></button>
        <button class="wh-btn wh-danger-o" data-act="uninstall" data-id="${esc(id)}">${ic("trash", 16)}<span>Uninstall</span></button>`;
      const active = RUN.has(id);
      let status = "";
      if (r) status = !r.enabled ? (r.crashed ? `<span class="wh-pill wh-pill-err">Crashed — off</span>` : `<span class="wh-pill">Off</span>`) : store().safeMode ? `<span class="wh-pill wh-pill-warn">Paused</span>` : active ? `<span class="wh-pill wh-pill-ok">Running</span>` : `<span class="wh-pill">Not running</span>`;
      return `<div class="wh-page wh-mod">
        <button class="wh-back" data-act="back">${ic("back", 18)}<span>${ui.back === "explore" ? "Explore" : ui.back === "settings" ? "Settings" : "Home"}</span></button>
        <div class="wh-mod-h">
          ${catIc(def.category, 56)}
          <div class="wh-mod-tt">
            <h1>${esc(def.name)} ${status}</h1>
            <div class="wh-mod-by">by <b>${esc(def.author)}</b> · v${esc(r && r.version ? r.version : def.version)} · ${esc(def.category)}</div>
            <div class="wh-mod-stats"><span>${ic("users", 15)}${fmtCount(def.installs)} users</span><span>${stars(def.rating)}<em>${def.rating.toFixed(1)}</em></span><span>Updated ${esc(fmtDay(def.updated))}</span></div>
          </div>
          <div class="wh-mod-acts">${acts}</div>
        </div>
        ${r && r.crashed && !r.enabled ? `<div class="wh-note wh-err">${ic("alert", 16)}<span>This mod crashed and was turned off: ${esc(r.crashed.msg)}. Turn it on to try again.</span></div>` : ""}
        <p class="wh-mod-desc">${esc(def.description)}</p>
        <div class="wh-tabs" role="tablist">${tabs.map(([k, n, i]) => `<button class="wh-tab${ui.tab === k ? " wh-on" : ""}" role="tab" aria-selected="${ui.tab === k}" data-tab="${k}">${ic(i, 16)}<span>${n}</span></button>`).join("")}</div>
        <div class="wh-tabp" role="tabpanel">${tabBody(def, r)}</div>
      </div>`;
    }
    function tabBody(def, r) {
      if (ui.tab === "settings" && r) return settingsForm(def);
      if (ui.tab === "source") { const src = sourceOf(def); return `<div class="wh-code-h"><span>${esc(def.id)}.wh.js</span><span class="wh-grow"></span><span class="wh-dim">${src.split("\n").length} lines · read-only</span></div><div class="wh-code" tabindex="0" aria-label="Source code">${highlight(src)}</div>`; }
      if (ui.tab === "changelog") return def.changelog.length ? `<div class="wh-chlog">${def.changelog.map((c) => `<div class="wh-ch"><div class="wh-ch-h"><b>v${esc(c.version)}</b>${c.date ? `<span class="wh-dim">${esc(fmtDay(c.date))}</span>` : ""}</div>${Array.isArray(c.notes) ? `<ul>${c.notes.map((n) => `<li>${mdInline(n)}</li>`).join("")}</ul>` : `<div class="wh-md">${md(c.notes)}</div>`}</div>`).join("")}</div>` : `<p class="wh-dim">No changelog yet.</p>`;
      if (ui.tab === "log" && r) {
        const L = LOGS[def.id] || [];
        return `<div class="wh-log-h"><span class="wh-dim">Messages from this mod and from Windhawk while it runs.</span><span class="wh-grow"></span><button class="wh-btn wh-sm" data-act="clear-log" data-id="${esc(def.id)}"${L.length ? "" : " disabled"}>Clear</button></div>
          <div class="wh-log">${L.length ? L.filter((x) => x.level !== "debug").map((x) => `<div class="wh-log-r wh-log-${x.level}"><span class="wh-log-t">${esc(fmtTime(x.t))}</span><span class="wh-log-m">${esc(x.msg)}</span></div>`).join("") : `<div class="wh-dim wh-log-empty">Nothing logged yet.</div>`}</div>`;
      }
      return `<div class="wh-md">${def.readme ? md(def.readme) : `<p>${esc(def.description)}</p>`}</div>`;
    }
    function settingsForm(def) {
      const id = def.id;
      if (!def.settings.length) return `<div class="wh-empty wh-empty-sm"><h3>No settings</h3><p>This mod works as it is.</p></div>`;
      const cur = effSettings(id), draft = ui.draft[id], vals = draft || cur;
      const dirty = !!draft && def.settings.some((s) => String(draft[s.key]) !== String(cur[s.key]));
      const off = !recOf(id).enabled;
      return `<div class="wh-form" data-form="${esc(id)}">
        ${off ? `<div class="wh-note">${ic("info", 16)}<span>The mod is off. Saved settings apply when you turn it on.</span></div>` : ""}
        ${def.settings.map((s) => field(s, vals[s.key])).join("")}
        <div class="wh-form-f"><span class="wh-dirty${dirty ? " wh-show" : ""}">Unsaved changes</span><span class="wh-grow"></span>
          <button class="wh-btn" data-act="reset" data-id="${esc(id)}">Reset to defaults</button>
          <button class="wh-btn wh-primary" data-act="save" data-id="${esc(id)}"${dirty ? "" : " disabled"}>${ic("check", 16)}<span>Save settings</span></button></div>
      </div>`;
    }
    function field(s, v) {
      const k = esc(s.key);
      let c;
      if (s.type === "boolean") c = sw(v, `data-fk="${k}" data-fsw="1"`, s.label);
      else if (s.type === "number") {
        const range = s.min != null && s.max != null;
        c = `${range ? `<input type="range" class="wh-range" data-fk="${k}" min="${s.min}" max="${s.max}" step="${s.step}" value="${v}" aria-label="${esc(s.label)}">` : ""}<span class="wh-numbox"><input type="number" inputmode="decimal" class="wh-in wh-num" data-fk="${k}"${s.min != null ? ` min="${s.min}"` : ""}${s.max != null ? ` max="${s.max}"` : ""} step="${s.step}" value="${v}" aria-label="${esc(s.label)}">${s.unit ? `<em>${esc(s.unit)}</em>` : ""}</span>`;
      } else if (s.type === "select") c = `<select class="wh-in" data-fk="${k}" aria-label="${esc(s.label)}">${s.options.map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(v) ? " selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;
      else if (s.type === "color") c = `<input type="color" class="wh-color" data-fk="${k}" value="${esc(v)}" aria-label="${esc(s.label)}"><input type="text" class="wh-in wh-hex" data-fk="${k}" value="${esc(v)}" maxlength="7" spellcheck="false" aria-label="${esc(s.label)} (hex)">`;
      else c = `<input type="text" class="wh-in wh-text" data-fk="${k}" value="${esc(v)}" maxlength="200" placeholder="${esc(s.placeholder || "")}" spellcheck="false" aria-label="${esc(s.label)}">`;
      return `<div class="wh-field wh-f-${s.type}" data-field="${k}"><div class="wh-f-tx"><b>${esc(s.label)}</b>${s.description ? `<span>${esc(s.description)}</span>` : ""}</div><div class="wh-f-c">${c}</div></div>`;
    }
    function setDraft(id, key, value, src) {
      const def = REG.get(id); if (!def) return;
      const s = def.settings.find((x) => x.key === key); if (!s) return;
      const d = ui.draft[id] || (ui.draft[id] = effSettings(id));
      d[key] = value;
      // keep paired inputs in step (slider + number box, color well + hex box)
      const form = main.querySelector(`[data-form="${id}"]`); if (!form) return;
      form.querySelectorAll(`[data-fk="${key}"]`).forEach((n) => {
        if (n === src) return;
        if (n.classList.contains("wh-switch")) { n.classList.toggle("wh-on", !!value); n.setAttribute("aria-checked", String(!!value)); }
        else if (n.type === "color") { if (/^#[0-9a-f]{6}$/i.test(value)) n.value = value; }
        else n.value = value;
      });
      const cur = effSettings(id);
      const dirty = def.settings.some((x) => String(d[x.key]) !== String(cur[x.key]));
      const sv = form.querySelector('[data-act="save"]'); if (sv) sv.disabled = !dirty;
      const dl = form.querySelector(".wh-dirty"); if (dl) dl.classList.toggle("wh-show", dirty);
    }

    // ---- Settings page ----
    function settingsPage() {
      const w = store(), ids = installedIds(), ups = ids.filter(hasUpdate);
      const chk = ui.check;
      let upd;
      if (chk && chk.busy) upd = `<span class="wh-spin" aria-hidden="true"></span><span>Checking for updates…</span>`;
      else if (ups.length) upd = `<span class="wh-ok-t">${ups.length} mod update${ups.length === 1 ? "" : "s"} available.</span><button class="wh-btn wh-sm wh-primary" data-act="update-all">Update all</button>`;
      else if (w.lastCheck) upd = `<span class="wh-ok-t">${ic("check", 15)} You're up to date.</span><span class="wh-dim">Last checked ${esc(new Date(w.lastCheck).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }))}</span>`;
      else upd = `<span class="wh-dim">Never checked.</span>`;
      const row = (title, desc, ctl, extra) => `<div class="wh-row"><div class="wh-row-tx"><b>${title}</b>${desc ? `<span>${desc}</span>` : ""}${extra || ""}</div><div class="wh-row-c">${ctl}</div></div>`;
      return `<div class="wh-page wh-settings">
        <h1 class="wh-h1">Settings</h1>
        <h2 class="wh-h2">General</h2>
        <div class="wh-rows">
          ${row("Language", "", `<select class="wh-in" aria-label="Language" disabled><option>English</option></select>`)}
          ${row("Safe mode", "Pause every mod without uninstalling it. Handy if something looks wrong.", sw(w.safeMode, 'data-act="safe"', "Safe mode"))}
          ${row("Hide tray icon", "Windhawk keeps running; open it from Start.", sw(w.hideTray, 'data-act="hide-tray"', "Hide tray icon"))}
          ${row("Check for updates", "", `<button class="wh-btn" data-act="check"${chk && chk.busy ? " disabled" : ""}>${ic("refresh", 16)}<span>Check now</span></button>`, `<span class="wh-upd-st">${upd}</span>`)}
        </div>
        <h2 class="wh-h2">Mods</h2>
        <div class="wh-rows">
          ${row("Installed mods", ids.length ? ids.length + " installed · " + ids.filter((i) => RUN.has(i)).length + " running" : "None yet.", `<button class="wh-btn" data-go="home">Manage</button>`)}
          ${row("Clear logs", "Delete the log messages of every mod.", `<button class="wh-btn" data-act="clear-logs"${Object.keys(LOGS).some((k) => LOGS[k].length) ? "" : " disabled"}>Clear logs</button>`)}
        </div>
        <h2 class="wh-h2" id="wh-about">About</h2>
        <div class="wh-about">
          ${appIcon(64)}
          <div class="wh-about-tx">
            <b>Windhawk ${VERSION} for Windows 12</b>
            <span>By Ramen Software. Free and open source.</span>
            <span class="wh-dim">In this Windows 12, mods are small scripts that change the desktop live. Turn any mod off — or turn on Safe mode — to undo its changes right away.</span>
            <button class="wh-btn" data-act="site">${ic("ext", 16)}<span>windhawk.net</span></button>
          </div>
        </div>
      </div>`;
    }

    // ---- events ----
    function onClick(e) {
      const t = e.target.closest("button, a"); if (!t || !root.contains(t)) return;
      if (t.tagName === "A") return; // readme links open in a new tab by themselves
      if (t.dataset.go) { go({ page: t.dataset.go }); return; }
      if (t.dataset.openMod) { go({ page: "mod", mod: t.dataset.openMod, tab: "details" }); return; }
      if (t.dataset.tab) { ui.tab = t.dataset.tab; render(false); const tp = main.querySelector(".wh-tabs"); if (tp && tp.getBoundingClientRect().top < main.getBoundingClientRect().top) tp.scrollIntoView({ block: "start" }); return; }
      if (t.dataset.cat) { store().cat = t.dataset.cat; save(); render(false); return; }
      if (t.dataset.fsw) { const form = t.closest("[data-form]"); const on = !t.classList.contains("wh-on"); t.classList.toggle("wh-on", on); t.setAttribute("aria-checked", String(on)); setDraft(form.dataset.form, t.dataset.fk, on, t); return; }
      const a = t.dataset.act, id = t.dataset.id;
      if (!a) return;
      if (a === "back") { go({ page: ui.back || "home" }); return; }
      if (a === "toggle") { const r = recOf(id); if (r) { enable(id, !r.enabled); toast(r.enabled ? `${nameOf(id)} is on` : `${nameOf(id)} is off`); } return; }
      if (a === "details") { go({ page: "mod", mod: id, tab: "details" }); return; }
      if (a === "settings") { go({ page: "mod", mod: id, tab: "settings" }); return; }
      if (a === "install") { startInstall(id); return; }
      if (a === "update") { updateMod(id); toast(`${nameOf(id)} updated to v${REG.get(id).version}`); return; }
      if (a === "update-all") { installedIds().filter(hasUpdate).forEach(updateMod); toast("Mods updated"); return; }
      if (a === "uninstall") { confirmBox(`Uninstall ${nameOf(id)}?`, "Its changes are undone and its settings are removed.", "Uninstall", () => { uninstall(id); delete ui.draft[id]; toast(`${nameOf(id)} was uninstalled`); }); return; }
      if (a === "save") { const d = ui.draft[id]; if (d) { setSettings(id, d); delete ui.draft[id]; toast("Settings saved"); render(false); } return; }
      if (a === "reset") { const def = REG.get(id); if (def) { setSettings(id, defaultsOf(def)); delete ui.draft[id]; toast("Settings reset to defaults"); render(false); } return; }
      if (a === "clear-log") { LOGS[id] = []; render(false); return; }
      if (a === "clear-logs") { Object.keys(LOGS).forEach((k) => { LOGS[k] = []; }); toast("Logs cleared"); render(false); return; }
      if (a === "safe") { setSafeMode(!store().safeMode); toast(store().safeMode ? "Safe mode is on — mods are paused" : "Safe mode is off"); return; }
      if (a === "safe-off") { setSafeMode(false); toast("Safe mode is off"); return; }
      if (a === "hide-tray") { setHideTray(!store().hideTray); return; }
      if (a === "check") {
        ui.check = { busy: true }; render(false);
        setTimeout(() => { store().lastCheck = Date.now(); save(); ui.check = null; if (root) { render(false); toast(installedIds().some(hasUpdate) ? "Mod updates are available" : "You're up to date"); } }, 1100);
        return;
      }
      if (a === "site") { try { window.open("https://windhawk.net", "_blank", "noopener"); } catch (err) {} return; }
      if (a === "store") { try { WM.open("store__"); } catch (err) {} return; }
    }
    function onInput(e) {
      const t = e.target;
      if (t.classList.contains("wh-search-in")) { ui.q = t.value; const res = main.querySelector(".wh-ex-res"); if (res) res.innerHTML = exploreResults(); return; }
      if (t.dataset.fk) {
        const form = t.closest("[data-form]"); if (!form) return;
        if (t.type === "range") setDraft(form.dataset.form, t.dataset.fk, +t.value, t);
        else if (t.type === "number") { const n = parseFloat(t.value); if (isFinite(n)) setDraft(form.dataset.form, t.dataset.fk, n, t); }
        else if (t.type === "color") setDraft(form.dataset.form, t.dataset.fk, t.value.toLowerCase(), t);
        else if (t.classList.contains("wh-hex")) { const v = t.value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) setDraft(form.dataset.form, t.dataset.fk, v.toLowerCase(), t); }
        else if (t.tagName !== "SELECT") setDraft(form.dataset.form, t.dataset.fk, t.value, t);
      }
    }
    function onChange(e) {
      const t = e.target;
      if (t.dataset.ctl === "sort") { store().sort = t.value; save(); const res = main.querySelector(".wh-ex-res"); if (res) res.innerHTML = exploreResults(); return; }
      if (t.dataset.fk) {
        const form = t.closest("[data-form]"); if (!form) return;
        const id = form.dataset.form, def = REG.get(id), s = def && def.settings.find((x) => x.key === t.dataset.fk); if (!s) return;
        if (t.tagName === "SELECT") setDraft(id, s.key, coerce(s, t.value), t);
        else if (t.type === "number") { const v = coerce(s, t.value); t.value = v; setDraft(id, s.key, v, t); }
        else if (t.classList.contains("wh-hex")) { const v = coerce(s, t.value.trim()); t.value = v; setDraft(id, s.key, v, t); }
      }
    }
    function onKey(e) {
      if (e.key === "Escape") { const m = root.querySelector(".wh-modal-mask"); if (m) { e.stopPropagation(); m.remove(); } }
      if (e.key === "Enter" && e.target.classList && e.target.classList.contains("wh-search-in")) { try { e.target.blur(); } catch (err) {} }
    }
    const nameOf = (id) => (REG.get(id) ? REG.get(id).name : id);

    function startInstall(id) {
      if (installing[id] || recOf(id) || !REG.has(id)) return;
      installing[id] = { step: 0, at: Date.now() };
      queue();
      setTimeout(() => { if (installing[id]) { installing[id].step = 1; queue(); } }, 520);
      setTimeout(() => {
        delete installing[id];
        install(id);
        const running = RUN.has(id);
        toast(running ? `${nameOf(id)} is installed and running` : store().safeMode ? `${nameOf(id)} is installed — Safe mode is on` : `${nameOf(id)} is installed`);
        queue();
      }, 1250);
    }

    let toastT = null;
    function toast(msg) {
      if (!root) return;
      let t = root.querySelector(".wh-toast");
      if (!t) { t = el(`<div class="wh-toast" role="status" aria-live="polite"></div>`); root.appendChild(t); }
      t.innerHTML = `${ic("check", 16)}<span>${esc(msg)}</span>`;
      t.classList.remove("wh-out"); void t.offsetWidth; t.classList.add("wh-in");
      clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove("wh-in"); t.classList.add("wh-out"); }, 2600);
    }
    function confirmBox(title, text, okLabel, onOk) {
      if (!root) return;
      const m = el(`<div class="wh-modal-mask"><div class="wh-modal" role="alertdialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1">
        <h3>${esc(title)}</h3><p>${esc(text)}</p>
        <div class="wh-modal-f"><button class="wh-btn" data-m="cancel">Cancel</button><button class="wh-btn wh-danger" data-m="ok">${esc(okLabel)}</button></div></div></div>`);
      m.addEventListener("click", (e) => {
        if (e.target === m) { m.remove(); return; }
        const b = e.target.closest("[data-m]"); if (!b) return;
        e.stopPropagation(); m.remove();
        if (b.dataset.m === "ok") onOk();
      });
      root.appendChild(m);
      try { m.querySelector(".wh-modal").focus({ preventScroll: true }); } catch (e) {}
    }

    return { open, queue, refresh, go, showingLog, isOpen: () => !!root, ui };
  })();

  // =====================================================================
  //  Tray icon + quick flyout
  // =====================================================================
  const Tray = (function () {
    let fly = null, openedAt = 0;
    function want() { return !!(currentTaskbar() && hostInstalled() && !store().hideTray && !document.body.classList.contains("kiosk-mode")); }
    function ensure() {
      const tb = currentTaskbar(), tray = tb && tb.querySelector(".tb-tray");
      const all = document.querySelectorAll(".wh-tray");
      if (!tray || !want()) { all.forEach((m) => m.remove()); close(); return; }
      let b = tray.querySelector(":scope > .wh-tray");
      all.forEach((m) => { if (m !== b) m.remove(); });
      if (!b) {
        b = el(`<button class="wh-tray" type="button" title="Windhawk" aria-label="Windhawk" aria-haspopup="dialog"><img src="${PNG}" alt="" draggable="false"></button>`);
        const img = b.querySelector("img");
        img.onerror = () => { img.remove(); b.insertAdjacentHTML("beforeend", appIcon(20)); };
        b.addEventListener("click", (e) => { e.stopPropagation(); if (fly) close(); else openFly(b); });
        const qs = tray.querySelector(":scope > .tb-qs");
        tray.insertBefore(b, qs || tray.firstChild);
      }
      const safe = !!store().safeMode;
      if (b.classList.contains("wh-safe") !== safe) { b.classList.toggle("wh-safe", safe); b.title = safe ? "Windhawk — Safe mode" : "Windhawk"; }
    }
    function openFly(anchor) {
      ensureCss();
      try { if (window.WM && WM.closeShellFlyouts) WM.closeShellFlyouts(); } catch (e) {}
      close();
      fly = el(`<div class="wh-fly gbs-skip" role="dialog" aria-label="Windhawk"></div>`);
      scr().appendChild(fly);
      paint();
      anchor.classList.add("wh-on");
      const r = anchor.getBoundingClientRect();
      fly.style.right = Math.max(8, Math.min(window.innerWidth - r.right - 40, window.innerWidth - fly.offsetWidth - 8)) + "px";
      fly.style.bottom = Math.max(8, window.innerHeight - r.top + 10) + "px";
      openedAt = Date.now();
      fly.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        e.stopPropagation();
        if (b.dataset.flyToggle) { const r = recOf(b.dataset.flyToggle); if (r) enable(b.dataset.flyToggle, !r.enabled); return; }
        if (b.dataset.fly === "safe") { setSafeMode(!store().safeMode); return; }
        const where = b.dataset.fly;
        close();
        if (where === "open") App.open("home"); else if (where === "explore") App.open("explore");
      });
    }
    function paint() {
      if (!fly) return;
      const ids = Object.keys(store().mods).filter((id) => REG.has(id)).sort((a, b) => REG.get(a).name.localeCompare(REG.get(b).name));
      const safe = store().safeMode;
      fly.innerHTML = `<div class="wh-fly-h"><img src="${PNG}" alt="" width="22" height="22"><b>Windhawk</b><span class="wh-grow"></span>${safe ? `<span class="wh-pill wh-pill-warn">Safe mode</span>` : ""}</div>
        ${ids.length ? `<div class="wh-fly-list">${ids.map((id) => {
          const d = REG.get(id), r = store().mods[id], on = !!r.enabled;
          const st = !on ? (r.crashed ? "Crashed — off" : "Off") : safe ? "Paused" : RUN.has(id) ? "On" : "Not running";
          return `<div class="wh-fly-r">${catIc(d.category, 30)}<div class="wh-fly-tx"><b>${esc(d.name)}</b><span>${esc(st)}</span></div><button class="wh-switch${on ? " wh-on" : ""}" type="button" role="switch" aria-checked="${on}" aria-label="${esc(d.name)}" data-fly-toggle="${esc(id)}"><i></i></button></div>`;
        }).join("")}</div>` : `<div class="wh-fly-empty">No mods installed yet.</div>`}
        <div class="wh-fly-r wh-fly-safe"><div class="wh-fly-tx"><b>Safe mode</b><span>Pause every mod</span></div><button class="wh-switch${safe ? " wh-on" : ""}" type="button" role="switch" aria-checked="${safe}" aria-label="Safe mode" data-fly="safe"><i></i></button></div>
        <div class="wh-fly-f">${ids.length ? "" : `<button class="wh-btn" data-fly="explore">Explore mods</button>`}<button class="wh-btn wh-primary" data-fly="open">Open Windhawk</button></div>`;
    }
    function close() { if (fly) { fly.remove(); fly = null; } document.querySelectorAll(".wh-tray.wh-on").forEach((b) => b.classList.remove("wh-on")); }
    document.addEventListener("pointerdown", (e) => { if (fly && !fly.contains(e.target) && !(e.target.closest && e.target.closest(".wh-tray")) && Date.now() - openedAt > 200) close(); }, true);
    window.addEventListener("keydown", (e) => { if (fly && e.key === "Escape") { e.preventDefault(); close(); } }, true);
    return { ensure, close, refresh: () => { ensure(); paint(); }, isOpen: () => !!fly, open: () => { const b = document.querySelector(".wh-tray"); if (b && !fly) openFly(b); return !!fly; } };
  })();

  // =====================================================================
  //  App registration, Store listing, icon
  // =====================================================================
  // Windhawk's own logo (from windhawk.net), white on its dark rounded square.
  const ICON_SVG = `<svg viewBox="0 0 750 750" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect width="750" height="750" rx="150" fill="#333333"/><path fill="#ffffff" d="m208.00003,254.6l3.6,-0.6c-20.9,9.9 -49,30.4 -67.8,44.9c-30.4,23.3 -54.1,57.9 -74,92.9c84.1,-45.7 161.8,-52.4 178.5,-48.2c0.2,0.1 -7.7,45.5 -36.7,83.6c-30.5,39.9 -82.2,72.4 -82.2,72.4c18.9,2.2 37.9,2.6 56.7,0.8c32.2,-3 65.3,-12.4 91.5,-34.7c11.6,-9.9 32.8,-39 30.5,-34.8c-12.5,31.2 -14.3,66.7 -12.3,100.6c1.1,19.9 3.2,39.6 9.1,58.4c5,16.1 12.3,31.2 20.6,45.3l8.2,6.5c0.1,-0.7 -7.9,-111.8 48.5,-166.7c102.6,-99.8 216,-4.9 216,-4.9s-4.5,-75.2 -89.6,-111.7c203.8,-18.8 159.7,102 159.7,102s69.8,-29.8 59.1,-114.9c-9.7,-77 -85,-95.3 -100.7,-98.3c-13.2,-21.7 -113.2,-186.8 -279.8,-121.9c-180.6,70.3 -326.9,53.6 -326.9,53.6c21.5,24.7 46.7,44.6 74.1,58.7c35.6,18.4 75.3,23.8 113.9,17zm314,-15.9c6.3,2.1 12.7,4.2 19.1,6.2c-0.5,6.1 -4.8,10.9 -10,10.9c-5.5,0 -10.1,-5.4 -10.1,-12.1c0.1,-1.8 0.4,-3.5 1,-5zm-40.1,2.4c0,-5.1 0.9,-9.9 2.6,-14.4c3.8,0.9 7.6,1.8 11.2,3c3.8,1.2 7.5,2.5 11.3,3.8c-1.1,3.1 -1.8,6.5 -1.8,10.1c0,15.4 11.6,27.9 25.9,27.9c12.6,0 23,-9.7 25.4,-22.5c2.7,0.6 5.3,1.3 8,1.8c-4.4,18.5 -20.9,32.3 -40.7,32.3c-23.2,0 -41.9,-18.8 -41.9,-42z"/></svg>`;
  try { if (window.Icon && Icon.register) Icon.register(APP_ID, ICON_SVG); } catch (e) {}

  window.AppRegistry = window.AppRegistry || {};
  AppRegistry.windhawk = function (arg) { return App.open(typeof arg === "string" ? arg : undefined); };
  try {
    if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === APP_ID)) {
      Catalog.storeApps.push({ id: APP_ID, name: "Windhawk", cat: "Utilities", price: 0, builtin: APP_ID,
        desc: "Customize Windows 12 with community mods: taskbar height, clock format, square corners, a see-through taskbar and more. Turn any mod on or off at any time." });
    }
    // Opt-in power-user tool (like PowerToys): never installed by default.
    if (window.EXTRA_DEFAULT_APPS) { const j = EXTRA_DEFAULT_APPS.indexOf(APP_ID); if (j >= 0) EXTRA_DEFAULT_APPS.splice(j, 1); }
  } catch (e) {}

  // =====================================================================
  //  Public API
  // =====================================================================
  window.Windhawk = {
    __core: true,
    version: VERSION,
    categories: CATEGORIES.slice(),
    registerMod,
    mods: () => Array.from(REG.values()).map(publicInfo),
    get: (id) => (REG.has(id) ? publicInfo(REG.get(id)) : null),
    install, uninstall, enable, setSettings,
    update: updateMod,
    settings: (id) => effSettings(id),
    isActive: (id) => RUN.has(id) && RUN.get(id).alive,
    isInstalled: (id) => !!recOf(id),
    open: (page) => App.open(page),
    safeMode: setSafeMode,
    hideTray: (on) => (on === undefined ? store().hideTray : setHideTray(on)),
    hostInstalled,
    logs: (id) => (LOGS[id] || []).slice(),
    source: (id) => (REG.has(id) ? sourceOf(REG.get(id)) : ""),
    tray: { ensure: () => Tray.ensure(), open: () => Tray.open(), close: () => Tray.close(), isOpen: () => Tray.isOpen() },
    taskbar: currentTaskbar,
    onChange: (fn) => { const h = (e) => { try { fn(e.detail); } catch (err) {} }; window.addEventListener("windhawk-change", h); return () => window.removeEventListener("windhawk-change", h); },
    debug: () => ({
      version: VERSION, hostInstalled: hostInstalled(), booted, safeMode: store().safeMode, hideTray: store().hideTray,
      taskbar: !!currentTaskbar(), registered: Array.from(REG.keys()), running: Array.from(RUN.keys()),
      resources: Object.fromEntries(Array.from(RUN.entries()).map(([id, i]) => [id, i.disposers.length])),
      store: clone(store()), appOpen: App.isOpen(), trayIcon: !!document.querySelector(".wh-tray"),
    }),
  };

  // =====================================================================
  //  Boot
  // =====================================================================
  if (document.body) ensureCss(); else document.addEventListener("DOMContentLoaded", ensureCss);
  if (!watchScreen()) document.addEventListener("DOMContentLoaded", watchScreen);
  setInterval(poll, 1000);
})();
