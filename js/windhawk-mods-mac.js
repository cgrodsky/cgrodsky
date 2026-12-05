/* From Uiverse.io by mrhyddenn - https://uiverse.io/mrhyddenn/cuddly-zebra-68
   MIT License, Copyright (c) mrhyddenn

   Windhawk mod "macOS buttons": restyles the simulation's main action buttons (OK, Save, Get, Install,
   Continue …) as the macOS-style blue gradient button above. The original styles a bare `button`; here
   it is scoped to the sim's existing primary-button classes so toolbars, title bars, toggles and
   icon buttons are left alone. Look and focus behaviour are kept: gradient #4faefc → #006bff, 7px
   radius, white 17px sans-serif text, 4px 12px padding, 150px width, and on focus a slightly
   deeper gradient with a 3px #4faefc outline. Turning the mod off removes the stylesheet. */
window.Windhawk && Windhawk.registerMod({
  id: "macos-buttons",
  name: "macOS buttons",
  author: "w12-community",
  version: "1.0.0",
  updated: "2026-12-03",
  category: "Windows",
  description: "Give the main buttons in every app a glossy blue macOS look.",
  installs: 58400,
  rating: 4.6,
  readme: `## macOS buttons

Turns the main action buttons across Windows 12 (OK, Save, Get, Install, Continue and similar) into a macOS-style button: a blue gradient, rounded corners and white text. When a button has keyboard focus it gets a slightly deeper gradient and a light-blue outline.

Only main buttons change. Title bars, toolbars, toggles and icon buttons keep their usual look.

### Settings
- **Original 150 px width**: every main button is exactly 150 px wide, like the original design. Turn it off to let buttons size to their text (never narrower than 150 px).
- **Original 17 px text**: the original's larger text. Turn it off to keep each app's own text size.

### Credits
Button design from Uiverse.io by **mrhyddenn** (https://uiverse.io/mrhyddenn/cuddly-zebra-68), MIT License.`,
  changelog: [{ version: "1.0.0", date: "2026-12-03", notes: "First release." }],
  settings: [
    { key: "fixedWidth", label: "Original 150 px width", type: "boolean", default: false, description: "On: every main button is exactly 150 px wide. Off: buttons are at least 150 px wide and grow to fit their text." },
    { key: "bigText", label: "Original 17 px text", type: "boolean", default: true, description: "Off: keep each app's own text size." },
  ],
  apply(settings, ctx) {
    // The sim's primary-button classes (one per app family).
    const SEL = [
      ".btn-primary", "button.primary", ".btn.primary", ".mss-btn-primary", ".fx-primary", ".fam-btn-primary",
      ".sh2-primary", ".eg-primary", ".vc-primary", ".su-btn-pri", ".rl-primary", ".rc-btn-primary", ".ptz-primary",
      ".pt-primary", ".pr-primary", ".cr-primary", ".cn-primary", ".or-primary", ".gmr-primary", ".gmr-btn-pri",
      ".fh-primary", ".wh-primary",
    ].join(", ");
    const B = `:is(${SEL})`;
    ctx.css(`
      ${B} {
        ${settings.fixedWidth ? "width: 150px !important; min-width: 0 !important; max-width: none !important;" : "min-width: 150px !important;"}
        padding: 4px 12px !important;
        border: none !important;
        border-radius: 7px !important;
        background: linear-gradient(#4faefc, #006bff) !important;
        color: #fff !important;
        ${settings.bigText ? "font-size: 17px !important;" : ""}
        font-family: sans-serif !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }
      ${B} * { color: inherit !important; }
      ${B}:focus {
        background: linear-gradient(#44aefc, #026bff) !important;
        outline: 3px solid #4faefc !important;
      }
      ${B}:disabled, ${B}[disabled] { opacity: .5; }
    `);
    ctx.log("macOS buttons on");
  },
});

/* Shared by the "macOS look" mod and the two Apple theme kits: builds the macOS look's stylesheet from a
   settings object { style: "tahoe"|"classic", traffic, windows, menus, controls, buttons, font }. */
window.WhMacLook = window.WhMacLook || {
  css(settings) {
    const parts = [];
    // Two sets of measurements. "tahoe": Apple's macOS 27 Figma kit (Window Controls, Window BG, Menu
    // Background, Menu Items, Buttons, Toggles - Switches). "classic": the macOS UI Library for Sketch.
    const T = settings.style !== "classic";
    const BLUE = T ? "#0088ff" : "#007aff";
    const V = T ? {
      dot: 7, gap: 13, close: "#fa9891", closeRim: "rgba(196,0,0,.45)", min: "#ffda66", minRim: "rgba(158,10,0,.4)", zoom: "#ade392", zoomRim: "rgba(0,86,0,.4)",
      winR: 16, winSh: "0 0 1px rgba(0,0,0,.8), 0 18px 54px rgba(0,0,0,.3)", winShDark: "0 0 0 .5px rgba(255,255,255,.14), 0 0 1px rgba(0,0,0,.8), 0 18px 54px rgba(0,0,0,.5)",
      bar: "rgba(255,255,255,.72)", barDark: "rgba(44,44,46,.72)",
      menuR: 12, menuBg: "rgba(232,232,232,.62)", menuBgDark: "rgba(40,40,42,.62)", menuSh: "0 0 0 .5px #dbdbdb, 0 8px 48px rgba(0,0,0,.25)", item: 24, itemR: 6,
      btnR: 6, btnBg: "#0088ff",
    } : {
      dot: 6, gap: 8, close: "#ed6a5f", closeRim: "rgba(0,0,0,.2)", min: "#f4bf4f", minRim: "rgba(0,0,0,.2)", zoom: "#61c554", zoomRim: "rgba(0,0,0,.2)",
      winR: 10, winSh: "0 0 3px rgba(0,0,0,.25), 0 8px 40px rgba(0,0,0,.25)", winShDark: "0 0 0 .5px rgba(255,255,255,.12), 0 0 3px rgba(0,0,0,.5), 0 8px 40px rgba(0,0,0,.45)",
      bar: "rgba(252,252,252,.8)", barDark: "rgba(56,56,58,.8)",
      menuR: 6, menuBg: "rgba(246,246,246,.75)", menuBgDark: "rgba(40,40,42,.75)", menuSh: "0 0 2px rgba(0,0,0,.5), 0 8px 40px rgba(0,0,0,.25)", item: 22, itemR: 4,
      btnR: 5, btnBg: "linear-gradient(rgba(255,255,255,.17), rgba(255,255,255,0)), #007aff",
    };
    const dot = (c, rim) => `radial-gradient(circle at 50% 50%, ${c} 0 ${V.dot - 0.6}px, ${rim} ${V.dot - 0.5}px ${V.dot}px, transparent ${V.dot + 0.4}px)`;
    if (settings.traffic) parts.push(`
      .win .win-titlebar { flex-direction: row-reverse; padding: 0 12px 0 0 !important; }
      .win .win-titlebar .title { justify-content: center; }
      .win .win-titlebar .title .ico-wrap { display: none !important; }
      .win .win-controls { display: flex; align-items: center; gap: 0; height: 100%; padding: 0 4px 0 6px; }
      .win .win-controls button.ctl {
        width: ${V.dot * 2 + V.gap}px !important; height: 100% !important; min-height: 24px; padding: 0 !important; border-radius: 0 !important;
        background: var(--wh-tl-bg) !important;
        color: rgba(0,0,0,.55) !important;
      }
      .win .win-controls button.ctl:hover { filter: none; }
      .win .win-controls button.close { order: 1; --wh-tl-bg: ${dot(V.close, V.closeRim)}; }
      .win .win-controls button.min { order: 2; --wh-tl-bg: ${dot(V.min, V.minRim)}; }
      .win .win-controls button.max { order: 3; --wh-tl-bg: ${dot(V.zoom, V.zoomRim)}; }
      .win .win-controls button.close:hover { background: var(--wh-tl-bg) !important; color: rgba(0,0,0,.55) !important; }
      .win .win-controls button:disabled { opacity: 1; --wh-tl-bg: ${dot("#d6d6d6", "rgba(0,0,0,.15)")}; }
      /* the symbols: small and dark, only while pointing at the group (macOS behaviour) */
      .win .win-controls button.ctl::before, .win .win-controls button.ctl::after { opacity: 0; transition: opacity .1s; }
      .win .win-controls:hover button.ctl::before, .win .win-controls:hover button.ctl::after { opacity: 1; }
      @media (hover: none) { .win .win-controls button.ctl::before, .win .win-controls button.ctl::after { opacity: 1; } }
      .win .win-controls .ctl-close::before, .win .win-controls .ctl-close::after { width: 7px !important; border-top-width: 1.2px !important; }
      .win .win-controls .ctl-min::before { width: 7px !important; border-top-width: 1.2px !important; }
      .win .win-controls .ctl-max::before { width: 6px !important; height: 6px !important; border: 0 !important; background: rgba(0,0,0,.55); clip-path: polygon(0 0, 100% 0, 0 100%, 0 0, 100% 100%, 100% 0); transform: translate(-50%, -50%) !important; }
      .win.maximized .win-controls .ctl-max::after { display: none !important; }
      body.dark .win .win-controls button.ctl { color: rgba(0,0,0,.6) !important; }
      @media (pointer: coarse) { .win .win-controls button.ctl { width: ${Math.max(28, V.dot * 2 + V.gap)}px !important; } }
    `);
    if (settings.windows) parts.push(`
      .win:not(.maximized) { border-radius: ${V.winR}px !important; box-shadow: ${V.winSh} !important; }
      .win .win-titlebar { background: ${V.bar} !important; -webkit-backdrop-filter: blur(30px) saturate(1.6); backdrop-filter: blur(30px) saturate(1.6); border-bottom: .5px solid rgba(0,0,0,.1); }
      .win .win-titlebar .title .t-text { font-size: 13px; font-weight: 600; color: #4d4d4d; letter-spacing: -.01em; }
      body.dark .win .win-titlebar { background: ${V.barDark} !important; border-bottom-color: rgba(0,0,0,.45); }
      body.dark .win .win-titlebar .title .t-text { color: rgba(255,255,255,.85); }
      body.dark .win:not(.maximized) { box-shadow: ${V.winShDark} !important; }
    `);
    if (settings.menus) parts.push(`
      .desk-ctx { border-radius: ${V.menuR}px !important; padding: 5px !important; min-width: 220px; border: 0 !important;
        background: ${V.menuBg} !important; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8);
        box-shadow: ${V.menuSh} !important; color: #000 !important; }
      .desk-ctx button { min-height: ${V.item}px; padding: 3px 9px !important; border-radius: ${V.itemR}px !important; font-size: 13px !important; gap: 7px !important; }
      .desk-ctx button:hover, .desk-ctx button:focus-visible { background: ${BLUE} !important; color: #fff !important; outline: none; }
      .desk-ctx button:hover .dctx-ic, .desk-ctx button:hover .dctx-arrow { opacity: 1; color: #fff; }
      .desk-ctx .dctx-sep { height: 1px !important; margin: 5px 9px !important; background: #c6c6c6 !important; opacity: .5; }
      body.dark .desk-ctx { background: ${V.menuBgDark} !important; color: #fff !important; box-shadow: 0 0 0 .5px rgba(255,255,255,.15), 0 0 2px rgba(0,0,0,.6), 0 8px 40px rgba(0,0,0,.4) !important; }
      body.dark .desk-ctx .dctx-sep { background: rgba(255,255,255,.25) !important; }
      @media (pointer: coarse) { .desk-ctx button { min-height: 36px; } }
    `);
    if (settings.controls) parts.push(`
      .win-body input[type=checkbox], .win-body input[type=radio], .win-body input[type=range], .win-body progress { accent-color: ${BLUE}; }
      .win-body :is(input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select):focus-visible { outline: none !important; box-shadow: 0 0 0 3px rgba(0,122,255,.5) !important; }
      .sw-track { background: rgba(0,0,0,.04) !important; box-shadow: inset 0 1px 2px rgba(0,0,0,.1), inset 0 0 0 .5px rgba(0,0,0,.12); }
      .sw-track::before { background: #fff !important; box-shadow: 0 0 0 .5px rgba(0,0,0,.08), 0 .5px 1px rgba(0,0,0,.12); }
      .sw input:checked ~ .sw-track { background: ${BLUE} !important; }
      body.dark .sw-track { background: rgba(255,255,255,.1) !important; }
      body.dark .sw input:checked ~ .sw-track { background: #0a84ff !important; }
    `);
    if (settings.buttons) parts.push(`
      :is(.btn-primary, button.primary, .btn.primary, .mss-btn-primary, .fx-primary, .fam-btn-primary, .sh2-primary, .eg-primary, .vc-primary,
          .su-btn-pri, .rl-primary, .rc-btn-primary, .ptz-primary, .pt-primary, .pr-primary, .cr-primary, .cn-primary, .or-primary,
          .gmr-primary, .gmr-btn-pri, .fh-primary, .wh-primary) {
        background: ${V.btnBg} !important;
        color: #fff !important; border: 0 !important; border-radius: ${V.btnR}px !important; box-shadow: 0 .5px .5px rgba(0,0,0,.1) !important; text-shadow: none !important;
      }
    `);
    // Theme kits: the "macOS buttons" mod's Uiverse main button (gradient #4faefc -> #006bff, 7px radius,
    // white text, deeper gradient + 3px #4faefc outline on focus), sized to fit each app.
    const PRIMARY = `:is(.btn-primary, button.primary, .btn.primary, .mss-btn-primary, .fx-primary, .fam-btn-primary, .sh2-primary, .eg-primary, .vc-primary,
          .su-btn-pri, .rl-primary, .rc-btn-primary, .ptz-primary, .pt-primary, .pr-primary, .cr-primary, .cn-primary, .or-primary,
          .gmr-primary, .gmr-btn-pri, .fh-primary, .wh-primary, .w12s-btn-accent, .pill-btn, .wdlg-btns button.primary, .wdlg-btns button.default)`;
    if (settings.uiverse) parts.push(`
      ${PRIMARY} { background: linear-gradient(#4faefc, #006bff) !important; color: #fff !important; border: none !important; border-radius: 7px !important;
        box-shadow: 0 .5px 1px rgba(0,0,0,.18) !important; text-shadow: none !important; }
      ${PRIMARY} * { color: inherit !important; }
      ${PRIMARY}:focus-visible { background: linear-gradient(#44aefc, #026bff) !important; outline: 3px solid #4faefc !important; outline-offset: 0; }
      ${PRIMARY}:active { background: linear-gradient(#3d9cf0, #005ee6) !important; }
      ${PRIMARY}:disabled, ${PRIMARY}[disabled] { opacity: .5; }
    `);
    // Every other text button in the system apps: the macOS push button (white, 0.5px rim, soft shadow,
    // ${V.btnR}px radius, 13px label; dark mode: translucent grey). Game and pro-editor UIs keep their own.
    if (settings.allButtons) {
      const SEC = `:is(.w12s-btn, .cr-btn, .cn-btn, .wh-btn, .st-btn, .eg-btn, .fx-btn, .tx-btn, .fam-btn, .rc-btn, .pt-btn, .fh-btn, .rl-btn, .sv-btn,
          .su-btn, .mss-btn, .ptz-btn, .cv-btn, .btn, .cop-topbar button, .bb-btn):not(${PRIMARY}):not(.w12s-btn-accent)`;
      parts.push(T ? `
      .win-body ${SEC}, .wdlg ${SEC} {
        background: rgba(0,0,0,.08) !important; color: rgba(0,0,0,.85) !important; border: 0 !important; border-radius: 6px !important; text-shadow: none !important;
        box-shadow: none !important; font-size: 13px !important; font-weight: 510 !important; min-height: 24px; padding-left: 16px !important; padding-right: 16px !important;
      }
      .win-body ${SEC}:hover, .wdlg ${SEC}:hover { background: rgba(0,0,0,.11) !important; }
      .win-body ${SEC}:active, .wdlg ${SEC}:active { background: rgba(0,0,0,.16) !important; }` : `
      .win-body ${SEC}, .wdlg ${SEC} {
        background: #fff !important; color: rgba(0,0,0,.85) !important; border: 0 !important; border-radius: ${V.btnR}px !important; text-shadow: none !important;
        box-shadow: 0 0 0 .5px rgba(0,0,0,.18), 0 .5px 1.5px rgba(0,0,0,.14) !important; font-size: 13px !important; min-height: 22px;
      }
      .win-body ${SEC}:hover, .wdlg ${SEC}:hover { background: #fafafa !important; }
      .win-body ${SEC}:active, .wdlg ${SEC}:active { background: #e6e6e6 !important; }
      .win-body ${SEC}:focus-visible, .wdlg ${SEC}:focus-visible { outline: 3px solid rgba(0,122,255,.5) !important; outline-offset: 0; }
      body.dark .win-body ${SEC}, body.dark .wdlg ${SEC} { background: rgba(255,255,255,.18) !important; color: #fff !important; box-shadow: inset 0 .5px 0 rgba(255,255,255,.12), 0 .5px 1px rgba(0,0,0,.4) !important; }
      body.dark .win-body ${SEC}:hover, body.dark .wdlg ${SEC}:hover { background: rgba(255,255,255,.24) !important; }
      `);
    }
    // Theme kits: alerts, notifications, fields, progress bars and pointers from the owner's Figma
    // (macOS 27 kit: Alert, Notification, Combo Box, Stepper, Linear progress, Pointers).
    if (settings.kitExtras) {
      const GLASS = T ? "rgba(246,246,246,.72)" : "rgba(246,246,246,.86)", GLASS_D = "rgba(40,40,42,.72)";
      const RIM = "1.25px 0 0 -.75px #dbdbdb, -1.25px 0 0 -.75px #dbdbdb, 0 0 0 .5px #dbdbdb";
      const CUR = (n, x, y, f) => `url("assets/mac/cursors/${n}.svg") ${x} ${y}, ${f}`;
      parts.push(`
      /* Alert: ${T ? "34px glass card, 13px bold title, 11px message, stacked 28px pill buttons" : "classic 10px sheet"} */
      .wdlg { width: min(${T ? 260 : 300}px, 100%) !important; padding: 20px 16px 16px !important; border: 0 !important; border-radius: ${T ? 34 : 10}px !important; text-align: center;
        background: ${GLASS} !important; -webkit-backdrop-filter: blur(30px) saturate(1.8); backdrop-filter: blur(30px) saturate(1.8);
        box-shadow: ${RIM}, 0 18px 48px rgba(0,0,0,.25) !important; color: rgba(0,0,0,.85) !important;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; }
      body.dark .wdlg { background: ${GLASS_D} !important; color: rgba(255,255,255,.88) !important; box-shadow: 0 0 0 .5px rgba(255,255,255,.16), 0 18px 48px rgba(0,0,0,.5) !important; }
      .wdlg-ov { background: rgba(0,0,0,.18) !important; }
      .wdlg-title { font-size: 13px !important; line-height: 16px; font-weight: 700 !important; margin: 0 6px 10px !important; }
      .wdlg-msg { font-size: 11px !important; line-height: 14px; color: inherit !important; opacity: .85; margin: 0 6px 14px !important; }
      .wdlg-in { height: 24px; padding: 0 8px !important; border: 0 !important; border-radius: 6px !important; font-size: 13px !important; background: #fff !important; box-shadow: 0 0 0 1px rgba(0,0,0,.08) !important; }
      .wdlg-btns { ${T ? "flex-direction: column-reverse !important; gap: 6px !important;" : "gap: 8px !important; justify-content: flex-end;"} margin-top: 14px !important; }
      .wdlg-btns button { ${T ? "width: 100%; height: 28px; border-radius: 100px !important; min-width: 0 !important;" : "height: 22px; border-radius: 5px !important;"} padding: 0 8px !important; font-size: 13px !important; font-weight: 510 !important; }
      .wdlg-btns button.wdlg-ok { background: ${BLUE} !important; color: #fff !important; box-shadow: none !important; outline-offset: 2px; }
      .wdlg-btns button.wdlg-cancel { background: ${T ? "#e6e6e6" : "#fff"} !important; color: rgba(0,0,0,.85) !important; ${T ? "box-shadow: none !important;" : "box-shadow: 0 0 0 .5px rgba(0,0,0,.18), 0 .5px 1.5px rgba(0,0,0,.14) !important;"} }
      body.dark .wdlg-btns button.wdlg-cancel { background: rgba(255,255,255,.16) !important; color: #fff !important; }
      /* Notification banner: ${T ? 20 : 12}px glass, 32px app icon, 13px bold title + 13px message */
      .notif { border-radius: ${T ? 20 : 12}px !important; padding: 12px 14px 12px 10px !important; gap: 8px !important; border: 0 !important; width: min(344px, calc(100vw - 24px)) !important; box-sizing: border-box;
        background: ${GLASS} !important; -webkit-backdrop-filter: blur(30px) saturate(1.8) !important; backdrop-filter: blur(30px) saturate(1.8) !important;
        box-shadow: ${RIM}, 0 8px 48px rgba(0,0,0,.25) !important; color: #1a1a1a !important; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; }
      body.whm-on #notifications { top: 36px !important; bottom: auto !important; right: 10px !important; }
      body.dark .notif { background: ${GLASS_D} !important; color: #f2f2f2 !important; box-shadow: 0 0 0 .5px rgba(255,255,255,.16), 0 8px 48px rgba(0,0,0,.45) !important; }
      .notif .nic { width: 32px !important; height: 32px !important; padding: 0 4px; flex: 0 0 auto; }
      .notif .nic .ico-wrap, .notif .nic img, .notif .nic svg { width: 32px !important; height: 32px !important; }
      .notif .ntitle { font-size: 13px !important; line-height: 16px; font-weight: 700 !important; letter-spacing: -.02em; }
      .notif .nbody { font-size: 13px !important; line-height: 16px; opacity: 1 !important; color: inherit !important; letter-spacing: -.008em; }
      /* Fields, combo boxes, steppers: 24px, 6px radius, white with a 1px rgba(0,0,0,.08) ring; focus ring 3.5px blue at 50% */
      .win-body :is(input[type=text], input[type=search], input[type=email], input[type=password], input[type=number], input[type=url], input:not([type]), select):not([class*=pz-]):not(.cop-ta) {
        min-height: 24px; border: 0 !important; border-radius: 6px !important; background-color: #fff !important; color: rgba(0,0,0,.85) !important;
        box-shadow: 0 0 0 1px rgba(0,0,0,.08) !important; font-size: 13px; }
      .win-body :is(input[type=text], input[type=search], input[type=email], input[type=password], input[type=number], input[type=url], input:not([type]), select):focus-visible {
        outline: none !important; box-shadow: 0 0 0 1px ${BLUE}, 0 0 0 3.5px rgba(0,136,255,.5) !important; caret-color: ${BLUE}; }
      body.dark .win-body :is(input[type=text], input[type=search], input[type=email], input[type=password], input[type=number], input[type=url], input:not([type]), select) { background-color: rgba(255,255,255,.08) !important; color: #fff !important; box-shadow: 0 0 0 1px rgba(255,255,255,.12) !important; }
      /* Progress bar: 10px pill, track 10% label colour with a .5px stroke, ${BLUE} fill */
      .win-body progress { -webkit-appearance: none; appearance: none; height: 10px; border: .5px solid rgba(0,0,0,.07); border-radius: 100px; background: rgba(0,0,0,.085); overflow: hidden; }
      .win-body progress::-webkit-progress-bar { background: rgba(0,0,0,.085); border-radius: 100px; }
      .win-body progress::-webkit-progress-value { background: ${BLUE}; border-radius: 100px; }
      .win-body progress::-moz-progress-bar { background: ${BLUE}; border-radius: 100px; }
      /* Pointers (mouse and trackpad only) */
      @media (pointer: fine) {
        html, body, #screen, .desktop, .win, .taskbar { cursor: ${CUR("arrow", 2, 1, "default")} !important; }
        a, button, [role=button], .tb-btn, .desk-icon, label, summary, select, .whm-bar button, .whm-dock-end button { cursor: ${CUR("hand", 6, 1, "pointer")} !important; }
        input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]), textarea, [contenteditable=""], [contenteditable=true] { cursor: ${CUR("text", 5, 10, "text")} !important; }
        body.busy, .busy, [aria-busy=true] { cursor: ${CUR("wait", 12, 12, "progress")} !important; }
      }
      `);
    }
    if (settings.font) parts.push(`
      body, .win, .win-titlebar, .desk-ctx, .taskbar { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Segoe UI", system-ui, sans-serif; }
    `);
    return parts.join("\n");
  },
};

/* Windhawk mod "macOS look": window controls, windows, menus and controls styled from the measurements
   and colors in the "macOS UI Library" for Sketch (www.macosui.com, Version 7) that the owner supplied.
   Only values were taken (sizes, radii, colors, shadows, blur); no images or symbols are copied. Library
   values used:
     Window controls: 12px circles 8px apart (close #ed6a5f, minimize #f4bf4f, zoom #61c554), 0.5px border
       rgba(0,0,0,.2). Title: 13px, #4d4d4d, centered. Title bar rgba(252,252,252,.8) with 30px blur.
     Window: 10px radius; shadows 0 0 3px rgba(0,0,0,.25) and 0 8px 40px rgba(0,0,0,.25).
     Menu: 6px radius; rgba(246,246,246,.75) with 25px blur; shadows 0 0 2px rgba(0,0,0,.5) and 0 8px 40px
       rgba(0,0,0,.25); 22px rows, 13px text; separator #c6c6c6 at 50%; selection #007aff.
     Primary push button: #007aff, 5px radius, top shading rgba(255,255,255,.17) -> 0, shadow 0 .5px .5px
       rgba(0,0,0,.1), white 13px label.
     Switch: on track #007aff, off track rgba(0,0,0,.04) with inset 0 1px 2px rgba(0,0,0,.1); white knob
       with 0.5px rgba(0,0,0,.08) border. Checkbox / radio tint #007aff. Focus ring #007aff at 50%. */
window.Windhawk && Windhawk.registerMod({
  id: "macos-look",
  name: "macOS look",
  author: "w12-community",
  version: "1.1.0",
  updated: "2026-12-03",
  category: "Windows",
  description: "Traffic-light window buttons, macOS windows, menus and controls, measured from the macOS UI Library.",
  installs: 96100,
  rating: 4.8,
  readme: `## macOS look

Gives Windows 12 the look of macOS. Choose the **Style**: **macOS 27** uses the measurements from Apple's own macOS 27 design kit (Liquid Glass: bigger 14 px traffic lights, 16 px window corners, rounder frosted menus, the newer blue), and **Classic** uses the macOS UI Library for Sketch (Big Sur).

- **Traffic-light window buttons**: red, yellow and green circles on the left of every title bar (close, minimize, zoom). Their symbols appear when you point at them (always shown on touch screens, where each button also has a larger tap area).
- **macOS windows**: rounded 10 px corners, the soft two-layer macOS shadow, a frosted title bar and a centered title.
- **macOS menus**: right-click menus become compact frosted macOS menus with blue highlighted items.
- **Controls**: blue switches, checkboxes, radio buttons and focus rings, and main buttons in the macOS blue style.
- **System font**: the Mac system font where the device has it.

Each part has its own switch in Settings. Dark theme uses matching dark colors.

Tip: this mod's **Main buttons** setting and the separate **macOS buttons** mod both restyle main buttons. Use one or the other.

### Credits
Measurements and colors from Apple's macOS 27 design kit for Figma and the macOS UI Library for Sketch (www.macosui.com). No images from either are included.`,
  changelog: [{ version: "1.1.0", date: "2026-12-03", notes: "macOS 27 style from Apple's design kit (now the default); the Big Sur look is the Classic style." }, { version: "1.0.0", date: "2026-12-03", notes: "First release." }],
  settings: [
    { key: "style", label: "Style", type: "select", default: "tahoe", options: [{ value: "tahoe", label: "macOS 27 (Liquid Glass)" }, { value: "classic", label: "Classic (Big Sur)" }], description: "macOS 27 uses Apple's current design kit; Classic uses the macOS UI Library." },
    { key: "traffic", label: "Traffic-light window buttons", type: "boolean", default: true },
    { key: "windows", label: "macOS windows and title bars", type: "boolean", default: true },
    { key: "menus", label: "macOS menus", type: "boolean", default: true },
    { key: "controls", label: "Blue switches, checkboxes and focus rings", type: "boolean", default: true },
    { key: "buttons", label: "Main buttons in macOS blue", type: "boolean", default: true, description: "Turn off if you use the macOS buttons mod." },
    { key: "font", label: "Mac system font", type: "boolean", default: false, description: "Uses the Mac font on Apple devices; other devices keep a similar system font." },
  ],
  apply(settings, ctx) {
    ctx.css(window.WhMacLook.css(settings));
  },
});

/* Mac dock + menu bar for the Apple theme kits. While a kit's theme is current, the Windows 12 taskbar is
   restyled into a frosted, centered dock (app icons on Mac-style rounded-square tiles, a dot under running
   apps, magnify on hover with a mouse) and a Mac menu bar runs across the top: the Windows 12 logo (opens
   Start), the active app's name, app menus, and Wi-Fi, battery, search and the clock on the right — each
   opens the matching Windows 12 panel. Maximized windows sit between the bar and the dock. The icons are
   the sim's own app icons on Mac-style tiles, except File Explorer and Calculator, which use the Finder and
   Calculator icons the owner supplied (assets/mac/). */
window.WhMacShell = window.WhMacShell || (function () {
  const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IC = {
    wifi: '<svg viewBox="0 0 20 16" width="17" height="14" fill="currentColor"><path d="M10 13.6a1.6 1.6 0 1 0 0 .01zM5.6 9.9l1.4 1.4a4.3 4.3 0 0 1 6 0l1.4-1.4a6.3 6.3 0 0 0-8.8 0zM2.7 7l1.4 1.4a8.4 8.4 0 0 1 11.8 0L17.3 7A10.4 10.4 0 0 0 2.7 7z"/></svg>',
    search: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6.8" cy="6.8" r="4.8"/><path d="M10.4 10.4 14 14"/></svg>',
    cc: '<svg viewBox="0 0 18 16" width="16" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1.5" width="16" height="5.5" rx="2.75"/><circle cx="13.9" cy="4.25" r="1.6" fill="currentColor" stroke="none"/><rect x="1" y="9" width="16" height="5.5" rx="2.75"/><circle cx="4.1" cy="11.75" r="1.6" fill="currentColor" stroke="none"/></svg>',
  };
  function batteryHtml() {
    let b = null; try { b = window.WM && WM.battery ? WM.battery() : null; } catch (e) {}
    if (!b) return "";
    const pct = Math.round((b.level || 0) * 100);
    return `<span class="whm-batt" title="Battery ${pct}%${b.charging ? ", charging" : ""}">${pct}%<span class="whm-batt-i"><i style="width:${Math.max(6, pct)}%"></i></span></span>`;
  }
  function clockText() {
    const d = window.State && State.now ? State.now() : new Date();
    const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).replace(",", "");
    const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return day + " " + t;
  }
  function activeWin() {
    const wins = [...document.querySelectorAll(".win")].filter((w) => w.style.display !== "none" && w.offsetParent !== null);
    if (!wins.length) return null;
    return wins.reduce((a, w) => ((+getComputedStyle(w).zIndex || 0) >= (+getComputedStyle(a).zIndex || 0) ? w : a));
  }
  const winTitle = (w) => { const t = w && w.querySelector(".win-titlebar .t-text"); return t ? t.textContent.trim() : ""; };
  const press = (sel) => { const e = document.querySelector(sel); if (e) e.click(); };
  // macOS Tahoe app icons from the owner's Figma dock (assets/mac/tahoe/), shown in the dock for the
  // matching Windows 12 apps; Calculator is the icon the owner supplied (assets/mac/).
  const TH = (n) => "assets/mac/tahoe/" + n + ".png";
  const MAC_ICONS = {
    fileexplorer: TH("finder"), files: TH("finder"), browser: TH("safari"), edge: TH("safari"), messenger: TH("messages"),
    outlook: TH("mail"), mail: TH("mail"), gmail: TH("mail"), maps: TH("maps"), photos: TH("photos"), camera: TH("facetime"),
    phonelink: TH("iphonemirroring"), calendar: TH("calendar"), onenote: TH("notes"), notepad: TH("notes"), stickynotes: TH("notes"),
    moviestv: TH("appletv"), mediaplayer: TH("quicktime"), itunes: TH("music"), soundrec: TH("voicememos"), recorder: TH("voicememos"), powerpoint: TH("keynote"), word: TH("pages"),
    excel: TH("numbers"), store: TH("appstore"), "store__": TH("appstore"), xbox: TH("games"), gamebar: TH("games"),
    copilot: TH("siri"), settings: TH("settings"), recyclebin: TH("trash"), family: TH("contacts"), calculator: "assets/mac/calculator.png",
    vscode: TH("vscode"), terminal: TH("terminal"), powershell: TH("terminal"),
  };
  function css(o) {
    const MB = o.bar, M = o.style === "tahoe", SW = 190;
    return `
      body.whm-on .taskbar { background: transparent !important; box-shadow: none !important; border: 0 !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }
      body.whm-on .taskbar :is(.tb-widgets, .tb-search, .tb-copilot, .tb-tray, .ap-showdesktop) { display: none !important; }
      body.whm-on .taskbar .tb-apps > .tb-btn.wx-tv-btn { display: none !important; }
      body.whm-on .taskbar .tb-dock {
        position: absolute !important; left: 50% !important; bottom: 8px !important; transform: translateX(-50%) !important; right: auto !important; top: auto !important;
        height: auto !important; padding: 6px 8px !important; border-radius: ${M ? 26 : 18}px !important;
        background: ${M ? "rgba(255,255,255,.28)" : "rgba(246,246,246,.42)"} !important;
        -webkit-backdrop-filter: blur(${M ? 28 : 22}px) saturate(1.8) !important; backdrop-filter: blur(${M ? 28 : 22}px) saturate(1.8) !important;
        box-shadow: inset 0 0 0 .5px rgba(255,255,255,${M ? ".55" : ".35"}), 0 0 0 .5px rgba(0,0,0,.18), 0 10px 30px rgba(0,0,0,.25) !important; border: 0 !important;
      }
      body.whm-on .taskbar .tb-apps { gap: 6px !important; align-items: flex-end; }
      body.whm-on .taskbar .tb-apps > .tb-btn { width: 52px !important; height: 56px !important; padding: 0 !important; background: none !important; border-radius: 0 !important; box-shadow: none !important; position: relative; overflow: visible !important;
        transition: transform .16s cubic-bezier(.2,.8,.3,1.2); transform-origin: 50% 100%; }
      body.whm-on .taskbar .tb-apps > .tb-btn::before { display: none !important; }
      /* each icon sits on a Mac-style rounded-square tile */
      body.whm-on .taskbar .tb-apps > .tb-btn > .ico-wrap, body.whm-on .taskbar .tb-apps > .tb-btn > svg, body.whm-on .taskbar .tb-apps > .tb-btn > img {
        width: 48px !important; height: 48px !important; box-sizing: border-box; padding: 7px; border-radius: 23%;
        background: ${M ? "linear-gradient(160deg, rgba(255,255,255,.95), rgba(236,240,248,.9))" : "linear-gradient(#ffffff, #eceef2)"};
        box-shadow: ${M ? "inset 0 0 0 .5px rgba(255,255,255,.9), inset 0 -1px 1px rgba(0,0,0,.06), 0 1.5px 3px rgba(0,0,0,.22)" : "0 0 0 .5px rgba(0,0,0,.12), 0 1.5px 3px rgba(0,0,0,.25)"} !important;
        display: inline-flex !important; align-items: center; justify-content: center; }
      body.whm-on .taskbar .tb-apps > .tb-btn .ico-wrap > .ico-img, body.whm-on .taskbar .tb-apps > .tb-btn .ico-wrap > .ico-fallback { width: 34px !important; height: 34px !important; }
      ${Object.entries(MAC_ICONS).map(([id, url]) => `body.whm-on .taskbar .tb-apps > .tb-btn:is([data-app="${id}"], [data-open="${id}"]) > .ico-wrap { background: url("${url}") center / ${/calculator/.test(url) ? 116 : 100}% no-repeat !important; box-shadow: none !important; padding: 0 !important; }
      body.whm-on .taskbar .tb-apps > .tb-btn:is([data-app="${id}"], [data-open="${id}"]) > .ico-wrap > * { visibility: hidden !important; }`).join("\n")}
      /* the same Mac icons everywhere else too (Start, desktop, windows, search); Siri stands in for Copilot */
      ${Object.entries(MAC_ICONS).map(([id, url]) => `body.whm-on img.ico-img[src^="assets/${id.toLowerCase()}.png"] { content: url("${url}"); border-radius: 0; display: block !important; }
      body.whm-on img.ico-img[src^="assets/${id.toLowerCase()}.png"] + .ico-fallback { display: none !important; }`).join("\n")}
      body.whm-on img[src^="assets/copilot.png"] { content: url("${TH("siri")}"); }
      body.whm-on .cop-logo { background: url("${TH("siri")}") center / cover no-repeat !important; border-radius: 50% !important; box-shadow: none !important; }
      body.whm-on .cop-logo > * { display: none !important; }
      .whm-siri img { width: 17px; height: 17px; display: block; border-radius: 50%; }
      /* the Mac default user picture (when no picture of your own is set) */
      body.whm-on img.ico-img[src^="assets/user.png"] { content: url("assets/mac/user.png"); border-radius: 50%; }

      /* ---------- Finder: File Explorer in the Mac look ---------- */
      body.whm-on .fx12 { --fx-bg: #fff; --fx-card: #fff; --fx-line: rgba(0,0,0,.08); --fx-text: rgba(0,0,0,.85); --fx-sub: rgba(0,0,0,.5); --fx-hover: rgba(0,0,0,.05);
        --fx-sel: ${M ? "#0088ff" : "#0064e1"}; --fx-sel-b: transparent; font: 13px/1.25 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; }
      body.dark.whm-on .fx12 { --fx-bg: #1e1e1e; --fx-card: #1e1e1e; --fx-line: rgba(255,255,255,.08); --fx-text: rgba(255,255,255,.88); --fx-sub: rgba(255,255,255,.5); --fx-hover: rgba(255,255,255,.06); }
      body.whm-on .fx12-tabs:not(:has(.fx12-tab + .fx12-tab)) { display: none !important; }
      /* one window: the sidebar runs the full height with the traffic lights in it; title, toolbar icons and search share one row */
      body.whm-on .win:has(.fx12) > .win-titlebar { position: absolute !important; top: 0; left: 0; width: ${SW}px; height: 52px !important; min-height: 0 !important; z-index: 6;
        background: transparent !important; border: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; padding: 0 !important; ${M ? "margin: 8px 0 0 8px;" : ""} }
      body.whm-on .win:has(.fx12) > .win-titlebar .title { visibility: hidden; }
      body.whm-on .win:has(.fx12) > .win-body { border-radius: inherit; }
      body.whm-on .fx12 { display: grid !important; position: relative; grid-template-columns: ${SW + (M ? 8 : 0)}px minmax(0, 1fr) auto; grid-template-rows: auto 52px minmax(0, 1fr) auto;
        grid-template-areas: "side tabs tabs" "side nav tools" "side content content" "side status status"; }
      body.whm-on .fx12-main, body.whm-on .fx12-pane { display: contents !important; }
      body.whm-on .fx12-tabs { grid-area: tabs; }
      body.whm-on .fx12-nav { grid-area: nav; }
      body.whm-on .fx12-tools { grid-area: tools; height: 52px; box-sizing: border-box; align-self: stretch; padding: 0 8px !important; gap: 0 !important; border-bottom: .5px solid var(--fx-line); background: var(--fx-card); }
      body.whm-on .fx-content { grid-area: content; min-height: 0; }
      body.whm-on .fx12-status { grid-area: status; }
      body.whm-on .fx12-ib[data-a=up], body.whm-on .fx12-ib[data-a=refresh] { display: none !important; }
      body.whm-on .fx12-tools .fx12-tb { font-size: 0 !important; gap: 0 !important; padding: 0 7px !important; height: 30px; }
      body.whm-on .fx12-tools .fx12-tb svg { width: 17px !important; height: 17px !important; }
      body.whm-on .fx12-tools :is(.fx-caret, .fx12-div, .fx-grow) { display: none !important; }
      body.whm-on .fx12-search { width: min(190px, 28%); }
      body.whm-on .fx12-nav { height: 52px; box-sizing: border-box; padding: 0 12px; gap: 2px; border-bottom: .5px solid var(--fx-line); background: var(--fx-card); }
      body.whm-on .fx12-ib { width: 28px; height: 28px; border-radius: 6px; color: rgba(0,0,0,.5); }
      body.dark.whm-on .fx12-ib { color: rgba(255,255,255,.55); }
      body.whm-on .fx12-addr { background: none !important; padding: 0 6px; }
      body.whm-on .fx12-addr-ic, body.whm-on .fx12-addr .fx12-sep, body.whm-on .fx12-addr .fx12-crumb:has(~ .fx12-crumb) { display: none !important; }
      body.whm-on .fx12-addr .fx12-crumb { font-size: 15px; font-weight: 700; padding: 2px 4px; }
      body.whm-on .fx12-search input { height: 28px; border-radius: 8px; border: 0; background: rgba(0,0,0,.05); box-shadow: none; font-size: 13px; }
      body.dark.whm-on .fx12-search input { background: rgba(255,255,255,.08); }
      body.whm-on .fx12-search input:focus { box-shadow: 0 0 0 3.5px rgba(0,136,255,.45); }
      body.whm-on .fx12-main { padding: 0; gap: 0; }
      body.whm-on .fx12-side { grid-area: side; width: auto !important; display: flex; flex-direction: column; gap: 1px !important; padding: 52px 10px 10px !important; overflow: auto;
        ${M ? "margin: 8px 0 8px 8px; border-radius: 18px; background: rgba(236,236,240,.72); -webkit-backdrop-filter: blur(30px) saturate(1.6); backdrop-filter: blur(30px) saturate(1.6); box-shadow: 0 0 0 .5px rgba(0,0,0,.1), 0 2px 10px rgba(0,0,0,.08);" : "background: rgba(236,236,238,.9); border-right: .5px solid var(--fx-line);"} }
      body.dark.whm-on .fx12-side { background: ${M ? "rgba(58,58,62,.72)" : "rgba(44,44,46,.9)"}; }
      body.whm-on .fx12-card { display: contents !important; }
      body.whm-on .fx12-card-h { padding: 4px 10px 3px; margin-top: 12px; font-size: 11px; font-weight: 700; color: var(--fx-sub); }
      body.whm-on .fx12-card-h[data-mh=fav] { order: 0; margin-top: 0; }
      body.whm-on .fx12-card-h[data-mh=icloud] { order: 20; }
      body.whm-on .fx12-card-h[data-mh=tags] { order: 40; }
      body.whm-on .fx12-si { order: 9; }
      body.whm-on .fx12-si[data-mk=recents] { order: 1; } body.whm-on .fx12-si[data-mk=photos] { order: 2; }
      body.whm-on .fx12-si[data-mk=desktop] { order: 3; } body.whm-on .fx12-si[data-mk=documents] { order: 4; } body.whm-on .fx12-si[data-mk=downloads] { order: 5; }
      body.whm-on .fx12-si[data-mk=pictures] { order: 6; } body.whm-on .fx12-si[data-mk=movies] { order: 7; } body.whm-on .fx12-si[data-mk=music] { order: 8; }
      body.whm-on .fx12-si[data-mk=icloud] { order: 21; }
      body.whm-on .fx12-si[data-mk=hd] { order: 30; margin-top: 30px; position: relative; overflow: visible; }
      body.whm-on .fx12-si[data-mk=trash] { order: 31; }
      body.whm-on .fx12-si[data-mk=tag] { order: 41; }
      body.whm-on .whm-orig { display: none !important; }
      body.whm-on .whm-sf { display: inline-flex; width: 18px; height: 18px; flex: none; align-items: center; justify-content: center; color: ${M ? "#0088ff" : "#007aff"}; }
      body.whm-on .whm-sf svg { width: 17px !important; height: 17px !important; }
      body.whm-on [data-mac] { font-size: 0 !important; }
      body.whm-on [data-mac]::after { content: attr(data-mac); font-size: 13px; }
      body.whm-on .fx12-card-h [data-mac]::after { font-size: 11px; }
      body.whm-on .fx12-row-h [data-mac]::after { font-size: 11px; }
      /* blue Mac folders */
      body.whm-on img.fx12-img[src^="assets/"][src*="folder"] { content: url("${TH("folder")}"); }
      body.whm-on .fx12-card-h b { font-weight: 700; }
      body.whm-on .fx12-card-h img, body.whm-on .fx12-card-h svg { display: none !important; }
      body.whm-on .fx12-si { padding: 4px 10px; gap: 7px; min-height: 26px; box-sizing: border-box; border-radius: 6px; font-size: 13px; }
      body.whm-on .fx12-si img, body.whm-on .fx12-si svg { width: 16px !important; height: 16px !important; }
      body.whm-on .fx12-si.on { background: rgba(0,0,0,.09); }
      body.dark.whm-on .fx12-si.on { background: rgba(255,255,255,.12); }
      body.whm-on .fx12-si.on::before { display: none; }
      body.whm-on .fx12-si[data-mk=hd]::before { content: "Locations"; display: block !important; position: absolute; left: 10px; top: -22px; width: auto; height: auto; background: none; border-radius: 0; transform: none; font-size: 11px; font-weight: 700; color: var(--fx-sub); }
      body.whm-on .fx12-pane { border-radius: 0; box-shadow: none; }
      body.whm-on .fx12-tools { padding: 4px 10px; border-bottom: .5px solid var(--fx-line); }
      body.whm-on .fx12-tb { height: 28px; padding: 0 8px; font-size: 12px; color: var(--fx-sub); }
      body.whm-on .fx12-tb svg { color: currentColor; }
      body.whm-on .fx12-body { padding: 0 0 8px; }
      body.whm-on .fx12-status { text-align: center; font-size: 11px; padding: 4px 12px; border-top: .5px solid var(--fx-line); }
      /* list view: Finder columns, zebra rows, blue selection */
      body.whm-on .fx12-row { border: 0; border-radius: 0; padding: 0 12px; min-height: 24px; font-size: 13px; gap: 8px; grid-template-columns: 20px minmax(0,1fr) 170px 130px 80px; }
      body.whm-on .fx12-row-ic { width: 18px; height: 18px; } body.whm-on .fx12-row-ic img, body.whm-on .fx12-row-ic svg { width: 18px !important; height: 18px !important; }
      body.whm-on .fx12-row-h { position: sticky; top: 0; z-index: 2; background: var(--fx-card); font-size: 11px; font-weight: 500; color: var(--fx-sub); min-height: 26px; margin: 0; border-bottom: .5px solid var(--fx-line); }
      body.whm-on .fx12-row-h > span + span { border-left: .5px solid var(--fx-line); padding-left: 8px; }
      body.whm-on .fx12-row:not(.fx12-row-h):nth-child(even) { background: ${M ? "rgba(0,0,0,.03)" : "#f4f5f5"}; }
      body.dark.whm-on .fx12-row:not(.fx12-row-h):nth-child(even) { background: rgba(255,255,255,.04); }
      body.whm-on .fx12-row:hover:not(.fx12-row-h) { background: var(--fx-hover); }
      body.whm-on .fx12-row.sel, body.whm-on .fx12-row.sel:hover { background: var(--fx-sel) !important; color: #fff; border-radius: 5px; margin: 0 6px; padding: 0 6px; }
      body.whm-on .fx12-row.sel .fx12-row-d, body.whm-on .fx12-row.sel .fx12-row-t, body.whm-on .fx12-row.sel .fx12-row-s { color: rgba(255,255,255,.85); }
      body.whm-on .fx12-row-d, body.whm-on .fx12-row-t, body.whm-on .fx12-row-s { color: var(--fx-sub); }
      /* icon view: grey rounded box behind the icon, blue pill behind the name */
      body.whm-on .fx12-item { border: 0 !important; background: none !important; border-radius: 6px; }
      body.whm-on .fx12-item.sel .fx12-item-ic { background: rgba(0,0,0,.1); border-radius: 6px; }
      body.whm-on .fx12-item.sel .fx12-item-n { background: var(--fx-sel); color: #fff; border-radius: 4px; padding: 0 4px; }
      body.whm-on .fx12-sec-h { font-size: 13px; font-weight: 700; margin: 12px 12px 8px; }
      /* Finder menus */
      body.whm-on .fx12-pop { border-radius: ${M ? 12 : 6}px !important; padding: 5px !important; border: 0 !important; min-width: 230px;
        background: ${M ? "rgba(236,236,236,.78)" : "rgba(246,246,246,.86)"} !important; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8);
        box-shadow: 0 0 0 .5px rgba(0,0,0,.15), 0 8px 40px rgba(0,0,0,.25) !important; color: rgba(0,0,0,.85) !important; font: 13px/1.2 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; }
      body.dark.whm-on .fx12-pop { background: rgba(40,40,42,.82) !important; color: #fff !important; }
      body.whm-on .fx12-pop button { min-height: ${M ? 24 : 22}px; padding: 2px 10px !important; border-radius: ${M ? 6 : 4}px !important; font-size: 13px !important; }
      body.whm-on .fx12-pop button:hover:not(:disabled), body.whm-on .fx12-pop button.open { background: ${M ? "#0088ff" : "#007aff"} !important; color: #fff !important; }
      body.whm-on .fx12-pop button:hover svg { color: #fff !important; }
      body.whm-on .fx12-pop .fx-pop-ic { display: none !important; }
      body.whm-on .fx12-pop .fx-pop-t[data-mac]::after { font-size: 13px; }
      body.whm-on .fx12-pop button > [data-mac]:not(.fx-pop-t)::after { font-size: 13px; opacity: .55; }
      body.whm-on .fx12-pop-sep { height: 1px !important; margin: 5px 10px !important; background: rgba(0,0,0,.12) !important; }

      /* ---------- App Store: the Microsoft Store in the Mac App Store layout ---------- */
      body.whm-on .win:has(.mss) > .win-titlebar { position: absolute !important; top: 0; left: 0; width: 210px; height: 52px !important; min-height: 0 !important; z-index: 6;
        background: transparent !important; border: 0 !important; box-shadow: none !important; -webkit-backdrop-filter: none !important; backdrop-filter: none !important; padding: 0 !important; }
      body.whm-on .win:has(.mss) > .win-titlebar .title { visibility: hidden; }
      body.whm-on .mss-main, body.whm-on .mss-page { background: var(--mss-layer) !important; }
      body.whm-on .mss { --mss-bg: #fff !important; --mss-layer: #fff !important; --mss-card: #fff !important; --mss-card-h: #fafafa !important; --mss-accent: ${M ? "#0088ff" : "#007aff"}; --mss-accent-h: ${M ? "#2a98ff" : "#1a87ff"};
        --mss-shadow: none; --mss-shadow-h: none; --mss-stroke: rgba(0,0,0,.08);
        display: grid !important; grid-template-columns: 210px minmax(0, 1fr); grid-template-rows: 52px auto minmax(0, 1fr) auto;
        grid-template-areas: "lights head" "search main" "rail main" "avatar main"; position: relative;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; }
      body.dark.whm-on .mss { --mss-bg: #1e1e1e !important; --mss-layer: #1e1e1e !important; --mss-card: #2a2a2c !important; --mss-card-h: #303032 !important; --mss-stroke: rgba(255,255,255,.08); }
      body.whm-on .mss::before { content: ""; grid-area: 1 / 1 / 5 / 2; background: ${M ? "rgba(236,236,240,.8)" : "rgba(236,236,238,.92)"}; border-right: .5px solid var(--mss-stroke);
        ${M ? "margin: 8px 0 8px 8px; border-radius: 18px; border-right: 0; box-shadow: 0 0 0 .5px rgba(0,0,0,.1), 0 2px 10px rgba(0,0,0,.08);" : ""} }
      body.dark.whm-on .mss::before { background: ${M ? "rgba(58,58,62,.75)" : "rgba(44,44,46,.92)"}; }
      body.whm-on .mss-top, body.whm-on .mss-shell { display: contents !important; }
      body.whm-on .mss-back { grid-area: head; justify-self: start; align-self: center; margin-left: 10px; z-index: 1; }
      body.whm-on .mss-brand { grid-area: head; justify-self: center; align-self: center; font-size: 13px; font-weight: 700; z-index: 1; }
      body.whm-on .mss-brand .ico-wrap { display: none !important; }
      body.whm-on .mss-search { grid-area: search; margin: 0 ${M ? 18 : 12}px 10px ${M ? 22 : 12}px; height: 28px; width: auto !important; max-width: none !important; border-radius: 8px !important; border: 0 !important;
        background: rgba(0,0,0,.06) !important; box-shadow: none !important; z-index: 1; font-size: 13px; }
      body.dark.whm-on .mss-search { background: rgba(255,255,255,.1) !important; }
      body.whm-on .mss-search input { font-size: 13px !important; }
      body.whm-on .mss-rail { grid-area: rail; width: auto !important; align-items: stretch !important; padding: 0 ${M ? 18 : 10}px 0 ${M ? 18 : 10}px !important; gap: 1px !important; z-index: 1; overflow-y: auto; }
      body.whm-on .mss-nav { width: auto !important; min-height: 32px !important; flex-direction: row !important; justify-content: flex-start !important; gap: 8px !important; padding: 0 10px !important; border-radius: 7px !important; box-shadow: none !important; }
      body.whm-on .mss-nav span { font-size: 13px !important; color: var(--mss-text) !important; font-weight: 400 !important; text-align: left; }
      body.whm-on .mss-nav span[data-mac] { font-size: 0 !important; }
      body.whm-on .mss-nav svg { width: 17px !important; height: 17px !important; color: var(--mss-accent) !important; flex: none; }
      body.whm-on .mss-nav.on { background: rgba(0,0,0,.09) !important; } body.dark.whm-on .mss-nav.on { background: rgba(255,255,255,.12) !important; }
      body.whm-on .mss-nav.on::before { display: none !important; }
      body.whm-on .mss-nav:hover:not(.on) { background: rgba(0,0,0,.045) !important; }
      body.whm-on .mss-rail-gap { flex: 1; }
      body.whm-on .mss-avatar { grid-area: avatar; justify-self: stretch; display: flex !important; align-items: center; gap: 9px; width: auto !important; height: auto !important; margin: 8px ${M ? 18 : 10}px ${M ? 18 : 12}px; padding: 6px 8px !important;
        border: 0 !important; border-radius: 8px !important; background: none !important; z-index: 1; text-align: left; color: var(--mss-text); font: inherit; }
      body.whm-on .mss-avatar:hover { background: rgba(0,0,0,.05) !important; }
      body.whm-on .mss-avatar > :first-child { width: 28px !important; height: 28px !important; flex: none; }
      body.whm-on .mss-avatar .whm-acct { display: flex; flex-direction: column; line-height: 1.2; min-width: 0; }
      body.whm-on .mss-avatar .whm-acct b { font-size: 12px; font-weight: 600; }
      body.whm-on .mss-avatar .whm-acct span { font-size: 11px; color: var(--mss-dim); }
      .whm-acct { display: none; } body.whm-on .whm-acct { display: flex; }
      body.whm-on .mss-main { grid-area: main; grid-row: 2 / 5; border: 0 !important; border-radius: 0 !important; border-top: .5px solid var(--mss-stroke) !important; }
      body.whm-on .mss-page { padding: 18px 34px 36px; }
      /* cards: flat, hairline separators; buttons: grey pills with blue caps text (GET / price / OPEN) */
      body.whm-on .mss-card { box-shadow: none !important; border: 0 !important; border-radius: 12px !important; background: transparent !important; }
      body.whm-on .mss-card:hover { background: rgba(0,0,0,.04) !important; transform: none !important; }
      body.whm-on .mss-promo, body.whm-on .mss-hero, body.whm-on .mss-slide { border-radius: 14px !important; }
      body.whm-on .mss-btn { height: 28px !important; min-width: 64px !important; padding: 0 14px !important; border-radius: 100px !important; border: 0 !important; font-size: 12px !important; font-weight: 700 !important; letter-spacing: .02em; text-transform: uppercase; }
      body.whm-on .mss-btn-primary, body.whm-on .mss-btn-sub, body.whm-on .mss-btn-light { background: ${M ? "rgba(0,0,0,.06)" : "#ececf1"} !important; color: var(--mss-accent) !important; }
      body.dark.whm-on .mss-btn-primary, body.dark.whm-on .mss-btn-sub, body.dark.whm-on .mss-btn-light { background: rgba(255,255,255,.12) !important; }
      body.whm-on .mss-btn-primary:hover:not(:disabled), body.whm-on .mss-btn-sub:hover, body.whm-on .mss-btn-light:hover { background: ${M ? "rgba(0,0,0,.1)" : "#e2e2e8"} !important; }
      body.whm-on .mss-act-big .mss-btn { min-width: 90px !important; height: 30px !important; }
      body.whm-on .mss-btn-danger { background: rgba(255,59,48,.12) !important; color: #ff3b30 !important; }
      body.whm-on .mss-card-price { color: var(--mss-accent); font-weight: 700; text-transform: uppercase; font-size: 11px; }
      body.whm-on :is(.mss-sec, .mss-row-h) h2, body.whm-on .mss-row-h { font-weight: 700; }
      body.whm-on .mss-see { color: var(--mss-accent) !important; }

      /* ---------- Launchpad ---------- */
      .whm-lp { position: fixed; inset: 0; z-index: 9350; display: flex; flex-direction: column; align-items: center; color: #fff;
        background: rgba(20,20,30,.18); -webkit-backdrop-filter: blur(40px) saturate(1.5) brightness(.95); backdrop-filter: blur(40px) saturate(1.5) brightness(.95);
        font: 13px/1.2 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; animation: whmLpIn .22s cubic-bezier(.2,.8,.2,1); -webkit-user-select: none; user-select: none; }
      .whm-lp.whm-lp-out { animation: whmLpOut .16s ease forwards; }
      @keyframes whmLpIn { from { opacity: 0; transform: scale(1.08); } to { opacity: 1; transform: none; } }
      @keyframes whmLpOut { to { opacity: 0; transform: scale(1.06); } }
      .whm-lp-search { margin-top: ${MB + 22}px; width: min(240px, 70vw); height: 26px; box-sizing: border-box; padding: 0 10px 0 28px; border-radius: 7px; border: .5px solid rgba(255,255,255,.3);
        background: rgba(255,255,255,.16) url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 16 16' fill='none' stroke='white' stroke-opacity='.8' stroke-width='1.8' stroke-linecap='round'><circle cx='6.8' cy='6.8' r='4.8'/><path d='M10.4 10.4 14 14'/></svg>") 9px 50% no-repeat;
        color: #fff; font: inherit; outline: none; text-align: center; }
      .whm-lp-search:focus { text-align: left; box-shadow: 0 0 0 3px rgba(0,136,255,.5); }
      .whm-lp-search::placeholder { color: rgba(255,255,255,.65); }
      .whm-lp-pages { flex: 1; width: 100%; overflow: hidden; position: relative; touch-action: pan-y; }
      .whm-lp-track { display: flex; height: 100%; transition: transform .35s cubic-bezier(.2,.8,.2,1); }
      .whm-lp-page { flex: 0 0 100%; box-sizing: border-box; display: grid; grid-template-columns: repeat(var(--cols), 1fr); grid-auto-rows: var(--rowh); align-content: center;
        padding: 10px max(4vw, calc((100% - 1100px) / 2)) 0; }
      .whm-lp-app { all: unset; display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 8px; cursor: default; touch-action: manipulation; padding-top: 6px; }
      .whm-lp-app .ico-wrap { width: var(--ic) !important; height: var(--ic) !important; box-shadow: none !important; transition: transform .12s; }
      .whm-lp-app .ico-wrap > * { width: var(--ic) !important; height: var(--ic) !important; border-radius: 22%; }
      .whm-lp-app:active .ico-wrap { transform: scale(.92); filter: brightness(.8); }
      .whm-lp-app:focus-visible .ico-wrap { outline: 3px solid rgba(255,255,255,.7); outline-offset: 3px; border-radius: 22%; }
      .whm-lp-app span.whm-lp-n { max-width: calc(var(--ic) + 40px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; text-shadow: 0 1px 3px rgba(0,0,0,.45); }
      .whm-lp-dots { display: flex; gap: 9px; justify-content: center; padding: 10px 0 ${MB + 92}px; }
      .whm-lp-dots button { all: unset; width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,.4); cursor: default; }
      .whm-lp-dots button.on { background: #fff; }
      .whm-lp-none { grid-column: 1 / -1; text-align: center; opacity: .8; font-size: 15px; }
      /* Start = Apps (Launchpad) */
      body.whm-on .taskbar .tb-apps > .tb-btn.start > .ico-wrap { background: url("${TH("apps")}") center / 100% no-repeat !important; box-shadow: none !important; padding: 0 !important; }
      body.whm-on .taskbar .tb-apps > .tb-btn.start > .ico-wrap > * { visibility: hidden !important; }
      /* separator, Downloads folder and Trash at the end of the dock, as in the Figma dock */
      .whm-dock-end { display: flex; align-items: flex-end; gap: 6px; margin-left: 6px; }
      .whm-dock-sep { align-self: center; width: 1px; height: 44px; margin: 0 5px; border-radius: 1px; background: ${M ? "rgba(0,0,0,.22)" : "rgba(0,0,0,.2)"}; }
      body.dark .whm-dock-sep { background: rgba(255,255,255,.3); }
      .whm-dock-end button { all: unset; width: 52px; height: 56px; display: flex; align-items: flex-start; justify-content: center; cursor: default; touch-action: manipulation;
        transition: transform .16s cubic-bezier(.2,.8,.3,1.2); transform-origin: 50% 100%; }
      .whm-dock-end button img { width: 48px; height: 48px; display: block; -webkit-user-drag: none; pointer-events: none; }
      .whm-dock-end button:focus-visible { outline: 2px solid ${M ? "#0088ff" : "#007aff"}; outline-offset: 2px; border-radius: 12px; }
      @media (hover: hover) and (pointer: fine) { .whm-dock-end button:hover { transform: scale(1.28) translateY(-6px); } }
      .whm-dock-end button:active { filter: brightness(.82); }
      body.whm-on .taskbar .tb-dock { display: flex !important; align-items: flex-end !important; }
      body.whm-on .taskbar .tb-apps > .tb-btn[data-app]::after { content: ""; position: absolute; left: 50%; bottom: -5px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; background: rgba(0,0,0,.55); }
      body.dark.whm-on .taskbar .tb-apps > .tb-btn[data-app]::after { background: rgba(255,255,255,.8); }
      @media (hover: hover) and (pointer: fine) { body.whm-on .taskbar .tb-apps > .tb-btn:hover { transform: scale(1.28) translateY(-6px); } }
      body.whm-on .taskbar .tb-apps > .tb-btn:active { filter: brightness(.82); }
      /* maximized windows: between the menu bar and the dock */
      body.whm-on .win.maximized { top: ${MB}px !important; height: calc(100% - ${MB}px - 84px) !important; }
      body.whm-on .start-menu, body.whm-on .search-panel { bottom: 92px !important; }
      /* menu bar */
      .whm-bar { position: fixed; z-index: 9400; left: 0; right: 0; top: 0; height: ${MB}px; display: flex; align-items: center; gap: 2px; padding: 0 10px;
        font: 13px/1 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif; color: #000; -webkit-user-select: none; user-select: none;
        background: ${M ? "rgba(255,255,255,.32)" : "rgba(246,246,246,.62)"}; -webkit-backdrop-filter: blur(30px) saturate(1.8); backdrop-filter: blur(30px) saturate(1.8);
        box-shadow: 0 .5px 0 rgba(0,0,0,.12); }
      body.dark .whm-bar { color: #fff; background: ${M ? "rgba(30,30,32,.38)" : "rgba(40,40,42,.62)"}; }
      .whm-bar button { all: unset; box-sizing: border-box; height: ${MB - 4}px; display: inline-flex; align-items: center; gap: 6px; padding: 0 9px; border-radius: ${M ? 7 : 4}px; cursor: default; white-space: nowrap; touch-action: manipulation; }
      .whm-bar button:hover, .whm-bar button.whm-open { background: rgba(0,0,0,.1); }
      body.dark .whm-bar button:hover, body.dark .whm-bar button.whm-open { background: rgba(255,255,255,.16); }
      .whm-bar button:focus-visible { outline: 2px solid ${M ? "#0088ff" : "#007aff"}; outline-offset: -2px; }
      .whm-logo .ico-wrap { width: 16px !important; height: 16px !important; }
      .whm-logo .ico-wrap > * { width: 16px !important; height: 16px !important; }
      .whm-app { font-weight: 700; }
      .whm-sp { flex: 1; }
      .whm-batt { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; }
      .whm-batt-i { position: relative; width: 22px; height: 11px; border-radius: 3px; border: 1px solid currentColor; opacity: .85; box-sizing: border-box; padding: 1px; }
      .whm-batt-i::after { content: ""; position: absolute; right: -3px; top: 3px; width: 1.5px; height: 4px; border-radius: 0 1px 1px 0; background: currentColor; }
      .whm-batt-i i { display: block; height: 100%; border-radius: 1px; background: currentColor; }
      .whm-clock { font-variant-numeric: tabular-nums; }
      .whm-menu { position: fixed; z-index: 9500; min-width: 200px; padding: 5px; border-radius: ${M ? 12 : 6}px; color: #000;
        font: 13px/1.2 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif;
        background: ${M ? "rgba(232,232,232,.72)" : "rgba(246,246,246,.82)"}; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8);
        box-shadow: ${M ? "0 0 0 .5px #dbdbdb, 0 8px 48px rgba(0,0,0,.25)" : "0 0 2px rgba(0,0,0,.5), 0 8px 40px rgba(0,0,0,.25)"}; }
      body.dark .whm-menu { color: #fff; background: rgba(40,40,42,.78); }
      .whm-menu button { all: unset; box-sizing: border-box; display: flex; width: 100%; min-height: ${M ? 24 : 22}px; align-items: center; justify-content: space-between; gap: 18px; padding: 3px 10px; border-radius: ${M ? 6 : 4}px; cursor: default; }
      .whm-menu button:hover:not(:disabled), .whm-menu button:focus-visible { background: ${M ? "#0088ff" : "#007aff"}; color: #fff; }
      .whm-menu button:disabled { opacity: .4; }
      .whm-menu kbd { font: inherit; opacity: .55; }
      .whm-menu hr { border: 0; height: 1px; margin: 5px 10px; background: rgba(0,0,0,.12); }
      body.dark .whm-menu hr { background: rgba(255,255,255,.18); }
      @media (pointer: coarse) { .whm-bar button { padding: 0 12px; } .whm-menu button { min-height: 38px; } }
    `;
  }
  // start(ctx, o): call while the theme is current; returns stop().
  function start(ctx, o) {
    const style = ctx.css(css(o));
    document.body.classList.add("whm-on");
    const bar = document.createElement("div");
    bar.className = "whm-bar gbs-skip"; bar.setAttribute("role", "menubar"); bar.setAttribute("aria-label", "Menu bar");
    bar.innerHTML = `<button class="whm-logo" data-m="start" aria-label="Start">${window.Icon ? Icon.mini("winflag", "Start") : "W"}</button>
      <button class="whm-app" data-m="app"></button>
      <button data-m="file">File</button><button data-m="edit">Edit</button><button data-m="view">View</button><button data-m="window">Window</button><button data-m="help">Help</button>
      <span class="whm-sp"></span>
      <button data-m="battery" class="whm-bt" aria-label="Battery"></button>
      <button data-m="wifi" aria-label="Wi-Fi">${IC.wifi}</button>
      <button data-m="search" aria-label="Search">${IC.search}</button>
      <button data-m="siri" class="whm-siri" aria-label="Siri (Copilot)" title="Siri"><img src="${TH("siri")}" alt=""></button>
      <button data-m="cc" aria-label="Quick settings">${IC.cc}</button>
      <button data-m="clock" class="whm-clock" aria-label="Notifications and calendar"></button>`;
    (document.getElementById("screen") || document.body).appendChild(bar);
    // Dock end: separator, Downloads folder, Trash
    const dockEnd = document.createElement("div");
    dockEnd.className = "whm-dock-end gbs-skip";
    dockEnd.innerHTML = `<span class="whm-dock-sep" aria-hidden="true"></span>
      <button data-d="folder" title="Downloads" aria-label="Downloads"><img src="${TH("folder")}" alt=""></button>
      <button data-d="trash" title="Recycle Bin" aria-label="Recycle Bin"><img src="${TH("trash")}" alt=""></button>`;
    dockEnd.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-d]"); if (!b || !window.WM) return;
      try {
        if (b.dataset.d === "trash") WM.open("recyclebin");
        else if (window.FilesHelper && FilesHelper.open) FilesHelper.open(["Downloads"]);
        else WM.open("fileexplorer");
      } catch (err) {}
    });
    // ---- Finder: Mac names and blue outline icons in File Explorer's sidebar, Finder column names ----
    const SF = {
      recents: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 5.5V10l3 2"/></svg>',
      photos: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M2.5 13.5l4-4 3.5 3.5 2.5-2.5 5 4"/><circle cx="13" cy="7.8" r="1.2" fill="currentColor" stroke="none"/></svg>',
      desktop: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="10" rx="1.8"/><path d="M7 17h6M10 13.5V17"/></svg>',
      documents: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 2.5h6.5L15 6v11.5H5z"/><path d="M11.5 2.5V6H15M7.5 10h5M7.5 13h5"/></svg>',
      downloads: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="7.5"/><path d="M10 6v7.5M6.8 10.5 10 13.7l3.2-3.2"/></svg>',
      pictures: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="4" width="15" height="12" rx="2.5"/><path d="M2.5 13.5l4-4 3.5 3.5 2.5-2.5 5 4"/></svg>',
      movies: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2"/><path d="M6 3.5v13M14 3.5v13M2.5 7.5H6M2.5 12.5H6M14 7.5h3.5M14 12.5h3.5"/></svg>',
      music: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 15V4.5l8-1.8V13"/><circle cx="5.8" cy="15" r="2.2"/><circle cx="13.8" cy="13" r="2.2"/></svg>',
      icloud: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6 15.5h8.5a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 5.2 9 3.3 3.3 0 0 0 6 15.5z"/></svg>',
      hd: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="2.5" y="6" width="15" height="8" rx="2"/><circle cx="14.2" cy="10" r=".9" fill="currentColor" stroke="none"/></svg>',
      trash: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5h13M8 5.5V3.5h4v2M5.2 5.5l.9 11h7.8l.9-11M8.5 8.5v5.5M11.5 8.5v5.5"/></svg>',
      folder: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.8l1.7 1.8H16a1.5 1.5 0 0 1 1.5 1.5v7.7A1.5 1.5 0 0 1 16 16.5H4A1.5 1.5 0 0 1 2.5 15z"/></svg>',
    };
    const SIDE = { "quick access": ["recents", "Recents"], gallery: ["photos", "Photos"], onedrive: ["icloud", "iCloud Drive"], "this pc": ["hd", "Macintosh HD"],
      desktop: ["desktop", "Desktop"], documents: ["documents", "Documents"], downloads: ["downloads", "Downloads"], pictures: ["pictures", "Pictures"], videos: ["movies", "Movies"], music: ["music", "Music"] };
    const HEADS = { pinned: ["fav", "Favorites"], folders: ["icloud", "iCloud"], label: ["tags", "Tags"] };
    const COLS = { "date modified": "Date Modified", type: "Kind" };
    const MENU = { "open in new tab": "Open in New Tab", "open in new window": "Open in New Window", "compress to zip file": "Compress", "copy as path": "Copy as Pathname",
      "rename with powerrename": "Rename…", "pin to quick access": "Add to Sidebar", "unpin from quick access": "Remove from Sidebar", "send to": "Share", label: "Tags…",
      "download to this device": "Export…", "restore previous versions": "Revert To", properties: "Get Info", delete: "Move to Trash", "new folder": "New Folder",
      "empty recycle bin": "Empty Trash", "open with": "Open With", "open file location": "Show in Enclosing Folder", "extract all": "Expand", "select all": "Select All", paste: "Paste", cut: "Cut", copy: "Copy" };
    const setMac = (span, text) => { if (span && span.getAttribute("data-mac") !== text) span.setAttribute("data-mac", text); };
    function decorateFinder(root) {
      root.querySelectorAll(".fx12-card-h").forEach((h) => { const b = h.querySelector("b"); const k = b && HEADS[b.textContent.trim().toLowerCase()]; if (k) { h.dataset.mh = k[0]; setMac(b, k[1]); } });
      root.querySelectorAll(".fx12-si").forEach((a) => {
        const span = a.querySelector(":scope > span:last-child"); if (!span) return;
        const raw = span.textContent.trim(), low = raw.toLowerCase();
        let key, name;
        if (/^recycle bin/.test(low)) { key = "trash"; name = "Trash"; }
        else if (SIDE[low]) [key, name] = SIDE[low];
        else if (a.querySelector(".fx12-dot")) key = "tag";
        else key = "folder";
        if (a.dataset.mk !== key) a.dataset.mk = key;
        if (name) setMac(span, name);
        if (key !== "tag" && !a.querySelector(":scope > .whm-sf")) {
          const orig = a.firstElementChild; if (orig && orig !== span) orig.classList.add("whm-orig");
          const sf = document.createElement("span"); sf.className = "whm-sf"; sf.innerHTML = SF[key] || SF.folder; a.insertBefore(sf, a.firstChild);
        }
      });
      root.querySelectorAll(".fx12-row-h > span").forEach((sp) => { const t = COLS[sp.textContent.trim().toLowerCase()]; if (t) setMac(sp, t); });
    }
    const finderObs = new Map();
    const KEYS = { "alt+enter": "⌘I", enter: "⌘O", delete: "⌘⌫", del: "⌘⌫", f2: "↩" };
    const macKeys = (k) => KEYS[k.toLowerCase()] || k.replace(/Ctrl\+/gi, "⌘").replace(/Shift\+/gi, "⇧").replace(/Alt\+/gi, "⌥").replace(/\+/g, "");
    const decorateMenus = () => document.querySelectorAll(".fx12-pop button[role=menuitem]").forEach((btn) => {
      const t = btn.querySelector(".fx-pop-t");
      if (t && !t.children.length) { const m = MENU[t.textContent.trim().toLowerCase()]; if (m) setMac(t, m); }
      const k = btn.lastElementChild;
      if (k && k !== t && !k.classList.contains("fx-pop-ic") && /^(ctrl|alt|shift|enter|del|delete|f\d+)\b/i.test(k.textContent.trim()) && !k.children.length) setMac(k, macKeys(k.textContent.trim()));
    });
    const STORE_NAV = { home: "Discover", apps: "Apps", gaming: "Arcade", "movies & tv": "TV", library: "Updates", help: "Help" };
    const decorateStores = () => document.querySelectorAll(".mss").forEach((root) => {
      root.querySelectorAll(".mss-nav > span").forEach((sp) => { if (sp.hasAttribute("data-mac")) return; const t = STORE_NAV[sp.textContent.trim().toLowerCase()]; if (t) setMac(sp, t); });
      const on = root.querySelector(".mss-nav.on > span"), brand = root.querySelector(".mss-brand > span:last-child");
      if (brand) setMac(brand, on ? (on.getAttribute("data-mac") || on.textContent.trim()) : "App Store");
      const si = root.querySelector(".mss-search input");
      if (si && si.placeholder !== "Search") { si.dataset.whmPh = si.placeholder; si.placeholder = "Search"; }
      const av = root.querySelector(".mss-avatar");
      if (av) {
        let acct = av.querySelector(".whm-acct");
        if (!acct) { acct = document.createElement("span"); acct.className = "whm-acct"; acct.innerHTML = "<b></b><span></span>"; av.appendChild(acct); }
        const D = window.State && State.data || {}, nm = (D.profile && D.profile.username) || "User", bal = D.bank && typeof D.bank.balance === "number" ? "$" + D.bank.balance.toFixed(2) : "";
        if (acct.firstChild.textContent !== nm) acct.firstChild.textContent = nm;
        if (acct.lastChild.textContent !== bal) acct.lastChild.textContent = bal;
      }
    });
    const scanFinders = () => {
      decorateMenus(); decorateStores();
      document.querySelectorAll(".fx12").forEach((root) => {
        if (finderObs.has(root)) return;
        let q = 0;
        const mo = new MutationObserver(() => { if (q) return; q = requestAnimationFrame(() => { q = 0; mo.disconnect(); decorateFinder(root); mo.observe(root, { childList: true, subtree: true }); }); });
        decorateFinder(root); mo.observe(root, { childList: true, subtree: true }); finderObs.set(root, mo);
      });
      finderObs.forEach((mo, root) => { if (!root.isConnected) { mo.disconnect(); finderObs.delete(root); } });
    };
    let scanQ = 0;
    const winObs = new MutationObserver(() => { if (!scanQ) scanQ = requestAnimationFrame(() => { scanQ = 0; scanFinders(); }); });
    winObs.observe(document.getElementById("screen") || document.body, { childList: true, subtree: true });
    scanFinders();
    const undecorateFinders = () => {
      winObs.disconnect(); finderObs.forEach((mo) => mo.disconnect()); finderObs.clear();
      document.querySelectorAll(".whm-sf").forEach((n) => n.remove());
      document.querySelectorAll(".whm-orig").forEach((n) => n.classList.remove("whm-orig"));
      document.querySelectorAll(".fx12 [data-mac], .fx12-pop [data-mac], .mss [data-mac]").forEach((n) => n.removeAttribute("data-mac"));
      document.querySelectorAll(".whm-acct").forEach((n) => n.remove());
      document.querySelectorAll(".mss-search input[data-whm-ph]").forEach((n) => { n.placeholder = n.dataset.whmPh; delete n.dataset.whmPh; });
      document.querySelectorAll(".fx12 [data-mk], .fx12 [data-mh]").forEach((n) => { delete n.dataset.mk; delete n.dataset.mh; });
    };

    // ---- Launchpad: the Apps icon (Start) opens a Mac Launchpad over the blurred desktop ----
    let lp = null;
    const closeLp = () => { if (!lp) return; const l = lp; lp = null; l.classList.add("whm-lp-out"); setTimeout(() => l.remove(), 170); };
    const openLp = () => {
      if (lp) return closeLp();
      const apps = (window.WM && WM.installedApps ? WM.installedApps() : []).filter((a) => a && a.id);
      lp = document.createElement("div"); lp.className = "whm-lp gbs-skip"; lp.setAttribute("role", "dialog"); lp.setAttribute("aria-label", "Launchpad");
      lp.innerHTML = `<input class="whm-lp-search" type="search" placeholder="Search" aria-label="Search apps" autocomplete="off" spellcheck="false"><div class="whm-lp-pages"><div class="whm-lp-track"></div></div><div class="whm-lp-dots" role="tablist"></div>`;
      (document.getElementById("screen") || document.body).appendChild(lp);
      const track = lp.querySelector(".whm-lp-track"), dots = lp.querySelector(".whm-lp-dots"), search = lp.querySelector(".whm-lp-search");
      let page = 0, pages = 1;
      const layout = () => {
        const w = innerWidth, h = innerHeight;
        const cols = w < 520 ? 4 : w < 820 ? 5 : 7, rows = h < 560 ? 3 : h < 760 ? 4 : 5;
        const ic = Math.max(52, Math.min(96, Math.floor(Math.min(w / cols * .58, (h - 260) / rows * .62))));
        return { cols, rows, ic };
      };
      const render = () => {
        const L = layout(), q = search.value.trim().toLowerCase();
        const list = q ? apps.filter((a) => a.name.toLowerCase().includes(q)) : apps;
        const per = L.cols * L.rows; pages = Math.max(1, Math.ceil(list.length / per)); page = Math.min(page, pages - 1);
        lp.style.setProperty("--cols", L.cols); lp.style.setProperty("--ic", L.ic + "px"); lp.style.setProperty("--rowh", (L.ic + 44) + "px");
        track.innerHTML = "";
        for (let i = 0; i < pages; i++) {
          const pg = document.createElement("div"); pg.className = "whm-lp-page";
          const chunk = list.slice(i * per, (i + 1) * per);
          pg.innerHTML = chunk.length ? chunk.map((a) => `<button class="whm-lp-app" data-id="${esc(a.id)}" title="${esc(a.name)}">${window.Icon ? Icon.box(a.id, a.name, L.ic) : ""}<span class="whm-lp-n">${esc(a.name)}</span></button>`).join("") : `<div class="whm-lp-none">No Results</div>`;
          track.appendChild(pg);
        }
        dots.innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<button aria-label="Page ${i + 1}" class="${i === page ? "on" : ""}" data-p="${i}"></button>`).join("") : "";
        go(page);
      };
      const go = (i) => { page = Math.max(0, Math.min(pages - 1, i)); track.style.transform = `translateX(${-page * 100}%)`; dots.querySelectorAll("button").forEach((b, k) => b.classList.toggle("on", k === page)); };
      render();
      search.addEventListener("input", () => { page = 0; render(); });
      search.addEventListener("keydown", (e) => { if (e.key === "Enter") { const f = lp.querySelector(".whm-lp-app"); if (f) f.click(); } });
      dots.addEventListener("click", (e) => { const b = e.target.closest("button[data-p]"); if (b) { e.stopPropagation(); go(+b.dataset.p); } });
      lp.addEventListener("click", (e) => {
        const a = e.target.closest(".whm-lp-app");
        if (a) { const id = a.dataset.id; closeLp(); if (window.WM) try { WM.open(id); } catch (err) {} return; }
        if (!e.target.closest(".whm-lp-search, .whm-lp-dots")) closeLp();
      });
      let wheelAt = 0;
      lp.addEventListener("wheel", (e) => { const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if (Math.abs(d) < 12 || Date.now() - wheelAt < 450) return; wheelAt = Date.now(); go(page + (d > 0 ? 1 : -1)); }, { passive: true });
      let sx = null;
      lp.addEventListener("pointerdown", (e) => { sx = e.clientX; });
      lp.addEventListener("pointerup", (e) => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 60) { go(page + (dx < 0 ? 1 : -1)); lp && lp.addEventListener("click", (ev) => ev.stopPropagation(), { capture: true, once: true }); } });
      lp.addEventListener("keydown", (e) => { if (e.key === "Escape") closeLp(); if (e.target === search) return; if (e.key === "ArrowRight") go(page + 1); if (e.key === "ArrowLeft") go(page - 1); });
      lp.__onResize = () => render(); addEventListener("resize", lp.__onResize);
      const l0 = lp; const obs = new MutationObserver(() => { if (!l0.isConnected) { removeEventListener("resize", l0.__onResize); obs.disconnect(); } }); obs.observe(l0.parentNode, { childList: true });
      if (matchMedia("(pointer: fine)").matches) setTimeout(() => search.focus(), 60);
    };
    const onStartClick = (e) => {
      const b = e.target.closest && e.target.closest(".taskbar .tb-apps > .tb-btn.start");
      if (!b) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      const sm = document.querySelector(".start-menu.open"); if (sm) sm.classList.remove("open");
      openLp();
    };
    document.addEventListener("click", onStartClick, true);
    const placeDockEnd = () => { const d = document.querySelector(".taskbar .tb-dock"); if (d && dockEnd.parentNode !== d) d.appendChild(dockEnd); };
    placeDockEnd();
    let menu = null, menuBtn = null;
    const closeMenu = () => { if (menu) { menu.remove(); menu = null; } if (menuBtn) { menuBtn.classList.remove("whm-open"); menuBtn = null; } };
    const winAct = (fn) => () => { const w = activeWin(); if (w) fn(w); };
    const ctl = (w, sel) => { const b = w.querySelector(".win-controls ." + sel); if (b) b.click(); };
    const MENUS = {
      app: () => { const n = appName(); return [[`About ${n}`, null], "-", [`Hide ${n}`, winAct((w) => ctl(w, "min"))], [`Quit ${n}`, winAct((w) => ctl(w, "close")), "⌘Q"]]; },
      file: () => [["New Window", winAct((w) => { const id = [...document.querySelectorAll(".taskbar .tb-btn.active[data-app]")].map((b) => b.dataset.app)[0]; if (id && window.WM) WM.open(id); })], "-", ["Close Window", winAct((w) => ctl(w, "close")), "⌘W"]],
      edit: () => [["Undo", () => document.execCommand && document.execCommand("undo"), "⌘Z"], ["Redo", () => document.execCommand && document.execCommand("redo"), "⇧⌘Z"], "-", ["Select All", () => document.execCommand && document.execCommand("selectAll"), "⌘A"]],
      view: () => [["Enter Full Screen", winAct((w) => ctl(w, "max")), "⌃⌘F"]],
      window: () => [["Minimize", winAct((w) => ctl(w, "min")), "⌘M"], ["Zoom", winAct((w) => ctl(w, "max"))], "-", ["Bring All to Front", () => {}]],
      help: () => [["Search", () => press(".taskbar .tb-search")], ["Windows 12 Tips", () => { if (window.WM) try { WM.open("tips"); } catch (e) {} }]],
    };
    const openMenu = (btn, key) => {
      closeMenu();
      const items = MENUS[key] ? MENUS[key]() : [];
      menu = document.createElement("div"); menu.className = "whm-menu gbs-skip"; menu.setAttribute("role", "menu");
      menu.innerHTML = items.map((it, i) => it === "-" ? "<hr>" : `<button role="menuitem" data-i="${i}" ${it[1] ? "" : "disabled"}><span>${esc(it[0])}</span>${it[2] ? `<kbd>${esc(it[2])}</kbd>` : ""}</button>`).join("");
      menu.addEventListener("click", (e) => { const b = e.target.closest("button[data-i]"); if (!b) return; const it = items[+b.dataset.i]; closeMenu(); if (it && it[1]) it[1](); });
      (document.getElementById("screen") || document.body).appendChild(menu);
      const r = btn.getBoundingClientRect(); menu.style.left = Math.max(4, Math.min(innerWidth - menu.offsetWidth - 4, r.left)) + "px"; menu.style.top = (r.bottom + 4) + "px";
      menuBtn = btn; btn.classList.add("whm-open");
    };
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-m]"); if (!b) return;
      e.stopPropagation();
      const m = b.dataset.m;
      if (MENUS[m]) { if (menuBtn === b) closeMenu(); else openMenu(b, m); return; }
      closeMenu();
      if (m === "start") press(".taskbar .tb-btn.start");
      else if (m === "search") press(".taskbar .tb-search");
      else if (m === "siri") { if (window.WM) try { WM.open("copilot"); } catch (err) {} }
      else if (m === "wifi" || m === "cc" || m === "battery") press(".taskbar .tb-qs");
      else if (m === "clock") press("#tbClock");
    });
    ctx.on(document, "pointerdown", (e) => { if (menu && !e.target.closest(".whm-menu, .whm-bar")) closeMenu(); }, true);
    ctx.on(document, "keydown", (e) => { if (e.key === "Escape") closeMenu(); });
    const appBtn = bar.querySelector(".whm-app"), clock = bar.querySelector(".whm-clock"), batt = bar.querySelector(".whm-bt");
    // Apple pointers on everything: many clickable things in the sim are plain boxes with cursor:pointer,
    // so map each element's own pointer (hand / text / busy) to the Mac one when the mouse reaches it.
    // Skipped while Accessibility › Mouse pointer uses its own pointer.
    const CURS = { pointer: 'url("assets/mac/cursors/hand.svg") 6 1, pointer', text: 'url("assets/mac/cursors/text.svg") 5 10, text',
      wait: 'url("assets/mac/cursors/wait.svg") 12 12, wait', progress: 'url("assets/mac/cursors/wait.svg") 12 12, progress' };
    const marked = new Set();
    const onOver = (e) => {
        const root = document.documentElement;
        if (root.classList.contains("ax-ptr") || root.classList.contains("ax-ptr-drawn")) return;
        let n = e.target, hops = 0;
        while (n && n.nodeType === 1 && hops++ < 6) {
          if (n.dataset && n.dataset.whmCur) return;
          const c = getComputedStyle(n).cursor;
          if (CURS[c]) { n.style.setProperty("cursor", CURS[c], "important"); n.dataset.whmCur = "1"; marked.add(n); return; }
          if (c && c !== "auto" && c !== "default" && !/^url\(/.test(c)) return;
          n = n.parentElement;
        }
    };
    if (window.matchMedia && matchMedia("(pointer: fine)").matches) document.addEventListener("mouseover", onOver, true);
    // The app's own name, like the Mac menu bar: the focused taskbar button's label, else the window title.
    const appName = () => {
      const t = winTitle(activeWin());
      if (!t) return "Desktop";
      const names = [...document.querySelectorAll(".taskbar .tb-apps > .tb-btn[data-app]")].map((b) => b.getAttribute("title") || "").filter(Boolean);
      const hit = names.filter((n) => t === n || t.endsWith(" - " + n) || t.startsWith(n + " - ") || t.includes(n)).sort((a, b) => b.length - a.length)[0];
      const n = hit || (t.includes(" - ") ? t.split(" - ").pop() : t);
      return ({ "File Explorer": "Finder", "Copilot": "Siri", "Microsoft Store": "App Store", "Store": "App Store" })[n] || n;
    };
    const tick = () => {
      placeDockEnd();
      const n = appName();
      if (appBtn.textContent !== n) appBtn.textContent = n;
      const c = clockText(); if (clock.textContent !== c) clock.textContent = c;
      const bh = batteryHtml(); if (batt.innerHTML !== bh) batt.innerHTML = bh; batt.hidden = !bh;
    };
    tick();
    const iv = setInterval(tick, 1000);
    return function stop() {
      clearInterval(iv); closeMenu(); bar.remove(); dockEnd.remove(); document.body.classList.remove("whm-on"); style();
      document.removeEventListener("mouseover", onOver, true);
      document.removeEventListener("click", onStartClick, true);
      undecorateFinders();
      if (lp) { lp.remove(); lp = null; }
      marked.forEach((n) => { try { n.style.removeProperty("cursor"); delete n.dataset.whmCur; } catch (err) {} }); marked.clear();
    };
  }
  return { start, css };
})();

/* Windhawk "Apple theme kits": downloading one from Windhawk adds its theme to Settings › Personalization ›
   Themes. Picking that theme applies the whole Apple look (window buttons, windows, menus, controls, main
   buttons, accent color, wallpaper); picking any other theme turns the look off again. Uninstalling or
   turning off the kit removes its theme, and if it was the current theme, switches back to Windows (light).
   Wallpapers (assets/wall_apple_old.jpg, wall_apple_new.jpg) are original abstract art, not Apple's images. */
(function () {
  function themeKit(o) {
    window.Windhawk && Windhawk.registerMod({
      id: o.id, name: o.name, author: "w12-community", version: "1.0.0", updated: "2026-12-03", category: "Desktop",
      description: o.description, installs: o.installs, rating: o.rating,
      readme: `## ${o.name}

Adds the **${o.theme}** theme to **Settings › Personalization › Themes**. The theme is only there while this kit is installed and turned on.

Choose the theme to switch Windows 12 to ${o.look}:
- traffic-light window buttons, ${o.winNote}
- frosted macOS menus and blue switches, checkboxes and focus rings
- every button in macOS style: main buttons get the glossy blue macOS button (from the macOS buttons mod), other buttons the white macOS push button
- accent color ${o.accent}
- a Mac dock in place of the taskbar, with macOS Tahoe app icons (Finder, Safari, Mail, Notes, Pages, Settings and more for the matching apps), Apps for Start, and a Downloads folder and Trash at the end; plus a Mac menu bar across the top with the app's name, app menus, Wi-Fi, battery, search and the clock
- Launchpad: the Apps icon at the left of the dock opens a Mac Launchpad with all your apps (search, pages, swipe)
- File Explorer in the Finder look (sidebar, bold folder title, list view with zebra rows and blue selection, Mac menus), and the Mac default user picture
- Mac alerts (stacked pill buttons on glass), notification banners, text fields, menus (combo boxes), number steppers, progress bars and the Mac pointers (arrow, hand, text and the spinning wait wheel)
- a matching wallpaper (New Apple: light waves in light mode, dark waves in dark mode), and extra pictures in **Settings › Personalization › Background** while the kit is installed (original artwork made for this kit)

Pick any other theme to go back. Uninstalling the kit removes the theme too.

### Credits
${o.credits} No Apple images are included.`,
      changelog: [{ version: "1.0.0", date: "2026-12-03", notes: "First release." }],
      settings: [],
      apply(settings, ctx) {
        const P = window.Personalize;
        const SRC = "windhawk:" + o.id;
        if (P && P.registerWallpapers) P.registerWallpapers(SRC, { title: o.theme + " pictures", list: [{ url: o.wallpaper, thumb: o.thumb, name: o.theme }].concat(o.walls.map((w) => { const base = w[0].includes("/") ? w[0] : "assets/mac/walls/" + w[0]; return { url: base + ".jpg", thumb: base + "_thumb.jpg", name: w[1] }; })) });
        if (P && P.registerThemes) P.registerThemes(SRC, [{ id: o.themeId, name: o.theme, sourceName: "Windhawk", mode: "light", accent: o.accent, cursor: "white", kit: o.kit, bg: { mode: "picture", wallpaper: o.wallpaper }, thumb: o.thumb }]);
        const look = ctx.css("");
        const active = () => !!(window.State && State.data && State.data.desktop && State.data.desktop.themeKit === o.kit);
        let shell = null;
        const sync = () => {
          const on = active();
          look.update(on ? window.WhMacLook.css({ style: o.style, traffic: true, windows: true, menus: true, controls: true, buttons: true, uiverse: true, allButtons: true, kitExtras: true, font: false }) : "");
          if (on && !shell && window.WhMacShell) shell = window.WhMacShell.start(ctx, { style: o.style, bar: o.style === "tahoe" ? 28 : 24 });
          else if (!on && shell) { shell(); shell = null; }
        };
        // New Apple: the light Tahoe waves in light mode, the dark ones in dark mode (both from the owner's Figma)
        const syncWall = () => {
          if (!o.wallDark || !active() || !P || !P.setBackground) return;
          const cur = State.data.desktop && State.data.desktop.wallpaper;
          const want = document.body.classList.contains("dark") ? o.wallDark : o.wallpaper;
          if ((cur === o.wallpaper || cur === o.wallDark) && cur !== want) { try { P.setBackground({ mode: "picture", wallpaper: want }); } catch (e) {} }
        };
        const mo = new MutationObserver(syncWall); mo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
        sync(); syncWall();
        ctx.on(window, "theme-change", () => { sync(); syncWall(); });
        return function cleanup() {
          mo.disconnect();
          const wasActive = active();
          if (shell) { shell(); shell = null; }
          if (P && P.unregisterThemes) P.unregisterThemes(SRC);
          if (P && P.unregisterWallpapers) P.unregisterWallpapers(SRC);
          if (wasActive && P && P.applyTheme) { try { P.applyTheme("win-light"); } catch (e) {} }
        };
      },
    });
  }
  themeKit({
    id: "apple-theme-old", name: "Old Apple theme kit", theme: "Old Apple (Big Sur)", themeId: "apple-old", kit: "apple-old", style: "classic",
    look: "the classic Big Sur-era Mac look", winNote: "10 px rounded windows and the frosted title bar",
    accent: "#007aff", wallpaper: "assets/wall_apple_old.jpg", thumb: "assets/wall_apple_old_thumb.jpg",
    walls: [["bigsur_coast", "Coast"], ["bigsur_teal", "Lagoon"], ["bigsur_dark", "Evening"]],
    description: "Adds an Old Apple (Big Sur) theme to Settings › Personalization › Themes.", installs: 71200, rating: 4.7,
    credits: "Measurements and colors from the macOS UI Library for Sketch (www.macosui.com).",
  });
  themeKit({
    id: "apple-theme-new", name: "New Apple theme kit", theme: "New Apple (macOS 27)", themeId: "apple-new", kit: "apple-new", style: "tahoe",
    look: "the current Liquid Glass Mac look", winNote: "16 px rounded windows and the 14 px buttons of macOS 27",
    accent: "#0088ff", wallpaper: "assets/mac/walls/tahoe_waves_light.jpg", thumb: "assets/mac/walls/tahoe_waves_light_thumb.jpg",
    wallDark: "assets/mac/walls/tahoe_waves.jpg",
    walls: [["tahoe_waves", "Tahoe Waves (dark)"], ["assets/wall_apple_new", "Liquid"], ["tahoe_day", "Day"], ["tahoe_glass", "Glass"], ["tahoe_dusk", "Dusk"], ["tahoe_night", "Night"]],
    description: "Adds a New Apple (macOS 27) theme to Settings › Personalization › Themes.", installs: 88900, rating: 4.8,
    credits: "Measurements and colors from Apple's macOS 27 design kit for Figma.",
  });
})();
