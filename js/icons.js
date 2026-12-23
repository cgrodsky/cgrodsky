/* Icon system. Renders assets/<key>.png if present, else a clean letter-avatar (no emoji).
   Drop an image named after the key into windows12/assets/ and it appears automatically. */
(function () {
  "use strict";
  let n = 0;
  // Bump when an assets/<key>.png icon changes — image URLs aren't covered by index.html's ?v=
  const ICONV = "17";

  // Each entry is a tasteful 2-stop gradient pair for richer fallback icons.
  const palette = [
    ["#2b8cff", "#0052cc"], ["#9b6bff", "#6a2cff"], ["#ff6a6a", "#d61f1f"],
    ["#42d392", "#1f9d57"], ["#ffb02e", "#f5820b"], ["#22c1c3", "#0a8a8c"],
    ["#c061ff", "#8a1fd0"], ["#5a7bff", "#2942d6"], ["#ff7eb3", "#e01f6b"],
    ["#34d0e6", "#0e8fb0"],
  ];
  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
  function colorFor(s) { return palette[hash(s) % palette.length][0]; }
  function gradientFor(s) { const p = palette[hash(s) % palette.length]; return `linear-gradient(135deg, ${p[0]}, ${p[1]})`; }
  function initials(label, key) {
    const s = String(label || key || "?");
    const words = s.replace(/[^A-Za-z0-9 ]/g, "").trim().split(/\s+/);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return s.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "?";
  }

  // Hand-drawn SVG icons used as the fallback for specific keys (until/unless
  // an assets/<key>.png is provided, which always takes precedence).
  const custom = {};
  function register(key, svg) { custom[String(key).toLowerCase().replace(/[^a-z0-9_-]/g, "")] = svg; }

  // Alias one icon key to another (e.g. the store's "app_3" -> its builtin "maps").
  const aliases = {};
  function alias(from, to) { aliases[String(from).toLowerCase().replace(/[^a-z0-9_-]/g, "")] = String(to).toLowerCase().replace(/[^a-z0-9_-]/g, ""); }
  // Era icon packs: when a theme pack is applied the app/system icons swap to the
  // matching era's artwork. Each map is { appKey: "assetName" } and points at a
  // file in assets/<assetName>.png. Keys not listed keep their normal icon, so
  // every map is a safe, additive overlay. resolveKey() picks the pack:
  //   Windows XP   — State.data.desktop.xpTheme === true          (highest priority)
  //   Windows 10   — State.data.desktop.taskbarStyle === "win10"
  //   Windows 11   — State.data.desktop.taskbarStyle === "win11"
  // Non-era themes (default / light / dark) match none and show the normal icons.

  // Windows XP (classic Luna) icons. The paint/outlook/winflag entries already
  // existed; the rest were sliced from the XP icon collage. winflag -> xpstart
  // (the XP start logo) must stay intact.
  const XP_ICONS = {
    paint: "paint_xp", outlook: "outlook_xp", winflag: "xpstart",
    calculator: "calc_xp", mail: "mail_xp", fileexplorer: "folder_xp",
    printers: "printer_xp", edge: "ie_xp", camera: "camera_xp", terminal: "cmd_xp",
  };

  // Windows 10 (flat/Fluent) icons sliced from the Windows 10 icon collage.
  const WIN10_ICONS = {
    clock: "clock_w10", store__: "store_w10", calculator: "calculator_w10",
    calendar: "calendar_w10", people: "people_w10", fileexplorer: "fileexplorer_w10",
    mediaplayer: "mediaplayer_w10", mail: "mail_w10", maps: "maps_w10",
    remotedesktop: "remotedesktop_w10", edge: "edge_w10", solitaire: "solitaire_w10",
    paint: "paint_w10", todo: "todo_w10", moviestv: "moviestv_w10", news: "news_w10",
    notepad: "notepad_w10", ms365: "ms365_w10", onenote: "onenote_w10",
    photos: "photos_w10", codeeditor: "codeeditor_w10", snip: "snip_w10",
    settings: "settings_w10", skype: "skype_w10", stickynotes: "stickynotes_w10",
    recorder: "voicerec_w10", soundrec: "voicerec_w10", weather: "weather_w10",
    whiteboard: "whiteboard_w10", phonelink: "phonelink_w10",
  };

  // Windows 11 (rounded/Fluent 2) icons sliced from the Windows 11 icon collage.
  const WIN11_ICONS = {
    calculator: "calculator_w11", calendar: "calendar_w11", camera: "camera_w11",
    clock: "clock_w11", security: "security_w11", defender: "security_w11",
    edge: "edge_w11", mediaplayer: "mediaplayer_w11", mail: "mail_w11",
    maps: "maps_w11", store__: "store_w11", todo: "todo_w11", onenote: "onenote_w11",
    outlook: "outlook_w11", paint: "paint_w11", paint3d: "paint3d_w11",
    people: "people_w11", photos: "photos_w11", remotedesktop: "remotedesktop_w11",
    settings: "settings_w11", skype: "skype_w11", snip: "snip_w11",
    solitaire: "solitaire_w11", stickynotes: "stickynotes_w11", moviestv: "moviestv_w11",
    recorder: "voicerec_w11", soundrec: "voicerec_w11", weather: "weather_w11",
    whiteboard: "whiteboard_w11", terminal: "terminal_w11",
    // Windows 12 tints these purple. The Windows 11 theme shows them in their usual colours.
    word: "word_w11", excel: "excel_w11", powerpoint: "powerpoint_w11", forms: "forms_w11",
    copilot: "copilot_w11", powershell: "powershell_w11", taskmanager: "taskmanager_w11",
    xbox: "xbox_w11", gamebar: "xbox_w11", winver: "win11flag",
  };

  function xpOn() { try { return !!(window.State && State.data.desktop && State.data.desktop.xpTheme); } catch (e) { return false; } }
  function win10On() { try { return !!(window.State && State.data.desktop && State.data.desktop.taskbarStyle === "win10"); } catch (e) { return false; } }
  function win11On() { try { return !!(window.State && State.data.desktop && State.data.desktop.taskbarStyle === "win11"); } catch (e) { return false; } }
  function resolveKey(k) {
    let key = k;
    if (aliases[key]) key = aliases[key];
    // XP takes priority (it's a full classic theme); otherwise the Win10/Win11
    // taskbar style selects the era pack. Unmapped keys fall through unchanged.
    if (xpOn()) { if (XP_ICONS[key]) key = XP_ICONS[key]; }
    else if (win10On()) { if (WIN10_ICONS[key]) key = WIN10_ICONS[key]; }
    else if (win11On()) { if (WIN11_ICONS[key]) key = WIN11_ICONS[key]; }
    return key;
  }

  function getCustomSrc(key) {
    try { return (window.State && State.data.appData && State.data.appData.customIcons && State.data.appData.customIcons[key]) || null; }
    catch (e) { return null; }
  }

  function box(key, label, size) {
    size = size || 28;
    const safeKey = resolveKey(String(key || label || "icon").toLowerCase().replace(/[^a-z0-9_-]/g, ""));
    const customSrc = getCustomSrc(safeKey);
    // Dynamic icons: a registered value can be a function that returns fresh SVG
    // each render (e.g. the Calendar tile showing today's date). Rendered directly
    // (no <img>), unless the user set their own custom icon for this key.
    if (typeof custom[safeKey] === "function" && !customSrc) {
      return `<span class="ico-wrap" data-dyn-key="${safeKey}" style="width:${size}px;height:${size}px;box-shadow:none">` +
        `<span class="ico-fallback ico-custom" style="display:flex;background:transparent;box-shadow:none;width:${size}px;height:${size}px">${custom[safeKey]()}</span></span>`;
    }
    let fallbackInner, fallbackStyle, cls = "ico-fallback";
    if (custom[safeKey]) {
      fallbackInner = custom[safeKey];
      fallbackStyle = `display:none;background:transparent;box-shadow:none;width:${size}px;height:${size}px`;
      cls += " ico-custom";
    } else {
      fallbackInner = initials(label, key);
      const grad = gradientFor(String(label || key || "x"));
      fallbackStyle = `display:none;background:${grad};font-size:${Math.round(size * 0.38)}px;width:${size}px;height:${size}px`;
    }
    return `<span class="ico-wrap" style="width:${size}px;height:${size}px${custom[safeKey] || customSrc ? ";box-shadow:none" : ""}">` +
      `<img class="ico-img" src="${customSrc || "assets/" + safeKey + ".png?v=" + ICONV}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">` +
      `<span class="${cls}" style="${fallbackStyle}">${fallbackInner}</span>` +
      `</span>`;
  }

  // Neon-red YouTube play button (matches the uploaded logo).
  register("youtubeapp", `<svg viewBox="0 0 128 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="ytbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff1f1f"/><stop offset="1" stop-color="#8a0000"/></linearGradient>
      <filter id="ytglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <rect x="6" y="6" width="116" height="84" rx="22" fill="url(#ytbg)" stroke="#ff5a5a" stroke-width="4" filter="url(#ytglow)"/>
    <rect x="6" y="6" width="116" height="84" rx="22" fill="none" stroke="#ff2a2a" stroke-width="2"/>
    <path d="M52 32 L86 48 L52 64 Z" fill="#fff" stroke="#ff6a6a" stroke-width="3" stroke-linejoin="round" filter="url(#ytglow)"/>
  </svg>`);

  // Dark glossy bank building with blue neon edges (matches the uploaded icon).
  register("bank", `<svg viewBox="0 0 128 116" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3550"/><stop offset="1" stop-color="#0a0f1e"/></linearGradient>
      <filter id="bkglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <g stroke="#7aa7ff" stroke-width="2.4" filter="url(#bkglow)" stroke-linejoin="round">
      <polygon points="10,56 64,12 118,56" fill="url(#bkg)"/>
      <rect x="26" y="60" width="14" height="30" fill="url(#bkg)"/>
      <rect x="57" y="60" width="14" height="30" fill="url(#bkg)"/>
      <rect x="88" y="60" width="14" height="30" fill="url(#bkg)"/>
      <rect x="16" y="90" width="96" height="9" rx="2" fill="url(#bkg)"/>
      <rect x="10" y="100" width="108" height="10" rx="2" fill="url(#bkg)"/>
    </g>
    <g stroke="#cfe0ff" stroke-width="2" fill="none" opacity="0.9">
      <rect x="52" y="30" width="24" height="14" rx="1"/><line x1="56" y1="34" x2="56" y2="42"/><line x1="64" y1="34" x2="64" y2="42"/><line x1="72" y1="34" x2="72" y2="42"/>
    </g>
  </svg>`);

  // Neon-blue Discord mark (stylized to match the uploaded icon).
  register("discord", `<svg viewBox="0 0 128 104" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="dcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3fae"/><stop offset="1" stop-color="#10112e"/></linearGradient>
      <filter id="dcglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <path d="M30 18 Q64 8 98 18 Q120 44 112 82 L96 94 L88 82 Q64 90 40 82 L32 94 L16 82 Q8 44 30 18 Z"
      fill="url(#dcg)" stroke="#6f7bff" stroke-width="3" stroke-linejoin="round" filter="url(#dcglow)"/>
    <circle cx="48" cy="56" r="11" fill="#0c0d24"/><circle cx="48" cy="56" r="6.5" fill="#aab4ff" filter="url(#dcglow)"/>
    <circle cx="80" cy="56" r="11" fill="#0c0d24"/><circle cx="80" cy="56" r="6.5" fill="#aab4ff" filter="url(#dcglow)"/>
  </svg>`);

  // Copilot — gradient orb with a glowing core.
  register("copilot", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="cpg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#19c2ff"/><stop offset=".5" stop-color="#7b5cff"/><stop offset="1" stop-color="#19e3a5"/></linearGradient>
      <radialGradient id="cpc" cx="50%" cy="50%"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#aedfff"/><stop offset="1" stop-color="#2f7bff"/></radialGradient>
      <filter id="cpglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <circle cx="64" cy="64" r="56" fill="none" stroke="url(#cpg)" stroke-width="10" filter="url(#cpglow)"/>
    <circle cx="64" cy="64" r="28" fill="url(#cpc)" filter="url(#cpglow)"/>
  </svg>`);

  // Duolingo — floating Duo owl (taskbar / general).
  register("duolingo", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="24" cy="96" rx="8" ry="3.2" fill="#ffc800" transform="rotate(-25 24 96)"/>
    <ellipse cx="100" cy="112" rx="7" ry="2.8" fill="#ffc800" transform="rotate(25 100 112)"/>
    <path d="M70 18 Q44 16 32 40 Q24 52 28 66 Q22 78 32 86 Q40 94 54 92 Q68 100 84 94 Q96 96 102 86 Q108 72 100 64 Q108 50 100 40 Q100 22 70 18 Z" fill="#58cc02"/>
    <path d="M30 60 Q22 58 22 50 Q24 44 32 46 Z" fill="#58cc02"/>
    <circle cx="50" cy="52" r="14" fill="#fff"/>
    <circle cx="80" cy="52" r="14" fill="#fff"/>
    <circle cx="52" cy="56" r="5" fill="#1b1a1a"/>
    <circle cx="80" cy="56" r="5" fill="#1b1a1a"/>
    <path d="M58 70 Q64 66 70 70 L66 82 Q64 84 62 82 Z" fill="#ffc800" stroke="#e68a00" stroke-width=".8"/>
    <path d="M52 84 Q64 92 76 84" stroke="#1b1a1a" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".35"/>
  </svg>`);

  // Duolingo (app icon) — framed head, used on home screen + start search.
  register("duolingo_app", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="128" fill="#58cc02"/>
    <path d="M14 30 Q46 18 64 22 Q82 18 114 30" fill="#7dd54a"/>
    <circle cx="44" cy="58" r="22" fill="#fff"/>
    <circle cx="84" cy="58" r="22" fill="#fff"/>
    <ellipse cx="38" cy="58" rx="7" ry="11" fill="#1b1a1a"/>
    <ellipse cx="78" cy="58" rx="7" ry="11" fill="#1b1a1a"/>
    <circle cx="35" cy="54" r="2.5" fill="#fff"/>
    <circle cx="75" cy="54" r="2.5" fill="#fff"/>
    <path d="M52 80 Q64 74 76 80 L70 98 Q64 102 58 98 Z" fill="#ffc800" stroke="#e68a00" stroke-width="1.2"/>
  </svg>`);

  // Swedish course flag for Duolingo.
  register("duo_sv", `<svg viewBox="0 0 128 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="96" fill="#006aa7"/>
    <rect x="40" y="0" width="16" height="96" fill="#fecc00"/>
    <rect x="0" y="40" width="128" height="16" fill="#fecc00"/>
  </svg>`);

  // Japanese course flag for Duolingo.
  register("duo_ja", `<svg viewBox="0 0 128 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="96" fill="#f4f4f4"/>
    <circle cx="64" cy="48" r="28" fill="#fc4c4c"/>
  </svg>`);

  // Sad Duo — shown in the "don't quit your lesson" modal.
  register("duo_sad", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <ellipse cx="64" cy="120" rx="36" ry="3.5" fill="#000" opacity=".1"/>
    <path d="M30 32 Q30 14 50 14 L78 14 Q98 14 98 32 L98 96 Q98 114 78 114 L50 114 Q30 114 30 96 Z" fill="#58cc02"/>
    <path d="M30 30 Q32 12 46 22" fill="#58cc02"/>
    <path d="M98 30 Q96 12 82 22" fill="#58cc02"/>
    <ellipse cx="46" cy="113" rx="10" ry="4.5" fill="#ffc800"/>
    <ellipse cx="82" cy="113" rx="10" ry="4.5" fill="#ffc800"/>
    <circle cx="50" cy="52" r="14" fill="#fff"/>
    <circle cx="78" cy="52" r="14" fill="#fff"/>
    <circle cx="50" cy="50" r="6" fill="#1b1a1a"/>
    <circle cx="78" cy="50" r="6" fill="#1b1a1a"/>
    <circle cx="52" cy="48" r="2" fill="#fff"/>
    <circle cx="80" cy="48" r="2" fill="#fff"/>
    <path d="M38 60 Q50 68 62 60 L62 66 Q50 72 38 66 Z" fill="#4cc6f5"/>
    <path d="M66 60 Q78 68 90 60 L90 66 Q78 72 66 66 Z" fill="#4cc6f5"/>
    <path d="M58 62 Q64 58 70 62 L66 74 Q64 76 62 74 Z" fill="#ffc800" stroke="#e68a00" stroke-width=".8"/>
    <path d="M52 92 Q64 88 76 92" stroke="#1b1a1a" stroke-width="2" fill="none" stroke-linecap="round" opacity=".35"/>
  </svg>`);

  // Super Duolingo — holographic gradient Duo (taskbar/home when tier=super).
  register("duolingo_super", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="dsg" x1=".1" y1="0" x2=".9" y2="1">
        <stop offset="0" stop-color="#3ce0a3"/>
        <stop offset=".35" stop-color="#1cb0f6"/>
        <stop offset=".7" stop-color="#a06cff"/>
        <stop offset="1" stop-color="#ff5cb1"/>
      </linearGradient>
    </defs>
    <ellipse cx="74" cy="112" rx="7" ry="3" fill="#ff5cb1"/>
    <path d="M70 18 Q44 16 32 40 Q24 52 28 66 Q22 78 32 86 Q40 94 54 92 Q68 100 84 94 Q96 96 102 86 Q108 72 100 64 Q108 50 100 40 Q100 22 70 18 Z" fill="url(#dsg)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="50" cy="52" r="12" fill="rgba(255,255,255,.92)"/>
    <circle cx="80" cy="52" r="12" fill="rgba(255,255,255,.92)"/>
    <circle cx="50" cy="55" r="3.4" fill="#1b1a1a"/>
    <circle cx="80" cy="55" r="3.4" fill="#1b1a1a"/>
    <path d="M52 78 Q64 88 76 78" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".9"/>
  </svg>`);

  // Duolingo Max — pink/purple gradient Duo (taskbar/home when tier=max).
  register("duolingo_max", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="dmg" x1=".1" y1="0" x2=".9" y2="1">
        <stop offset="0" stop-color="#a06cff"/>
        <stop offset=".55" stop-color="#c061ff"/>
        <stop offset="1" stop-color="#ff5cb1"/>
      </linearGradient>
    </defs>
    <ellipse cx="74" cy="112" rx="7" ry="3" fill="#c061ff"/>
    <path d="M70 18 Q44 16 32 40 Q24 52 28 66 Q22 78 32 86 Q40 94 54 92 Q68 100 84 94 Q96 96 102 86 Q108 72 100 64 Q108 50 100 40 Q100 22 70 18 Z" fill="url(#dmg)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="50" cy="52" r="12" fill="rgba(255,255,255,.92)"/>
    <circle cx="80" cy="52" r="12" fill="rgba(255,255,255,.92)"/>
    <circle cx="50" cy="55" r="3.4" fill="#1b1a1a"/>
    <circle cx="80" cy="55" r="3.4" fill="#1b1a1a"/>
    <path d="M52 78 Q64 88 76 78" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".9"/>
  </svg>`);

  // English course flag (US, emoji style) for Duolingo.
  register("duo_en", `<svg viewBox="0 0 128 96" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="96" fill="#f5f5f5"/>
    <g fill="#ff5757">
      <rect y="0"  width="128" height="8"/>
      <rect y="16" width="128" height="8"/>
      <rect y="32" width="128" height="8"/>
      <rect y="48" width="128" height="8"/>
      <rect y="64" width="128" height="8"/>
      <rect y="80" width="128" height="8"/>
    </g>
    <rect width="56" height="40" fill="#1ea7f0"/>
    <g fill="#fff">
      <circle cx="12" cy="12" r="3.4"/><circle cx="28" cy="12" r="3.4"/><circle cx="44" cy="12" r="3.4"/>
      <circle cx="12" cy="28" r="3.4"/><circle cx="28" cy="28" r="3.4"/><circle cx="44" cy="28" r="3.4"/>
    </g>
  </svg>`);

  // Microsoft 365 — folded ribbon in Office orange/red.
  register("ms365", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="m3a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb56b"/><stop offset="1" stop-color="#d83b01"/></linearGradient>
      <linearGradient id="m3b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a3a"/><stop offset="1" stop-color="#9c1a01"/></linearGradient>
    </defs>
    <path d="M18 36 L64 16 L110 36 L110 96 L64 116 L18 96 Z" fill="url(#m3a)"/>
    <path d="M64 16 L64 116 L18 96 L18 36 Z" fill="url(#m3b)" opacity=".85"/>
    <text x="68" y="80" text-anchor="middle" fill="#fff" font-family="Segoe UI, sans-serif" font-weight="800" font-size="26" letter-spacing="-1">365</text>
  </svg>`);

  register("netflix", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="128" rx="22" fill="#000"/>
    <path fill="#e50914" d="M44 22 L44 106 C49.5 105.3 55 104.7 60.5 104.3 L60.5 62 L78 106 C84 106 90 106.4 96 107 L96 22 L80 22 L80 60 L64.5 22 Z"/>
  </svg>`);

  // Calculator: box() uses assets/calculator.png (Windows 12 style); this animated
  // gif is only the fallback if that picture can't load.
  register("calculator", `<img src="assets/calculator.gif" alt="" style="width:100%;height:100%;object-fit:contain;border-radius:6px">`);

  register("word", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="8" y="20" width="112" height="88" rx="10" fill="#fff"/>
    <path d="M8 30 A10 10 0 0 1 18 20 H70 V108 H18 A10 10 0 0 1 8 98 Z" fill="#2b579a"/>
    <path d="M24 48 L33 80 L42 56 L51 80 L60 48" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M80 44 H108 M80 60 H108 M80 76 H108 M80 92 H100" stroke="#2b579a" stroke-width="4" stroke-linecap="round"/>
  </svg>`);

  // Start button: the Windows 12 logo (transparent PNG). The Windows 11 logo is only used on the boot screen.
  alias("browser", "edge");   // the generic browser app shows the Edge icon (it was falling back to "ED" initials)
  alias("minecraft", "mclauncher");   // there is no minecraft.png: use the launcher creeper everywhere (Store, window, taskbar)
  register("winflag", `<img src="assets/win12_logo.png?v=2" alt="" style="width:100%;height:100%;object-fit:contain">`);

  register("searchglass", `<svg viewBox="0 0 44 44" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sgl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b6f0ff"/><stop offset="1" stop-color="#7fd9ff"/></linearGradient></defs>
    <circle cx="18" cy="17" r="14" fill="url(#sgl)"/>
    <line x1="28" y1="27" x2="39" y2="38" stroke="#1e9fe0" stroke-width="7" stroke-linecap="round"/>
  </svg>`);

  register("mclauncher", `<svg viewBox="0 0 32 32" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="28" height="10" fill="#6aa84f"/><rect x="2" y="2" width="28" height="4" fill="#7cbd5c"/>
    <rect x="2" y="12" width="28" height="18" fill="#8a6d4b"/>
    <rect x="6" y="16" width="5" height="5" fill="#7a5d3f"/><rect x="15" y="21" width="5" height="5" fill="#7a5d3f"/><rect x="22" y="15" width="5" height="5" fill="#7a5d3f"/><rect x="9" y="24" width="4" height="4" fill="#7a5d3f"/>
  </svg>`);

  register("outlook", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="46" y="20" width="66" height="88" rx="6" fill="#fff"/>
    <path d="M62 40 H104 M62 56 H104 M62 72 H104 M62 88 H92" stroke="#0f6cbd" stroke-width="5" stroke-linecap="round"/>
    <rect x="8" y="34" width="60" height="60" rx="12" fill="#0f6cbd"/>
    <ellipse cx="38" cy="64" rx="17" ry="20" fill="none" stroke="#fff" stroke-width="8"/>
  </svg>`);

  register("onenote", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="16" y="14" width="80" height="100" rx="8" fill="#fff"/>
    <path d="M40 40 V88 M40 40 L64 88 M64 40 V88" stroke="#7719aa" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="86" y="14" width="26" height="100" rx="8" fill="#7719aa"/>
    <path d="M99 34 V54 M99 66 V86" stroke="#fff" stroke-width="5" stroke-linecap="round"/>
  </svg>`);

  register("clock", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="128" rx="26" fill="#1f2430"/>
    <circle cx="64" cy="64" r="42" fill="none" stroke="#3a4152" stroke-width="7"/>
    <circle cx="64" cy="64" r="42" fill="none" stroke="#4c8dff" stroke-width="7" stroke-linecap="round" stroke-dasharray="180 300" transform="rotate(-90 64 64)"/>
    <path d="M64 40 V64 L80 74" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);

  register("forms", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="22" y="14" width="66" height="100" rx="9" fill="#f6f4f8"/>
    <rect x="22" y="14" width="66" height="100" rx="9" fill="none" stroke="#e0dbe6" stroke-width="2"/>
    <path d="M35 42 H76 M35 58 H76 M35 74 H62" stroke="#7719aa" stroke-width="4" stroke-linecap="round"/>
    <circle cx="90" cy="90" r="26" fill="#c31a6c"/>
    <path d="M79 90 l7 8 l15 -16" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);

  register("excel", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect x="8" y="20" width="112" height="88" rx="10" fill="#fff"/>
    <path d="M8 30 A10 10 0 0 1 18 20 H70 V108 H18 A10 10 0 0 1 8 98 Z" fill="#217346"/>
    <path d="M24 44 L40 84 M40 44 L24 84" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    <path d="M80 44 H108 M80 60 H108 M80 76 H108 M80 92 H108 M94 40 V96 M80 40 V96" stroke="#217346" stroke-width="3" stroke-linecap="round" opacity=".6"/>
  </svg>`);

  register("auth0", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <rect width="128" height="128" rx="24" fill="#000"/>
    <path d="M64 22 L82 22 L88 40 Q92 62 64 82 Q36 62 40 40 L46 22 L64 22 Z" fill="#eb5424"/>
    <path d="M64 30 L64 74 Q46 60 50 42 L54 30 Z" fill="#fff" opacity=".18"/>
  </svg>`);

  register("messenger", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="msgr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f9bff"/><stop offset="1" stop-color="#0067c0"/></linearGradient></defs>
    <rect width="128" height="128" rx="26" fill="url(#msgr)"/>
    <path d="M32 34h64a8 8 0 0 1 8 8v34a8 8 0 0 1-8 8H58l-18 16v-16h-8a8 8 0 0 1-8-8V42a8 8 0 0 1 8-8Z" fill="#fff"/>
    <circle cx="50" cy="59" r="5" fill="#0067c0"/><circle cx="68" cy="59" r="5" fill="#0067c0"/><circle cx="86" cy="59" r="5" fill="#0067c0"/>
  </svg>`);

  register("taskmanager", `<svg viewBox="0 0 24 24" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect x="2" y="3" width="20" height="18" rx="2.5" fill="#1f6feb"/><rect x="5" y="13" width="3" height="5" rx="1" fill="#fff"/><rect x="10" y="9" width="3" height="9" rx="1" fill="#fff"/><rect x="15" y="6" width="3" height="12" rx="1" fill="#fff"/></svg>`);
  register("recyclebin", `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 7h16" stroke="#c7d0e6" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" stroke="#c7d0e6" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7Z" fill="#6c7a92" stroke="#c7d0e6" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M10 10.5v6M14 10.5v6" stroke="#e9edf6" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`);

  register("files", `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect width="24" height="24" rx="5" fill="#0b6bcb"/>
    <path stroke="#fff" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M18 9V4a1 1 0 0 0-1-1H8.914a1 1 0 0 0-.707.293L4.293 7.207A1 1 0 0 0 4 7.914V20a1 1 0 0 0 1 1h6M9 3v4a1 1 0 0 1-1 1H4m11 13a11.426 11.426 0 0 1-3.637-3.99A11.139 11.139 0 0 1 10 11.833L15 10l5 1.833a11.137 11.137 0 0 1-1.363 5.176A11.425 11.425 0 0 1 15.001 21Z"/>
  </svg>`);

  function cleanDomain(d) { return String(d || "").replace(/^https?:\/\//, "").replace(/\/.*$/, "").trim(); }
  function googleLogoUrl(domain, size) { const d = cleanDomain(domain); return d ? "https://www.google.com/s2/favicons?domain=" + encodeURIComponent(d) + "&sz=" + (size >= 128 ? 128 : 64) : null; }
  // Default logo URL used for inline spots (store rows etc.) — keyless & instant.
  function brandLogoUrl(domain, size) { return googleLogoUrl(domain, size); }

  // Full Brandfetch brand fetch (works from the browser; CORS is open). Returns
  // the raw logo variants so the picker can show icon/wordmark/light/dark, etc.
  const brandCache = {};
  async function fetchBrand(domain) {
    const d = cleanDomain(domain); if (!d) return null;
    if (brandCache[d]) return brandCache[d];
    const key = window.BRANDFETCH_API_KEY, base = window.BRANDFETCH_BASE || "https://api.brandfetch.io/v2";
    if (!key) return null;
    try {
      const r = await fetch(base + "/brands/" + encodeURIComponent(d), { headers: { Authorization: "Bearer " + key } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      const out = { name: j.name || d, domain: d, logos: [] };
      (j.logos || []).forEach((lg) => {
        (lg.formats || []).forEach((f) => {
          if (f.src && /^https?:/.test(f.src)) out.logos.push({ src: f.src, label: (lg.type || "logo") + (lg.theme ? " · " + lg.theme : "") + " · " + (f.format || ""), format: f.format });
        });
      });
      brandCache[d] = out;
      return out;
    } catch (_) { return null; }
  }
  function setCustomIcon(key, url) {
    try {
      if (!State.data.appData) State.data.appData = {};
      if (!State.data.appData.customIcons) State.data.appData.customIcons = {};
      const k = String(key || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (url) State.data.appData.customIcons[k] = url; else delete State.data.appData.customIcons[k];
      State.save();
    } catch (_) {}
  }

  // Icon picker: search any brand via Brandfetch and apply its logo.
  function pickIcon(key, label, onDone) {
    document.querySelectorAll(".icp-ov").forEach((m) => m.remove());
    const ov = el(`<div class="icp-ov"><div class="icp">
      <div class="icp-head"><b>Change icon${label ? " · " + label : ""}</b><button class="icp-x" aria-label="Close">&times;</button></div>
      <div class="icp-search"><span>🔎</span><input class="icp-in" placeholder="Search a brand or domain (e.g. apple.com)" autofocus></div>
      <div class="icp-hint">Powered by Brandfetch · results appear as you type</div>
      <div class="icp-grid"></div>
      <div class="icp-foot"><button class="icp-reset">Reset to default</button></div>
    </div></div>`);
    const input = ov.querySelector(".icp-in"), grid = ov.querySelector(".icp-grid");
    const close = () => ov.remove();
    ov.querySelector(".icp-x").onclick = close;
    ov.onclick = (e) => { if (e.target === ov) close(); };
    ov.querySelector(".icp-reset").onclick = () => { setCustomIcon(key, null); close(); onDone && onDone(); };

    const apply = (url) => { setCustomIcon(key, url); close(); onDone && onDone(); };
    function logoTile(src, label) {
      const t = el(`<button class="icp-tile" title="${label || ""}"><img src="${src}" alt="" onerror="this.closest('.icp-tile').remove()"><span>${label || ""}</span></button>`);
      t.onclick = () => apply(src);
      return t;
    }
    // Fallback tile (keyless favicon) used when the Brand API has nothing.
    function faviconTile(domain, name) {
      const t = el(`<button class="icp-tile" title="${name || domain}"><img alt=""><span>${name || domain}</span></button>`);
      const img = t.querySelector("img");
      const chain = [googleLogoUrl(domain, 128), "https://icons.duckduckgo.com/ip3/" + cleanDomain(domain) + ".ico"];
      let ci = 0; img.onerror = () => { ci++; if (ci < chain.length) img.src = chain[ci]; else t.remove(); }; img.src = chain[0];
      t.onclick = () => apply(chain[ci] || googleLogoUrl(domain, 128));
      return t;
    }
    const SUGG = [["apple.com", "Apple"], ["google.com", "Google"], ["microsoft.com", "Microsoft"], ["spotify.com", "Spotify"], ["netflix.com", "Netflix"], ["youtube.com", "YouTube"], ["nvidia.com", "NVIDIA"], ["amazon.com", "Amazon"], ["discord.com", "Discord"], ["figma.com", "Figma"], ["minecraft.net", "Minecraft"], ["doordash.com", "DoorDash"]];
    function showSuggestions() { grid.innerHTML = ""; SUGG.forEach((d) => grid.appendChild(faviconTile(d[0], d[1]))); }

    let reqId = 0;
    async function search(query) {
      const my = ++reqId;
      const base = query.replace(/\s+/g, "").toLowerCase();
      const domain = /\./.test(base) ? base : base + ".com";
      grid.innerHTML = `<div class="icp-loading">Searching “${cleanDomain(domain)}”…</div>`;
      const brand = await fetchBrand(domain);
      if (my !== reqId) return;
      grid.innerHTML = "";
      if (brand && brand.logos.length) { brand.logos.forEach((l) => grid.appendChild(logoTile(l.src, l.label))); }
      else { grid.appendChild(faviconTile(domain, cleanDomain(domain))); if (!/\./.test(base)) [base + ".net", base + ".io", base + ".org"].forEach((d) => grid.appendChild(faviconTile(d, d))); }
    }
    let dt = null;
    input.oninput = () => { clearTimeout(dt); const v = input.value.trim(); if (!v) { reqId++; showSuggestions(); return; } dt = setTimeout(() => search(v), 350); };
    input.onkeydown = (e) => { if (e.key === "Enter") { clearTimeout(dt); const v = input.value.trim(); if (v) search(v); } };
    showSuggestions();
    (document.getElementById("screen") || document.body).appendChild(ov);
    setTimeout(() => input.focus(), 30);
  }

  // Calendar tile that shows today's date — re-generated on every render.
  function calendarSVG(day) {
    return `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs><linearGradient id="cal_body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a35be0"/><stop offset="1" stop-color="#4f7cf0"/></linearGradient></defs>
      <rect x="12" y="18" width="104" height="98" rx="18" fill="#5a2fb8"/>
      <rect x="12" y="40" width="104" height="76" rx="14" fill="url(#cal_body)"/>
      <rect x="36" y="9" width="9" height="21" rx="4.5" fill="#c3ccd4"/>
      <rect x="83" y="9" width="9" height="21" rx="4.5" fill="#c3ccd4"/>
      <text x="64" y="99" text-anchor="middle" font-family="'Segoe UI',system-ui,Arial,sans-serif" font-weight="700" font-size="56" fill="#ffffff">${day}</text>
    </svg>`;
  }
  register("calendar", () => calendarSVG(new Date().getDate()));

  // Live analog Clock icon — re-generated on every render / refresh.
  function clockSVG() {
    const d = new Date(), s = d.getSeconds(), m = d.getMinutes(), h = d.getHours() % 12;
    const sa = s * 6, ma = m * 6 + s * 0.1, ha = h * 30 + m * 0.5;
    const hand = (len, deg, w, col) => { const a = (deg - 90) * Math.PI / 180; return `<line x1="64" y1="64" x2="${(64 + Math.cos(a) * len).toFixed(1)}" y2="${(64 + Math.sin(a) * len).toFixed(1)}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`; };
    let ticks = ""; for (let i = 0; i < 12; i++) { const a = (i * 30 - 90) * Math.PI / 180; ticks += `<line x1="${(64 + Math.cos(a) * 48).toFixed(1)}" y1="${(64 + Math.sin(a) * 48).toFixed(1)}" x2="${(64 + Math.cos(a) * 54).toFixed(1)}" y2="${(64 + Math.sin(a) * 54).toFixed(1)}" stroke="#8a97a6" stroke-width="${i % 3 === 0 ? 3 : 1.6}"/>`; }
    return `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">` +
      `<defs><linearGradient id="clk_ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a35be0"/><stop offset="1" stop-color="#4f7cf0"/></linearGradient></defs>` +
      `<circle cx="64" cy="64" r="60" fill="#ffffff" stroke="url(#clk_ring)" stroke-width="5"/>${ticks}` +
      hand(30, ha, 5, "#2a2140") + hand(44, ma, 3.4, "#2a2140") + hand(50, sa, 1.5, "#8b5cf6") +
      `<circle cx="64" cy="64" r="4.5" fill="#8b5cf6"/></svg>`;
  }
  register("clock", () => clockSVG());

  // The Sims — the green plumbob.
  // Grand Theft Auto VI — the "VI" icon (assets/gta6.png is the taskbar/window/Start icon).
  register("gta", `<img src="assets/gta6.png?v=3" alt="" style="width:100%;height:100%;object-fit:contain">`);
  register("gta6", `<img src="assets/gta6.png?v=3" alt="" style="width:100%;height:100%;object-fit:contain">`);
  register("sims", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="smB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ab4ff"/><stop offset="1" stop-color="#1d3d7a"/></linearGradient><linearGradient id="smP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b8ff9a"/><stop offset=".5" stop-color="#3ad04a"/><stop offset="1" stop-color="#0f7a24"/></linearGradient></defs><rect width="128" height="128" rx="26" fill="url(#smB)"/><path d="M64 14 92 60 64 114 36 60Z" fill="url(#smP)" stroke="#0a4a18" stroke-width="3"/><path d="M64 14 64 114M36 60 92 60" stroke="rgba(255,255,255,.45)" stroke-width="2"/></svg>`);
  // Stardew Valley — a parsnip on a sunny field.
  register("stardew", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect width="128" height="128" rx="26" fill="#7cc8f0"/><rect y="78" width="128" height="50" rx="0" fill="#5aa83a"/><rect y="100" width="128" height="28" fill="#8a5a2c"/><circle cx="98" cy="30" r="14" fill="#ffe066"/><path d="M64 104c-9-18-14-38-10-52 2-7 18-7 20 0 4 14-1 34-10 52z" fill="#f2e2b0" stroke="#a88a50" stroke-width="3"/><path d="M58 52c-8-14-18-16-24-12 8 2 14 8 18 14M66 50c2-16 10-24 18-24-4 6-8 14-10 24M62 50c-2-14 0-24 4-30 2 8 2 18 0 30" fill="#4ab03a" stroke="#2a7a2a" stroke-width="2"/></svg>`);

  // Sip & Bite Café — a steaming mug with a cookie on a warm caramel tile.
  register("cafe", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="cfB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6b56a"/><stop offset="1" stop-color="#c8662e"/></linearGradient></defs><rect width="128" height="128" rx="26" fill="url(#cfB)"/><path d="M46 22c-6 7 6 10 0 18M62 18c-6 7 6 10 0 18M78 22c-6 7 6 10 0 18" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" opacity=".85"/><path d="M28 50h64l-6 50a8 8 0 0 1-8 7H42a8 8 0 0 1-8-7z" fill="#fff"/><path d="M92 60h6a12 12 0 0 1 0 24h-9" fill="none" stroke="#fff" stroke-width="8"/><ellipse cx="60" cy="52" rx="31" ry="6" fill="#6b3a1f"/><path d="M34 74h52" stroke="#e8505b" stroke-width="7"/><circle cx="98" cy="104" r="16" fill="#d99a52" stroke="#a8692c" stroke-width="3"/><circle cx="93" cy="100" r="2.6" fill="#4a2616"/><circle cx="102" cy="106" r="2.6" fill="#4a2616"/><circle cx="99" cy="97" r="2.2" fill="#4a2616"/></svg>`);

  // DOOM — red-on-black logo plate with the classic flame gradient.
  register("doom", `<svg viewBox="0 0 128 128" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="doomG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset=".4" stop-color="#ff7a1a"/><stop offset=".75" stop-color="#c41a0a"/><stop offset="1" stop-color="#5a0804"/></linearGradient>
    <radialGradient id="doomB" cx=".5" cy=".9" r=".8"><stop offset="0" stop-color="#5a0a04"/><stop offset="1" stop-color="#0c0202"/></radialGradient></defs>
    <rect width="128" height="128" rx="26" fill="url(#doomB)"/>
    <text x="64" y="80" text-anchor="middle" font-family="Impact,'Arial Black',sans-serif" font-weight="900" font-size="44" fill="url(#doomG)" stroke="#1a0402" stroke-width="3" transform="translate(64 0) scale(1.18 1) translate(-64 0)">DOOM</text>
  </svg>`);

  // Re-render dynamic icons in place so the clock ticks and the calendar rolls over.
  // Clocks refresh every second (so the second hand sweeps); other dynamic icons
  // (e.g. the calendar's date) only need to roll over, so they refresh less often.
  function refreshDynamic(clocksOnly) {
    document.querySelectorAll("[data-dyn-key]").forEach((wrap) => {
      const k = wrap.getAttribute("data-dyn-key");
      if (clocksOnly && k !== "clock") return;
      if (typeof custom[k] === "function") { const inner = wrap.querySelector(".ico-custom"); if (inner) inner.innerHTML = custom[k](); }
    });
  }
  setInterval(() => refreshDynamic(true), 1000);   // tick the clock every second
  setInterval(() => refreshDynamic(false), 30000); // roll over calendar / other dynamic icons

  // Settings sidebar glyphs (Windows 11 style)
  register("accessibility", `<svg viewBox="0 0 24 24" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="11" fill="#0f6cbd"/><circle cx="12" cy="6.6" r="1.7" fill="#fff"/><path d="M6.5 9.2l5.5 1.2 5.5-1.2M12 10.4v4.2m0 0l-2.4 4.6m2.4-4.6l2.4 4.6" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`);
  register("winupdate", `<svg viewBox="0 0 24 24" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><path d="M19.4 9.2A7.8 7.8 0 0 0 5.6 7.4M4.6 14.8a7.8 7.8 0 0 0 13.8 1.8" stroke="#0f6cbd" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M20.6 4.6v5.2h-5.2zM3.4 19.4v-5.2h5.2z" fill="#0f6cbd"/></svg>`);

  // Windows-style "reveal password" eye: added to every password box automatically.
  function attachPwEye(inp) {
    if (inp.dataset.pwEye || inp.dataset.noEye != null || inp.closest(".pw-wrap") || !inp.parentElement) return;
    inp.dataset.pwEye = "1";
    // The eye is an absolutely-positioned sibling laid over the right end of the box,
    // so it never changes the page's layout (flex rows, site forms, etc.).
    const b = document.createElement("button"); b.type = "button"; b.className = "pw-eye-btn"; b.title = "Show password"; b.setAttribute("aria-label", "Show password");
    b.innerHTML = `<i class="pw-eye-ic"></i>`;
    inp.insertAdjacentElement("afterend", b);
    const place = () => {
      if (!b.isConnected || !inp.isConnected) return;
      const show = !!inp.value && inp.offsetParent != null && !inp.disabled;
      // An emptied box (cleared after a wrong password, etc.) goes back to hidden dots, like Windows.
      if (!inp.value && inp.type === "text") { inp.type = "password"; b.classList.remove("on"); b.title = "Show password"; }
      b.style.display = show ? "inline-flex" : "none"; if (!show) return;
      const cs = getComputedStyle(inp);
      if (cs.boxSizing === "border-box" && (parseFloat(cs.paddingRight) || 0) < 36) inp.style.paddingRight = "36px";
      b.style.color = cs.color;
      // offsetLeft/Top of the input and the button share the same offsetParent
      b.style.left = (inp.offsetLeft + inp.offsetWidth - 34) + "px";
      b.style.top = (inp.offsetTop + (inp.offsetHeight - 26) / 2) + "px";
    };
    inp.addEventListener("input", place); inp.addEventListener("focus", place);
    // pages often clear the box in code (after a submit, a "Change" button…), which fires no "input" event
    if (inp.form) { inp.form.addEventListener("submit", () => setTimeout(place, 0)); inp.form.addEventListener("reset", () => setTimeout(place, 0)); }
    inp._pwPlace = place;
    if (!window.__pwEyeSweep) window.__pwEyeSweep = setInterval(() => {
      document.querySelectorAll('input[data-pw-eye]').forEach((i) => { const e = i.nextElementSibling; if (i._pwPlace && e && e.classList.contains("pw-eye-btn") && !i.value && e.style.display !== "none") i._pwPlace(); });
    }, 400);
    if (window.ResizeObserver) new ResizeObserver(place).observe(inp);
    requestAnimationFrame(place);
    b.addEventListener("mousedown", (e) => e.preventDefault());   // keep focus in the box
    b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); const show = inp.type === "password"; inp.type = show ? "text" : "password"; b.classList.toggle("on", show); b.title = show ? "Hide password" : "Show password"; inp.focus(); place(); });
  }
  function scanPw(root) { (root.querySelectorAll ? root.querySelectorAll('input[type="password"]') : []).forEach(attachPwEye); if (root.matches && root.matches('input[type="password"]')) attachPwEye(root); }
  function startPwEyes() {
    scanPw(document.body);
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) scanPw(n); }))).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) startPwEyes(); else document.addEventListener("DOMContentLoaded", startPwEyes);

  // Live theme swap: personalize.js dispatches "theme-change" when a theme pack is
  // applied. resolveKey() already returns the right era asset on any later render,
  // but the icons already painted on screen need a nudge to re-render so they swap
  // without a reload. Every call is guarded so a missing WM method is harmless.
  window.addEventListener("theme-change", function () {
    try { if (window.WM && typeof WM.refreshTaskbar === "function") WM.refreshTaskbar(); } catch (e) {}
    try { if (window.WM && typeof WM.refreshDesktopIcons === "function") WM.refreshDesktopIcons(); } catch (e) {}
    try { if (window.WM && typeof WM.refreshStart === "function") WM.refreshStart(); } catch (e) {}
    try { if (window.WM && typeof WM.refreshTaskbarActive === "function") WM.refreshTaskbarActive(); } catch (e) {}
  });

  window.Icon = {
    mini: (key, label) => box(key, label, 26),
    md: (key, label) => box(key, label, 40),
    big: (key, label) => box(key, label, 64),
    box,
    register,
    alias,
    colorFor,
    gradientFor,
    brandLogoUrl,
    setCustomIcon,
    pickIcon,
  };
})();
