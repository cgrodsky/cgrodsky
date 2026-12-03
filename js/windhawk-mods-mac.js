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
    if (settings.font) parts.push(`
      body, .win, .win-titlebar, .desk-ctx, .taskbar { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Segoe UI", system-ui, sans-serif; }
    `);
    return parts.join("\n");
  },
};

/* Windhawk mod "macOS look": window controls, windows, menus and controls styled from the measurements
   and colours in the "macOS UI Library" for Sketch (www.macosui.com, Version 7) that the owner supplied.
   Only values were taken (sizes, radii, colours, shadows, blur); no images or symbols are copied. Library
   values used:
     Window controls: 12px circles 8px apart (close #ed6a5f, minimise #f4bf4f, zoom #61c554), 0.5px border
       rgba(0,0,0,.2). Title: 13px, #4d4d4d, centred. Title bar rgba(252,252,252,.8) with 30px blur.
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

- **Traffic-light window buttons**: red, yellow and green circles on the left of every title bar (close, minimise, zoom). Their symbols appear when you point at them. On touch screens each button has a larger invisible tap area.
- **macOS windows**: rounded 10 px corners, the soft two-layer macOS shadow, a frosted title bar and a centred title.
- **macOS menus**: right-click menus become compact frosted macOS menus with blue highlighted items.
- **Controls**: blue switches, checkboxes, radio buttons and focus rings, and main buttons in the macOS blue style.
- **System font**: the Mac system font where the device has it.

Each part has its own switch in Settings. Dark theme uses matching dark colours.

Tip: this mod's **Main buttons** setting and the separate **macOS buttons** mod both restyle main buttons. Use one or the other.

### Credits
Measurements and colours from Apple's macOS 27 design kit for Figma and the macOS UI Library for Sketch (www.macosui.com). No images from either are included.`,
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

/* Windhawk "Apple theme kits": downloading one from Windhawk adds its theme to Settings › Personalization ›
   Themes. Picking that theme applies the whole Apple look (window buttons, windows, menus, controls, main
   buttons, accent colour, wallpaper); picking any other theme turns the look off again. Uninstalling or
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
- macOS blue main buttons and accent colour (${o.accent})
- a matching wallpaper (original artwork made for this kit)

Pick any other theme to go back. Uninstalling the kit removes the theme too.

### Credits
${o.credits} No Apple images are included.`,
      changelog: [{ version: "1.0.0", date: "2026-12-03", notes: "First release." }],
      settings: [],
      apply(settings, ctx) {
        const P = window.Personalize;
        const SRC = "windhawk:" + o.id;
        if (P && P.registerThemes) P.registerThemes(SRC, [{ id: o.themeId, name: o.theme, sourceName: "Windhawk", mode: "light", accent: o.accent, cursor: "white", kit: o.kit, bg: { mode: "picture", wallpaper: o.wallpaper }, thumb: o.thumb }]);
        const look = ctx.css("");
        const active = () => !!(window.State && State.data && State.data.desktop && State.data.desktop.themeKit === o.kit);
        const sync = () => look.update(active() ? window.WhMacLook.css({ style: o.style, traffic: true, windows: true, menus: true, controls: true, buttons: true, font: false }) : "");
        sync();
        ctx.on(window, "theme-change", sync);
        return function cleanup() {
          const wasActive = active();
          if (P && P.unregisterThemes) P.unregisterThemes(SRC);
          if (wasActive && P && P.applyTheme) { try { P.applyTheme("win-light"); } catch (e) {} }
        };
      },
    });
  }
  themeKit({
    id: "apple-theme-old", name: "Old Apple theme kit", theme: "Old Apple (Big Sur)", themeId: "apple-old", kit: "apple-old", style: "classic",
    look: "the classic Big Sur-era Mac look", winNote: "10 px rounded windows and the frosted title bar",
    accent: "#007aff", wallpaper: "assets/wall_apple_old.jpg", thumb: "assets/wall_apple_old_thumb.jpg",
    description: "Adds an Old Apple (Big Sur) theme to Settings › Personalization › Themes.", installs: 71200, rating: 4.7,
    credits: "Measurements and colours from the macOS UI Library for Sketch (www.macosui.com).",
  });
  themeKit({
    id: "apple-theme-new", name: "New Apple theme kit", theme: "New Apple (macOS 27)", themeId: "apple-new", kit: "apple-new", style: "tahoe",
    look: "the current Liquid Glass Mac look", winNote: "16 px rounded windows and the 14 px buttons of macOS 27",
    accent: "#0088ff", wallpaper: "assets/wall_apple_new.jpg", thumb: "assets/wall_apple_new_thumb.jpg",
    description: "Adds a New Apple (macOS 27) theme to Settings › Personalization › Themes.", installs: 88900, rating: 4.8,
    credits: "Measurements and colours from Apple's macOS 27 design kit for Figma.",
  });
})();
