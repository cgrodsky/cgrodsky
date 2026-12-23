/* Registry values wired to real behaviour: system. See Registry.bind in js/regedit.js.
   Machine-wide settings:
     Windows Defender (real-time protection, cloud, samples, tamper, core isolation, LSA, domain firewall)
       <-> the Windows Security app (js/securityx.js)
     Windows NT\CurrentVersion\RegisteredOrganization  -> About Windows (winver), Settings > About, systeminfo
     Control\Power\HibernateEnabled                    <-> Hibernate in the Start power menu
     Services\EventLog\<log>\MaxSize                   -> how many bytes of events each log keeps
     Services\Tcpip\Parameters\Domain                  -> Control Panel > System, ipconfig /all, systeminfo
     Control\Nls\Language\Default                      <-> Windows display language
     Control\Print\Printers\<printer>                  -> the printer list (Settings and the Print dialog)
     Uninstall\<app>\DisplayName                       -> the app's name on the desktop, Start and search
     Uninstall\<app>\Publisher, DisplayVersion         -> Control Panel > Programs and Features
   File types (HKEY_CLASSES_ROOT, HKCU\Software\Classes, HKLM\SOFTWARE\Classes):
     .ext (Default) -> type; type (Default) -> the Type column; type\shell\open\command -> the app that opens it
     CLSID {20D04FE0-...} and {645FF040-...} (Default) -> the names of This PC and Recycle Bin
   Keys and values a person creates are read when they are needed, so new extensions work too.
   Other files ask this one through window.RegLiveSystem. */
(function () {
  "use strict";
  if (!window.Registry || !Registry.bind || !window.State) return;

  const S = () => State.data;
  const AD = () => (S().appData || (S().appData = {}));
  const lc = (s) => String(s).toLowerCase();
  const later = (fn, ms) => setTimeout(() => { try { fn(); } catch (_) {} }, ms || 0);
  const save = () => { try { State.save(); } catch (_) {} };
  const ERR = (n) => "Cannot edit " + (n || "(Default)") + ": Error writing the value's new contents.";
  // Settings this file keeps for itself (organization, domain, log size caps...).
  const own = () => { const a = AD(); if (!a.regSystem || typeof a.regSystem !== "object") a.regSystem = {}; return a.regSystem; };
  // The Registry Editor's saved overrides and created keys.
  function regStore() {
    const a = AD(); const r = a.registry || (a.registry = {});
    r.keys = r.keys || {}; r.over = r.over || {}; r.delv = r.delv || {};
    return r;
  }
  // A number from DWORD data, or from text someone typed into a string value ("1", "0x10").
  function num(v) {
    if (typeof v === "number") return isFinite(v) ? Math.floor(v) : null;
    if (Array.isArray(v)) v = v.length ? v[0] : "";
    if (typeof v !== "string") return null;
    const s = v.trim();
    if (/^0x[0-9a-f]+$/i.test(s)) return parseInt(s, 16);
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    return null;
  }
  // Text from string data (multi-strings are joined, numbers are written out).
  function str(v) {
    if (v === null || v === undefined) return "";
    if (Array.isArray(v)) return v.every((x) => typeof x === "string") ? v.join(" ") : "";
    return String(v);
  }
  // Names end up in menus and labels, so keep them short and free of markup.
  const clean = (v, max) => str(v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, max || 48);
  // An entry of a lookup table, only when the table itself has it (so "constructor" finds nothing).
  const pick = (table, key) => (Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined);

  const HKLM = "HKEY_LOCAL_MACHINE\\", CCS = HKLM + "SYSTEM\\CurrentControlSet\\";

  // =====================================================================
  //  WINDOWS SECURITY (js/securityx.js keeps its switches in appData.defender)
  // =====================================================================
  function defender() {
    if (window.Defender && Defender.store) return Defender.store();
    const a = AD(); return a.defender || (a.defender = {});
  }
  // Redraw an open Windows Security window so its switches show the new state.
  function refreshSecurity() {
    later(() => document.querySelectorAll(".pt-sec-host .pt-sec-nav-it.on").forEach((b) => b.click()));
  }
  // The same line the Security app writes into Protection history when a switch is flipped.
  function secHistory(title, on) {
    const d = defender(); if (!Array.isArray(d.history)) d.history = [];
    d.history.unshift({ id: "reg" + Date.now().toString(36) + Math.floor(Math.random() * 1e4), ts: Date.now(), kind: "setting", title: title + " turned " + (on ? "on" : "off"), detail: "Changed in the Registry Editor.", sev: on ? "ok" : "warn" });
    if (d.history.length > 120) d.history.length = 120;
  }
  function secSwitch(field, title, on, extra) {
    const d = defender();
    if (!!d[field] === !!on) return;
    d[field] = !!on; if (extra) extra(d);
    secHistory(title, on); save(); refreshSecurity();
  }
  function setRealtime(on) {
    const was = !!defender().realtime;
    secSwitch("realtime", "Real-time protection", on);
    if (on && !was && window.Defender && Defender.realtimeCheck) later(() => Defender.realtimeCheck(), 150);
  }
  // A DWORD that mirrors one switch. toOn(n) says what the number means, or returns null for a bad number.
  function secDword(path, name, def, read, toOn, write) {
    Registry.bind(path, name, {
      type: "REG_DWORD", def, boot: false,
      get: () => { try { return read(defender()); } catch (_) { return undefined; } },
      set(data) {
        let n = data === null || data === undefined ? null : num(data);
        if (data !== null && data !== undefined && n === null) return ERR(name);
        const on = n === null ? true : toOn(n);      // deleted: back to the safe default (on)
        if (on === null) return ERR(name);
        write(on, n);
      },
      del() { write(true, null); },
    });
  }
  const DEF_KEY = HKLM + "SOFTWARE\\Microsoft\\Windows Defender";
  // Values the tree in js/regedit.js already lists get the same default here, so one that was deleted
  // and made again is a normal listed value once more (and keeps reading the real setting).
  // DisableRealtimeMonitoring: 1 turns real-time protection off.
  secDword(DEF_KEY + "\\Real-Time Protection", "DisableRealtimeMonitoring", 0,
    (d) => (d.realtime ? 0 : 1), (n) => (n === 0 ? true : n === 1 ? false : null), (on) => setRealtime(on));
  // WinDefend service start type: 4 (Disabled) stops real-time protection, 2 / 3 run it.
  secDword(CCS + "Services\\WinDefend", "Start", 2,
    (d) => (d.realtime ? (own().defStart === 3 ? 3 : 2) : 4),
    (n) => (n >= 0 && n <= 3 ? true : n === 4 ? false : null),
    (on, n) => { own().defStart = n === 3 ? 3 : 2; setRealtime(on); save(); });
  // Tamper Protection: 5 (or 1) on, 4 (or 0) off.
  secDword(DEF_KEY + "\\Features", "TamperProtection", 5,
    (d) => (d.tamper ? 5 : 4), (n) => (n === 5 || n === 1 ? true : n === 4 || n === 0 ? false : null), (on) => secSwitch("tamper", "Tamper Protection", on));
  // Cloud-delivered protection: 0 off, 1 basic, 2 advanced.
  secDword(DEF_KEY + "\\Spynet", "SpynetReporting", 2,
    (d) => (d.cloud ? 2 : 0), (n) => (n === 1 || n === 2 ? true : n === 0 ? false : null), (on) => secSwitch("cloud", "Cloud-delivered protection", on));
  // Automatic sample submission: 1 / 3 send samples, 0 / 2 don't.
  secDword(DEF_KEY + "\\Spynet", "SubmitSamplesConsent", 1,
    (d) => (d.samples ? 1 : 2), (n) => (n === 1 || n === 3 ? true : n === 0 || n === 2 ? false : null), (on) => secSwitch("samples", "Automatic sample submission", on));
  // Memory integrity (core isolation). Like the app, a change asks for a restart.
  secDword(CCS + "Control\\DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity", "Enabled", 1,
    (d) => (d.coreIsolation ? 1 : 0), (n) => (n === 1 ? true : n === 0 ? false : null), (on) => secSwitch("coreIsolation", "Memory integrity", on, (d) => { d.ciPending = true; }));
  // Local Security Authority protection: 1 / 2 on, 0 off.
  secDword(CCS + "Control\\Lsa", "RunAsPPL", 1,
    (d) => (d.lsa ? 1 : 0), (n) => (n === 1 || n === 2 ? true : n === 0 ? false : null), (on) => secSwitch("lsa", "Local Security Authority protection", on));
  // Firewall for domain networks (the private and public profiles are already linked in js/regedit.js).
  secDword(CCS + "Services\\SharedAccess\\Parameters\\FirewallPolicy\\DomainProfile", "EnableFirewall", 1,
    (d) => (d.firewall && d.firewall.domain === false ? 0 : 1), (n) => (n === 1 ? true : n === 0 ? false : null),
    (on) => { const d = defender(); if (!d.firewall || typeof d.firewall !== "object") d.firewall = { domain: true, private: true, public: true }; if (!!d.firewall.domain === !!on) return; d.firewall.domain = !!on; secHistory("Domain network firewall", on); save(); refreshSecurity(); });

  // =====================================================================
  //  REGISTERED ORGANIZATION (About Windows, Settings > About, systeminfo)
  // =====================================================================
  const org = () => { try { return typeof own().org === "string" ? own().org : ""; } catch (_) { return ""; } };
  const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Put the organization under the owner's name in every open About Windows box and Settings > About page.
  function paintOrg() {
    const o = org();
    document.querySelectorAll(".st-winver").forEach((box) => {
      let line = box.querySelector(".rl-org");
      if (!o) { if (line) { if (line.previousSibling && line.previousSibling.nodeName === "BR") line.previousSibling.remove(); line.remove(); } return; }
      if (!line) {
        const owner = [...box.querySelectorAll("p b")].pop(); if (!owner) return;
        line = document.createElement("span"); line.className = "rl-org";
        owner.after(document.createElement("br"), line);
      }
      line.textContent = o;
    });
    document.querySelectorAll(".w12s-spec").forEach((tbl) => {
      const reg = [...tbl.querySelectorAll("tr")].find((tr) => tr.cells[0] && /^Registered to$/i.test(tr.cells[0].textContent.trim()));
      if (!reg) return;
      let row = tbl.querySelector("tr.rl-org-row");
      if (!o) { if (row) row.remove(); return; }
      if (!row) { row = document.createElement("tr"); row.className = "rl-org-row"; row.innerHTML = "<td>Organization</td><td></td>"; reg.after(row); }
      row.cells[1].textContent = o;
    });
  }
  Registry.bind(HKLM + "SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion", "RegisteredOrganization", {
    type: "REG_SZ", def: "", boot: false,
    get: () => org(),
    set(data) { own().org = clean(data, 64); save(); later(paintOrg); },
  });
  // About Windows is built by js/systools.js; add the organization line when it opens.
  function wrapWinver() {
    const AR = window.AppRegistry; if (!AR || !AR.winver || AR.winver.__rlOrg) return;
    const orig = AR.winver;
    const w = function () { const r = orig.apply(this, arguments); try { paintOrg(); } catch (_) {} return r; };
    w.__rlOrg = true; AR.winver = w;
  }

  // =====================================================================
  //  PRIMARY DNS DOMAIN (Control Panel > System, ipconfig /all, systeminfo)
  // =====================================================================
  const domain = () => { try { return typeof own().domain === "string" ? own().domain : ""; } catch (_) { return ""; } };
  Registry.bind(CCS + "Services\\Tcpip\\Parameters", "Domain", {
    type: "REG_SZ", def: "", boot: false,
    get: () => domain(),
    set(data) {
      const v = str(data).trim().toLowerCase();
      if (v && (v.length > 255 || !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/.test(v)))
        return "The domain name \"" + str(data).trim().slice(0, 60) + "\" is not valid. A DNS domain name can contain letters (a-z), numbers (0-9) and hyphens, with periods between the parts, like corp.example.";
      own().domain = v; save();
    },
  });

  // =====================================================================
  //  HIBERNATE IN THE POWER MENU (js/sysutil2.js: Control Panel > Power Options)
  // =====================================================================
  function powerCfg() {
    if (window.PowerPlans && PowerPlans.cfg) return PowerPlans.cfg();
    const a = AD(); if (!a.powerPlans || typeof a.powerPlans !== "object") a.powerPlans = {};
    if (a.powerPlans.hibernate == null) a.powerPlans.hibernate = true;
    return a.powerPlans;
  }
  Registry.bind(CCS + "Control\\Power", "HibernateEnabled", {
    type: "REG_DWORD", def: 0, boot: false,
    del() { powerCfg().hibernate = true; save(); },     // no value: Windows 12 offers Hibernate, as it does out of the box
    get: () => (powerCfg().hibernate ? 1 : 0),
    set(data) {
      const n = data === null || data === undefined ? 1 : num(data);
      if (n === null) return ERR("HibernateEnabled");
      powerCfg().hibernate = !!n; save();
      // an open power menu was built before the change: close it so the next one is right
      document.querySelectorAll(".start-powmenu").forEach((m) => m.remove());
    },
  });

  // =====================================================================
  //  EVENT LOG SIZE (js/eventlog.js keeps the newest events; MaxSize caps each log in bytes)
  // =====================================================================
  const LOGS = ["Application", "Security", "Setup", "System"], LOG_DEF = 20971520, LOG_MIN = 65536;
  const eventBytes = (e) => 2 * (160 + String(e.msg || "").length + String(e.source || "").length + String(e.user || "").length + String(e.pc || "").length);
  // Drop the oldest events of a log until it fits its cap. Returns how many were removed.
  function trimLog(log) {
    const caps = own().logMax; const cap = caps && caps[log];
    if (!cap) return 0;
    const arr = AD().eventLog; if (!Array.isArray(arr)) return 0;
    let total = 0; for (let i = 0; i < arr.length; i++) if (arr[i].log === log) total += eventBytes(arr[i]);
    let gone = 0;
    for (let i = 0; i < arr.length && total > cap; ) {
      if (arr[i].log === log) { total -= eventBytes(arr[i]); arr.splice(i, 1); gone++; } else i++;
    }
    return gone;
  }
  function trimLogs() { const caps = own().logMax; if (!caps) return; Object.keys(caps).forEach(trimLog); }
  LOGS.forEach((log) => {
    Registry.bind(CCS + "Services\\EventLog\\" + log, "MaxSize", {
      type: "REG_DWORD", def: LOG_DEF,
      set(data) {
        const n = data === null || data === undefined ? LOG_DEF : num(data);
        if (n === null) return ERR("MaxSize");
        if (n < LOG_MIN) return "The maximum size of the " + log + " log must be at least 65536 bytes (64 KB).";
        const o = own(); if (!o.logMax || typeof o.logMax !== "object") o.logMax = {};
        if (n >= LOG_DEF) delete o.logMax[log]; else o.logMax[log] = n;
        trimLog(log); save();
      },
    });
  });
  // Every new event: keep each capped log inside its size.
  function watchEvents() {
    if (watchEvents.done || !window.EventLog || !EventLog.on) return;
    watchEvents.done = true;
    EventLog.on(() => { try { trimLogs(); } catch (_) {} });
  }

  // =====================================================================
  //  DISPLAY LANGUAGE (js/i18n.js). Nls\Language\Default holds the language id, like 0409.
  // =====================================================================
  const LCID = { "0409": "en", "0809": "en", "0c09": "en", "1009": "en", "0c0a": "es", "040a": "es", "080a": "es", "040c": "fr", "0c0c": "fr", "0407": "de", "0410": "it", "0416": "pt", "0816": "pt", "0419": "ru", "0411": "ja", "0412": "ko", "0804": "zh", "0404": "zh", "041d": "sv" };
  const LCID_OF = { en: "0409", es: "0c0a", fr: "040c", de: "0407", it: "0410", pt: "0416", ru: "0419", ja: "0411", ko: "0412", zh: "0804", sv: "041d" };
  const hasLang = (code) => !!(window.I18n && I18n.languages && I18n.languages.some((l) => l.code === code));
  Registry.bind(CCS + "Control\\Nls\\Language", "Default", {
    type: "REG_SZ", def: "0409", boot: false,
    get: () => LCID_OF[(window.I18n && I18n.lang) || S().langCode || "en"] || "0409",
    set(data) {
      if (!window.I18n || !I18n.set) return ERR("Default");
      if (data === null || data === undefined) { I18n.set("en"); return; }
      // "0409", "409", "0x409" and the long form "00000409" all mean the same language
      const id = (typeof data === "number" ? Math.floor(data).toString(16) : str(data).trim().toLowerCase().replace(/^0x/, "")).replace(/^0+(?=[0-9a-f]{4}$)/, "").padStart(4, "0");
      const code = pick(LCID, id);
      if (!code || !hasLang(code)) {
        const list = (I18n.languages || []).filter((l) => LCID_OF[l.code]).map((l) => LCID_OF[l.code] + " " + l.name).join(", ");
        return "The language " + (str(data).trim() || "(empty)").slice(0, 20) + " is not installed on this PC.\nInstalled languages: " + list + ".";
      }
      if (I18n.lang !== code) I18n.set(code);
    },
  });

  // =====================================================================
  //  PRINTERS (js/print12.js: Print12.printers is the list the Print dialog and Settings show)
  // =====================================================================
  const PRN = CCS + "Control\\Print\\Printers";
  const PRN_FIXED = { pdf: "Microsoft Print to PDF", onenote: "OneNote (Desktop)" };
  const printCfg = () => { const a = AD(); const p = a.print12 || (a.print12 = {}); if (!p.default) p.default = "pdf"; return p; };
  // Printer keys a person created under ...\Print\Printers: [{ key, name, note }]
  function userPrinters() {
    const st = regStore(), pre = lc(PRN) + "\\", out = [];
    Object.keys(st.keys).forEach((k) => {
      const e = st.keys[k]; if (!e || !e.created || !k.startsWith(pre) || k.slice(pre.length).indexOf("\\") >= 0) return;
      const key = String(e.path).split("\\").pop(), vals = e.values || {};
      const nm = vals.name && clean(vals.name.data, 64);
      const note = (vals.description && clean(vals.description.data, 80)) || (vals.location && clean(vals.location.data, 80)) || "";
      const keyName = clean(key, 64).replace(/[\\,]/g, " ").trim();
      out.push({ key, keyName, name: (nm || keyName).replace(/[\\,]/g, " ").trim(), note });
    });
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  function syncPrinters() {
    if (!window.Print12 || !Array.isArray(Print12.printers)) return;
    const P = Print12.printers, used = new Set();
    Object.keys(PRN_FIXED).forEach((id) => {
      const p = P.find((x) => x.id === id); if (!p) return;
      const v = clean(Registry.read(PRN + "\\" + PRN_FIXED[id], "Name"), 64).replace(/[\\,]/g, " ").trim();
      p.name = v || PRN_FIXED[id]; used.add(lc(p.name));
    });
    P.forEach((p) => { if (!p.reg) used.add(lc(p.name)); });
    for (let i = P.length - 1; i >= 0; i--) if (P[i].reg) P.splice(i, 1);
    const at = () => { const i = P.findIndex((x) => x.id === "system"); return i < 0 ? P.length : i; };
    userPrinters().forEach((u) => {
      // two printers can't share a name: a Name that is taken leaves the printer with its key name
      const name = u.name && !used.has(lc(u.name)) ? u.name : u.keyName;
      if (!name || used.has(lc(name))) return;
      used.add(lc(name));
      P.splice(at(), 0, { id: "reg:" + lc(u.key), name, sub: u.note || "Added in the Registry Editor. Saves a PDF file to Documents", reg: true });
    });
    const c = printCfg();
    if (!P.some((p) => p.id === c.default)) { c.default = "pdf"; later(save); }
  }
  Object.keys(PRN_FIXED).forEach((id) => {
    Registry.bind(PRN + "\\" + PRN_FIXED[id], "Name", {
      type: "REG_SZ", def: PRN_FIXED[id],
      set(data) {
        const v = str(data).trim();
        if (/[\\,]/.test(v)) return "The printer name is not valid. A printer name can't contain a backslash (\\) or a comma (,).";
        if (v.length > 64) return "The printer name is too long. Use 64 characters or fewer.";
        const other = window.Print12 && Array.isArray(Print12.printers) ? Print12.printers.find((p) => p.id !== id && lc(p.name) === lc(v)) : null;
        if (v && other) return "Another printer is already called " + v + ". Type a different name.";
        touch();
      },
    });
  });
  // The user's default printer, as "name,winspool,port".
  Registry.bind("HKEY_CURRENT_USER\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows", "Device", {
    type: "REG_SZ", def: PRN_FIXED.pdf + ",winspool,Ne01:", boot: false,
    get() {
      const P = (window.Print12 && Print12.printers) || [], c = printCfg();
      const i = Math.max(0, P.findIndex((p) => p.id === c.default));
      return ((P[i] && P[i].name) || PRN_FIXED.pdf) + ",winspool,Ne0" + (i + 1) + ":";
    },
    del() { printCfg().default = "pdf"; save(); },
    set(data) {
      const c = printCfg();
      if (data === null || data === undefined) { c.default = "pdf"; save(); return; }
      const nm = lc(str(data).split(",")[0].trim());
      const p = ((window.Print12 && Print12.printers) || []).find((x) => lc(x.name) === nm);
      if (!nm || !p) return "The printer name is invalid. Type the name of a printer from Settings > Printers & scanners, like \"" + PRN_FIXED.pdf + ",winspool,Ne01:\".";
      c.default = p.id; save();
    },
  });

  // =====================================================================
  //  APP NAMES (Uninstall\<app>\DisplayName). Every menu reads Catalog.storeApps[].name.
  // =====================================================================
  const UNINST = lc(HKLM + "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall") + "\\";
  const ORIG_NAME = {};      // app id -> the name it shipped with
  // What a person typed into a value of an app's Uninstall key ("" when it was not edited).
  function appValue(id, name) {
    try {
      const st = regStore(), key = UNINST + lc(id), vid = key + "\\" + lc(name);
      const again = st.keys[key] && st.keys[key].values && st.keys[key].values[lc(name)];   // deleted, then made again
      if (again) return clean(again.data, 48);
      if (st.delv[vid]) return "";
      const o = st.over[vid]; if (!o) return "";
      return clean(o.data, 48);
    } catch (_) { return ""; }
  }
  const appOverride = (id) => appValue(id, "DisplayName");
  // Give every app its registry name (or its own name back). Returns true when a name changed.
  function applyAppNames() {
    if (!window.Catalog || !Array.isArray(Catalog.storeApps)) return false;
    let changed = false;
    Catalog.storeApps.forEach((a) => {
      if (!a || !a.id || a.decorative || !(a.builtin || a.game)) return;
      if (!Object.prototype.hasOwnProperty.call(ORIG_NAME, a.id)) ORIG_NAME[a.id] = a.name;
      const want = appOverride(a.id) || ORIG_NAME[a.id];
      if (a.name !== want) { a.name = want; changed = true; }
    });
    return changed;
  }
  // The name for an app that has a registry name, else the caller's own name (desktop default shortcuts).
  function appName(id, dflt) {
    try { const v = appOverride(id); return v || dflt; } catch (_) { return dflt; }
  }

  // =====================================================================
  //  FILE TYPES AND SHELL FOLDER NAMES
  // =====================================================================
  const CLS_ROOTS = ["HKEY_CURRENT_USER\\Software\\Classes", "HKEY_CLASSES_ROOT", HKLM + "SOFTWARE\\Classes"];
  const SHELL_GUID = { pc: "{20D04FE0-3AEA-1069-A2D8-08002B30309D}", bin: "{645FF040-5081-101B-9F08-00AA002F954E}" };
  const SHELL_DEF = { pc: "This PC", bin: "Recycle Bin" };
  // Program names from a command line -> the app here. app = an app File Explorer can hand a file to,
  // run = an app that just starts.
  const EXE = {
    notepad: { app: "notepad" }, wordpad: { app: "word" }, write: { app: "word" }, winword: { app: "word" }, word: { app: "word" },
    excel: { app: "excel" }, powerpnt: { app: "powerpoint" }, powerpoint: { app: "powerpoint" },
    mspaint: { app: "paint" }, paint: { app: "paint" }, pbrush: { app: "paint" },
    msedge: { app: "edge" }, edge: { app: "edge" }, iexplore: { app: "edge" },
    photos: { app: "photos" }, "microsoft.photos": { app: "photos" }, photoviewer: { app: "photos" },
    wmplayer: { app: "mediaplayer" }, mediaplayer: { app: "mediaplayer" }, "microsoft.media.player": { app: "mediaplayer" },
    "video.ui": { app: "drivevideo" }, code: { app: "vscode" }, vscode: { app: "vscode" }, explorer: { app: "fileexplorer" },
    regedit: { run: "regedit" }, regedt32: { run: "regedit" }, calc: { run: "calculator" }, calculator: { run: "calculator" },
    cmd: { run: "terminal" }, powershell: { run: "terminal" }, wt: { run: "terminal" }, chrome: { run: "chrome" },
  };
  // Well-known types that have no key of their own in this registry.
  const KNOWN = {
    txtfile: ["Text Document", { app: "notepad" }], jpegfile: ["JPEG image", { app: "photos" }], pngfile: ["PNG image", { app: "photos" }],
    msedgehtm: ["Microsoft Edge HTML Document", { app: "edge" }], "acroexch.document.dc": ["PDF Document", { app: "edge" }],
    "word.document.12": ["Microsoft Word Document", { app: "word" }], "excel.sheet.12": ["Microsoft Excel Worksheet", { app: "excel" }],
    "powerpoint.show.12": ["Microsoft PowerPoint Presentation", { app: "powerpoint" }], regfile: ["Registration Entries", { run: "regedit" }],
    "paint.picture": ["Bitmap image", { app: "paint" }],
  };
  // One value as the editor shows it: { data, edited } or null. edited = a person created it or gave it
  // other data than it ships with (typing the original data back makes it unedited again).
  function rv(path, name) {
    try {
      const n = Registry.nodeAt(path); if (!n) return null;
      const v = Registry.valuesOf(n, n.path).find((x) => lc(x.name) === lc(name || ""));
      if (!v || v.kind === "default" || v.data === null || v.data === undefined) return null;
      const data = str(v.data);
      let ships = v.def ? v.def.data : undefined;
      if (ships === undefined && !n.user) {      // a built-in value that was deleted and made again
        const vals = typeof n.vals === "function" ? n.vals() : n.vals;
        const d = (vals || []).find((x) => x && !x.mapped && lc(x.name) === lc(name || ""));
        if (d) ships = d.data;
      }
      return { data, edited: ships === undefined || str(ships) !== data };
    } catch (_) { return null; }
  }
  // A class value with some text in it. The three roots are one merged view in Windows: an edited
  // value wins (user first, then machine), otherwise the first root that has it.
  function classValue(sub, name) {
    let any = null;
    for (let i = 0; i < CLS_ROOTS.length; i++) {
      const v = rv(CLS_ROOTS[i] + "\\" + sub, name);
      if (!v || !v.data.trim()) continue;
      if (v.edited) return v;
      any = any || v;
    }
    return any;
  }
  // "C:\Program Files\App\app.exe" "%1" -> "app.exe"; rundll32 lines give the DLL.
  function exeOf(cmd) {
    const s = String(cmd || "").trim(); if (!s) return "";
    let first; const q = /^"([^"]+)"/.exec(s);
    if (q) first = q[1];
    else { const m = /^(.+?\.(?:exe|com|bat|cmd|dll))(?=[\s,]|$)/i.exec(s); first = m ? m[1] : s.split(/\s+/)[0]; }
    let base = lc(first.split(/[\\/]/).pop());
    if (/^rundll32(\.exe)?$/.test(base)) { const d = /([\w.-]+\.dll)/i.exec(s.slice(s.indexOf(first) + first.length)); if (d) base = lc(d[1]); }
    return base;
  }
  function appOfCommand(cmd) {
    const exe = exeOf(cmd); if (!exe) return null;
    const stem = exe.replace(/\.(exe|com|bat|cmd|dll)$/, "");
    if (pick(EXE, stem)) return pick(EXE, stem);
    if (window.AppRegistry && typeof pick(AppRegistry, stem) === "function") return { run: stem };
    return { missing: exe };
  }
  const cache = new Map();
  // Everything the registry says about an extension: { desc, open }.
  function resolveExt(ext) {
    ext = lc(ext).replace(/^\./, "");
    if (cache.has(ext)) return cache.get(ext);
    const res = { desc: "", open: null };
    try {
      if (ext && !/[\\\s]/.test(ext)) {
        const e = classValue("." + ext, "");
        const prog = e ? e.data.trim() : "";
        let edited = !!(e && e.edited);
        if (prog && !/\\/.test(prog)) {
          const d = classValue(prog, "");
          if (d) res.desc = clean(d.data, 60);
          else if (edited && pick(KNOWN, lc(prog))) res.desc = pick(KNOWN, lc(prog))[0];
        }
        const cmd = (prog && !/\\/.test(prog) && classValue(prog + "\\shell\\open\\command", "")) || classValue("." + ext + "\\shell\\open\\command", "");
        if (cmd) { edited = edited || cmd.edited; if (edited) res.open = appOfCommand(cmd.data); }
        else if (edited && pick(KNOWN, lc(prog))) res.open = pick(KNOWN, lc(prog))[1];
      }
    } catch (_) {}
    cache.set(ext, res);
    return res;
  }
  function shellName(k) {
    const ck = "#" + k;
    if (cache.has(ck)) return cache.get(ck);
    let v = "";
    try { const r = pick(SHELL_GUID, k) ? classValue("CLSID\\" + SHELL_GUID[k], "") : null; v = r ? clean(r.data, 40) : ""; } catch (_) {}
    v = v || pick(SHELL_DEF, k) || "";
    cache.set(ck, v);
    return v;
  }
  // Every extension that has a key (built in or created), so a changed type reaches all of them.
  function allExts() {
    const out = new Set();
    CLS_ROOTS.forEach((root) => {
      try {
        const n = Registry.nodeAt(root); if (!n) return;
        const kids = typeof n.kids === "function" ? n.kids() : n.kids;
        (kids || []).forEach((k) => { if (k && /^\.[^\\\s]+$/.test(k.name)) out.add(lc(k.name.slice(1))); });
      } catch (_) {}
      const pre = lc(root) + "\\.", keys = regStore().keys;
      Object.keys(keys).forEach((k) => { if (k.startsWith(pre) && k.indexOf("\\", pre.length) < 0 && !/\s/.test(k.slice(pre.length))) out.add(k.slice(pre.length)); });
    });
    return out;
  }
  // When the registry starts sending an extension to another app, that edit is the newest choice:
  // forget an older "Always use this app" pick for it (File Explorer > Open with).
  function syncAssoc(anyEdit) {
    const had = AD().regSystem && AD().regSystem.assocSeen;
    // no class key or value was ever changed: every extension keeps its built-in app, nothing to compare
    if (!anyEdit && !(had && typeof had === "object" && Object.keys(had).length)) return;
    const o = own(); const seen = o.assocSeen && typeof o.assocSeen === "object" ? o.assocSeen : (o.assocSeen = {});
    const exts = allExts(); Object.keys(seen).forEach((x) => exts.add(x));
    let changed = false;
    exts.forEach((ext) => {
      const r = resolveExt(ext).open;
      const now = r ? (r.app || r.run || "?" + r.missing) : "";
      if ((seen[ext] || "") === now) return;
      if (now) seen[ext] = now; else delete seen[ext];
      // (when the registry stops deciding, a pick made in Open with stays)
      const fa = AD().fileAssoc; if (now && fa && typeof fa === "object" && fa[ext]) delete fa[ext];
      changed = true;
    });
    if (changed) later(save);
  }

  // =====================================================================
  //  WATCHING THE REGISTRY. Created keys have no binding, so after every save the parts of the
  //  registry this file cares about are compared with what was applied last.
  // =====================================================================
  let dirty = true, timer = 0;
  let sigC = null, sigA = null, sigP = null, shownNames = SHELL_DEF.pc + "|" + SHELL_DEF.bin, uiTimer = 0;
  const RX_CLASS = /^hkey_classes_root\\|\\software\\classes\\/, RX_APP = /\\uninstall\\[^\\]+\\(displayname|publisher|displayversion)$/, RX_PRN = /\\control\\print\\printers(\\|$)/;
  function signatures() {
    const st = regStore(); let c = "", a = "", p = "";
    Object.keys(st.over).forEach((id) => {
      const line = id + "=" + JSON.stringify(st.over[id] && st.over[id].data) + "\n";
      if (RX_CLASS.test(id)) c += line; if (RX_APP.test(id)) a += line; if (RX_PRN.test(id)) p += line;
    });
    Object.keys(st.delv).forEach((id) => {
      if (!st.delv[id]) return;
      if (RX_CLASS.test(id)) c += "-" + id + "\n"; if (RX_APP.test(id)) a += "-" + id + "\n"; if (RX_PRN.test(id)) p += "-" + id + "\n";
    });
    Object.keys(st.keys).forEach((k) => {
      const cls = RX_CLASS.test(k + "\\"), prn = RX_PRN.test(k), app = k.startsWith(UNINST);
      if (!cls && !prn && !app) return;
      const line = k + ":" + JSON.stringify(st.keys[k].values || {}) + "\n";
      if (cls) c += line; if (prn) p += line; if (app) a += line;
    });
    return { c, a, p };
  }
  // Redraw what shows names and types. Always a moment later, never in the middle of someone's drawing.
  function refreshUi(desk, files) {
    refreshUi.desk = refreshUi.desk || desk; refreshUi.files = refreshUi.files || files;
    if (uiTimer) return;
    uiTimer = setTimeout(() => {
      uiTimer = 0; const d = refreshUi.desk, f = refreshUi.files; refreshUi.desk = refreshUi.files = false;
      try { if (d && window.WM) { if (WM.refreshDesktopIcons) WM.refreshDesktopIcons(); if (WM.refreshStart) WM.refreshStart(); if (WM.refreshTaskbar) WM.refreshTaskbar(); } } catch (_) {}
      try { if (f) window.dispatchEvent(new Event("reglive-system-change")); } catch (_) {}
    }, 0);
  }
  function check(force) {
    clearTimeout(timer); timer = 0; dirty = false;
    let s; try { s = signatures(); } catch (_) { return; }
    if (s.c !== sigC) {       // (this part only reads the registry: nothing to redo while it is the same)
      const moved = sigC !== null;
      sigC = s.c; cache.clear();
      try { syncAssoc(!!s.c); } catch (_) {}
      const names = shellName("pc") + "|" + shellName("bin");
      const renamed = names !== shownNames; shownNames = names;
      if (moved || renamed) refreshUi(renamed, true);
    }
    if (force || s.a !== sigA) { sigA = s.a; let ch = false; try { ch = applyAppNames(); } catch (_) {} if (ch) refreshUi(true, false); }
    if (force || s.p !== sigP) { sigP = s.p; try { syncPrinters(); } catch (_) {} }
  }
  const fresh = () => { if (dirty) check(false); };
  // Something was (or is about to be) written: look again shortly.
  function touch() { dirty = true; if (!timer) timer = setTimeout(() => check(false), 30); }
  if (State.onSave) State.onSave(touch);
  watchEvents();

  // The built-in class values get a binding so the editor marks them live and applies an edit at once.
  // (What they mean is read by resolveExt / shellName when File Explorer or the desktop asks.)
  function classBind(path, name, opts) {
    Registry.bind(path, name, Object.assign({ type: "REG_SZ", set() { touch(); } }, opts || {}));
  }
  [".docx", ".html", ".jpg", ".pdf", ".png", ".pptx", ".reg", ".txt", ".xlsx"].forEach((e) => classBind("HKEY_CLASSES_ROOT\\" + e, ""));
  ["txtfile", "regfile"].forEach((t) => {
    classBind("HKEY_CLASSES_ROOT\\" + t, "");
    classBind("HKEY_CLASSES_ROOT\\" + t + "\\shell\\open\\command", "", { type: "REG_EXPAND_SZ" });
  });
  classBind("HKEY_CURRENT_USER\\Software\\Classes\\.txt", "");
  classBind(HKLM + "SOFTWARE\\Classes\\.txt", "");
  Object.keys(SHELL_GUID).forEach((k) => {
    classBind("HKEY_CLASSES_ROOT\\CLSID\\" + SHELL_GUID[k], "", {
      set(data) { if (str(data).trim().length > 40) return "The name is too long. Use 40 characters or fewer."; touch(); },
    });
    classBind("HKEY_CURRENT_USER\\Software\\Classes\\CLSID\\" + SHELL_GUID[k], "", {
      set(data) { if (str(data).trim().length > 40) return "The name is too long. Use 40 characters or fewer."; touch(); },
    });
  });

  // What other files ask for (js/files12.js, js/wm.js, js/systools.js, js/settings12.js, js/terminal-core.js).
  window.RegLiveSystem = {
    // "pc" / "bin": the name of This PC / Recycle Bin
    shellName: (k) => { try { fresh(); return shellName(k); } catch (_) { return SHELL_DEF[k] || ""; } },
    // the Type column text for an extension, or "" when the registry has none
    typeName: (ext) => { try { fresh(); return resolveExt(ext).desc || ""; } catch (_) { return ""; } },
    // { app } | { run } | { missing } when an edited file type decides what opens the extension, else null
    openWith: (ext) => { try { fresh(); return resolveExt(ext).open; } catch (_) { return null; } },
    appName,
    // Publisher / DisplayVersion typed into an app's Uninstall key (Control Panel > Programs and Features)
    appValue,
    org, domain,
    refresh: () => check(true),
  };

  // Startup: apply saved names and printers once the other files are loaded, and again whenever the desktop is built.
  function boot() { try { wrapWinver(); watchEvents(); trimLogs(); check(true); } catch (_) {} }
  (function () {
    let wrapped = false;
    function wrap() {
      boot();
      if (wrapped || !window.WM || typeof WM.buildDesktop !== "function") return;
      wrapped = true;
      const orig = WM.buildDesktop;
      WM.buildDesktop = function () { const r = orig.apply(this, arguments); later(boot); return r; };
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrap); else wrap();
    window.addEventListener("load", () => { wrap(); });
  })();
})();
