/* Registry values wired to real behaviour: shell. See Registry.bind in js/regedit.js.
   Command line, environment and startup:
     HKCU\Console  FaceName / FontSize / WindowAlpha / QuickEdit      <-> Windows Terminal defaults (font, size, opacity, copy on select)
     HKCU\Environment and HKLM\...\Session Manager\Environment        ->  environment variables of cmd and PowerShell (set, echo %NAME%, $env:NAME),
                                                                          every value in the key counts, also ones a person creates; setx writes HKCU\Environment
     HKCU / HKLM \...\CurrentVersion\Run and RunOnce                  ->  programs opened at sign-in (RunOnce values are removed first)
     HKCU / HKLM \...\Explorer\StartupApproved\Run                    <-> the on/off switches in Settings > Apps > Startup
     HKLM / HKCU \...\CurrentVersion\App Paths\name.exe (Default)     ->  the Run box and the terminal start the program that path names
     HKCU / HKLM \Software\Microsoft\Command Processor AutoRun, DefaultColor -> every new Command Prompt
   The user's TEMP and TMP show %SystemRoot%\Temp until someone edits them: that is the temp folder this PC's disk has.
   Safety: startup programs and AutoRun never run shutdown / logoff (also not through "start x" or App Paths),
   both are skipped in Safe Mode, and AutoRun is skipped in a Command Prompt that a startup program opened.
   Keys whose values cannot be known ahead of time (Environment, Run, App Paths) are read with
   Registry.valuesOf at the moment they are needed. Small hooks call window.RegShell from
   js/terminal-core.js (environment, setx, program lookup, session start) and js/systools.js (Run box). */
(function () {
  "use strict";
  if (!window.Registry || !Registry.bind) return;
  const S = () => State.data;
  const lc = (s) => String(s == null ? "" : s).toLowerCase();
  const HKCU = "HKEY_CURRENT_USER", HKLM = "HKEY_LOCAL_MACHINE";
  // HKEY_USERS\<this user> is the same hive as HKEY_CURRENT_USER.
  const SID_ALIAS = "HKEY_USERS\\S-1-5-21-3623811015-3361044348-30300820-1001";
  const CV_U = HKCU + "\\Software\\Microsoft\\Windows\\CurrentVersion";
  const CV_M = HKLM + "\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion";
  const ENV_USR = HKCU + "\\Environment";
  const ENV_SYS = HKLM + "\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment";
  const CONSOLE = HKCU + "\\Console";
  const CMDPROC_U = HKCU + "\\Software\\Microsoft\\Command Processor";
  const CMDPROC_M = HKLM + "\\SOFTWARE\\Microsoft\\Command Processor";
  const isStrType = (t) => t === "REG_SZ" || t === "REG_EXPAND_SZ";
  const log = (level, id, msg) => { try { if (window.EventLog) EventLog.add("Application", level, "Winlogon", id, msg); } catch (_) {} };

  // A number typed as a DWORD or as text ("16", "0x10"); null when it is not a number.
  function num(v) {
    if (typeof v === "number") return isFinite(v) && Math.floor(v) === v ? v : null;
    if (typeof v !== "string") return null;   // binary and multi-string data is not a number
    const s = v.trim();
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
  }
  // The values of a key right now (without the unset Default), each with the key path it lives at.
  function valuesAt(path) {
    const out = [];
    try {
      const n = Registry.nodeAt(path);
      if (n) Registry.valuesOf(n, n.path).forEach((v) => { if (v.kind !== "default" && v.data != null) out.push({ name: v.name, type: v.type, data: v.data, at: n.path }); });
    } catch (_) {}
    if (path.indexOf(HKCU + "\\") === 0) {
      try {
        const alias = SID_ALIAS + path.slice(HKCU.length);
        const st = S().appData && S().appData.registry, k = st && st.keys && st.keys[lc(alias)];
        if (k && k.values) Object.keys(k.values).forEach((id) => { const v = k.values[id]; if (v && v.data != null && !out.some((o) => lc(o.name) === lc(v.name))) out.push({ name: v.name, type: v.type, data: v.data, at: alias }); });
      } catch (_) {}
    }
    return out;
  }
  const strOf = (v) => (v && isStrType(v.type) && typeof v.data === "string" ? v.data : null);
  // A short text that changes whenever something saved under one of these keys changes.
  function storeSig(paths) {
    let s = "";
    try {
      const st = S().appData && S().appData.registry; if (!st) return s;
      const pre = paths.map((p) => lc(p) + "\\");
      ["over", "delv"].forEach((m) => { const o = st[m] || {}; Object.keys(o).forEach((id) => { if (pre.some((p) => id.indexOf(p) === 0)) s += id + "=" + JSON.stringify(o[id]) + "|"; }); });
      paths.forEach((p) => { const k = st.keys && st.keys[lc(p)]; if (k && k.values) s += JSON.stringify(k.values) + "|"; });
    } catch (_) {}
    return s;
  }

  // =====================================================================
  //  Environment variables
  // =====================================================================
  const userName = () => { try { return (window.SysTools && SysTools.userName && SysTools.userName()) || "User"; } catch (_) { return "User"; } };
  const expandStr = (s, env) => String(s).replace(/%([^%]+)%/g, (all, n) => { const v = env[String(n).toUpperCase()]; return v == null ? all : v; });
  // The variables Windows 12 has before the registry is read (used outside the terminal, which brings its own).
  function baseEnv() {
    const home = "C:\\Users\\" + userName();
    let pc = "PC"; try { if (window.SysTools && SysTools.deviceName) pc = SysTools.deviceName(); } catch (_) {}
    return { ALLUSERSPROFILE: "C:\\ProgramData", APPDATA: home + "\\AppData\\Roaming", COMPUTERNAME: pc, HOMEDRIVE: "C:", HOMEPATH: "\\Users\\" + userName(), LOCALAPPDATA: home + "\\AppData\\Local", PATH: "C:\\Windows\\system32;C:\\Windows", PROGRAMDATA: "C:\\ProgramData", PROGRAMFILES: "C:\\Program Files", "PROGRAMFILES(X86)": "C:\\Program Files (x86)", PUBLIC: "C:\\Users\\Public", SYSTEMDRIVE: "C:", SYSTEMROOT: "C:\\Windows", TEMP: "C:\\Windows\\Temp", TMP: "C:\\Windows\\Temp", USERNAME: userName(), USERPROFILE: home, WINDIR: "C:\\Windows" };
  }
  let envCache = { sig: null, sys: null, usr: null };
  function envValues() {
    const sig = storeSig([ENV_SYS, ENV_USR, SID_ALIAS + "\\Environment"]);
    if (envCache.sig !== sig || !envCache.sys) envCache = { sig, sys: valuesAt(ENV_SYS), usr: valuesAt(ENV_USR) };
    return envCache;
  }
  // Lay the registry over an environment: machine values first, then the user's. Path is machine;user.
  function applyEnv(env) {
    const c = envValues();
    let sysPath = "", usrPath = "";
    const lay = (list, isUser) => list.forEach((v) => {
      const raw = strOf(v); if (raw == null || !v.name || v.name.indexOf("=") >= 0) return;   // Windows only takes string values
      const N = v.name.toUpperCase(), val = v.type === "REG_EXPAND_SZ" ? expandStr(raw, env) : raw;
      if (N === "PATH") { if (isUser) usrPath = val; else sysPath = val; return; }
      env[N] = val;
    });
    // A machine variable that was deleted from the key is gone.
    ["WINDIR", "TEMP"].forEach((N) => { if (!c.sys.some((v) => v.name.toUpperCase() === N)) delete env[N]; });
    lay(c.sys, false); lay(c.usr, true);
    env.PATH = [sysPath, usrPath].map((p) => p.replace(/^;+|;+$/g, "")).filter(Boolean).join(";");
    return env;
  }
  // Variables saved by setx before it wrote to the registry move to HKCU\Environment.
  function migrateSetx() {
    const t = S().appData && S().appData.terminal, te = t && t.env;
    if (!te || typeof te !== "object") return;
    const keys = Object.keys(te); if (!keys.length) return;
    keys.forEach((k) => { if (setUserEnv(k, String(te[k]))) delete te[k]; });
    try { State.save(); } catch (_) {}
  }
  function setUserEnv(name, value) {
    try {
      const old = valuesAt(ENV_USR).find((v) => lc(v.name) === lc(name));
      const type = (old && old.type === "REG_EXPAND_SZ") || /%[^%]+%/.test(value) ? "REG_EXPAND_SZ" : "REG_SZ";
      return !Registry.setValue(old ? old.at : ENV_USR, old ? old.name : name, type, value);
    } catch (_) { return false; }
  }
  function envNow() { try { migrateSetx(); return applyEnv(baseEnv()); } catch (_) { return baseEnv(); } }
  function envSet(label) {
    return (data, info) => {
      if (data == null) return;
      if (typeof data !== "string" || (info && info.type && !isStrType(info.type))) return "Cannot edit " + label + ": environment variables must be string values (REG_SZ or REG_EXPAND_SZ).";
      if (data.length > 32767) return "Cannot edit " + label + ": the value is longer than the 32,767 characters an environment variable can hold.";
    };
  }
  [["Path", ENV_USR], ["Path", ENV_SYS], ["TEMP", ENV_SYS], ["windir", ENV_SYS]].forEach(([name, path]) => {
    Registry.bind(path, name, { type: "REG_EXPAND_SZ", set: envSet(name), boot: false });
  });
  // This PC's disk has no AppData\Local\Temp folder. Until someone edits them, the user's TEMP and TMP
  // show (and use) the temp folder Windows 12 really has, so "cd %TEMP%" keeps working.
  const editedInStore = (path, name) => { try { const st = S().appData && S().appData.registry; return !!(st && st.over && st.over[lc(path) + "\\" + lc(name)]); } catch (_) { return false; } };
  ["TEMP", "TMP"].forEach((name) => {
    Registry.bind(ENV_USR, name, { type: "REG_EXPAND_SZ", get: () => (editedInStore(ENV_USR, name) ? null : "%SystemRoot%\\Temp"), set: envSet(name), boot: false });
  });

  // =====================================================================
  //  Console: the defaults of the Terminal (cmd, PowerShell and the other profiles)
  // =====================================================================
  const WT_FACE = "Cascadia Mono", WT_SIZE = 12;
  const wtSettings = () => { try { return window.TerminalX && TerminalX.settings ? TerminalX.settings() : null; } catch (_) { return null; } };
  const wtDefaults = () => { const s = wtSettings(); return s ? ((s.profiles && s.profiles.defaults) || {}) : null; };
  // Change the Terminal's settings the way its own Settings page does (saved, and open windows restyle).
  function wtChange(fn) {
    if (!window.TerminalX || !TerminalX.saveSettings || !TerminalX.settings) return "Windows Terminal is not available on this PC.";
    const s = JSON.parse(JSON.stringify(TerminalX.settings()));
    if (!s.profiles || typeof s.profiles !== "object") s.profiles = { defaults: {}, list: [] };
    if (!s.profiles.defaults || typeof s.profiles.defaults !== "object") s.profiles.defaults = {};
    fn(s, s.profiles.defaults);
    const r = TerminalX.saveSettings(s);
    if (r && r.errors && r.errors.length) return String(r.errors[0]);
  }
  const dropFont = (d, k) => { if (d.font && typeof d.font === "object") { delete d.font[k]; if (!Object.keys(d.font).length) delete d.font; } };
  const mine = () => { const a = S().appData || (S().appData = {}); return a.regShell || (a.regShell = {}); };

  Registry.bind(CONSOLE, "FaceName", { type: "REG_SZ", boot: false,
    get: () => { const d = wtDefaults(); return d ? ((d.font && d.font.face) || WT_FACE) : null; },
    set: (data) => {
      if (data == null || (typeof data === "string" && !data.trim())) return wtChange((s, d) => dropFont(d, "face"));
      if (typeof data !== "string") return "Cannot edit FaceName: the font name must be a string value.";
      const face = data.trim();
      if (face.length > 31 || /[\x00-\x1f"\\;{}<>]/.test(face)) return "Cannot edit FaceName: type the name of a font, up to 31 characters (for example Consolas).";
      return wtChange((s, d) => { d.font = Object.assign({}, d.font, { face }); });
    } });
  Registry.bind(CONSOLE, "FontSize", { type: "REG_DWORD", boot: false,
    get: () => { const d = wtDefaults(); if (!d) return null; const z = Math.round(Number(d.font && d.font.size) || WT_SIZE); return Math.max(4, Math.min(96, z)) * 65536; },
    set: (data) => {
      if (data == null) return wtChange((s, d) => dropFont(d, "size"));
      const n = num(data); if (n == null || n < 0 || n > 0xffffffff) return "Cannot edit FontSize: the data must be a DWORD with the font height in the high word (0x00100000 is 16).";
      if (n === 0) return wtChange((s, d) => dropFont(d, "size"));   // 0 = the default size
      const size = Math.floor(n / 65536) || n;                        // a bare 16 is taken as 16 too
      if (size < 4 || size > 96) return "Cannot edit FontSize: the font height must be between 4 and 96 (0x00100000 is 16).";
      return wtChange((s, d) => { d.font = Object.assign({}, d.font, { size }); });
    } });
  Registry.bind(CONSOLE, "WindowAlpha", { type: "REG_DWORD", boot: false,
    get: () => { const d = wtDefaults(); if (!d) return null; const op = d.opacity == null ? 100 : Math.max(0, Math.min(100, Number(d.opacity) || 0)); const kept = mine().alpha; return typeof kept === "number" && Math.round(kept / 2.55) === op ? kept : Math.round(op * 2.55); },
    set: (data) => {
      if (data == null) { delete mine().alpha; return wtChange((s, d) => { delete d.opacity; }); }
      const n = num(data); if (n == null || n < 0 || n > 255) return "Cannot edit WindowAlpha: the opacity must be between 0 (clear) and 255 (solid).";
      const err = wtChange((s, d) => { d.opacity = Math.round(n / 2.55); });
      if (!err) { mine().alpha = n; try { State.save(); } catch (_) {} }
      return err;
    } });
  // QuickEdit: selecting text with the mouse copies it.
  Registry.bind(CONSOLE, "QuickEdit", { type: "REG_DWORD", boot: false,
    get: () => { const s = wtSettings(); return s ? (s.copyOnSelect === false ? 0 : 1) : null; },
    set: (data) => {
      if (data == null) return wtChange((s) => { s.copyOnSelect = true; });
      const n = num(data); if (n == null) return "Cannot edit QuickEdit: the data must be 0 (off) or 1 (on).";
      return wtChange((s) => { s.copyOnSelect = n !== 0; });
    } });

  // =====================================================================
  //  Command Processor: AutoRun and DefaultColor for every new Command Prompt
  // =====================================================================
  const UNSAFE_RE = /\b(shutdown|logoff|factory-reset|restart-computer|stop-computer)\b/i;   // would restart the PC in a loop
  const unsafeCmd = (a) => { if (UNSAFE_RE.test(a)) return true; try { return UNSAFE_RE.test(expandStr(a, envNow())); } catch (_) { return false; } };
  function autoRunSet(data) {
    if (data == null) return;
    if (typeof data !== "string") return "Cannot edit AutoRun: the command must be a string value.";
    if (unsafeCmd(data)) return "Cannot edit AutoRun: Windows 12 will not run a command that turns this PC off every time Command Prompt opens.";
  }
  function defColorSet(data) {
    if (data == null) return;
    const n = num(data);
    if (n == null || n < 0 || n > 255) return "Cannot edit DefaultColor: type two hex digits, background then text (0A is green on black, 0 is the default).";
  }
  [CMDPROC_U, CMDPROC_M].forEach((p) => {
    Registry.bind(p, "AutoRun", { type: "REG_SZ", set: autoRunSet, boot: false });
    Registry.bind(p, "DefaultColor", { type: "REG_DWORD", def: 0, set: defColorSet, boot: false });
  });
  let autoRuns = [];   // times of the last AutoRun commands, so AutoRun cannot open windows without end
  let startupUntil = 0;   // startup programs are being opened until this time
  function sessionStart(o) {
    if (!o || o.shell !== "cmd" || typeof o.exec !== "function" || !document.querySelector(".taskbar")) return;
    const cmds = [];
    const colU = num(Registry.read(CMDPROC_U, "DefaultColor")), colM = num(Registry.read(CMDPROC_M, "DefaultColor"));
    const col = colU ? colU : colM;
    if (col && col > 0 && col <= 255 && (col >> 4) !== (col & 15)) cmds.push("color " + col.toString(16).padStart(2, "0").toUpperCase());
    // AutoRun is left out in Safe Mode and in a Command Prompt that a startup program opened,
    // so a bad AutoRun can never keep the desktop from coming up.
    const noAuto = document.body.classList.contains("rc-safemode") || Date.now() < startupUntil;
    if (!noAuto) [CMDPROC_M, CMDPROC_U].forEach((p) => {
      const a = Registry.read(p, "AutoRun");
      if (typeof a !== "string" || !a.trim() || unsafeCmd(a)) return;
      const now = Date.now(); autoRuns = autoRuns.filter((t) => now - t < 5000);
      if (autoRuns.length >= 6) return;
      autoRuns.push(now); cmds.push(a.trim());
    });
    let p = Promise.resolve();
    cmds.forEach((c) => { p = p.then(() => o.exec(c)).catch(() => {}); });
  }

  // =====================================================================
  //  App Paths: name.exe -> the program its (Default) value names
  // =====================================================================
  const baseName = (p) => String(p).replace(/\//g, "\\").split("\\").pop();
  const PROG_RE = /\.(exe|com|bat|cmd|msc|cpl)$/i;
  function appPath(name) {
    let n = baseName(String(name || "").trim().replace(/^"|"$/g, "")); if (!n || /\s/.test(n)) return null;
    const names = /\.[a-z0-9]{2,4}$/i.test(n) ? [n] : [n + ".exe", n];
    for (const hive of [CV_U, CV_M]) for (const k of names) {
      const v = valuesAt(hive + "\\App Paths\\" + k).find((x) => x.name === "");
      const raw = strOf(v);
      if (raw && raw.trim()) return expandStr(raw.trim().replace(/^"|"$/g, ""), envNow());
    }
    return null;
  }
  // For the terminal: the program name an App Paths key leads to ("" when there is none).
  function appPathTarget(name) {
    const t = appPath(name); if (!t) return "";
    const b = lc(baseName(t)).replace(/\.exe$/, "");
    return b && b !== lc(name).replace(/\.exe$/, "") ? b : "";
  }
  // For the Run box when nothing else matched: %NAME% from the registry, then App Paths.
  function runFallback(cmd, run0) {
    try {
      const run = (c) => (launching && blockedCmd(c) ? null : run0(c));
      const ex = expandStr(cmd, envNow());
      if (ex !== cmd) { const r = run(ex); if (r && r.ok) return r; }
      const t = appPath(cmd);
      if (t) {
        const tries = PROG_RE.test(t) ? [baseName(t), t] : [t];
        for (const c of tries) { if (lc(c) === lc(cmd)) continue; const r = run(c); if (r && r.ok) return r; }
      }
    } catch (_) {}
    return null;
  }

  // =====================================================================
  //  Startup programs: Run, RunOnce and the switches in Settings > Apps > Startup
  // =====================================================================
  const RUN_KEYS = [
    { hive: "HKCU", who: "This user", path: CV_U + "\\Run", approved: CV_U + "\\Explorer\\StartupApproved\\Run" },
    { hive: "HKLM", who: "All users", path: CV_M + "\\Run", approved: CV_M + "\\Explorer\\StartupApproved\\Run" },
  ];
  const ONCE_KEYS = [CV_M + "\\RunOnce", CV_U + "\\RunOnce"];
  const BG_RE = /(^|\s)[\/-]{1,2}(background|minimized|minimised|silent|tray|hidden|hide|no-startup-window|autostart)(\s|$)/i;
  // Startup switch data: the first byte is even when the program may start (02), odd when it is off (03).
  function isApproved(k, name) {
    const v = valuesAt(k.approved).find((x) => lc(x.name) === lc(name));
    if (!v || v.type !== "REG_BINARY" || !Array.isArray(v.data) || !v.data.length) return true;
    return (v.data[0] & 1) === 0;
  }
  function setApproved(k, name, on) { try { return Registry.setValue(k.approved, name, "REG_BINARY", [on ? 2 : 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); } catch (e) { return String(e); } }
  function startupEntries() {
    const out = [];
    RUN_KEYS.forEach((k) => valuesAt(k.path).forEach((v) => {
      const cmd = strOf(v); if (cmd == null || !cmd.trim()) return;
      out.push({ hive: k.hive, who: k.who, key: k, name: v.name, cmd, enabled: isApproved(k, v.name) });
    }));
    return out;
  }
  // Split a command line into the program and its arguments.
  function parseCmd(raw) {
    const s = expandStr(String(raw || "").trim(), envNow());
    let exe = s, args = "", m;
    if ((m = /^"([^"]*)"\s*(.*)$/.exec(s))) { exe = m[1]; args = m[2]; }
    else if (/^(https?:\/\/|www\.)/i.test(s)) { exe = s; }
    else if ((m = /^(.*?\.(?:exe|com|bat|cmd|msc|cpl))(?:\s+(.*))?$/i.exec(s))) { exe = m[1]; args = m[2] || ""; }
    else { const i = s.search(/\s/); if (i > 0) { exe = s.slice(0, i); args = s.slice(i + 1); } }
    return { full: s, exe: exe.trim(), args: args.trim(), base: baseName(exe.trim()) };
  }
  // Programs that sign out, lock or restart: as a startup program they would do it at every sign-in.
  const BLOCK_RE = /^(shutdown|logoff|rundll32|tsdiscon)(\.exe)?$/i;
  let launching = 0;
  // True when a command leads to one of them, also through "start x", "explorer x" or an App Paths key.
  function blockedCmd(raw) {
    let c = parseCmd(raw);
    for (let hop = 0; hop < 6; hop++) {
      if (!c.exe) return false;
      if (BLOCK_RE.test(c.base)) return true;
      if (/^(start|explorer)(\.exe)?$/i.test(c.base) && c.args) { c = parseCmd(c.args.replace(/^""\s*/, "")); continue; }
      const t = appPath(c.base);
      if (t && lc(baseName(t)) !== lc(c.base)) { c = parseCmd(t); continue; }
      return false;
    }
    return true;   // a chain this long is not a real program
  }
  // Start what a Run value names. Returns "started", "background", "blocked" or "notfound".
  function launch(raw) {
    const c = parseCmd(raw);
    if (!c.exe) return "notfound";
    if (blockedCmd(raw)) return "blocked";
    if (BG_RE.test(" " + c.args + " ")) return "background";                       // tray programs open no window
    if (typeof window.SysRun !== "function") return "notfound";
    const tries = PROG_RE.test(c.exe) ? [c.base, c.exe] : [c.full, c.exe, c.base];
    const done = [];
    launching++;
    try {
      for (const t of tries) {
        if (!t || done.indexOf(lc(t)) >= 0) continue; done.push(lc(t));
        try { const r = window.SysRun(t); if (r && r.ok) return "started"; } catch (_) {}
      }
    } finally { launching--; }
    return "notfound";
  }
  let startTimer = null;
  function runStartup() {
    if (!document.querySelector(".taskbar")) return;
    if (document.body.classList.contains("rc-safemode")) return;   // Safe Mode starts no startup programs
    const jobs = [];
    ONCE_KEYS.forEach((path) => valuesAt(path).forEach((v) => {
      const cmd = strOf(v);
      try { Registry.deleteValue(v.at, v.name); } catch (_) {}
      if (cmd && cmd.trim()) jobs.push({ name: v.name || "(Default)", cmd, from: path });
    }));
    startupEntries().forEach((e) => { if (e.enabled) jobs.push({ name: e.name || "(Default)", cmd: e.cmd, from: e.key.path }); });
    jobs.forEach((j, i) => setTimeout(() => {
      const r = launch(j.cmd);
      if (r === "started") startupUntil = Date.now() + 3000;   // its window (maybe a Command Prompt) comes up in a moment
      if (r === "started") log("Information", 6000, "The startup program " + j.name + " (" + j.cmd + ") was started from " + j.from + ".");
      else if (r === "blocked") log("Warning", 6001, "The startup program " + j.name + " (" + j.cmd + ") from " + j.from + " was not started because it would sign out or restart this PC.");
    }, i * 350));
  }
  // Programs start a moment after the desktop is built (sign-in).
  (function () {
    let wrapped = false;
    function wrap() {
      if (wrapped || !window.WM || typeof WM.buildDesktop !== "function") return;
      wrapped = true;
      const orig = WM.buildDesktop;
      const mineFn = function () {
        const r = orig.apply(this, arguments);
        clearTimeout(startTimer);
        startTimer = setTimeout(() => { try { runStartup(); } catch (_) {} }, 1200);
        return r;
      };
      Object.keys(orig).forEach((k) => { mineFn[k] = orig[k]; });
      WM.buildDesktop = mineFn;
    }
    wrap(); window.addEventListener("DOMContentLoaded", wrap);
  })();

  let startupPage = null, startupPoll = null;   // the open Settings > Apps > Startup page, redrawn when the registry changes
  const startupSig = () => { const ks = []; RUN_KEYS.forEach((k) => [k.path, k.approved].forEach((p) => { ks.push(p); if (p.indexOf(HKCU) === 0) ks.push(SID_ALIAS + p.slice(HKCU.length)); })); return storeSig(ks); };
  // While the page is open, look for values that were created, changed or deleted in the Run keys.
  function watchStartup() {
    if (startupPoll) return;
    startupPoll = setInterval(() => {
      try {
        if (!startupPage || !startupPage.h.isConnected) { clearInterval(startupPoll); startupPoll = null; startupPage = null; return; }
        if (startupSig() !== startupPage.sig) startupPage.redraw();
      } catch (_) {}
    }, 700);
  }
  function startupChanged() { try { if (startupPage && startupPage.h && startupPage.h.isConnected) setTimeout(() => { try { if (startupPage && startupPage.h.isConnected) startupPage.redraw(); } catch (_) {} }, 0); } catch (_) {} }
  function runSet(label) {
    return (data, info) => {
      if (data != null && (typeof data !== "string" || (info && info.type && !isStrType(info.type)))) return "Cannot edit " + (label || "(Default)") + ": a startup command must be a string value (REG_SZ or REG_EXPAND_SZ).";
      startupChanged();
    };
  }
  function approvedSet(label) {
    return (data, info) => {
      if (data != null && (!Array.isArray(data) || (info && info.type && info.type !== "REG_BINARY"))) return "Cannot edit " + label + ": the startup switch must be a binary value (02 = on, 03 = off).";
      startupChanged();
    };
  }
  Registry.bind(RUN_KEYS[0].path, "OneDrive", { type: "REG_SZ", set: runSet("OneDrive"), boot: false });
  Registry.bind(RUN_KEYS[1].path, "SecurityHealth", { type: "REG_EXPAND_SZ", set: runSet("SecurityHealth"), boot: false });
  // The (Default) value of Run and RunOnce is a startup command like any other value.
  [RUN_KEYS[0].path, RUN_KEYS[1].path].concat(ONCE_KEYS).forEach((p) => Registry.bind(p, "", { type: "REG_SZ", set: runSet(""), boot: false }));
  const ON = [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  Registry.bind(RUN_KEYS[0].approved, "OneDrive", { type: "REG_BINARY", def: ON.slice(), set: approvedSet("OneDrive"), boot: false });
  Registry.bind(RUN_KEYS[1].approved, "SecurityHealth", { type: "REG_BINARY", def: ON.slice(), set: approvedSet("SecurityHealth"), boot: false });

  // Settings > Apps > Startup: one switch per Run value.
  window.SettingsSubs = window.SettingsSubs || {};
  if (!Object.prototype.hasOwnProperty.call(window.SettingsSubs, "startupapps")) window.SettingsSubs.startupapps = { title: "Startup", parent: "apps", build(h, redraw, H) {
    startupPage = { h, redraw, sig: startupSig() }; watchStartup();
    const esc = H.esc;
    h.appendChild(H.card(`<div class="w12s-row-s">Apps can be set to start when you sign in. Turn an app off here to stop it from starting. The list is read from the Run keys in the registry.</div>`));
    const list = startupEntries();
    if (!list.length) { h.appendChild(H.card(`<div class="w12s-row-s">No startup apps.</div>`)); return; }
    list.forEach((e) => {
      const row = H.line(esc(e.name || "(Default)"), H.toggle(e.enabled, (on) => { const err = setApproved(e.key, e.name, on); if (err && H.note) H.note(err); redraw(); }), esc(e.cmd) + " · " + esc(e.who) + " · " + (e.enabled ? "On" : "Off"));
      row.dataset.startup = e.name; row.dataset.hive = e.hive;
      h.appendChild(row);
    });
  } };

  // Hooks for js/terminal-core.js and js/systools.js.
  window.RegShell = {
    // Lay the registry's environment over the terminal's built-in variables.
    env(base) { try { migrateSetx(); applyEnv(base); } catch (_) {} return base; },
    // setx NAME value: saved under HKCU\Environment. True when it was written.
    setx(name, value) { return setUserEnv(String(name), String(value)); },
    expand(s) { return expandStr(s, envNow()); },
    environment: envNow,
    appPath, appPathTarget(name) { try { return appPathTarget(name); } catch (_) { return ""; } },
    runFallback, sessionStart(o) { try { sessionStart(o); } catch (_) {} },
    startupEntries, setStartupEnabled(hive, name, on) { const k = RUN_KEYS.find((x) => x.hive === String(hive).toUpperCase()); return k ? setApproved(k, name, on) : "Cannot find the key."; },
    runStartup, launch,
  };
})();
