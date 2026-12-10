/* Unreal Engine 5 — a working mini Unreal Editor for the Windows 12 simulation.
   - Project Browser (Games templates: Blank, Third Person, First Person, Top Down) + recent projects.
   - Level Editor: menu bar, main toolbar (Save, Mode, Quick Add, Blueprint, Cinematics, Play, Platforms),
     Level Viewport (real Three.js: Sky atmosphere, sun with soft shadows, IBL "sky light", fog, bloom,
     selection outline), Move / Rotate / Scale gizmos (TransformControls) with grid / angle / scale snapping,
     Outliner, Details (drag-to-scrub transform, materials, lights, physics, components), Place Actors,
     Content Drawer (Starter Content: materials, shapes, props, maps — drag into the level), Output Log + Cmd.
   - Play In Editor: Third Person / First Person / Top Down / Spectator pawns, rigid-body physics
     (cannon-es, loaded on demand, with a small built-in fallback), Rotating / Projectile movement, Trigger
     Boxes, Level Blueprint "BeginPlay → Print String", touch joystick + jump on iPad. Stop restores the level.
   - Levels save as JSON ".umap" files in Documents › Unreal Projects › <Project>; Package Project builds a
     standalone game that runs in its own window.
   Styles: css/unreal.css (every class prefixed ue-). Icon: assets/unreal.svg / assets/unreal.png. */
(function () {
  "use strict";
  if (window.UnrealEditor) return;

  // =====================================================================
  //  Utilities
  // =====================================================================
  const S = () => State.data;
  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => { v = +v; return isFinite(v) ? v : d; };
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DEG = Math.PI / 180;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const fmtN = (v, d) => { const p = Math.pow(10, d == null ? 1 : d); const x = Math.round(v * p) / p; return (Object.is(x, -0) ? 0 : x).toFixed(d == null ? 1 : d); };
  const hex6 = (c) => { c = String(c || "#ffffff"); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : "#ffffff"; };
  const UE_VERSION = "5.5.4";
  const coarseQuery = () => !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
  const nowStr = () => { const d = new Date(), p = (n, l) => String(n).padStart(l || 2, "0"); return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}-${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}:${p(d.getMilliseconds(), 3)}`; };

  function waitThree(ms) {
    if (window.THREE) return Promise.resolve(window.THREE);
    return new Promise((res) => {
      const t0 = Date.now();
      const on = () => { if (window.THREE) { window.removeEventListener("three-ready", on); clearInterval(iv); res(window.THREE); } else if (Date.now() - t0 > (ms || 12000)) { window.removeEventListener("three-ready", on); clearInterval(iv); res(null); } };
      const iv = setInterval(on, 120); window.addEventListener("three-ready", on);
    });
  }
  // Three.js addons (TransformControls, Sky, post-processing) + cannon-es physics, loaded once on demand.
  let addonsP = null, physP = null;
  function loadAddons() {
    if (addonsP) return addonsP;
    const imp = (p) => import(p).catch((e) => { console.warn("[Unreal] addon failed", p, e && e.message); return null; });
    addonsP = Promise.all([
      imp("three/addons/controls/TransformControls.js"), imp("three/addons/objects/Sky.js"),
      imp("three/addons/postprocessing/EffectComposer.js"), imp("three/addons/postprocessing/RenderPass.js"),
      imp("three/addons/postprocessing/OutlinePass.js"), imp("three/addons/postprocessing/UnrealBloomPass.js"),
      imp("three/addons/postprocessing/OutputPass.js"),
    ]).then((m) => ({
      TransformControls: m[0] && m[0].TransformControls, Sky: m[1] && m[1].Sky,
      EffectComposer: m[2] && m[2].EffectComposer, RenderPass: m[3] && m[3].RenderPass, OutlinePass: m[4] && m[4].OutlinePass,
      UnrealBloomPass: m[5] && m[5].UnrealBloomPass, OutputPass: m[6] && m[6].OutputPass,
    }));
    return addonsP;
  }
  function loadPhysics() {
    if (physP) return physP;
    physP = Promise.race([
      import("https://unpkg.com/cannon-es@0.20.0/dist/cannon-es.js").catch(() => null),
      new Promise((r) => setTimeout(() => r(null), 9000)),
    ]).then((m) => (m && m.World ? m : null));
    return physP;
  }

  // =====================================================================
  //  Icons (SVG line icons in the style of the UE5 editor — never emoji)
  // =====================================================================
  const IC = {
    save: '<path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
    folder: '<path d="M3 6.6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
    folderO: '<path d="M3 18V6.6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1V10"/><path d="M3 18l2.6-7.2a1 1 0 0 1 1-.8H21l-2.8 8z"/>',
    play: '<path d="M7 4.5v15L19.5 12z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6" y="5" width="4.2" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="13.8" y="5" width="4.2" height="14" rx="1" fill="currentColor" stroke="none"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="1.4" fill="currentColor" stroke="none"/>',
    eject: '<path d="M12 5l7 8H5z" fill="currentColor" stroke="none"/><rect x="5" y="15.5" width="14" height="3" rx="1" fill="currentColor" stroke="none"/>',
    skip: '<path d="M5 5v14l9-7z" fill="currentColor" stroke="none"/><rect x="15.5" y="5" width="3" height="14" rx="1" fill="currentColor" stroke="none"/>',
    more: '<circle cx="12" cy="5.5" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.6" fill="currentColor" stroke="none"/>',
    chev: '<path d="M7 10l5 5 5-5"/>', chevR: '<path d="M10 7l5 5-5 5"/>', chevL: '<path d="M14 7l-5 5 5 5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
    addcube: '<path d="M11 3.5l7 4v4.2"/><path d="M11 3.5l-7 4v8.6l7 4"/><path d="M4 7.5l7 4 7-4M11 11.5v4"/><path d="M18 14v7M14.5 17.5h7"/>',
    sphere: '<circle cx="12" cy="12" r="8"/><path d="M4 12c0 2.2 3.6 4 8 4s8-1.8 8-4"/><path d="M12 4c-2.2 2.2-2.2 13.8 0 16" opacity=".6"/>',
    cylinder: '<ellipse cx="12" cy="6" rx="7" ry="2.6"/><path d="M5 6v12c0 1.4 3.1 2.6 7 2.6s7-1.2 7-2.6V6"/>',
    cone: '<path d="M12 3.5L5 17.5"/><path d="M12 3.5l7 14"/><ellipse cx="12" cy="17.5" rx="7" ry="2.8"/>',
    plane: '<path d="M2.5 15.5L9 8.5h12.5L15 15.5z"/>',
    wedge: '<path d="M3 18h18V7z"/><path d="M21 7l-3-2L3 16"/>',
    stairs: '<path d="M3 20h18V5h-4v4h-4v4H9v4H5v3"/>',
    torus: '<ellipse cx="12" cy="12" rx="9" ry="5.5"/><ellipse cx="12" cy="11.4" rx="3.6" ry="1.8"/>',
    bp: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4M7 13h7M7 16.5h5"/><circle cx="16.5" cy="8.6" r="1.6"/>',
    clap: '<path d="M4 9h16v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M4 9l-.6-3 15.4-2.8.7 3.1"/><path d="M8.5 5.4l2.2 3M13.6 4.5l2.2 3"/>',
    platforms: '<rect x="3" y="4.5" width="18" height="12" rx="1.4"/><path d="M8.5 20h7M12 16.5V20"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.8 1.8M16.7 16.7l1.8 1.8M5.5 18.5l1.8-1.8M16.7 7.3l1.8-1.8"/>',
    select: '<path d="M6 3.5l12 7.6-5.3 1.3 3.1 6.1-2.4 1.2-3.1-6.1L6 17.4z" fill="currentColor" stroke="none"/>',
    move: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
    rotate: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.6 3.6v4.2h-4.2"/>',
    scale: '<rect x="3.5" y="10.5" width="10" height="10" rx="1"/><path d="M11 3.5h9.5V13M20.5 3.5l-7 7"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/>',
    local: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/>',
    grid: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
    angle: '<path d="M4 19.5h16M4 19.5L16.5 6"/><path d="M11 19.5a7 7 0 0 0-2.2-5.1"/>',
    snapscale: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="2.4 2"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
    camera: '<path d="M4 7.5h3.2l1.6-2.5h6.4l1.6 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    eyeoff: '<path d="M3.5 3.5l17 17"/><path d="M9.8 5.8A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.2 7.4C3.8 9.1 2.5 12 2.5 12s3.5 6.5 9.5 6.5c1.4 0 2.7-.3 3.8-.9"/>',
    bulb: '<path d="M9 17.5h6M9.8 20.5h4.4"/><path d="M12 3.5a6 6 0 0 0-3.6 10.8c.6.5.6 1.2.6 1.7v1.5h6V16c0-.5 0-1.2.6-1.7A6 6 0 0 0 12 3.5z"/>',
    spot: '<path d="M8 4h8l-1.5 5h-5z"/><path d="M9.5 9L5 20h14L14.5 9"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    skyatm: '<path d="M3 17a9 9 0 0 1 18 0"/><path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M2 20h20"/>',
    skylight: '<path d="M7 17h10a4 4 0 0 0 .4-8 5.6 5.6 0 0 0-10.8 1.4A3.4 3.4 0 0 0 7 17z"/><path d="M9 20.5l-.8 1.5M12.5 20.5l-.8 1.5M16 20.5l-.8 1.5"/>',
    fog: '<path d="M3 8h13M6 12h15M3 16h12M8 20h10"/>',
    flag: '<path d="M6 21V4"/><path d="M6 4.5h11l-2.4 3.7L17 12H6"/>',
    trigger: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 2.2"/><path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none"/>',
    actor: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
    pawn: '<circle cx="12" cy="6.5" r="3"/><path d="M6.5 21v-4.5a5.5 5.5 0 0 1 11 0V21"/>',
    character: '<circle cx="12" cy="5" r="2.4"/><path d="M12 7.6v7M12 14.6l-3.5 6M12 14.6l3.5 6M6.5 10.5l5.5-1.4 5.5 1.4"/>',
    search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    filter: '<path d="M3.5 5h17l-6.7 8v6l-3.6-1.8V13z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    persp: '<path d="M3 18l6-12h6l6 12z"/><path d="M5.5 13h13M12 6v12"/>',
    lit: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" stroke="none"/>',
    show: '<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>',
    material: '<circle cx="12" cy="12" r="8"/><path d="M8 9.5a4.6 4.6 0 0 1 3.6-2.3" stroke-width="2.4"/>',
    map: '<path d="M3.5 6.5l5.5-2.5 6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    drawer: '<rect x="3" y="4" width="18" height="16" rx="1.6"/><path d="M3 13h18M9.5 16.5h5"/>',
    log: '<rect x="3.5" y="4" width="17" height="16" rx="1.6"/><path d="M7 8.5h10M7 12h10M7 15.5h6"/>',
    cmd: '<path d="M5 8l4 4-4 4M11 16h8"/>',
    undo: '<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9.5a5 5 0 0 1 0 10H11"/>',
    redo: '<path d="M15 7l4.5 4.5L15 16"/><path d="M19 11.5H9.5a5 5 0 0 0 0 10H13"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.6h5V7M6.5 7l1 13h9l1-13"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="1.6"/><path d="M16 8V5.6A1.6 1.6 0 0 0 14.4 4H5.6A1.6 1.6 0 0 0 4 5.6v8.8A1.6 1.6 0 0 0 5.6 16H8"/>',
    focus: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="2.6"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="1.6"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    prop: '<path d="M5 10h14v3H5zM7 13v7M17 13v7M8 10V6.5h8V10"/>',
    rock: '<path d="M3.5 17l3-7.5 5-3.5 5.5 2 3.5 6-2.5 4.5H6z"/>',
    tree: '<path d="M12 3l6 9h-3.5l4 5.5H5.5l4-5.5H6z"/><path d="M12 17.5V21"/>',
    import: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    world: '<circle cx="12" cy="12" r="8.5"/><path d="M5.5 7.5c2 1 3 .3 4.5 2s-.6 3.2 1 4.6 3.4.2 3.6 3.4M14 4c-.5 1.6.6 2.6 2 3s3 0 3.5 1.6"/>',
    joystick: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none"/>',
    up: '<path d="M6 14l6-6 6 6"/>',
    fire: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>',
    rebuild: '<path d="M4.5 12a7.5 7.5 0 0 1 12.8-5.3L20 9.4"/><path d="M20 4.5v4.9h-4.9"/><path d="M19.5 12a7.5 7.5 0 0 1-12.8 5.3L4 14.6"/><path d="M4 19.5v-4.9h4.9"/>',
    package: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9M8 5.3l8 4.5"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.8"/><circle cx="12" cy="16.8" r=".9" fill="currentColor" stroke="none"/>',
    door: '<path d="M6 21V3.5h12V21M3.5 21h17"/><circle cx="15" cy="12.5" r=".9" fill="currentColor"/>',
    sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  };
  const ic = (n, s, extra) => `<svg viewBox="0 0 24 24" width="${s || 16}" height="${s || 16}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"${extra ? " " + extra : ""}>${IC[n] || ""}</svg>`;
  // The "U" mark in a circle (original vector drawing, also used for assets/unreal.svg).
  const U_PATH = "M70 92C81 74 98 63 113 65c5 1 8 5 8 12v73c0 11 5 17 14 17 7 0 12-3 16-9V97c0-6-3-10-8-12l28-25c6 5 9 11 9 19v99c0 7 3 11 9 14-11 5-21 7-32 6-3-5-5-10-6-17-8 10-18 15-30 15-17 0-28-11-28-31V98c0-6-3-9-8-9-3 0-6 1-10 3z";
  function logoSvg(size, opts) {
    opts = opts || {};
    const fg = opts.fg || "#fff", bg = opts.bg || "#0e0e0e";
    return `<svg viewBox="0 0 256 256" width="${size}" height="${size}" aria-hidden="true" focusable="false"><circle cx="128" cy="128" r="122" fill="${bg}"/><circle cx="128" cy="128" r="110" fill="none" stroke="${fg}" stroke-width="7"/><path d="${U_PATH}" fill="${fg}"/></svg>`;
  }

  // =====================================================================
  //  Starter Content: materials, shapes, props
  // =====================================================================
  const MATS = {
    M_Basic_Wall: { color: "#d2d2d2", rough: 0.72, metal: 0 },
    M_Basic_Floor: { color: "#8c9196", rough: 0.85, metal: 0, tex: "grid" },
    M_Prototype_Grid: { color: "#9aa4ae", rough: 0.8, metal: 0, tex: "grid" },
    M_Brick_Clay_New: { color: "#b4634a", rough: 0.88, metal: 0, tex: "brick" },
    M_Concrete_Tiles: { color: "#a19e98", rough: 0.9, metal: 0, tex: "tiles" },
    M_Wood_Oak: { color: "#a8743f", rough: 0.62, metal: 0, tex: "wood" },
    M_Ground_Grass: { color: "#4f7f33", rough: 0.95, metal: 0, tex: "noise" },
    M_Rock_Slate: { color: "#6b7078", rough: 0.9, metal: 0, tex: "noise" },
    M_CobbleStone: { color: "#7a746b", rough: 0.92, metal: 0, tex: "tiles" },
    M_Metal_Gold: { color: "#ffc45a", rough: 0.22, metal: 1 },
    M_Metal_Chrome: { color: "#f0f0f0", rough: 0.06, metal: 1 },
    M_Metal_Copper: { color: "#d98a5e", rough: 0.3, metal: 1 },
    M_Metal_Brushed_Nickel: { color: "#b9b6ae", rough: 0.4, metal: 1 },
    M_Plastic_Red: { color: "#c8261f", rough: 0.35, metal: 0 },
    M_Plastic_Blue: { color: "#2059c8", rough: 0.35, metal: 0 },
    M_Ceramic_Checker: { color: "#e8e8e8", rough: 0.3, metal: 0, tex: "checker" },
    M_Glass: { color: "#cfe9ff", rough: 0.04, metal: 0, opacity: 0.32 },
    M_Emissive_Blue: { color: "#0c1626", rough: 0.5, metal: 0, emissive: "#2f8cff", emissiveIntensity: 6 },
    M_Emissive_Orange: { color: "#26160c", rough: 0.5, metal: 0, emissive: "#ff7a1a", emissiveIntensity: 6 },
    M_Mannequin: { color: "#b8bcc2", rough: 0.45, metal: 0.1 },
  };
  const DEFAULT_MAT = "M_Basic_Wall";
  function matFrom(name, over) {
    const m = MATS[name] || MATS[DEFAULT_MAT];
    return Object.assign({ name: MATS[name] ? name : DEFAULT_MAT, color: m.color, rough: m.rough, metal: m.metal || 0, emissive: m.emissive || "#000000", emissiveIntensity: m.emissiveIntensity || 0, tex: m.tex || "", opacity: m.opacity == null ? 1 : m.opacity }, over || {});
  }
  const SHAPES = {
    cube: { label: "Cube", asset: "Shape_Cube", icon: "cube" },
    sphere: { label: "Sphere", asset: "Shape_Sphere", icon: "sphere" },
    cylinder: { label: "Cylinder", asset: "Shape_Cylinder", icon: "cylinder" },
    cone: { label: "Cone", asset: "Shape_NarrowCapsule", icon: "cone" },
    plane: { label: "Plane", asset: "Shape_Plane", icon: "plane" },
    wedge: { label: "Wedge", asset: "Shape_Wedge_A", icon: "wedge" },
    stairs: { label: "Stairs", asset: "SM_Stairs", icon: "stairs" },
    torus: { label: "Torus", asset: "Shape_Torus", icon: "torus" },
    pipe: { label: "Pipe", asset: "Shape_Pipe", icon: "cylinder" },
  };
  SHAPES.cone.asset = "Shape_Cone";
  const PROPS = {
    table: { label: "SM_TableRound", icon: "prop", mat: "M_Wood_Oak" },
    chair: { label: "SM_Chair", icon: "prop", mat: "M_Wood_Oak" },
    lamp: { label: "SM_Lamp_Ceiling", icon: "bulb", mat: "M_Metal_Brushed_Nickel" },
    rock: { label: "SM_Rock", icon: "rock", mat: "M_Rock_Slate" },
    bush: { label: "SM_Bush", icon: "tree", mat: "M_Ground_Grass" },
    barrel: { label: "SM_Barrel", icon: "cylinder", mat: "M_Metal_Copper" },
    crate: { label: "SM_Crate", icon: "cube", mat: "M_Wood_Oak" },
    pillar: { label: "SM_Pillar_Frame", icon: "cylinder", mat: "M_Concrete_Tiles" },
    statue: { label: "SM_Statue", icon: "torus", mat: "M_Metal_Gold" },
    door: { label: "SM_DoorFrame", icon: "door", mat: "M_Basic_Wall" },
  };
  // Actor classes the editor knows how to place.
  const CLASSES = {
    StaticMeshActor: { label: "Static Mesh Actor", icon: "cube" },
    PointLight: { label: "Point Light", icon: "bulb" },
    SpotLight: { label: "Spot Light", icon: "spot" },
    DirectionalLight: { label: "Directional Light", icon: "sun" },
    SkyLight: { label: "Sky Light", icon: "skylight" },
    SkyAtmosphere: { label: "Sky Atmosphere", icon: "skyatm" },
    ExponentialHeightFog: { label: "Exponential Height Fog", icon: "fog" },
    PlayerStart: { label: "Player Start", icon: "flag" },
    TriggerBox: { label: "Trigger Box", icon: "trigger" },
  };
  const isLight = (t) => t === "PointLight" || t === "SpotLight" || t === "DirectionalLight";

  // =====================================================================
  //  Actor factory + level templates
  // =====================================================================
  function mkActor(type, o) {
    o = o || {};
    const a = { id: o.id || uid(), type, name: o.name || type, pos: o.pos || [0, 0, 0], rot: o.rot || [0, 0, 0], scl: o.scl || [1, 1, 1], hidden: !!o.hidden, folder: o.folder || "" };
    if (type === "StaticMeshActor") {
      a.shape = o.shape || "cube"; a.prop = o.prop || ""; a.mobility = o.mobility || "Static";
      a.mat = matFrom(o.matName || (a.prop && PROPS[a.prop] ? PROPS[a.prop].mat : DEFAULT_MAT), o.mat);
      a.physics = Object.assign({ simulate: false, mass: 0, gravity: true, damping: 0.05 }, o.physics || {});
      a.comps = Object.assign({}, o.comps || {});
      a.castShadow = o.castShadow !== false;
    } else if (type === "PointLight" || type === "SpotLight") {
      a.light = Object.assign({ intensity: type === "SpotLight" ? 8000 : 5000, color: "#fff4e0", radius: 1000, inner: 0, outer: 44, shadows: false }, o.light || {});
    } else if (type === "DirectionalLight") {
      a.light = Object.assign({ intensity: 10, color: "#fff6ea", shadows: true, atmosphereSun: true }, o.light || {});
    } else if (type === "SkyLight") {
      a.light = Object.assign({ intensity: 1, color: "#ffffff" }, o.light || {});
    } else if (type === "SkyAtmosphere") {
      a.sky = Object.assign({ turbidity: 2, rayleigh: 3, mie: 0.005 }, o.sky || {});
    } else if (type === "ExponentialHeightFog") {
      a.fog = Object.assign({ density: 0.02, color: "#b9cbe0", enabled: true }, o.fog || {});
    } else if (type === "TriggerBox") {
      a.trigger = Object.assign({ action: "print", text: "Hello", launch: 1200 }, o.trigger || {});
    }
    return a;
  }
  const PAWNS = { third: "BP_ThirdPersonCharacter", first: "BP_FirstPersonCharacter", topdown: "BP_TopDownCharacter", spectator: "DefaultPawn (Spectator)" };
  function baseLighting(o) {
    o = o || {};
    return [
      mkActor("DirectionalLight", { name: "DirectionalLight", folder: "Lighting", pos: [0, 12, 0], rot: [0, o.sunYaw == null ? -38 : o.sunYaw, o.sunPitch == null ? -42 : o.sunPitch] }),
      mkActor("SkyAtmosphere", { name: "SkyAtmosphere", folder: "Lighting", pos: [0, 2, 0] }),
      mkActor("SkyLight", { name: "SkyLight", folder: "Lighting", pos: [0, 3, 0] }),
      mkActor("ExponentialHeightFog", { name: "ExponentialHeightFog", folder: "Lighting", pos: [0, 1, 0], fog: { density: o.fog == null ? 0.012 : o.fog } }),
    ];
  }
  const SM = (name, shape, pos, scl, matName, extra) => mkActor("StaticMeshActor", Object.assign({ name, shape, pos, scl, matName }, extra || {}));
  function nameUniq(actors, base) {
    const names = new Set(actors.map((a) => a.name)); if (!names.has(base)) return base;
    let i = 1; while (names.has(base + i)) i++; return base + i;
  }
  const TEMPLATES = {
    blank: { label: "Blank", level: "Lvl_Blank", desc: "A clean empty project with no code and default settings.", pawn: "spectator" },
    third: { label: "Third Person", level: "Lvl_ThirdPerson", desc: "A third-person character with a follow camera. Move with WASD or the touch stick and jump with Space.", pawn: "third" },
    first: { label: "First Person", level: "Lvl_FirstPerson", desc: "A first-person character that fires physics projectiles at stacks of cubes.", pawn: "first" },
    topdown: { label: "Top Down", level: "Lvl_TopDown", desc: "A character seen from above. Click or tap the floor to move there.", pawn: "topdown" },
  };
  function templateLevel(t) {
    const L = { name: (TEMPLATES[t] || TEMPLATES.blank).level, actors: [], settings: { pawn: (TEMPLATES[t] || TEMPLATES.blank).pawn, killZ: -20, gravity: -9.8 }, blueprint: { beginPlay: { enabled: false, text: "Hello" } } };
    const A = L.actors;
    if (t === "blank") {
      A.push(...baseLighting({ fog: 0.008 }));
      A.push(SM("Floor", "cube", [0, -0.25, 0], [20, 0.5, 20], "M_Basic_Floor"));
      A.push(mkActor("PlayerStart", { name: "PlayerStart", pos: [0, 0.92, 4], rot: [0, 90, 0] }));
      L.blueprint.beginPlay = { enabled: true, text: "Hello" };
    } else if (t === "third") {
      A.push(...baseLighting({}));
      A.push(SM("Floor", "cube", [0, -0.5, 0], [44, 1, 44], "M_Prototype_Grid", { folder: "ArenaGeometry" }));
      const wall = (n, p, s) => A.push(SM(n, "cube", p, s, "M_Basic_Wall", { folder: "ArenaGeometry" }));
      wall("Wall_N", [0, 1, -22], [44, 2, 1]); wall("Wall_S", [0, 1, 22], [44, 2, 1]);
      wall("Wall_E", [22, 1, 0], [1, 2, 44]); wall("Wall_W", [-22, 1, 0], [1, 2, 44]);
      const blk = (n, p, s, m) => A.push(SM(n, "cube", p, s, m || "M_Basic_Wall", { folder: "ArenaGeometry" }));
      blk("Block_1", [-9, 1.5, -9], [6, 3, 6]); blk("Block_2", [-9, 1.5, -2.75], [6, 3, 6.5], "M_Concrete_Tiles");
      blk("Block_3", [9, 2, -10], [4, 4, 4]); blk("Platform", [11, 1, 3], [8, 2, 8]);
      A.push(SM("Ramp", "wedge", [5.5, 1, 3], [3, 2, 8], "M_Basic_Wall", { folder: "ArenaGeometry", rot: [0, 180, 0] }));
      A.push(SM("Stairs", "stairs", [-9, 1.5, 3.5], [6, 3, 6], "M_Basic_Wall", { folder: "ArenaGeometry", rot: [0, -90, 0] }));
      A.push(SM("Pillar_1", "cylinder", [0, 2, -12], [1.4, 4, 1.4], "M_Concrete_Tiles", { folder: "ArenaGeometry" }));
      const cube = (n, p, s) => A.push(SM(n, "cube", p, [s, s, s], "M_Plastic_Blue", { mobility: "Movable", physics: { simulate: true, mass: 40 * s * s * s } }));
      cube("PhysicsCube_1", [2, 0.5, -4], 1); cube("PhysicsCube_2", [3.2, 0.5, -4.2], 1); cube("PhysicsCube_3", [2.6, 1.5, -4.1], 1);
      cube("PhysicsCube_4", [-3, 0.4, -7], 0.8); cube("PhysicsCube_5", [6, 0.6, -6], 1.2);
      A.push(SM("Ball", "sphere", [-2, 0.6, 2.5], [1.2, 1.2, 1.2], "M_Plastic_Red", { mobility: "Movable", physics: { simulate: true, mass: 20 } }));
      A.push(SM("Spinner", "torus", [0, 3, -12], [2, 2, 2], "M_Metal_Gold", { mobility: "Movable", comps: { rotating: { rate: [0, 90, 0] } } }));
      A[A.length - 1].pos = [0, 4.6, -12];
      A.push(mkActor("TriggerBox", { name: "JumpPad", pos: [-1, 0.5, 8], scl: [2, 1, 2], trigger: { action: "launch", text: "Boing!", launch: 1100 } }));
      A.push(SM("JumpPad_Mesh", "cylinder", [-1, 0.05, 8], [2, 0.1, 2], "M_Emissive_Blue"));
      A.push(mkActor("PlayerStart", { name: "PlayerStart", pos: [0, 0.92, 6], rot: [0, 90, 0] }));
      L.blueprint.beginPlay = { enabled: true, text: "Hello" };
    } else if (t === "first") {
      A.push(...baseLighting({ sunPitch: -50, sunYaw: 30 }));
      A.push(SM("Floor", "cube", [0, -0.5, 0], [36, 1, 36], "M_Prototype_Grid", { folder: "ArenaGeometry" }));
      const wall = (n, p, s) => A.push(SM(n, "cube", p, s, "M_Basic_Wall", { folder: "ArenaGeometry" }));
      wall("Wall_N", [0, 2, -18], [36, 4, 1]); wall("Wall_S", [0, 2, 18], [36, 4, 1]);
      wall("Wall_E", [18, 2, 0], [1, 4, 36]); wall("Wall_W", [-18, 2, 0], [1, 4, 36]);
      A.push(SM("Block_1", "cube", [-8, 1, -8], [4, 2, 4], "M_Basic_Wall", { folder: "ArenaGeometry" }));
      A.push(SM("Block_2", "cube", [9, 1.5, 6], [3, 3, 8], "M_Basic_Wall", { folder: "ArenaGeometry" }));
      let n = 1;
      const stack = (x, z, rows) => { for (let r = 0; r < rows; r++) for (let i = 0; i < rows - r; i++) A.push(SM("CubeStack_" + n++, "cube", [x + (i - (rows - r - 1) / 2) * 0.82, 0.4 + r * 0.8, z], [0.8, 0.8, 0.8], r % 2 ? "M_Plastic_Red" : "M_Plastic_Blue", { mobility: "Movable", physics: { simulate: true, mass: 10 } })); };
      stack(0, -8, 4); stack(6, -4, 3); stack(-6, -2, 3);
      A.push(mkActor("PlayerStart", { name: "PlayerStart", pos: [0, 0.92, 8], rot: [0, 90, 0] }));
    } else if (t === "topdown") {
      A.push(...baseLighting({ sunPitch: -55, sunYaw: -20, fog: 0.004 }));
      A.push(SM("Floor", "cube", [0, -0.5, 0], [40, 1, 40], "M_Prototype_Grid", { folder: "ArenaGeometry" }));
      const blk = (n, p, s, m) => A.push(SM(n, "cube", p, s, m || "M_Basic_Wall", { folder: "ArenaGeometry" }));
      blk("Block_1", [-6, 1, -6], [4, 2, 4]); blk("Block_2", [7, 1, -3], [3, 2, 6]); blk("Block_3", [-3, 0.5, 7], [8, 1, 2]);
      blk("Wall_N", [0, 1, -20], [40, 2, 1]); blk("Wall_S", [0, 1, 20], [40, 2, 1]); blk("Wall_E", [20, 1, 0], [1, 2, 40]); blk("Wall_W", [-20, 1, 0], [1, 2, 40]);
      A.push(SM("Pillar_1", "cylinder", [5, 1.5, 7], [1.5, 3, 1.5], "M_Concrete_Tiles"));
      A.push(SM("Rock_1", "cube", [-10, 0.5, 2], [1, 1, 1], "M_Rock_Slate", { prop: "rock", scl: [2, 2, 2] }));
      A.push(SM("Bush_1", "cube", [10, 0, 9], [1.5, 1.5, 1.5], "M_Ground_Grass", { prop: "bush" }));
      A.push(SM("Crate_1", "cube", [2, 0.5, -8], [1, 1, 1], "M_Wood_Oak", { prop: "crate", mobility: "Movable", physics: { simulate: true, mass: 30 } }));
      A.push(mkActor("PointLight", { name: "PointLight", pos: [5, 3.5, 7], light: { color: "#ffb070", intensity: 6000, radius: 900 } }));
      A.push(mkActor("PlayerStart", { name: "PlayerStart", pos: [0, 0.92, 0], rot: [0, 90, 0] }));
    }
    return L;
  }
  function emptyLevel(name) { return { name: name || "Untitled", actors: [], settings: { pawn: "spectator", killZ: -20, gravity: -9.8 }, blueprint: { beginPlay: { enabled: false, text: "Hello" } } }; }
  function basicLevel(name) { const L = templateLevel("blank"); L.name = name || "NewMap"; L.blueprint.beginPlay.enabled = false; return L; }
  function normalizeLevel(L) {
    if (!L || typeof L !== "object" || !Array.isArray(L.actors)) return null;
    const out = { name: String(L.name || "Untitled").slice(0, 60), actors: [], settings: Object.assign({ pawn: "spectator", killZ: -20, gravity: -9.8 }, L.settings || {}), blueprint: { beginPlay: Object.assign({ enabled: false, text: "Hello" }, (L.blueprint && L.blueprint.beginPlay) || {}) } };
    if (!PAWNS[out.settings.pawn]) out.settings.pawn = "spectator";
    L.actors.forEach((a) => {
      if (!a || !CLASSES[a.type]) return;
      const v3 = (x, d) => (Array.isArray(x) && x.length === 3 ? x.map((n, i) => num(n, d[i])) : d.slice());
      const n = mkActor(a.type, Object.assign({}, a, { matName: a.mat && a.mat.name }));
      n.pos = v3(a.pos, [0, 0, 0]); n.rot = v3(a.rot, [0, 0, 0]); n.scl = v3(a.scl, [1, 1, 1]);
      n.name = String(a.name || a.type).slice(0, 64); n.id = String(a.id || uid());
      if (a.type === "StaticMeshActor") { if (!SHAPES[n.shape]) n.shape = "cube"; if (n.prop && !PROPS[n.prop]) n.prop = ""; }
      out.actors.push(n);
    });
    return out;
  }

  // =====================================================================
  //  Procedural textures (grayscale, tinted by the material colour) + geometry
  // =====================================================================
  const texCache = {};
  function makeTexCanvas(kind) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    let seed = 1337; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    if (kind === "grid") {
      g.fillStyle = "#e4e4e4"; g.fillRect(0, 0, 256, 256);
      g.fillStyle = "#d6d6d6"; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
      g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 1;
      for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, 256); g.moveTo(0, i + 0.5); g.lineTo(256, i + 0.5); g.stroke(); }
      g.strokeStyle = "rgba(0,0,0,.42)"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, 253, 253);
    } else if (kind === "brick") {
      g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) {
        const x = i * 64 + (r % 2 ? 32 : 0) + 2, y = r * 32 + 2, v = 200 + Math.floor(rnd() * 55);
        g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 60, 28);
      }
    } else if (kind === "tiles") {
      g.fillStyle = "#9a9a9a"; g.fillRect(0, 0, 256, 256);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) { const v = 205 + Math.floor(rnd() * 45); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(i * 64 + 2, r * 64 + 2, 60, 60); }
    } else if (kind === "wood") {
      for (let y = 0; y < 256; y++) { const v = 190 + Math.floor(40 * Math.sin(y * 0.21 + Math.sin(y * 0.05) * 3) + rnd() * 18); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 256, 1); }
      g.fillStyle = "rgba(0,0,0,.25)"; for (let i = 0; i < 4; i++) g.fillRect(0, i * 64, 256, 2);
    } else if (kind === "checker") {
      for (let r = 0; r < 8; r++) for (let i = 0; i < 8; i++) { g.fillStyle = (r + i) % 2 ? "#ffffff" : "#3a3a3a"; g.fillRect(i * 32, r * 32, 32, 32); }
    } else {
      const d = g.createImageData(256, 256);
      for (let i = 0; i < d.data.length; i += 4) { const v = 170 + rnd() * 85; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0);
    }
    return c;
  }
  function getTex(T, kind) {
    if (!kind) return null;
    if (!texCache[kind]) {
      const t = new T.CanvasTexture(makeTexCanvas(kind));
      t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      texCache[kind] = t;
    }
    return texCache[kind];
  }
  // Box-projected UVs in metres (one texture tile per metre), so textures keep their size when an actor is scaled.
  function worldUV(geo, scl, tile) {
    const p = geo.attributes.position, n = geo.attributes.normal; if (!p || !n) return;
    let uv = geo.attributes.uv; if (!uv || uv.count !== p.count) { uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2); geo.setAttribute("uv", uv); }
    const k = 1 / (tile || 1);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * scl[0], y = p.getY(i) * scl[1], z = p.getZ(i) * scl[2];
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, x * k, z * k); else if (ax >= az) uv.setXY(i, z * k, y * k); else uv.setXY(i, x * k, y * k);
    }
    uv.needsUpdate = true;
  }
  function polyGeo(T, verts, faces) {
    const pos = [];
    faces.forEach((f) => { for (let i = 1; i < f.length - 1; i++) [f[0], f[i], f[i + 1]].forEach((k) => pos.push(verts[k][0], verts[k][1], verts[k][2])); });
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    return g;
  }
  const WEDGE_V = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5]];
  const WEDGE_F = [[0, 1, 2, 3], [0, 3, 5, 4], [1, 4, 5, 2], [0, 4, 1], [3, 2, 5]];
  // Unit-sized parts per shape: [geometry, offset [x,y,z], size [x,y,z]] — a shape can be several parts (stairs).
  function shapeParts(T, shape) {
    switch (shape) {
      case "sphere": return [[new T.SphereGeometry(0.5, 40, 24)]];
      case "cylinder": return [[new T.CylinderGeometry(0.5, 0.5, 1, 40)]];
      case "cone": return [[new T.ConeGeometry(0.5, 1, 40)]];
      case "plane": return [[new T.BoxGeometry(1, 0.02, 1)]];
      case "wedge": return [[polyGeo(T, WEDGE_V, WEDGE_F)]];
      case "torus": return [[new T.TorusGeometry(0.36, 0.14, 20, 48).rotateX(Math.PI / 2)]];
      case "pipe": { const s = new T.Shape(); s.absarc(0, 0, 0.5, 0, Math.PI * 2, false); const h = new T.Path(); h.absarc(0, 0, 0.36, 0, Math.PI * 2, true); s.holes.push(h); const g = new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 32 }); g.translate(0, 0, -0.5); g.rotateX(Math.PI / 2); return [[g]]; }
      case "stairs": { const out = [], N = 10; for (let i = 0; i < N; i++) { const h = (i + 1) / N; out.push([new T.BoxGeometry(1 / N, h, 1), [0.5 - (i + 0.5) / N, -0.5 + h / 2, 0]]); } return out; }
      default: return [[new T.BoxGeometry(1, 1, 1)]];
    }
  }
  // Props: small assemblies of primitives (unit-ish size, pivot at the base centre lifted so the prop sits on y=-0.5..).
  function propParts(T, prop) {
    const B = (w, h, d, x, y, z) => [new T.BoxGeometry(w, h, d), [x, y, z]];
    const C = (rt, rb, h, x, y, z, seg) => [new T.CylinderGeometry(rt, rb, h, seg || 24), [x, y, z]];
    switch (prop) {
      case "table": return [C(0.55, 0.55, 0.06, 0, 0.22, 0, 40), C(0.06, 0.06, 0.66, 0, -0.14, 0), C(0.3, 0.34, 0.04, 0, -0.48, 0)];
      case "chair": return [B(0.5, 0.06, 0.5, 0, -0.05, 0), B(0.5, 0.55, 0.06, 0, 0.22, -0.22), B(0.05, 0.45, 0.05, -0.21, -0.28, -0.21), B(0.05, 0.45, 0.05, 0.21, -0.28, -0.21), B(0.05, 0.45, 0.05, -0.21, -0.28, 0.21), B(0.05, 0.45, 0.05, 0.21, -0.28, 0.21)];
      case "lamp": return [C(0.18, 0.22, 0.04, 0, -0.48, 0), C(0.025, 0.025, 0.8, 0, -0.06, 0, 12), C(0.12, 0.26, 0.24, 0, 0.36, 0, 32)];
      case "rock": { const g = new T.DodecahedronGeometry(0.5, 1); const p = g.attributes.position; let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; const m = new Map(); for (let i = 0; i < p.count; i++) { const key = p.getX(i).toFixed(3) + p.getY(i).toFixed(3) + p.getZ(i).toFixed(3); if (!m.has(key)) m.set(key, 0.78 + r() * 0.34); const f = m.get(key); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.72, p.getZ(i) * f); } g.computeVertexNormals(); return [[g, [0, -0.14, 0]]]; }
      case "bush": return [[new T.IcosahedronGeometry(0.42, 1), [0, -0.12, 0]], [new T.IcosahedronGeometry(0.3, 1), [0.28, -0.2, 0.1]], [new T.IcosahedronGeometry(0.3, 1), [-0.26, -0.22, -0.08]], [new T.IcosahedronGeometry(0.26, 1), [0.02, 0.16, 0.05]]];
      case "barrel": return [C(0.36, 0.36, 1, 0, 0, 0, 32), C(0.38, 0.38, 0.06, 0, 0.3, 0, 32), C(0.38, 0.38, 0.06, 0, -0.3, 0, 32)];
      case "crate": return [B(1, 1, 1, 0, 0, 0), B(1.02, 0.12, 1.02, 0, 0.44, 0), B(1.02, 0.12, 1.02, 0, -0.44, 0)];
      case "pillar": return [C(0.3, 0.3, 0.86, 0, 0, 0, 24), B(0.8, 0.07, 0.8, 0, 0.465, 0), B(0.8, 0.07, 0.8, 0, -0.465, 0)];
      case "statue": return [B(0.6, 0.3, 0.6, 0, -0.35, 0), [new T.TorusKnotGeometry(0.2, 0.07, 100, 12), [0, 0.18, 0]]];
      case "door": return [B(0.12, 1, 0.2, -0.44, 0, 0), B(0.12, 1, 0.2, 0.44, 0, 0), B(1, 0.12, 0.2, 0, 0.44, 0)];
      default: return [B(1, 1, 1, 0, 0, 0)];
    }
  }

  // Billboard icons (white glyph on a dark disc), drawn from the SVG icon set.
  const iconTexCache = {};
  function iconTexture(T, name, tint, onReady) {
    const key = name + "|" + (tint || "");
    if (iconTexCache[key]) return iconTexCache[key];
    const c = document.createElement("canvas"); c.width = c.height = 96;
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; iconTexCache[key] = t;
    const g = c.getContext("2d");
    g.fillStyle = "rgba(14,14,14,.78)"; g.beginPath(); g.arc(48, 48, 44, 0, Math.PI * 2); g.fill();
    g.strokeStyle = tint || "#ffffff"; g.lineWidth = 3; g.stroke();
    const img = new Image();
    img.onload = () => { try { g.drawImage(img, 18, 18, 60, 60); t.needsUpdate = true; if (onReady) onReady(); } catch (e) {} };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="${tint || "#fff"}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" color="${tint || "#fff"}">${(IC[name] || "").replace(/currentColor/g, tint || "#fff")}</svg>`);
    return t;
  }

  // The UE5 mannequin, roughly: capsule limbs on a simple skeleton (hips, spine, head, arms, legs).
  function makeMannequin(T, color) {
    const mat = new T.MeshStandardMaterial({ color: color || 0xb8bcc2, roughness: 0.42, metalness: 0.12 });
    const dark = new T.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.6, metalness: 0.1 });
    const root = new T.Group(); root.name = "Mannequin";
    const cap = (r, l, m) => { const me = new T.Mesh(new T.CapsuleGeometry(r, l, 6, 14), m || mat); me.castShadow = true; me.receiveShadow = true; return me; };
    const hips = new T.Group(); hips.position.y = 0.95; root.add(hips);
    const torso = cap(0.17, 0.32); torso.position.y = 0.3; torso.scale.set(1.15, 1, 0.8); hips.add(torso);
    const chest = cap(0.19, 0.12); chest.position.y = 0.45; chest.scale.set(1.25, 1, 0.85); hips.add(chest);
    const head = new T.Mesh(new T.SphereGeometry(0.12, 24, 16), mat); head.position.y = 0.78; head.scale.set(0.95, 1.1, 1); head.castShadow = true; hips.add(head);
    const visor = new T.Mesh(new T.SphereGeometry(0.1, 20, 12, -0.9, 1.8, 1.1, 0.7), dark); visor.position.set(0, 0.79, 0.03); visor.rotation.y = 0; hips.add(visor);
    const limb = (parent, x, y, r, l1, l2) => {
      const j1 = new T.Group(); j1.position.set(x, y, 0); parent.add(j1);
      const a = cap(r, l1); a.position.y = -l1 / 2 - r * 0.5; j1.add(a);
      const j2 = new T.Group(); j2.position.y = -l1 - r; j1.add(j2);
      const b = cap(r * 0.85, l2); b.position.y = -l2 / 2 - r * 0.4; j2.add(b);
      return { j1, j2 };
    };
    const armL = limb(hips, 0.27, 0.6, 0.055, 0.22, 0.22), armR = limb(hips, -0.27, 0.6, 0.055, 0.22, 0.22);
    const legL = limb(hips, 0.1, 0.02, 0.075, 0.34, 0.36), legR = limb(hips, -0.1, 0.02, 0.075, 0.34, 0.36);
    armL.j1.rotation.z = 0.12; armR.j1.rotation.z = -0.12;
    root.userData.rig = { hips, armL, armR, legL, legR, head };
    return root;
  }
  function animateMannequin(m, phase, speed, air) {
    const r = m.userData.rig; if (!r) return;
    const s = clamp(speed / 5, 0, 1.3), sw = Math.sin(phase) * 0.75 * s;
    if (air) { r.legL.j1.rotation.x = -0.6; r.legR.j1.rotation.x = 0.3; r.legL.j2.rotation.x = 0.9; r.legR.j2.rotation.x = 0.4; r.armL.j1.rotation.x = -1.2; r.armR.j1.rotation.x = -1.2; r.hips.position.y = 0.95; return; }
    r.legL.j1.rotation.x = sw; r.legR.j1.rotation.x = -sw;
    r.legL.j2.rotation.x = Math.max(0, -Math.sin(phase - 0.9)) * 1.1 * s; r.legR.j2.rotation.x = Math.max(0, Math.sin(phase - 0.9)) * 1.1 * s;
    r.armL.j1.rotation.x = -sw * 0.8; r.armR.j1.rotation.x = sw * 0.8;
    r.armL.j2.rotation.x = -0.35 * s; r.armR.j2.rotation.x = -0.35 * s;
    r.hips.position.y = 0.95 - Math.abs(Math.sin(phase)) * 0.04 * s;
    r.hips.rotation.y = Math.sin(phase) * 0.08 * s;
  }

  // =====================================================================
  //  Scalability (UE "Engine Scalability Settings")
  // =====================================================================
  const QUALITY = {
    low: { label: "Low", dpr: 1, shadows: 0, soft: false, bloom: false, msaa: 0 },
    medium: { label: "Medium", dpr: 1.25, shadows: 1024, soft: false, bloom: false, msaa: 0 },
    high: { label: "High", dpr: 1.5, shadows: 2048, soft: true, bloom: true, msaa: 2 },
    epic: { label: "Epic", dpr: 2, shadows: 2048, soft: true, bloom: true, msaa: 4 },
  };
  const QKEYS = ["low", "medium", "high", "epic"];

  // =====================================================================
  //  World: renderer, sky/atmosphere, sky light (IBL), fog, post-process, actor objects
  //  (shared by the editor viewport, Play In Editor and packaged games)
  // =====================================================================
  function createWorld(T, A, host, opts) {
    opts = opts || {};
    const editor = !!opts.editor;
    const W = { T, A, editor, quality: QUALITY[opts.quality] ? opts.quality : "epic", viewMode: "lit", show: { grid: false, icons: true, fog: true, bloom: true, shadows: true, stats: false }, overlayOn: editor, selectedId: null, gameView: false };
    const renderer = new T.WebGLRenderer({ antialias: !A.EffectComposer, powerPreference: "high-performance" });
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.58;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const canvas = renderer.domElement; canvas.className = "ue-canvas"; canvas.setAttribute("tabindex", "-1"); host.appendChild(canvas);
    const scene = new T.Scene(), overlay = new T.Scene();
    const camera = new T.PerspectiveCamera(60, 1, 0.05, 9000); camera.rotation.order = "YXZ";
    let sky = null, envSky = null;
    // three's Sky is pale under ACES; push its saturation towards UE's deeper "SkyAtmosphere" blue.
    const patchSky = (sk, sat) => { const m = sk.material; m.fragmentShader = m.fragmentShader.replace("gl_FragColor = vec4( retColor, 1.0 );", "float ueLum = dot( retColor, vec3( 0.2126, 0.7152, 0.0722 ) ); retColor = max( mix( vec3( ueLum ), retColor, " + sat + " ), 0.0 ) * vec3( 0.84, 0.95, 1.14 ); gl_FragColor = vec4( retColor, 1.0 );"); m.needsUpdate = true; return sk; };
    if (A.Sky) { sky = patchSky(new A.Sky(), "2.1"); sky.scale.setScalar(5000); sky.name = "__sky"; scene.add(sky); }
    const envScene = new T.Scene(); if (A.Sky) { envSky = patchSky(new A.Sky(), "1.5"); envSky.scale.setScalar(60); envScene.add(envSky); }
    const hemi = new T.HemisphereLight(0xcfdcff, 0x4a4036, 0); scene.add(hemi);
    const pmrem = new T.PMREMGenerator(renderer); let envRT = null, envTimer = 0, envKey = "";
    const grid = new T.GridHelper(200, 200, 0x6a6a6a, 0x3c3c3c); grid.position.y = 0.003; grid.visible = false; grid.userData.editorOnly = true; scene.add(grid);
    const objs = new Map();
    const focus = new T.Vector3();
    let level = null, env = { skyLight: 1, sunDir: new T.Vector3(-0.5, -0.7, -0.4).normalize() };
    W.renderer = renderer; W.scene = scene; W.overlay = overlay; W.camera = camera; W.canvas = canvas; W.objs = objs; W.focus = focus;

    // ---------- post-processing ----------
    let composer = null, outline = null, bloom = null, size = { w: 1, h: 1, dpr: 1 };
    function buildComposer() {
      if (composer) { try { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); } catch (e) {} try { if (outline) outline.dispose(); if (bloom) bloom.dispose(); } catch (e) {} composer = outline = bloom = null; }
      if (!A.EffectComposer || !A.RenderPass || !A.OutputPass) return;
      const q = QUALITY[W.quality];
      let rt; try { rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: q.msaa }); } catch (e) { rt = undefined; }
      composer = new A.EffectComposer(renderer, rt);
      composer.addPass(new A.RenderPass(scene, camera));
      if (A.OutlinePass && editor) {
        outline = new A.OutlinePass(new T.Vector2(4, 4), scene, camera);
        outline.visibleEdgeColor.set("#ffb22e"); outline.hiddenEdgeColor.set("#b8650f"); outline.edgeStrength = 6; outline.edgeThickness = 1.2; outline.edgeGlow = 0; outline.pulsePeriod = 0;
        composer.addPass(outline);
      }
      if (A.UnrealBloomPass) { bloom = new A.UnrealBloomPass(new T.Vector2(4, 4), 0.42, 0.45, 2.6); composer.addPass(bloom); }
      composer.addPass(new A.OutputPass());
      applyQuality(); resize(true);
    }
    function applyQuality() {
      const q = QUALITY[W.quality];
      renderer.shadowMap.type = q.soft ? T.PCFSoftShadowMap : T.PCFShadowMap;
      renderer.shadowMap.enabled = q.shadows > 0 && W.show.shadows;
      if (bloom) bloom.enabled = q.bloom && W.show.bloom && W.viewMode === "lit";
      objs.forEach((r) => { if (r.light && r.light.isDirectionalLight && r.light.shadow) { const s = q.shadows || 512; if (r.light.shadow.mapSize.x !== s) { r.light.shadow.mapSize.set(s, s); if (r.light.shadow.map) { r.light.shadow.map.dispose(); r.light.shadow.map = null; } } } });
      scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
    }
    W.setQuality = (k) => { if (!QUALITY[k]) return; const msaaChanged = QUALITY[k].msaa !== QUALITY[W.quality].msaa; W.quality = k; if (msaaChanged) buildComposer(); else { applyQuality(); resize(true); } };
    W.setShow = (k, v) => { W.show[k] = !!v; if (k === "grid") grid.visible = !!v && !W.gameView && editor; applyQuality(); updateEnv(); };
    function resize(force) {
      const w = Math.max(1, host.clientWidth | 0), h = Math.max(1, host.clientHeight | 0);
      const dpr = Math.min(QUALITY[W.quality].dpr, window.devicePixelRatio || 1, 2) * (W.screenPct || 1);
      if (!force && w === size.w && h === size.h && dpr === size.dpr) return false;
      size = { w, h, dpr };
      renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      if (composer) { composer.setPixelRatio(dpr); composer.setSize(w, h); }
      return true;
    }
    W.resize = resize;

    // ---------- materials ----------
    function makeMaterial(m, scl) {
      const vm = W.viewMode, tex = getTex(T, m.tex);
      if (vm === "wireframe") return new T.MeshBasicMaterial({ color: new T.Color(m.color).lerp(new T.Color(0x4a9eff), 0.55), wireframe: true });
      if (vm === "unlit") return new T.MeshBasicMaterial({ color: m.color, map: tex, transparent: m.opacity < 1, opacity: m.opacity });
      if (vm === "lighting") return new T.MeshStandardMaterial({ color: 0xbdbdbd, roughness: 0.65, metalness: 0, envMapIntensity: env.skyLight });
      const mat = new T.MeshStandardMaterial({ color: m.color, roughness: clamp(m.rough, 0, 1), metalness: clamp(m.metal, 0, 1), map: tex, emissive: m.emissive || "#000000", emissiveIntensity: m.emissiveIntensity || 0, transparent: m.opacity < 1, opacity: clamp(m.opacity, 0.02, 1), envMapIntensity: env.skyLight });
      if (m.opacity < 1) mat.depthWrite = false;
      return mat;
    }
    function updateMaterial(rec) {
      const a = rec.a, m = a.mat; if (!rec.meshes.length) return;
      const mat = rec.meshes[0].material;
      const key = W.viewMode + "|" + (m.tex || "") + "|" + (m.opacity < 1);
      if (rec.matKey !== key || !mat.isMeshStandardMaterial || W.viewMode !== "lit") {
        const nm = makeMaterial(m); rec.meshes.forEach((me) => { me.material = nm; }); if (mat && mat.dispose) mat.dispose(); rec.matKey = key;
      } else {
        mat.color.set(m.color); mat.roughness = clamp(m.rough, 0, 1); mat.metalness = clamp(m.metal, 0, 1);
        mat.emissive.set(m.emissive || "#000000"); mat.emissiveIntensity = m.emissiveIntensity || 0; mat.opacity = clamp(m.opacity, 0.02, 1); mat.envMapIntensity = env.skyLight;
      }
      if (m.tex) { const k = a.scl.join(","); if (rec.uvKey !== k) { rec.meshes.forEach((me) => worldUV(me.geometry, a.scl, 1)); rec.uvKey = k; } }
    }
    W.setViewMode = (vm) => { W.viewMode = vm; objs.forEach((r) => { r.matKey = ""; updateMaterial(r); }); applyQuality(); updateEnv(); };

    // ---------- actor objects ----------
    const editorMat = (c, o) => new T.LineBasicMaterial(Object.assign({ color: c, transparent: true, opacity: 0.9, depthWrite: false }, o || {}));
    const pickMat = new T.MeshBasicMaterial({ visible: false });
    function circleLine(r, axis, color, seg) {
      const pts = []; seg = seg || 48;
      for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r; pts.push(axis === "x" ? new T.Vector3(0, c, s) : axis === "y" ? new T.Vector3(c, 0, s) : new T.Vector3(c, s, 0)); }
      return new T.Line(new T.BufferGeometry().setFromPoints(pts), editorMat(color));
    }
    function arrow(len, color) {
      const g = new T.Group();
      const pts = [new T.Vector3(0, 0, 0), new T.Vector3(len, 0, 0), new T.Vector3(len, 0, 0), new T.Vector3(len - 0.25, 0.12, 0), new T.Vector3(len, 0, 0), new T.Vector3(len - 0.25, -0.12, 0), new T.Vector3(len, 0, 0), new T.Vector3(len - 0.25, 0, 0.12), new T.Vector3(len, 0, 0), new T.Vector3(len - 0.25, 0, -0.12)];
      g.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), editorMat(color)));
      return g;
    }
    function edOnly(o) { o.traverse((c) => { c.userData.editorOnly = true; }); o.userData.editorOnly = true; return o; }
    function buildActor(a) {
      const rec = { a, root: new T.Group(), meshes: [], pick: [], light: null, icon: null, helper: null, selHelper: null, matKey: "", uvKey: "" };
      const root = rec.root; root.rotation.order = "YZX"; root.userData.actorId = a.id; root.name = a.name;
      if (a.type === "StaticMeshActor") {
        const parts = a.prop ? propParts(T, a.prop) : shapeParts(T, a.shape);
        const mat = makeMaterial(a.mat);
        const body = new T.Group(); root.add(body); rec.body = body;
        parts.forEach((p) => { const me = new T.Mesh(p[0], mat); if (p[1]) me.position.set(p[1][0], p[1][1], p[1][2]); me.castShadow = a.castShadow; me.receiveShadow = true; me.userData.actorId = a.id; body.add(me); rec.meshes.push(me); rec.pick.push(me); });
        rec.matKey = W.viewMode + "|" + (a.mat.tex || "") + "|" + (a.mat.opacity < 1);
      } else if (a.type === "PointLight") {
        const l = new T.PointLight(a.light.color, 0, 0, 2); root.add(l); rec.light = l;
        if (editor) { const h = new T.Group(); h.add(circleLine(1, "x", 0x9cc9ff)); h.add(circleLine(1, "y", 0x9cc9ff)); h.add(circleLine(1, "z", 0x9cc9ff)); rec.selHelper = edOnly(h); h.visible = false; root.add(h); }
      } else if (a.type === "SpotLight") {
        const l = new T.SpotLight(a.light.color, 0, 0, 0.6, 0.3, 2); const tgt = new T.Object3D(); tgt.position.set(1, 0, 0); root.add(l); root.add(tgt); l.target = tgt; rec.light = l;
        if (editor) { const h = new T.Group(); rec.selHelper = edOnly(h); h.visible = false; root.add(h); }
        if (editor) root.add(edOnly(arrow(1.2, 0x9cc9ff)));
      } else if (a.type === "DirectionalLight") {
        const l = new T.DirectionalLight(a.light.color, 0); l.castShadow = !!a.light.shadows;
        const s = QUALITY[W.quality].shadows || 512; l.shadow.mapSize.set(s, s); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03;
        const sc = l.shadow.camera; sc.left = -26; sc.right = 26; sc.top = 26; sc.bottom = -26; sc.near = 1; sc.far = 160;
        scene.add(l); scene.add(l.target); rec.light = l;
        if (editor) root.add(edOnly(arrow(2.2, 0xffe08a)));
      } else if (a.type === "PlayerStart") {
        if (editor) {
          const h = new T.Group();
          const r = 0.42, hh = 0.92;
          h.add(circleLine(r, "y", 0x3f9bff)); const c2 = circleLine(r, "y", 0x3f9bff); c2.position.y = -hh + r; h.add(c2); const c3 = circleLine(r, "y", 0x3f9bff); c3.position.y = hh - r; h.add(c3);
          const vp = []; [[r, 0], [-r, 0], [0, r], [0, -r]].forEach(([x, z]) => vp.push(new T.Vector3(x, -hh + r, z), new T.Vector3(x, hh - r, z)));
          h.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(vp), editorMat(0x3f9bff)));
          const ar = arrow(1.0, 0x3f9bff); ar.position.y = -0.2; h.add(ar);
          root.add(edOnly(h));
          const pm = new T.Mesh(new T.CapsuleGeometry(r, hh * 2 - r * 2, 4, 8), pickMat); pm.userData.actorId = a.id; root.add(edOnly(pm)); rec.pick.push(pm); rec.outlineTarget = pm;
        }
      } else if (a.type === "TriggerBox") {
        const box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), editorMat(0x7dff5a));
        root.add(edOnly(box));
        const pm = new T.Mesh(new T.BoxGeometry(1, 1, 1), pickMat); pm.userData.actorId = a.id; root.add(edOnly(pm)); rec.pick.push(pm); rec.outlineTarget = pm;
      }
      if (editor && a.type !== "StaticMeshActor") {
        const tint = a.light && a.type !== "SkyLight" ? a.light.color : "#ffffff";
        const sp = new T.Sprite(new T.SpriteMaterial({ map: iconTexture(T, CLASSES[a.type].icon, "#ffffff", () => W.invalidate && W.invalidate()), color: 0xffffff, depthTest: false, depthWrite: false, toneMapped: false, sizeAttenuation: false, transparent: true }));
        sp.scale.set(0.055, 0.055, 1); sp.userData.actorId = a.id; sp.userData.tint = tint; sp.renderOrder = 5;
        overlay.add(sp); rec.icon = sp; rec.pick.push(sp);
      }
      scene.add(root); objs.set(a.id, rec);
      applyActor(a, true);
      return rec;
    }
    const tmpE = new T.Euler(0, 0, 0, "YZX"), tmpV = new T.Vector3(), tmpQ = new T.Quaternion();
    function fwdOf(a, out) { tmpE.set(a.rot[0] * DEG, a.rot[1] * DEG, a.rot[2] * DEG, "YZX"); return (out || tmpV).set(1, 0, 0).applyEuler(tmpE).normalize(); }
    W.fwdOf = fwdOf;
    function applyTransform(rec) {
      const a = rec.a, root = rec.root;
      root.position.set(a.pos[0], a.pos[1], a.pos[2]);
      root.rotation.set(a.rot[0] * DEG, a.rot[1] * DEG, a.rot[2] * DEG, "YZX");
      if (a.type === "StaticMeshActor" || a.type === "TriggerBox") root.scale.set(a.scl[0] || 1e-3, a.scl[1] || 1e-3, a.scl[2] || 1e-3);
      else root.scale.set(1, 1, 1);
    }
    function applyActor(a, fresh) {
      const rec = objs.get(a.id); if (!rec) return;
      rec.a = a; rec.root.name = a.name;
      applyTransform(rec);
      rec.root.visible = !a.hidden;
      if (rec.icon) rec.icon.visible = !a.hidden;
      if (a.type === "StaticMeshActor") { updateMaterial(rec); rec.meshes.forEach((me) => { me.castShadow = a.castShadow !== false; }); }
      const L = rec.light;
      if (L) {
        L.color.set(a.light.color);
        if (a.type === "PointLight" || a.type === "SpotLight") {
          L.intensity = a.hidden ? 0 : Math.max(0, a.light.intensity) / 250; L.distance = Math.max(0.01, a.light.radius / 100); L.decay = 2;
          L.castShadow = !!a.light.shadows; if (L.castShadow) { L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.002; }
          if (rec.selHelper && a.type === "PointLight") rec.selHelper.scale.setScalar(Math.max(0.05, a.light.radius / 100));
          if (a.type === "SpotLight") {
            const outer = clamp(a.light.outer, 1, 80), inner = clamp(a.light.inner, 0, outer);
            L.angle = outer * DEG; L.penumbra = clamp(1 - inner / outer, 0, 1);
            if (rec.selHelper) {
              rec.selHelper.clear(); const d = Math.min(6, a.light.radius / 100), rr = Math.tan(outer * DEG) * d;
              const c = circleLine(rr, "x", 0x9cc9ff); c.position.x = d; rec.selHelper.add(c);
              const pts = []; for (let i = 0; i < 4; i++) { const t = (i / 4) * Math.PI * 2; pts.push(new T.Vector3(0, 0, 0), new T.Vector3(d, Math.cos(t) * rr, Math.sin(t) * rr)); }
              rec.selHelper.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(pts), editorMat(0x9cc9ff))); edOnly(rec.selHelper);
            }
          }
        } else if (a.type === "DirectionalLight") {
          L.castShadow = !!a.light.shadows;
        }
      }
      if (rec.icon) { rec.icon.userData.tint = a.light && a.type !== "SkyLight" ? a.light.color : "#ffffff"; tintIcon(rec); }
      if (!fresh && (a.type !== "StaticMeshActor" || a.type === "DirectionalLight")) updateEnv();
    }
    function tintIcon(rec) {
      if (!rec.icon) return;
      rec.icon.material.color.set(W.selectedId === rec.a.id ? "#ffad33" : rec.icon.userData.tint || "#ffffff");
    }
    W.buildActor = buildActor; W.applyActor = applyActor;
    function disposeObj(o) {
      o.traverse((c) => {
        if (c.geometry) c.geometry.dispose();
        if (c.material) [].concat(c.material).forEach((m) => { if (m !== pickMat && m.dispose) m.dispose(); });
        if (c.isLight && c.shadow && c.shadow.map) { c.shadow.map.dispose(); }
      });
    }
    function removeActor(id) {
      const rec = objs.get(id); if (!rec) return;
      scene.remove(rec.root); disposeObj(rec.root);
      if (rec.light && rec.light.isDirectionalLight) { scene.remove(rec.light); scene.remove(rec.light.target); if (rec.light.shadow && rec.light.shadow.map) rec.light.shadow.map.dispose(); }
      if (rec.icon) { overlay.remove(rec.icon); rec.icon.material.dispose(); }
      objs.delete(id);
    }
    W.removeActor = removeActor;
    W.rebuildActor = (a) => { removeActor(a.id); return buildActor(a); };
    W.setLevel = (L) => { Array.from(objs.keys()).forEach(removeActor); level = L; L.actors.forEach((a) => buildActor(a)); updateEnv(); };
    W.getLevel = () => level;

    // ---------- environment: sky atmosphere, sun, sky light, fog ----------
    function updateEnv() {
      if (!level) return;
      const acts = level.actors;
      const sunA = acts.find((a) => a.type === "DirectionalLight" && !a.hidden && a.light.atmosphereSun) || acts.find((a) => a.type === "DirectionalLight" && !a.hidden);
      const skyA = acts.find((a) => a.type === "SkyAtmosphere" && !a.hidden);
      const slA = acts.find((a) => a.type === "SkyLight" && !a.hidden);
      const fogA = acts.find((a) => a.type === "ExponentialHeightFog" && !a.hidden && a.fog.enabled);
      const dir = sunA ? fwdOf(sunA, new T.Vector3()) : new T.Vector3(-0.4, -0.8, -0.3).normalize();
      env.sunDir.copy(dir);
      const elev = -dir.y, dayK = clamp((elev + 0.04) / 0.22, 0, 1);
      // sun-coloured, horizon-dimmed directional lights
      acts.forEach((a) => { if (a.type !== "DirectionalLight") return; const r = objs.get(a.id); if (!r || !r.light) return; const k = a === sunA ? dayK : 1; r.light.intensity = a.hidden ? 0 : Math.max(0, a.light.intensity) * 0.42 * k; });
      const wire = W.viewMode === "wireframe";
      if (sky) {
        sky.visible = !!skyA && !wire;
        const u = sky.material.uniforms, s = skyA ? skyA.sky : { turbidity: 3, rayleigh: 1.4, mie: 0.006 };
        u.sunPosition.value.copy(dir).multiplyScalar(-1); u.turbidity.value = s.turbidity; u.rayleigh.value = s.rayleigh; u.mieCoefficient.value = s.mie; u.mieDirectionalG.value = 0.8;
        if (envSky) { const e = envSky.material.uniforms; e.sunPosition.value.copy(u.sunPosition.value); e.turbidity.value = s.turbidity; e.rayleigh.value = s.rayleigh; e.mieCoefficient.value = s.mie; e.mieDirectionalG.value = 0.8; }
      }
      scene.background = wire ? new T.Color(0x0a0a0a) : (sky && skyA ? null : new T.Color(skyA ? 0x8fb4dc : 0x0d0d0d));
      env.skyLight = slA ? Math.max(0, slA.light.intensity) * 0.6 : 0;
      hemi.intensity = !slA ? 0.04 : (sky && skyA ? 0 : 0.5 * env.skyLight);
      if (fogA && W.show.fog && !wire) {
        const c = new T.Color(fogA.fog.color).multiplyScalar(0.35 + 0.65 * dayK);
        if (scene.fog && scene.fog.isFogExp2) { scene.fog.color.copy(c); scene.fog.density = Math.max(0, fogA.fog.density) * 1.1; } else scene.fog = new T.FogExp2(c, Math.max(0, fogA.fog.density) * 1.1);
      } else scene.fog = null;
      objs.forEach((r) => { if (r.meshes.length) r.meshes.forEach((m) => { if (m.material && "envMapIntensity" in m.material) m.material.envMapIntensity = env.skyLight; }); });
      const key = [dir.x.toFixed(3), dir.y.toFixed(3), dir.z.toFixed(3), !!skyA, !!slA, skyA ? JSON.stringify(skyA.sky) : ""].join("|");
      if (key !== envKey) { envKey = key; clearTimeout(envTimer); envTimer = setTimeout(regenEnv, envRT ? 140 : 0); }
      if (W.invalidate) W.invalidate();
    }
    function regenEnv() {
      if (W.disposed) return;
      const slA = level && level.actors.find((a) => a.type === "SkyLight" && !a.hidden);
      const skyA = level && level.actors.find((a) => a.type === "SkyAtmosphere" && !a.hidden);
      if (!slA || !envSky) { scene.environment = null; if (envRT) { envRT.dispose(); envRT = null; } if (W.invalidate) W.invalidate(); return; }
      envSky.visible = true;
      if (!skyA) { envScene.background = new T.Color(0x3a3f47); envSky.visible = false; } else envScene.background = null;
      try { const rt = pmrem.fromScene(envScene, 0.02, 0.1, 200); if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; } catch (e) { console.warn("[Unreal] env", e); }
      if (W.invalidate) W.invalidate();
    }
    W.updateEnv = updateEnv;
    W.regenEnvNow = () => { clearTimeout(envTimer); regenEnv(); };
    // Render at a fixed size (thumbnails, screenshots) without touching the on-screen layout.
    W.capture = (w, h, type) => {
      try {
        renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        if (composer) { composer.setPixelRatio(1); composer.setSize(w, h); }
        size = { w: -1, h: -1, dpr: -1 };
        updateShadowFocus();
        if (composer) composer.render(); else renderer.render(scene, camera);
        const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(canvas, 0, 0, w, h);
        return c.toDataURL(type || "image/jpeg", 0.82);
      } catch (e) { return null; }
    };

    // ---------- selection / overlay ----------
    W.setSelected = (id) => {
      W.selectedId = id;
      objs.forEach((r) => { tintIcon(r); if (r.selHelper) r.selHelper.visible = r.a.id === id && !W.gameView; });
      if (outline) { const r = id && objs.get(id); outline.selectedObjects = r ? (r.body ? [r.body] : r.outlineTarget ? [r.outlineTarget] : []) : []; }
    };
    W.setGameView = (on) => {
      W.gameView = !!on;
      scene.traverse((o) => { if (o.userData.editorOnly && o !== grid) o.visible = !on || false; });
      objs.forEach((r) => { if (r.selHelper) r.selHelper.visible = !on && r.a.id === W.selectedId; });
      grid.visible = W.show.grid && !on && editor;
      W.overlayOn = editor && !on;
      if (outline) outline.enabled = !on;
    };
    function syncIcons() {
      if (!W.overlayOn) return;
      objs.forEach((r) => { if (r.icon) { r.root.getWorldPosition(r.icon.position); r.icon.visible = !r.a.hidden && W.show.icons; } });
    }
    function updateShadowFocus() {
      const half = 26;
      objs.forEach((r) => {
        const L = r.light; if (!L || !L.isDirectionalLight) return;
        const tx = Math.round(focus.x / 2) * 2, tz = Math.round(focus.z / 2) * 2;
        L.target.position.set(tx, 0, tz); L.position.set(tx, 0, tz).addScaledVector(env.sunDir, -70);
        L.target.updateMatrixWorld();
        const sc = L.shadow.camera; if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.updateProjectionMatrix(); }
      });
    }
    W.render = function () {
      if (W.disposed) return;
      resize(false); updateShadowFocus(); syncIcons();
      if (composer) composer.render(); else renderer.render(scene, camera);
      if (W.overlayOn && overlay.children.length) { renderer.autoClear = false; renderer.clearDepth(); renderer.render(overlay, camera); renderer.autoClear = true; }
    };
    // ---------- picking ----------
    const ray = new T.Raycaster(), v2 = new T.Vector2();
    W.ndc = (cx, cy) => { const r = canvas.getBoundingClientRect(); return v2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); };
    W.pick = (cx, cy) => {
      ray.setFromCamera(W.ndc(cx, cy), camera); ray.camera = camera;
      const icons = [], meshes = [];
      objs.forEach((r) => { if (r.a.hidden) return; r.pick.forEach((p) => { if (p.isSprite) { if (W.overlayOn && W.show.icons) icons.push(p); } else meshes.push(p); }); });
      const hi = icons.length ? ray.intersectObjects(icons, false) : [];
      if (hi.length) return { id: hi[0].object.userData.actorId, point: hi[0].point };
      const hm = ray.intersectObjects(meshes, false);
      return hm.length ? { id: hm[0].object.userData.actorId, point: hm[0].point, normal: hm[0].face ? hm[0].face.normal.clone().transformDirection(hm[0].object.matrixWorld) : null } : null;
    };
    // Surface point under the pointer (meshes only, optionally ignoring one actor) or the y=0 ground plane.
    W.surfaceAt = (cx, cy, ignoreId) => {
      ray.setFromCamera(W.ndc(cx, cy), camera);
      const meshes = []; objs.forEach((r) => { if (!r.a.hidden && r.a.id !== ignoreId) r.meshes.forEach((m) => meshes.push(m)); });
      const h = ray.intersectObjects(meshes, false);
      if (h.length) return { point: h[0].point.clone(), normal: h[0].face ? h[0].face.normal.clone().transformDirection(h[0].object.matrixWorld) : new T.Vector3(0, 1, 0), id: h[0].object.userData.actorId };
      const t = ray.ray.direction.y < -1e-4 ? -ray.ray.origin.y / ray.ray.direction.y : 10;
      return { point: ray.ray.origin.clone().addScaledVector(ray.ray.direction, clamp(t, 0.5, 60)), normal: new T.Vector3(0, 1, 0), id: null };
    };
    W.localBounds = (id) => { const r = objs.get(id); if (!r) return null; const b = new T.Box3(); r.root.updateMatrixWorld(true); (r.body ? [r.body] : r.pick.filter((p) => !p.isSprite)).forEach((o) => b.expandByObject(o)); return b.isEmpty() ? null : b; };

    // ---------- snapshots + asset thumbnails ----------
    W.snapshot = (w, h) => {
      try {
        const keep = W.overlayOn; W.overlayOn = false; W.render(); W.overlayOn = keep;
        const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
        const sw = canvas.width, sh = canvas.height, sa = w / h; let cw = sw, ch = sw / sa; if (ch > sh) { ch = sh; cw = sh * sa; }
        g.drawImage(canvas, (sw - cw) / 2, (sh - ch) / 2, cw, ch, 0, 0, w, h);
        return c.toDataURL("image/jpeg", 0.78);
      } catch (e) { return null; }
    };
    const thumbScene = new T.Scene(); thumbScene.background = new T.Color(0x1f1f1f);
    const tl = new T.DirectionalLight(0xffffff, 2.6); tl.position.set(2, 3, 2.5); thumbScene.add(tl); thumbScene.add(new T.HemisphereLight(0xdfe8ff, 0x303030, 0.7));
    const thumbCam = new T.PerspectiveCamera(30, 1, 0.05, 100);
    W.thumbnails = (jobs, px) => {
      const out = {}; px = px || 96;
      const dpr = renderer.getPixelRatio(), dev = Math.round(px * dpr);
      if (canvas.width < dev || canvas.height < dev) return out;
      const c = document.createElement("canvas"); c.width = c.height = px; const g = c.getContext("2d");
      const keepTone = renderer.toneMappingExposure; renderer.toneMappingExposure = 0.9;
      thumbScene.environment = scene.environment;
      jobs.forEach((j) => {
        try {
          const o = j.build(T); thumbScene.add(o);
          const b = new T.Box3().setFromObject(o), s = b.getBoundingSphere(new T.Sphere());
          const d = s.radius / Math.sin(15 * DEG) * 1.05; thumbCam.position.copy(s.center).add(new T.Vector3(0.62, 0.48, 0.62).normalize().multiplyScalar(d)); thumbCam.lookAt(s.center); thumbCam.updateProjectionMatrix();
          renderer.setScissorTest(true); renderer.setScissor(0, 0, px, px); renderer.setViewport(0, 0, px, px);
          renderer.render(thumbScene, thumbCam);
          g.clearRect(0, 0, px, px); g.drawImage(canvas, 0, canvas.height - dev, dev, dev, 0, 0, px, px);
          out[j.key] = c.toDataURL("image/png");
          thumbScene.remove(o); disposeObj(o);
        } catch (e) { /* keep going */ }
      });
      renderer.setScissorTest(false); renderer.setViewport(0, 0, size.w, size.h); renderer.toneMappingExposure = keepTone;
      if (W.invalidate) W.invalidate();
      return out;
    };
    W.makeMeshFor = (spec) => { // used for thumbnails
      const g = new T.Group(); const parts = spec.prop ? propParts(T, spec.prop) : shapeParts(T, spec.shape || "sphere");
      const m = matFrom(spec.mat || DEFAULT_MAT); const mat = makeMaterial(m); mat.envMapIntensity = 1;
      parts.forEach((p) => { const me = new T.Mesh(p[0], mat); if (m.tex) worldUV(p[0], [1, 1, 1], 0.5); if (p[1]) me.position.set(p[1][0], p[1][1], p[1][2]); g.add(me); });
      return g;
    };

    W.dispose = function () {
      if (W.disposed) return; W.disposed = true;
      clearTimeout(envTimer);
      try { Array.from(objs.keys()).forEach(removeActor); } catch (e) {}
      try { scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose && m.dispose()); }); overlay.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); } catch (e) {}
      try { if (envRT) envRT.dispose(); pmrem.dispose(); } catch (e) {}
      try { if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); } if (outline) outline.dispose(); if (bloom) bloom.dispose(); } catch (e) {}
      try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {}
      try { canvas.remove(); } catch (e) {}
    };
    buildComposer();
    if (!composer) resize(true);
    return W;
  }

  // =====================================================================
  //  Game runtime (Play In Editor, Simulate, packaged games)
  //  - rigid bodies: cannon-es when available, otherwise a small built-in solver
  //  - CharacterMovement: a kinematic capsule driven by ray casts (steps, ramps, ledges, wall sliding),
  //    mirrored by a kinematic physics body so it pushes simulated actors
  // =====================================================================
  function shapeHalf(a) { return [Math.abs(a.scl[0]) / 2, Math.abs(a.scl[1]) / 2, Math.abs(a.scl[2]) / 2]; }
  function createRuntime(W, L, C, o) {
    const T = W.T, scene = W.scene, camera = W.camera;
    o = o || {};
    const R = { paused: false, possessed: !!o.pawn, time: 0, mode: o.pawn ? L.settings.pawn : "simulate", engine: C ? "cannon" : "basic" };
    const log = o.log || (() => {});
    const G = Math.min(-0.1, num(L.settings.gravity, -9.8));
    const disposers = [];
    const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); disposers.push(() => t.removeEventListener(ev, fn, opt)); };

    // ---------- collision lists ----------
    const statics = [], dynamics = [], kinematics = [];
    const staticMeshes = [], allMeshes = [];
    W.objs.forEach((rec) => {
      const a = rec.a; if (a.type !== "StaticMeshActor" || a.hidden) return;
      const dyn = !!(a.physics.simulate || (a.comps.projectile && a.comps.projectile.speed > 0));
      const kin = !dyn && !!a.comps.rotating;
      const e = { rec, a, dyn, kin, body: null, vel: new T.Vector3(), half: shapeHalf(a) };
      if (dyn) dynamics.push(e); else { statics.push(e); rec.meshes.forEach((m) => staticMeshes.push(m)); if (kin) kinematics.push(e); }
      rec.meshes.forEach((m) => allMeshes.push(m));
    });
    const rc = new T.Raycaster(); rc.firstHitOnly = true;
    const DOWN = new T.Vector3(0, -1, 0), UP = new T.Vector3(0, 1, 0);
    function castMeshes(list, from, dir, far) { rc.set(from, dir); rc.near = 0; rc.far = far; const h = rc.intersectObjects(list, false); return h.length ? h[0] : null; }

    // ---------- physics world ----------
    let world = null, matStatic, matDyn, matPawn;
    const projectiles = [];
    function cShapeFor(a, cb) {
      const s = a.scl.map((v) => Math.max(0.01, Math.abs(v))), hx = s[0] / 2, hy = s[1] / 2, hz = s[2] / 2;
      if (a.prop) { const b = new T.Box3(); W.objs.get(a.id).body.children.forEach((m) => { m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox.clone(); bb.translate(m.position); b.union(bb); }); const c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()); cb(new C.Box(new C.Vec3(Math.max(0.02, z.x * s[0] / 2), Math.max(0.02, z.y * s[1] / 2), Math.max(0.02, z.z * s[2] / 2))), new C.Vec3(c.x * s[0], c.y * s[1], c.z * s[2])); return; }
      switch (a.shape) {
        case "sphere": cb(new C.Sphere(Math.max(hx, hy, hz))); break;
        case "cylinder": case "pipe": cb(new C.Cylinder(Math.max(hx, hz), Math.max(hx, hz), s[1], 16)); break;
        case "cone": cb(new C.Cylinder(0.02, Math.max(hx, hz), s[1], 16)); break;
        case "wedge": case "stairs": cb(new C.ConvexPolyhedron({ vertices: WEDGE_V.map((v) => new C.Vec3(v[0] * s[0], v[1] * s[1], v[2] * s[2])), faces: WEDGE_F.map((f) => f.slice()) })); break;
        case "torus": cb(new C.Box(new C.Vec3(hx * 0.95, Math.max(0.05, hy * 0.28), hz * 0.95))); break;
        case "plane": cb(new C.Box(new C.Vec3(hx, Math.max(0.02, hy * 0.02), hz))); break;
        default: cb(new C.Box(new C.Vec3(hx, hy, hz)));
      }
    }
    function autoMass(a) { const s = a.scl.map((v) => Math.abs(v)); let vol = s[0] * s[1] * s[2]; if (a.shape === "sphere") vol *= 0.52; else if (a.shape === "cylinder") vol *= 0.785; else if (a.shape === "cone") vol *= 0.26; return clamp(vol * 110, 0.5, 20000); }
    if (C) {
      world = new C.World({ gravity: new C.Vec3(0, G, 0) });
      world.broadphase = new C.SAPBroadphase(world); world.allowSleep = true; world.solver.iterations = 12;
      matStatic = new C.Material({ friction: 0.55, restitution: 1 }); matDyn = new C.Material({ friction: 0.55, restitution: 0.12 }); matPawn = new C.Material({ friction: 0, restitution: 0 });
      const add = (e) => {
        const a = e.a, root = e.rec.root;
        const body = new C.Body({ mass: e.dyn ? (a.physics.mass > 0 ? a.physics.mass : autoMass(a)) : 0, type: e.dyn ? C.Body.DYNAMIC : e.kin ? C.Body.KINEMATIC : C.Body.STATIC, material: e.dyn ? matDyn : matStatic });
        cShapeFor(a, (sh, off) => body.addShape(sh, off));
        root.updateMatrixWorld(true);
        body.position.set(root.position.x, root.position.y, root.position.z); body.quaternion.set(root.quaternion.x, root.quaternion.y, root.quaternion.z, root.quaternion.w);
        if (e.dyn) {
          body.linearDamping = clamp(num(a.physics.damping, 0.05), 0, 0.99); body.angularDamping = 0.12; body.sleepSpeedLimit = 0.15; body.sleepTimeLimit = 0.6;
          const pr = a.comps.projectile;
          if (pr && pr.speed > 0) { const f = W.fwdOf(a, new T.Vector3()).multiplyScalar(pr.speed / 100); body.velocity.set(f.x, f.y, f.z); if (pr.bounce) body.material = new C.Material({ friction: 0.3, restitution: clamp(pr.bounciness, 0, 1) }); body.linearDamping = 0.01; }
          e.noGravity = a.physics.gravity === false || (pr && pr.speed > 0 && pr.gravityScale === 0);
        }
        e.body = body; world.addBody(body);
      };
      statics.forEach(add); dynamics.forEach(add);
      world.addEventListener("postStep", () => {});
    }

    // ---------- pawn (CharacterMovement) ----------
    const ps = L.actors.find((a) => a.type === "PlayerStart" && !a.hidden);
    const mode = R.mode;
    const P = { pos: new T.Vector3(), vel: new T.Vector3(), yaw: 0, onGround: false, radius: 0.38, height: 1.84, step: 0.46, phase: 0, mesh: null, body: null, camYaw: 0, camPitch: -0.28, jumpQ: false, target: null, spawn: new T.Vector3(), spawnYaw: 0 };
    R.pawn = P;
    function spawnPawn() {
      if (ps) { P.spawn.set(ps.pos[0], ps.pos[1] - 0.92, ps.pos[2]); P.spawnYaw = ps.rot[1] * DEG + Math.PI / 2; }
      else { const f = new T.Vector3(); camera.getWorldDirection(f); P.spawn.copy(camera.position).addScaledVector(f, 3); P.spawn.y = Math.max(0, P.spawn.y - 1.6); P.spawnYaw = Math.atan2(f.x, f.z); }
      // ground-snap the spawn point
      const g = castMeshes(staticMeshes, P.spawn.clone().add(new T.Vector3(0, 1.2, 0)), DOWN, 30); if (g) P.spawn.y = g.point.y;
      P.pos.copy(P.spawn); P.vel.set(0, 0, 0); P.yaw = P.spawnYaw; P.camYaw = P.yaw + Math.PI; P.camPitch = mode === "first" ? 0 : -0.3;
    }
    let gun = null, cross = null;
    if (o.pawn) {
      spawnPawn();
      if (mode === "spectator" || mode === "first") {
        camera.position.copy(P.pos).add(new T.Vector3(0, 1.65, 0));
      }
      if (mode !== "spectator") {
        P.mesh = makeMannequin(T, mode === "topdown" ? 0xc9b48f : 0xb8bcc2); scene.add(P.mesh); P.mesh.position.copy(P.pos); P.mesh.rotation.y = P.yaw;
        if (mode === "first") { P.mesh.visible = false; }
      }
      if (mode === "first") {
        scene.add(camera);
        gun = new T.Group(); const gm = new T.MeshStandardMaterial({ color: 0x30343a, roughness: 0.35, metalness: 0.6 }), ac = new T.MeshStandardMaterial({ color: 0x2f8cff, emissive: 0x2f8cff, emissiveIntensity: 2 });
        const b1 = new T.Mesh(new T.BoxGeometry(0.09, 0.11, 0.42), gm); b1.position.set(0, 0, -0.1); gun.add(b1);
        const b2 = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.3, 12).rotateX(Math.PI / 2), gm); b2.position.set(0, 0.02, -0.4); gun.add(b2);
        const b3 = new T.Mesh(new T.BoxGeometry(0.07, 0.15, 0.08), gm); b3.position.set(0, -0.1, 0.03); b3.rotation.x = 0.3; gun.add(b3);
        const b4 = new T.Mesh(new T.BoxGeometry(0.1, 0.02, 0.2), ac); b4.position.set(0, 0.065, -0.12); gun.add(b4);
        const hand = new T.Mesh(new T.CapsuleGeometry(0.05, 0.22, 4, 10).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.45 })); hand.position.set(0.02, -0.12, 0.12); gun.add(hand);
        gun.scale.setScalar(0.62); gun.position.set(0.17, -0.15, -0.5); gun.traverse((m) => { m.frustumCulled = false; }); camera.add(gun);
      }
      if (C && mode !== "spectator") {
        const b = new C.Body({ mass: 0, type: C.Body.KINEMATIC, material: matPawn });
        b.addShape(new C.Sphere(P.radius), new C.Vec3(0, P.radius, 0)); b.addShape(new C.Sphere(P.radius), new C.Vec3(0, 0.9, 0)); b.addShape(new C.Sphere(P.radius), new C.Vec3(0, P.height - P.radius, 0));
        b.position.set(P.pos.x, P.pos.y, P.pos.z); world.addBody(b); P.body = b;
      }
    }

    // ---------- HUD + input ----------
    const hud = el(`<div class="ue-hud ue-hud-${mode}"><div class="ue-hud-print"></div>${mode === "first" ? '<div class="ue-hud-cross"></div>' : ""}
      <div class="ue-hud-touch"><div class="ue-stick" aria-label="Move"><div class="ue-stick-knob"></div></div>
        <div class="ue-hud-btns">${mode === "first" ? `<button class="ue-hud-btn ue-fire" aria-label="Fire">${ic("fire", 26)}</button>` : ""}${mode === "spectator" ? "" : `<button class="ue-hud-btn ue-jump" aria-label="Jump">${ic("up", 30)}</button>`}</div></div></div>`);
    if (o.hud && o.pawn) o.hud.appendChild(hud);
    const printEl = hud.querySelector(".ue-hud-print");
    function printString(text, color, secs) {
      const d = el(`<div class="ue-print"></div>`); d.textContent = String(text); if (color) d.style.color = color;
      printEl.insertBefore(d, printEl.firstChild); while (printEl.children.length > 12) printEl.lastChild.remove();
      setTimeout(() => d.remove(), (secs || 2.2) * 1000);
      log("LogBlueprintUserMessages", "[" + L.name + "_C_0] " + text);
    }
    R.printString = printString;
    const keys = {};
    const isActive = o.isActive || (() => true);
    const onKey = (e, down) => {
      if (!R.possessed) return false;
      const k = e.code;
      const used = /^(KeyW|KeyA|KeyS|KeyD|KeyQ|KeyE|KeyC|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space|ShiftLeft|ShiftRight)$/.test(k);
      if (!used) return false;
      keys[k] = down;
      if (down && k === "Space" && !e.repeat) P.jumpQ = true;
      return true;
    };
    R.key = onKey;
    const stick = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
    const stickEl = hud.querySelector(".ue-stick"), knob = hud.querySelector(".ue-stick-knob");
    if (o.coarse) hud.classList.add("ue-hud-show-touch");
    on(stickEl, "pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); stick.id = e.pointerId; try { stickEl.setPointerCapture(e.pointerId); } catch (er) {} const r = stickEl.getBoundingClientRect(); stick.cx = r.left + r.width / 2; stick.cy = r.top + r.height / 2; moveStick(e); });
    function moveStick(e) { const R0 = 46; let dx = e.clientX - stick.cx, dy = e.clientY - stick.cy; const d = Math.hypot(dx, dy); if (d > R0) { dx *= R0 / d; dy *= R0 / d; } stick.x = dx / R0; stick.y = dy / R0; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    on(stickEl, "pointermove", (e) => { if (e.pointerId === stick.id) moveStick(e); });
    const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ""; };
    on(stickEl, "pointerup", endStick); on(stickEl, "pointercancel", endStick);
    const jb = hud.querySelector(".ue-jump"); if (jb) on(jb, "pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); P.jumpQ = true; keys.__jumpHeld = true; });
    if (jb) { const up = () => { keys.__jumpHeld = false; }; on(jb, "pointerup", up); on(jb, "pointercancel", up); }
    const fb = hud.querySelector(".ue-fire"); if (fb) on(fb, "pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); fire(); });
    // look: drag on the viewport (mouse any button / touch outside the controls)
    const looks = new Map();
    const cv = W.canvas;
    on(cv, "pointerdown", (e) => {
      if (!R.possessed) return;
      if (e.pointerType === "touch") hud.classList.add("ue-hud-show-touch");
      looks.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, btn: e.button, t: performance.now() });
      try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    });
    on(cv, "pointermove", (e) => {
      const l = looks.get(e.pointerId); if (!l || !R.possessed) return;
      const dx = e.clientX - l.x, dy = e.clientY - l.y; l.x = e.clientX; l.y = e.clientY;
      if (Math.hypot(e.clientX - l.sx, e.clientY - l.sy) > 6) l.moved = true;
      if (mode === "topdown") return;
      const k = e.pointerType === "touch" ? 0.0065 : 0.0045;
      P.camYaw -= dx * k; P.camPitch = clamp(P.camPitch - dy * k, mode === "third" ? -1.2 : -1.45, mode === "third" ? 0.6 : 1.45);
    });
    const endLook = (e) => {
      const l = looks.get(e.pointerId); if (!l) return; looks.delete(e.pointerId);
      if (!R.possessed || l.moved || e.type === "pointercancel") return;
      if (mode === "first" && (e.pointerType !== "touch" || performance.now() - l.t < 350)) fire();
      if (mode === "topdown") { const s = W.surfaceAt(e.clientX, e.clientY); if (s) { P.target = s.point.clone(); clickMarker(s.normal.y > 0.5 ? s.point : new T.Vector3(s.point.x, P.pos.y, s.point.z)); } }
    };
    on(cv, "pointerup", endLook); on(cv, "pointercancel", endLook);
    let marker = null;
    function clickMarker(p) {
      if (!marker) { marker = new T.Mesh(new T.RingGeometry(0.22, 0.32, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.9, depthWrite: false })); scene.add(marker); }
      marker.position.copy(p).add(new T.Vector3(0, 0.03, 0)); marker.visible = true; marker.userData.t = 0.8;
    }

    // ---------- projectiles (First Person) ----------
    const projGeo = new T.SphereGeometry(0.1, 16, 10), projMat = new T.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffa020, emissiveIntensity: 3, roughness: 0.3 });
    function fire() {
      if (!R.possessed || R.paused) return;
      const dir = new T.Vector3(); camera.getWorldDirection(dir);
      const start = camera.position.clone().addScaledVector(dir, 0.7).add(new T.Vector3(0, -0.12, 0));
      const m = new T.Mesh(projGeo, projMat); m.castShadow = true; m.position.copy(start); scene.add(m);
      const pr = { mesh: m, life: 6, vel: dir.clone().multiplyScalar(30), body: null };
      if (C) { const b = new C.Body({ mass: 4, material: new C.Material({ friction: 0.3, restitution: 0.75 }) }); b.addShape(new C.Sphere(0.1)); b.position.set(start.x, start.y, start.z); b.velocity.set(pr.vel.x, pr.vel.y, pr.vel.z); b.linearDamping = 0.01; b.ccdSpeedThreshold = 1; world.addBody(b); pr.body = b; }
      projectiles.push(pr); if (projectiles.length > 40) killProj(projectiles[0]);
      if (gun) { gun.position.z = -0.44; }
    }
    function killProj(pr) { const i = projectiles.indexOf(pr); if (i >= 0) projectiles.splice(i, 1); scene.remove(pr.mesh); if (pr.body && world) world.removeBody(pr.body); }

    // ---------- triggers ----------
    const triggers = L.actors.filter((a) => a.type === "TriggerBox" && !a.hidden).map((a) => { const rec = W.objs.get(a.id); rec.root.updateMatrixWorld(true); return { a, inv: rec.root.matrixWorld.clone().invert(), inside: false }; });
    function checkTriggers() {
      if (!P.mesh && mode !== "spectator") return;
      const p = (mode === "spectator" ? camera.position : P.pos.clone().add(new T.Vector3(0, 0.9, 0)));
      triggers.forEach((t) => {
        const l = p.clone().applyMatrix4(t.inv); const inside = Math.abs(l.x) <= 0.5 && Math.abs(l.y) <= 0.5 + 0.9 / Math.max(0.1, t.a.scl[1]) && Math.abs(l.z) <= 0.5;
        if (inside && !t.inside) {
          log("LogTemp", t.a.name + ": OnActorBeginOverlap (" + (PAWNS[mode] || "Pawn") + ")");
          if (t.a.trigger.action === "launch" && mode !== "spectator") { P.vel.y = Math.max(P.vel.y, t.a.trigger.launch / 100); P.onGround = false; P.launched = 0.25; printString(t.a.trigger.text || "Launch!"); }
          else if (t.a.trigger.action === "print") printString(t.a.trigger.text || "Hello");
        }
        t.inside = inside;
      });
    }

    // ---------- the character controller ----------
    const tmp = new T.Vector3(), tmp2 = new T.Vector3(), hdir = new T.Vector3();
    function groundAt(px, py, pz) {
      let best = null;
      const offs = [[0, 0], [0.24, 0], [-0.24, 0], [0, 0.24], [0, -0.24]];
      for (const [ox, oz] of offs) {
        const h = castMeshes(allMeshes, tmp.set(px + ox, py + P.step + 0.4, pz + oz), DOWN, P.step + 0.4 + 2.5);
        if (h && h.face) { const n = tmp2.copy(h.face.normal).transformDirection(h.object.matrixWorld); if (n.y < 0.6) continue; if (!best || h.point.y > best.y) best = { y: h.point.y, n: n.clone() }; }
      }
      return best;
    }
    function moveHoriz(dx, dz) {
      let mx = dx, mz = dz;
      for (let it = 0; it < 3; it++) {
        const len = Math.hypot(mx, mz); if (len < 1e-6) break;
        hdir.set(mx / len, 0, mz / len);
        let hit = null;
        for (const hy of [P.step + 0.06, 0.95, P.height - 0.15]) {
          const h = castMeshes(staticMeshes, tmp.set(P.pos.x, P.pos.y + hy, P.pos.z), hdir, P.radius + len);
          if (h && h.face && (!hit || h.distance < hit.distance)) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (Math.abs(n.y) < 0.7 || hy > P.step) hit = { distance: h.distance, n }; }
        }
        if (!hit) { P.pos.x += mx; P.pos.z += mz; break; }
        const n = hit.n; n.y = 0; if (n.lengthSq() < 1e-6) { break; } n.normalize();
        const allowed = Math.max(0, hit.distance - P.radius - 0.01);
        P.pos.x += hdir.x * allowed; P.pos.z += hdir.z * allowed;
        const rest = len - allowed; let rx = hdir.x * rest, rz = hdir.z * rest; const dot = rx * n.x + rz * n.z; rx -= n.x * dot; rz -= n.z * dot; mx = rx; mz = rz;
        const vd = P.vel.x * n.x + P.vel.z * n.z; if (vd < 0) { P.vel.x -= n.x * vd; P.vel.z -= n.z * vd; }
      }
    }
    function stepPawn(dt) {
      if (mode === "spectator") {
        const f = new T.Vector3(-Math.sin(P.camYaw), 0, -Math.cos(P.camYaw)), r = new T.Vector3(-f.z, 0, f.x);
        const ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x, iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y;
        const iy = (keys.KeyE || keys.Space ? 1 : 0) - (keys.KeyQ || keys.KeyC ? 1 : 0);
        const sp = (keys.ShiftLeft || keys.ShiftRight ? 14 : 6) * dt;
        const look = new T.Vector3(-Math.sin(P.camYaw) * Math.cos(P.camPitch), Math.sin(P.camPitch), -Math.cos(P.camYaw) * Math.cos(P.camPitch));
        camera.position.addScaledVector(look, iz * sp).addScaledVector(r, ix * sp).addScaledVector(UP, iy * sp);
        camera.rotation.set(P.camPitch, P.camYaw, 0, "YXZ"); W.focus.copy(camera.position); return;
      }
      // input → desired velocity
      let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + stick.x;
      let iz = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - stick.y;
      const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
      const yawRef = mode === "topdown" ? 0 : P.camYaw;
      const f = new T.Vector3(-Math.sin(yawRef), 0, -Math.cos(yawRef)), r = new T.Vector3(-f.z, 0, f.x);
      const wish = new T.Vector3().addScaledVector(f, iz).addScaledVector(r, ix);
      if (mode === "topdown" && P.target) {
        if (il > 0.05) P.target = null;
        else { const d = new T.Vector3(P.target.x - P.pos.x, 0, P.target.z - P.pos.z); if (d.length() < 0.25) P.target = null; else wish.copy(d.normalize()); }
      }
      const maxSpeed = (keys.ShiftLeft || keys.ShiftRight ? 9 : 6);
      const accel = P.onGround ? 14 : 4;
      const tx = wish.x * maxSpeed, tz = wish.z * maxSpeed, k = 1 - Math.exp(-accel * dt);
      P.vel.x += (tx - P.vel.x) * k; P.vel.z += (tz - P.vel.z) * k;
      if (P.jumpQ) { if (P.onGround) { P.vel.y = 7; P.onGround = false; P.launched = 0.15; } P.jumpQ = false; }
      P.vel.y += G * 1.75 * dt;
      moveHoriz(P.vel.x * dt, P.vel.z * dt);
      // vertical: ground snap / fall / ceiling
      const g = groundAt(P.pos.x, P.pos.y, P.pos.z);
      if (P.launched > 0) P.launched -= dt;
      const ny = P.pos.y + P.vel.y * dt;
      if (P.vel.y <= 0 && g && g.y >= ny - (P.onGround ? 0.35 : 0.02) && g.y <= P.pos.y + P.step && !(P.launched > 0)) { P.pos.y = g.y; P.vel.y = 0; P.onGround = true; }
      else {
        if (P.vel.y > 0) { const c = castMeshes(staticMeshes, tmp.set(P.pos.x, P.pos.y + P.height - 0.2, P.pos.z), UP, 0.2 + P.vel.y * dt + 0.02); if (c) P.vel.y = 0; }
        P.pos.y = P.pos.y + P.vel.y * dt; P.onGround = false;
        if (g && P.pos.y < g.y && g.y <= P.pos.y + P.step + 0.5 && P.vel.y <= 0) { P.pos.y = g.y; P.vel.y = 0; P.onGround = true; }
      }
      if (P.pos.y < num(L.settings.killZ, -20)) { log("LogTemp", "Warning: " + PAWNS[mode] + " fell out of the world (Kill Z). Respawning at PlayerStart.", "warn"); spawnPawn(); }
      const sp = Math.hypot(P.vel.x, P.vel.z);
      if (sp > 0.3 && mode !== "first") { const want = Math.atan2(P.vel.x, P.vel.z); let d = want - P.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); P.yaw += d * (1 - Math.exp(-12 * dt)); }
      if (mode === "first") P.yaw = P.camYaw + Math.PI;
      P.phase += sp * dt * 1.7;
      if (P.mesh) { P.mesh.position.copy(P.pos); P.mesh.rotation.y = P.yaw; animateMannequin(P.mesh, P.phase, sp, !P.onGround); }
      if (P.body) { P.body.position.set(P.pos.x, P.pos.y, P.pos.z); P.body.velocity.set(P.vel.x, P.vel.y, P.vel.z); }
      W.focus.copy(P.pos);
    }
    const camTarget = new T.Vector3();
    function updateCamera(dt) {
      if (!o.pawn) return;
      if (mode === "spectator") return;
      if (mode === "first") {
        camera.position.set(P.pos.x, P.pos.y + 1.66, P.pos.z); camera.rotation.set(P.camPitch, P.camYaw, 0, "YXZ");
        if (gun) { gun.position.z += (-0.5 - gun.position.z) * Math.min(1, dt * 12); const bob = Math.sin(P.phase * 2) * 0.006 * Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 4); gun.position.y = -0.15 + bob; }
        return;
      }
      if (mode === "topdown") {
        camTarget.lerp(P.pos, dt > 0.2 ? 1 : 1 - Math.exp(-8 * dt));
        camera.position.set(camTarget.x, camTarget.y + 15, camTarget.z + 10); camera.lookAt(camTarget.x, camTarget.y + 0.5, camTarget.z); return;
      }
      // third person: spring arm with collision
      const tgt = tmp2.set(P.pos.x, P.pos.y + 1.45, P.pos.z);
      const dir = new T.Vector3(Math.sin(P.camYaw) * Math.cos(P.camPitch), -Math.sin(P.camPitch), Math.cos(P.camYaw) * Math.cos(P.camPitch));
      let arm = 4.2; const h = castMeshes(staticMeshes, tgt, dir, arm); if (h) arm = Math.max(0.4, h.distance - 0.25);
      camera.position.copy(tgt).addScaledVector(dir, arm);
      camera.rotation.set(P.camPitch, P.camYaw, 0, "YXZ");
    }

    // ---------- simple solver (when cannon-es is unavailable) ----------
    function basicStep(dt) {
      dynamics.forEach((e) => {
        const root = e.rec.root; if (!e.noGravity) e.vel.y += G * dt;
        root.position.addScaledVector(e.vel, dt);
        const hh = e.half[1];
        const g = castMeshes(staticMeshes, tmp.set(root.position.x, root.position.y + 0.5, root.position.z), DOWN, hh + 3);
        if (g && root.position.y - hh < g.point.y) { root.position.y = g.point.y + hh; e.vel.y = Math.abs(e.vel.y) > 1.5 ? -e.vel.y * 0.3 : 0; e.vel.x *= 0.9; e.vel.z *= 0.9; }
        if (P.mesh) { const dx = root.position.x - P.pos.x, dz = root.position.z - P.pos.z, d = Math.hypot(dx, dz), m = P.radius + Math.max(e.half[0], e.half[2]); if (d < m && root.position.y + hh > P.pos.y && root.position.y - hh < P.pos.y + P.height) { const k = (m - d) / Math.max(d, 1e-3); root.position.x += dx * k; root.position.z += dz * k; e.vel.x += dx / Math.max(d, 1e-3) * 2; e.vel.z += dz / Math.max(d, 1e-3) * 2; } }
      });
      projectiles.forEach((pr) => { pr.vel.y += G * dt; pr.mesh.position.addScaledVector(pr.vel, dt); const g = castMeshes(staticMeshes, pr.mesh.position, DOWN, 0.1); if (g) { pr.vel.y = Math.abs(pr.vel.y) * 0.6; pr.vel.x *= 0.8; pr.vel.z *= 0.8; } });
    }
    const qd = new T.Quaternion(), ed = new T.Euler(0, 0, 0, "YZX");
    R.step = function (dt) {
      dt = Math.min(dt, 0.05);
      if (R.paused) { if (R.possessed) updateCamera(0); return; }
      R.time += dt;
      // components
      kinematics.forEach((e) => { const rr = e.a.comps.rotating.rate || [0, 0, 0]; ed.set(rr[0] * DEG * dt, rr[1] * DEG * dt, rr[2] * DEG * dt, "YZX"); qd.setFromEuler(ed); e.rec.root.quaternion.multiply(qd); e.rec.root.updateMatrixWorld(); if (e.body) { const q = e.rec.root.quaternion; e.body.quaternion.set(q.x, q.y, q.z, q.w); } });
      if (o.pawn && R.possessed) stepPawn(dt); else if (o.pawn && P.mesh) { P.vel.x *= 0.8; P.vel.z *= 0.8; }
      if (world) {
        dynamics.forEach((e) => { if (e.noGravity && e.body) e.body.applyForce(new C.Vec3(0, -G * e.body.mass, 0)); });
        world.step(1 / 60, dt, 4);
        dynamics.forEach((e) => { const b = e.body, root = e.rec.root; root.position.set(b.position.x, b.position.y, b.position.z); root.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); if (b.position.y < num(L.settings.killZ, -20) && b.type !== C.Body.STATIC) { b.type = C.Body.STATIC; b.velocity.set(0, 0, 0); root.visible = false; log("LogTemp", e.a.name + " fell out of the world and was destroyed.", "warn"); } });
        for (const pr of projectiles.slice()) { const b = pr.body; pr.mesh.position.set(b.position.x, b.position.y, b.position.z); pr.life -= dt; if (pr.life <= 0) killProj(pr); }
      } else { basicStep(dt); for (const pr of projectiles.slice()) { pr.life -= dt; if (pr.life <= 0) killProj(pr); } }
      if (o.pawn && R.possessed) { checkTriggers(); updateCamera(dt); }
      if (marker && marker.visible) { marker.userData.t -= dt; marker.material.opacity = clamp(marker.userData.t / 0.8, 0, 1); marker.scale.setScalar(1 + (0.8 - marker.userData.t)); if (marker.userData.t <= 0) marker.visible = false; }
    };
    R.begin = function () {
      log("LogWorld", "Bringing World /Game/Maps/" + L.name + ".UEDPIE_0_" + L.name + " up for play (max tick rate 0) at " + nowStr());
      log("LogPhysics", R.engine === "cannon" ? "Chaos-style rigid bodies: " + dynamics.length + " simulated, " + statics.length + " static colliders" : "Basic physics fallback (" + dynamics.length + " simulated actors)");
      if (o.pawn) log("LogGameMode", "Spawned " + PAWNS[mode] + (ps ? " at " + ps.name : " at the camera (no PlayerStart found)"));
      if (L.blueprint && L.blueprint.beginPlay && L.blueprint.beginPlay.enabled && o.pawn) printString(L.blueprint.beginPlay.text || "Hello");
      if (o.pawn) updateCamera(1);
    };
    R.setPossessed = (v) => { R.possessed = !!v && !!o.pawn; Object.keys(keys).forEach((k) => { keys[k] = false; }); hud.classList.toggle("ue-hud-off", !R.possessed); };
    R.clearKeys = () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); };
    R.fire = fire;
    R.stats = () => ({ engine: R.engine, mode, dynamics: dynamics.length, statics: statics.length, projectiles: projectiles.length, pawn: o.pawn ? { x: r3(P.pos.x), y: r3(P.pos.y), z: r3(P.pos.z), onGround: P.onGround } : null });
    R.dispose = function () {
      disposers.forEach((f) => { try { f(); } catch (e) {} });
      projectiles.slice().forEach(killProj);
      if (P.mesh) { scene.remove(P.mesh); P.mesh.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
      if (gun) { camera.remove(gun); gun.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
      if (camera.parent === scene) scene.remove(camera);
      if (marker) { scene.remove(marker); marker.geometry.dispose(); marker.material.dispose(); }
      projGeo.dispose(); projMat.dispose();
      hud.remove();
      if (world) { try { world.bodies.slice().forEach((b) => world.removeBody(b)); } catch (e) {} }
      world = null;
    };
    return R;
  }

  // =====================================================================
  //  Virtual file system: Documents › Unreal Projects › <Project> › <Level>.umap (+ <Project>.uproject)
  // =====================================================================
  const ROOT = ["Documents", "Unreal Projects"];
  function ensureFolder(path) {
    if (window.FilesHelper && FilesHelper.ensureFolder) { try { return FilesHelper.ensureFolder(path); } catch (e) {} }
    let ch = window.VFS ? VFS.ensure() : null; if (!ch) return {};
    for (const seg of path) { if (!ch[seg] || ch[seg].type !== "folder") ch[seg] = { type: "folder", children: {}, created: Date.now() }; ch = ch[seg].children || (ch[seg].children = {}); }
    return ch;
  }
  function peekFolder(path) {
    try { let ch = window.VFS ? VFS.ensure() : null; for (const seg of path) { if (!ch || !ch[seg] || ch[seg].type !== "folder") return null; ch = ch[seg].children; } return ch; } catch (e) { return null; }
  }
  function vfsChanged() { try { State.save(); } catch (e) {} try { window.dispatchEvent(new CustomEvent("vfs-change", { detail: { source: "unreal" } })); } catch (e) {} }
  async function nodeText(node) {
    if (!node) return "";
    if (typeof node.content === "string") return node.content;
    if (node.blob && window.VFS && VFS.getBlob) { try { const b = await VFS.getBlob(node.blob); if (b) return await b.text(); } catch (e) {} }
    return "";
  }
  function writeJson(path, name, obj, extra) {
    const kids = ensureFolder(path), content = JSON.stringify(obj), prev = kids[name];
    let size = content.length; try { size = new Blob([content]).size; } catch (e) {}
    kids[name] = Object.assign({ type: "file", kind: "text", mime: "application/json", size, ts: Date.now(), created: (prev && prev.created) || Date.now(), content }, extra || {});
    return kids[name];
  }
  const validProjName = (s) => /^[A-Za-z][A-Za-z0-9_]{0,19}$/.test(s);
  const validLevelName = (s) => /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(s);
  function listProjects() {
    const kids = peekFolder(ROOT) || {}, out = [];
    Object.keys(kids).forEach((n) => {
      const f = kids[n]; if (!f || f.type !== "folder") return;
      const up = f.children && f.children[n + ".uproject"]; if (!up) return;
      let meta = {}; try { meta = JSON.parse(up.content || "{}"); } catch (e) {}
      out.push({ name: n, ts: up.ts || 0, meta });
    });
    return out.sort((a, b) => b.ts - a.ts);
  }
  function listLevels(project) {
    const kids = peekFolder(ROOT.concat(project)) || {};
    return Object.keys(kids).filter((n) => /\.umap$/i.test(n) && kids[n].type === "file").map((n) => ({ name: n.replace(/\.umap$/i, ""), node: kids[n] })).sort((a, b) => a.name.localeCompare(b.name));
  }
  function uniqueProjName(base) { const kids = peekFolder(ROOT) || {}; if (!kids[base]) return base; let i = 2; while (kids[base + i]) i++; return base + i; }

  // =====================================================================
  //  The editor window (single instance)
  // =====================================================================
  let inst = null, lastDebug = null;
  const thumbsCache = { templates: null, assets: null };
  function store() { const d = S(); d.appData = d.appData || {}; let s = d.appData.unreal; if (!s || typeof s !== "object") s = d.appData.unreal = {}; return s; }
  function ensureCss() { if (document.querySelector('link[href*="css/unreal.css"]')) return; const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "css/unreal.css"; document.head.appendChild(l); }
  function taskbarHeight() { const t = document.querySelector(".taskbar"); if (!t || !t.offsetHeight || getComputedStyle(t).display === "none") return 0; const r = t.getBoundingClientRect(); return r.top > innerHeight / 2 ? Math.min(120, Math.max(0, Math.round(innerHeight - r.top))) : 0; }
  function topWin() { let top = null, z = -Infinity; document.querySelectorAll(".win").forEach((w) => { if (w.style.display === "none" || !w.offsetWidth) return; const zz = +w.style.zIndex || 0; if (zz >= z) { z = zz; top = w; } }); return top; }

  function open(req) {
    req = req || {};
    if (inst && inst.win.isConnected) { inst.focus(); if (req.project) inst.api.openProject(req.project, req.level); return inst.api; }
    ensureCss();
    const coarse = coarseQuery();
    const tbH = taskbarHeight(), availH = innerHeight - tbH;
    const WW = Math.max(360, Math.min(1320, innerWidth - 16)), WH = Math.max(420, Math.min(840, availH - 16));
    const left = Math.max(0, Math.round((innerWidth - WW) / 2)), top = Math.max(0, Math.min(16, Math.round((availH - WH) / 2)));
    const ref = WM.createWindow({ title: "Unreal Project Browser", icon: Icon.mini("unreal", "Unreal Engine"), width: WW, height: WH, left, top, appId: "unreal", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("ue-win"); body.classList.add("ue-host");
    const maximize = () => { try { if (win.classList.contains("maximized")) return; const mx = win.querySelector(".win-controls .max"); if (mx && !mx.disabled) mx.click(); } catch (e) {} };
    if (coarse || innerWidth < 1000 || availH < 600) maximize();
    const sd = store();
    const prefs = Object.assign({ quality: coarse ? "high" : "epic", show: { grid: false, icons: true, fog: true, bloom: true, shadows: true, stats: false }, snap: { grid: true, gridV: 10, rot: true, rotV: 10, scl: false, sclV: 0.25 }, camSpeed: 4, space: "world", tool: "translate", placeOpen: false, cbDock: false, cbFolder: "Shapes", rightW: 330, outH: 0.42 }, sd.prefs || {});
    prefs.show = Object.assign({ grid: false, icons: true, fog: true, bloom: true, shadows: true, stats: false }, prefs.show || {});
    prefs.snap = Object.assign({ grid: true, gridV: 10, rot: true, rotV: 10, scl: false, sclV: 0.25 }, prefs.snap || {});
    if (!QUALITY[prefs.quality]) prefs.quality = "epic";

    body.innerHTML = `<div class="ue-app${coarse ? " ue-touch" : ""}" tabindex="-1">
      <div class="ue-splash"><div class="ue-splash-in">${logoSvg(92)}<div class="ue-splash-t">Unreal Editor</div><div class="ue-splash-v">${UE_VERSION}</div><div class="ue-splash-bar"><i></i></div><div class="ue-splash-s">Initializing...</div></div></div>
      <div class="ue-pb" hidden></div>
      <div class="ue-ed" hidden>
        <div class="ue-menubar">
          <span class="ue-logo" title="Unreal Engine">${logoSvg(22)}</span>
          <nav class="ue-menus">${["File", "Edit", "Window", "Tools", "Build", "Help"].map((m) => `<button class="ue-mbtn" data-menu="${m.toLowerCase()}">${m}</button>`).join("")}</nav>
          <div class="ue-lvltab" title="Current level">${ic("map", 14)}<span class="ue-lvlname">Untitled</span><b class="ue-dirty" hidden>*</b></div>
          <span class="ue-grow"></span>
          <span class="ue-projname"></span>
        </div>
        <div class="ue-toolbar">
          <button class="ue-tb ue-save" title="Save Current Level (Ctrl+S)" aria-label="Save">${ic("save", 18)}</button>
          <button class="ue-tb ue-modebtn" data-menu="mode" title="Select a mode">${ic("select", 16)}<span class="ue-lbl">Selection Mode</span>${ic("chev", 12)}</button>
          <i class="ue-sep"></i>
          <button class="ue-tb ue-quick" data-menu="quick" title="Quickly add to the project" aria-label="Quickly add">${ic("addcube", 18)}${ic("chev", 12)}</button>
          <button class="ue-tb" data-menu="bp" title="Create, open or modify Blueprints" aria-label="Blueprints">${ic("bp", 18)}${ic("chev", 12)}</button>
          <button class="ue-tb" data-menu="cine" title="Cinematics" aria-label="Cinematics">${ic("clap", 18)}${ic("chev", 12)}</button>
          <i class="ue-sep"></i>
          <div class="ue-playgrp">
            <button class="ue-tb ue-play" title="Play this level in the active level editor viewport (Alt+P)" aria-label="Play">${ic("play", 20)}</button>
            <button class="ue-tb ue-pause" title="Pause play session" aria-label="Pause" hidden>${ic("pause", 18)}</button>
            <button class="ue-tb ue-stop" title="Stop (Esc)" aria-label="Stop" hidden>${ic("stop", 17)}</button>
            <button class="ue-tb ue-eject" title="Detach from player controller (F8)" aria-label="Eject" hidden>${ic("eject", 17)}</button>
            <button class="ue-tb ue-playmore" data-menu="play" title="Change Play Mode and Play Settings" aria-label="Play options">${ic("more", 16)}</button>
          </div>
          <i class="ue-sep"></i>
          <button class="ue-tb ue-plat" data-menu="platforms" title="Platforms">${ic("platforms", 17)}<span class="ue-lbl">Platforms</span>${ic("chev", 12)}</button>
          <span class="ue-grow"></span>
          <button class="ue-tb ue-panels" title="Outliner and Details" aria-label="Outliner and Details">${ic("sliders", 17)}<span class="ue-lbl">Details</span></button>
          <button class="ue-tb ue-settings" data-menu="settings" title="Settings">${ic("gear", 17)}<span class="ue-lbl">Settings</span>${ic("chev", 12)}</button>
        </div>
        <div class="ue-main">
          <aside class="ue-left" hidden></aside>
          <section class="ue-vpwrap">
            <div class="ue-vp">
              <div class="ue-vp-bar">
                <div class="ue-vb-l">
                  <button class="ue-vb" data-menu="vpopts" aria-label="Viewport options">${ic("menu", 15)}</button>
                  <button class="ue-vb" data-menu="persp">${ic("persp", 14)}<span>Perspective</span></button>
                  <button class="ue-vb ue-vb-lit" data-menu="viewmode">${ic("lit", 14)}<span class="ue-vm-l">Lit</span></button>
                  <button class="ue-vb" data-menu="show">${ic("show", 14)}<span>Show</span></button>
                </div>
                <div class="ue-vb-r">
                  <div class="ue-vb-grp ue-tools">
                    <button class="ue-vb ue-tool" data-tool="select" title="Select objects (Q)">${ic("select", 14)}</button>
                    <button class="ue-vb ue-tool" data-tool="translate" title="Select and translate objects (W)">${ic("move", 15)}</button>
                    <button class="ue-vb ue-tool" data-tool="rotate" title="Select and rotate objects (E)">${ic("rotate", 15)}</button>
                    <button class="ue-vb ue-tool" data-tool="scale" title="Select and scale objects (R)">${ic("scale", 14)}</button>
                  </div>
                  <button class="ue-vb ue-space" title="Coordinate system: World / Local">${ic("globe", 15)}</button>
                  <div class="ue-vb-grp">
                    <button class="ue-vb ue-snapt" data-snap="grid" title="Grid snapping">${ic("grid", 14)}</button><button class="ue-vb ue-snapv" data-menu="snapgrid" title="Grid snap size"><span class="ue-snapgrid">10</span></button>
                  </div>
                  <div class="ue-vb-grp">
                    <button class="ue-vb ue-snapt" data-snap="rot" title="Rotation snapping">${ic("angle", 14)}</button><button class="ue-vb ue-snapv" data-menu="snaprot" title="Rotation snap angle"><span class="ue-snaprot">10°</span></button>
                  </div>
                  <div class="ue-vb-grp">
                    <button class="ue-vb ue-snapt" data-snap="scl" title="Scale snapping">${ic("snapscale", 14)}</button><button class="ue-vb ue-snapv" data-menu="snapscl" title="Scale snap value"><span class="ue-snapscl">0.25</span></button>
                  </div>
                  <button class="ue-vb ue-camspd" data-menu="camspeed" title="Camera speed">${ic("camera", 15)}<span class="ue-camspd-v">4</span></button>
                </div>
              </div>
              <div class="ue-vp-msg" hidden></div>
              <div class="ue-vp-stats" hidden></div>
              <div class="ue-vp-axis" aria-hidden="true"></div>
              <div class="ue-vp-hud"></div>
              <div class="ue-vp-pie" hidden></div>
              <div class="ue-vp-host"></div>
              <div class="ue-vp-loading" hidden><div class="ue-spin"></div><span>Loading level...</span></div>
            </div>
          </section>
          <div class="ue-rsplit" title="Drag to resize"></div>
          <aside class="ue-right">
            <div class="ue-panel ue-outliner"></div>
            <div class="ue-hsplit" title="Drag to resize"></div>
            <div class="ue-panel ue-details"></div>
          </aside>
          <div class="ue-scrim" hidden></div>
        </div>
        <div class="ue-drawer" hidden></div>
        <div class="ue-status">
          <button class="ue-st ue-st-drawer" title="Content Drawer (Ctrl+Space)">${ic("drawer", 15)}<span>Content Drawer</span></button>
          <button class="ue-st ue-st-log" title="Output Log">${ic("log", 15)}<span>Output Log</span></button>
          <div class="ue-cmd"><span class="ue-cmd-l">Cmd ${ic("chev", 10)}</span><input class="ue-cmd-in" type="text" placeholder="Enter Console Command" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></div>
          <span class="ue-grow"></span>
          <span class="ue-st-txt ue-st-ddc">${ic("rebuild", 13)}<span>Derived Data</span></span>
          <span class="ue-st-txt ue-st-saved">${ic("check", 13)}<span>All Saved</span></span>
          <span class="ue-st-txt ue-st-rc">${ic("x", 12)}<span>Revision Control</span></span>
        </div>
      </div>
      <div class="ue-toasts"></div>
      <div class="ue-layer"></div>
    </div>`;
    const $ = (s, r) => (r || body).querySelector(s);
    const $$ = (s, r) => Array.from((r || body).querySelectorAll(s));
    const rootEl = $(".ue-app"), layer = $(".ue-layer"), edEl = $(".ue-ed"), pbEl = $(".ue-pb"), vpEl = $(".ue-vp"), hostEl = $(".ue-vp-host");
    const outEl = $(".ue-outliner"), detEl = $(".ue-details"), drawerEl = $(".ue-drawer"), leftEl = $(".ue-left");
    let closed = false, W = null, T = null, AD = null;
    let project = null; // { name, template, meta }
    let level = null, levelName = null, dirty = false, unbuilt = 0;
    let selId = null, runtime = null, pieKind = null, pieSnap = null, pieCam = null, pieSel = null, starting = false;
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!closed) fn(); }, ms); timers.add(t); return t; };

    // ---------- Output Log ----------
    const logLines = [];
    let logView = null;
    function log(cat, msg, verb) {
      const line = { t: nowStr(), cat: cat || "LogTemp", msg: String(msg), verb: verb || "" };
      logLines.push(line); if (logLines.length > 800) logLines.splice(0, logLines.length - 800);
      if (logView) logView.append(line);
    }
    log("LogInit", "Build: ++UE5+Release-" + UE_VERSION.slice(0, 3) + "-CL-37670630");
    log("LogInit", "Engine Version: " + UE_VERSION + "-37670630+++UE5+Release-" + UE_VERSION.slice(0, 3));
    log("LogInit", "Platform=Windows12 RHI=WebGL2 (Three.js r160)");

    // ---------- toasts (UE-style notifications, bottom right) ----------
    const toastsEl = $(".ue-toasts");
    function toast(text, o) {
      o = o || {};
      const t = el(`<div class="ue-toast${o.kind ? " ue-toast-" + o.kind : ""}"><div class="ue-toast-ic">${o.progress ? '<div class="ue-spin"></div>' : o.kind === "ok" ? ic("check", 18) : o.kind === "warn" ? ic("help", 18) : logoSvg(18)}</div><div class="ue-toast-b"><div class="ue-toast-t"></div><div class="ue-toast-s"></div>${o.progress ? '<div class="ue-toast-bar"><i></i></div>' : ""}<div class="ue-toast-a"></div></div></div>`);
      t.querySelector(".ue-toast-t").textContent = text; t.querySelector(".ue-toast-s").textContent = o.sub || "";
      (o.actions || []).forEach((a) => { const b = el(`<button class="ue-link"></button>`); b.textContent = a.t; b.onclick = () => { a.f(); if (!o.progress) t.remove(); }; t.querySelector(".ue-toast-a").appendChild(b); });
      toastsEl.appendChild(t);
      const api = {
        set(p, sub) { const i = t.querySelector(".ue-toast-bar i"); if (i) i.style.width = Math.round(clamp(p, 0, 1) * 100) + "%"; if (sub != null) t.querySelector(".ue-toast-s").textContent = sub; },
        done(txt, kind, sub) { t.classList.remove("ue-toast-warn"); t.querySelector(".ue-toast-t").textContent = txt; t.querySelector(".ue-toast-ic").innerHTML = ic(kind === "warn" ? "help" : "check", 18); if (sub != null) t.querySelector(".ue-toast-s").textContent = sub; const b = t.querySelector(".ue-toast-bar"); if (b) b.remove(); t.querySelector(".ue-toast-a").innerHTML = ""; later(() => api.close(), 4200); },
        close() { t.classList.add("ue-toast-out"); later(() => t.remove(), 260); },
        el: t,
      };
      if (!o.progress) later(() => api.close(), o.ms || 3600);
      return api;
    }
    function notify(title, bodyTxt, onClick) { try { if (window.Notify) Notify.show({ icon: Icon.mini("unreal", "Unreal Engine"), title: esc(title), body: esc(bodyTxt), onClick }); } catch (e) {} }

    // ---------- menus ----------
    let menuEl = null, menuAnchor = null;
    function closeMenu() { if (menuEl) { menuEl.remove(); menuEl = null; } if (menuAnchor) { menuAnchor.classList.remove("ue-open"); menuAnchor = null; } }
    function buildMenu(items, cls) {
      const m = el(`<div class="ue-menu ${cls || ""}" role="menu"></div>`);
      items.forEach((it) => {
        if (!it) return;
        if (it.sep) { m.appendChild(el(`<div class="ue-msep"></div>`)); return; }
        if (it.head) { m.appendChild(el(`<div class="ue-mhead">${esc(it.head)}</div>`)); return; }
        if (it.html) { m.appendChild(it.html); return; }
        const b = el(`<button class="ue-mi${it.disabled ? " ue-dis" : ""}${it.checked ? " ue-chk" : ""}" role="menuitem"><span class="ue-mi-ic">${it.checked != null ? (it.checked ? ic(it.radio ? "joystick" : "check", it.radio ? 10 : 14) : "") : it.icon ? ic(it.icon, 15) : ""}</span><span class="ue-mi-t"></span><span class="ue-mi-k">${esc(it.key || "")}</span>${it.sub ? `<span class="ue-mi-sub">${ic("chevR", 12)}</span>` : ""}</button>`);
        b.querySelector(".ue-mi-t").textContent = it.label;
        if (it.title) b.title = it.title;
        if (it.disabled) b.disabled = true;
        b.onclick = (e) => {
          e.stopPropagation();
          if (it.sub) {
            const ex = m.querySelector(".ue-menu-sub"); if (ex) { if (ex.__for === b) return; ex.remove(); $$(".ue-mi.ue-open", m).forEach((x) => x.classList.remove("ue-open")); }
            const sm = buildMenu(typeof it.sub === "function" ? it.sub() : it.sub, "ue-menu-sub"); sm.__for = b; b.classList.add("ue-open"); m.appendChild(sm);
            const br = b.getBoundingClientRect(), mr = m.getBoundingClientRect(), lr = layer.getBoundingClientRect();
            sm.style.top = (br.top - mr.top - 4) + "px"; sm.style.left = (mr.width - 4) + "px";
            requestAnimationFrame(() => { const sr = sm.getBoundingClientRect(); if (sr.right > lr.right - 4) sm.style.left = (-sr.width + 4) + "px"; if (sr.bottom > lr.bottom - 4) sm.style.top = Math.max(-(mr.top - lr.top), br.top - mr.top - (sr.bottom - lr.bottom) - 8) + "px"; });
            return;
          }
          if (!it.keep) closeMenu();
          if (it.action) it.action(); else if (it.keep && it.toggle) { it.toggle(); }
        };
        if (!coarse && it.sub) b.onmouseenter = () => { if (!b.classList.contains("ue-open")) b.click(); };
        m.appendChild(b);
      });
      return m;
    }
    function openMenu(anchor, items, o) {
      o = o || {};
      if (menuAnchor === anchor && menuEl) { closeMenu(); return; }
      closeMenu();
      const m = buildMenu(items); menuEl = m; layer.appendChild(m);
      if (anchor && anchor.classList) { menuAnchor = anchor; anchor.classList.add("ue-open"); }
      const lr = layer.getBoundingClientRect();
      let x, y;
      if (o.at) { x = o.at.x - lr.left; y = o.at.y - lr.top; } else { const r = anchor.getBoundingClientRect(); x = (o.alignRight ? r.right - lr.left : r.left - lr.left); y = r.bottom - lr.top + 2; }
      m.style.left = x + "px"; m.style.top = y + "px";
      const mr = m.getBoundingClientRect();
      if (o.alignRight) m.style.left = Math.max(4, x - mr.width) + "px";
      if (mr.right > lr.right - 4) m.style.left = Math.max(4, lr.width - mr.width - 4) + "px";
      if (mr.bottom > lr.bottom - 4) { m.style.top = Math.max(4, lr.height - mr.height - 4) + "px"; }
    }
    const onDocDown = (e) => { if (menuEl && !menuEl.contains(e.target) && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu(); };
    document.addEventListener("pointerdown", onDocDown, true);

    // ---------- modal dialogs ----------
    let modalEl = null;
    function modal(title, content, buttons, o) {
      o = o || {};
      return new Promise((resolve) => {
        if (modalEl) modalEl.__finish(null);
        const mask = el(`<div class="ue-mask"><div class="ue-dlg${o.wide ? " ue-dlg-wide" : ""}" role="dialog" aria-modal="true"><div class="ue-dlg-h">${logoSvg(16)}<span></span><button class="ue-dlg-x" aria-label="Close">${ic("x", 14)}</button></div><div class="ue-dlg-b"></div><div class="ue-dlg-f"></div></div></div>`);
        mask.querySelector(".ue-dlg-h span").textContent = title;
        const bEl = mask.querySelector(".ue-dlg-b"); if (typeof content === "string") bEl.innerHTML = content; else bEl.appendChild(content);
        let done = false;
        const finish = (v) => { if (done) return; done = true; mask.remove(); if (modalEl === mask) modalEl = null; resolve(v); };
        mask.__finish = finish;
        (buttons || [{ t: "OK", v: true, primary: true }]).forEach((b) => {
          const btn = el(`<button class="ue-btn${b.primary ? " ue-btn-p" : ""}${b.danger ? " ue-btn-d" : ""}"></button>`); btn.textContent = b.t;
          btn.onclick = () => { const v = typeof b.v === "function" ? b.v(bEl) : b.v; if (v === undefined) return; finish(v); };
          mask.querySelector(".ue-dlg-f").appendChild(btn);
        });
        mask.querySelector(".ue-dlg-x").onclick = () => finish(null);
        mask.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); finish(null); } else if (e.key === "Enter" && e.target.tagName === "INPUT") { const p = mask.querySelector(".ue-btn-p"); if (p) { e.preventDefault(); p.click(); } } });
        layer.appendChild(mask); modalEl = mask;
        const f = mask.querySelector("input,select"); if (f && !coarse) setTimeout(() => { try { f.focus(); f.select && f.select(); } catch (e) {} }, 30);
      });
    }
    function promptBox(title, label, value, validate, hint) {
      const b = el(`<div class="ue-form"><label class="ue-fl"><span></span><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="ue-fhint"></div></div>`);
      b.querySelector("span").textContent = label; const inp = b.querySelector("input"); inp.value = value || ""; b.querySelector(".ue-fhint").textContent = hint || "";
      return modal(title, b, [{ t: "OK", primary: true, v: () => { const v = inp.value.trim(); const err = validate ? validate(v) : (v ? "" : "Enter a name."); if (err) { b.querySelector(".ue-fhint").textContent = err; b.querySelector(".ue-fhint").classList.add("ue-err"); return undefined; } return v; } }, { t: "Cancel", v: null }]);
    }
    function confirmBox(title, text, okText) { return modal(title, `<p class="ue-ptext">${esc(text)}</p>`, [{ t: okText || "OK", primary: true, v: true }, { t: "Cancel", v: false }]); }

    // =================================================================
    //  Render loop: on demand while editing (idle = no frames), continuous in PIE / while flying
    // =================================================================
    let raf = 0, needs = false, lastT = 0, fps = 0, fpsAcc = 0, fpsN = 0, lastFrameMs = 0;
    const statsEl = $(".ue-vp-stats");
    const isHidden = () => closed || document.hidden || !win.isConnected || win.style.display === "none" || edEl.hidden;
    function invalidate() { needs = true; if (!raf && !closed) raf = requestAnimationFrame(frame); }
    function frame(t) {
      raf = 0; if (closed || !W) return;
      if (isHidden()) { lastT = 0; return; } // resumed by the visibility observers below
      const dt = lastT ? Math.min(0.1, (t - lastT) / 1000) : 1 / 60; lastT = t;
      let cont = false;
      const t0 = performance.now();
      if (runtime) { runtime.step(dt * (runtime.slomo || 1)); cont = true; if (!runtime.possessed) flyStep(dt); }
      else if (flyStep(dt)) cont = true;
      if (needs || cont) { needs = false; W.render(); }
      lastFrameMs = performance.now() - t0;
      if (cont) { fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; drawStats(); } raf = requestAnimationFrame(frame); }
      else { lastT = 0; drawStats(); }
    }
    function drawStats() {
      if (!prefs.show.stats) { statsEl.hidden = true; return; }
      statsEl.hidden = false;
      const info = W && W.renderer.info;
      statsEl.innerHTML = `<div><b>${runtime ? fps.toFixed(2) : "--"}</b> FPS</div><div>${lastFrameMs.toFixed(2)} ms</div><div class="ue-dim">Draws: ${info ? info.render.calls : 0}  Tris: ${info ? (info.render.triangles / 1000).toFixed(1) + "K" : 0}</div>`;
    }
    const onVis = () => { if (!document.hidden) invalidate(); };
    document.addEventListener("visibilitychange", onVis);
    const winObs = new MutationObserver(() => { if (!isHidden()) { invalidate(); later(() => layoutCheck(), 60); } else if (runtime) runtime.clearKeys(); });
    winObs.observe(win, { attributes: true, attributeFilter: ["style", "class"] });

    // =================================================================
    //  Editor camera (orbit / look / pan / dolly / fly)
    // =================================================================
    const cam = { pos: null, yaw: 0.75, pitch: -0.38, dist: 22 };
    let tv = null, tv2 = null;
    function camFwd(out) { return out.set(-Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch)); }
    function applyCam() {
      if (!W) return; const c = W.camera; c.position.copy(cam.pos); c.rotation.set(cam.pitch, cam.yaw, 0, "YXZ");
      camFwd(tv); W.focus.copy(cam.pos).addScaledVector(tv, Math.min(cam.dist, 40)); W.focus.y = 0; invalidate(); drawAxis();
    }
    function pivot() { return cam.pos.clone().addScaledVector(camFwd(tv), cam.dist); }
    function camLookAt(target, dist, yaw, pitch) { if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; cam.dist = dist; cam.pos.copy(target).addScaledVector(camFwd(tv), -dist); applyCam(); }
    function orbit(dx, dy) { const p = pivot(); cam.yaw -= dx * 0.0065; cam.pitch = clamp(cam.pitch - dy * 0.0055, -1.52, 1.52); cam.pos.copy(p).addScaledVector(camFwd(tv), -cam.dist); applyCam(); }
    function look(dx, dy) { cam.yaw -= dx * 0.0042; cam.pitch = clamp(cam.pitch - dy * 0.0042, -1.55, 1.55); applyCam(); }
    function pan(dx, dy) { const k = Math.max(0.004, cam.dist * 0.0016); const r = tv2.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); const u = new T.Vector3(0, 1, 0).applyEuler(new T.Euler(cam.pitch, cam.yaw, 0, "YXZ")); cam.pos.addScaledVector(r, -dx * k).addScaledVector(u, dy * k); applyCam(); }
    function dolly(amount) { const step = amount * Math.max(0.35, cam.dist * 0.14); cam.pos.addScaledVector(camFwd(tv), step); cam.dist = Math.max(0.6, cam.dist - step); applyCam(); }
    const flyKeys = {};
    let rmb = false;
    function flyStep(dt) {
      if (!W || (runtime && runtime.possessed)) return false;
      const k = flyKeys; const any = (rmb && (k.KeyW || k.KeyS || k.KeyA || k.KeyD || k.KeyQ || k.KeyE)) || k.ArrowUp || k.ArrowDown || k.ArrowLeft || k.ArrowRight;
      if (!any) return false;
      const sp = Math.pow(2, prefs.camSpeed - 1) * 0.55 * (k.ShiftLeft || k.ShiftRight ? 3 : 1) * dt;
      const f = camFwd(tv), r = tv2.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
      const fw = ((rmb && k.KeyW) || k.ArrowUp ? 1 : 0) - ((rmb && k.KeyS) || k.ArrowDown ? 1 : 0), st = ((rmb && k.KeyD) || k.ArrowRight ? 1 : 0) - ((rmb && k.KeyA) || k.ArrowLeft ? 1 : 0), up = (rmb && k.KeyE ? 1 : 0) - (rmb && k.KeyQ ? 1 : 0);
      cam.pos.addScaledVector(f, fw * sp).addScaledVector(r, st * sp); cam.pos.y += up * sp;
      applyCam(); return true;
    }
    function focusSel() {
      if (!selId || !W) return;
      const b = W.localBounds(selId); const rec = W.objs.get(selId); if (!rec) return;
      let c, r;
      if (b) { const s = b.getBoundingSphere(new T.Sphere()); c = s.center; r = Math.max(0.4, s.radius); } else { c = rec.root.getWorldPosition(new T.Vector3()); r = 0.8; }
      const target = Math.max(2, r * 2.6);
      animateCam(c, target);
    }
    let camAnim = 0;
    function animateCam(c, dist) {
      const from = pivot(), d0 = cam.dist, t0 = performance.now();
      cancelAnimationFrame(camAnim);
      const stepA = () => { const k = clamp((performance.now() - t0) / 260, 0, 1), e = 1 - Math.pow(1 - k, 3); const p = from.clone().lerp(c, e); camLookAt(p, d0 + (dist - d0) * e); if (k < 1 && !closed) camAnim = requestAnimationFrame(stepA); };
      stepA();
    }
    // XYZ axis indicator (bottom-left), drawn as SVG in UE colours (X red, Y green, Z blue / up)
    const axisEl = $(".ue-vp-axis");
    function drawAxis() {
      if (!W) return;
      const q = W.camera.quaternion.clone().invert();
      const pr = (v) => { const p = v.clone().applyQuaternion(q); return [22 + p.x * 15, 22 - p.y * 15, p.z]; };
      const ax = [["X", new T.Vector3(1, 0, 0), "#f0503c"], ["Y", new T.Vector3(0, 0, 1), "#6fd04a"], ["Z", new T.Vector3(0, 1, 0), "#3d8bff"]].map((a) => [a[0], pr(a[1]), a[2]]).sort((a, b) => a[1][2] - b[1][2]);
      axisEl.innerHTML = `<svg viewBox="0 0 44 44" width="44" height="44">${ax.map((a) => `<line x1="22" y1="22" x2="${a[1][0].toFixed(1)}" y2="${a[1][1].toFixed(1)}" stroke="${a[2]}" stroke-width="2" stroke-linecap="round"/><text x="${(22 + (a[1][0] - 22) * 1.32).toFixed(1)}" y="${(22 + (a[1][1] - 22) * 1.32 + 3).toFixed(1)}" fill="${a[2]}" font-size="8" font-weight="700" text-anchor="middle">${a[0]}</text>`).join("")}</svg>`;
    }

    // =================================================================
    //  Undo / dirty / autosave
    // =================================================================
    const undoStack = [], redoStack = [];
    let pending = null, autosaveTimer = 0;
    function beginEdit() { if (pending == null && level) pending = JSON.stringify(level); }
    function endEdit(label) {
      if (pending == null) return; const before = pending; pending = null;
      if (JSON.stringify(level) === before) return;
      undoStack.push(before); if (undoStack.length > 80) undoStack.shift(); redoStack.length = 0;
      markDirty(); if (label) log("LogEditorTransaction", "Transaction: " + label);
    }
    function edit(fn, label) { beginEdit(); fn(); endEdit(label); }
    function markDirty() {
      dirty = true; updateTitle();
      clearTimeout(autosaveTimer); autosaveTimer = later(autosave, 1500);
    }
    function autosave() {
      if (!project || !level) return;
      try { const s = store(); s.autosave = dirty ? { project: project.name, level: levelName, data: clone(level), ts: Date.now() } : null; State.save(); } catch (e) {}
    }
    function restoreJson(json) {
      const L = normalizeLevel(JSON.parse(json)); if (!L) return;
      level = L; W.setLevel(level);
      if (selId && !level.actors.some((a) => a.id === selId)) selId = null;
      select(selId, { quiet: true }); renderOutliner(); markDirty();
    }
    function undo() { if (runtime) return; if (!undoStack.length) { toast("Nothing to undo", { ms: 1400 }); return; } redoStack.push(JSON.stringify(level)); restoreJson(undoStack.pop()); log("LogEditorTransaction", "Undo"); }
    function redo() { if (runtime) return; if (!redoStack.length) { toast("Nothing to redo", { ms: 1400 }); return; } undoStack.push(JSON.stringify(level)); restoreJson(redoStack.pop()); log("LogEditorTransaction", "Redo"); }
    function updateTitle() {
      $(".ue-lvlname").textContent = level ? level.name : "Untitled";
      $(".ue-dirty").hidden = !dirty;
      const sv = $(".ue-st-saved"); sv.classList.toggle("ue-unsaved", dirty); sv.querySelector("span").textContent = dirty ? "1 Unsaved" : "All Saved"; sv.querySelector("svg").outerHTML = dirty ? ic("save", 13) : ic("check", 13);
      try { const t = win.querySelector(".win-titlebar .t-text"); if (t) t.textContent = project ? project.name + (dirty ? "*" : "") + " - Unreal Editor" : "Unreal Project Browser"; } catch (e) {}
      $(".ue-projname").textContent = project ? project.name : "";
      updateUnbuilt();
    }
    function bumpUnbuilt(a) { if (!a) return; if (isLight(a.type) || (a.type === "StaticMeshActor" && a.mobility === "Static")) { unbuilt++; updateUnbuilt(); } }
    function updateUnbuilt() { const m = $(".ue-vp-msg"); const show = unbuilt > 0 && !runtime && !(W && W.gameView); m.hidden = !show; if (show) m.textContent = "LIGHTING NEEDS TO BE REBUILT (" + unbuilt + " unbuilt object" + (unbuilt === 1 ? "" : "s") + ")"; }

    // =================================================================
    //  Selection + gizmo (TransformControls)
    // =================================================================
    let tc = null;
    const actorById = (id) => (level ? level.actors.find((a) => a.id === id) : null) || null;
    function setupGizmo() {
      if (!AD.TransformControls) { log("LogEditor", "TransformControls unavailable: transform actors from the Details panel.", "warn"); return; }
      tc = new AD.TransformControls(W.camera, W.canvas);
      tc.setSize(coarse ? 1.3 : 1);
      // UE colours: X red, Y green, Z (up) blue — three.js's Y is UE's Z.
      const col = { X: 0xe8322a, Y: 0x2f6bff, Z: 0x47c22b, XY: 0x47c22b, XZ: 0x2f6bff, YZ: 0xe8322a };
      tc._gizmo.traverse((o) => { if (o.material && col[o.name] != null && o.material.color) { o.material = o.material.clone(); o.material.color.setHex(col[o.name]); } });
      W.overlay.add(tc);
      tc.addEventListener("change", invalidate);
      tc.addEventListener("dragging-changed", (e) => { if (e.value) { beginEdit(); } else { const a = actorById(selId); endEdit(a ? "Move " + a.name : "Transform"); if (a) { W.applyActor(a); bumpUnbuilt(a); } renderDetailsSoon(); } });
      tc.addEventListener("objectChange", onGizmoChange);
      applySnaps();
    }
    function onGizmoChange() {
      const a = actorById(selId), rec = a && W.objs.get(a.id); if (!rec) return;
      const r = rec.root;
      a.pos = [r3(r.position.x), r3(r.position.y), r3(r.position.z)];
      r.rotation.reorder("YZX");
      a.rot = [r.rotation.x, r.rotation.y, r.rotation.z].map((v) => Math.round(v / DEG * 100) / 100);
      if (a.type === "StaticMeshActor" || a.type === "TriggerBox") a.scl = [r.scale.x, r.scale.y, r.scale.z].map((v) => Math.round(v * 10000) / 10000);
      else r.scale.set(1, 1, 1);
      if (a.type === "DirectionalLight" || a.type === "SpotLight") W.updateEnv();
      refreshTransformFields(); invalidate();
    }
    function applySnaps() {
      if (!tc) return; const s = prefs.snap;
      tc.setTranslationSnap(s.grid ? s.gridV / 100 : null); tc.setRotationSnap(s.rot ? s.rotV * DEG : null); tc.setScaleSnap(s.scl ? s.sclV : null);
      tc.setSpace(prefs.space);
      $$(".ue-snapt").forEach((b) => b.classList.toggle("ue-on", !!s[b.dataset.snap]));
      $(".ue-snapgrid").textContent = String(s.gridV); $(".ue-snaprot").textContent = s.rotV + "°"; $(".ue-snapscl").textContent = String(s.sclV);
      $(".ue-space").innerHTML = ic(prefs.space === "world" ? "globe" : "local", 15); $(".ue-space").title = prefs.space === "world" ? "World coordinates (click for Local)" : "Local coordinates (click for World)";
      $(".ue-camspd-v").textContent = String(prefs.camSpeed);
      $$(".ue-tool").forEach((b) => b.classList.toggle("ue-on", b.dataset.tool === prefs.tool));
    }
    function attachGizmo() {
      if (!tc) return;
      const rec = selId && W.objs.get(selId);
      if (rec && prefs.tool !== "select" && !runtime && !rec.a.hidden) { tc.setMode(prefs.tool); if (tc.object !== rec.root) tc.attach(rec.root); }
      else if (tc.object) tc.detach();
      invalidate();
    }
    function setTool(t) { prefs.tool = t; savePrefs(); applySnaps(); attachGizmo(); }
    function select(id, o) {
      o = o || {};
      if (id && !actorById(id)) id = null;
      const changed = id !== selId; selId = id;
      if (W) W.setSelected(id);
      attachGizmo();
      markOutlinerSel();
      if (changed || !o.quiet) renderDetails();
      if (changed && id && !o.quiet) { const a = actorById(id); if (a) log("LogEditor", "Selected " + a.name); }
      invalidate();
    }

    // =================================================================
    //  Actor operations
    // =================================================================
    const SHAPE_NAMES = { cube: "Cube", sphere: "Sphere", cylinder: "Cylinder", cone: "Cone", plane: "Plane", wedge: "Wedge", stairs: "Stairs", torus: "Torus", pipe: "Pipe" };
    const BPS = {
      rotator: { label: "BP_Rotator", icon: "rotate", desc: "A gold torus with a Rotating Movement component." },
      bouncy: { label: "BP_BouncyBall", icon: "sphere", desc: "A physics ball with Projectile Movement that bounces." },
      jumppad: { label: "BP_JumpPad", icon: "trigger", desc: "A Trigger Box that launches the character." },
      physcube: { label: "BP_PhysicsCube", icon: "cube", desc: "A cube that simulates physics." },
    };
    function specActor(spec, point) {
      const p = point || new T.Vector3();
      const at = (dy) => [r3(p.x), r3(p.y + dy), r3(p.z)];
      const names = level.actors;
      if (spec.kind === "shape") { const a = mkActor("StaticMeshActor", { name: nameUniq(names, SHAPE_NAMES[spec.shape] || "Cube"), shape: spec.shape, pos: at(spec.shape === "plane" ? 0.01 : 0.5), matName: spec.mat || DEFAULT_MAT }); return a; }
      if (spec.kind === "prop") return mkActor("StaticMeshActor", { name: nameUniq(names, PROPS[spec.prop].label), shape: "cube", prop: spec.prop, pos: at(0.5) });
      if (spec.kind === "bp") {
        if (spec.bp === "rotator") return mkActor("StaticMeshActor", { name: nameUniq(names, "BP_Rotator"), shape: "torus", pos: at(1.5), matName: "M_Metal_Gold", mobility: "Movable", comps: { rotating: { rate: [0, 90, 0] } } });
        if (spec.bp === "bouncy") return mkActor("StaticMeshActor", { name: nameUniq(names, "BP_BouncyBall"), shape: "sphere", pos: at(1.5), scl: [0.6, 0.6, 0.6], matName: "M_Plastic_Red", mobility: "Movable", physics: { simulate: true, mass: 0 }, comps: { projectile: { speed: 600, bounce: true, bounciness: 0.85, gravityScale: 1 } } });
        if (spec.bp === "jumppad") return mkActor("TriggerBox", { name: nameUniq(names, "BP_JumpPad"), pos: at(0.5), scl: [2, 1, 2], trigger: { action: "launch", text: "Boing!", launch: 1100 } });
        if (spec.bp === "physcube") return mkActor("StaticMeshActor", { name: nameUniq(names, "BP_PhysicsCube"), shape: "cube", pos: at(0.5), matName: "M_Plastic_Blue", mobility: "Movable", physics: { simulate: true, mass: 0 } });
      }
      const t = spec.type;
      const base = { PointLight: "PointLight", SpotLight: "SpotLight", DirectionalLight: "DirectionalLight", SkyLight: "SkyLight", SkyAtmosphere: "SkyAtmosphere", ExponentialHeightFog: "ExponentialHeightFog", PlayerStart: "PlayerStart", TriggerBox: "TriggerBox" }[t] || t;
      const dy = { PointLight: 1.6, SpotLight: 3, DirectionalLight: 3, SkyLight: 2, SkyAtmosphere: 2, ExponentialHeightFog: 1, PlayerStart: 0.92, TriggerBox: 1 }[t] || 0.5;
      const o = { name: nameUniq(names, base), pos: at(dy) };
      if (t === "SpotLight") o.rot = [0, 0, -90];
      if (t === "DirectionalLight") o.rot = [0, -30, -50];
      if (t === "TriggerBox") o.scl = [2, 2, 2];
      if (t === "PlayerStart") o.rot = [0, Math.round((cam.yaw + Math.PI / 2) / DEG / 15) * 15 - 180, 0];
      return mkActor(t, o);
    }
    function viewCenterPoint() {
      if (!W) return new T.Vector3();
      const r = W.canvas.getBoundingClientRect(); const s = W.surfaceAt(r.left + r.width / 2, r.top + r.height / 2);
      return s ? s.point : pivot();
    }
    function addActor(a, o) {
      o = o || {};
      if (runtime) { toast("Stop the play session to add actors", { kind: "warn" }); return null; }
      edit(() => level.actors.push(a), "Place " + a.name);
      if (!o.built) W.buildActor(a);
      if (a.type === "DirectionalLight" || a.type === "SkyAtmosphere" || a.type === "SkyLight" || a.type === "ExponentialHeightFog") W.updateEnv();
      log("LogActorFactory", "Actor Factory attempting to spawn " + (CLASSES[a.type] ? CLASSES[a.type].label : a.type) + " → " + a.name);
      bumpUnbuilt(a);
      renderOutliner(); select(a.id); return a;
    }
    function place(spec, point) { if (!level) return null; return addActor(specActor(spec, point || viewCenterPoint())); }
    function deleteActor(id) {
      const a = actorById(id); if (!a || runtime) return;
      edit(() => { level.actors = level.actors.filter((x) => x.id !== id); }, "Delete " + a.name);
      W.removeActor(id); W.updateEnv(); if (selId === id) select(null); renderOutliner(); bumpUnbuilt(a);
      log("LogEditor", "Deleted actor " + a.name);
    }
    let clip = null;
    function dupActor(id, offset) {
      const a = actorById(id); if (!a || runtime) return null;
      const n = clone(a); n.id = uid(); n.name = nameUniq(level.actors, a.name.replace(/\d+$/, "") || a.type);
      const off = offset == null ? (prefs.snap.grid ? Math.max(0.1, prefs.snap.gridV / 100) : 0.5) : offset;
      n.pos = [r3(a.pos[0] + off), a.pos[1], r3(a.pos[2] + off)];
      return addActor(normalizeLevel({ actors: [n] }).actors[0]);
    }
    function copySel() { const a = actorById(selId); if (!a) return; clip = clone(a); toast("Copied " + a.name, { ms: 1300 }); try { if (navigator.clipboard) navigator.clipboard.writeText(JSON.stringify({ unrealActor: clip })).catch(() => {}); } catch (e) {} }
    function paste() { if (!clip || runtime) return; const n = clone(clip); n.id = uid(); n.name = nameUniq(level.actors, clip.name.replace(/\d+$/, "") || clip.type); const p = viewCenterPoint(); n.pos = [r3(p.x), r3(p.y + (clip.pos[1] - Math.floor(clip.pos[1])) + 0.0), r3(p.z)]; if (clip.type === "StaticMeshActor") n.pos[1] = r3(p.y + Math.abs(clip.scl[1]) / 2); addActor(normalizeLevel({ actors: [n] }).actors[0]); }
    function renameActor(id) {
      const a = actorById(id); if (!a) return;
      promptBox("Rename", "Actor label", a.name, (v) => (!v ? "Enter a label." : v.length > 64 ? "Too long." : "")).then((v) => { if (!v || v === a.name) return; edit(() => { a.name = v; }, "Rename"); W.applyActor(a); renderOutliner(); renderDetails(); });
    }
    function toggleHidden(id) { const a = actorById(id); if (!a || runtime) return; edit(() => { a.hidden = !a.hidden; }, a.hidden ? "Show" : "Hide"); W.applyActor(a); W.updateEnv(); attachGizmo(); renderOutliner(); renderDetails(); invalidate(); }
    function snapToFloor(id) {
      const a = actorById(id), rec = a && W.objs.get(id); if (!rec || runtime) return;
      const b = W.localBounds(id); const bottom = b ? b.min.y : a.pos[1];
      const ray = new T.Raycaster(new T.Vector3(a.pos[0], bottom + 0.01, a.pos[2]), new T.Vector3(0, -1, 0), 0, 500);
      const meshes = []; W.objs.forEach((r) => { if (r.a.id !== id && !r.a.hidden) r.meshes.forEach((m) => meshes.push(m)); });
      const h = ray.intersectObjects(meshes, false); const gy = h.length ? h[0].point.y : 0;
      edit(() => { a.pos[1] = r3(a.pos[1] - (bottom - gy)); }, "Snap to floor"); W.applyActor(a); refreshTransformFields(); invalidate();
    }
    function resetXf(id, k) { const a = actorById(id); if (!a) return; edit(() => { a[k] = k === "scl" ? [1, 1, 1] : [0, 0, 0]; }, "Reset " + k); W.applyActor(a); renderDetails(); invalidate(); }
    function actorMenu(id) {
      const a = actorById(id); if (!a) return [];
      return [
        { head: a.name },
        { label: "Cut", icon: "trash", key: "Ctrl+X", action: () => { select(id); copySel(); deleteActor(id); } },
        { label: "Copy", icon: "copy", key: "Ctrl+C", action: () => { select(id); copySel(); } },
        { label: "Paste", icon: "copy", key: "Ctrl+V", disabled: !clip, action: paste },
        { label: "Duplicate", icon: "copy", key: "Ctrl+D", action: () => dupActor(id) },
        { label: "Delete", icon: "trash", key: "Delete", action: () => deleteActor(id) },
        { label: "Rename", icon: "sliders", key: "F2", action: () => renameActor(id) },
        { sep: true },
        { label: "Focus", icon: "focus", key: "F", action: () => { select(id); focusSel(); } },
        { label: "Snap Object to Floor", icon: "move", key: "End", action: () => snapToFloor(id) },
        { label: a.hidden ? "Show Selected" : "Hide Selected", icon: a.hidden ? "eye" : "eyeoff", key: "H", action: () => toggleHidden(id) },
        { label: "Transform", icon: "move", sub: [{ label: "Reset Location", action: () => resetXf(id, "pos") }, { label: "Reset Rotation", action: () => resetXf(id, "rot") }, { label: "Reset Scale", action: () => resetXf(id, "scl") }] },
      ];
    }

    // =================================================================
    //  Outliner
    // =================================================================
    const collapsed = new Set();
    let outFilter = "";
    outEl.innerHTML = `<div class="ue-ph"><span class="ue-ph-tab ue-on">${ic("world", 14)}<span>Outliner</span></span><span class="ue-grow"></span><button class="ue-ph-x ue-drawer-close" aria-label="Close panel">${ic("x", 13)}</button></div>
      <div class="ue-otb"><button class="ue-ibtn ue-oadd" data-menu="quick" title="Add actor">${ic("plus", 15)}</button><div class="ue-search">${ic("search", 13)}<input class="ue-osearch" type="search" placeholder="Search..." autocomplete="off" spellcheck="false"></div></div>
      <div class="ue-ocols"><span class="ue-oc-v">${ic("eye", 13)}</span><span class="ue-oc-n">Item Label ${ic("chev", 9)}</span><span class="ue-oc-t">Type</span></div>
      <div class="ue-olist" role="tree" tabindex="0"></div>
      <div class="ue-ofoot"></div>`;
    const olist = $(".ue-olist", outEl);
    const typeLabel = (a) => (a.type === "StaticMeshActor" ? (a.prop ? "StaticMeshActor" : "StaticMeshActor") : a.type);
    function renderOutliner() {
      if (!level) { olist.innerHTML = ""; return; }
      const f = outFilter.toLowerCase();
      const acts = level.actors.filter((a) => !f || a.name.toLowerCase().includes(f) || a.type.toLowerCase().includes(f));
      const folders = {}; const rootActs = [];
      acts.forEach((a) => { if (a.folder) (folders[a.folder] = folders[a.folder] || []).push(a); else rootActs.push(a); });
      const byName = (x, y) => x.name.localeCompare(y.name, undefined, { numeric: true });
      const row = (a, depth) => `<div class="ue-orow${a.id === selId ? " ue-sel" : ""}${a.hidden ? " ue-hid" : ""}" data-id="${a.id}" role="treeitem" style="--d:${depth}"><button class="ue-oeye" data-eye="${a.id}" aria-label="Toggle visibility">${ic(a.hidden ? "eyeoff" : "eye", 13)}</button><span class="ue-on-n">${ic(a.prop ? PROPS[a.prop].icon : a.type === "StaticMeshActor" ? (SHAPES[a.shape] || SHAPES.cube).icon : CLASSES[a.type].icon, 14)}<span>${esc(a.name)}</span></span><span class="ue-on-t">${esc(typeLabel(a))}</span></div>`;
      let html = `<div class="ue-orow ue-oworld" data-world="1" style="--d:0"><span class="ue-oeye">${ic("eye", 13)}</span><span class="ue-on-n">${ic("map", 14)}<span>${esc(level.name)} ${runtime ? "(Play In Editor)" : "(Editor)"}</span></span><span class="ue-on-t">World</span></div>`;
      Object.keys(folders).sort().forEach((fn) => {
        const open = !collapsed.has(fn) || !!f;
        html += `<div class="ue-orow ue-ofolder" data-folder="${esc(fn)}" style="--d:1"><span class="ue-oeye">${ic("eye", 13)}</span><span class="ue-on-n"><span class="ue-ochev${open ? " ue-open" : ""}">${ic("chevR", 10)}</span>${ic(open ? "folderO" : "folder", 14)}<span>${esc(fn)}</span></span><span class="ue-on-t">Folder</span></div>`;
        if (open) folders[fn].sort(byName).forEach((a) => { html += row(a, 2); });
      });
      rootActs.sort(byName).forEach((a) => { html += row(a, 1); });
      olist.innerHTML = html;
      $(".ue-ofoot", outEl).textContent = level.actors.length + " actors" + (selId ? " (1 selected)" : "");
    }
    function markOutlinerSel() {
      $$(".ue-orow", olist).forEach((r) => r.classList.toggle("ue-sel", r.dataset.id === selId));
      $(".ue-ofoot", outEl).textContent = level ? level.actors.length + " actors" + (selId ? " (1 selected)" : "") : "";
      const r = selId && olist.querySelector(`.ue-orow[data-id="${selId}"]`); if (r) { const lr = olist.getBoundingClientRect(), rr = r.getBoundingClientRect(); if (rr.top < lr.top) olist.scrollTop -= lr.top - rr.top; else if (rr.bottom > lr.bottom) olist.scrollTop += rr.bottom - lr.bottom; }
    }
    $(".ue-osearch", outEl).addEventListener("input", (e) => { outFilter = e.target.value; renderOutliner(); });
    let olp = null;
    olist.addEventListener("click", (e) => {
      const eye = e.target.closest("[data-eye]"); if (eye) { e.stopPropagation(); toggleHidden(eye.dataset.eye); return; }
      const fo = e.target.closest("[data-folder]"); if (fo) { const n = fo.dataset.folder; if (collapsed.has(n)) collapsed.delete(n); else collapsed.add(n); renderOutliner(); return; }
      const r = e.target.closest(".ue-orow[data-id]"); if (r) { if (olp && olp.fired) return; select(r.dataset.id); if (isNarrow() && coarse) { /* keep drawer open */ } }
      else if (e.target.closest(".ue-oworld")) select(null);
    });
    olist.addEventListener("dblclick", (e) => { const r = e.target.closest(".ue-orow[data-id]"); if (r) { select(r.dataset.id); focusSel(); } });
    olist.addEventListener("contextmenu", (e) => { const r = e.target.closest(".ue-orow[data-id]"); if (!r) return; e.preventDefault(); select(r.dataset.id); openMenu(null, actorMenu(r.dataset.id), { at: { x: e.clientX, y: e.clientY } }); });
    olist.addEventListener("pointerdown", (e) => {
      const r = e.target.closest(".ue-orow[data-id]"); if (!r || e.pointerType !== "touch") return;
      const st = { x: e.clientX, y: e.clientY, fired: false, id: r.dataset.id };
      st.t = setTimeout(() => { st.fired = true; select(st.id); openMenu(null, actorMenu(st.id), { at: { x: st.x, y: st.y } }); }, 520);
      olp = st;
    });
    const olpEnd = (e) => { if (olp) { clearTimeout(olp.t); if (e.type === "pointermove" && Math.hypot(e.clientX - olp.x, e.clientY - olp.y) < 8) return; if (e.type !== "pointermove") setTimeout(() => { olp = null; }, 0); else { olp.t = 0; } } };
    olist.addEventListener("pointermove", olpEnd); olist.addEventListener("pointerup", olpEnd); olist.addEventListener("pointercancel", olpEnd);

    // =================================================================
    //  Details panel (UE axis mapping: X = x, Y = z, Z = y; centimetres; Roll / Pitch / Yaw)
    // =================================================================
    let dtab = "details", dSearch = "";
    const fields = {};
    let fseq = 0;
    const UEAX = [0, 2, 1];
    function F(spec) { const id = "f" + (++fseq); fields[id] = spec; return id; }
    const row = (label, ctl, cls) => `<div class="ue-row${cls ? " " + cls : ""}" data-l="${esc(label.toLowerCase())}"><div class="ue-rl"><span>${esc(label)}</span></div><div class="ue-rv">${ctl}</div></div>`;
    const sec = (title, inner, key) => `<div class="ue-cat${secClosed.has(key || title) ? " ue-closed" : ""}" data-sec="${esc(key || title)}"><button class="ue-cat-h">${ic("chev", 11)}<span>${esc(title)}</span></button><div class="ue-cat-b">${inner}</div></div>`;
    const secClosed = new Set();
    function numIn(spec, unit) { const id = F(Object.assign({ type: "num" }, spec)); return `<div class="ue-numw"><input class="ue-num" data-f="${id}" type="text" inputmode="decimal" readonly value="${esc(fmtN(spec.get(), spec.dec == null ? 1 : spec.dec))}">${unit ? `<span class="ue-unit">${unit}</span>` : ""}</div>`; }
    function vecIn(a, key, o) {
      o = o || {};
      const factor = o.factor || 1, dec = o.dec == null ? 1 : o.dec;
      return `<div class="ue-vec">${["X", "Y", "Z"].map((L, i) => {
        const k = UEAX[i];
        const spec = { type: "num", dec, step: o.step || 1, get: () => a[key][k] * factor, set: (v) => { a[key][k] = r3(v / factor); if (key === "scl" && o.lock) { /* uniform */ } }, xf: true, key, min: o.min };
        const id = F(spec);
        return `<div class="ue-vi ue-v${L.toLowerCase()}"><span class="ue-vs">${L}</span><input class="ue-num" data-f="${id}" type="text" inputmode="decimal" readonly value="${esc(fmtN(spec.get(), dec))}"></div>`;
      }).join("")}${o.reset ? `<button class="ue-reset" data-reset="${key}" title="Reset to default" aria-label="Reset">${ic("undo", 12)}</button>` : ""}</div>`;
    }
    function boolIn(spec) { const id = F(Object.assign({ type: "bool" }, spec)); return `<label class="ue-chkw"><input type="checkbox" class="ue-chk" data-f="${id}"${spec.get() ? " checked" : ""}><i></i></label>`; }
    function colorIn(spec) { const id = F(Object.assign({ type: "color" }, spec)); return `<div class="ue-colw"><input type="color" class="ue-col" data-f="${id}" value="${hex6(spec.get())}"><span class="ue-colhex">${hex6(spec.get()).toUpperCase().slice(1)}</span></div>`; }
    function selIn(spec, opts) { const id = F(Object.assign({ type: "select" }, spec)); const v = spec.get(); return `<select class="ue-select" data-f="${id}">${opts.map((o) => `<option value="${esc(o[0])}"${String(o[0]) === String(v) ? " selected" : ""}>${esc(o[1])}</option>`).join("")}</select>`; }
    function textIn(spec) { const id = F(Object.assign({ type: "text" }, spec)); return `<input class="ue-txt" data-f="${id}" type="text" value="${esc(spec.get())}" autocomplete="off" spellcheck="false">`; }
    function slideIn(spec) { const id = F(Object.assign({ type: "num", dec: 2 }, spec)); const id2 = F(Object.assign({ type: "range" }, spec, { mirror: id })); fields[id].mirror = id2; return `<div class="ue-slw"><input type="range" class="ue-rng" data-f="${id2}" min="${spec.min}" max="${spec.max}" step="${spec.step || 0.01}" value="${spec.get()}"><input class="ue-num ue-num-s" data-f="${id}" type="text" inputmode="decimal" readonly value="${fmtN(spec.get(), 2)}"></div>`; }
    let detTimer = 0;
    function renderDetailsSoon() { clearTimeout(detTimer); detTimer = later(renderDetails, 30); }
    function renderDetails() {
      Object.keys(fields).forEach((k) => delete fields[k]);
      const ro = !!runtime;
      let html = `<div class="ue-ph"><button class="ue-ph-tab${dtab === "details" ? " ue-on" : ""}" data-dtab="details">${ic("sliders", 14)}<span>Details</span></button><button class="ue-ph-tab${dtab === "world" ? " ue-on" : ""}" data-dtab="world">${ic("world", 14)}<span>World Settings</span></button><span class="ue-grow"></span><button class="ue-ph-x ue-drawer-close" aria-label="Close panel">${ic("x", 13)}</button></div>`;
      html += `<div class="ue-dbody${ro ? " ue-ro" : ""}">`;
      if (ro) html += `<div class="ue-dbanner">${ic("play", 12)} ${runtime && pieKind === "simulate" ? "Simulating" : "Play In Editor"} — edits made now are discarded when you stop.</div>`;
      if (dtab === "world") html += worldSettingsHtml();
      else {
        const a = actorById(selId);
        if (!a || !level) html += `<div class="ue-dempty">Select an object to view details.</div>`;
        else html += actorDetailsHtml(a);
      }
      html += `</div>`;
      detEl.innerHTML = html;
      applyDetSearch();
    }
    function worldSettingsHtml() {
      if (!level) return "";
      const st = level.settings, bp = level.blueprint.beginPlay;
      return `<div class="ue-dsearch">${ic("search", 13)}<input class="ue-dsrch" type="search" placeholder="Search" value="${esc(dSearch)}"></div>` +
        sec("Game Mode", row("GameMode Override", `<span class="ue-ro-v">BP_${esc((TEMPLATES[project && project.template] || TEMPLATES.blank).label.replace(/\s/g, ""))}GameMode</span>`) + row("Default Pawn Class", selIn({ get: () => st.pawn, set: (v) => { st.pawn = v; } }, Object.keys(PAWNS).map((k) => [k, PAWNS[k]])))) +
        sec("World", row("Kill Z", numIn({ get: () => st.killZ * 100, set: (v) => { st.killZ = v / 100; }, dec: 0, step: 10 })) + row("Global Gravity Z", numIn({ get: () => st.gravity * 100, set: (v) => { st.gravity = clamp(v / 100, -100, -0.1); }, dec: 0, step: 10 }, "cm/s²"))) +
        sec("Level Blueprint", row("Event BeginPlay → Print String", boolIn({ get: () => bp.enabled, set: (v) => { bp.enabled = v; } })) + row("In String", textIn({ get: () => bp.text, set: (v) => { bp.text = v.slice(0, 120); } })) + `<div class="ue-rowbtn"><button class="ue-btn ue-btn-sm ue-open-lbp">${ic("bp", 14)} Open Level Blueprint</button></div>`);
    }
    function actorDetailsHtml(a) {
      let h = `<div class="ue-dhead"><span class="ue-dico">${ic(a.prop ? PROPS[a.prop].icon : a.type === "StaticMeshActor" ? (SHAPES[a.shape] || SHAPES.cube).icon : CLASSES[a.type].icon, 18)}</span>${textIn({ get: () => a.name, set: (v) => { if (v.trim()) a.name = v.trim().slice(0, 64); }, outliner: true })}${a.type === "StaticMeshActor" ? `<button class="ue-btn ue-btn-sm ue-addcomp">${ic("plus", 13)} Add</button>` : ""}</div>`;
      // component tree
      const comps = [[a.name + " (Instance)", "actor", 0]];
      if (a.type === "StaticMeshActor") { comps.push(["StaticMeshComponent (StaticMeshComponent0)", "cube", 1]); if (a.comps.rotating) comps.push(["RotatingMovement", "rotate", 1]); if (a.comps.projectile) comps.push(["ProjectileMovement", "sphere", 1]); }
      else if (CLASSES[a.type]) comps.push([a.type.replace(/([a-z])([A-Z])/g, "$1$2") + "Component (" + a.type + "Component0)", CLASSES[a.type].icon, 1]);
      h += `<div class="ue-ctree">${comps.map((c, i) => `<div class="ue-crow${i === 0 ? " ue-sel" : ""}" style="--d:${c[2]}">${ic(c[1], 13)}<span>${esc(c[0])}</span></div>`).join("")}</div>`;
      h += `<div class="ue-dsearch">${ic("search", 13)}<input class="ue-dsrch" type="search" placeholder="Search" value="${esc(dSearch)}"></div>`;
      const mesh = a.type === "StaticMeshActor", trig = a.type === "TriggerBox";
      let xf = row("Location", vecIn(a, "pos", { factor: 100, dec: 1, step: 1, reset: true })) + row("Rotation", vecIn(a, "rot", { factor: 1, dec: 1, step: 1, reset: true }));
      if (mesh || trig) xf += row("Scale", vecIn(a, "scl", { factor: 1, dec: 3, step: 0.01, reset: true }));
      if (mesh) xf += row("Mobility", `<div class="ue-seg">${["Static", "Stationary", "Movable"].map((m) => `<button class="ue-segb${a.mobility === m ? " ue-on" : ""}" data-mob="${m}">${m}</button>`).join("")}</div>`);
      h += sec("Transform", xf);
      if (mesh) {
        const meshOpts = Object.keys(SHAPES).map((k) => ["s:" + k, SHAPES[k].asset]).concat(Object.keys(PROPS).map((k) => ["p:" + k, PROPS[k].label]));
        h += sec("Static Mesh", row("Static Mesh", selIn({ get: () => (a.prop ? "p:" + a.prop : "s:" + a.shape), set: (v) => { if (v.startsWith("p:")) { a.prop = v.slice(2); } else { a.prop = ""; a.shape = v.slice(2); } }, rebuild: true }, meshOpts)));
        const m = a.mat;
        h += sec("Materials", row("Element 0", selIn({ get: () => m.name, set: (v) => { const keep = { name: v }; Object.assign(m, matFrom(v), keep); }, rerender: true }, Object.keys(MATS).filter((k) => k !== "M_Mannequin").map((k) => [k, k]))) +
          row("Base Color", colorIn({ get: () => m.color, set: (v) => { m.color = v; } })) +
          row("Roughness", slideIn({ get: () => m.rough, set: (v) => { m.rough = clamp(v, 0, 1); }, min: 0, max: 1 })) +
          row("Metallic", slideIn({ get: () => m.metal, set: (v) => { m.metal = clamp(v, 0, 1); }, min: 0, max: 1 })) +
          row("Emissive Color", colorIn({ get: () => m.emissive, set: (v) => { m.emissive = v; } })) +
          row("Emissive Strength", slideIn({ get: () => m.emissiveIntensity, set: (v) => { m.emissiveIntensity = clamp(v, 0, 50); }, min: 0, max: 20, step: 0.1 })) +
          row("Opacity", slideIn({ get: () => m.opacity, set: (v) => { m.opacity = clamp(v, 0.02, 1); }, min: 0.02, max: 1 })));
        const ph = a.physics;
        h += sec("Physics", row("Simulate Physics", boolIn({ get: () => ph.simulate, set: (v) => { ph.simulate = v; if (v) a.mobility = "Movable"; }, rerender: true })) +
          row("Mass (kg)", numIn({ get: () => ph.mass, set: (v) => { ph.mass = clamp(v, 0, 100000); }, dec: 1, step: 1, min: 0, ph: "auto" }) + `<span class="ue-hint">0 = auto</span>`) +
          row("Linear Damping", numIn({ get: () => ph.damping, set: (v) => { ph.damping = clamp(v, 0, 0.99); }, dec: 2, step: 0.01 })) +
          row("Enable Gravity", boolIn({ get: () => ph.gravity !== false, set: (v) => { ph.gravity = v; } })));
        if (a.comps.rotating) { const rc = a.comps.rotating; rc.rate = rc.rate || [0, 90, 0]; h += sec("Rotating Movement", row("Rotation Rate", vecIn(rc, "rate", { factor: 1, dec: 1 })) + `<div class="ue-rowbtn"><button class="ue-btn ue-btn-sm ue-rmcomp" data-comp="rotating">${ic("trash", 13)} Remove Component</button></div>`, "RotatingMovement"); }
        if (a.comps.projectile) { const pc = a.comps.projectile; h += sec("Projectile Movement", row("Initial Speed", numIn({ get: () => pc.speed, set: (v) => { pc.speed = clamp(v, 0, 20000); }, dec: 0, step: 10 }, "cm/s")) + row("Should Bounce", boolIn({ get: () => !!pc.bounce, set: (v) => { pc.bounce = v; } })) + row("Bounciness", slideIn({ get: () => pc.bounciness, set: (v) => { pc.bounciness = clamp(v, 0, 1); }, min: 0, max: 1 })) + row("Projectile Gravity Scale", numIn({ get: () => pc.gravityScale == null ? 1 : pc.gravityScale, set: (v) => { pc.gravityScale = clamp(v, 0, 10); }, dec: 2, step: 0.05 })) + `<div class="ue-rowbtn"><button class="ue-btn ue-btn-sm ue-rmcomp" data-comp="projectile">${ic("trash", 13)} Remove Component</button></div>`, "ProjectileMovement"); }
        h += sec("Rendering", row("Visible", boolIn({ get: () => !a.hidden, set: (v) => { a.hidden = !v; }, outliner: true })) + row("Cast Shadow", boolIn({ get: () => a.castShadow !== false, set: (v) => { a.castShadow = v; } })));
      }
      if (a.light) {
        const L = a.light;
        let lh = "";
        if (a.type === "SkyLight") lh = row("Intensity Scale", slideIn({ get: () => L.intensity, set: (v) => { L.intensity = clamp(v, 0, 10); }, min: 0, max: 4 }));
        else {
          lh = row("Intensity", numIn({ get: () => L.intensity, set: (v) => { L.intensity = clamp(v, 0, 1e6); }, dec: a.type === "DirectionalLight" ? 2 : 1, step: a.type === "DirectionalLight" ? 0.1 : 20 }, a.type === "DirectionalLight" ? "lux" : "cd")) + row("Light Color", colorIn({ get: () => L.color, set: (v) => { L.color = v; } }));
          if (a.type !== "DirectionalLight") lh += row("Attenuation Radius", numIn({ get: () => L.radius, set: (v) => { L.radius = clamp(v, 1, 100000); }, dec: 1, step: 5 }, "cm"));
          if (a.type === "SpotLight") lh += row("Inner Cone Angle", numIn({ get: () => L.inner, set: (v) => { L.inner = clamp(v, 0, 80); }, dec: 1 }, "°")) + row("Outer Cone Angle", numIn({ get: () => L.outer, set: (v) => { L.outer = clamp(v, 1, 80); }, dec: 1 }, "°"));
          lh += row("Cast Shadows", boolIn({ get: () => !!L.shadows, set: (v) => { L.shadows = v; } }));
          if (a.type === "DirectionalLight") lh += row("Atmosphere Sun Light", boolIn({ get: () => L.atmosphereSun !== false, set: (v) => { L.atmosphereSun = v; } }));
        }
        h += sec("Light", lh);
      }
      if (a.type === "SkyAtmosphere") h += sec("Atmosphere", row("Rayleigh Scattering Scale", slideIn({ get: () => a.sky.rayleigh, set: (v) => { a.sky.rayleigh = clamp(v, 0, 4); }, min: 0, max: 4 })) + row("Mie Scattering Scale", slideIn({ get: () => a.sky.mie * 100, set: (v) => { a.sky.mie = clamp(v / 100, 0, 0.1); }, min: 0, max: 5 })) + row("Turbidity", slideIn({ get: () => a.sky.turbidity, set: (v) => { a.sky.turbidity = clamp(v, 0, 20); }, min: 0, max: 20, step: 0.1 })));
      if (a.type === "ExponentialHeightFog") h += sec("Exponential Height Fog Component", row("Fog Density", slideIn({ get: () => a.fog.density, set: (v) => { a.fog.density = clamp(v, 0, 0.2); }, min: 0, max: 0.08, step: 0.001 })) + row("Fog Inscattering Color", colorIn({ get: () => a.fog.color, set: (v) => { a.fog.color = v; } })) + row("Enabled", boolIn({ get: () => a.fog.enabled !== false, set: (v) => { a.fog.enabled = v; } })));
      if (trig) h += sec("Events", row("On Actor Begin Overlap", selIn({ get: () => a.trigger.action, set: (v) => { a.trigger.action = v; }, rerender: true }, [["print", "Print String"], ["launch", "Launch Character"], ["none", "(none)"]])) + (a.trigger.action !== "none" ? row("In String", textIn({ get: () => a.trigger.text, set: (v) => { a.trigger.text = v.slice(0, 120); } })) : "") + (a.trigger.action === "launch" ? row("Launch Velocity Z", numIn({ get: () => a.trigger.launch, set: (v) => { a.trigger.launch = clamp(v, 0, 5000); }, dec: 0, step: 10 }, "cm/s")) : ""));
      if (a.type === "PlayerStart") h += sec("Object", row("Player Start Tag", `<span class="ue-ro-v">None</span>`) + `<div class="ue-dnote">The ${esc(PAWNS[level.settings.pawn])} spawns here when you press Play.</div>`);
      if (!mesh) h += sec("Rendering", row("Actor Hidden In Game", boolIn({ get: () => !!a.hidden, set: (v) => { a.hidden = v; }, outliner: true })));
      return h;
    }
    function applyDetSearch() {
      const q = dSearch.trim().toLowerCase();
      $$(".ue-cat", detEl).forEach((c) => { let any = false; $$(".ue-row", c).forEach((r) => { const m = !q || r.dataset.l.includes(q) || (c.dataset.sec || "").toLowerCase().includes(q); r.hidden = !m; any = any || m; }); c.hidden = !any; });
    }
    function refreshTransformFields() {
      Object.keys(fields).forEach((id) => { const f = fields[id]; if (!f.xf) return; const inp = detEl.querySelector(`[data-f="${id}"]`); if (inp && document.activeElement !== inp) inp.value = fmtN(f.get(), f.dec == null ? 1 : f.dec); });
    }
    function commitField(id, raw, o) {
      o = o || {};
      const f = fields[id]; if (!f || runtime) return;
      const a = actorById(selId);
      let v = raw;
      if (f.type === "num" || f.type === "range") { const n = parseFloat(String(raw).replace(",", ".")); if (!isFinite(n)) { renderDetails(); return; } v = f.min != null ? Math.max(f.min, n) : n; }
      if (!o.live) beginEdit();
      f.set(v);
      if (a) {
        if (f.rebuild) { W.rebuildActor(a); select(a.id, { quiet: true }); }
        else W.applyActor(a);
        if (a.type !== "StaticMeshActor" || f.outliner) W.updateEnv();
        if (f.xf) bumpUnbuilt(a);
      } else W.updateEnv();
      if (!o.live) endEdit(a ? "Edit " + a.name : "Edit World Settings");
      if (f.outliner) renderOutliner();
      if (f.rerender || f.rebuild) renderDetailsSoon();
      else if (!o.live) {
        const inp = detEl.querySelector(`[data-f="${id}"]`); if (inp && inp.classList.contains("ue-num") && document.activeElement !== inp) inp.value = fmtN(f.get(), f.dec == null ? 1 : f.dec);
        if (f.mirror) { const m = detEl.querySelector(`[data-f="${f.mirror}"]`); if (m) { if (m.type === "range") m.value = f.get(); else m.value = fmtN(f.get(), 2); } }
      }
      invalidate();
    }
    detEl.addEventListener("click", (e) => {
      const t = e.target;
      const tab = t.closest("[data-dtab]"); if (tab) { dtab = tab.dataset.dtab; renderDetails(); return; }
      const ch = t.closest(".ue-cat-h"); if (ch) { const c = ch.parentNode; c.classList.toggle("ue-closed"); if (c.classList.contains("ue-closed")) secClosed.add(c.dataset.sec); else secClosed.delete(c.dataset.sec); return; }
      if (runtime) return;
      const mob = t.closest("[data-mob]"); if (mob) { const a = actorById(selId); if (a) { edit(() => { a.mobility = mob.dataset.mob; if (a.mobility !== "Movable" && a.physics.simulate) a.physics.simulate = false; }, "Mobility"); renderDetails(); } return; }
      const rs = t.closest("[data-reset]"); if (rs) { resetXf(selId, rs.dataset.reset); return; }
      if (t.closest(".ue-addcomp")) { openMenu(t.closest(".ue-addcomp"), [{ head: "MOVEMENT" }, { label: "Rotating Movement", icon: "rotate", action: () => addComp("rotating") }, { label: "Projectile Movement", icon: "sphere", action: () => addComp("projectile") }, { head: "PHYSICS" }, { label: "Simulate Physics", icon: "cube", action: () => { const a = actorById(selId); if (a) { edit(() => { a.physics.simulate = true; a.mobility = "Movable"; }, "Simulate Physics"); renderDetails(); } } }]); return; }
      const rm = t.closest(".ue-rmcomp"); if (rm) { const a = actorById(selId); if (a) { edit(() => { delete a.comps[rm.dataset.comp]; }, "Remove component"); renderDetails(); } return; }
      if (t.closest(".ue-open-lbp")) { openLevelBlueprint(); return; }
    });
    function addComp(k) {
      const a = actorById(selId); if (!a) return;
      edit(() => { if (k === "rotating") a.comps.rotating = { rate: [0, 90, 0] }; else a.comps.projectile = { speed: 800, bounce: true, bounciness: 0.6, gravityScale: 1 }; a.mobility = "Movable"; }, "Add component");
      log("LogEditor", "Added " + (k === "rotating" ? "RotatingMovementComponent" : "ProjectileMovementComponent") + " to " + a.name); renderDetails();
    }
    detEl.addEventListener("change", (e) => {
      const id = e.target.dataset && e.target.dataset.f; if (!id || !fields[id]) return;
      const f = fields[id];
      if (f.type === "bool") commitField(id, e.target.checked);
      else if (f.type === "num") { /* committed on blur / enter */ }
      else if (f.type === "range") { if (f.mirror && fields[f.mirror]) { commitLive.end(); } }
      else commitField(id, e.target.value);
    });
    const commitLive = { on: false, begin() { if (!this.on) { beginEdit(); this.on = true; } }, end() { if (this.on) { this.on = false; const a = actorById(selId); endEdit(a ? "Edit " + a.name : "Edit"); } } };
    detEl.addEventListener("input", (e) => {
      const id = e.target.dataset && e.target.dataset.f; if (!id || !fields[id] || runtime) return;
      const f = fields[id];
      if (f.type === "color") { commitLive.begin(); commitField(id, e.target.value, { live: true }); const hx = e.target.parentNode.querySelector(".ue-colhex"); if (hx) hx.textContent = e.target.value.toUpperCase().slice(1); clearTimeout(commitLive.t); commitLive.t = later(() => commitLive.end(), 600); }
      else if (f.type === "range") { commitLive.begin(); commitField(id, e.target.value, { live: true }); const m = detEl.querySelector(`[data-f="${f.mirror}"]`); if (m) m.value = fmtN(f.get(), 2); clearTimeout(commitLive.t); commitLive.t = later(() => commitLive.end(), 600); }
      else if (e.target.classList.contains("ue-dsrch")) { dSearch = e.target.value; applyDetSearch(); }
    });
    detEl.addEventListener("focusout", (e) => {
      const t = e.target, id = t.dataset && t.dataset.f; if (!id || !fields[id]) return;
      const f = fields[id];
      if (t.classList.contains("ue-num")) { t.readOnly = true; if (!t.__esc) commitField(id, t.value); t.__esc = false; }
      else if (f.type === "text") commitField(id, t.value);
    });
    detEl.addEventListener("keydown", (e) => {
      const t = e.target; if (!t.dataset || !t.dataset.f) return;
      if (e.key === "Enter") { e.preventDefault(); t.blur(); }
      else if (e.key === "Escape" && t.classList.contains("ue-num")) { t.__esc = true; const f = fields[t.dataset.f]; if (f) t.value = fmtN(f.get(), f.dec == null ? 1 : f.dec); t.blur(); }
    });
    // Number fields: drag horizontally to scrub (like UE), tap / click to type.
    let scrub = null;
    detEl.addEventListener("touchstart", (e) => { const t = e.target; if (t.classList && t.classList.contains("ue-num") && t.readOnly) e.preventDefault(); }, { passive: false });
    detEl.addEventListener("pointerdown", (e) => {
      const t = e.target; if (!t.classList || !t.classList.contains("ue-num") || !t.readOnly || runtime) return;
      const f = fields[t.dataset.f]; if (!f) return;
      e.preventDefault();
      scrub = { el: t, f, id: t.dataset.f, x: e.clientX, sx: e.clientX, moved: false, v0: f.get(), pid: e.pointerId };
      try { t.setPointerCapture(e.pointerId); } catch (er) {}
    });
    detEl.addEventListener("pointermove", (e) => {
      if (!scrub || e.pointerId !== scrub.pid) return;
      const dx = e.clientX - scrub.sx;
      if (!scrub.moved && Math.abs(dx) > 4) { scrub.moved = true; beginEdit(); document.body.classList.add("ue-scrubbing"); }
      if (!scrub.moved) return;
      const st = (scrub.f.step || 1) * (e.shiftKey ? 0.1 : 1) * (coarse ? 0.6 : 1);
      let v = scrub.v0 + (dx - (dx > 0 ? 4 : -4)) * st;
      if (scrub.f.min != null) v = Math.max(scrub.f.min, v);
      commitField(scrub.id, v, { live: true });
      scrub.el.value = fmtN(scrub.f.get(), scrub.f.dec == null ? 1 : scrub.f.dec);
      if (scrub.f.xf) refreshTransformFields();
    });
    const endScrub = (e) => {
      if (!scrub || (e && e.pointerId !== scrub.pid)) return;
      const s = scrub; scrub = null; document.body.classList.remove("ue-scrubbing");
      if (s.moved) { const a = actorById(selId); endEdit(a ? "Edit " + a.name : "Edit"); if (s.f.mirror) renderDetailsSoon(); return; }
      if (e && e.type === "pointercancel") return;
      s.el.readOnly = false; try { s.el.focus(); s.el.select(); } catch (er) {}
    };
    detEl.addEventListener("pointerup", endScrub); detEl.addEventListener("pointercancel", endScrub);

    // =================================================================
    //  Place Actors panel (left)
    // =================================================================
    const PLACE_CATS = [
      { k: "basic", label: "Basic", icon: "cube", items: [{ kind: "class", type: "PlayerStart", label: "Player Start", icon: "flag" }, { kind: "class", type: "TriggerBox", label: "Box Trigger", icon: "trigger" }, { kind: "shape", shape: "cube", label: "Cube", icon: "cube" }, { kind: "shape", shape: "sphere", label: "Sphere", icon: "sphere" }, { kind: "class", type: "PointLight", label: "Point Light", icon: "bulb" }] },
      { k: "lights", label: "Lights", icon: "bulb", items: [{ kind: "class", type: "DirectionalLight", label: "Directional Light", icon: "sun" }, { kind: "class", type: "PointLight", label: "Point Light", icon: "bulb" }, { kind: "class", type: "SpotLight", label: "Spot Light", icon: "spot" }, { kind: "class", type: "SkyLight", label: "Sky Light", icon: "skylight" }] },
      { k: "shapes", label: "Shapes", icon: "sphere", items: Object.keys(SHAPES).map((s) => ({ kind: "shape", shape: s, label: SHAPE_NAMES[s], icon: SHAPES[s].icon })) },
      { k: "vfx", label: "Visual Effects", icon: "fog", items: [{ kind: "class", type: "SkyAtmosphere", label: "Sky Atmosphere", icon: "skyatm" }, { kind: "class", type: "ExponentialHeightFog", label: "Exponential Height Fog", icon: "fog" }, { kind: "class", type: "SkyLight", label: "Sky Light", icon: "skylight" }] },
      { k: "volumes", label: "Volumes", icon: "trigger", items: [{ kind: "class", type: "TriggerBox", label: "Box Trigger", icon: "trigger" }, { kind: "bp", bp: "jumppad", label: "Jump Pad (Trigger)", icon: "trigger" }] },
    ];
    let placeCat = "basic";
    function renderPlace() {
      const cat = PLACE_CATS.find((c) => c.k === placeCat) || PLACE_CATS[0];
      leftEl.innerHTML = `<div class="ue-ph"><span class="ue-ph-tab ue-on">${ic("addcube", 14)}<span>Place Actors</span></span><span class="ue-grow"></span><button class="ue-ph-x ue-place-x" aria-label="Close Place Actors">${ic("x", 13)}</button></div>
        <div class="ue-place"><div class="ue-place-cats">${PLACE_CATS.map((c) => `<button class="ue-pcat${c.k === cat.k ? " ue-on" : ""}" data-pcat="${c.k}" title="${esc(c.label)}">${ic(c.icon, 17)}</button>`).join("")}</div>
        <div class="ue-place-list"><div class="ue-place-h">${esc(cat.label)}</div>${cat.items.map((it, i) => `<div class="ue-pitem" data-pi="${i}" title="Drag into the level, or tap to place in front of the camera"><span class="ue-pthumb">${ic(it.icon, 22)}</span><span>${esc(it.label)}</span></div>`).join("")}</div></div>`;
      $$(".ue-pitem", leftEl).forEach((p) => { const it = cat.items[+p.dataset.pi]; attachAssetDrag(p, () => it, () => { place(it); if (isNarrow()) togglePlace(false); }); });
      $$(".ue-pcat", leftEl).forEach((b) => b.onclick = () => { placeCat = b.dataset.pcat; renderPlace(); });
      $(".ue-place-x", leftEl).onclick = () => togglePlace(false);
    }
    function togglePlace(on) { prefs.placeOpen = on == null ? !prefs.placeOpen : !!on; savePrefs(); leftEl.hidden = !prefs.placeOpen; if (prefs.placeOpen) renderPlace(); layoutCheck(); later(() => { W && W.resize(true); invalidate(); }, 30); }

    // =================================================================
    //  Drag & drop from the Content Drawer / Place Actors into the level
    // =================================================================
    let dragAsset = null, dragUnbind = null;
    function attachAssetDrag(node, getSpec, onActivate, o) {
      o = o || {};
      node.addEventListener("pointerdown", (e) => {
        if (e.button > 0 || runtime) return;
        const spec = getSpec(); if (!spec) return;
        const box = node.closest(o.container || ".ue-left, .ue-drawer") || node.parentNode;
        const st = { spec, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, mode: null, pid: e.pointerId, box, scroller: node.closest(".ue-cb-grid, .ue-place-list"), touch: e.pointerType !== "mouse" };
        if (st.touch) e.preventDefault();
        try { node.setPointerCapture(e.pointerId); } catch (er) {}
        const move = (ev) => {
          if (ev.pointerId !== st.pid) return;
          const dx = ev.clientX - st.x, dy = ev.clientY - st.y; st.x = ev.clientX; st.y = ev.clientY;
          const far = Math.hypot(ev.clientX - st.sx, ev.clientY - st.sy);
          const br = st.box.getBoundingClientRect(); const outside = ev.clientX < br.left || ev.clientX > br.right || ev.clientY < br.top || ev.clientY > br.bottom;
          if (!st.mode && far > 7) st.mode = st.touch && !outside && Math.abs(ev.clientY - st.sy) > Math.abs(ev.clientX - st.sx) * 0.8 ? "scroll" : "drag";
          if (st.mode === "scroll") { if (outside) st.mode = "drag"; else if (st.scroller) st.scroller.scrollTop -= dy; }
          if (st.mode === "drag") { if (!dragAsset) startDrag(st, node); dragMove(ev.clientX, ev.clientY); }
        };
        const up = (ev) => {
          if (ev.pointerId !== st.pid) return;
          if (dragUnbind) { dragUnbind(); dragUnbind = null; }
          if (dragAsset) { dragEnd(ev.clientX, ev.clientY, ev.type === "pointercancel"); return; }
          if (!st.mode && ev.type === "pointerup") { if (o.onTap) o.onTap(ev); else if (onActivate) onActivate(); }
        };
        window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); dragUnbind = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
      });
      if (o.onDouble) node.addEventListener("dblclick", () => o.onDouble());
    }
    function startDrag(st, node) {
      const g = el(`<div class="ue-ghost"></div>`);
      const th = node.querySelector(".ue-cthumb, .ue-pthumb"); if (th) g.appendChild(th.cloneNode(true));
      const lb = el(`<span class="ue-ghost-l"></span>`); lb.textContent = (node.querySelector(".ue-cname, span:last-child") || node).textContent; g.appendChild(lb);
      layer.appendChild(g);
      dragAsset = { spec: st.spec, ghost: g, label: lb, preview: null };
      if (!drawerEl.hidden) drawerEl.classList.add("ue-drawer-peek");
      if (isNarrow() && !leftEl.hidden) leftEl.classList.add("ue-left-peek");
    }
    function overCanvas(x, y) { if (!W) return false; const r = W.canvas.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) return false; const t = document.elementFromPoint(x, y); return !!t && (t === W.canvas || !!(t.closest && t.closest(".ue-vp-host"))); }
    function dragMove(x, y) {
      const d = dragAsset; if (!d) return;
      const lr = layer.getBoundingClientRect(); d.ghost.style.transform = `translate(${x - lr.left + 12}px, ${y - lr.top + 12}px)`;
      const inVp = overCanvas(x, y);
      d.ghost.classList.toggle("ue-ghost-ok", inVp);
      if (d.spec.kind === "material") {
        const hit = inVp ? W.pick(x, y) : null; const a = hit && actorById(hit.id);
        d.label.textContent = a && a.type === "StaticMeshActor" ? "Apply " + d.spec.mat + " to " + a.name : d.spec.mat;
        return;
      }
      if (inVp) {
        if (!d.preview) { d.preview = specActor(d.spec, new T.Vector3()); W.buildActor(d.preview); }
        const s = W.surfaceAt(x, y, d.preview.id);
        const p = specActor(d.spec, s.point).pos; d.preview.pos = p; W.applyActor(d.preview, true); invalidate();
      } else if (d.preview) { W.removeActor(d.preview.id); d.preview = null; invalidate(); }
    }
    function dragEnd(x, y, cancel) {
      const d = dragAsset; dragAsset = null; if (!d) return;
      d.ghost.remove(); leftEl.classList.remove("ue-left-peek");
      if (drawerEl.classList.contains("ue-drawer-peek")) { drawerEl.classList.remove("ue-drawer-peek"); if (!cancel && overCanvas(x, y)) closeDrawer(); }
      const inVp = !cancel && overCanvas(x, y);
      if (d.spec.kind === "material") {
        const hit = inVp ? W.pick(x, y) : null; const a = hit && actorById(hit.id);
        if (a && a.type === "StaticMeshActor") applyMat(a, d.spec.mat);
        return;
      }
      if (d.preview) {
        if (inVp) { addActor(d.preview, { built: true }); W.updateEnv(); if (isNarrow()) togglePlace(false); }
        else W.removeActor(d.preview.id);
        invalidate();
      }
    }
    function applyMat(a, name) { edit(() => { a.mat = matFrom(name); }, "Apply material"); W.applyActor(a); select(a.id, { quiet: false }); renderDetails(); log("LogEditor", "Applied " + name + " to " + a.name); invalidate(); }

    // =================================================================
    //  Content Drawer (Content Browser) and Output Log
    // =================================================================
    let drawerMode = null, cbFolder = prefs.cbFolder || "Shapes", cbSearch = "", cbSel = null;
    const typeColor = { Material: "#5aa53a", "Static Mesh": "#2ac8e8", Level: "#f08a24", "Blueprint Class": "#2f8cff", Folder: "#b8b8b8" };
    function cbFolders() {
      const f = [{ k: "Content", label: "Content", d: 0, icon: "folderO" }, { k: "Maps", label: "Maps", d: 1 }, { k: "Blueprints", label: (TEMPLATES[project && project.template] || TEMPLATES.blank).label.replace(/\s/g, "") + "BP", d: 1 }];
      if (!project || !project.meta || project.meta.starterContent !== false) f.push({ k: "StarterContent", label: "StarterContent", d: 1, icon: "folderO" }, { k: "Materials", label: "Materials", d: 2 }, { k: "Shapes", label: "Shapes", d: 2 }, { k: "Props", label: "Props", d: 2 });
      return f;
    }
    function cbItems(folder) {
      const out = [];
      if (folder === "Content") { out.push({ folder: "Maps" }, { folder: "Blueprints" }); if (!project || !project.meta || project.meta.starterContent !== false) out.push({ folder: "StarterContent" }); }
      else if (folder === "StarterContent") out.push({ folder: "Materials" }, { folder: "Shapes" }, { folder: "Props" });
      else if (folder === "Maps") { (project ? listLevels(project.name) : []).forEach((l) => out.push({ key: "map:" + l.name, name: l.name, type: "Level", icon: "map", spec: null, open: () => openLevel(l.name) })); }
      else if (folder === "Blueprints") Object.keys(BPS).forEach((k) => out.push({ key: "bp:" + k, name: BPS[k].label, type: "Blueprint Class", icon: BPS[k].icon, spec: { kind: "bp", bp: k } }));
      else if (folder === "Materials") Object.keys(MATS).filter((k) => k !== "M_Mannequin").forEach((k) => out.push({ key: "mat:" + k, name: k, type: "Material", icon: "material", spec: { kind: "material", mat: k } }));
      else if (folder === "Shapes") Object.keys(SHAPES).forEach((k) => out.push({ key: "shape:" + k, name: SHAPES[k].asset, type: "Static Mesh", icon: SHAPES[k].icon, spec: { kind: "shape", shape: k } }));
      else if (folder === "Props") Object.keys(PROPS).forEach((k) => out.push({ key: "prop:" + k, name: PROPS[k].label, type: "Static Mesh", icon: PROPS[k].icon, spec: { kind: "prop", prop: k } }));
      return out;
    }
    function ensureAssetThumbs() {
      if (!W || thumbsCache.assets) return;
      const jobs = [];
      Object.keys(MATS).forEach((k) => jobs.push({ key: "mat:" + k, build: () => W.makeMeshFor({ shape: "sphere", mat: k }) }));
      Object.keys(SHAPES).forEach((k) => jobs.push({ key: "shape:" + k, build: () => W.makeMeshFor({ shape: k, mat: "M_Basic_Wall" }) }));
      Object.keys(PROPS).forEach((k) => jobs.push({ key: "prop:" + k, build: () => W.makeMeshFor({ prop: k, mat: PROPS[k].mat }) }));
      jobs.push({ key: "bp:rotator", build: () => W.makeMeshFor({ shape: "torus", mat: "M_Metal_Gold" }) }, { key: "bp:bouncy", build: () => W.makeMeshFor({ shape: "sphere", mat: "M_Plastic_Red" }) }, { key: "bp:physcube", build: () => W.makeMeshFor({ shape: "cube", mat: "M_Plastic_Blue" }) });
      const res = W.thumbnails(jobs, 112);
      if (Object.keys(res).length) thumbsCache.assets = res;
    }
    function openDrawer(mode) {
      if (!project) return;
      if (drawerMode === mode && !drawerEl.hidden) { closeDrawer(); return; }
      drawerMode = mode; drawerEl.hidden = false; drawerEl.className = "ue-drawer ue-drawer-" + mode;
      $(".ue-st-drawer").classList.toggle("ue-on", mode === "cb"); $(".ue-st-log").classList.toggle("ue-on", mode === "log");
      if (mode === "cb") { ensureAssetThumbs(); renderCB(); } else renderLog();
      requestAnimationFrame(() => drawerEl.classList.add("ue-drawer-in"));
    }
    function closeDrawer(instant) {
      if (drawerEl.hidden) return;
      drawerEl.classList.remove("ue-drawer-in"); $(".ue-st-drawer").classList.remove("ue-on"); $(".ue-st-log").classList.remove("ue-on");
      const m = drawerMode; drawerMode = null; logView = null;
      if (instant) { drawerEl.hidden = true; drawerEl.innerHTML = ""; } else later(() => { if (!drawerMode) { drawerEl.hidden = true; drawerEl.innerHTML = ""; } }, 180);
      return m;
    }
    function renderCB() {
      const folders = cbFolders(); if (!folders.some((f) => f.k === cbFolder)) cbFolder = "Content";
      const crumbs = { Content: ["Content"], Maps: ["Content", "Maps"], Blueprints: ["Content", "Blueprints"], StarterContent: ["Content", "StarterContent"], Materials: ["Content", "StarterContent", "Materials"], Shapes: ["Content", "StarterContent", "Shapes"], Props: ["Content", "StarterContent", "Props"] }[cbFolder] || ["Content"];
      drawerEl.innerHTML = `<div class="ue-cb">
        <div class="ue-cb-bar"><button class="ue-btn ue-btn-sm ue-btn-g ue-cb-add" data-cbmenu="add">${ic("plus", 13)} Add</button><button class="ue-btn ue-btn-sm ue-cb-imp">${ic("import", 13)} Import</button><button class="ue-btn ue-btn-sm ue-cb-save">${ic("save", 13)} Save All</button>
          <div class="ue-crumbs">${ic("folder", 13)}${crumbs.map((c) => `<span class="ue-crumb" data-crumb="${c}">${esc(c === "Blueprints" ? folders.find((f) => f.k === "Blueprints").label : c)}</span>`).join(ic("chevR", 10))}</div>
          <span class="ue-grow"></span><button class="ue-ibtn ue-cb-close" aria-label="Close Content Drawer">${ic("x", 14)}</button></div>
        <div class="ue-cb-body"><div class="ue-cb-tree"><div class="ue-cb-proj">${ic("chev", 10)} ${esc(project ? project.name : "")}</div>${folders.map((f) => `<button class="ue-cb-f${f.k === cbFolder ? " ue-on" : ""}" data-folder="${f.k}" style="--d:${f.d}">${ic(f.icon || "folder", 14)}<span>${esc(f.label)}</span></button>`).join("")}</div>
          <div class="ue-cb-main"><div class="ue-cb-tools"><div class="ue-search">${ic("search", 13)}<input class="ue-cbsearch" type="search" placeholder="Search ${esc(cbFolder)}" value="${esc(cbSearch)}" autocomplete="off" spellcheck="false"></div></div><div class="ue-cb-grid"></div><div class="ue-cb-foot"></div></div></div></div>`;
      const grid = $(".ue-cb-grid", drawerEl);
      const q = cbSearch.trim().toLowerCase();
      const items = cbItems(cbFolder).filter((it) => !q || (it.folder || it.name).toLowerCase().includes(q));
      const thumbs = thumbsCache.assets || {};
      items.forEach((it) => {
        if (it.folder) {
          const fl = folders.find((f) => f.k === it.folder);
          const t = el(`<div class="ue-ctile ue-cfolder" data-fold="${it.folder}"><div class="ue-cthumb">${ic("folder", 54, 'stroke-width="1.2"')}</div><div class="ue-cname">${esc(fl ? fl.label : it.folder)}</div></div>`);
          t.onclick = () => { cbFolder = it.folder; prefs.cbFolder = cbFolder; savePrefs(); renderCB(); };
          grid.appendChild(t); return;
        }
        const th = thumbs[it.key];
        const t = el(`<div class="ue-ctile${cbSel === it.key ? " ue-on" : ""}" data-key="${esc(it.key)}" title="${esc(it.name)} (${esc(it.type)})"><div class="ue-cthumb">${th ? `<img src="${th}" alt="" draggable="false">` : ic(it.icon, 44, 'stroke-width="1.3"')}</div><div class="ue-cstrip" style="background:${typeColor[it.type] || "#888"}"></div><div class="ue-cname">${esc(it.name)}</div><div class="ue-ctype">${esc(it.type)}</div></div>`);
        const activate = () => { if (it.open) it.open(); else if (it.spec.kind === "material") { const a = actorById(selId); if (a && a.type === "StaticMeshActor") applyMat(a, it.spec.mat); else toast("Select a Static Mesh actor, or drag the material onto one", { ms: 2400 }); } else { place(it.spec); closeDrawer(); } };
        attachAssetDrag(t, () => it.spec, activate, { container: ".ue-drawer", onTap: () => { const was = cbSel === it.key; cbSel = it.key; $$(".ue-ctile", grid).forEach((x) => x.classList.toggle("ue-on", x.dataset.key === it.key)); if (coarse && was) activate(); }, onDouble: activate });
        if (!it.spec && it.open) t.ondblclick = activate;
        grid.appendChild(t);
      });
      if (!items.length) grid.appendChild(el(`<div class="ue-cb-empty">${cbFolder === "Maps" ? "No saved levels yet. Use File › Save Current Level." : "No items match your search."}</div>`));
      $(".ue-cb-foot", drawerEl).textContent = items.length + " item" + (items.length === 1 ? "" : "s") + (cbSel ? " (1 selected)" : "") + (coarse ? "  ·  Drag into the level, or tap a selected item to use it" : "  ·  Drag into the level, double-click to use");
      $$(".ue-cb-f", drawerEl).forEach((b) => b.onclick = () => { cbFolder = b.dataset.folder; prefs.cbFolder = cbFolder; savePrefs(); renderCB(); });
      $$(".ue-crumb", drawerEl).forEach((b) => b.onclick = () => { cbFolder = b.dataset.crumb; renderCB(); });
      $(".ue-cbsearch", drawerEl).oninput = (e) => { cbSearch = e.target.value; const pos = e.target.selectionStart; renderCB(); const n = $(".ue-cbsearch", drawerEl); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) {} } };
      $(".ue-cb-close", drawerEl).onclick = () => closeDrawer();
      $(".ue-cb-save", drawerEl).onclick = () => saveLevel();
      $(".ue-cb-imp", drawerEl).onclick = () => toast("Import", { sub: "Drag files from File Explorer isn't supported yet — use the Starter Content.", ms: 3000 });
      $(".ue-cb-add", drawerEl).onclick = (e) => openMenu(e.currentTarget, [{ head: "CREATE BASIC ASSET" }, { label: "Level", icon: "map", action: newLevelDialog }, { label: "Blueprint Class: BP_Rotator", icon: "bp", action: () => place({ kind: "bp", bp: "rotator" }) }, { label: "Material (from Base Color)", icon: "material", disabled: true, title: "The Material Editor isn't included" }]);
    }
    function renderLog() {
      drawerEl.innerHTML = `<div class="ue-log"><div class="ue-log-bar"><div class="ue-search">${ic("search", 13)}<input class="ue-logq" type="search" placeholder="Search Log" autocomplete="off" spellcheck="false"></div><button class="ue-btn ue-btn-sm ue-log-filter">${ic("filter", 13)} Filters</button><span class="ue-grow"></span><button class="ue-btn ue-btn-sm ue-log-clear">Clear Log</button><button class="ue-ibtn ue-log-close" aria-label="Close Output Log">${ic("x", 14)}</button></div><div class="ue-log-list" role="log"></div><div class="ue-log-cmd"><span class="ue-cmd-l">Cmd ${ic("chev", 10)}</span><input class="ue-cmd-in2" type="text" placeholder="Enter Console Command" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></div></div>`;
      const list = $(".ue-log-list", drawerEl);
      let q = "", hideVerbose = false;
      const line = (l) => { const d = el(`<div class="ue-ll${l.verb ? " ue-ll-" + l.verb : ""}"></div>`); d.textContent = `[${l.t}] ${l.cat}: ${l.verb === "warn" ? "Warning: " : l.verb === "error" ? "Error: " : ""}${l.msg}`; return d; };
      const match = (l) => (!q || (l.cat + " " + l.msg).toLowerCase().includes(q)) && !(hideVerbose && !l.verb);
      const paint = () => { list.innerHTML = ""; const frag = document.createDocumentFragment(); logLines.filter(match).slice(-500).forEach((l) => frag.appendChild(line(l))); list.appendChild(frag); list.scrollTop = list.scrollHeight; };
      paint();
      logView = { append: (l) => { if (!match(l)) return; const stick = list.scrollTop + list.clientHeight >= list.scrollHeight - 30; list.appendChild(line(l)); while (list.children.length > 500) list.firstChild.remove(); if (stick) list.scrollTop = list.scrollHeight; } };
      $(".ue-logq", drawerEl).oninput = (e) => { q = e.target.value.toLowerCase(); paint(); };
      $(".ue-log-clear", drawerEl).onclick = () => { logLines.length = 0; paint(); };
      $(".ue-log-filter", drawerEl).onclick = (e) => openMenu(e.currentTarget, [{ label: "Messages", checked: !hideVerbose, action: () => { hideVerbose = false; paint(); } }, { label: "Warnings and Errors only", checked: hideVerbose, action: () => { hideVerbose = true; paint(); } }]);
      $(".ue-log-close", drawerEl).onclick = () => closeDrawer();
      const ci = $(".ue-cmd-in2", drawerEl); ci.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); runCmd(ci.value); ci.value = ""; } e.stopPropagation(); };
    }
    // Console commands (the "Cmd" box)
    function runCmd(raw) {
      const s = String(raw || "").trim(); if (!s) return;
      log("Cmd", s);
      const [c0, ...args] = s.split(/\s+/); const c = c0.toLowerCase(), a1 = (args[0] || "").toLowerCase();
      if (c === "stat" && (a1 === "fps" || a1 === "unit")) { prefs.show.stats = !prefs.show.stats; savePrefs(); drawStats(); invalidate(); }
      else if (c === "scalability" || c === "sg.overallquality" || c === "r.scalability") { const v = clamp(parseInt(args[0], 10), 0, 3); if (isFinite(v)) setQuality(QKEYS[v]); else log("Cmd", "scalability [0-3]"); }
      else if (c === "r.screenpercentage") { const v = clamp(parseFloat(args[0]), 25, 100); if (isFinite(v) && W) { W.screenPct = v / 100; W.resize(true); invalidate(); log("Cmd", "r.ScreenPercentage = " + v); } }
      else if (c === "show") { const map = { fog: "fog", bloom: "bloom", grid: "grid", shadows: "shadows", billboardsprites: "icons", icons: "icons" }; const k = map[a1]; if (k) { setShow(k, !prefs.show[k]); } else log("Cmd", "show [Fog|Bloom|Grid|Shadows|BillboardSprites]", "warn"); }
      else if (c === "slomo" && runtime) { const v = clamp(parseFloat(args[0]) || 1, 0.05, 4); runtime.slomo = v; log("Cmd", "slomo " + v); }
      else if (c === "viewmode") { const m = { lit: "lit", unlit: "unlit", wireframe: "wireframe", lightingonly: "lighting" }[a1]; if (m) setViewMode(m); }
      else if (c === "help" || c === "?") { ["stat fps", "scalability 0-3", "r.ScreenPercentage 25-100", "show Fog|Bloom|Grid|Shadows|BillboardSprites", "viewmode lit|unlit|wireframe|lightingonly", "slomo 0.1-4 (while playing)", "ke * <text> (prints a string while playing)", "exit"].forEach((x) => log("Cmd", "  " + x)); openDrawer("log"); }
      else if (c === "ke" && runtime && runtime.printString) runtime.printString(args.slice(1).join(" ") || "Hello");
      else if (c === "exit" || c === "quit") { if (runtime) stopPlay(); else ref.close(); }
      else log("Cmd", "Command not recognized: " + s, "warn");
    }
    const cmdIn = $(".ue-cmd-in");
    cmdIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); runCmd(cmdIn.value); cmdIn.value = ""; } else if (e.key === "Escape") cmdIn.blur(); e.stopPropagation(); });
    $(".ue-st-drawer").onclick = () => openDrawer("cb");
    $(".ue-st-log").onclick = () => openDrawer("log");

    // =================================================================
    //  Viewport input (edit mode). Touch: 1 finger orbit, 2 fingers pan + pinch, tap select, long-press menu.
    // =================================================================
    const ptrs = new Map(); let gest = null, lpTimer = 0;
    function vpDown(e) {
      if (!W || closed) return;
      closeMenu();
      if (!drawerEl.hidden) closeDrawer();
      if (runtime && runtime.possessed) return;
      if (tc && tc.dragging) return;
      if (dragAsset) return;
      try { rootEl.focus({ preventScroll: true }); } catch (er) {}
      if (e.pointerType === "mouse" && e.button === 2) e.preventDefault();
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, btn: e.button, type: e.pointerType });
      try { W.canvas.setPointerCapture(e.pointerId); } catch (er) {}
      clearTimeout(lpTimer);
      if (ptrs.size >= 2) {
        const [a, b] = Array.from(ptrs.values());
        gest = { type: "two", d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, moved: true };
      } else {
        const t = e.pointerType === "touch" ? "touch" : e.button === 2 ? "look" : e.button === 1 ? "pan" : "lmb";
        gest = { type: t, moved: false, alt: e.altKey, shift: e.shiftKey };
        if (t === "look") { rmb = true; rootEl.classList.add("ue-flying"); }
        if (t === "touch") { const x = e.clientX, y = e.clientY; lpTimer = later(() => { if (gest && gest.type === "touch" && !gest.moved && ptrs.size === 1) { gest.moved = true; gest.lp = true; const h = W.pick(x, y); if (h) { select(h.id); openMenu(null, actorMenu(h.id), { at: { x, y } }); } else openMenu(null, quickItems(), { at: { x, y } }); } }, 560); }
      }
    }
    function vpMove(e) {
      const p = ptrs.get(e.pointerId); if (!p || !gest) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (gest.type === "two") {
        const [a, b] = Array.from(ptrs.values()); if (!b) return;
        const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        pan(mx - gest.mx, my - gest.my);
        if (gest.d > 10 && d > 10) dolly(Math.log(d / gest.d) * 3.2);
        gest.d = d; gest.mx = mx; gest.my = my; return;
      }
      if (!gest.moved && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > (p.type === "touch" ? 9 : 4)) { gest.moved = true; clearTimeout(lpTimer); }
      if (!gest.moved) return;
      if (gest.type === "look") look(dx, dy);
      else if (gest.type === "pan" || (gest.type === "lmb" && gest.shift)) pan(dx, dy);
      else orbit(dx, dy);
    }
    function vpUp(e) {
      const p = ptrs.get(e.pointerId); if (!p) return;
      ptrs.delete(e.pointerId); clearTimeout(lpTimer);
      if (ptrs.size === 0) {
        const g = gest; gest = null;
        if (g && g.type === "look") { rmb = false; rootEl.classList.remove("ue-flying"); }
        if (!g || g.moved || e.type === "pointercancel") return;
        if (g.type === "look") { const h = W.pick(e.clientX, e.clientY); if (h) { select(h.id); openMenu(null, actorMenu(h.id), { at: { x: e.clientX, y: e.clientY } }); } else openMenu(null, quickItems(), { at: { x: e.clientX, y: e.clientY } }); return; }
        if (g.type === "lmb" || g.type === "touch") { const h = W.pick(e.clientX, e.clientY); select(h ? h.id : null); }
      } else if (gest && gest.type === "two") { gest = { type: "touch", moved: true }; }
    }
    function vpWheel(e) {
      if (!W || (runtime && runtime.possessed)) return;
      e.preventDefault();
      if (rmb) { prefs.camSpeed = clamp(prefs.camSpeed + (e.deltaY < 0 ? 1 : -1), 1, 8); applySnaps(); savePrefs(); return; }
      const d = clamp(-e.deltaY / (e.deltaMode === 1 ? 3 : 100), -3, 3); dolly(d * 0.9);
    }
    function vpDbl(e) { if (runtime && runtime.possessed) return; const h = W.pick(e.clientX, e.clientY); if (h) { select(h.id); focusSel(); } }

    // =================================================================
    //  Menus (menu bar, toolbar, viewport toolbar)
    // =================================================================
    function savePrefs() { try { store().prefs = clone(prefs); State.save(); } catch (e) {} }
    function setQuality(k) { if (!QUALITY[k]) return; prefs.quality = k; savePrefs(); if (W) { W.setQuality(k); invalidate(); } log("LogConsoleResponse", "Scalability: " + QUALITY[k].label + " (shadows " + (QUALITY[k].shadows || "off") + ", bloom " + (QUALITY[k].bloom ? "on" : "off") + ", MSAA " + QUALITY[k].msaa + "x)"); }
    function setShow(k, v) { prefs.show[k] = !!v; savePrefs(); if (W) { if (k === "stats") drawStats(); else W.setShow(k, v); } invalidate(); }
    function setViewMode(m) { if (!W) return; W.setViewMode(m); $(".ue-vm-l").textContent = { lit: "Lit", unlit: "Unlit", wireframe: "Wireframe", lighting: "Lighting Only" }[m]; invalidate(); }
    const shapeItems = () => Object.keys(SHAPES).map((s) => ({ label: SHAPE_NAMES[s], icon: SHAPES[s].icon, action: () => place({ kind: "shape", shape: s }) }));
    function quickItems() {
      return [
        { head: "PLACE ACTORS" }, { label: "Place Actors Panel", icon: "addcube", checked: !!prefs.placeOpen, action: () => togglePlace() },
        { head: "BASIC" },
        { label: "Player Start", icon: "flag", action: () => place({ kind: "class", type: "PlayerStart" }) },
        { label: "Box Trigger", icon: "trigger", action: () => place({ kind: "class", type: "TriggerBox" }) },
        { label: "Lights", icon: "bulb", sub: () => [["DirectionalLight", "Directional Light", "sun"], ["PointLight", "Point Light", "bulb"], ["SpotLight", "Spot Light", "spot"], ["SkyLight", "Sky Light", "skylight"]].map((x) => ({ label: x[1], icon: x[2], action: () => place({ kind: "class", type: x[0] }) })) },
        { label: "Shapes", icon: "sphere", sub: shapeItems },
        { label: "Visual Effects", icon: "fog", sub: () => [["SkyAtmosphere", "Sky Atmosphere", "skyatm"], ["ExponentialHeightFog", "Exponential Height Fog", "fog"]].map((x) => ({ label: x[1], icon: x[2], action: () => place({ kind: "class", type: x[0] }) })) },
        { label: "Blueprints", icon: "bp", sub: () => Object.keys(BPS).map((k) => ({ label: BPS[k].label, icon: BPS[k].icon, action: () => place({ kind: "bp", bp: k }) })) },
        { label: "Props", icon: "prop", sub: () => Object.keys(PROPS).map((k) => ({ label: PROPS[k].label, icon: PROPS[k].icon, action: () => place({ kind: "prop", prop: k }) })) },
      ];
    }
    const recentSub = () => { const ps = listProjects().slice(0, 8); return ps.length ? ps.map((p) => ({ label: p.name, icon: "folder", action: () => switchProject(p.name) })) : [{ label: "(none)", disabled: true }]; };
    const MENUS = {
      file: () => [
        { head: "OPEN" }, { label: "New Level...", icon: "map", key: "Ctrl+N", action: newLevelDialog }, { label: "Open Level...", icon: "folderO", key: "Ctrl+O", action: openLevelDialog },
        { head: "SAVE" }, { label: "Save Current Level", icon: "save", key: "Ctrl+S", action: () => saveLevel() }, { label: "Save Current Level As...", icon: "save", key: "Ctrl+Alt+S", action: saveLevelAs }, { label: "Save All", icon: "save", key: "Ctrl+Shift+S", action: () => saveLevel() },
        { head: "PROJECT" }, { label: "New Project...", icon: "plus", action: () => askSave().then((ok) => { if (ok) showBrowser("games"); }) }, { label: "Open Project...", icon: "folderO", action: () => askSave().then((ok) => { if (ok) showBrowser("recent"); }) }, { label: "Recent Projects", icon: "folder", sub: recentSub },
        { label: "Package Project", icon: "package", sub: () => [{ label: "Windows", icon: "platforms", action: () => packageProject(true) }] },
        { sep: true }, { label: "Exit", icon: "x", action: () => askSave().then((ok) => { if (ok) { dirty = false; ref.close(); } }) },
      ],
      edit: () => [
        { head: "HISTORY" }, { label: "Undo", icon: "undo", key: "Ctrl+Z", disabled: !undoStack.length, action: undo }, { label: "Redo", icon: "redo", key: "Ctrl+Y", disabled: !redoStack.length, action: redo },
        { head: "EDIT" }, { label: "Cut", icon: "trash", key: "Ctrl+X", disabled: !selId, action: () => { copySel(); deleteActor(selId); } }, { label: "Copy", icon: "copy", key: "Ctrl+C", disabled: !selId, action: copySel }, { label: "Paste", icon: "copy", key: "Ctrl+V", disabled: !clip, action: paste }, { label: "Duplicate", icon: "copy", key: "Ctrl+D", disabled: !selId, action: () => dupActor(selId) }, { label: "Delete", icon: "trash", key: "Delete", disabled: !selId, action: () => deleteActor(selId) },
        { head: "CONFIGURATION" }, { label: "Editor Preferences...", icon: "gear", action: prefsDialog }, { label: "Project Settings...", icon: "sliders", action: projectSettingsDialog },
      ],
      window: () => [
        { head: "LEVEL EDITOR" }, { label: "Content Drawer", icon: "drawer", key: "Ctrl+Space", action: () => openDrawer("cb") }, { label: "Outliner", icon: "world", action: () => showPanels("outliner") }, { label: "Details", icon: "sliders", action: () => { dtab = "details"; renderDetails(); showPanels("details"); } }, { label: "Place Actors", icon: "addcube", checked: !!prefs.placeOpen, action: () => togglePlace() }, { label: "World Settings", icon: "world", action: () => { dtab = "world"; renderDetails(); showPanels("details"); } },
        { head: "LOG" }, { label: "Output Log", icon: "log", action: () => openDrawer("log") },
        { head: "LAYOUT" }, { label: "Load Layout: Default Editor Layout", icon: "drawer", action: resetLayout },
      ],
      tools: () => [
        { head: "TOOLS" }, { label: "Engine Scalability Settings", icon: "gear", sub: () => QKEYS.map((k) => ({ label: QUALITY[k].label, checked: prefs.quality === k, radio: true, action: () => setQuality(k) })) },
        { label: "Statistics (stat fps)", icon: "log", checked: !!prefs.show.stats, action: () => setShow("stats", !prefs.show.stats) },
        { label: "High Resolution Screenshot...", icon: "camera", action: screenshot },
        { label: "Merge Actors", icon: "cube", disabled: true, title: "Not available in this edition" },
      ],
      build: () => [
        { head: "BUILD" }, { label: "Build All Levels", icon: "rebuild", action: () => buildLighting("Build All") }, { label: "Build Lighting Only", icon: "bulb", action: () => buildLighting("Lighting") }, { label: "Build Reflection Captures", icon: "sphere", action: () => { W && W.regenEnvNow(); log("LogEditor", "Reflection captures updated"); toast("Reflection captures built", { kind: "ok" }); } }, { label: "Build Paths", icon: "map", action: () => { log("LogNavigation", "Navigation build: " + (level ? level.actors.length : 0) + " actors, 1 tile"); toast("Navigation paths built", { kind: "ok" }); } },
        { head: "PACKAGING" }, { label: "Package Project (Windows)", icon: "package", action: () => packageProject(true) }, { label: "Cook Content", icon: "package", action: cookContent },
      ],
      help: () => [
        { head: "HELP" }, { label: "Controls and Shortcuts", icon: "help", action: helpDialog }, { label: "Documentation", icon: "help", action: helpDialog },
        { sep: true }, { label: "About Unreal Editor", icon: "actor", action: aboutDialog },
      ],
      mode: () => [{ head: "MODES" }, { label: "Selection", icon: "select", key: "Shift+1", checked: true, radio: true }, ...["Landscape", "Foliage", "Mesh Paint", "Modeling", "Fracture", "Brush Editing", "Animation"].map((m, i) => ({ label: m, key: "Shift+" + (i + 2), disabled: true, title: "Not available in this edition" }))],
      quick: quickItems,
      bp: () => [{ head: "BLUEPRINTS" }, { label: "Open Level Blueprint", icon: "bp", action: openLevelBlueprint }, { label: "World Settings: GameMode", icon: "world", action: () => { dtab = "world"; renderDetails(); showPanels("details"); } }, { label: "New Empty Blueprint Class...", icon: "plus", disabled: true, title: "Not available in this edition" }],
      cine: () => [{ head: "CINEMATICS" }, { label: "Preview Orbit Shot", icon: "camera", action: orbitShot }, { label: "Add Level Sequence", icon: "clap", disabled: true, title: "Sequencer isn't included in this edition" }],
      play: () => [{ head: "MODES" }, { label: "Selected Viewport", icon: "play", checked: true, radio: true, action: () => play("pie") }, { label: "Simulate", icon: "skip", key: "Alt+S", action: () => play("simulate") }, { label: "Standalone Game", icon: "platforms", action: standalone },
        { head: "GAME" }, { label: "Default Pawn", icon: "pawn", sub: () => Object.keys(PAWNS).map((k) => ({ label: PAWNS[k], checked: level && level.settings.pawn === k, radio: true, action: () => { edit(() => { level.settings.pawn = k; }, "Default Pawn"); renderDetails(); } })) },
        { head: "MULTIPLAYER" }, { label: "Number of Players: 1", disabled: true }, { label: "Net Mode: Play Standalone", disabled: true }],
      platforms: () => [{ head: "QUICK LAUNCH" }, { label: "Windows (this PC)", icon: "platforms", action: () => packageProject(true) }, { head: "CONTENT MANAGEMENT" }, { label: "Package Project", icon: "package", action: () => packageProject(true) }, { label: "Cook Content", icon: "package", action: cookContent }, { label: "Project Settings...", icon: "sliders", action: projectSettingsDialog }],
      settings: () => [{ head: "ENGINE SCALABILITY SETTINGS" }, ...QKEYS.map((k) => ({ label: QUALITY[k].label, checked: prefs.quality === k, radio: true, action: () => setQuality(k) })), { head: "VIEWPORT" }, { label: "Post Processing (Bloom)", checked: !!prefs.show.bloom, action: () => setShow("bloom", !prefs.show.bloom) }, { label: "Show Frame Rate", checked: !!prefs.show.stats, action: () => setShow("stats", !prefs.show.stats) }, { label: "Editor Preferences...", icon: "gear", action: prefsDialog }],
      vpopts: () => [{ head: "VIEWPORT" }, { label: "Realtime", checked: true, disabled: true }, { label: "Show Stats", checked: !!prefs.show.stats, action: () => setShow("stats", !prefs.show.stats) }, { label: "Game View", key: "G", checked: !!(W && W.gameView), action: toggleGameView }, { label: "Field of View", sub: () => [60, 75, 90].map((f) => ({ label: f + "°", radio: true, checked: W && Math.round(W.camera.fov) === f, action: () => { W.camera.fov = f; W.camera.updateProjectionMatrix(); invalidate(); } })) }, { label: "Screen Percentage", sub: () => [50, 75, 100].map((p) => ({ label: p + "%", radio: true, checked: W && Math.round((W.screenPct || 1) * 100) === p, action: () => runCmd("r.ScreenPercentage " + p) })) }, { sep: true }, { label: "High Resolution Screenshot...", icon: "camera", action: screenshot }],
      persp: () => [{ head: "PERSPECTIVE" }, { label: "Perspective", icon: "persp", action: () => setView("Perspective") }, { head: "ORTHOGRAPHIC" }, ...["Top", "Bottom", "Left", "Right", "Front", "Back"].map((v) => ({ label: v, action: () => setView(v) }))],
      viewmode: () => [{ head: "VIEW MODE" }, ...[["lit", "Lit"], ["unlit", "Unlit"], ["wireframe", "Wireframe"], ["lighting", "Lighting Only"]].map((m) => ({ label: m[1], radio: true, checked: W && W.viewMode === m[0], action: () => setViewMode(m[0]) }))],
      show: () => [{ head: "COMMON SHOW FLAGS" }, ...[["grid", "Grid"], ["fog", "Fog"], ["bloom", "Bloom"], ["shadows", "Shadows"], ["icons", "Billboard Sprites"]].map((m) => ({ label: m[1], checked: !!prefs.show[m[0]], keep: false, action: () => setShow(m[0], !prefs.show[m[0]]) })), { sep: true }, { label: "Stat FPS", checked: !!prefs.show.stats, action: () => setShow("stats", !prefs.show.stats) }],
      snapgrid: () => [{ head: "LOCATION GRID SNAP" }, ...[1, 5, 10, 50, 100, 500, 1000].map((v) => ({ label: String(v), radio: true, checked: prefs.snap.gridV === v, action: () => { prefs.snap.gridV = v; prefs.snap.grid = true; applySnaps(); savePrefs(); } }))],
      snaprot: () => [{ head: "ROTATION SNAP" }, ...[5, 10, 15, 30, 45, 90].map((v) => ({ label: v + "°", radio: true, checked: prefs.snap.rotV === v, action: () => { prefs.snap.rotV = v; prefs.snap.rot = true; applySnaps(); savePrefs(); } }))],
      snapscl: () => [{ head: "SCALE SNAP" }, ...[0.0625, 0.125, 0.25, 0.5, 1, 10].map((v) => ({ label: String(v), radio: true, checked: prefs.snap.sclV === v, action: () => { prefs.snap.sclV = v; prefs.snap.scl = true; applySnaps(); savePrefs(); } }))],
      camspeed: () => [{ head: "CAMERA SPEED" }, ...[1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ label: String(v), radio: true, checked: prefs.camSpeed === v, action: () => { prefs.camSpeed = v; applySnaps(); savePrefs(); } }))],
    };
    body.addEventListener("click", (e) => {
      const b = e.target.closest("[data-menu]"); if (!b || !body.contains(b) || b.closest(".ue-menu")) return;
      const fn = MENUS[b.dataset.menu]; if (!fn) return;
      e.stopPropagation(); openMenu(b, fn(), { alignRight: !!b.closest(".ue-vb-r") || b.classList.contains("ue-settings") });
    });
    // hovering across the menu bar switches menus (desktop)
    $$(".ue-mbtn").forEach((b) => b.addEventListener("mouseenter", () => { if (menuEl && menuAnchor && menuAnchor.classList.contains("ue-mbtn") && menuAnchor !== b) openMenu(b, MENUS[b.dataset.menu]()); }));
    function setView(v) {
      $(".ue-vb[data-menu=persp] span").textContent = v;
      const p = pivot(); const D = Math.max(cam.dist, 18);
      const views = { Perspective: [0.75, -0.38], Top: [0, -1.5699], Bottom: [0, 1.5699], Left: [Math.PI / 2, 0], Right: [-Math.PI / 2, 0], Front: [0, 0], Back: [Math.PI, 0] };
      const [yw, pt] = views[v] || views.Perspective; camLookAt(p, D, yw, pt);
    }
    function toggleGameView() { if (!W || runtime) return; W.setGameView(!W.gameView); attachGizmo(); updateUnbuilt(); invalidate(); }
    let orbitAnim = 0;
    function orbitShot() {
      if (!W || runtime) return; cancelAnimationFrame(orbitAnim);
      const c = new T.Vector3(); let n = 0; level.actors.forEach((a) => { if (a.type === "StaticMeshActor") { c.add(new T.Vector3(a.pos[0], 0, a.pos[2])); n++; } }); if (n) c.multiplyScalar(1 / n);
      const y0 = cam.yaw, t0 = performance.now(), d = Math.max(16, cam.dist);
      toast("Previewing orbit shot", { sub: "Press Esc to stop", ms: 2500 });
      const stepA = () => { if (closed) return; const k = (performance.now() - t0) / 9000; if (k >= 1 || runtime) return; camLookAt(new T.Vector3(c.x, 1.5, c.z), d, y0 + k * Math.PI * 2, -0.3); orbitAnim = requestAnimationFrame(stepA); };
      orbitAnim = requestAnimationFrame(stepA);
    }
    function buildLighting(what) {
      if (!level) return;
      const n = Math.max(1, level.actors.filter((a) => a.type === "StaticMeshActor").length), t = toast("Building lighting", { progress: true, sub: "Preparing", actions: [{ t: "Show Output Log", f: () => openDrawer("log") }] });
      log("LogStaticLightingSystem", "Running Lightmass w/ ImmediateImport mode ENABLED (" + what + ")");
      let k = 0; const steps = ["Preparing", "Building photon maps", "Processing mappings", "Importing", "Encoding textures"];
      const tick = () => { k++; t.set(k / steps.length, steps[Math.min(k, steps.length - 1)]); if (k < steps.length) later(tick, 260 + Math.random() * 200); else { W.regenEnvNow(); unbuilt = 0; updateUnbuilt(); log("LogStaticLightingSystem", "Lighting complete [Startup = 0:00, Lighting = 0:0" + (1 + (n % 8)) + ", Encoding = 0:00]"); t.done("Lighting build completed", "ok", n + " object" + (n === 1 ? "" : "s") + " built"); invalidate(); } };
      later(tick, 200);
    }
    function cookContent() { if (!project) return; const t = toast("Cooking content for Windows", { progress: true }); let k = 0; const tick = () => { k++; t.set(k / 4); log("LogCook", "Cooked packages " + (k * 7) + " Packages Remain " + Math.max(0, 28 - k * 7) + " Total 28"); if (k < 4) later(tick, 280); else t.done("Cook complete", "ok"); }; later(tick, 250); }
    function screenshot() {
      if (!W || !level) return;
      const url = W.capture(1920, 1080, "image/png"); W.resize(true); invalidate();
      if (!url) { toast("Screenshot failed", { kind: "warn" }); return; }
      fetch(url).then((r) => r.blob()).then(async (blob) => {
        const kids = ensureFolder(["Pictures", "Screenshots"]); let i = 1; let name; do { name = "HighresScreenshot" + String(i++).padStart(5, "0") + ".png"; } while (kids[name]);
        let id = null; try { if (window.VFS && VFS.putBlob) id = await VFS.putBlob(blob); } catch (e) {}
        const thumb = W.capture(320, 180); W.resize(true); invalidate();
        if (id) { kids[name] = { type: "file", kind: "image", mime: "image/png", blob: id, src: thumb || undefined, size: blob.size, ts: Date.now() }; vfsChanged(); }
        log("LogHighResScreenshot", "Bitmap saved to Pictures/Screenshots/" + name);
        toast("Screenshot taken", { kind: "ok", sub: name, actions: [{ t: "Open folder", f: () => { try { if (window.FilesHelper && FilesHelper.open) FilesHelper.open(["Pictures", "Screenshots"]); } catch (e) {} } }] });
      }).catch(() => {});
    }

    // =================================================================
    //  Play In Editor / Simulate
    // =================================================================
    const hudHost = $(".ue-vp-hud"), pieBanner = $(".ue-vp-pie");
    function setPlayUi() {
      const on = !!runtime;
      $(".ue-play").hidden = on; $(".ue-pause").hidden = !on; $(".ue-stop").hidden = !on; $(".ue-eject").hidden = !on || pieKind !== "pie";
      $(".ue-pause").innerHTML = ic(runtime && runtime.paused ? "play" : "pause", 18); $(".ue-pause").title = runtime && runtime.paused ? "Resume play session" : "Pause play session";
      $(".ue-eject").classList.toggle("ue-on", !!(runtime && !runtime.possessed));
      rootEl.classList.toggle("ue-pie", on && pieKind === "pie"); rootEl.classList.toggle("ue-sim", on && pieKind === "simulate");
      pieBanner.hidden = !on;
      if (on) pieBanner.textContent = pieKind === "simulate" ? "Simulating — Esc or Stop to end" : runtime.possessed ? (runtime.paused ? "Paused" : coarse ? "Playing — tap Stop to end" : "Playing — Esc to stop · F8 to eject") : "Ejected — F8 to possess the pawn again";
      updateUnbuilt();
    }
    async function play(kind) {
      if (runtime || starting || !W || !level) return;
      if (tc && tc.dragging) return;
      starting = true; $(".ue-play").classList.add("ue-busy");
      const C = await loadPhysics();
      starting = false; $(".ue-play").classList.remove("ue-busy");
      if (closed || runtime) return;
      closeMenu(); closeDrawer(true); cancelAnimationFrame(orbitAnim);
      pieKind = kind === "simulate" ? "simulate" : "pie";
      pieSnap = JSON.stringify(level); pieCam = { pos: cam.pos.clone(), yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist, fov: W.camera.fov }; pieSel = selId;
      select(null, { quiet: true });
      if (pieKind === "pie") W.setGameView(true); else { if (tc) tc.detach(); }
      log("LogPlayLevel", pieKind === "pie" ? "PIE: Play in editor start time : " + (performance.now() / 1000).toFixed(3) : "Simulate: starting");
      runtime = createRuntime(W, level, C, { pawn: pieKind === "pie", hud: hudHost, coarse, log, isActive });
      if (!C) log("LogPhysics", "cannon-es couldn't be loaded (offline?) — using the basic physics fallback.", "warn");
      runtime.begin();
      setPlayUi(); renderOutliner(); renderDetails(); invalidate();
      try { rootEl.focus({ preventScroll: true }); } catch (e) {}
    }
    function stopPlay() {
      if (!runtime) return;
      const kind = pieKind;
      try { runtime.dispose(); } catch (e) { console.warn(e); }
      runtime = null; pieKind = null;
      // Restore the level exactly as it was before Play: every actor goes back to its saved state.
      const before = normalizeLevel(JSON.parse(pieSnap));
      if (JSON.stringify(level) !== pieSnap) { level = before; W.setLevel(level); }
      else level.actors.forEach((a) => W.applyActor(a, true));
      W.updateEnv();
      W.setGameView(false);
      if (pieCam) { cam.pos.copy(pieCam.pos); cam.yaw = pieCam.yaw; cam.pitch = pieCam.pitch; cam.dist = pieCam.dist; W.camera.fov = pieCam.fov; W.camera.updateProjectionMatrix(); applyCam(); }
      select(pieSel, { quiet: true }); renderDetails(); renderOutliner();
      log("LogPlayLevel", kind === "simulate" ? "Simulate: ended" : "PIE: Shutting down PIE world. Level restored.");
      setPlayUi(); invalidate();
    }
    function togglePause() { if (!runtime) return; runtime.paused = !runtime.paused; log("LogPlayLevel", runtime.paused ? "PIE: paused" : "PIE: resumed"); setPlayUi(); }
    function eject() {
      if (!runtime || pieKind !== "pie") return;
      if (runtime.possessed) {
        runtime.setPossessed(false);
        const c = W.camera; cam.pos.copy(c.position); const e = new T.Euler().setFromQuaternion(c.quaternion, "YXZ"); cam.yaw = e.y; cam.pitch = e.x; cam.dist = 8; applyCam();
        W.setGameView(false); log("LogPlayLevel", "Ejected from player controller");
      } else { runtime.setPossessed(true); W.setGameView(true); select(null, { quiet: true }); log("LogPlayLevel", "Possessed " + PAWNS[level.settings.pawn]); }
      setPlayUi(); invalidate();
    }
    $(".ue-play").onclick = () => play("pie");
    $(".ue-stop").onclick = () => stopPlay();
    $(".ue-pause").onclick = () => togglePause();
    $(".ue-eject").onclick = () => eject();
    $(".ue-save").onclick = () => saveLevel();
    $(".ue-space").onclick = () => { prefs.space = prefs.space === "world" ? "local" : "world"; applySnaps(); savePrefs(); invalidate(); };
    $$(".ue-tool").forEach((b) => b.onclick = () => setTool(b.dataset.tool));
    $$(".ue-snapt").forEach((b) => b.onclick = () => { const k = b.dataset.snap; prefs.snap[k] = !prefs.snap[k]; applySnaps(); savePrefs(); });

    // =================================================================
    //  Dialogs
    // =================================================================
    function helpDialog() {
      const rows = coarse
        ? [["One finger drag", "Orbit"], ["Two fingers", "Pan and pinch to zoom"], ["Tap", "Select an actor"], ["Long-press", "Actor menu"], ["Gizmo handles", "Move / rotate / scale"], ["Details fields", "Drag sideways to scrub, tap to type"], ["Play", "Left stick moves, Jump button, drag to look"]]
        : [["LMB drag / Alt+LMB", "Orbit"], ["RMB drag", "Look around (hold + W A S D Q E to fly)"], ["MMB or Shift+LMB drag", "Pan"], ["Mouse wheel", "Zoom (with RMB: camera speed)"], ["Q / W / E / R", "Select / Move / Rotate / Scale tool"], ["F", "Focus the selection"], ["End", "Snap the selection to the floor"], ["Ctrl+D / Delete", "Duplicate / Delete"], ["Ctrl+Z / Ctrl+Y", "Undo / Redo"], ["Ctrl+S", "Save the current level"], ["Ctrl+Space", "Content Drawer"], ["G", "Game view"], ["Alt+P / Alt+S", "Play / Simulate"], ["Esc / F8", "Stop / Eject while playing"], ["In game", "WASD move, Space jump, drag to look, Shift sprint"]];
      modal("Controls", `<table class="ue-keys">${rows.map((r) => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join("")}</table>`, [{ t: "Close", primary: true, v: true }], { wide: true });
    }
    function aboutDialog() {
      modal("About Unreal Editor", `<div class="ue-about">${logoSvg(64)}<div><b>Unreal Editor</b><div>Version: ${UE_VERSION}-37670630+++UE5+Release-${UE_VERSION.slice(0, 3)}</div><div class="ue-dim">Rendering: Three.js r160 (WebGL2) · Physics: ${physP ? "cannon-es rigid bodies" : "loads when you press Play"}</div><p class="ue-dim">A miniature Unreal Engine 5 editor for Windows 12. Unreal and Unreal Engine are trademarks of Epic Games, Inc.</p></div></div>`, [{ t: "Close", primary: true, v: true }]);
    }
    function prefsDialog() {
      const b = el(`<div class="ue-form"><label class="ue-fl"><span>Camera speed</span><input type="range" min="1" max="8" step="1" class="ue-p-cs" value="${prefs.camSpeed}"></label><label class="ue-fl"><span>Engine scalability</span><select class="ue-p-q">${QKEYS.map((k) => `<option value="${k}"${prefs.quality === k ? " selected" : ""}>${QUALITY[k].label}</option>`).join("")}</select></label><label class="ue-fl ue-fl-row"><input type="checkbox" class="ue-p-st"${prefs.show.stats ? " checked" : ""}><span>Show frame rate</span></label></div>`);
      modal("Editor Preferences", b, [{ t: "Apply", primary: true, v: (x) => ({ cs: +x.querySelector(".ue-p-cs").value, q: x.querySelector(".ue-p-q").value, st: x.querySelector(".ue-p-st").checked }) }, { t: "Cancel", v: null }]).then((r) => { if (!r) return; prefs.camSpeed = r.cs; applySnaps(); if (r.q !== prefs.quality) setQuality(r.q); setShow("stats", r.st); savePrefs(); });
    }
    function projectSettingsDialog() {
      if (!project) return;
      const m = project.meta || {};
      const b = el(`<div class="ue-form"><label class="ue-fl"><span>Project Name</span><input type="text" value="${esc(project.name)}" disabled></label><label class="ue-fl"><span>Description</span><input type="text" class="ue-ps-d" value="${esc(m.description || "")}" maxlength="140"></label><label class="ue-fl"><span>Editor Startup Map</span><select class="ue-ps-m">${listLevels(project.name).map((l) => `<option${l.name === m.defaultMap ? " selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label><label class="ue-fl"><span>Default Pawn Class</span><select class="ue-ps-p">${Object.keys(PAWNS).map((k) => `<option value="${k}"${level && level.settings.pawn === k ? " selected" : ""}>${PAWNS[k]}</option>`).join("")}</select></label></div>`);
      modal("Project Settings", b, [{ t: "Save", primary: true, v: (x) => ({ d: x.querySelector(".ue-ps-d").value, m: x.querySelector(".ue-ps-m").value, p: x.querySelector(".ue-ps-p").value }) }, { t: "Cancel", v: null }], { wide: true }).then((r) => {
        if (!r) return; m.description = r.d; if (r.m) m.defaultMap = r.m; writeUproject();
        if (level && level.settings.pawn !== r.p) { edit(() => { level.settings.pawn = r.p; }, "Default Pawn"); renderDetails(); }
        toast("Project settings saved", { kind: "ok" });
      });
    }
    function openLevelBlueprint() {
      if (!level) return;
      const bp = level.blueprint.beginPlay;
      const b = el(`<div class="ue-bpg"><div class="ue-bpg-bar"><button class="ue-btn ue-btn-sm ue-bpg-compile">${ic("check", 13)} Compile</button><span class="ue-bpg-st">Up to date</span><span class="ue-grow"></span><span class="ue-dim">Event Graph</span></div>
        <div class="ue-bpg-canvas"><svg class="ue-bpg-wire" viewBox="0 0 600 260" preserveAspectRatio="none"><path class="ue-wire" d="M206 74 C 280 74, 250 74, 322 74"/></svg>
          <div class="ue-node ue-node-ev" style="left:24px;top:40px"><div class="ue-node-h">${ic("play", 11)} Event BeginPlay</div><div class="ue-node-b"><div class="ue-pin ue-pin-out">${ic("play", 10)}</div></div></div>
          <div class="ue-node ue-node-fn" style="left:322px;top:40px"><div class="ue-node-h">f Print String</div><div class="ue-node-b"><div class="ue-pin ue-pin-in">${ic("play", 10)}</div><label class="ue-pinrow"><i class="ue-pdot"></i>In String <input type="text" class="ue-bp-text" maxlength="120"></label><label class="ue-pinrow"><input type="checkbox" checked disabled> Print to Screen</label><label class="ue-pinrow"><input type="checkbox" checked disabled> Print to Log</label></div></div>
        </div><label class="ue-fl ue-fl-row"><input type="checkbox" class="ue-bp-en"><span>Connected (run on BeginPlay)</span></label></div>`);
      const tx = b.querySelector(".ue-bp-text"), en = b.querySelector(".ue-bp-en"), wire = b.querySelector(".ue-wire"), st = b.querySelector(".ue-bpg-st");
      tx.value = bp.text; en.checked = !!bp.enabled; wire.style.opacity = bp.enabled ? 1 : 0.15;
      const dirtyBp = () => { st.textContent = "Dirty — needs compile"; st.classList.add("ue-warn"); };
      tx.oninput = dirtyBp; en.onchange = () => { wire.style.opacity = en.checked ? 1 : 0.15; dirtyBp(); };
      b.querySelector(".ue-bpg-compile").onclick = () => { st.textContent = "Compiled successfully"; st.classList.remove("ue-warn"); log("LogBlueprint", "Compiled " + level.name + " Level Blueprint"); };
      modal(level.name + " - Level Blueprint", b, [{ t: "Save and Close", primary: true, v: () => ({ text: tx.value, en: en.checked }) }, { t: "Cancel", v: null }], { wide: true }).then((r) => {
        if (!r) return; edit(() => { bp.text = r.text.slice(0, 120); bp.enabled = r.en; }, "Edit Level Blueprint"); renderDetails(); log("LogBlueprint", "Level Blueprint: BeginPlay → Print String \"" + bp.text + "\"" + (bp.enabled ? "" : " (disconnected)"));
      });
    }

    // =================================================================
    //  Projects + levels (save / open / new)
    // =================================================================
    function projPath() { return ROOT.concat(project.name); }
    function writeUproject(thumb) {
      if (!project) return;
      const m = project.meta || (project.meta = {});
      const kids = peekFolder(projPath()) || {}; let prev = {}; try { prev = JSON.parse((kids[project.name + ".uproject"] || {}).content || "{}"); } catch (e) {}
      const data = Object.assign({ FileVersion: 3, EngineAssociation: UE_VERSION.slice(0, 3), Category: "Games", Description: "", Modules: [] }, prev, { template: project.template, defaultMap: m.defaultMap || levelName, description: m.description || "", starterContent: m.starterContent !== false, targetPlatform: m.targetPlatform || "Desktop", qualityPreset: m.qualityPreset || "Maximum", projectType: m.projectType || "Blueprint", lastOpened: Date.now() });
      if (thumb) data.thumbnail = thumb;
      writeJson(projPath(), project.name + ".uproject", data);
      project.meta = Object.assign(m, data);
    }
    function levelPayload() { return { format: "UnrealWeb.umap", engine: UE_VERSION, project: project.name, saved: new Date().toISOString(), camera: { pos: cam.pos.toArray().map(r3), yaw: r3(cam.yaw), pitch: r3(cam.pitch), dist: r3(cam.dist) }, level: clone(level) }; }
    function saveLevel(nameOverride) {
      if (!project || !level) return Promise.resolve(null);
      if (runtime) { toast("Stop the play session before saving", { kind: "warn" }); return Promise.resolve(null); }
      if (!levelName && !nameOverride) return saveLevelAs();
      const name = nameOverride || levelName;
      level.name = name; levelName = name;
      writeJson(projPath(), name + ".umap", levelPayload());
      if (!project.meta.defaultMap) project.meta.defaultMap = name;
      let thumb = null; try { thumb = W && W.snapshot(320, 180); } catch (e) {}
      writeUproject(thumb);
      vfsChanged();
      dirty = false; try { store().autosave = null; State.save(); } catch (e) {}
      updateTitle();
      log("LogSavePackage", "Moving output files for package: /Game/Maps/" + name);
      log("LogFileHelpers", "Saved /Game/Maps/" + name + " to Documents/Unreal Projects/" + project.name + "/" + name + ".umap");
      toast("Level saved", { kind: "ok", sub: "Documents › Unreal Projects › " + project.name + " › " + name + ".umap" });
      if (drawerMode === "cb" && cbFolder === "Maps") renderCB();
      return Promise.resolve(ROOT.concat(project.name, name + ".umap"));
    }
    function saveLevelAs() {
      if (!project) return Promise.resolve(null);
      return promptBox("Save Level As", "Level name", levelName || (level && level.name !== "Untitled" ? level.name : "NewMap"), (v) => (validLevelName(v) ? "" : "Use letters, numbers and _ (start with a letter)."), "Saved to /Game/Maps").then((v) => {
        if (!v) return null;
        const exists = (peekFolder(projPath()) || {})[v + ".umap"];
        const go = () => saveLevel(v);
        if (exists && v !== levelName) return confirmBox("Overwrite", v + " already exists. Replace it?", "Replace").then((ok) => (ok ? go() : null));
        return go();
      });
    }
    function askSave() {
      if (!dirty || !level) return Promise.resolve(true);
      return modal("Save Content", `<p class="ue-ptext">Save changes to <b>${esc(level.name)}</b>?</p><div class="ue-savelist"><label><input type="checkbox" checked disabled> ${ic("map", 13)} /Game/Maps/${esc(level.name)}</label></div>`, [{ t: "Save Selected", primary: true, v: "save" }, { t: "Don't Save", v: "discard" }, { t: "Cancel", v: null }]).then((r) => {
        if (r === "save") return saveLevel().then((p) => !!p);
        if (r === "discard") { dirty = false; try { store().autosave = null; State.save(); } catch (e) {} return true; }
        return false;
      });
    }
    function loadLevel(L, name, camSaved) {
      if (runtime) stopPlay();
      level = L; levelName = name || null; unbuilt = 0;
      W.setLevel(level);
      undoStack.length = 0; redoStack.length = 0; pending = null; dirty = false;
      selId = null; W.setSelected(null); attachGizmo();
      if (camSaved && camSaved.pos) { cam.pos.fromArray(camSaved.pos); cam.yaw = num(camSaved.yaw, 0.75); cam.pitch = num(camSaved.pitch, -0.38); cam.dist = num(camSaved.dist, 20); applyCam(); }
      else defaultCam();
      renderOutliner(); renderDetails(); updateTitle(); W.regenEnvNow(); invalidate();
      if (drawerMode === "cb") renderCB();
      log("LogEditorServer", "Finished loading map /Game/Maps/" + level.name + " (" + level.actors.length + " actors)");
      if (project) { const s = store(); s.last = { project: project.name, level: levelName }; try { State.save(); } catch (e) {} }
    }
    function defaultCam() {
      const tpl = project && project.template;
      const c = new T.Vector3(0, 0.5, 0); let d = 26;
      if (tpl === "blank") d = 16;
      if (tpl === "topdown") d = 30;
      camLookAt(c, d, 0.72, tpl === "topdown" ? -0.7 : -0.42);
    }
    async function readLevel(projectName, name) {
      const kids = peekFolder(ROOT.concat(projectName)) || {}; const node = kids[name + ".umap"];
      if (!node) return null;
      try { const d = JSON.parse(await nodeText(node)); const L = normalizeLevel(d.level || d); if (!L) return null; L.name = name; return { L, cam: d.camera, ts: node.ts || 0 }; } catch (e) { return null; }
    }
    async function openLevel(name) {
      if (!project) return;
      const ok = await askSave(); if (!ok) return;
      const r = await readLevel(project.name, name); if (!r) { toast("Couldn't open " + name, { kind: "warn" }); return; }
      loadLevel(r.L, name, r.cam); toast("Opened " + name, { ms: 1600 });
    }
    function openLevelDialog() {
      if (!project) return;
      const ls = listLevels(project.name);
      const b = el(`<div class="ue-lvlpick">${ls.length ? ls.map((l) => `<button class="ue-lvlitem" data-l="${esc(l.name)}">${ic("map", 18)}<span>${esc(l.name)}</span><small>${esc(new Date(l.node.ts || Date.now()).toLocaleString())}</small></button>`).join("") : `<div class="ue-dempty">No saved levels in this project yet.</div>`}</div>`);
      $$(".ue-lvlitem", b).forEach((x) => x.onclick = () => { if (modalEl) modalEl.__finish(null); openLevel(x.dataset.l); });
      modal("Open Level", b, [{ t: "Cancel", v: null }], { wide: true });
    }
    function newLevelDialog() {
      if (!project) return;
      const b = el(`<div class="ue-newlvl">${[["basic", "Basic", "A floor, sky, sun, fog and a Player Start."], ["empty", "Empty Level", "Nothing at all."]].map((x, i) => `<button class="ue-nl${i === 0 ? " ue-on" : ""}" data-k="${x[0]}"><div class="ue-nl-th ue-nl-${x[0]}">${x[0] === "basic" ? ic("skyatm", 46, 'stroke-width="1.2"') : ic("map", 46, 'stroke-width="1.2"')}</div><b>${x[1]}</b><small>${x[2]}</small></button>`).join("")}</div>`);
      let k = "basic"; $$(".ue-nl", b).forEach((x) => x.onclick = () => { k = x.dataset.k; $$(".ue-nl", b).forEach((y) => y.classList.toggle("ue-on", y === x)); });
      modal("New Level", b, [{ t: "Create", primary: true, v: () => k }, { t: "Cancel", v: null }], { wide: true }).then(async (r) => {
        if (!r) return; const ok = await askSave(); if (!ok) return;
        loadLevel(r === "basic" ? basicLevel("Untitled") : emptyLevel("Untitled"), null); dirty = true; updateTitle();
        log("LogEditor", "Created new " + (r === "basic" ? "Basic" : "Empty") + " level");
      });
    }
    async function openProject(name, lvl) {
      const kids = peekFolder(ROOT.concat(name)); const up = kids && kids[name + ".uproject"];
      if (!up) { toast("Project not found: " + name, { kind: "warn" }); return false; }
      let meta = {}; try { meta = JSON.parse(await nodeText(up)); } catch (e) {}
      if (runtime) stopPlay();
      project = { name, template: TEMPLATES[meta.template] ? meta.template : "blank", meta };
      showEditor();
      const loading = $(".ue-vp-loading"); loading.hidden = false;
      await new Promise((r) => later(r, 60));
      const levels = listLevels(name);
      const want = lvl || meta.defaultMap || (levels[0] && levels[0].name);
      let r = want ? await readLevel(name, want) : null;
      if (!r && levels[0]) r = await readLevel(name, levels[0].name);
      loading.hidden = true;
      if (r) loadLevel(r.L, r.L.name, r.cam); else loadLevel(templateLevel(project.template), null);
      writeUproject(); vfsChanged();
      log("LogInit", "Project: " + name + " (" + (TEMPLATES[project.template] || TEMPLATES.blank).label + " template)");
      // crash-recovery style restore of unsaved work from the last session
      const as = store().autosave;
      if (as && as.project === name && (as.level || null) === (levelName || null) && as.data && (!r || as.ts > r.ts)) {
        const choice = await modal("Restore Packages", `<p class="ue-ptext">Unreal Editor found unsaved changes to <b>${esc(as.data.name || "Untitled")}</b> from your last session (${esc(new Date(as.ts).toLocaleString())}). Restore them?</p>`, [{ t: "Restore Packages", primary: true, v: "restore" }, { t: "Skip Restore", v: "skip" }]);
        if (choice === "restore") { const L = normalizeLevel(as.data); if (L) { loadLevel(L, levelName); dirty = true; updateTitle(); log("LogPackageRestore", "Restored unsaved changes"); } }
        else { store().autosave = null; State.save(); }
      }
      return true;
    }
    async function switchProject(name) { const ok = await askSave(); if (ok) openProject(name); }
    async function createProject(name, template, opts) {
      opts = opts || {};
      if (!validProjName(name)) return "Project names must start with a letter and use only letters, numbers and _ (20 characters max).";
      if ((peekFolder(ROOT) || {})[name]) return "A project named " + name + " already exists.";
      const t = TEMPLATES[template] ? template : "blank";
      project = { name, template: t, meta: { template: t, starterContent: opts.starter !== false, targetPlatform: opts.platform || "Desktop", qualityPreset: opts.preset || "Maximum", projectType: opts.ptype || "Blueprint", raytracing: !!opts.rt, defaultMap: TEMPLATES[t].level } };
      ensureFolder(projPath());
      const L = templateLevel(t);
      level = L; levelName = L.name;
      writeJson(projPath(), L.name + ".umap", { format: "UnrealWeb.umap", engine: UE_VERSION, project: name, saved: new Date().toISOString(), level: L });
      writeUproject(); vfsChanged();
      if (opts.preset === "Scalable" || opts.platform === "Mobile") { prefs.quality = "medium"; if (W) W.setQuality("medium"); savePrefs(); }
      log("LogGameProjectGeneration", "Created new project " + name + " from template TP_" + TEMPLATES[t].label.replace(/\s/g, "") + "BP");
      notify("Project created", name + " (" + TEMPLATES[t].label + ") is in Documents › Unreal Projects.");
      await openProject(name);
      return null;
    }

    // =================================================================
    //  Packaging + standalone game
    // =================================================================
    let packaging = false;
    async function packageProject(launch) {
      if (!project || !level || packaging) return null;
      if (runtime) stopPlay();
      if (dirty || !levelName) { const p = await saveLevel(); if (!p) return null; }
      packaging = true;
      const t = toast("Packaging project for Windows...", { progress: true, sub: "Starting UnrealBuildTool", actions: [{ t: "Show Output Log", f: () => openDrawer("log") }] });
      const steps = [
        ["UATHelper: Packaging (Windows): Running AutomationTool...", "Running AutomationTool"],
        ["UATHelper: Packaging (Windows): ********** BUILD COMMAND STARTED **********", "Building " + project.name + "Editor"],
        ["UATHelper: Packaging (Windows): ********** COOK COMMAND STARTED **********", "Cooking content"],
        ["UATHelper: Packaging (Windows): LogCook: Display: Cooked packages " + (level.actors.length * 3 + 41) + " Packages Remain 0", "Cooking content"],
        ["UATHelper: Packaging (Windows): ********** STAGE COMMAND STARTED **********", "Staging"],
        ["UATHelper: Packaging (Windows): Creating pak using " + project.name + "-Windows.pak", "Creating .pak"],
        ["UATHelper: Packaging (Windows): ********** ARCHIVE COMMAND STARTED **********", "Archiving"],
        ["UATHelper: Packaging (Windows): BUILD SUCCESSFUL", "Done"],
      ];
      for (let i = 0; i < steps.length; i++) {
        await new Promise((r) => later(r, 260 + Math.random() * 220));
        if (closed) { packaging = false; return null; }
        log("UATHelper", steps[i][0].replace(/^UATHelper: /, "")); t.set((i + 1) / steps.length, steps[i][1]);
      }
      const payload = { format: "UnrealWeb.Game", engine: UE_VERSION, project: project.name, template: project.template, level: clone(level), built: new Date().toISOString() };
      const name = project.name + ".exe", path = projPath().concat("Windows");
      writeJson(path, name, payload, { kind: "app", mime: "application/x-msdownload", unrealGame: true });
      vfsChanged(); packaging = false;
      t.done("Packaging complete!", "ok", "Windows › " + name);
      log("LogEditor", "Packaged " + project.name + " to Documents/Unreal Projects/" + project.name + "/Windows/" + name);
      notify("Packaging complete", name + " was saved to Documents › Unreal Projects › " + project.name + " › Windows.", () => openGame(payload));
      if (launch !== false) openGame(payload);
      return path.concat(name);
    }
    function standalone() { if (!project || !level) return; if (runtime) stopPlay(); log("LogPlayLevel", "Launching standalone game"); openGame({ project: project.name, template: project.template, level: clone(level) }); }

    // =================================================================
    //  Project Browser
    // =================================================================
    const pb = { cat: "games", tpl: "third", sel: null, name: "", ptype: "Blueprint", platform: "Desktop", preset: "Maximum", starter: true, rt: false };
    const PB_CATS = [["recent", "Recent Projects"], ["games", "Games"], ["film", "Film / Video & Live Events"], ["arch", "Architecture"], ["auto", "Automotive Product Design & Manufacturing"], ["sim", "Simulation"]];
    function tplThumb(k) { const t = thumbsCache.templates && thumbsCache.templates[k]; return t ? `<img src="${t}" alt="" draggable="false">` : `<div class="ue-tph ue-tph-${k}">${ic(k === "blank" ? "map" : k === "first" ? "fire" : k === "topdown" ? "grid" : "character", 40, 'stroke-width="1.2"')}</div>`; }
    function showBrowser(cat) {
      if (runtime) stopPlay();
      project = null; level = null; levelName = null; dirty = false;
      if (W) { W.setLevel(emptyLevel("Untitled")); select(null, { quiet: true }); }
      closeDrawer(true);
      edEl.hidden = true; pbEl.hidden = false;
      const projects = listProjects();
      pb.cat = cat || (projects.length ? "recent" : "games");
      pb.name = uniqueProjName("MyProject");
      if (projects.length && !pb.sel) pb.sel = projects[0].name;
      renderBrowser(); updateTitle();
      if (!thumbsCache.templates) later(renderTemplateThumbs, 120);
    }
    function showEditor() { pbEl.hidden = true; edEl.hidden = false; layoutCheck(); later(() => { if (W) { W.resize(true); invalidate(); } }, 20); }
    function renderTemplateThumbs() {
      if (!W || closed || thumbsCache.templates) return;
      const out = {}; const C = W.camera; const keepFov = C.fov;
      Object.keys(TEMPLATES).forEach((k) => {
        try {
          const L = templateLevel(k); W.setLevel(L); W.regenEnvNow();
          let man = null; const ps = L.actors.find((a) => a.type === "PlayerStart");
          if (ps && k !== "blank") { man = makeMannequin(T); man.position.set(ps.pos[0], ps.pos[1] - 0.92, ps.pos[2]); man.rotation.y = ps.rot[1] * DEG + Math.PI / 2 + Math.PI; W.scene.add(man); }
          const target = ps && k !== "blank" ? new T.Vector3(ps.pos[0], 0.9, ps.pos[2]) : new T.Vector3(0, 0, 0);
          const yaw = k === "topdown" ? 0.2 : 0.6, pitch = k === "topdown" ? -0.85 : k === "first" ? -0.18 : -0.32, d = k === "topdown" ? 16 : k === "first" ? 5 : k === "third" ? 6.5 : 18;
          C.fov = 55; C.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, target.y - Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d); C.rotation.set(pitch, yaw, 0, "YXZ"); C.updateMatrixWorld();
          W.focus.copy(target);
          const keepO = W.overlayOn; W.overlayOn = false; W.setGameView(true);
          const url = W.capture(400, 250); W.setGameView(false); W.overlayOn = keepO;
          if (man) { W.scene.remove(man); man.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
          if (url) out[k] = url;
        } catch (e) { console.warn("[Unreal] thumb", e); }
      });
      C.fov = keepFov; C.updateProjectionMatrix();
      W.setLevel(level || emptyLevel("Untitled")); W.resize(true);
      if (project && cam.pos) applyCam();
      thumbsCache.templates = out;
      if (!pbEl.hidden) renderBrowser();
    }
    function renderBrowser() {
      const projects = listProjects();
      const cat = pb.cat;
      const catImg = { recent: projects[0] && projects[0].meta.thumbnail ? `<img src="${projects[0].meta.thumbnail}" alt="">` : tplThumb("blank"), games: tplThumb("third"), film: tplThumb("blank"), arch: tplThumb("topdown"), auto: tplThumb("first"), sim: tplThumb("blank") };
      const tpls = cat === "games" ? Object.keys(TEMPLATES) : ["blank"];
      let grid = "", side = "", foot = "";
      if (cat === "recent") {
        grid = projects.length ? projects.map((p) => `<button class="ue-pbt${pb.sel === p.name ? " ue-on" : ""}" data-proj="${esc(p.name)}"><div class="ue-pbt-th">${p.meta.thumbnail ? `<img src="${p.meta.thumbnail}" alt="" draggable="false">` : tplThumb(p.meta.template || "blank")}</div><div class="ue-pbt-n">${esc(p.name)}</div><div class="ue-pbt-s">${esc(UE_VERSION.slice(0, 3))}</div></button>`).join("") : `<div class="ue-pb-empty">${ic("folder", 40, 'stroke-width="1.2"')}<b>No recent projects</b><span>Pick a template under Games to create one.</span></div>`;
        const sp = projects.find((p) => p.name === pb.sel) || projects[0];
        if (sp) { pb.sel = sp.name; side = `<div class="ue-pbd-th">${sp.meta.thumbnail ? `<img src="${sp.meta.thumbnail}" alt="">` : tplThumb(sp.meta.template || "blank")}</div><h3>${esc(sp.name)}</h3><p>${esc((TEMPLATES[sp.meta.template] || TEMPLATES.blank).label)} project · Unreal Engine ${esc(UE_VERSION.slice(0, 3))}</p><p class="ue-dim">Last opened ${esc(new Date(sp.ts || Date.now()).toLocaleString())}</p><p class="ue-dim">Documents › Unreal Projects › ${esc(sp.name)}</p>`; }
        foot = `<label class="ue-pbf"><span>Project Location</span><input type="text" value="Documents\\Unreal Projects" disabled></label><span class="ue-grow"></span><button class="ue-btn ue-btn-p ue-pb-open"${sp ? "" : " disabled"}>Open</button><button class="ue-btn ue-pb-cancel">Cancel</button>`;
      } else {
        if (tpls.indexOf(pb.tpl) < 0) pb.tpl = tpls[0];
        grid = tpls.map((k) => `<button class="ue-pbt${pb.tpl === k ? " ue-on" : ""}" data-tpl="${k}"><div class="ue-pbt-th">${tplThumb(k)}</div><div class="ue-pbt-n">${esc(TEMPLATES[k].label)}</div></button>`).join("");
        const t = TEMPLATES[pb.tpl];
        const seg = (k, opts) => `<div class="ue-seg ue-seg-pb">${opts.map((o) => `<button class="ue-segb${pb[k] === o ? " ue-on" : ""}" data-pbk="${k}" data-pbv="${o}">${o}</button>`).join("")}</div>`;
        side = `<div class="ue-pbd-th">${tplThumb(pb.tpl)}</div><h3>${esc(t.label)}</h3><p>${esc(t.desc)}</p>
          <div class="ue-pbd-h">Project Defaults</div>
          <div class="ue-pbd-row"><span>Project type</span>${seg("ptype", ["Blueprint", "C++"])}</div>
          <div class="ue-pbd-row"><span>Target Platform</span>${seg("platform", ["Desktop", "Mobile"])}</div>
          <div class="ue-pbd-row"><span>Quality Preset</span>${seg("preset", ["Maximum", "Scalable"])}</div>
          <label class="ue-pbd-row ue-pbd-chk"><span>Starter Content</span><input type="checkbox" class="ue-pb-starter"${pb.starter ? " checked" : ""}></label>
          <label class="ue-pbd-row ue-pbd-chk"><span>Raytracing</span><input type="checkbox" class="ue-pb-rt"${pb.rt ? " checked" : ""}></label>`;
        foot = `<label class="ue-pbf"><span>Project Location</span><input type="text" value="Documents\\Unreal Projects" disabled></label><label class="ue-pbf ue-pbf-n"><span>Project Name</span><input type="text" class="ue-pb-name" value="${esc(pb.name)}" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false"></label><span class="ue-pb-err"></span><span class="ue-grow"></span><button class="ue-btn ue-btn-p ue-pb-create">Create</button><button class="ue-btn ue-pb-cancel">Cancel</button>`;
      }
      pbEl.innerHTML = `<div class="ue-pb-top">${logoSvg(24)}<span>Unreal Project Browser</span></div>
        <div class="ue-pb-body"><nav class="ue-pb-nav">${PB_CATS.map((c) => `<button class="ue-pbc${c[0] === cat ? " ue-on" : ""}" data-cat="${c[0]}"><div class="ue-pbc-img">${catImg[c[0]]}</div><span>${esc(c[1])}</span></button>`).join("")}</nav>
          <div class="ue-pb-center"><div class="ue-pb-gridh">${cat === "recent" ? "Recent Projects" : esc((PB_CATS.find((c) => c[0] === cat) || [0, ""])[1])}${cat !== "recent" && cat !== "games" ? '<span class="ue-dim"> — more templates arrive in a later update</span>' : ""}</div><div class="ue-pb-grid">${grid}</div></div>
          <aside class="ue-pb-side">${side}</aside></div>
        <div class="ue-pb-foot">${foot}</div>`;
      $$(".ue-pbc", pbEl).forEach((b) => b.onclick = () => { pb.cat = b.dataset.cat; renderBrowser(); });
      $$("[data-tpl]", pbEl).forEach((b) => { b.onclick = () => { pb.tpl = b.dataset.tpl; renderBrowser(); }; b.ondblclick = () => doCreate(); });
      $$("[data-proj]", pbEl).forEach((b) => { b.onclick = () => { if (coarse && pb.sel === b.dataset.proj) { openProject(pb.sel); return; } pb.sel = b.dataset.proj; renderBrowser(); }; b.ondblclick = () => openProject(b.dataset.proj); });
      $$("[data-pbk]", pbEl).forEach((b) => b.onclick = () => { pb[b.dataset.pbk] = b.dataset.pbv; renderBrowser(); });
      const st = $(".ue-pb-starter", pbEl); if (st) st.onchange = () => { pb.starter = st.checked; };
      const rt = $(".ue-pb-rt", pbEl); if (rt) rt.onchange = () => { pb.rt = rt.checked; };
      const nm = $(".ue-pb-name", pbEl); if (nm) { nm.oninput = () => { pb.name = nm.value; const er = $(".ue-pb-err", pbEl); er.textContent = nm.value && !validProjName(nm.value) ? "Letters, numbers and _ only; start with a letter." : (peekFolder(ROOT) || {})[nm.value] ? "That project already exists." : ""; }; nm.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); doCreate(); } }; }
      const cr = $(".ue-pb-create", pbEl); if (cr) cr.onclick = doCreate;
      const op = $(".ue-pb-open", pbEl); if (op) op.onclick = () => { if (pb.sel) openProject(pb.sel); };
      $(".ue-pb-cancel", pbEl).onclick = () => ref.close();
    }
    let creating = false;
    async function doCreate() {
      if (creating) return;
      const name = (pb.name || "").trim(); const er = $(".ue-pb-err", pbEl);
      creating = true;
      const err = await createProject(name, pb.tpl, { starter: pb.starter, platform: pb.platform, preset: pb.preset, ptype: pb.ptype, rt: pb.rt });
      creating = false;
      if (err && er) { er.textContent = err; return err; }
      return null;
    }

    // =================================================================
    //  Layout: drawers on narrow screens, splitters on wide ones
    // =================================================================
    const isNarrow = () => rootEl.clientWidth > 0 && rootEl.clientWidth < 1000;
    function layoutCheck() {
      const w = rootEl.clientWidth; if (!w) return;
      fitCheck();
      const n = w < 1000; rootEl.classList.toggle("ue-narrow", n); rootEl.classList.toggle("ue-xnarrow", w < 720);
      if (!n) rootEl.classList.remove("ue-rp-open");
      $(".ue-scrim").hidden = !(n && (rootEl.classList.contains("ue-rp-open") || (!leftEl.hidden && w < 720)));
      rootEl.style.setProperty("--ue-rw", clamp(prefs.rightW, 240, Math.max(260, w * 0.45)) + "px");
      rootEl.style.setProperty("--ue-oh", Math.round(clamp(prefs.outH, 0.15, 0.85) * 100) + "%");
    }
    // Keep the status bar clear of a floating taskbar that overlaps a maximized window (iPad).
    let safeB = -1;
    function fitCheck() {
      if (closed || !win.isConnected || win.style.display === "none") return;
      let bb = 0;
      if (win.classList.contains("maximized")) {
        const t = document.querySelector(".taskbar");
        if (t && t.offsetHeight && getComputedStyle(t).display !== "none") { const tr = t.getBoundingClientRect(), wr = rootEl.getBoundingClientRect(); if (tr.top > wr.top + 100) bb = clamp(Math.round(wr.bottom - tr.top), 0, 120); }
      }
      if (bb !== safeB) { safeB = bb; rootEl.style.setProperty("--ue-safe-b", bb + "px"); if (W) { W.resize(); invalidate(); } }
    }
    function showPanels(which) {
      if (isNarrow()) { rootEl.classList.add("ue-rp-open"); layoutCheck(); }
      
    }
    $(".ue-panels").onclick = () => { rootEl.classList.toggle("ue-rp-open"); layoutCheck(); };
    $(".ue-scrim").onclick = () => { rootEl.classList.remove("ue-rp-open"); if (rootEl.clientWidth < 720 && !leftEl.hidden) togglePlace(false); layoutCheck(); };
    body.addEventListener("click", (e) => { if (e.target.closest(".ue-drawer-close")) { rootEl.classList.remove("ue-rp-open"); layoutCheck(); } });
    function resetLayout() { prefs.rightW = 330; prefs.outH = 0.42; prefs.placeOpen = false; leftEl.hidden = true; savePrefs(); layoutCheck(); later(() => { W && W.resize(true); invalidate(); }, 20); }
    function splitter(elx, onMove) {
      elx.addEventListener("pointerdown", (e) => {
        e.preventDefault(); try { elx.setPointerCapture(e.pointerId); } catch (er) {}
        const mv = (ev) => { onMove(ev); layoutCheck(); if (W) { W.resize(); invalidate(); } };
        const up = () => { elx.removeEventListener("pointermove", mv); elx.removeEventListener("pointerup", up); elx.removeEventListener("pointercancel", up); savePrefs(); };
        elx.addEventListener("pointermove", mv); elx.addEventListener("pointerup", up); elx.addEventListener("pointercancel", up);
      });
    }
    splitter($(".ue-rsplit"), (ev) => { const r = $(".ue-main").getBoundingClientRect(); prefs.rightW = clamp(r.right - ev.clientX, 240, r.width * 0.5); });
    splitter($(".ue-hsplit"), (ev) => { const r = $(".ue-right").getBoundingClientRect(); prefs.outH = clamp((ev.clientY - r.top) / r.height, 0.15, 0.85); });
    [rootEl, body, $(".ue-main"), edEl].forEach((x) => x.addEventListener("scroll", () => { if (x.scrollLeft || x.scrollTop) { x.scrollLeft = 0; x.scrollTop = 0; } }));
    const ro = new ResizeObserver(() => { layoutCheck(); if (W) { W.resize(); invalidate(); } });
    ro.observe(rootEl); ro.observe(vpEl);
    let fitTimer = 0;
    const onResize = () => {
      later(layoutCheck, 200);
      clearTimeout(fitTimer);
      fitTimer = later(() => {
        if (!win.isConnected || win.style.display === "none" || win.classList.contains("maximized")) return;
        const r = win.getBoundingClientRect(), avail = innerHeight - taskbarHeight();
        if (r.width > innerWidth || r.height > avail) { if (coarse) maximize(); else Object.assign(win.style, { width: Math.min(r.width, innerWidth - 16) + "px", height: Math.min(r.height, avail - 16) + "px", left: "8px", top: "0px" }); }
      }, 140);
    };
    window.addEventListener("resize", onResize);

    // =================================================================
    //  Keyboard
    // =================================================================
    function isActive() { return !closed && win.isConnected && win.style.display !== "none" && topWin() === win; }
    const typingIn = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const onKeyDown = (e) => {
      if (!isActive() || !W) return;
      if (e.key === "Escape" && menuEl) { e.preventDefault(); closeMenu(); return; }
      if (modalEl) return;
      if (typingIn(e.target)) return;
      if (!project || edEl.hidden) return;
      const k = e.key, code = e.code, ctrl = e.ctrlKey || e.metaKey, lk = (k || "").toLowerCase();
      if (runtime && runtime.possessed && !ctrl && !e.altKey && runtime.key(e, true)) { e.preventDefault(); invalidate(); return; }
      if (ctrl && code === "Space") { e.preventDefault(); openDrawer("cb"); return; }
      if (ctrl) {
        if (lk === "s") { e.preventDefault(); if (e.altKey) saveLevelAs(); else saveLevel(); }
        else if (lk === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
        else if (lk === "y") { e.preventDefault(); redo(); }
        else if (lk === "d") { e.preventDefault(); if (selId) dupActor(selId); }
        else if (lk === "c") { if (selId) { e.preventDefault(); copySel(); } }
        else if (lk === "x") { if (selId) { e.preventDefault(); copySel(); deleteActor(selId); } }
        else if (lk === "v") { if (clip) { e.preventDefault(); paste(); } }
        else if (lk === "n") { e.preventDefault(); newLevelDialog(); }
        else if (lk === "o") { e.preventDefault(); openLevelDialog(); }
        return;
      }
      if (e.altKey) { if (lk === "p") { e.preventDefault(); if (runtime) stopPlay(); else play("pie"); } else if (lk === "s") { e.preventDefault(); if (runtime) stopPlay(); else play("simulate"); } return; }
      if (k === "Escape") { e.preventDefault(); if (runtime) stopPlay(); else if (orbitAnim) { cancelAnimationFrame(orbitAnim); orbitAnim = 0; } else if (!drawerEl.hidden) closeDrawer(); else select(null); return; }
      if (k === "F8") { e.preventDefault(); eject(); return; }
      if (k === "Pause") { e.preventDefault(); togglePause(); return; }
      if (k === "`") { e.preventDefault(); cmdIn.focus(); return; }
      if (/^(KeyW|KeyA|KeyS|KeyD|KeyQ|KeyE|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|ShiftLeft|ShiftRight)$/.test(code)) {
        flyKeys[code] = true;
        if (rmb || /^Arrow/.test(code)) { e.preventDefault(); invalidate(); return; }
      }
      if (rmb) return;
      if (lk === "q") setTool("select"); else if (lk === "w") setTool("translate"); else if (lk === "e") setTool("rotate"); else if (lk === "r") setTool("scale");
      else if (lk === "f") { e.preventDefault(); focusSel(); }
      else if (lk === "g") toggleGameView();
      else if (lk === "h" && selId) toggleHidden(selId);
      else if (k === "F2" && selId) { e.preventDefault(); renameActor(selId); }
      else if (k === "End" && selId) { e.preventDefault(); snapToFloor(selId); }
      else if ((k === "Delete" || k === "Backspace") && selId) { e.preventDefault(); deleteActor(selId); }
    };
    const onKeyUp = (e) => { flyKeys[e.code] = false; if (runtime) runtime.key(e, false); };
    const onBlur = () => { Object.keys(flyKeys).forEach((x) => { flyKeys[x] = false; }); rmb = false; rootEl.classList.remove("ue-flying"); if (runtime) runtime.clearKeys(); };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    // =================================================================
    //  Boot: Three.js + addons → world → Project Browser (or a requested project)
    // =================================================================
    let readyResolve; const ready = new Promise((r) => { readyResolve = r; });
    (async () => {
      const bar = $(".ue-splash-bar i"), stx = $(".ue-splash-s");
      const setP = (p, s) => { bar.style.width = p + "%"; if (s) stx.textContent = s; };
      setP(12, "Loading Three.js...");
      T = await waitThree(15000); if (closed) return;
      if (!T) { setP(100, "The 3D engine (Three.js) couldn't load. Check your connection, then reopen Unreal Editor."); $(".ue-splash").classList.add("ue-splash-err"); readyResolve(false); return; }
      setP(38, "Loading engine modules...");
      AD = await loadAddons(); if (closed) return;
      loadPhysics();
      setP(72, "Initializing RHI (WebGL2)...");
      await new Promise((r) => setTimeout(r, 30)); if (closed) return;
      tv = new T.Vector3(); tv2 = new T.Vector3(); cam.pos = new T.Vector3(14, 9, 14);
      try { W = createWorld(T, AD, hostEl, { editor: true, quality: prefs.quality }); }
      catch (e) { console.error(e); setP(100, "Couldn't start the renderer (WebGL2 is required)."); $(".ue-splash").classList.add("ue-splash-err"); readyResolve(false); return; }
      W.invalidate = invalidate;
      Object.keys(prefs.show).forEach((k) => { W.show[k] = prefs.show[k]; });
      W.setShow("grid", prefs.show.grid);
      setupGizmo();
      const cv = W.canvas;
      cv.addEventListener("pointerdown", vpDown); cv.addEventListener("pointermove", vpMove); cv.addEventListener("pointerup", vpUp); cv.addEventListener("pointercancel", vpUp);
      cv.addEventListener("wheel", vpWheel, { passive: false }); cv.addEventListener("dblclick", vpDbl); cv.addEventListener("contextmenu", (e) => e.preventDefault());
      cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); log("LogRHI", "GPU device lost — waiting for it to come back", "error"); });
      cv.addEventListener("webglcontextrestored", () => { log("LogRHI", "GPU device restored"); invalidate(); });
      applySnaps(); layoutCheck();
      if (prefs.placeOpen) { leftEl.hidden = false; renderPlace(); }
      setP(100, "Ready");
      log("LogInit", "Unreal Editor initialized (" + (AD.TransformControls ? "gizmos" : "no gizmos") + ", " + (AD.EffectComposer ? "post-processing" : "no post-processing") + ")");
      await new Promise((r) => setTimeout(r, 120)); if (closed) return;
      $(".ue-splash").classList.add("ue-splash-out"); later(() => { const s = $(".ue-splash"); if (s) s.remove(); }, 400);
      if (req.project) { const ok = await openProject(req.project, req.level); if (!ok) showBrowser(); }
      else showBrowser();
      readyResolve(true);
    })();

    // =================================================================
    //  Teardown: stop the render loop, observers, listeners, GPU resources
    // =================================================================
    function cleanup() {
      if (closed) return;
      try { if (dirty) autosave(); } catch (e) {}
      try { lastDebug = api.debug(); } catch (e) {}
      closed = true;
      try { if (runtime) runtime.dispose(); } catch (e) {}
      runtime = null; if (dragUnbind) { dragUnbind(); dragUnbind = null; }
      cancelAnimationFrame(raf); raf = 0; cancelAnimationFrame(camAnim); cancelAnimationFrame(orbitAnim);
      timers.forEach((t) => clearTimeout(t)); timers.clear(); clearTimeout(lpTimer); clearTimeout(fitTimer);
      try { ro.disconnect(); } catch (e) {} try { winObs.disconnect(); } catch (e) {}
      window.removeEventListener("keydown", onKeyDown); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("blur", onBlur); window.removeEventListener("resize", onResize);
      document.removeEventListener("pointerdown", onDocDown, true); document.removeEventListener("visibilitychange", onVis);
      try { if (tc) { tc.detach(); tc.dispose(); } } catch (e) {}
      tc = null;
      try { if (W) W.dispose(); } catch (e) {}
      W = null; undoStack.length = 0; redoStack.length = 0; logLines.length = 0; logView = null;
      if (menuEl) { menuEl.remove(); menuEl = null; }
      if (lastDebug) { lastDebug.closed = true; lastDebug.raf = 0; }
      if (inst === me) inst = null;
    }
    win.addEventListener("wm-cleanup", cleanup);

    // =================================================================
    //  Public handle (used by File Explorer hooks and tests)
    // =================================================================
    const api = {
      win, ready,
      get level() { return level; }, get project() { return project; }, get world() { return W; }, get runtime() { return runtime; }, get selected() { return selId; },
      createProject: (name, tpl, opts) => createProject(name, tpl, opts),
      openProject: (name, lvl) => openProject(name, lvl), openLevel: (n) => openLevel(n),
      showBrowser: (c) => showBrowser(c),
      save: (n) => saveLevel(n), saveAs: saveLevelAs,
      place: (spec, pos) => { const a = place(spec, pos && T ? new T.Vector3(pos[0], pos[1], pos[2]) : null); return a ? a.id : null; },
      select: (id) => select(id), focus: focusSel, setTool, setQuality, setViewMode, setShow,
      setActor: (id, fn) => { const a = actorById(id); if (!a || runtime) return false; edit(() => fn(a), "Edit " + a.name); W.rebuildActor(a); W.updateEnv(); select(selId, { quiet: true }); renderDetails(); renderOutliner(); invalidate(); return true; },
      deleteActor, duplicate: (id) => { const a = dupActor(id || selId); return a ? a.id : null; }, undo, redo,
      play: (k) => play(k || "pie"), stop: stopPlay, pause: togglePause, eject,
      package: (launch) => packageProject(launch), standalone, cmd: runCmd,
      openDrawer, closeDrawer, togglePlace, menu: (k) => (MENUS[k] ? MENUS[k]().filter(Boolean).map((i) => i.label || i.head || "-") : null),
      runtimeStats: () => (runtime ? runtime.stats() : null),
      key: (code, down) => { if (runtime) runtime.key({ code, repeat: false }, down !== false); },
      render: () => { if (W) W.render(); },
      debug: () => ({ closed, raf, frameRequested: !!raf, project: project && project.name, template: project && project.template, level: level && level.name, levelFile: levelName, actors: level ? level.actors.length : 0, selected: selId, tool: prefs.tool, dirty, playing: !!runtime, pieKind, possessed: !!(runtime && runtime.possessed), paused: !!(runtime && runtime.paused), unbuilt, quality: prefs.quality, undo: undoStack.length, redo: redoStack.length, gizmo: !!(tc && tc.object), physics: runtime ? runtime.engine : null, calls: W ? W.renderer.info.render.calls : 0, frames: W ? W.renderer.info.render.frame : 0 }),
      close: () => ref.close(),
    };
    const me = { win, api, focus: () => { try { win.style.display = ""; ref.focus(); } catch (e) {} } };
    inst = me; lastDebug = null;
    return api;
  }

  // =====================================================================
  //  Packaged / standalone game window
  // =====================================================================
  const games = new Set();
  function openGame(payload) {
    ensureCss();
    const L = normalizeLevel(payload && payload.level); if (!L) return null;
    const coarse = coarseQuery();
    const name = String((payload && payload.project) || "Game").replace(/[<>&"]/g, "");
    const avail = innerHeight - taskbarHeight();
    const GW = Math.max(320, Math.min(1024, innerWidth - 24)), GH = Math.max(260, Math.min(640, avail - 24));
    const ref = WM.createWindow({ title: name + " (64-bit Development PCD3D_SM6)", icon: Icon.mini("unreal", "Unreal Engine"), width: GW, height: GH, left: Math.max(0, Math.round((innerWidth - GW) / 2) + 24), top: Math.max(0, Math.round((avail - GH) / 2)), appId: "unreal", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("ue-gamewin"); body.classList.add("ue-host");
    if (coarse || innerWidth < 760) { try { const mx = win.querySelector(".win-controls .max"); if (mx && !win.classList.contains("maximized")) mx.click(); } catch (e) {} }
    body.innerHTML = `<div class="ue-game${coarse ? " ue-touch" : ""}" tabindex="-1"><div class="ue-game-host"></div><div class="ue-game-hud"></div>
      <button class="ue-game-pbtn" aria-label="Pause">${ic("pause", 18)}</button>
      <div class="ue-game-menu" hidden><div class="ue-gm-in"><h2>PAUSED</h2><button class="ue-gm-b ue-gm-res">Resume</button><button class="ue-gm-b ue-gm-quit">Quit Game</button><p>${esc(name)} · Unreal Engine ${UE_VERSION.slice(0, 3)}</p></div></div>
      <div class="ue-game-splash"><div class="ue-gs-in">${logoSvg(84)}<span>POWERED BY</span><b>UNREAL ENGINE</b></div></div></div>`;
    const $ = (s) => body.querySelector(s);
    const rootEl = $(".ue-game"), host = $(".ue-game-host"), hud = $(".ue-game-hud"), menu = $(".ue-game-menu");
    let closed = false, W = null, R = null, raf = 0, last = 0, hidT = 0, paused = false;
    const g = { win, close: () => ref.close(), get runtime() { return R; }, get world() { return W; }, get closed() { return closed; } };
    games.add(g);
    const isActive = () => !closed && win.isConnected && win.style.display !== "none" && topWin() === win;
    const hidden = () => closed || document.hidden || !win.isConnected || win.style.display === "none";
    function setPaused(v) { paused = !!v; if (R) { R.paused = paused; R.clearKeys(); } menu.hidden = !paused; }
    $(".ue-gm-res").onclick = () => setPaused(false);
    $(".ue-gm-quit").onclick = () => ref.close();
    $(".ue-game-pbtn").onclick = () => setPaused(!paused);
    function loop(t) {
      raf = 0; if (closed || !W) return;
      if (hidden()) { last = 0; hidT = setTimeout(() => { if (!closed) raf = requestAnimationFrame(loop); }, 400); return; }
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60; last = t;
      if (R) R.step(dt);
      W.render();
      raf = requestAnimationFrame(loop);
    }
    const onKey = (e) => {
      if (!isActive() || !R) return;
      if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); setPaused(!paused); return; }
      if (paused) return;
      if (R.key(e, e.type === "keydown")) e.preventDefault();
    };
    const onBlur = () => { if (R) R.clearKeys(); };
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey); window.addEventListener("blur", onBlur);
    const gFit = () => { let bb = 0; if (win.classList.contains("maximized")) { const t = document.querySelector(".taskbar"); if (t && t.offsetHeight) { const tr = t.getBoundingClientRect(), wr = rootEl.getBoundingClientRect(); if (tr.top > wr.top + 100) bb = clamp(Math.round(wr.bottom - tr.top), 0, 120); } } rootEl.style.setProperty("--ue-safe-b", bb + "px"); };
    const ro = new ResizeObserver(() => { gFit(); if (W) W.resize(); }); ro.observe(host); setTimeout(gFit, 300);
    (async () => {
      const T = await waitThree(15000); const AD = T ? await loadAddons() : null; const C = T ? await loadPhysics() : null;
      if (closed) return;
      if (!T) { $(".ue-gs-in span").textContent = "The 3D engine couldn't load."; return; }
      const pq = (store().prefs && store().prefs.quality) || (coarse ? "high" : "epic");
      try { W = createWorld(T, AD, host, { editor: false, quality: pq }); } catch (e) { $(".ue-gs-in span").textContent = "WebGL2 is required."; return; }
      W.invalidate = () => {};
      W.setLevel(L); W.regenEnvNow(); W.setGameView(true);
      W.canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
      R = createRuntime(W, L, C, { pawn: true, hud, coarse, isActive, log: () => {} });
      R.begin(); W.render();
      setTimeout(() => { if (closed) return; const s = $(".ue-game-splash"); if (s) { s.classList.add("ue-out"); setTimeout(() => s.remove(), 500); } }, 1100);
      raf = requestAnimationFrame(loop);
      try { rootEl.focus({ preventScroll: true }); } catch (e) {}
    })();
    function cleanup() {
      if (closed) return; closed = true; games.delete(g);
      cancelAnimationFrame(raf); clearTimeout(hidT);
      window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKey); window.removeEventListener("blur", onBlur);
      try { ro.disconnect(); } catch (e) {}
      try { if (R) R.dispose(); } catch (e) {}
      try { if (W) W.dispose(); } catch (e) {}
      R = null; W = null;
    }
    win.addEventListener("wm-cleanup", cleanup);
    return g;
  }

  // =====================================================================
  //  Registration: app, icon, Store listing (not installed by default), file types
  // =====================================================================
  window.AppRegistry = window.AppRegistry || {};
  AppRegistry.unreal = function () { return open(); };
  function findProjectOf(node) {
    const kids = peekFolder(ROOT) || {};
    for (const p of Object.keys(kids)) { const f = kids[p]; if (f && f.type === "folder" && f.children) { for (const n of Object.keys(f.children)) if (f.children[n] === node) return { project: p, file: n }; } }
    return null;
  }
  function hookVfs() {
    if (!window.VFS || VFS.__ueHook || typeof VFS.openNode !== "function") return;
    const orig = VFS.openNode; VFS.__ueHook = true;
    VFS.openNode = function (name, node) {
      try {
        if (node && node.type === "file") {
          if (node.unrealGame) { nodeText(node).then((t) => { try { openGame(JSON.parse(t)); } catch (e) {} }); return; }
          if (/\.uproject$/i.test(name || "")) { const f = findProjectOf(node); open({ project: f ? f.project : String(name).replace(/\.uproject$/i, "") }); return; }
          if (/\.umap$/i.test(name || "")) { const f = findProjectOf(node); if (f) { open({ project: f.project, level: f.file.replace(/\.umap$/i, "") }); return; } }
        }
      } catch (e) {}
      return orig.apply(this, arguments);
    };
  }
  function register() {
    try {
      if (window.Icon && Icon.register) Icon.register("unreal", `<img src="assets/unreal.svg" alt="" draggable="false" style="width:100%;height:100%;object-fit:contain">`);
      if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === "unreal")) Catalog.storeApps.push({ id: "unreal", name: "Unreal Engine", cat: "Productivity", price: 0, builtin: "unreal", desc: "Build 3D worlds in Unreal Editor 5: start from the Blank, Third Person, First Person or Top Down template, place and transform actors with gizmos, light the level, simulate physics and Play In Editor. Levels save to Documents › Unreal Projects, and Package Project runs your game in its own window." });
      hookVfs();
    } catch (e) {}
  }
  register();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", register);
  window.addEventListener("load", hookVfs);

  window.UnrealEditor = {
    open: (req) => open(req),
    get api() { return inst ? inst.api : null; },
    debug: () => (inst ? inst.api.debug() : lastDebug),
    openGame, games: () => Array.from(games),
    templates: () => Object.keys(TEMPLATES), templateLevel, normalizeLevel,
    folders: { root: ROOT.slice() },
  };
})();
