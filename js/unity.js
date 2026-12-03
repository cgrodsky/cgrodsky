/* Unity — a working mini Unity editor for the Windows 12 simulation, built on the page's Three.js (r160).
   - Unity Hub start screen: new project from templates ("3D Core", "3D Sample"), recent projects.
   - Editor in Unity's default layout: toolbar (Hand / Move / Rotate / Scale, Pivot / Global, Play / Pause / Step),
     Hierarchy, Scene + Game views, Inspector, Project (Assets: Materials, Prefabs, Scenes, Scripts) and Console.
   - Scene view: real WebGL rendering, grid, procedural skybox, orbit / pan / zoom (mouse and touch), tap to select
     with an orange outline, TransformControls gizmos with snapping, focus (F), axis view gizmo.
   - Inspector: Transform with drag-to-scrub fields, Mesh Renderer + material (colour / metallic / smoothness),
     Light, Camera, Rigidbody, colliders and built-in "scripts" (Rotator, Bobber, Player Controller, Follow Camera,
     Collectible).
   - Play mode: Game view renders from the Main Camera, fixed-step physics (gravity, box / sphere collisions,
     bounce, friction, stacking, pushing), scripts, Pause / Step, and the scene is restored exactly on Stop.
   - Save (Ctrl/Cmd+S) writes JSON ".unity" scenes to Documents › Unity Projects › <project> (VFS);
     File › Build And Run opens the game in its own window.
   Touch-first (iPad): one-finger orbit, two-finger pan / pinch, long-press menus, on-screen game controls,
   panels turn into a tabbed bottom dock on narrow screens; pixel ratio capped at 2; rendering is on-demand in
   edit mode and stops while the window is hidden; everything is torn down on close.
   Styles: css/unity.css (every class prefixed uty-). Icon: assets/unity.svg / assets/unity.png. */
(function () {
  "use strict";
  if (window.UnityEditor) return;

  const VERSION = "6000.0.32f1";
  const EDITOR_NAME = "Unity 6 (" + VERSION + ")";
  const PROJ_ROOT = ["Documents", "Unity Projects"];

  // =====================================================================
  //  Utilities
  // =====================================================================
  const S = () => State.data;
  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const DEG = Math.PI / 180;
  const r4 = (v) => { v = Math.round(v * 10000) / 10000; return Object.is(v, -0) ? 0 : v; };
  const fmt = (v) => { if (!isFinite(v)) return "0"; let s = String(Math.round(v * 1000) / 1000); if (s === "-0") s = "0"; return s; };
  const numOr = (v, d) => { v = +v; return isFinite(v) ? v : d; };
  const vec3 = (v, d) => (Array.isArray(v) && v.length === 3 ? v.map((x, i) => numOr(x, d[i])) : d.slice());
  const isColor = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
  const safeName = (s) => String(s || "").replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 48);
  const coarse = () => !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
  const touchCapable = () => coarse() || (navigator.maxTouchPoints || 0) > 0;
  function ago(ts) {
    const d = Math.max(0, Date.now() - (ts || 0)) / 1000;
    if (d < 60) return "a few seconds ago"; if (d < 3600) return Math.floor(d / 60) + " minute" + (d < 120 ? "" : "s") + " ago";
    if (d < 86400) return Math.floor(d / 3600) + " hour" + (d < 7200 ? "" : "s") + " ago";
    return Math.floor(d / 86400) + " day" + (d < 172800 ? "" : "s") + " ago";
  }
  function store() { const d = S(); d.appData = d.appData || {}; let s = d.appData.unity; if (!s || typeof s !== "object") s = d.appData.unity = {}; if (!Array.isArray(s.recent)) s.recent = []; return s; }
  function saveState() { try { State.save(); } catch (e) {} }

  // =====================================================================
  //  Icons (SVG only)
  // =====================================================================
  const IC = {
    hand: '<path d="M5.2 8.6V3.4a.9.9 0 0 1 1.8 0v4.4M7 7.6V2.4a.9.9 0 0 1 1.8 0v5.2M8.8 7.6V3a.9.9 0 0 1 1.8 0v5M10.6 8V4.6a.9.9 0 0 1 1.8 0v5.2c0 2.9-1.8 4.9-4.4 4.9H7.4c-1.6 0-2.6-.8-3.5-2.1L2 9.6a.95.95 0 0 1 1.5-1.1l1.7 1.9"/>',
    move: '<path d="M8 1.5v13M1.5 8h13"/><path d="M6.2 3.3L8 1.5l1.8 1.8M6.2 12.7L8 14.5l1.8-1.8M3.3 6.2L1.5 8l1.8 1.8M12.7 6.2L14.5 8l-1.8 1.8"/>',
    rotate: '<path d="M13.2 8.6A5.3 5.3 0 1 1 11.6 4"/><path d="M12.2 1.6v2.9H9.3"/>',
    scale: '<rect x="1.8" y="7.2" width="7" height="7" rx=".6"/><path d="M6.6 9.4l7.2-7.2M9.6 2.2h4.2v4.2"/>',
    play: '<path d="M4.5 2.6l9 5.4-9 5.4z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="3.6" y="3" width="3" height="10" rx=".5" fill="currentColor" stroke="none"/><rect x="9.4" y="3" width="3" height="10" rx=".5" fill="currentColor" stroke="none"/>',
    step: '<path d="M3 2.8l7.4 5.2L3 13.2z" fill="currentColor" stroke="none"/><rect x="11" y="2.8" width="2.2" height="10.4" rx=".4" fill="currentColor" stroke="none"/>',
    pivot: '<circle cx="8" cy="8" r="2.3" fill="currentColor" stroke="none"/><path d="M8 1.5v3.2M8 11.3v3.2M1.5 8h3.2M11.3 8h3.2"/>',
    center: '<rect x="5.6" y="5.6" width="4.8" height="4.8" rx=".4" fill="currentColor" stroke="none"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/>',
    global: '<circle cx="8" cy="8" r="6.2"/><path d="M1.8 8h12.4M8 1.8c-2.4 2.2-2.4 10.2 0 12.4M8 1.8c2.4 2.2 2.4 10.2 0 12.4"/>',
    local: '<path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2"/>',
    cube: '<path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2"/>',
    prefab: '<path d="M8 1.6l5.8 3.2v6.4L8 14.4l-5.8-3.2V4.8z" fill="#4c9be8" stroke="#2a6db3"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2" stroke="#d9ecff"/>',
    camera: '<rect x="1.4" y="4.6" width="9" height="7" rx="1"/><path d="M10.4 7.2l4.2-2.2v6.4l-4.2-2.2"/>',
    sun: '<circle cx="8" cy="8" r="2.8"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3"/>',
    bulb: '<path d="M5.4 10.4a4.1 4.1 0 1 1 5.2 0V12H5.4z"/><path d="M6 14.2h4"/>',
    spot: '<path d="M5.8 1.8h4.4l1 3H4.8z"/><path d="M4.8 4.8L2.4 14h11.2l-2.4-9.2"/>',
    folder: '<path d="M1.6 4a1 1 0 0 1 1-1h3.6l1.5 1.6h5.7a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1z" fill="currentColor" stroke="none"/>',
    folderO: '<path d="M1.6 4a1 1 0 0 1 1-1h3.6l1.5 1.6h5.7a1 1 0 0 1 1 1V6"/><path d="M1.6 12.6V6.4h12.8l-1.4 6.2z" fill="currentColor" stroke="none"/>',
    script: '<path d="M3.4 1.6h6l3.2 3.2v9.6H3.4z"/><path d="M9.4 1.6v3.2h3.2"/>',
    scene: '<path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z" fill="currentColor" stroke="none"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2" stroke="#2a2a2a" stroke-width="1.3"/>',
    material: '<circle cx="8" cy="8" r="6"/><path d="M4 6.2a4.4 4.4 0 0 1 3.4-2.6"/>',
    plus: '<path d="M8 2.5v11M2.5 8h11"/>',
    search: '<circle cx="7" cy="7" r="4.3"/><path d="M10.2 10.2l4 4"/>',
    more: '<circle cx="8" cy="3.4" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/><circle cx="8" cy="12.6" r="1.2" fill="currentColor" stroke="none"/>',
    chevR: '<path d="M6 3.6l4.4 4.4L6 12.4" fill="currentColor" stroke="none"/>',
    chevD: '<path d="M3.6 6l4.4 4.4L12.4 6" fill="currentColor" stroke="none"/>',
    down: '<path d="M4 6.2l4 4 4-4"/>',
    lock: '<rect x="3.4" y="7" width="9.2" height="7" rx="1"/><path d="M5.4 7V5a2.6 2.6 0 0 1 5.2 0v2"/>',
    eye: '<path d="M1.4 8s2.4-4.4 6.6-4.4S14.6 8 14.6 8s-2.4 4.4-6.6 4.4S1.4 8 1.4 8z"/><circle cx="8" cy="8" r="1.9"/>',
    x: '<path d="M4 4l8 8M12 4l-8 8"/>',
    info: '<path d="M2 3.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3.4 3v-3h-.1A1.5 1.5 0 0 1 2 9.5z" fill="#d6d6d6" stroke="none"/><path d="M8 5.2v.1M8 6.8v2.4" stroke="#333" stroke-width="1.5"/>',
    warn: '<path d="M8 1.6l6.8 12H1.2z" fill="#f4c430" stroke="none"/><path d="M8 6v3.6M8 11.2v.1" stroke="#2b2200" stroke-width="1.6"/>',
    error: '<path d="M5.2 1.4h5.6l4 4v5.2l-4 4H5.2l-4-4V5.4z" fill="#e5484d" stroke="none"/><path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8" stroke="#fff" stroke-width="1.6"/>',
    gear: '<circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>',
    trash: '<path d="M2.6 4.4h10.8M6.2 4.4V2.6h3.6v1.8M4 4.4l.8 9.6h6.4l.8-9.6"/>',
    transform: '<path d="M3 13V3M3 13h10"/><path d="M3 13l7-7" stroke-dasharray="1.6 1.4"/><circle cx="3" cy="13" r="1.3" fill="currentColor" stroke="none"/>',
    meshfilter: '<path d="M2 4.4L8 1.8l6 2.6v7.2L8 14.2 2 11.6z"/><path d="M2 4.4l6 2.6 6-2.6M8 7v7.2M5 3.1l6 2.6M11 3.1L5 5.7" stroke-width=".9"/>',
    meshrenderer: '<path d="M2 4.4L8 1.8l6 2.6v7.2L8 14.2 2 11.6z" fill="currentColor" fill-opacity=".25"/><path d="M2 4.4l6 2.6 6-2.6M8 7v7.2"/>',
    rigidbody: '<circle cx="8" cy="6" r="3.6"/><path d="M8 10.8v3.6M6.2 12.8L8 14.6l1.8-1.8"/>',
    collider: '<path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z" stroke="#7ddc6f"/><path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2" stroke="#7ddc6f"/>',
    sphere: '<circle cx="8" cy="8" r="5.8" stroke="#7ddc6f"/><ellipse cx="8" cy="8" rx="5.8" ry="2.2" stroke="#7ddc6f"/>',
    capsule: '<rect x="4.4" y="1.6" width="7.2" height="12.8" rx="3.6" stroke="#7ddc6f"/>',
    cs: '<path d="M3.4 1.6h6l3.2 3.2v9.6H3.4z" fill="#3c6e3c" stroke="#7fbf6a"/><path d="M6.7 8.2a1.6 1.6 0 1 0 0 2.2M8.6 7.6v3.4M10 7.6v3.4M8 8.6h2.6M8 10h2.6" stroke="#e9ffe0" stroke-width=".9"/>',
    hier: '<path d="M2 3h8M4.5 7.2h8M4.5 11.4h8M2 3v8.4h2.5M2 7.2h2.5"/>',
    insp: '<circle cx="8" cy="8" r="6.2"/><path d="M8 7.2v4M8 4.8v.1" stroke-width="1.8"/>',
    proj: '<path d="M1.6 4a1 1 0 0 1 1-1h3.6l1.5 1.6h5.7a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.6a1 1 0 0 1-1-1z"/>',
    cons: '<rect x="1.6" y="2.6" width="12.8" height="10.8" rx="1"/><path d="M4.2 6.2l2 1.8-2 1.8M7.8 10.2h3.6"/>',
    game: '<rect x="1.4" y="4.2" width="13.2" height="8" rx="3"/><path d="M4.4 8.2h2.6M5.7 6.9v2.6"/><circle cx="10.6" cy="7.4" r=".9" fill="currentColor" stroke="none"/><circle cx="12" cy="9.2" r=".9" fill="currentColor" stroke="none"/>',
    grid: '<path d="M1.6 5.6h12.8M1.6 10.4h12.8M5.6 1.6v12.8M10.4 1.6v12.8"/>',
    magnet: '<path d="M3 2.4v5.4a5 5 0 0 0 10 0V2.4h-3v5.4a2 2 0 0 1-4 0V2.4z"/><path d="M3 4.8h3M10 4.8h3"/>',
    gizmo: '<path d="M8 8V2M8 8l5 3M8 8l-5 3"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/>',
    stats: '<path d="M2.5 13.5h11M4.5 11V7.5M8 11V4M11.5 11V8.6"/>',
    star: '<path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>',
    back: '<path d="M10 3L5 8l5 5"/>',
    cloud: '<path d="M4.4 12.4a3 3 0 0 1-.4-6 4.3 4.3 0 0 1 8.2 1A2.6 2.6 0 0 1 11.8 12.4z"/>',
    user: '<circle cx="8" cy="5.4" r="2.8"/><path d="M2.6 14.2a5.4 5.4 0 0 1 10.8 0"/>',
    learn: '<path d="M1.4 5.6L8 2.4l6.6 3.2L8 8.8z"/><path d="M4 7v3.6c1.2 1.2 2.6 1.8 4 1.8s2.8-.6 4-1.8V7"/>',
    people: '<circle cx="5.6" cy="5.6" r="2.2"/><circle cx="11" cy="6.2" r="1.8"/><path d="M1.6 13.4a4 4 0 0 1 8 0M9.4 10.4a3.4 3.4 0 0 1 5 3"/>',
    download: '<path d="M8 2v8.4M4.6 7.2L8 10.6l3.4-3.4M2.6 13.6h10.8"/>',
    check: '<path d="M3 8.4l3.2 3.2L13 4.8"/>',
    layers: '<path d="M8 2l6.2 3.2L8 8.4 1.8 5.2z"/><path d="M1.8 8.2L8 11.4l6.2-3.2M1.8 11.2L8 14.4l6.2-3.2"/>',
    build: '<path d="M2 13.6h12M3.6 13.6V7.4L8 4.4l4.4 3v6.2"/><path d="M6.6 13.6v-3.4h2.8v3.4"/>',
    dpad: '<path d="M8 3l3 4H5z" fill="currentColor" stroke="none"/>',
    jump: '<path d="M8 3.2l4.6 5H10v4.6H6V8.2H3.4z" fill="currentColor" stroke="none"/>',
    shaded: '<circle cx="8" cy="8" r="5.6"/><path d="M8 2.4a5.6 5.6 0 0 1 0 11.2z" fill="currentColor" stroke="none"/>',
    fullscreen: '<path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4"/>',
  };
  const ic = (n, s) => `<svg class="uty-ic" viewBox="0 0 16 16" width="${s || 16}" height="${s || 16}" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IC[n] || ""}</svg>`;
  // The Unity mark: a white faceted cube on black (original drawing; same as assets/unity.svg).
  const LOGO = (s, bg) => `<svg viewBox="0 0 256 256" width="${s}" height="${s}" aria-hidden="true" focusable="false">${bg ? '<rect width="256" height="256" rx="56" fill="#000"/>' : ""}<g fill="#fff"><path d="M128.0 36.0 L204.6 80.2 L128.0 124.5 L51.4 80.2 Z"/><path d="M121.5 224.2 L44.9 180.0 L44.9 91.5 L121.5 135.8 Z"/><path d="M211.1 91.5 L211.1 180.0 L134.5 224.2 L134.5 135.8 Z"/></g></svg>`;

  // =====================================================================
  //  Component registry (drives the Inspector, Add Component and runtime)
  // =====================================================================
  const MESHES = ["Cube", "Sphere", "Capsule", "Cylinder", "Plane", "Quad"];
  const TAGS = ["Untagged", "MainCamera", "Player", "Respawn", "Finish", "EditorOnly", "GameController"];
  const LAYERS = ["Default", "TransparentFX", "Ignore Raycast", "Water", "UI"];
  const COMP = {
    meshfilter: { name: "Mesh Filter", icon: "meshfilter", cat: "Mesh", fields: [{ k: "mesh", label: "Mesh", type: "enum", opts: MESHES, def: "Cube" }] },
    meshrenderer: { name: "Mesh Renderer", icon: "meshrenderer", cat: "Mesh", fields: [
      { k: "material", label: "Material", type: "material", def: null },
      { k: "castShadows", label: "Cast Shadows", type: "enum", opts: ["On", "Off"], def: "On" },
      { k: "receiveShadows", label: "Receive Shadows", type: "bool", def: true }] },
    light: { name: "Light", icon: "sun", cat: "Rendering", fields: [
      { k: "light", label: "Type", type: "enum", opts: ["Directional", "Point", "Spot"], def: "Point" },
      { k: "color", label: "Color", type: "color", def: "#ffffff" },
      { k: "intensity", label: "Intensity", type: "float", min: 0, max: 100, def: 1 },
      { k: "range", label: "Range", type: "float", min: 0, max: 1000, def: 10, show: (c) => c.light !== "Directional" },
      { k: "spotAngle", label: "Spot Angle", type: "slider", min: 1, max: 179, def: 30, show: (c) => c.light === "Spot" },
      { k: "shadows", label: "Shadow Type", type: "enum", opts: ["No Shadows", "Hard Shadows", "Soft Shadows"], def: "No Shadows" }] },
    camera: { name: "Camera", icon: "camera", cat: "Rendering", fields: [
      { k: "clearFlags", label: "Clear Flags", type: "enum", opts: ["Skybox", "Solid Color"], def: "Skybox" },
      { k: "background", label: "Background", type: "color", def: "#314d79", show: (c) => c.clearFlags === "Solid Color" },
      { k: "fov", label: "Field of View", type: "slider", min: 1, max: 179, def: 60 },
      { k: "near", label: "Clipping Near", type: "float", min: 0.01, max: 1000, def: 0.3 },
      { k: "far", label: "Clipping Far", type: "float", min: 1, max: 5000, def: 1000 }] },
    rigidbody: { name: "Rigidbody", icon: "rigidbody", cat: "Physics", fields: [
      { k: "mass", label: "Mass", type: "float", min: 0.001, max: 10000, def: 1 },
      { k: "drag", label: "Drag", type: "float", min: 0, max: 100, def: 0 },
      { k: "useGravity", label: "Use Gravity", type: "bool", def: true },
      { k: "isKinematic", label: "Is Kinematic", type: "bool", def: false },
      { k: "bounciness", label: "Bounciness", type: "slider", min: 0, max: 1, step: 0.01, def: 0 },
      { k: "friction", label: "Friction", type: "slider", min: 0, max: 1, step: 0.01, def: 0.6 }] },
    boxcollider: { name: "Box Collider", icon: "collider", cat: "Physics", collider: true, fields: [
      { k: "isTrigger", label: "Is Trigger", type: "bool", def: false },
      { k: "center", label: "Center", type: "vec3", def: [0, 0, 0] },
      { k: "size", label: "Size", type: "vec3", def: [1, 1, 1] }] },
    spherecollider: { name: "Sphere Collider", icon: "sphere", cat: "Physics", collider: true, fields: [
      { k: "isTrigger", label: "Is Trigger", type: "bool", def: false },
      { k: "center", label: "Center", type: "vec3", def: [0, 0, 0] },
      { k: "radius", label: "Radius", type: "float", min: 0, max: 1000, def: 0.5 }] },
    capsulecollider: { name: "Capsule Collider", icon: "capsule", cat: "Physics", collider: true, fields: [
      { k: "isTrigger", label: "Is Trigger", type: "bool", def: false },
      { k: "center", label: "Center", type: "vec3", def: [0, 0, 0] },
      { k: "radius", label: "Radius", type: "float", min: 0, max: 1000, def: 0.5 },
      { k: "height", label: "Height", type: "float", min: 0, max: 1000, def: 2 }] },
    meshcollider: { name: "Mesh Collider", icon: "collider", cat: "Physics", collider: true, fields: [
      { k: "convex", label: "Convex", type: "bool", def: false },
      { k: "isTrigger", label: "Is Trigger", type: "bool", def: false }] },
    rotator: { name: "Rotator", script: "Rotator", icon: "cs", cat: "Scripts", fields: [
      { k: "speed", label: "Degrees Per Second", type: "vec3", def: [0, 90, 0] },
      { k: "space", label: "Space", type: "enum", opts: ["Self", "World"], def: "Self" }] },
    bobber: { name: "Bobber", script: "Bobber", icon: "cs", cat: "Scripts", fields: [
      { k: "amplitude", label: "Amplitude", type: "float", min: 0, max: 100, def: 0.5 },
      { k: "frequency", label: "Frequency", type: "float", min: 0, max: 20, def: 0.5 }] },
    player: { name: "Player Controller", script: "PlayerController", icon: "cs", cat: "Scripts", fields: [
      { k: "speed", label: "Move Speed", type: "float", min: 0, max: 100, def: 6 },
      { k: "jumpForce", label: "Jump Force", type: "float", min: 0, max: 100, def: 6 },
      { k: "turnSpeed", label: "Turn Speed", type: "float", min: 0, max: 3600, def: 720 }] },
    follow: { name: "Follow Camera", script: "FollowCamera", icon: "cs", cat: "Scripts", fields: [
      { k: "target", label: "Target", type: "objref", def: null },
      { k: "offset", label: "Offset", type: "vec3", def: [0, 4, -7] },
      { k: "smoothing", label: "Smoothing", type: "float", min: 0, max: 100, def: 5 },
      { k: "lookAt", label: "Look At Target", type: "bool", def: true }] },
    collectible: { name: "Collectible", script: "Collectible", icon: "cs", cat: "Scripts", fields: [
      { k: "points", label: "Points", type: "float", min: 0, max: 1000, def: 1 }] },
  };
  const ADDABLE = [
    ["Physics", ["rigidbody", "boxcollider", "spherecollider", "capsulecollider", "meshcollider"]],
    ["Rendering", ["light", "camera"]],
    ["Mesh", ["meshfilter", "meshrenderer"]],
    ["Scripts", ["rotator", "bobber", "player", "follow", "collectible"]],
  ];
  function compDefaults(type) { const c = { type, enabled: true }; (COMP[type].fields || []).forEach((f) => { c[f.k] = Array.isArray(f.def) ? f.def.slice() : f.def; }); return c; }
  function normComp(c) {
    if (!c || !COMP[c.type]) return null;
    const d = compDefaults(c.type); d.enabled = c.enabled !== false;
    COMP[c.type].fields.forEach((f) => {
      const v = c[f.k];
      if (f.type === "vec3") d[f.k] = vec3(v, f.def);
      else if (f.type === "bool") d[f.k] = typeof v === "boolean" ? v : f.def;
      else if (f.type === "float" || f.type === "slider") d[f.k] = numOr(v, f.def);
      else if (f.type === "enum") d[f.k] = f.opts.indexOf(v) >= 0 ? v : f.def;
      else if (f.type === "color") d[f.k] = isColor(v) ? v : f.def;
      else if (f.type === "material" || f.type === "objref") d[f.k] = typeof v === "string" ? v : null;
    });
    return d;
  }

  // C# shown in the Inspector for the built-in scripts (what each runtime behaviour does).
  const CS = {
    Rotator: `using UnityEngine;\n\npublic class Rotator : MonoBehaviour\n{\n    public Vector3 degreesPerSecond = new Vector3(0f, 90f, 0f);\n    public Space space = Space.Self;\n\n    void Update()\n    {\n        transform.Rotate(degreesPerSecond * Time.deltaTime, space);\n    }\n}\n`,
    Bobber: `using UnityEngine;\n\npublic class Bobber : MonoBehaviour\n{\n    public float amplitude = 0.5f;\n    public float frequency = 0.5f;\n    Vector3 start;\n\n    void Start() { start = transform.localPosition; }\n\n    void Update()\n    {\n        float y = Mathf.Sin(Time.time * frequency * Mathf.PI * 2f) * amplitude;\n        transform.localPosition = start + Vector3.up * y;\n    }\n}\n`,
    PlayerController: `using UnityEngine;\n\n[RequireComponent(typeof(Rigidbody))]\npublic class PlayerController : MonoBehaviour\n{\n    public float moveSpeed = 6f;\n    public float jumpForce = 6f;\n    public float turnSpeed = 720f;\n    Rigidbody rb;\n    bool grounded;\n\n    void Start() { rb = GetComponent<Rigidbody>(); }\n\n    void FixedUpdate()\n    {\n        var cam = Camera.main.transform;\n        Vector3 fwd = Vector3.ProjectOnPlane(cam.forward, Vector3.up).normalized;\n        Vector3 right = Vector3.Cross(Vector3.up, fwd);\n        Vector3 move = (right * Input.GetAxis("Horizontal") + fwd * Input.GetAxis("Vertical"));\n        move = Vector3.ClampMagnitude(move, 1f) * moveSpeed;\n        rb.velocity = new Vector3(move.x, rb.velocity.y, move.z);\n        if (move.sqrMagnitude > 0.01f)\n            transform.rotation = Quaternion.RotateTowards(transform.rotation,\n                Quaternion.LookRotation(move), turnSpeed * Time.fixedDeltaTime);\n        if (grounded && Input.GetButton("Jump"))\n            rb.velocity = new Vector3(rb.velocity.x, jumpForce, rb.velocity.z);\n    }\n\n    void OnCollisionStay(Collision c) { grounded = c.contacts[0].normal.y > 0.5f; }\n}\n`,
    FollowCamera: `using UnityEngine;\n\npublic class FollowCamera : MonoBehaviour\n{\n    public Transform target;\n    public Vector3 offset = new Vector3(0f, 4f, -7f);\n    public float smoothing = 5f;\n    public bool lookAtTarget = true;\n\n    void LateUpdate()\n    {\n        if (target == null) return;\n        Vector3 goal = target.position + offset;\n        transform.position = Vector3.Lerp(transform.position, goal,\n            1f - Mathf.Exp(-smoothing * Time.deltaTime));\n        if (lookAtTarget) transform.LookAt(target);\n    }\n}\n`,
    Collectible: `using UnityEngine;\n\npublic class Collectible : MonoBehaviour\n{\n    public int points = 1;\n    static int collected;\n\n    void OnTriggerEnter(Collider other)\n    {\n        if (!other.CompareTag("Player")) return;\n        collected += points;\n        Debug.Log($"Collected {name} ({collected})");\n        gameObject.SetActive(false);\n    }\n}\n`,
  };
  const SCRIPT_OF = { Rotator: "rotator", Bobber: "bobber", PlayerController: "player", FollowCamera: "follow", Collectible: "collectible" };

  // =====================================================================
  //  Scene data
  // =====================================================================
  function mkObj(name, o) {
    return Object.assign({ id: uid(), name, parent: null, active: true, tag: "Untagged", layer: "Default", isStatic: false, pos: [0, 0, 0], rot: [0, 0, 0], scl: [1, 1, 1], comps: [] }, o || {});
  }
  const COLLIDER_FOR = { Cube: "boxcollider", Sphere: "spherecollider", Capsule: "capsulecollider", Cylinder: "capsulecollider", Plane: "meshcollider", Quad: "meshcollider" };
  function primitive(kind, name, extra) {
    const o = mkObj(name || kind, extra);
    o.comps = [Object.assign(compDefaults("meshfilter"), { mesh: kind }), compDefaults("meshrenderer"), compDefaults(COLLIDER_FOR[kind])];
    if (kind === "Cylinder") o.comps[2].height = 2;
    return o;
  }
  function withComps(o, list) { list.forEach((c) => { const t = typeof c === "string" ? { type: c } : c; o.comps.push(Object.assign(compDefaults(t.type), t)); }); return o; }
  function mkCamera(name, main) { return withComps(mkObj(name || "Camera", { tag: main ? "MainCamera" : "Untagged", pos: [0, 1, -10] }), [{ type: "camera" }]); }
  function mat(name, color, metallic, smoothness, extra) { return Object.assign({ id: "m_" + uid(), name, color, metallic: metallic || 0, smoothness: smoothness == null ? 0.5 : smoothness, texture: "None", tiling: 1, emission: false, emissionColor: "#000000" }, extra || {}); }
  function normMat(m) {
    if (!m || typeof m !== "object") return null;
    return { id: typeof m.id === "string" ? m.id : "m_" + uid(), name: safeName(m.name) || "New Material", color: isColor(m.color) ? m.color : "#ffffff",
      metallic: clamp(numOr(m.metallic, 0), 0, 1), smoothness: clamp(numOr(m.smoothness, 0.5), 0, 1), texture: ["None", "Grid", "Checker"].indexOf(m.texture) >= 0 ? m.texture : "None",
      tiling: clamp(numOr(m.tiling, 1), 0.01, 1000), emission: !!m.emission, emissionColor: isColor(m.emissionColor) ? m.emissionColor : "#000000" };
  }
  function normObj(o) {
    if (!o || typeof o !== "object") return null;
    const n = mkObj(safeName(o.name) || "GameObject", { id: typeof o.id === "string" ? o.id : uid(), parent: typeof o.parent === "string" ? o.parent : null, active: o.active !== false,
      tag: TAGS.indexOf(o.tag) >= 0 ? o.tag : "Untagged", layer: LAYERS.indexOf(o.layer) >= 0 ? o.layer : "Default", isStatic: !!o.isStatic,
      pos: vec3(o.pos, [0, 0, 0]), rot: vec3(o.rot, [0, 0, 0]), scl: vec3(o.scl, [1, 1, 1]) });
    if (typeof o.prefab === "string") n.prefab = o.prefab;
    n.comps = (Array.isArray(o.comps) ? o.comps : []).map(normComp).filter(Boolean);
    return n;
  }
  function normScene(sc) {
    if (!sc || typeof sc !== "object" || !Array.isArray(sc.objects)) return null;
    const out = { name: safeName(sc.name) || "SampleScene", objects: [], assets: { materials: [], prefabs: [] } };
    const seen = new Set();
    sc.objects.forEach((o) => { const n = normObj(o); if (n && !seen.has(n.id)) { seen.add(n.id); out.objects.push(n); } });
    out.objects.forEach((o) => { if (o.parent && !seen.has(o.parent)) o.parent = null; });
    // break any parent cycles
    const byId = new Map(out.objects.map((o) => [o.id, o]));
    out.objects.forEach((o) => { let p = o.parent, k = 0; while (p && k++ < 200) { if (p === o.id) { o.parent = null; break; } p = (byId.get(p) || {}).parent; } });
    const a = sc.assets || {};
    (Array.isArray(a.materials) ? a.materials : []).forEach((m) => { const n = normMat(m); if (n) out.assets.materials.push(n); });
    (Array.isArray(a.prefabs) ? a.prefabs : []).forEach((p) => {
      if (!p || !Array.isArray(p.objects)) return;
      const objs = p.objects.map(normObj).filter(Boolean); if (!objs.length) return;
      out.assets.prefabs.push({ id: typeof p.id === "string" ? p.id : "p_" + uid(), name: safeName(p.name) || objs[0].name, objects: objs });
    });
    if (sc.editorCam && Array.isArray(sc.editorCam.pos) && Array.isArray(sc.editorCam.target)) out.editorCam = { pos: vec3(sc.editorCam.pos, [0, 0, 0]), target: vec3(sc.editorCam.target, [0, 0, 0]) };
    return out;
  }

  function lightObj(type, name) {
    const o = mkObj(name || (type + " Light"), { pos: type === "Directional" ? [0, 3, 0] : [0, 2, 0], rot: type === "Directional" ? [50, -30, 0] : type === "Spot" ? [90, 0, 0] : [0, 0, 0] });
    const c = compDefaults("light");
    c.light = type; c.color = type === "Directional" ? "#fff4d6" : "#ffffff"; c.shadows = type === "Directional" ? "Soft Shadows" : "No Shadows";
    o.comps.push(c); return o;
  }
  function template(kind) {
    const sc = { name: "SampleScene", objects: [], assets: { materials: [], prefabs: [] } };
    const add = (o) => { sc.objects.push(o); return o; };
    const cam = add(mkCamera("Main Camera", true));
    add(lightObj("Directional", "Directional Light"));
    if (kind !== "sample") {
      const ground = add(primitive("Plane", "Ground"));
      const gm = mat("Ground", "#8c8c8c", 0, 0.2, { texture: "Grid", tiling: 10 });
      sc.assets.materials.push(gm, mat("Red", "#d9432f", 0, 0.5), mat("Blue", "#3a7bd5", 0, 0.6), mat("Metal", "#c8ccd2", 1, 0.8));
      ground.comps[1].material = gm.id;
      sc.editorCam = { pos: [-6.5, 5, -8.5], target: [0, 0.5, 0] };
      return sc;
    }
    // ---- 3D Sample: a tiny playable level ----
    const M = {
      ground: mat("Ground", "#7f8f78", 0, 0.15, { texture: "Grid", tiling: 30 }),
      wall: mat("Wall", "#5c6670", 0, 0.3, { texture: "Grid", tiling: 4 }),
      player: mat("Player", "#2f80ed", 0.1, 0.7),
      crate: mat("Crate", "#c98a3b", 0, 0.25, { texture: "Checker", tiling: 1 }),
      coin: mat("Coin", "#ffc61a", 0.55, 0.7, { emission: true, emissionColor: "#7a5200" }),
      ball: mat("Bouncy", "#e5484d", 0, 0.85),
      step: mat("Platform", "#9b7bd8", 0, 0.5),
    };
    Object.keys(M).forEach((k) => sc.assets.materials.push(M[k]));
    const setM = (o, m) => { o.comps[1].material = m.id; return o; };
    setM(add(primitive("Plane", "Ground", { scl: [3, 1, 3], isStatic: true })), M.ground);
    const walls = add(mkObj("Walls", { isStatic: true }));
    [[0, 1, 15.25, 31, 2, 0.5], [0, 1, -15.25, 31, 2, 0.5], [15.25, 1, 0, 0.5, 2, 31], [-15.25, 1, 0, 0.5, 2, 31]].forEach((w, i) => {
      setM(add(primitive("Cube", "Wall (" + i + ")", { parent: walls.id, pos: [w[0], w[1], w[2]], scl: [w[3], w[4], w[5]], isStatic: true })), M.wall);
    });
    const player = setM(add(primitive("Capsule", "Player", { tag: "Player", pos: [0, 1, -3] })), M.player);
    withComps(player, [{ type: "rigidbody", friction: 0 }, { type: "player" }]);
    const crates = add(mkObj("Crates"));
    [[3, 0.5, 2], [4.05, 0.5, 2], [3.5, 1.5, 2], [-4, 0.5, 4], [-4, 1.5, 4], [-4, 2.5, 4]].forEach((p, i) => {
      withComps(setM(add(primitive("Cube", "Crate (" + i + ")", { parent: crates.id, pos: p })), M.crate), [{ type: "rigidbody", mass: 0.8 }]);
    });
    withComps(setM(add(primitive("Sphere", "Bouncy Ball", { pos: [-2, 5, 1] })), M.ball), [{ type: "rigidbody", bounciness: 0.8, friction: 0.3 }]);
    const steps = add(mkObj("Platforms", { isStatic: true }));
    [[6, 0.5, 8, 3, 1, 3], [9, 1, 10.5, 3, 2, 3], [12, 1.5, 7.5, 3, 3, 3]].forEach((s, i) => {
      setM(add(primitive("Cube", "Platform (" + i + ")", { parent: steps.id, pos: [s[0], s[1], s[2]], scl: [s[3], s[4], s[5]], isStatic: true })), M.step);
    });
    const coins = add(mkObj("Coins"));
    [[0, 1, 4], [-6, 1, -2], [6, 1, -5], [9, 2.8, 10.5], [12, 3.8, 7.5]].forEach((p, i) => {
      const c = setM(add(primitive("Cylinder", "Coin (" + i + ")", { parent: coins.id, pos: p, rot: [90, 0, 0], scl: [0.9, 0.06, 0.9] })), M.coin);
      c.comps[2].isTrigger = true;
      withComps(c, [{ type: "rotator", speed: [0, 0, 120] }, { type: "bobber", amplitude: 0.15, frequency: 0.6 }, { type: "collectible" }]);
    });
    const lamp = lightObj("Point", "Lamp"); lamp.pos = [-4, 3, 2]; lamp.comps[0].color = "#ffb45c"; lamp.comps[0].intensity = 2; lamp.comps[0].range = 8; add(lamp);
    cam.pos = [0, 4, -10]; cam.rot = [20, 0, 0];
    withComps(cam, [{ type: "follow", target: player.id, offset: [0, 4.5, -7.5], smoothing: 5 }]);
    sc.editorCam = { pos: [-14, 12, -18], target: [0, 0, 1] };
    return sc;
  }

  // =====================================================================
  //  Three.js loading
  // =====================================================================
  function waitThree(ms) {
    return new Promise((res) => {
      const t0 = Date.now();
      (function poll() { if (window.THREE && THREE.WebGLRenderer) return res(THREE); if (Date.now() - t0 > (ms || 15000)) return res(null); setTimeout(poll, 60); })();
    });
  }
  let addonsP = null;
  function loadAddons() {
    if (!addonsP) {
      addonsP = Promise.all([import("three/addons/controls/OrbitControls.js"), import("three/addons/controls/TransformControls.js")])
        .then((m) => ({ OrbitControls: m[0].OrbitControls, TransformControls: m[1].TransformControls }))
        .catch((e) => { addonsP = null; throw e; });
    }
    return addonsP;
  }
  const comp = (o, t) => (o && o.comps ? o.comps.find((c) => c.type === t) : null) || null;
  const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);

  // Procedural "prototype" textures (Unity sample-style grid / checker).
  const TEXC = {};
  function texCanvas(kind) {
    if (TEXC[kind]) return TEXC[kind];
    const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
    if (kind === "Grid") {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 2; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
      g.strokeStyle = "rgba(0,0,0,.42)"; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128);
    } else {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#c4c4c4"; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
      g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128);
    }
    return (TEXC[kind] = c);
  }
  // Editor gizmo icons (drawn once, reused as sprite textures).
  function iconCanvas(kind) {
    const k = "icon_" + kind; if (TEXC[k]) return TEXC[k];
    const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d");
    g.lineCap = "round"; g.lineJoin = "round";
    const stroke = (w, col) => { g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    if (kind === "sun") {
      g.beginPath(); g.arc(32, 32, 11, 0, Math.PI * 2); g.fillStyle = "#ffd84a"; g.fill(); stroke(3, "#3a3000");
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.beginPath(); g.moveTo(32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17); g.lineTo(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26); stroke(7, "#3a3000"); g.beginPath(); g.moveTo(32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17); g.lineTo(32 + Math.cos(a) * 26, 32 + Math.sin(a) * 26); stroke(4, "#ffd84a"); }
    } else if (kind === "bulb" || kind === "spot") {
      g.beginPath(); g.arc(32, 26, 15, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(39, 46); g.lineTo(25, 46); g.closePath(); g.fillStyle = "#ffe066"; g.fill(); stroke(3, "#3a3000");
      g.fillStyle = "#cfcfcf"; g.fillRect(24, 47, 16, 9); g.strokeStyle = "#333"; g.lineWidth = 2; g.strokeRect(24, 47, 16, 9);
      if (kind === "spot") { g.beginPath(); g.moveTo(10, 60); g.lineTo(20, 44); g.moveTo(54, 60); g.lineTo(44, 44); stroke(3, "#ffe066"); }
    } else if (kind === "camera") {
      g.fillStyle = "#e8e8e8"; g.strokeStyle = "#222"; g.lineWidth = 3;
      g.beginPath(); g.roundRect ? g.roundRect(6, 20, 36, 26, 4) : g.rect(6, 20, 36, 26); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(42, 28); g.lineTo(58, 19); g.lineTo(58, 47); g.lineTo(42, 38); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(16, 14, 6, 0, Math.PI * 2); g.arc(32, 14, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    return (TEXC[k] = c);
  }

  const LIGHT_K = { Directional: 2.4, Point: 7, Spot: 14 };
  const LOCAL_BOUNDS = { Cube: [0.5, 0.5, 0.5], Sphere: [0.5, 0.5, 0.5], Capsule: [0.5, 1, 0.5], Cylinder: [0.5, 1, 0.5], Plane: [5, 0, 5], Quad: [0.5, 0.5, 0] };

  // Smooth (position-averaged) normals so an inverted-hull outline has no gaps at hard edges.
  function smoothNormals(T, g) {
    const out = g.clone(), p = out.attributes.position, n = out.attributes.normal, acc = new Map(), key = (i) => Math.round(p.getX(i) * 1e4) + "," + Math.round(p.getY(i) * 1e4) + "," + Math.round(p.getZ(i) * 1e4);
    for (let i = 0; i < p.count; i++) { const k = key(i); const a = acc.get(k) || [0, 0, 0]; a[0] += n.getX(i); a[1] += n.getY(i); a[2] += n.getZ(i); acc.set(k, a); }
    const arr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const a = acc.get(key(i)); const l = Math.hypot(a[0], a[1], a[2]) || 1; arr[i * 3] = a[0] / l; arr[i * 3 + 1] = a[1] / l; arr[i * 3 + 2] = a[2] / l; }
    out.setAttribute("normal", new T.BufferAttribute(arr, 3));
    return out;
  }

  // Builds and keeps a THREE.Scene in sync with scene data. opt: { renderer, editor, quality }
  function makeWorld(T, sc, opt) {
    opt = opt || {};
    const W = { T, sc, opt, nodes: new Map(), icons: [], disposed: false };
    const scene = (W.scene = new T.Scene());
    const GEO = {}, OGEO = {}, EGEO = {};
    function geo(kind) {
      if (GEO[kind]) return GEO[kind];
      let g;
      if (kind === "Sphere") g = new T.SphereGeometry(0.5, 40, 24);
      else if (kind === "Capsule") g = new T.CapsuleGeometry(0.5, 1, 10, 24);
      else if (kind === "Cylinder") g = new T.CylinderGeometry(0.5, 0.5, 2, 36);
      else if (kind === "Plane") { g = new T.PlaneGeometry(10, 10, 1, 1); g.rotateX(-Math.PI / 2); }
      else if (kind === "Quad") { g = new T.PlaneGeometry(1, 1); g.rotateY(Math.PI); }
      else g = new T.BoxGeometry(1, 1, 1);
      if (kind === "Plane") { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i)); }
      return (GEO[kind] = g);
    }
    const outlineMat = new T.ShaderMaterial({
      uniforms: { thickness: { value: 0.0045 }, color: { value: new T.Color(0xff8a00) } },
      vertexShader: "uniform float thickness; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vec3 n = normalize(normalMatrix * normal); mv.xyz += n * thickness * max(0.6, -mv.z); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "uniform vec3 color; void main(){ gl_FragColor = vec4(color,1.0); }",
      side: T.BackSide,
    });
    const edgeMat = new T.LineBasicMaterial({ color: 0xff8a00, depthTest: true });
    const helperMat = new T.LineBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.8 });
    W.outlineGeo = (kind) => OGEO[kind] || (OGEO[kind] = smoothNormals(T, geo(kind)));
    W.edgeGeo = (kind) => EGEO[kind] || (EGEO[kind] = new T.EdgesGeometry(geo(kind), 30));

    // ---- procedural skybox (always behind everything, follows the camera) ----
    const skyMat = new T.ShaderMaterial({
      uniforms: { top: { value: new T.Color("#5f8fd1") }, horizon: { value: new T.Color("#c9d6e4") }, ground: { value: new T.Color("#4b4844") }, sunDir: { value: new T.Vector3(0.3, 0.6, 0.5) }, sunOn: { value: 1 } },
      vertexShader: "varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: "uniform vec3 top; uniform vec3 horizon; uniform vec3 ground; uniform vec3 sunDir; uniform float sunOn; varying vec3 vDir;\n" +
        "void main(){ vec3 d = normalize(vDir); float y = d.y; vec3 c; if (y >= 0.0) c = mix(horizon, top, pow(y, 0.5)); else c = mix(horizon, ground, pow(min(1.0, -y * 4.0), 0.6));\n" +
        "float s = max(dot(d, normalize(sunDir)), 0.0); c += sunOn * (pow(s, 1200.0) * 4.0 + pow(s, 60.0) * 0.12) * vec3(1.0, 0.95, 0.85);\n" +
        "gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
      side: T.BackSide, depthWrite: false,
    });
    const sky = (W.sky = new T.Mesh(new T.SphereGeometry(1, 32, 16), skyMat));
    sky.frustumCulled = false; sky.renderOrder = -1000; sky.raycast = () => {};
    scene.add(sky);
    let envRT = null;
    W.updateEnv = function () {
      if (!opt.renderer) return;
      try {
        const pm = new T.PMREMGenerator(opt.renderer), es = new T.Scene(), s2 = new T.Mesh(sky.geometry, skyMat);
        es.add(s2); skyMat.uniforms.sunOn.value = 0;
        const rt = pm.fromScene(es, 0, 0.1, 100);
        skyMat.uniforms.sunOn.value = 1; pm.dispose();
        if (envRT) envRT.dispose();
        envRT = rt; scene.environment = rt.texture;
      } catch (e) { scene.environment = null; }
    };
    const root = (W.root = new T.Group()); scene.add(root);
    W.helpers = new T.Group(); scene.add(W.helpers);

    // ---- materials ----
    const matCache = new Map();
    W.defaultMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
    function applyMat(m, d) {
      m.color.set(d.color); m.metalness = d.metallic; m.roughness = clamp(1 - d.smoothness, 0.04, 1);
      if (d.texture !== "None") {
        if (!m.map || m.userData.tex !== d.texture) { if (m.map) m.map.dispose(); const t = new T.CanvasTexture(texCanvas(d.texture)); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; m.map = t; m.userData.tex = d.texture; }
        m.map.repeat.set(d.tiling, d.tiling);
      } else if (m.map) { m.map.dispose(); m.map = null; m.userData.tex = null; }
      m.emissive.set(d.emission ? d.emissionColor : "#000000");
      m.needsUpdate = true;
    }
    W.matFor = function (id) {
      if (!id) return W.defaultMat;
      if (matCache.has(id)) return matCache.get(id);
      const d = sc.assets.materials.find((m) => m.id === id); if (!d) return W.defaultMat;
      const m = new T.MeshStandardMaterial(); applyMat(m, d); matCache.set(id, m); return m;
    };
    W.updateMaterial = function (id) { const d = sc.assets.materials.find((m) => m.id === id), m = matCache.get(id); if (d && m) applyMat(m, d); };
    W.dropMaterial = function (id) { const m = matCache.get(id); if (m) { if (m.map) m.map.dispose(); m.dispose(); matCache.delete(id); } };

    // ---- nodes ----
    const iconTex = {};
    function iconSprite(kind) {
      if (!iconTex[kind]) { const t = new T.CanvasTexture(iconCanvas(kind)); t.colorSpace = T.SRGBColorSpace; iconTex[kind] = new T.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }); }
      const s = new T.Sprite(iconTex[kind]); s.scale.set(0.055, 0.055, 1); s.renderOrder = 999; return s;
    }
    W.byId = (id) => sc.objects.find((o) => o.id === id) || null;
    W.entry = (id) => W.nodes.get(id) || null;
    function setTransform(e) {
      const o = e.o, n = e.node;
      n.position.set(o.pos[0], o.pos[1], o.pos[2]);
      n.rotation.set(o.rot[0] * DEG, o.rot[1] * DEG, o.rot[2] * DEG, "YXZ");
      n.scale.set(o.scl[0] || 1e-5, o.scl[1] || 1e-5, o.scl[2] || 1e-5);
    }
    W.setTransform = (o) => { const e = W.nodes.get(o.id); if (e) setTransform(e); };
    function detach(e) {
      [e.mesh, e.light, e.lightTarget, e.cam, e.icon, e.outline, e.extra].forEach((x) => { if (x && x.parent) x.parent.remove(x); });
      if (e.light && e.light.shadow && e.light.shadow.map) { try { e.light.shadow.map.dispose(); } catch (er) {} }
      if (e.light && e.light.dispose) { try { e.light.dispose(); } catch (er) {} }
      if (e.icon) W.icons.splice(W.icons.indexOf(e.icon), 1);
      if (e.extra && e.extra.geometry) e.extra.geometry.dispose();
      if (e.extra && e.extra.dispose) { try { e.extra.dispose(); } catch (er) {} }
      e.mesh = e.light = e.lightTarget = e.cam = e.icon = e.outline = e.extra = null;
    }
    function attach(e) {
      const o = e.o, n = e.node;
      detach(e);
      const mf = comp(o, "meshfilter"), mr = comp(o, "meshrenderer");
      if (mf && mr && mr.enabled !== false) {
        const m = new T.Mesh(geo(mf.mesh), W.matFor(mr.material));
        m.castShadow = mr.castShadows === "On"; m.receiveShadow = !!mr.receiveShadows; m.userData.id = o.id;
        n.add(m); e.mesh = m;
      }
      const L = comp(o, "light");
      if (L && L.enabled !== false) {
        const col = new T.Color(L.color), k = LIGHT_K[L.light] || 1;
        let l;
        if (L.light === "Directional") l = new T.DirectionalLight(col, L.intensity * k);
        else if (L.light === "Spot") l = new T.SpotLight(col, L.intensity * k, Math.max(0.01, L.range), clamp(L.spotAngle, 1, 179) * DEG / 2, 0.3, 2);
        else l = new T.PointLight(col, L.intensity * k, Math.max(0.01, L.range), 2);
        if (l.target) { const t = new T.Object3D(); t.position.set(0, 0, 1); n.add(t); l.target = t; e.lightTarget = t; }
        if (L.shadows !== "No Shadows" && L.light !== "Point" && opt.shadows !== false) {
          l.castShadow = true;
          const sz = opt.quality === "low" ? 1024 : 2048;
          l.shadow.mapSize.set(sz, sz);
          if (L.light === "Directional") { const c = l.shadow.camera; c.left = c.bottom = -22; c.right = c.top = 22; c.near = -60; c.far = 60; l.shadow.bias = -0.0004; l.shadow.normalBias = 0.03; }
          else { l.shadow.bias = -0.0005; l.shadow.normalBias = 0.02; }
          l.shadow.radius = L.shadows === "Soft Shadows" ? 3 : 1;
        }
        n.add(l); e.light = l; e.lightType = L.light; e.lightShadow = !!l.castShadow;
      }
      const C = comp(o, "camera");
      if (C) { const cam = new T.PerspectiveCamera(clamp(C.fov, 1, 179), 16 / 9, Math.max(0.01, C.near), Math.max(C.near + 0.01, C.far)); cam.rotation.y = Math.PI; n.add(cam); e.cam = cam; }
      if (opt.editor && !e.mesh) {
        const kind = C ? "camera" : L ? (L.light === "Directional" ? "sun" : L.light === "Spot" ? "spot" : "bulb") : null;
        if (kind) { const s = iconSprite(kind); s.userData.id = o.id; n.add(s); e.icon = s; W.icons.push(s); s.visible = W.iconsVisible !== false; }
      }
      if (e.selected) W.setSelected(o.id, true);
    }
    W.attach = (o) => { const e = W.nodes.get(o.id); if (e) attach(e); };
    function activeSelf(o) { return o.active !== false; }
    W.syncObj = function (o) { const e = W.nodes.get(o.id); if (!e) return; e.o = o; e.node.name = o.name; setTransform(e); e.node.visible = activeSelf(o); attach(e); };
    W.syncActive = (o) => { const e = W.nodes.get(o.id); if (e) e.node.visible = activeSelf(o); };
    W.rebuild = function (newSc) {
      if (newSc) { W.sc = sc = newSc; }
      W.nodes.forEach((e) => detach(e));
      W.nodes.clear();
      while (root.children.length) root.remove(root.children[0]);
      matCache.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); matCache.clear();
      sc.objects.forEach((o) => { const node = new T.Group(); node.name = o.name; node.userData.id = o.id; node.rotation.order = "YXZ"; W.nodes.set(o.id, { o, node }); });
      sc.objects.forEach((o) => { const e = W.nodes.get(o.id), p = o.parent && W.nodes.get(o.parent); (p ? p.node : root).add(e.node); });
      // keep sibling order = data order
      sc.objects.forEach((o) => { const e = W.nodes.get(o.id); setTransform(e); e.node.visible = activeSelf(o); attach(e); });
      W.syncSun();
    };
    W.reorder = function () {
      sc.objects.forEach((o) => { const e = W.nodes.get(o.id); if (!e) return; const p = o.parent && W.nodes.get(o.parent); const want = p ? p.node : root; if (e.node.parent !== want) want.add(e.node); });
    };
    W.add = function (o) {
      const node = new T.Group(); node.name = o.name; node.userData.id = o.id; node.rotation.order = "YXZ";
      const e = { o, node }; W.nodes.set(o.id, e);
      const p = o.parent && W.nodes.get(o.parent); (p ? p.node : root).add(node);
      setTransform(e); node.visible = activeSelf(o); attach(e); W.syncSun();
      return e;
    };
    W.remove = function (id) { const e = W.nodes.get(id); if (!e) return; detach(e); if (e.node.parent) e.node.parent.remove(e.node); W.nodes.delete(id); };
    W.syncSun = function () {
      const d = sc.objects.find((o) => { const L = comp(o, "light"); return L && L.light === "Directional" && L.enabled !== false && o.active !== false; });
      const v = new T.Vector3(0.3, 0.6, 0.5);
      if (d) { const e = W.nodes.get(d.id); if (e) { e.node.updateWorldMatrix(true, false); v.set(0, 0, -1).transformDirection(e.node.matrixWorld); } }
      skyMat.uniforms.sunDir.value.copy(v);
      skyMat.uniforms.sunOn.value = d && v.y > -0.2 ? 1 : 0;
    };
    // Main camera: first active camera tagged MainCamera, else the first active camera.
    W.mainCamera = function () {
      const cams = sc.objects.filter((o) => comp(o, "camera") && comp(o, "camera").enabled !== false && W.activeInHierarchy(o));
      const o = cams.find((x) => x.tag === "MainCamera") || cams[0];
      return o ? W.nodes.get(o.id) || null : null;
    };
    W.activeInHierarchy = function (o) { let k = 0; while (o && k++ < 500) { if (o.active === false) return false; o = o.parent ? W.byId(o.parent) : null; } return true; };
    W.prepareCamera = function (e, aspect) {
      const C = comp(e.o, "camera"), cam = e.cam;
      cam.fov = clamp(C.fov, 1, 179); cam.near = Math.max(0.01, C.near); cam.far = Math.max(cam.near + 0.01, C.far); cam.aspect = aspect || 16 / 9; cam.updateProjectionMatrix();
      if (C.clearFlags === "Solid Color") { sky.visible = false; scene.background = new T.Color(C.background); } else { sky.visible = true; scene.background = null; }
      return cam;
    };
    W.useSky = function () { sky.visible = true; scene.background = null; };

    // ---- selection visuals (editor) ----
    W.setSelected = function (id, on) {
      const e = W.nodes.get(id); if (!e) return;
      e.selected = !!on;
      if (e.outline) { if (e.outline.parent) e.outline.parent.remove(e.outline); e.outline = null; }
      if (e.extra) { if (e.extra.parent) e.extra.parent.remove(e.extra); if (e.extra.dispose) { try { e.extra.dispose(); } catch (er) {} } e.extra = null; }
      if (!on) return;
      const mf = comp(e.o, "meshfilter");
      if (e.mesh && mf) {
        const flat = mf.mesh === "Plane" || mf.mesh === "Quad";
        const x = flat ? new T.LineSegments(W.edgeGeo(mf.mesh), edgeMat) : new T.Mesh(W.outlineGeo(mf.mesh), outlineMat);
        x.raycast = () => {}; x.renderOrder = 5; e.mesh.add(x); e.outline = x;
      }
      const L = comp(e.o, "light");
      if (e.cam) {
        const C = comp(e.o, "camera"), pc = new T.PerspectiveCamera(C.fov, 16 / 9, Math.max(0.05, C.near), Math.min(C.far, 14));
        pc.rotation.y = Math.PI; e.node.add(pc); pc.updateMatrixWorld(true);
        const h = new T.CameraHelper(pc); h.raycast = () => {};
        try { h.setColors(new T.Color(0xdddddd), new T.Color(0xdddddd), new T.Color(0xdddddd), new T.Color(0xdddddd), new T.Color(0xdddddd)); } catch (er) {}
        const g = new T.Group(); g.add(h); g.userData.pc = pc; g.dispose = () => { h.dispose(); if (pc.parent) pc.parent.remove(pc); };
        W.helpers.add(g); g.userData.update = () => { pc.fov = C.fov; pc.updateProjectionMatrix(); pc.updateMatrixWorld(true); h.update(); };
        g.userData.update(); e.extra = g;
      } else if (L && e.light) {
        const pts = [];
        if (L.light === "Directional") { for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 0.45, y = Math.sin(a) * 0.45; pts.push(x, y, 0, x, y, 3); } }
        else if (L.light === "Point") { const r = L.range, N = 48; for (let ax = 0; ax < 3; ax++) for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2; const p = (a) => ax === 0 ? [Math.cos(a) * r, Math.sin(a) * r, 0] : ax === 1 ? [Math.cos(a) * r, 0, Math.sin(a) * r] : [0, Math.cos(a) * r, Math.sin(a) * r]; pts.push(...p(a0), ...p(a1)); } }
        else { const r = Math.tan((L.spotAngle * DEG) / 2) * L.range, N = 32; for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2; pts.push(Math.cos(a0) * r, Math.sin(a0) * r, L.range, Math.cos(a1) * r, Math.sin(a1) * r, L.range); if (i % 8 === 0) pts.push(0, 0, 0, Math.cos(a0) * r, Math.sin(a0) * r, L.range); } }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
        const ls = new T.LineSegments(g, helperMat); ls.raycast = () => {};
        // the helper ignores the node's scale for point lights (range is in world units)
        e.node.add(ls); if (L.light === "Point") { ls.onBeforeRender = () => {}; }
        e.extra = ls;
      }
    };
    W.updateHelpers = function () { W.nodes.forEach((e) => { if (e.extra && e.extra.userData && e.extra.userData.update) e.extra.userData.update(); }); };
    W.setIconsVisible = function (v) { W.iconsVisible = v; W.icons.forEach((s) => { s.visible = v; }); };
    W.pickables = function () { const a = []; W.nodes.forEach((e) => { if (!W.activeInHierarchy(e.o)) return; if (e.mesh) a.push(e.mesh); if (e.icon && e.icon.visible) a.push(e.icon); }); return a; };
    W.dispose = function () {
      if (W.disposed) return; W.disposed = true;
      W.nodes.forEach((e) => detach(e)); W.nodes.clear();
      Object.keys(GEO).forEach((k) => GEO[k].dispose()); Object.keys(OGEO).forEach((k) => OGEO[k].dispose()); Object.keys(EGEO).forEach((k) => EGEO[k].dispose());
      matCache.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); matCache.clear();
      W.defaultMat.dispose(); outlineMat.dispose(); edgeMat.dispose(); helperMat.dispose(); skyMat.dispose(); sky.geometry.dispose();
      Object.keys(iconTex).forEach((k) => { iconTex[k].map.dispose(); iconTex[k].dispose(); });
      if (envRT) envRT.dispose();
    };
    W.rebuild();
    W.updateEnv();
    return W;
  }

  // =====================================================================
  //  Runtime: fixed-step physics + built-in scripts (shared by Play mode and built players)
  // =====================================================================
  const FIXED = 0.02, GRAVITY = -9.81;
  function makeSim(W, host) {
    const T = W.T, sc = W.sc;
    const V = () => new T.Vector3();
    const UP = new T.Vector3(0, 1, 0);
    const bodies = [], cols = [], scripts = [];
    const contacts = new Map(); let stepNo = 0, logBudget = 0, lastBudget = 0;
    const sim = { time: 0, frame: 0, acc: 0, collected: 0, coins: 0, hudText: "" };
    const log = (t, m, src) => { try { host.log(t, m, src); } catch (e) {} };
    const byId = (id) => W.byId(id);
    sc.objects.forEach((o) => {
      const e = W.nodes.get(o.id); if (!e) return;
      const rb = comp(o, "rigidbody");
      if (rb && rb.enabled !== false) { const b = { o, e, rb, vel: V(), pos: V(), prev: V(), grounded: false, groundedAt: -99, sphere: null }; e.body = b; bodies.push(b); }
    });
    const bodyOf = (o) => { let k = 0; while (o && k++ < 500) { const e = W.nodes.get(o.id); if (e && e.body) return e.body; o = o.parent ? byId(o.parent) : null; } return null; };
    sc.objects.forEach((o) => {
      const e = W.nodes.get(o.id); if (!e) return;
      o.comps.forEach((c) => {
        if (COMP[c.type].collider && c.enabled !== false) cols.push({ o, e, c, body: bodyOf(o), trig: !!c.isTrigger, sh: { sphere: false, cx: 0, cy: 0, cz: 0, r: 0, hx: 0, hy: 0, hz: 0 } });
        if (COMP[c.type].script && c.enabled !== false) scripts.push({ o, e, c, st: {}, started: false });
      });
    });
    bodies.forEach((b) => { const sp = cols.find((x) => x.body === b && x.c.type === "spherecollider"); b.sphere = sp || null; });
    const active = (o) => W.activeInHierarchy(o);
    // world-space shape of a collider (sphere or AABB) from the node's current world matrix
    const _v = new T.Vector3(), _c = new T.Vector3();
    function shape(col) {
      const n = col.e.node, m = n.matrixWorld, c = col.c, sh = col.sh;
      if (c.type === "spherecollider") {
        _v.fromArray(c.center).applyMatrix4(m); const s = m.getMaxScaleOnAxis();
        sh.sphere = true; sh.cx = _v.x; sh.cy = _v.y; sh.cz = _v.z; sh.r = Math.max(0.01, c.radius * s); sh.hx = sh.hy = sh.hz = sh.r; return sh;
      }
      let ctr = [0, 0, 0], h;
      if (c.type === "boxcollider") { ctr = c.center; h = [Math.abs(c.size[0]) / 2, Math.abs(c.size[1]) / 2, Math.abs(c.size[2]) / 2]; }
      else if (c.type === "capsulecollider") { ctr = c.center; h = [c.radius, Math.max(c.height / 2, c.radius), c.radius]; }
      else { const mf = comp(col.o, "meshfilter"); h = (LOCAL_BOUNDS[mf ? mf.mesh : "Cube"] || LOCAL_BOUNDS.Cube).slice(); }
      let minx = Infinity, miny = Infinity, minz = Infinity, maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
      for (let i = 0; i < 8; i++) {
        _v.set(ctr[0] + (i & 1 ? h[0] : -h[0]), ctr[1] + (i & 2 ? h[1] : -h[1]), ctr[2] + (i & 4 ? h[2] : -h[2])).applyMatrix4(m);
        if (_v.x < minx) minx = _v.x; if (_v.y < miny) miny = _v.y; if (_v.z < minz) minz = _v.z; if (_v.x > maxx) maxx = _v.x; if (_v.y > maxy) maxy = _v.y; if (_v.z > maxz) maxz = _v.z;
      }
      // zero-thickness colliders (Plane / Quad): give them depth behind the surface so things rest exactly on it
      if (maxy - miny < 0.02) miny = maxy - 0.1;
      if (maxx - minx < 0.02) { minx -= 0.01; maxx += 0.01; }
      if (maxz - minz < 0.02) { minz -= 0.01; maxz += 0.01; }
      sh.sphere = false; sh.cx = (minx + maxx) / 2; sh.cy = (miny + maxy) / 2; sh.cz = (minz + maxz) / 2;
      sh.hx = Math.max(0.01, (maxx - minx) / 2); sh.hy = Math.max(0.01, (maxy - miny) / 2); sh.hz = Math.max(0.01, (maxz - minz) / 2);
      return sh;
    }
    // current shape = base shape shifted by how far its body moved during this step
    function cur(col, out) {
      const s = col.sh, b = col.body;
      out.sphere = s.sphere; out.r = s.r; out.hx = s.hx; out.hy = s.hy; out.hz = s.hz;
      out.cx = s.cx; out.cy = s.cy; out.cz = s.cz;
      if (b && !b.rb.isKinematic) { out.cx += b.pos.x - b.prev.x; out.cy += b.pos.y - b.prev.y; out.cz += b.pos.z - b.prev.z; }
      return out;
    }
    const A = {}, B = {}, hit = { nx: 0, ny: 0, nz: 0, pen: 0 };
    // contact normal points from b towards a
    function collide(a, b, sa, sb) {
      if (a.sphere && b.sphere) {
        const dx = a.cx - b.cx, dy = a.cy - b.cy, dz = a.cz - b.cz, d = Math.hypot(dx, dy, dz), r = a.r + b.r;
        if (d >= r) return false; if (d < 1e-6) { hit.nx = 0; hit.ny = 1; hit.nz = 0; } else { hit.nx = dx / d; hit.ny = dy / d; hit.nz = dz / d; }
        hit.pen = r - d; return true;
      }
      if (a.sphere || b.sphere) {
        const s = a.sphere ? a : b, bx = a.sphere ? b : a, flip = !a.sphere;
        const qx = clamp(s.cx, bx.cx - bx.hx, bx.cx + bx.hx), qy = clamp(s.cy, bx.cy - bx.hy, bx.cy + bx.hy), qz = clamp(s.cz, bx.cz - bx.hz, bx.cz + bx.hz);
        const dx = s.cx - qx, dy = s.cy - qy, dz = s.cz - qz, d = Math.hypot(dx, dy, dz);
        if (d >= s.r) return false;
        if (d > 1e-6) { hit.nx = dx / d; hit.ny = dy / d; hit.nz = dz / d; hit.pen = s.r - d; }
        else { // centre inside the box: push out along the shallowest axis
          const ox = bx.hx + s.r - Math.abs(s.cx - bx.cx), oy = bx.hy + s.r - Math.abs(s.cy - bx.cy), oz = bx.hz + s.r - Math.abs(s.cz - bx.cz);
          hit.nx = hit.ny = hit.nz = 0;
          if (oy <= ox && oy <= oz) { hit.ny = s.cy >= bx.cy ? 1 : -1; hit.pen = oy; } else if (ox <= oz) { hit.nx = s.cx >= bx.cx ? 1 : -1; hit.pen = ox; } else { hit.nz = s.cz >= bx.cz ? 1 : -1; hit.pen = oz; }
        }
        if (flip) { hit.nx = -hit.nx; hit.ny = -hit.ny; hit.nz = -hit.nz; }
        return true;
      }
      const ox = a.hx + b.hx - Math.abs(a.cx - b.cx); if (ox <= 0) return false;
      const oy = a.hy + b.hy - Math.abs(a.cy - b.cy); if (oy <= 0) return false;
      const oz = a.hz + b.hz - Math.abs(a.cz - b.cz); if (oz <= 0) return false;
      // decide the side from where the shapes were at the start of the step (no tunnelling through thin floors)
      hit.nx = hit.ny = hit.nz = 0;
      if (oy <= ox && oy <= oz) { hit.ny = sa.cy - sb.cy + (a.cy - b.cy) * 0.001 >= 0 ? 1 : -1; hit.pen = oy; }
      else if (ox <= oz) { hit.nx = a.cx - b.cx >= 0 ? 1 : -1; hit.pen = ox; }
      else { hit.nz = a.cz - b.cz >= 0 ? 1 : -1; hit.pen = oz; }
      return true;
    }
    function dyn(col) { return col.body && !col.body.rb.isKinematic && active(col.body.o) ? col.body : null; }
    function resolve(ca, cb) {
      const ba = dyn(ca), bb = dyn(cb);
      const ia = ba ? 1 / Math.max(0.001, ba.rb.mass) : 0, ib = bb ? 1 / Math.max(0.001, bb.rb.mass) : 0, tot = ia + ib;
      if (!tot) return 0;
      const nx = hit.nx, ny = hit.ny, nz = hit.nz;
      const corr = (Math.max(hit.pen - 0.001, 0) / tot) * 0.85;
      if (ba) { ba.pos.x += nx * corr * ia; ba.pos.y += ny * corr * ia; ba.pos.z += nz * corr * ia; }
      if (bb) { bb.pos.x -= nx * corr * ib; bb.pos.y -= ny * corr * ib; bb.pos.z -= nz * corr * ib; }
      const vax = ba ? ba.vel.x : 0, vay = ba ? ba.vel.y : 0, vaz = ba ? ba.vel.z : 0, vbx = bb ? bb.vel.x : 0, vby = bb ? bb.vel.y : 0, vbz = bb ? bb.vel.z : 0;
      const rx = vax - vbx, ry = vay - vby, rz = vaz - vbz, vn = rx * nx + ry * ny + rz * nz;
      let impact = 0;
      if (vn < 0) {
        impact = -vn;
        const bnc = Math.max(ca.body ? ca.body.rb.bounciness : 0, cb.body ? cb.body.rb.bounciness : 0);
        const e = impact > 1.0 ? bnc : 0;
        const j = (-(1 + e) * vn) / tot;
        if (ba) { ba.vel.x += nx * j * ia; ba.vel.y += ny * j * ia; ba.vel.z += nz * j * ia; }
        if (bb) { bb.vel.x -= nx * j * ib; bb.vel.y -= ny * j * ib; bb.vel.z -= nz * j * ib; }
        // Coulomb friction (Unity's default combine: average)
        const tx = rx - nx * vn, ty = ry - ny * vn, tz = rz - nz * vn, tl = Math.hypot(tx, ty, tz);
        if (tl > 1e-5) {
          const mu = ((ca.body ? ca.body.rb.friction : 0.6) + (cb.body ? cb.body.rb.friction : 0.6)) / 2;
          const jt = Math.min(tl / tot, mu * j);
          if (ba) { ba.vel.x -= (tx / tl) * jt * ia; ba.vel.y -= (ty / tl) * jt * ia; ba.vel.z -= (tz / tl) * jt * ia; }
          if (bb) { bb.vel.x += (tx / tl) * jt * ib; bb.vel.y += (ty / tl) * jt * ib; bb.vel.z += (tz / tl) * jt * ib; }
        }
      }
      if (ny > 0.55 && ba) { ba.grounded = true; ba.groundedAt = stepNo; }
      if (ny < -0.55 && bb) { bb.grounded = true; bb.groundedAt = stepNo; }
      return impact;
    }
    function setWorldPos(node, p) {
      if (node.parent && node.parent !== W.root) { _c.copy(p); node.parent.worldToLocal(_c); node.position.copy(_c); } else node.position.copy(p);
      node.updateMatrixWorld(true);
    }
    function contactEvent(ca, cb, impact, trig) {
      const key = ca.o.id < cb.o.id ? ca.o.id + "|" + cb.o.id : cb.o.id + "|" + ca.o.id;
      const last = contacts.get(key); contacts.set(key, stepNo);
      if (last != null && stepNo - last <= 8) return;
      if (trig) { onTrigger(ca, cb); onTrigger(cb, ca); return; }
      const now = sim.time; if (now - lastBudget > 1) { lastBudget = now; logBudget = 12; }
      if (!dyn(ca) && dyn(cb)) { const t = ca; ca = cb; cb = t; }
      if (impact > 1.0 && logBudget > 0) { logBudget--; log("log", "OnCollisionEnter: " + ca.o.name + " hit " + cb.o.name + " (" + impact.toFixed(1) + " m/s)", "Physics"); }
    }
    function onTrigger(self, other) {
      scripts.forEach((s) => { if (s.o === self.o && RUN[s.c.type] && RUN[s.c.type].trigger && active(s.o)) RUN[s.c.type].trigger(s, other.o); });
    }

    // ---- built-in scripts ----
    const mainCam = () => W.mainCamera();
    const RUN = {
      rotator: {
        update(s, dt) {
          const sp = s.c.speed, n = s.e.node;
          if (s.c.space === "World") { n.rotateOnWorldAxis(_ax.set(0, 0, 1), sp[2] * DEG * dt); n.rotateOnWorldAxis(_ax.set(1, 0, 0), sp[0] * DEG * dt); n.rotateOnWorldAxis(_ax.set(0, 1, 0), sp[1] * DEG * dt); }
          else { n.rotateZ(sp[2] * DEG * dt); n.rotateX(sp[0] * DEG * dt); n.rotateY(sp[1] * DEG * dt); }
        },
      },
      bobber: {
        start(s) { s.st.base = s.e.node.position.y; s.st.t = 0; },
        update(s, dt) { s.st.t += dt; s.e.node.position.y = s.st.base + Math.sin(s.st.t * s.c.frequency * Math.PI * 2) * s.c.amplitude; },
      },
      player: {
        start(s) { s.st.spawn = s.e.node.position.clone(); s.st.yaw = s.e.node.rotation.y; log("log", "PlayerController: move with WASD / arrow keys" + (touchCapable() ? " or the on-screen pad" : "") + ", Space to jump.", "PlayerController.cs:14"); },
        fixed(s, dt) {
          const inp = host.input ? host.input() : { x: 0, z: 0, jump: false }, n = s.e.node, b = s.e.body;
          let x = inp.x || 0, z = inp.z || 0; const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; }
          const ce = mainCam(); const f = _f.set(0, 0, 1);
          if (ce && ce.cam) { ce.cam.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, 1); f.normalize(); }
          const r = _r.crossVectors(f, UP).normalize();
          const mx = r.x * x + f.x * z, mz = r.z * x + f.z * z;
          const sp = s.c.speed;
          if (b && !b.rb.isKinematic) {
            b.vel.x = mx * sp; b.vel.z = mz * sp;
            if (inp.jump && stepNo - b.groundedAt <= 2 && b.vel.y <= 0.5) { b.vel.y = s.c.jumpForce; b.groundedAt = -99; }
          } else { n.position.x += mx * sp * dt; n.position.z += mz * sp * dt; }
          if (mx * mx + mz * mz > 0.0025) {
            const want = Math.atan2(mx, mz); let d = want - s.st.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
            const maxStep = s.c.turnSpeed * DEG * dt; s.st.yaw += clamp(d, -maxStep, maxStep); n.rotation.set(0, s.st.yaw, 0, "YXZ");
          }
        },
        update(s) {
          const p = s.e.node.getWorldPosition(_v);
          if (p.y < -25) {
            s.e.node.position.copy(s.st.spawn); if (s.e.body) s.e.body.vel.set(0, 0, 0);
            log("warn", s.o.name + " fell out of the world and was respawned.", "PlayerController.cs:41");
          }
        },
      },
      follow: {
        start(s) { if (!s.c.target || !W.nodes.get(s.c.target)) log("warn", "FollowCamera on " + s.o.name + ": no Target assigned.", "FollowCamera.cs:12"); },
        late(s, dt) {
          const t = s.c.target && W.nodes.get(s.c.target); if (!t) return;
          const tp = t.node.getWorldPosition(_v), n = s.e.node;
          const goal = _g.set(tp.x + s.c.offset[0], tp.y + s.c.offset[1], tp.z + s.c.offset[2]);
          const k = s.c.smoothing > 0 ? 1 - Math.exp(-s.c.smoothing * dt) : 1;
          n.position.lerp(goal, s.st.snapped ? k : 1); s.st.snapped = true;
          if (s.c.lookAt) { n.updateMatrixWorld(true); n.lookAt(tp); }
        },
      },
      collectible: {
        start(s) { sim.coins++; },
        trigger(s, other) {
          if (s.st.done) return;
          const isPlayer = other.tag === "Player" || !!comp(other, "player");
          if (!isPlayer) return;
          s.st.done = true; s.o.active = false; s.e.node.visible = false; sim.collected++;
          log("log", "Collected " + s.o.name + " (" + sim.collected + "/" + sim.coins + ")", "Collectible.cs:11");
          if (sim.collected >= sim.coins) log("log", "All " + sim.coins + " collectibles found. You win!", "Collectible.cs:14");
          if (host.changed) host.changed(s.o);
        },
      },
    };
    const _ax = new T.Vector3(), _f = new T.Vector3(), _r = new T.Vector3(), _g = new T.Vector3();
    function hud() {
      const t = sim.coins ? "Coins " + sim.collected + " / " + sim.coins : "";
      if (t !== sim.hudText) { sim.hudText = t; if (host.hud) host.hud(t); }
    }

    sim.start = function () {
      W.scene.updateMatrixWorld(true);
      scripts.forEach((s) => { if (active(s.o) && RUN[s.c.type] && RUN[s.c.type].start) { try { RUN[s.c.type].start(s); } catch (e) { log("error", e.message, s.c.type); } } s.started = true; });
      hud();
    };
    sim.fixed = function (dt) {
      stepNo++;
      W.scene.updateMatrixWorld(true);
      scripts.forEach((s) => { if (active(s.o) && RUN[s.c.type] && RUN[s.c.type].fixed) RUN[s.c.type].fixed(s, dt); });
      W.scene.updateMatrixWorld(true);
      bodies.forEach((b) => {
        b.e.node.getWorldPosition(b.pos); b.prev.copy(b.pos); b.grounded = false;
        if (!active(b.o) || b.rb.isKinematic) return;
        if (b.rb.useGravity) b.vel.y += GRAVITY * dt;
        if (b.rb.drag > 0) b.vel.multiplyScalar(1 / (1 + b.rb.drag * dt));
        if (b.vel.y < -60) b.vel.y = -60;
        b.pos.addScaledVector(b.vel, dt);
      });
      const live = cols.filter((c) => active(c.o));
      live.forEach(shape);
      for (let it = 0; it < 6; it++) {
        for (let i = 0; i < live.length; i++) {
          const ca = live[i];
          for (let j = i + 1; j < live.length; j++) {
            const cb = live[j];
            if (ca.body && ca.body === cb.body) continue;
            const da = dyn(ca), db = dyn(cb);
            const trig = ca.trig || cb.trig;
            if (!da && !db && !(trig && (ca.body || cb.body))) continue;
            cur(ca, A); cur(cb, B);
            if (!collide(A, B, ca.sh, cb.sh)) continue;
            if (trig) { if (it === 0) contactEvent(ca, cb, 0, true); continue; }
            const imp = resolve(ca, cb);
            if (it === 0) contactEvent(ca, cb, imp, false);
          }
        }
      }
      bodies.forEach((b) => {
        if (!active(b.o) || b.rb.isKinematic) return;
        if (b.sphere && b.grounded) { // roll
          const hv = Math.hypot(b.vel.x, b.vel.z), r = b.sphere.sh.r;
          if (hv > 0.01 && r > 0) { _ax.set(b.vel.z, 0, -b.vel.x).normalize(); b.e.node.rotateOnWorldAxis(_ax, (hv * dt) / r); }
        }
        setWorldPos(b.e.node, b.pos);
      });
      sim.time += dt;
    };
    sim.update = function (dt) {
      scripts.forEach((s) => { if (active(s.o) && RUN[s.c.type] && RUN[s.c.type].update) RUN[s.c.type].update(s, dt); });
      W.scene.updateMatrixWorld(true);
      scripts.forEach((s) => { if (active(s.o) && RUN[s.c.type] && RUN[s.c.type].late) RUN[s.c.type].late(s, dt); });
      sim.frame++; hud();
    };
    sim.tick = function (dt) {
      sim.acc += Math.min(dt, 0.1); let n = 0;
      while (sim.acc >= FIXED && n < 6) { sim.fixed(FIXED); sim.acc -= FIXED; n++; }
      if (n >= 6) sim.acc = 0;
      sim.update(dt);
    };
    sim.step = function () { sim.fixed(FIXED); sim.update(FIXED); };
    sim.counts = () => ({ bodies: bodies.length, colliders: cols.length, scripts: scripts.length });
    sim.dispose = function () { W.nodes.forEach((e) => { delete e.body; }); contacts.clear(); };
    return sim;
  }

  // =====================================================================
  //  Virtual file system helpers
  // =====================================================================
  function ensureFolder(path) {
    if (window.FilesHelper && FilesHelper.ensureFolder) { try { const r = FilesHelper.ensureFolder(path.slice()); if (r) return r; } catch (e) {} }
    let ch = window.VFS ? VFS.ensure() : null; if (!ch) return {};
    for (const seg of path) { if (!ch[seg] || ch[seg].type !== "folder") ch[seg] = { type: "folder", children: {}, created: Date.now() }; ch = ch[seg].children || (ch[seg].children = {}); }
    return ch;
  }
  function peekFolder(path) {
    try { let ch = window.VFS ? VFS.ensure() : null; for (const seg of path) { if (!ch || !ch[seg] || ch[seg].type !== "folder") return null; ch = ch[seg].children; } return ch; } catch (e) { return null; }
  }
  function nodeAt(path) { const kids = peekFolder(path.slice(0, -1)); return kids ? kids[path[path.length - 1]] || null : null; }
  function vfsChanged() { saveState(); try { window.dispatchEvent(new CustomEvent("vfs-change", { detail: { source: "unity" } })); } catch (e) {} }
  function writeText(path, content, extra) {
    const kids = ensureFolder(path.slice(0, -1)), name = path[path.length - 1], prev = kids[name];
    let size = content.length; try { size = new Blob([content]).size; } catch (e) {}
    kids[name] = Object.assign({ type: "file", kind: "text", mime: "application/json", size, ts: Date.now(), created: (prev && prev.created) || Date.now(), content }, extra || {});
    return kids[name];
  }
  async function readText(node) {
    if (!node) return null;
    if (typeof node.content === "string") return node.content;
    if (node.blob && window.VFS && VFS.getBlob) { try { const b = await VFS.getBlob(node.blob); if (b) return await b.text(); } catch (e) {} }
    return null;
  }
  const sceneFilePath = (proj) => PROJ_ROOT.concat([proj, "Assets", "Scenes", "SampleScene.unity"]);
  function sceneJson(projName, sc) { return JSON.stringify({ format: "unity-web-scene", version: 1, editor: VERSION, project: projName, saved: new Date().toISOString(), scene: sc }); }
  function parseSceneFile(text) {
    try { const j = JSON.parse(text); const sc = normScene(j && j.scene ? j.scene : j); if (!sc) return null; return { project: safeName(j.project) || null, scene: sc }; } catch (e) { return null; }
  }
  function notify(title, body, onClick) { try { if (window.Notify) Notify.show({ icon: Icon.mini("unity", "Unity"), title: esc(title), body: esc(body), onClick }); } catch (e) {} }
  function openFolder(path) { try { if (window.FilesHelper && FilesHelper.open) FilesHelper.open(path.slice()); else { window.FilesStartPath = path.slice(); WM.open("fileexplorer"); } } catch (e) {} }
  function taskbarHeight() { const t = document.querySelector(".taskbar"); if (!t || !t.offsetHeight || getComputedStyle(t).display === "none") return 0; const r = t.getBoundingClientRect(); return r.top > innerHeight / 2 ? Math.min(120, Math.max(0, Math.round(innerHeight - r.top))) : 0; }
  function topWindow() { let top = null, z = -Infinity; document.querySelectorAll(".win").forEach((w) => { if (w.style.display === "none" || !w.offsetWidth) return; const zz = +w.style.zIndex || 0; if (zz >= z) { z = zz; top = w; } }); return top; }
  // Keep a window usable on tablets: a maximized window's bottom row stays clear of a floating taskbar (the WM only
  // reserves 48 px), and after a rotation a restored window that no longer fits is maximized / pulled back on-screen.
  function fitKeeper(win, inner, onTouchTooBig) {
    let safe = -1, t = 0;
    function fit() {
      if (!win.isConnected || win.style.display === "none") return;
      if (!win.classList.contains("maximized") && !win.classList.contains("wx-snapped")) {
        const r = win.getBoundingClientRect(), availH = innerHeight - taskbarHeight();
        if (r.width > innerWidth + 1 || r.height > availH + 1) {
          if (coarse() && onTouchTooBig) onTouchTooBig();
          else { const w = Math.max(320, Math.min(r.width, innerWidth - 16)), h = Math.max(300, Math.min(r.height, availH - 16)); Object.assign(win.style, { width: w + "px", height: h + "px", left: Math.max(0, Math.round((innerWidth - w) / 2)) + "px", top: Math.max(0, Math.min(r.top, availH - h)) + "px" }); }
        } else if (r.right > innerWidth || r.bottom > innerHeight) { win.style.left = Math.max(0, Math.min(r.left, innerWidth - r.width)) + "px"; win.style.top = Math.max(0, Math.min(r.top, innerHeight - taskbarHeight() - r.height)) + "px"; }
      }
      let b = 0;
      if (win.classList.contains("maximized")) {
        const tb = document.querySelector(".taskbar");
        if (tb && tb.offsetHeight && getComputedStyle(tb).display !== "none") { const tr = tb.getBoundingClientRect(), wr = win.getBoundingClientRect(); if (tr.top > wr.top + 100) b = clamp(Math.round(wr.bottom - tr.top), 0, 110); }
      }
      if (b !== safe) { safe = b; inner.style.bottom = b + "px"; }
    }
    const soon = () => { clearTimeout(t); t = setTimeout(fit, 120); };
    window.addEventListener("resize", soon);
    let ro = null; try { ro = new ResizeObserver(soon); ro.observe(win); } catch (e) {}
    const mo = new MutationObserver(soon); mo.observe(win, { attributes: true, attributeFilter: ["class"] });
    setTimeout(fit, 0);
    return { fit, dispose() { clearTimeout(t); window.removeEventListener("resize", soon); if (ro) ro.disconnect(); mo.disconnect(); } };
  }
  const winShown = (win) => !!(win && win.isConnected && win.style.display !== "none" && win.offsetWidth > 0 && !document.hidden);

  // =====================================================================
  //  Game input: keyboard (WASD / arrows / Space) + on-screen joystick for touch screens
  // =====================================================================
  function makeInput(isActive) {
    const keys = new Set(), touch = { x: 0, z: 0, jump: false };
    const MAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", Space: "j" };
    const down = (e) => {
      if (!isActive() || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const k = MAP[e.code]; if (!k) return; keys.add(k); e.preventDefault(); e.stopPropagation();
    };
    const up = (e) => { const k = MAP[e.code]; if (k) keys.delete(k); };
    const blur = () => keys.clear();
    window.addEventListener("keydown", down, true); window.addEventListener("keyup", up, true); window.addEventListener("blur", blur);
    return {
      touch,
      state() {
        const x = (keys.has("r") ? 1 : 0) - (keys.has("l") ? 1 : 0) + touch.x, z = (keys.has("f") ? 1 : 0) - (keys.has("b") ? 1 : 0) + touch.z;
        return { x: clamp(x, -1, 1), z: clamp(z, -1, 1), jump: keys.has("j") || touch.jump };
      },
      clear() { keys.clear(); touch.x = touch.z = 0; touch.jump = false; },
      dispose() { window.removeEventListener("keydown", down, true); window.removeEventListener("keyup", up, true); window.removeEventListener("blur", blur); keys.clear(); },
    };
  }
  function touchPad(host, input) {
    const pad = el(`<div class="uty-pad" aria-hidden="true">
      <div class="uty-stick"><span class="uty-arr u">${ic("dpad", 14)}</span><span class="uty-arr r">${ic("dpad", 14)}</span><span class="uty-arr d">${ic("dpad", 14)}</span><span class="uty-arr l">${ic("dpad", 14)}</span><i class="uty-knob"></i></div>
      <button class="uty-jump" type="button" tabindex="-1">${ic("jump", 22)}<span>Jump</span></button></div>`);
    host.appendChild(pad);
    const stick = pad.querySelector(".uty-stick"), knob = pad.querySelector(".uty-knob"), jump = pad.querySelector(".uty-jump");
    let sid = null;
    const setKnob = (e) => {
      const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, R = r.width / 2;
      let dx = (e.clientX - cx) / R, dy = (e.clientY - cy) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      input.touch.x = Math.abs(dx) < 0.15 ? 0 : dx; input.touch.z = Math.abs(dy) < 0.15 ? 0 : -dy;
      knob.style.transform = `translate(${dx * R * 0.6}px, ${dy * R * 0.6}px)`;
    };
    const reset = () => { sid = null; input.touch.x = input.touch.z = 0; knob.style.transform = ""; };
    stick.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); sid = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch (er) {} setKnob(e); });
    stick.addEventListener("pointermove", (e) => { if (e.pointerId === sid) setKnob(e); });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => stick.addEventListener(t, (e) => { if (e.pointerId === sid) reset(); }));
    jump.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); input.touch.jump = true; jump.classList.add("on"); try { jump.setPointerCapture(e.pointerId); } catch (er) {} });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach((t) => jump.addEventListener(t, () => { input.touch.jump = false; jump.classList.remove("on"); }));
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
    return { el: pad, show(v) { pad.style.display = v ? "" : "none"; if (!v) reset(); } };
  }

  // =====================================================================
  //  Built player ("Build And Run"): the scene running full-window in its own sim window
  // =====================================================================
  const players = new Set();
  async function runPlayer(sceneData, projName) {
    const ref = WM.createWindow({ title: projName, icon: Icon.mini("unity", "Unity"), width: Math.max(360, Math.min(960, innerWidth - 40)), height: Math.max(300, Math.min(600, innerHeight - taskbarHeight() - 40)), appId: "unity-player", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("uty-pwin"); body.classList.add("uty-host");
    if (coarse() || innerWidth < 900) { try { const mx = win.querySelector(".win-controls .max"); if (mx) mx.click(); } catch (e) {} }
    body.innerHTML = `<div class="uty-player"><canvas class="uty-pcanvas"></canvas><div class="uty-hud"></div><div class="uty-nocam" hidden><b>Display 1</b><span>No cameras rendering</span></div>
      <div class="uty-splash"><div class="uty-splash-in">${LOGO(64)}<div class="uty-splash-t"><small>Made with</small><b>unity</b></div></div></div></div>`;
    const P = body.querySelector(".uty-player"), canvas = P.querySelector("canvas"), hudEl = P.querySelector(".uty-hud"), nocam = P.querySelector(".uty-nocam"), splash = P.querySelector(".uty-splash");
    let closed = false, raf = 0, hidT = 0, last = 0, W = null, sim = null, renderer = null, ro = null, started = false;
    const isActive = () => !closed && topWindow() === win;
    const input = makeInput(isActive);
    const pad = touchPad(P, input); pad.show(false);
    const me = { win, close: () => ref.close() }; players.add(me);
    const keeper = fitKeeper(win, P, () => { try { const mx = win.querySelector(".win-controls .max"); if (mx && !win.classList.contains("maximized")) mx.click(); } catch (e) {} });
    function cleanup() {
      if (closed) return; closed = true; players.delete(me);
      cancelAnimationFrame(raf); clearTimeout(hidT); input.dispose(); keeper.dispose();
      try { if (ro) ro.disconnect(); } catch (e) {}
      try { if (sim) sim.dispose(); if (W) W.dispose(); } catch (e) {}
      try { if (renderer) { renderer.dispose(); renderer.forceContextLoss && renderer.forceContextLoss(); } } catch (e) {}
      W = sim = renderer = null;
    }
    win.addEventListener("wm-cleanup", cleanup);
    const T = await waitThree();
    if (closed) return;
    if (!T) { splash.innerHTML = `<div class="uty-err">The 3D engine (Three.js) did not load. Check your connection and try again.</div>`; return; }
    try { renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }); }
    catch (e) { splash.innerHTML = `<div class="uty-err">WebGL is not available on this device.</div>`; return; }
    renderer.setPixelRatio(pixelRatio()); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    const sc = normScene(clone(sceneData));
    W = makeWorld(T, sc, { renderer, editor: false, quality: coarse() ? "low" : "high" });
    sim = makeSim(W, { log: () => {}, input: () => input.state(), hud: (t) => { hudEl.textContent = t; hudEl.style.display = t ? "" : "none"; } });
    const hasPlayer = sc.objects.some((o) => comp(o, "player"));
    let size = [0, 0];
    function resize() { const w = P.clientWidth, h = P.clientHeight; if (!w || !h || (w === size[0] && h === size[1])) return; size = [w, h]; renderer.setSize(w, h, false); }
    ro = new ResizeObserver(() => { resize(); }); ro.observe(P);
    function frame(now) {
      raf = 0; if (closed) return;
      if (!winShown(win)) { last = 0; hidT = setTimeout(() => { hidT = 0; if (!closed) raf = requestAnimationFrame(frame); }, 400); return; }
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
      resize();
      if (started) sim.tick(dt);
      const ce = W.mainCamera();
      nocam.hidden = !!ce;
      if (ce) { W.prepareCamera(ce, size[0] / Math.max(1, size[1])); renderer.render(W.scene, ce.cam); }
      else { renderer.setClearColor(0x000000, 1); renderer.clear(); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    setTimeout(() => { if (closed) return; splash.classList.add("out"); started = true; sim.start(); if (hasPlayer && touchCapable()) pad.show(true); setTimeout(() => { if (!closed) splash.remove(); }, 600); }, 1400);
    return me;
  }

  // =====================================================================
  //  The app window: Unity Hub, then the Editor (single instance)
  // =====================================================================
  const TPL = {
    core: { name: "3D Core", sub: "Core", desc: "This is an empty 3D project that uses Unity's built-in renderer. It comes with a Main Camera, a Directional Light and a ground plane, ready for your first GameObjects.",
      art: `<svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="utyS1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f8fd1"/><stop offset=".62" stop-color="#c9d6e4"/><stop offset=".62" stop-color="#6d6d6d"/><stop offset="1" stop-color="#4b4b4b"/></linearGradient></defs><rect width="160" height="96" fill="url(#utyS1)"/><g stroke="#8a8a8a" stroke-width=".6" opacity=".8"><path d="M0 70h160M0 80h160M-20 96L60 60M30 96L80 60M80 96L100 60M130 96L120 60M180 96L140 60"/></g><path d="M70 62l12-7 12 7-12 7z" fill="#e8e8e8"/><path d="M70 62v12l12 7V69z" fill="#bdbdbd"/><path d="M94 62v12l-12 7V69z" fill="#9c9c9c"/><circle cx="128" cy="22" r="6" fill="#ffe9a8"/></svg>` },
    sample: { name: "3D Sample", sub: "Sample", desc: "A small playable scene: a player capsule with a Rigidbody and Player Controller, a follow camera, stacks of crates to push, a bouncy ball and spinning coins to collect. Press Play to try it.",
      art: `<svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="utyS2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f8fd1"/><stop offset=".55" stop-color="#c9d6e4"/><stop offset=".55" stop-color="#7f8f78"/><stop offset="1" stop-color="#5d6b57"/></linearGradient></defs><rect width="160" height="96" fill="url(#utyS2)"/><g stroke="#46523f" stroke-width=".6" opacity=".7"><path d="M0 66h160M0 78h160M-30 96L55 53M25 96L78 53M80 96L100 53M135 96L122 53M190 96L146 53"/></g><rect x="22" y="56" width="16" height="16" fill="#c98a3b" stroke="#7a5020"/><rect x="38" y="56" width="16" height="16" fill="#b97b30" stroke="#7a5020"/><rect x="30" y="40" width="16" height="16" fill="#d29445" stroke="#7a5020"/><rect x="74" y="50" width="12" height="26" rx="6" fill="#2f80ed"/><circle cx="112" cy="52" r="5" fill="#ffc933" stroke="#a57800"/><circle cx="128" cy="60" r="5" fill="#ffc933" stroke="#a57800"/><circle cx="58" cy="40" r="7" fill="#e5484d"/><rect x="118" y="66" width="30" height="12" fill="#9b7bd8"/></svg>` },
  };
  let inst = null;

  function open(opt) {
    if (inst && inst.win.isConnected) { inst.focus(); if (opt && opt.node) inst.openNode(opt.name, opt.node); return inst.api; }
    const tbH = taskbarHeight(), availH = innerHeight - tbH;
    const Wd = Math.max(360, Math.min(1320, innerWidth - 16)), Hd = Math.max(420, Math.min(840, availH - 16));
    const left = Math.max(0, Math.round((innerWidth - Wd) / 2)), top = Math.max(0, Math.min(20, Math.round((availH - Hd) / 2)));
    const ref = WM.createWindow({ title: "Unity Hub", icon: Icon.mini("unity", "Unity"), width: Wd, height: Hd, left, top, appId: "unity", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("uty-win"); body.classList.add("uty-host");
    const maximize = () => { try { if (win.classList.contains("maximized")) return; const mx = win.querySelector(".win-controls .max"); if (mx && !mx.disabled) mx.click(); } catch (e) {} };
    if (coarse() || innerWidth < 1000 || availH < 640) maximize();
    const root = el(`<div class="uty-app${coarse() ? " uty-touch" : ""}"></div>`); body.appendChild(root);
    let closed = false, editor = null, busy = false;
    const keeper = fitKeeper(win, root, maximize);
    const sd = store();
    function setTitle(t) { try { const x = win.querySelector(".win-titlebar .t-text"); if (x) x.textContent = t; } catch (e) {} }
    const ctx = {
      root, win, setTitle, sd,
      isActive: () => !closed && topWindow() === win,
      shown: () => !closed && winShown(win),
      closed: () => closed,
      toHub: () => { closeEditor(); showHub(); },
      newProject: () => { closeEditor(); showNew(); },
      closeWindow: () => ref.close(),
    };
    function closeEditor() { if (editor) { try { editor.dispose(); } catch (e) {} editor = null; } }
    function cleanup() {
      if (closed) return;
      try { if (editor) editor.persistNow(); } catch (e) {}
      closed = true; closeEditor(); keeper.dispose();
      document.removeEventListener("keydown", hubKey);
      if (inst === me) inst = null;
    }
    win.addEventListener("wm-cleanup", cleanup);

    // ---------------- Hub ----------------
    const recentList = () => store().recent.filter((r) => r && typeof r.name === "string");
    function touchRecent(name, tpl) {
      const s = store(); const r = s.recent.filter((x) => x && x.name !== name);
      const prev = s.recent.find((x) => x && x.name === name);
      r.unshift({ name, ts: Date.now(), tpl: tpl || (prev && prev.tpl) || "core" }); s.recent = r.slice(0, 30); saveState();
    }
    function projectExists(name) { return !!nodeAt(sceneFilePath(name)) || !!(store().session && store().session.name === name); }
    function hubShell(page) {
      return `<div class="uty-hub">
        <aside class="uty-hub-side">
          <div class="uty-hub-brand">${LOGO(22)}<b>unity</b><span>hub</span></div>
          <nav>${[["projects", "cube", "Projects"], ["installs", "download", "Installs"], ["learn", "learn", "Learn"], ["community", "people", "Community"]].map((p) => `<button data-page="${p[0]}" class="${p[0] === page ? "on" : ""}">${ic(p[1], 16)}<span>${p[2]}</span></button>`).join("")}</nav>
          <div class="uty-hub-foot"><span class="uty-hub-av">${ic("user", 14)}</span><span>Personal</span></div>
        </aside>
        <main class="uty-hub-main"></main></div>`;
    }
    let hubPage = "projects";
    function showHub(page) {
      if (closed) return;
      hubPage = page || hubPage || "projects";
      setTitle("Unity Hub");
      root.className = "uty-app uty-mode-hub" + (coarse() ? " uty-touch" : "");
      root.innerHTML = hubShell(hubPage);
      root.querySelectorAll(".uty-hub-side nav button").forEach((b) => (b.onclick = () => showHub(b.dataset.page)));
      const main = root.querySelector(".uty-hub-main");
      if (hubPage === "projects") hubProjects(main);
      else if (hubPage === "installs") {
        main.innerHTML = `<div class="uty-hub-head"><h1>Installs</h1><span class="uty-grow"></span><button class="uty-hbtn" disabled>Locate</button><button class="uty-hbtn primary" data-a="add">Install Editor</button></div>
          <div class="uty-inst"><div class="uty-inst-ic">${LOGO(40, true)}</div><div class="uty-inst-t"><b>Unity 6 <span class="uty-lts">LTS</span></b><span>${VERSION}</span><small>Documents\\Unity\\Hub\\Editor\\${VERSION}</small><div class="uty-chips"><span>Windows Build Support</span><span>WebGL Build Support</span><span>Documentation</span></div></div><button class="uty-ibtn" title="Settings">${ic("gear", 16)}</button></div>`;
        main.querySelector('[data-a="add"]').onclick = () => modal("Install Unity Editor", `<p>Unity 6 (${VERSION}) LTS is the latest version and is already installed.</p>`, [{ t: "OK", primary: true }]);
      } else if (hubPage === "learn") {
        const cards = [["Roll-a-Ball", "Use Unity's Rigidbody physics to roll a ball and collect pickups.", "1 hour"], ["Essentials", "Get to know the Editor: the Scene view, Hierarchy and Inspector.", "2 hours"], ["Junior Programmer", "Write C# scripts that control GameObjects.", "40 hours"], ["Creative Core", "Lighting, materials, VFX and audio.", "60 hours"]];
        main.innerHTML = `<div class="uty-hub-head"><h1>Learn</h1></div><div class="uty-learn">${cards.map((c, i) => `<div class="uty-lcard"><div class="uty-lart" style="--h:${(i * 70 + 200) % 360}">${LOGO(34)}</div><b>${esc(c[0])}</b><p>${esc(c[1])}</p><small>${esc(c[2])}</small></div>`).join("")}</div>`;
        main.querySelectorAll(".uty-lcard").forEach((c) => (c.onclick = () => { showHub("projects"); setTimeout(showNew, 0); }));
      } else {
        main.innerHTML = `<div class="uty-hub-head"><h1>Community</h1></div><div class="uty-learn">${[["Unity Discussions", "Ask questions and share what you're making."], ["Unity Blog", "News, tips and deep dives from Unity."], ["Made with Unity", "Games and apps from creators around the world."]].map((c, i) => `<div class="uty-lcard"><div class="uty-lart" style="--h:${(i * 90 + 30) % 360}">${ic("people", 34)}</div><b>${esc(c[0])}</b><p>${esc(c[1])}</p></div>`).join("")}</div>`;
      }
    }
    function hubProjects(main) {
      main.innerHTML = `<div class="uty-hub-head"><h1>Projects</h1><span class="uty-grow"></span><button class="uty-hbtn" data-a="add">Add <span class="uty-caret">${ic("down", 12)}</span></button><button class="uty-hbtn primary" data-a="new">New project</button></div>
        <div class="uty-hub-search">${ic("search", 14)}<input type="search" placeholder="Search" aria-label="Search projects" spellcheck="false"></div>
        <div class="uty-hub-table" role="list"></div>`;
      const table = main.querySelector(".uty-hub-table"), q = main.querySelector("input");
      function paint() {
        const f = q.value.trim().toLowerCase(), s = store();
        const rows = recentList().filter((r) => !f || r.name.toLowerCase().indexOf(f) >= 0);
        table.innerHTML = `<div class="uty-hub-th"><span></span><span>Name</span><span>Modified ${ic("down", 10)}</span><span class="uty-hide-n">Editor version</span><span></span></div>`;
        if (!rows.length) {
          table.appendChild(el(`<div class="uty-hub-empty">${LOGO(56)}<b>${f ? "No projects match your search" : "No projects yet"}</b><span>${f ? "" : "Create a new project to get started, or add one from Documents › Unity Projects."}</span>${f ? "" : '<button class="uty-hbtn primary">New project</button>'}</div>`));
          const nb = table.querySelector(".uty-hub-empty button"); if (nb) nb.onclick = showNew;
          return;
        }
        rows.forEach((r) => {
          const ok = projectExists(r.name), unsaved = s.session && s.session.name === r.name && s.session.dirty;
          const row = el(`<div class="uty-hub-row${ok ? "" : " missing"}" role="listitem" tabindex="0">
            <span class="uty-hub-star">${ic("cube", 18)}</span>
            <span class="uty-hub-nm"><b></b><small></small></span>
            <span class="uty-hub-mod">${esc(ago(r.ts))}${unsaved ? '<i class="uty-badge">Unsaved changes</i>' : ""}</span>
            <span class="uty-hub-ver uty-hide-n">${ok ? VERSION : '<span class="uty-warn-t">' + ic("warn", 12) + " Can't find project</span>"}</span>
            <button class="uty-ibtn uty-hub-more" title="More" aria-label="More">${ic("more", 16)}</button></div>`);
          row.querySelector("b").textContent = r.name;
          row.querySelector("small").textContent = "Documents\\Unity Projects\\" + r.name;
          row.onclick = (e) => { if (e.target.closest(".uty-hub-more")) return; openProject(r.name); };
          row.onkeydown = (e) => { if (e.key === "Enter") openProject(r.name); };
          row.querySelector(".uty-hub-more").onclick = (e) => {
            e.stopPropagation();
            const b = e.currentTarget.getBoundingClientRect();
            menu([{ label: "Show in Explorer", act: () => openFolder(PROJ_ROOT.concat(r.name)), disabled: !ok }, { label: "Remove project from list", act: () => { const s2 = store(); s2.recent = s2.recent.filter((x) => x.name !== r.name); saveState(); paint(); } }], { x: b.right - 200, y: b.bottom + 2 });
          };
          table.appendChild(row);
        });
      }
      q.oninput = paint; paint();
      main.querySelector('[data-a="new"]').onclick = showNew;
      main.querySelector('[data-a="add"]').onclick = (e) => {
        const b = e.currentTarget.getBoundingClientRect();
        menu([{ label: "Add project from disk", act: addFromDisk }], { x: b.left, y: b.bottom + 2 });
      };
      function addFromDisk() {
        const kids = peekFolder(PROJ_ROOT) || {};
        const names = Object.keys(kids).filter((n) => kids[n] && kids[n].type === "folder" && nodeAt(sceneFilePath(n)));
        const known = recentList().map((r) => r.name);
        const list = names.filter((n) => known.indexOf(n) < 0);
        const b = el(`<div class="uty-pick">${list.length ? list.map((n) => `<button class="uty-pick-it" data-n="${esc(n)}">${ic("folder", 16)}<span>${esc(n)}</span></button>`).join("") : `<p>No other Unity projects were found in Documents › Unity Projects.</p>`}</div>`);
        const m = modal("Add project from disk", b, [{ t: "Cancel" }]);
        b.querySelectorAll(".uty-pick-it").forEach((x) => (x.onclick = () => { m.close(); touchRecent(x.dataset.n); paint(); }));
      }
    }

    // ---------------- New project ----------------
    function uniqueProjectName(base) {
      const kids = peekFolder(PROJ_ROOT) || {}, taken = (n) => !!kids[n] || recentList().some((r) => r.name === n);
      if (!taken(base)) return base; let i = 1; while (taken(base + " (" + i + ")")) i++; return base + " (" + i + ")";
    }
    function showNew() {
      if (closed) return;
      setTitle("Unity Hub");
      root.className = "uty-app uty-mode-hub" + (coarse() ? " uty-touch" : "");
      let tpl = "core", cat = "all";
      root.innerHTML = `<div class="uty-np">
        <div class="uty-np-head"><button class="uty-ibtn uty-np-back" aria-label="Back">${ic("back", 16)}</button><h2>New project</h2><span class="uty-grow"></span><span class="uty-np-ver">Editor Version: <b>${VERSION} <span class="uty-lts">LTS</span></b></span></div>
        <div class="uty-np-body">
          <nav class="uty-np-cats">${[["all", "All templates"], ["core", "Core"], ["sample", "Sample"], ["learning", "Learning"]].map((c) => `<button data-c="${c[0]}" class="${c[0] === cat ? "on" : ""}">${c[1]}</button>`).join("")}</nav>
          <div class="uty-np-list"></div>
          <div class="uty-np-detail">
            <div class="uty-np-art"></div>
            <h3 class="uty-np-title"></h3><p class="uty-np-desc"></p>
            <div class="uty-np-set"><h4>PROJECT SETTINGS</h4>
              <label>Project name<input class="uty-np-name" type="text" maxlength="48" spellcheck="false" autocomplete="off"></label>
              <label>Location<input class="uty-np-loc" type="text" readonly value="Documents\\Unity Projects"></label>
              <p class="uty-np-err" hidden></p>
            </div>
          </div>
        </div>
        <div class="uty-np-foot"><span class="uty-grow"></span><button class="uty-hbtn" data-a="cancel">Cancel</button><button class="uty-hbtn primary" data-a="create">Create project</button></div></div>`;
      const nameIn = root.querySelector(".uty-np-name"), err = root.querySelector(".uty-np-err");
      nameIn.value = uniqueProjectName("My project");
      function paint() {
        const list = root.querySelector(".uty-np-list");
        const show = Object.keys(TPL).filter((k) => cat === "all" || k === cat);
        list.innerHTML = show.length ? "" : `<div class="uty-np-none">No templates in this category are installed.</div>`;
        show.forEach((k) => {
          const t = TPL[k];
          const c = el(`<button class="uty-tpl${k === tpl ? " on" : ""}" data-t="${k}"><span class="uty-tpl-art">${t.art}</span><span class="uty-tpl-t"><b>${esc(t.name)}</b><small>${esc(t.sub)}</small></span></button>`);
          c.onclick = () => { tpl = k; paint(); };
          c.ondblclick = () => { tpl = k; create(); };
          list.appendChild(c);
        });
        const t = TPL[tpl];
        root.querySelector(".uty-np-art").innerHTML = t.art;
        root.querySelector(".uty-np-title").textContent = t.name;
        root.querySelector(".uty-np-desc").textContent = t.desc;
      }
      root.querySelectorAll(".uty-np-cats button").forEach((b) => (b.onclick = () => { cat = b.dataset.c; root.querySelectorAll(".uty-np-cats button").forEach((x) => x.classList.toggle("on", x === b)); if (cat !== "all" && TPL[cat]) tpl = cat; paint(); }));
      root.querySelector(".uty-np-back").onclick = () => showHub("projects");
      root.querySelector('[data-a="cancel"]').onclick = () => showHub("projects");
      root.querySelector('[data-a="create"]').onclick = create;
      nameIn.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") create(); };
      paint();
      function create() {
        const n = safeName(nameIn.value);
        if (!n) { err.hidden = false; err.textContent = "Enter a project name."; return; }
        const kids = peekFolder(PROJ_ROOT) || {};
        if (kids[n] || recentList().some((r) => r.name === n)) { err.hidden = false; err.textContent = "A project named “" + n + "” already exists in this location."; return; }
        createProject(n, tpl);
      }
    }
    function progressOverlay(title) {
      const o = el(`<div class="uty-busy"><div class="uty-busy-box">${LOGO(40, true)}<b></b><div class="uty-bar"><i></i></div><small></small></div></div>`);
      o.querySelector("b").textContent = title; root.appendChild(o);
      return { set(p, t) { o.querySelector("i").style.width = Math.round(p * 100) + "%"; o.querySelector("small").textContent = t || ""; }, close() { o.remove(); } };
    }
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    async function createProject(name, tpl) {
      if (busy) return; busy = true;
      const pr = progressOverlay("Creating project “" + name + "”");
      const steps = ["Creating project folder…", "Importing assets…", "Compiling scripts…", "Opening scene…"];
      for (let i = 0; i < steps.length; i++) { pr.set((i + 0.5) / steps.length, steps[i]); await wait(coarse() ? 220 : 280); if (closed) return; }
      const sc = template(tpl === "sample" ? "sample" : "core");
      try {
        writeText(sceneFilePath(name), sceneJson(name, sc));
        writeText(PROJ_ROOT.concat([name, "ProjectSettings", "ProjectVersion.txt"]), "m_EditorVersion: " + VERSION + "\nm_EditorVersionWithRevision: " + VERSION + " (unity-web)\n", { mime: "text/plain" });
        vfsChanged();
      } catch (e) {}
      touchRecent(name, tpl);
      pr.set(1, "Done"); await wait(120); pr.close(); busy = false;
      startEditor({ name, scene: sc, dirty: false, fresh: true });
    }
    async function openProject(name, opts) {
      if (busy || closed) return; busy = true;
      const s = store();
      let scene = null, dirty = false;
      if (s.session && s.session.name === name && s.session.scene) { scene = normScene(s.session.scene); dirty = !!s.session.dirty; }
      if (!scene) {
        const node = nodeAt(sceneFilePath(name));
        const text = await readText(node);
        const p = text ? parseSceneFile(text) : null; scene = p && p.scene;
      }
      if (!scene) { busy = false; modal("Can't open project", `<p>The project “${esc(name)}” could not be found in Documents › Unity Projects. It may have been moved or deleted.</p>`, [{ t: "Remove from list", v: "rm" }, { t: "OK", primary: true }]).then((v) => { if (v === "rm") { s.recent = s.recent.filter((x) => x.name !== name); saveState(); showHub("projects"); } }); return; }
      const pr = progressOverlay("Opening project “" + name + "”");
      pr.set(0.4, "Loading scene…"); await wait(200); pr.set(0.9, "Compiling scripts…"); await wait(160); pr.close();
      busy = false; if (closed) return;
      touchRecent(name);
      startEditor({ name, scene, dirty }, opts);
    }
    async function startEditor(proj, opts) {
      closeEditor();
      root.className = "uty-app uty-mode-ed" + (coarse() ? " uty-touch" : "");
      root.innerHTML = `<div class="uty-loading">${LOGO(48, true)}<span>Loading the Unity Editor…</span></div>`;
      setTitle(proj.name + " - " + EDITOR_NAME);
      const T = await waitThree();
      if (closed) return;
      if (!T) { root.innerHTML = `<div class="uty-loading">${LOGO(48, true)}<span>The 3D engine (Three.js) did not load. Check your connection, then try again.</span><button class="uty-hbtn">Back to Hub</button></div>`; root.querySelector("button").onclick = () => showHub(); return; }
      let AD = null;
      try { AD = await loadAddons(); } catch (e) { AD = null; }
      if (closed) return;
      if (!AD) { root.innerHTML = `<div class="uty-loading">${LOGO(48, true)}<span>Some Editor modules could not be downloaded. Check your connection, then try again.</span><button class="uty-hbtn">Back to Hub</button></div>`; root.querySelector("button").onclick = () => showHub(); return; }
      try { editor = Editor(ctx, proj, T, AD); if (opts && opts.then) opts.then(editor); }
      catch (e) { console.error(e); root.innerHTML = `<div class="uty-loading">${LOGO(48, true)}<span>The Editor could not start: ${esc(e.message || e)}</span><button class="uty-hbtn">Back to Hub</button></div>`; root.querySelector("button").onclick = () => showHub(); }
    }
    ctx.openProject = openProject;

    // ---------------- shared popups (used by the Hub and the Editor) ----------------
    let menuEl = null, menuCleanup = null;
    function closeMenu() { if (menuCleanup) { const f = menuCleanup; menuCleanup = null; f(); } if (menuEl) { menuEl.remove(); menuEl = null; } }
    function menu(items, at, opts) {
      closeMenu(); opts = opts || {};
      const layer = root;
      const wrap = el(`<div class="uty-menus"></div>`);
      layer.appendChild(wrap); menuEl = wrap;
      const rootRect = root.getBoundingClientRect();
      function build(list, x, y, level) {
        const m = el(`<div class="uty-menu" role="menu"></div>`);
        list.forEach((it) => {
          if (it.sep) { m.appendChild(el(`<div class="uty-msep"></div>`)); return; }
          if (it.header) { m.appendChild(el(`<div class="uty-mhead">${esc(it.header)}</div>`)); return; }
          const b = el(`<button class="uty-mi${it.disabled ? " dis" : ""}${it.sub ? " has-sub" : ""}" role="menuitem"><span class="uty-mck">${it.checked ? ic("check", 12) : ""}</span><span class="uty-ml"></span><span class="uty-mk">${it.key ? esc(it.key) : ""}</span><span class="uty-ms">${it.sub ? ic("chevR", 10) : ""}</span></button>`);
          b.querySelector(".uty-ml").textContent = it.label;
          if (it.disabled) b.disabled = true;
          const openSub = () => {
            [...m.querySelectorAll(".uty-mi.open")].forEach((x) => x.classList.remove("open"));
            while (wrap.children.length > level + 1) wrap.lastChild.remove();
            if (!it.sub) return;
            b.classList.add("open");
            const r = b.getBoundingClientRect();
            build(typeof it.sub === "function" ? it.sub() : it.sub, r.right - rootRect.left - 2, r.top - rootRect.top - 4, level + 1);
          };
          b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") openSub(); });
          b.onclick = (e) => { e.stopPropagation(); if (it.disabled) return; if (it.sub) { openSub(); return; } closeMenu(); if (it.act) it.act(); };
          m.appendChild(b);
        });
        wrap.appendChild(m);
        // keep inside the app
        const W0 = root.clientWidth, H0 = root.clientHeight, mw = m.offsetWidth, mh = m.offsetHeight;
        if (x + mw > W0 - 4) x = level ? Math.max(4, x - mw - (wrap.children[level - 1] ? wrap.children[level - 1].offsetWidth : 0) + 6) : Math.max(4, W0 - mw - 4);
        if (y + mh > H0 - 4) y = Math.max(4, H0 - mh - 4);
        m.style.left = x + "px"; m.style.top = y + "px";
        return m;
      }
      build(items, at.x - rootRect.left, at.y - rootRect.top, 0);
      const onDown = (e) => { if (!wrap.contains(e.target) && !(opts.keep && opts.keep.contains(e.target))) closeMenu(); };
      const onKey = (e) => { if (e.key === "Escape") { e.stopPropagation(); closeMenu(); } };
      setTimeout(() => { if (menuEl === wrap) { document.addEventListener("pointerdown", onDown, true); document.addEventListener("keydown", onKey, true); } }, 0);
      menuCleanup = () => { document.removeEventListener("pointerdown", onDown, true); document.removeEventListener("keydown", onKey, true); if (opts.onClose) opts.onClose(); };
      return wrap;
    }
    let modalEl = null;
    function modal(title, content, buttons, opts) {
      opts = opts || {};
      let done = false, resolveFn;
      const p = new Promise((r) => (resolveFn = r));
      const mask = el(`<div class="uty-modal-mask"><div class="uty-modal${opts.wide ? " wide" : ""}" role="dialog" aria-modal="true"><div class="uty-modal-h"><span></span><button class="uty-ibtn" aria-label="Close">${ic("x", 14)}</button></div><div class="uty-modal-b"></div><div class="uty-modal-f"></div></div></div>`);
      mask.querySelector(".uty-modal-h span").textContent = title;
      const b = mask.querySelector(".uty-modal-b"); if (typeof content === "string") b.innerHTML = content; else if (content) b.appendChild(content);
      const f = mask.querySelector(".uty-modal-f");
      const finish = (v) => { if (done) return; done = true; mask.remove(); if (modalEl === mask) modalEl = null; resolveFn(v); };
      (buttons || [{ t: "OK", primary: true }]).forEach((bt) => { const x = el(`<button class="uty-hbtn${bt.primary ? " primary" : ""}${bt.danger ? " danger" : ""}"></button>`); x.textContent = bt.t; x.onclick = () => finish(typeof bt.v === "function" ? bt.v(b) : bt.v === undefined ? !!bt.primary : bt.v); f.appendChild(x); });
      if (!buttons || !buttons.length) f.remove();
      mask.querySelector(".uty-modal-h button").onclick = () => finish(null);
      mask.addEventListener("pointerdown", (e) => { if (e.target === mask && !opts.sticky) finish(null); });
      mask.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") finish(null); else if (e.key === "Enter" && e.target.tagName === "INPUT") { const pb = f.querySelector(".primary"); if (pb) pb.click(); } });
      root.appendChild(mask); modalEl = mask;
      const inp = b.querySelector("input"); if (inp && !coarse()) setTimeout(() => { inp.focus(); inp.select && inp.select(); }, 30);
      p.close = () => finish(null);
      return p;
    }
    function promptBox(title, label, value) {
      const b = el(`<div class="uty-prompt"><label><span></span><input type="text" maxlength="60" spellcheck="false" autocomplete="off"></label></div>`);
      b.querySelector("span").textContent = label; b.querySelector("input").value = value || "";
      return modal(title, b, [{ t: "Cancel", v: null }, { t: "OK", primary: true, v: (x) => x.querySelector("input").value.trim() || null }]);
    }
    ctx.menu = menu; ctx.closeMenu = closeMenu; ctx.modal = modal; ctx.promptBox = promptBox; ctx.isModal = () => !!modalEl; ctx.isMenu = () => !!menuEl;
    ctx.progress = progressOverlay;
    const hubKey = (e) => { if (!ctx.isActive() || editor) return; if (e.key === "Escape" && menuEl) closeMenu(); };
    document.addEventListener("keydown", hubKey);

    const api = {
      get editor() { return editor ? editor.api : null; },
      showHub: () => { closeEditor(); showHub("projects"); },
      newProject: (name, tpl) => createProject(uniqueProjectName(name || "My project"), tpl || "core"),
      openProject: (name) => openProject(name),
      close: () => ref.close(),
      win,
    };
    const me = {
      win, api,
      focus: () => { try { win.style.display = ""; ref.focus(); } catch (e) {} },
      openNode: (name, node) => openSceneNode(name, node),
    };
    async function openSceneNode(name, node) {
      const text = await readText(node); const p = text ? parseSceneFile(text) : null;
      if (!p) { notify("Unity", "“" + name + "” is not a valid Unity scene."); return; }
      const pname = p.project || safeName(name.replace(/\.unity$/i, "")) || "Imported Project";
      if (editor && editor.api.projectName === pname) { editor.api.focus && editor.api.focus(); return; }
      if (editor && editor.api.dirty) { const ok = await modal("Unsaved changes", `<p>Do you want to save the changes you made in “${esc(editor.api.projectName)}” before opening another project?</p>`, [{ t: "Don't Save", v: "discard" }, { t: "Cancel", v: null }, { t: "Save", primary: true, v: "save" }]); if (!ok) return; if (ok === "save") editor.api.save(); }
      if (!nodeAt(sceneFilePath(pname))) { writeText(sceneFilePath(pname), sceneJson(pname, p.scene)); vfsChanged(); }
      const s = store(); if (s.session && s.session.name === pname) s.session = null;
      touchRecent(pname); closeEditor(); startEditor({ name: pname, scene: p.scene, dirty: false });
    }
    inst = me;
    if (opt && opt.node) openSceneNode(opt.name, opt.node); else showHub("projects");
    return api;
  }

  // =====================================================================
  //  The Editor
  // =====================================================================
  function normLayout(l) {
    l = l && typeof l === "object" ? l : {};
    const n = (v, d, a, b) => clamp(numOr(v, d), a, b);
    return { hierW: n(l.hierW, 250, 140, 600), inspW: n(l.inspW, 330, 220, 700), bottomH: n(l.bottomH, 230, 90, 900), nLeft: n(l.nLeft, 46, 20, 80), nBottom: n(l.nBottom, 44, 15, 80),
      collapsed: !!l.collapsed, active: Object.assign({ left: "hier", right: "insp", bottom: "proj" }, l.active || {}), folded: Array.isArray(l.folded) ? l.folded.slice(0, 50) : [],
      grid: l.grid !== false, gizmos: l.gizmos !== false, shading: l.shading === "Wireframe" ? "Wireframe" : "Shaded", aspect: ["Free Aspect", "16:9", "16:10", "4:3"].indexOf(l.aspect) >= 0 ? l.aspect : "Free Aspect", stats: !!l.stats };
  }
  const MENU_KEYS = { mod: /Mac|iPad|iPhone/.test(navigator.platform || "") || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) ? "⌘" : "Ctrl+" };

  function Editor(ctx, proj, T, AD) {
    const root = ctx.root, sd = ctx.sd, K = MENU_KEYS.mod;
    const L = normLayout(sd.layout);
    let sc = proj.scene;
    let dirty = !!proj.dirty, disposed = false;
    let sel = null, lastGo = null;
    let tool = ["hand", "move", "rotate", "scale"].indexOf(sd.tool) >= 0 ? sd.tool : "move", pivotMode = sd.pivot === "Center" ? "Center" : "Pivot", space = sd.space === "Local" ? "Local" : "Global", snapOn = !!sd.snap;
    let playing = false, paused = false, sim = null, playSnap = null, playSel = null;
    let viewTab = "scene", mode = "wide";
    const undoStack = [], redoStack = [];
    const logs = [];
    const cons = { collapse: !!sd.consCollapse, clearOnPlay: sd.clearOnPlay !== false, errorPause: !!sd.errorPause, show: { log: true, warn: true, error: true }, sel: -1, q: "" };
    const expanded = new Set(Array.isArray(sd.expanded) ? sd.expanded : []);
    let projFolder = "Assets";
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!disposed) fn(); }, ms); timers.add(t); return t; };
    const byId = (id) => sc.objects.find((o) => o.id === id) || null;
    const childrenOf = (id) => sc.objects.filter((o) => (o.parent || null) === (id || null));
    const isDesc = (id, anc) => { let o = byId(id), k = 0; while (o && o.parent && k++ < 500) { if (o.parent === anc) return true; o = byId(o.parent); } return false; };
    const subtree = (id) => { const out = []; const walk = (i) => { const o = byId(i); if (!o) return; out.push(o); childrenOf(i).forEach((c) => walk(c.id)); }; walk(id); return out; };
    const matById = (id) => sc.assets.materials.find((m) => m.id === id) || null;
    const selGo = () => (sel && sel.kind === "go" ? byId(sel.id) : null);

    root.innerHTML = `<div class="uty-ed">
      <div class="uty-menubar" role="menubar">
        ${["File", "Edit", "Assets", "GameObject", "Component", "Window", "Help"].map((m) => `<button class="uty-mb" data-m="${m}" role="menuitem">${m}</button>`).join("")}
        <span class="uty-grow"></span><span class="uty-mb-proj"></span>
      </div>
      <div class="uty-toolbar">
        <div class="uty-tb-l">
          <div class="uty-seg uty-tools" role="radiogroup" aria-label="Tools">
            ${[["hand", "Hand Tool (Q)"], ["move", "Move Tool (W)"], ["rotate", "Rotate Tool (E)"], ["scale", "Scale Tool (R)"]].map((t) => `<button data-tool="${t[0]}" role="radio" title="${t[1]}" aria-label="${t[1]}">${ic(t[0], 16)}</button>`).join("")}
          </div>
          <div class="uty-seg uty-pv">
            <button class="uty-pivot" title="Toggle Tool Handle Position">${ic("pivot", 14)}<span>Pivot</span></button>
            <button class="uty-space" title="Toggle Tool Handle Rotation">${ic("global", 14)}<span>Global</span></button>
          </div>
          <button class="uty-tbtn uty-snap" title="Grid snapping (hold ${K === "⌘" ? "⌘" : "Ctrl"} while dragging to snap)">${ic("magnet", 15)}</button>
        </div>
        <div class="uty-tb-c">
          <button class="uty-pbtn uty-play" title="Play (${K}P)" aria-label="Play">${ic("play", 16)}</button>
          <button class="uty-pbtn uty-pause" title="Pause (${K}Shift+P)" aria-label="Pause">${ic("pause", 15)}</button>
          <button class="uty-pbtn uty-stepb" title="Step (${K}Alt+P)" aria-label="Step">${ic("step", 15)}</button>
        </div>
        <div class="uty-tb-r">
          <button class="uty-tbtn uty-build" title="Build And Run (${K}B)">${ic("build", 15)}<span>Build</span></button>
          <button class="uty-tbtn uty-layers" title="Layers">${ic("layers", 14)}<span>Layers</span>${ic("down", 10)}</button>
          <button class="uty-tbtn uty-layout" title="Layout">${ic("hier", 14)}<span>Layout</span>${ic("down", 10)}</button>
        </div>
      </div>
      <div class="uty-work">
        <section class="uty-dock" data-dock="left"><div class="uty-tabs"></div><div class="uty-dbody"></div></section>
        <div class="uty-split uty-sv" data-split="l"></div>
        <section class="uty-dock uty-dock-c" data-dock="center">
          <div class="uty-tabs uty-vtabs"><button class="uty-tab" data-v="scene">${ic("cube", 13)}<span>Scene</span></button><button class="uty-tab" data-v="game">${ic("game", 13)}<span>Game</span></button><span class="uty-grow"></span></div>
          <div class="uty-vp">
            <div class="uty-vhead uty-vh-scene">
              <button class="uty-vbtn uty-shading" title="Draw Mode">${ic("shaded", 13)}<span>Shaded</span>${ic("down", 9)}</button>
              <span class="uty-vsep"></span>
              <button class="uty-vbtn uty-tgrid" title="Toggle grid visibility">${ic("grid", 13)}</button>
              <button class="uty-vbtn uty-tgiz" title="Toggle gizmo icons">${ic("gizmo", 13)}<span>Gizmos</span></button>
              <span class="uty-grow"></span>
              <button class="uty-vbtn uty-frame" title="Frame Selected (F)">${ic("fullscreen", 13)}<span>Frame</span></button>
            </div>
            <div class="uty-vhead uty-vh-game">
              <span class="uty-vlbl">Display 1</span>
              <select class="uty-vsel uty-aspect" aria-label="Aspect ratio">${["Free Aspect", "16:9", "16:10", "4:3"].map((a) => `<option>${a}</option>`).join("")}</select>
              <span class="uty-vlbl uty-hide-n">Scale <b>1x</b></span>
              <span class="uty-grow"></span>
              <span class="uty-vlbl uty-hide-n">Play Focused</span>
              <button class="uty-vbtn uty-tstats" title="Rendering statistics">${ic("stats", 13)}<span>Stats</span></button>
            </div>
            <div class="uty-cwrap">
              <canvas class="uty-canvas" tabindex="-1"></canvas>
              <div class="uty-persp">${"<"} Persp</div>
              <div class="uty-hud" style="display:none"></div>
              <div class="uty-nocam" hidden><b>Display 1</b><span>No cameras rendering</span></div>
              <div class="uty-stats" hidden></div>
              <div class="uty-viewhint"></div>
            </div>
          </div>
        </section>
        <div class="uty-split uty-sv" data-split="r"></div>
        <section class="uty-dock" data-dock="right"><div class="uty-tabs"></div><div class="uty-dbody"></div></section>
        <div class="uty-split uty-sh" data-split="b"></div>
        <section class="uty-dock" data-dock="bottom"><div class="uty-tabs"></div><div class="uty-dbody"></div></section>
      </div>
      <div class="uty-status"><span class="uty-st-ic"></span><span class="uty-st-msg"></span><span class="uty-grow"></span><span class="uty-st-r"></span></div>
    </div>`;
    const $ = (s) => root.querySelector(s);
    const edEl = $(".uty-ed"), work = $(".uty-work"), vp = $(".uty-vp"), cwrap = $(".uty-cwrap"), canvas = $(".uty-canvas");
    const hudEl = $(".uty-cwrap .uty-hud"), nocamEl = $(".uty-cwrap .uty-nocam"), statsEl = $(".uty-cwrap .uty-stats"), perspEl = $(".uty-persp"), hintEl = $(".uty-viewhint");
    const docks = {}; ["left", "center", "right", "bottom"].forEach((d) => { docks[d] = root.querySelector(`.uty-dock[data-dock="${d}"]`); });

    // ---------------- panels ----------------
    const PANELS = { hier: { name: "Hierarchy", icon: "hier" }, insp: { name: "Inspector", icon: "insp" }, proj: { name: "Project", icon: "proj" }, cons: { name: "Console", icon: "cons" } };
    const P = {};
    Object.keys(PANELS).forEach((k) => { P[k] = el(`<div class="uty-panel uty-p-${k}" data-p="${k}"></div>`); });
    P.hier.innerHTML = `<div class="uty-ptool"><button class="uty-ibtn uty-hadd" title="Create" aria-label="Create">${ic("plus", 13)}${ic("down", 9)}</button><div class="uty-search">${ic("search", 12)}<input type="search" placeholder="Search" aria-label="Search hierarchy" spellcheck="false"></div></div><div class="uty-hlist" role="tree"></div>`;
    P.insp.innerHTML = `<div class="uty-ibody"></div>`;
    P.proj.innerHTML = `<div class="uty-ptool"><button class="uty-ibtn uty-padd" title="Create" aria-label="Create">${ic("plus", 13)}${ic("down", 9)}</button><span class="uty-grow"></span><div class="uty-search">${ic("search", 12)}<input type="search" placeholder="Search" aria-label="Search assets" spellcheck="false"></div></div>
      <div class="uty-pmain"><div class="uty-ptree"></div><div class="uty-pright"><div class="uty-pcrumb"></div><div class="uty-pgrid"></div></div></div>`;
    P.cons.innerHTML = `<div class="uty-ptool uty-ctool"><button class="uty-cbtn" data-c="clear">Clear</button><button class="uty-cbtn" data-c="collapse">Collapse</button><button class="uty-cbtn" data-c="clearOnPlay">Clear on Play</button><button class="uty-cbtn uty-hide-n" data-c="errorPause">Error Pause</button><span class="uty-grow"></span>
      <button class="uty-cbtn uty-ccount" data-t="log">${ic("info", 13)}<b>0</b></button><button class="uty-cbtn uty-ccount" data-t="warn">${ic("warn", 13)}<b>0</b></button><button class="uty-cbtn uty-ccount" data-t="error">${ic("error", 13)}<b>0</b></button></div>
      <div class="uty-clist" role="log"></div><div class="uty-cdetail"></div>`;
    const hlist = P.hier.querySelector(".uty-hlist"), hsearch = P.hier.querySelector("input");
    const ibody = P.insp.querySelector(".uty-ibody");
    const ptree = P.proj.querySelector(".uty-ptree"), pgrid = P.proj.querySelector(".uty-pgrid"), pcrumb = P.proj.querySelector(".uty-pcrumb"), psearch = P.proj.querySelector("input");
    const clist = P.cons.querySelector(".uty-clist"), cdetail = P.cons.querySelector(".uty-cdetail");

    // ---------------- renderer + world ----------------
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(pixelRatio());
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    let W = makeWorld(T, sc, { renderer, editor: true, quality: coarse() ? "low" : "high" });
    W.setIconsVisible(L.gizmos);
    const edCam = new T.PerspectiveCamera(60, 1, 0.03, 4000);
    // TransformControls first, so its pointerdown runs before OrbitControls' and can disable it for a gizmo drag.
    const tc = new AD.TransformControls(edCam, canvas);
    const orbit = new AD.OrbitControls(edCam, canvas);
    W.scene.add(tc);
    tc.size = coarse() ? 1.3 : 0.95;
    orbit.enableDamping = false; orbit.screenSpacePanning = true; orbit.zoomSpeed = 1.1; orbit.rotateSpeed = 0.75; orbit.panSpeed = 1; orbit.minDistance = 0.05; orbit.maxDistance = 2000;
    orbit.mouseButtons = { LEFT: T.MOUSE.ROTATE, MIDDLE: T.MOUSE.PAN, RIGHT: T.MOUSE.PAN };
    orbit.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
    const ec = sc.editorCam || { pos: [-6.5, 5, -8.5], target: [0, 0.5, 0] };
    edCam.position.fromArray(ec.pos); orbit.target.fromArray(ec.target); orbit.update();
    const grid1 = new T.GridHelper(400, 400, 0x707070, 0x707070), grid2 = new T.GridHelper(400, 40, 0x8c8c8c, 0x8c8c8c);
    [[grid1, 0.16], [grid2, 0.3]].forEach((g) => { g[0].material.transparent = true; g[0].material.opacity = g[1]; g[0].material.depthWrite = false; g[0].raycast = () => {}; g[0].renderOrder = -10; W.helpers.add(g[0]); });
    grid2.position.y = 0.001;
    const wireMat = new T.MeshBasicMaterial({ color: 0xb8b8b8, wireframe: true });

    // ---- scene-view axis gizmo (top-right) ----
    const axScene = new T.Scene(), axCam = new T.OrthographicCamera(-1.75, 1.75, 1.75, -1.75, 0.1, 10); axCam.position.set(0, 0, 5);
    const axG = new T.Group(); axScene.add(axG);
    const AXES = [[1, 0, 0, 0xe0483b, "x"], [0, 1, 0, 0x8fd14f, "y"], [0, 0, 1, 0x3d82e6, "z"], [-1, 0, 0, 0xb0b0b0], [0, -1, 0, 0xb0b0b0], [0, 0, -1, 0xb0b0b0]];
    const axGeo = new T.ConeGeometry(0.3, 0.8, 18), axMats = [];
    AXES.forEach((a) => {
      const m = new T.MeshBasicMaterial({ color: a[3] }); axMats.push(m);
      const c = new T.Mesh(axGeo, m), d = new T.Vector3(a[0], a[1], a[2]);
      c.position.copy(d).multiplyScalar(0.92); c.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().negate()); c.userData.dir = d; axG.add(c);
      if (a[4]) {
        const cv = document.createElement("canvas"); cv.width = cv.height = 64; const g = cv.getContext("2d"); g.fillStyle = "#e8e8e8"; g.font = "bold 44px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(a[4], 32, 34);
        const tx = new T.CanvasTexture(cv); const sm = new T.SpriteMaterial({ map: tx, depthTest: false }); axMats.push(sm);
        const s = new T.Sprite(sm); s.position.copy(d).multiplyScalar(1.55); s.scale.set(0.6, 0.6, 1); s.userData.dir = d; axG.add(s);
      }
    });
    const axCubeM = new T.MeshBasicMaterial({ color: 0xd0d0d0 }); axMats.push(axCubeM);
    const axCube = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 0.5), axCubeM); axG.add(axCube);
    const GIZ = 96; // css px
    function gizRect() { const w = cwrap.clientWidth; return { x: w - GIZ - 4, y: 4, s: GIZ }; }

    // ---------------- render loop (on demand in edit mode, continuous in Play mode) ----------------
    let raf = 0, hidT = 0, last = 0, anim = null, fpsAcc = 0, fpsN = 0, fps = 0;
    const size = { w: 0, h: 0, gx: 0, gy: 0, gw: 0, gh: 0 };
    function invalidate() { if (!raf && !disposed) raf = requestAnimationFrame(frame); }
    function frame(now) {
      raf = 0;
      if (disposed) return;
      if (!ctx.shown()) { last = 0; if (!hidT) hidT = setTimeout(() => { hidT = 0; invalidate(); }, 400); return; }
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60; last = now;
      if (playing && !paused && sim) { sim.tick(dt); afterSimFrame(); }
      if (anim) stepAnim(now);
      draw();
      if (playing && !paused) { fpsAcc += dt; fpsN++; if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; } }
      if ((playing && !paused) || anim) raf = requestAnimationFrame(frame); else last = 0;
    }
    function layoutCanvas() {
      const w = Math.max(1, cwrap.clientWidth), h = Math.max(1, cwrap.clientHeight);
      let gw = w, gh = h;
      if (viewTab === "game" && L.aspect !== "Free Aspect") { const ar = { "16:9": 16 / 9, "16:10": 1.6, "4:3": 4 / 3 }[L.aspect]; if (w / h > ar) gw = Math.round(h * ar); else gh = Math.round(w / ar); }
      const gx = Math.round((w - gw) / 2), gy = Math.round((h - gh) / 2);
      if (gw !== size.gw || gh !== size.gh) { renderer.setSize(gw, gh, false); }
      if (gw !== size.gw || gh !== size.gh || gx !== size.gx || gy !== size.gy) { canvas.style.left = gx + "px"; canvas.style.top = gy + "px"; canvas.style.width = gw + "px"; canvas.style.height = gh + "px"; }
      Object.assign(size, { w, h, gw, gh, gx, gy });
    }
    const hidden = [];
    function hideTemp(o) { if (o && o.visible) { o.visible = false; hidden.push(o); } }
    function draw() {
      layoutCanvas();
      const se = sel && sel.kind === "go" ? W.entry(sel.id) : null;
      if (viewTab === "scene") {
        nocamEl.hidden = true;
        edCam.aspect = size.gw / size.gh; edCam.updateProjectionMatrix();
        W.useSky(); W.helpers.visible = true;
        grid1.visible = grid2.visible = L.grid;
        // the grid follows the camera in 10 m steps so it never runs out
        grid1.position.x = grid2.position.x = Math.round(orbit.target.x / 10) * 10; grid1.position.z = grid2.position.z = Math.round(orbit.target.z / 10) * 10;
        W.updateHelpers();
        if (L.shading === "Wireframe") { W.nodes.forEach((e) => { if (e.mesh) { e.mesh.userData.mat = e.mesh.material; e.mesh.material = wireMat; } }); }
        renderer.render(W.scene, edCam);
        if (L.shading === "Wireframe") { W.nodes.forEach((e) => { if (e.mesh && e.mesh.userData.mat) { e.mesh.material = e.mesh.userData.mat; e.mesh.userData.mat = null; } }); }
        // axis gizmo
        const g = gizRect();
        axG.quaternion.copy(edCam.quaternion).invert();
        renderer.autoClear = false; renderer.clearDepth();
        renderer.setScissorTest(true);
        renderer.setViewport(g.x, size.gh - g.y - g.s, g.s, g.s); renderer.setScissor(g.x, size.gh - g.y - g.s, g.s, g.s);
        renderer.render(axScene, axCam);
        renderer.setScissorTest(false); renderer.setViewport(0, 0, size.gw, size.gh); renderer.autoClear = true;
      } else {
        const ce = W.mainCamera();
        nocamEl.hidden = !!ce;
        if (!ce) { renderer.setClearColor(0x000000, 1); renderer.clear(); }
        else {
          W.helpers.visible = false; hideTemp(tc); W.icons.forEach(hideTemp);
          if (se) { hideTemp(se.outline); hideTemp(se.extra); }
          W.prepareCamera(ce, size.gw / size.gh);
          renderer.render(W.scene, ce.cam);
          while (hidden.length) hidden.pop().visible = true;
          W.helpers.visible = true;
        }
        if (L.stats) { const i = renderer.info.render; statsEl.hidden = false; statsEl.innerHTML = `<b>Statistics</b><span>Graphics: ${playing && !paused ? Math.round(fps) + " FPS" : "—"}</span><span>Batches: ${i.calls}</span><span>Tris: ${(i.triangles / 1000).toFixed(1)}k</span><span>Screen: ${Math.round(size.gw * renderer.getPixelRatio())}x${Math.round(size.gh * renderer.getPixelRatio())}</span>`; }
      }
      if (viewTab !== "game" || !L.stats) statsEl.hidden = true;
    }
    const ro = new ResizeObserver(() => { applyLayoutClasses(); invalidate(); });
    ro.observe(cwrap); ro.observe(root);
    orbit.addEventListener("change", () => { invalidate(); camSaveSoon(); });
    // camera animation (focus / axis snap)
    function animateTo(pos, tgt, dur) { anim = { t0: performance.now(), dur: dur || 260, p0: edCam.position.clone(), t0v: orbit.target.clone(), p1: pos.clone(), t1: tgt.clone() }; invalidate(); }
    function stepAnim(now) {
      const k = clamp((now - anim.t0) / anim.dur, 0, 1), e = 1 - Math.pow(1 - k, 3);
      edCam.position.lerpVectors(anim.p0, anim.p1, e); orbit.target.lerpVectors(anim.t0v, anim.t1, e); orbit.update();
      if (k >= 1) anim = null;
    }
    function focusSelected() {
      const o = selGo(); if (!o) { hint("Select a GameObject to frame it."); return; }
      const e = W.entry(o.id); if (!e) return;
      e.node.updateWorldMatrix(true, true);
      const box = new T.Box3(); let has = false;
      e.node.traverse((x) => { if (x.isMesh && x.geometry && !x.userData.isOutline && x !== e.outline && x.parent && (!e.outline || x !== e.outline)) { if (x.geometry.boundingBox == null) x.geometry.computeBoundingBox(); const b = x.geometry.boundingBox.clone().applyMatrix4(x.matrixWorld); box.union(b); has = true; } });
      const c = new T.Vector3(), r = has ? Math.max(0.3, box.getBoundingSphere(new T.Sphere()).radius) : 1;
      if (has) box.getCenter(c); else e.node.getWorldPosition(c);
      const dir = new T.Vector3().subVectors(edCam.position, orbit.target).normalize();
      const dist = (r / Math.sin((edCam.fov * DEG) / 2)) * 1.15;
      animateTo(c.clone().addScaledVector(dir, dist), c);
    }
    let camTimer = 0;
    function camSaveSoon() { clearTimeout(camTimer); camTimer = later(() => { sc.editorCam = { pos: edCam.position.toArray().map(r4), target: orbit.target.toArray().map(r4) }; persistSoon(); }, 600); }

    // ---------------- selection + gizmo ----------------
    function updateGizmo() {
      const e = sel && sel.kind === "go" ? W.entry(sel.id) : null;
      if (!e || tool === "hand" || viewTab !== "scene") tc.detach();
      else { if (tc.object !== e.node) tc.attach(e.node); tc.setMode(tool === "move" ? "translate" : tool === "rotate" ? "rotate" : "scale"); }
      tc.setSpace(space === "Local" ? "local" : "world");
      tc.enabled = viewTab === "scene";
      applySnap(false);
      orbit.mouseButtons.LEFT = tool === "hand" ? T.MOUSE.PAN : T.MOUSE.ROTATE;
      orbit.touches.ONE = tool === "hand" ? T.TOUCH.PAN : T.TOUCH.ROTATE;
      root.querySelectorAll(".uty-tools button").forEach((b) => { const on = b.dataset.tool === tool; b.classList.toggle("on", on); b.setAttribute("aria-checked", String(on)); });
      invalidate();
    }
    let ctrlHeld = false;
    function applySnap() {
      const on = snapOn || ctrlHeld;
      tc.setTranslationSnap(on ? 0.25 : null); tc.setRotationSnap(on ? 15 * DEG : null); tc.setScaleSnap(on ? 0.1 : null);
      $(".uty-snap").classList.toggle("on", snapOn);
    }
    function expandTo(id) { let o = byId(id), k = 0; while (o && o.parent && k++ < 500) { expanded.add(o.parent); o = byId(o.parent); } }
    function select(s, opts) {
      opts = opts || {};
      const prev = sel && sel.kind === "go" ? sel.id : null;
      if (prev && W.entry(prev)) W.setSelected(prev, false);
      sel = s || null;
      if (sel && sel.kind === "go") { if (!byId(sel.id)) sel = null; else { W.setSelected(sel.id, true); expandTo(sel.id); lastGo = sel.id; } }
      updateGizmo(); renderHier(opts.scroll !== false); renderInsp(); renderProj(); invalidate();
    }

    // ---------------- undo / dirty / persistence ----------------
    let pending = null, saveT = 0;
    function beginEdit() { if (pending == null) pending = JSON.stringify(sc); }
    function endEdit() {
      if (pending == null) return; const before = pending; pending = null;
      if (playing) return;
      if (JSON.stringify(sc) === before) return;
      undoStack.push(before); if (undoStack.length > 100) undoStack.shift(); redoStack.length = 0;
      markDirty();
    }
    function edit(fn) { beginEdit(); let r; try { r = fn(); } finally { endEdit(); } return r; }
    function markDirty() { if (playing) return; if (!dirty) { dirty = true; updateTitle(); } persistSoon(); }
    function updateTitle() {
      ctx.setTitle(proj.name + " - " + sc.name + (dirty ? "*" : "") + " - " + EDITOR_NAME);
      $(".uty-mb-proj").textContent = proj.name;
      const r = hlist.querySelector(".uty-hscene b"); if (r) r.textContent = sc.name + (dirty ? "*" : "");
    }
    function persistSoon() { clearTimeout(saveT); saveT = later(persistNow, 800); }
    function persistNow() {
      clearTimeout(saveT);
      try {
        const base = playing && playSnap ? JSON.parse(playSnap) : sc;
        sd.session = { name: proj.name, scene: clone(base), dirty, ts: Date.now() };
        sd.layout = L; sd.tool = tool; sd.pivot = pivotMode; sd.space = space; sd.snap = snapOn; sd.consCollapse = cons.collapse; sd.clearOnPlay = cons.clearOnPlay; sd.errorPause = cons.errorPause;
        sd.expanded = [...expanded].slice(0, 200);
        saveState();
      } catch (e) {}
    }
    function restoreJson(json) {
      sc = normScene(JSON.parse(json)); if (!sc) return;
      W.rebuild(sc);
      if (sel && sel.kind === "go" && !byId(sel.id)) sel = null;
      if (sel && sel.kind === "go") W.setSelected(sel.id, true);
      if (sel && sel.kind === "asset" && sel.type === "material" && !matById(sel.id)) sel = null;
      updateGizmo(); renderAll(); markDirty();
    }
    function undo() { if (playing) return hint("Undo is not available in Play mode."); if (!undoStack.length) return hint("Nothing to undo."); redoStack.push(JSON.stringify(sc)); restoreJson(undoStack.pop()); hint("Undo"); }
    function redo() { if (playing) return; if (!redoStack.length) return hint("Nothing to redo."); undoStack.push(JSON.stringify(sc)); restoreJson(redoStack.pop()); hint("Redo"); }

    // ---------------- GameObject operations ----------------
    function uniqueName(base, parent, skipId) {
      const sib = sc.objects.filter((o) => (o.parent || null) === (parent || null) && o.id !== skipId).map((o) => o.name);
      const stem = base.replace(/ \(\d+\)$/, "");
      if (sib.indexOf(base) < 0) return base;
      let i = 1; while (sib.indexOf(stem + " (" + i + ")") >= 0) i++; return stem + " (" + i + ")";
    }
    function pivotPoint() { const t = orbit.target; return [r4(t.x), r4(t.y), r4(t.z)]; }
    function createObject(kind, opts) {
      opts = opts || {};
      let o;
      if (MESHES.indexOf(kind) >= 0) o = primitive(kind, kind);
      else if (kind === "Camera") o = mkCamera("Camera", false);
      else if (kind === "Directional" || kind === "Point" || kind === "Spot") o = lightObj(kind, kind + " Light");
      else o = mkObj("GameObject");
      o.parent = opts.parent || null;
      o.name = uniqueName(o.name, o.parent);
      if (o.parent) o.pos = [0, 0, 0];
      else if (kind !== "Directional") o.pos = opts.pos || pivotPoint();
      if (kind === "Camera" && !o.parent) { const d = new T.Vector3(); edCam.getWorldDirection(d); o.pos = edCam.position.toArray().map(r4); o.rot = [r4(-Math.asin(clamp(d.y, -1, 1)) / DEG), r4(Math.atan2(d.x, d.z) / DEG), 0]; }
      edit(() => { sc.objects.push(o); });
      W.add(o);
      select({ kind: "go", id: o.id });
      return o;
    }
    function remapIds(objs) {
      const map = {}; objs.forEach((o) => { map[o.id] = uid(); });
      objs.forEach((o) => { o.id = map[o.id]; if (o.parent && map[o.parent]) o.parent = map[o.parent]; o.comps.forEach((c) => { if (c.type === "follow" && c.target && map[c.target]) c.target = map[c.target]; }); });
      return map;
    }
    function insertAfterSubtree(id, objs) {
      const st = subtree(id), lastIdx = Math.max(...st.map((o) => sc.objects.indexOf(o)));
      sc.objects.splice(lastIdx + 1, 0, ...objs);
    }
    function duplicate() {
      if (sel && sel.kind === "asset" && sel.type === "material") { const m = matById(sel.id); if (!m) return; const n = Object.assign(clone(m), { id: "m_" + uid(), name: uniqueAssetName(m.name) }); edit(() => sc.assets.materials.push(n)); select({ kind: "asset", type: "material", id: n.id }); return; }
      const o = selGo(); if (!o) return hint("Select a GameObject to duplicate.");
      const objs = clone(subtree(o.id)); remapIds(objs);
      objs[0].name = uniqueName(o.name.replace(/ \(\d+\)$/, "") === o.name ? o.name : o.name, o.parent);
      edit(() => insertAfterSubtree(o.id, objs));
      objs.forEach((x) => W.add(x)); W.reorder();
      select({ kind: "go", id: objs[0].id });
    }
    function deleteSelected() {
      if (sel && sel.kind === "asset") return deleteAsset(sel);
      const o = selGo(); if (!o) return;
      const ids = subtree(o.id).map((x) => x.id);
      edit(() => { sc.objects = sc.objects.filter((x) => ids.indexOf(x.id) < 0); sc.objects.forEach((x) => x.comps.forEach((c) => { if (c.type === "follow" && ids.indexOf(c.target) >= 0) c.target = null; })); });
      W.sc = sc; // same array object is replaced: keep the world in sync
      if (W.entry(o.id)) W.setSelected(o.id, false);
      ids.slice().reverse().forEach((id) => W.remove(id));
      W.rebuild(sc);
      sel = null; select(null);
    }
    function worldToLocal(o, newParent) {
      const e = W.entry(o.id); if (!e) return;
      W.scene.updateMatrixWorld(true);
      const wm = e.node.matrixWorld.clone();
      const pm = newParent && W.entry(newParent) ? W.entry(newParent).node.matrixWorld.clone() : new T.Matrix4();
      const lm = pm.invert().multiply(wm);
      const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3(); lm.decompose(p, q, s);
      const eu = new T.Euler().setFromQuaternion(q, "YXZ");
      o.pos = p.toArray().map(r4); o.rot = [eu.x / DEG, eu.y / DEG, eu.z / DEG].map(r4); o.scl = s.toArray().map(r4);
    }
    // Move `id` under `parent` (null = scene root), before sibling `before` (null = last).
    function reparent(id, parent, before) {
      const o = byId(id); if (!o) return false;
      if (parent === id || (parent && isDesc(parent, id))) { hint("Can't move a GameObject into one of its own children."); return false; }
      edit(() => {
        worldToLocal(o, parent);
        const block = subtree(id);
        sc.objects = sc.objects.filter((x) => block.indexOf(x) < 0);
        o.parent = parent || null;
        let idx;
        if (before && byId(before)) idx = sc.objects.indexOf(byId(before));
        else if (parent) { const st = subtree(parent); idx = Math.max(...st.map((x) => sc.objects.indexOf(x))) + 1; }
        else idx = sc.objects.length;
        sc.objects.splice(idx, 0, ...block);
      });
      W.sc = sc; W.rebuild(sc);
      if (sel && sel.kind === "go") W.setSelected(sel.id, true);
      if (parent) expanded.add(parent);
      updateGizmo(); renderHier(); renderInsp(); invalidate();
      return true;
    }
    function renameObj(id, name) { const o = byId(id); name = safeName(name); if (!o || !name || name === o.name) return; edit(() => { o.name = name; }); const e = W.entry(id); if (e) e.node.name = name; renderHier(); if (sel && sel.id === id) renderInsp(); }
    function alignWithView() {
      const o = selGo(); if (!o) return;
      edit(() => { const d = new T.Vector3(); edCam.getWorldDirection(d); o.pos = edCam.position.toArray().map(r4); o.rot = [r4(-Math.asin(clamp(d.y, -1, 1)) / DEG), r4(Math.atan2(d.x, d.z) / DEG), 0]; if (o.parent) worldToLocalFromWorld(o); });
      W.setTransform(o); W.updateHelpers(); renderInsp(); invalidate();
    }
    function worldToLocalFromWorld(o) { /* objects with parents: approximate by subtracting the parent's world position */ const pe = W.entry(o.parent); if (!pe) return; const p = pe.node.worldToLocal(new T.Vector3().fromArray(o.pos)); o.pos = p.toArray().map(r4); }
    function moveToView() { const o = selGo(); if (!o) return; edit(() => { o.pos = pivotPoint(); }); W.setTransform(o); renderInsp(); invalidate(); }

    // ---------------- assets ----------------
    function uniqueAssetName(base) {
      const names = sc.assets.materials.map((m) => m.name).concat(sc.assets.prefabs.map((p) => p.name));
      const stem = base.replace(/ \d+$/, ""); if (names.indexOf(base) < 0) return base; let i = 1; while (names.indexOf(stem + " " + i) >= 0) i++; return stem + " " + i;
    }
    function createMaterial(from) {
      const m = mat(uniqueAssetName(from && from.name ? from.name : "New Material"), from && from.color ? from.color : "#ffffff", from ? from.metallic : 0, from ? from.smoothness : 0.5);
      edit(() => sc.assets.materials.push(m));
      log("log", "Created material Assets/Materials/" + m.name + ".mat", "AssetDatabase");
      projFolder = "Materials";
      return m;
    }
    function assignMaterial(objId, matId) {
      const o = byId(objId), mr = comp(o, "meshrenderer"); if (!mr) { hint("“" + (o ? o.name : "") + "” has no Mesh Renderer."); return false; }
      edit(() => { mr.material = matId; }); W.attach(o); if (sel && sel.id === objId) renderInsp(); invalidate(); return true;
    }
    function makePrefab(id) {
      const o = byId(id); if (!o) return;
      const objs = clone(subtree(id)); objs[0].parent = null; delete objs[0].prefab;
      const p = { id: "p_" + uid(), name: uniqueAssetName(o.name.replace(/ \(\d+\)$/, "")), objects: objs };
      edit(() => { sc.assets.prefabs.push(p); o.prefab = p.id; });
      log("log", "Created prefab Assets/Prefabs/" + p.name + ".prefab", "AssetDatabase");
      projFolder = "Prefabs"; renderHier(); renderProj();
      return p;
    }
    function instantiatePrefab(pid, opts) {
      opts = opts || {};
      const p = sc.assets.prefabs.find((x) => x.id === pid); if (!p) return null;
      const objs = clone(p.objects); remapIds(objs);
      const r = objs[0]; r.parent = opts.parent || null; r.prefab = pid; r.name = uniqueName(p.name, r.parent);
      if (opts.pos) r.pos = opts.pos.map(r4); else if (!r.parent) r.pos = pivotPoint();
      edit(() => { sc.objects.push(...objs); });
      W.rebuild(sc); select({ kind: "go", id: r.id });
      return r;
    }
    function deleteAsset(a) {
      if (a.type === "material") {
        const m = matById(a.id); if (!m) return;
        edit(() => { sc.assets.materials = sc.assets.materials.filter((x) => x.id !== a.id); sc.objects.forEach((o) => { const mr = comp(o, "meshrenderer"); if (mr && mr.material === a.id) mr.material = null; }); });
        W.dropMaterial(a.id); W.rebuild(sc); if (selGo()) W.setSelected(sel.id, true);
        log("log", "Deleted Assets/Materials/" + m.name + ".mat", "AssetDatabase");
      } else if (a.type === "prefab") {
        const p = sc.assets.prefabs.find((x) => x.id === a.id); if (!p) return;
        edit(() => { sc.assets.prefabs = sc.assets.prefabs.filter((x) => x.id !== a.id); sc.objects.forEach((o) => { if (o.prefab === a.id) delete o.prefab; }); });
        log("log", "Deleted Assets/Prefabs/" + p.name + ".prefab", "AssetDatabase");
      } else { hint("Built-in assets can't be deleted."); return; }
      select(null);
    }

    // ---------------- console ----------------
    let consT = 0;
    const SRC = { log: "UnityEngine.Debug:Log (object)", warn: "UnityEngine.Debug:LogWarning (object)", error: "UnityEngine.Debug:LogError (object)" };
    function log(type, msg, src) {
      type = type === "warn" || type === "error" ? type : "log";
      const t = new Date(), ts = String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") + ":" + String(t.getSeconds()).padStart(2, "0");
      logs.push({ type, msg: String(msg), src: src || "", ts });
      if (logs.length > 999) logs.splice(0, logs.length - 999);
      const st = $(".uty-status");
      if (st) { st.querySelector(".uty-st-ic").innerHTML = ic(type === "log" ? "info" : type, 13); st.querySelector(".uty-st-msg").textContent = msg; st.dataset.t = type; }
      if (type === "error" && playing && cons.errorPause && !paused) setPaused(true);
      if (!consT) consT = later(() => { consT = 0; renderConsole(); }, 90);
    }
    function clearConsole() { logs.length = 0; cons.sel = -1; renderConsole(); const st = $(".uty-status"); st.querySelector(".uty-st-ic").innerHTML = ""; st.querySelector(".uty-st-msg").textContent = ""; }
    function renderConsole() {
      const counts = { log: 0, warn: 0, error: 0 }; logs.forEach((l) => counts[l.type]++);
      P.cons.querySelectorAll(".uty-ccount").forEach((b) => { b.querySelector("b").textContent = counts[b.dataset.t] > 999 ? "999+" : counts[b.dataset.t]; b.classList.toggle("on", cons.show[b.dataset.t]); });
      ["collapse", "clearOnPlay", "errorPause"].forEach((k) => { const b = P.cons.querySelector(`[data-c="${k}"]`); if (b) b.classList.toggle("on", !!cons[k]); });
      let rows = logs.filter((l) => cons.show[l.type]);
      if (cons.collapse) { const m = new Map(); rows.forEach((l) => { const k = l.type + "|" + l.msg; const x = m.get(k); if (x) x.count++; else m.set(k, Object.assign({}, l, { count: 1 })); }); rows = [...m.values()]; }
      const stick = clist.scrollTop + clist.clientHeight >= clist.scrollHeight - 30;
      const shown = rows.slice(-300);
      clist.innerHTML = shown.length ? "" : `<div class="uty-cempty"></div>`;
      const frag = document.createDocumentFragment();
      shown.forEach((l, i) => {
        const r = el(`<div class="uty-crow t-${l.type}${i === cons.sel ? " sel" : ""}" data-i="${i}">${ic(l.type === "log" ? "info" : l.type, 15)}<span class="uty-ctext"><span class="uty-cmsg"></span><small></small></span>${cons.collapse && l.count > 1 ? `<i class="uty-cnt">${l.count}</i>` : ""}</div>`);
        r.querySelector(".uty-cmsg").textContent = "[" + l.ts + "] " + l.msg;
        r.querySelector("small").textContent = l.src ? l.src : SRC[l.type];
        r.onclick = () => { cons.sel = i; clist.querySelectorAll(".uty-crow").forEach((x) => x.classList.toggle("sel", x === r)); cdetail.textContent = l.msg + "\n" + SRC[l.type] + (l.src ? "\n" + l.src : ""); };
        frag.appendChild(r);
      });
      clist.appendChild(frag);
      if (stick) clist.scrollTop = clist.scrollHeight;
      if (cons.sel < 0) cdetail.textContent = "";
    }
    P.cons.querySelector(".uty-ctool").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.c === "clear") clearConsole();
      else if (b.dataset.c) { cons[b.dataset.c] = !cons[b.dataset.c]; renderConsole(); persistSoon(); }
      else if (b.dataset.t) { cons.show[b.dataset.t] = !cons.show[b.dataset.t]; renderConsole(); }
    });
    let hintT = 0;
    function hint(msg) { hintEl.textContent = msg; hintEl.classList.add("on"); clearTimeout(hintT); hintT = later(() => hintEl.classList.remove("on"), 2200); }

    // ---------------- Play mode ----------------
    const input = makeInput(() => ctx.isActive() && playing && !paused && viewTab === "game" && !ctx.isModal());
    const pad = touchPad(cwrap, input); pad.show(false);
    let hudText = "";
    function syncPlayUi() {
      root.querySelector(".uty-play").classList.toggle("on", playing);
      root.querySelector(".uty-pause").classList.toggle("on", paused);
      edEl.classList.toggle("uty-playing", playing);
      const showPad = playing && viewTab === "game" && touchCapable() && sc.objects.some((o) => comp(o, "player") && W.activeInHierarchy(o));
      pad.show(showPad);
      hudEl.style.display = playing && viewTab === "game" && hudText ? "" : "none";
      hudEl.textContent = hudText;
    }
    let inspT = 0, hierPending = false;
    function afterSimFrame() {
      // mirror the live transforms into the data so the Inspector shows them (restored on Stop)
      W.nodes.forEach((e) => {
        const o = e.o, n = e.node;
        o.pos[0] = r4(n.position.x); o.pos[1] = r4(n.position.y); o.pos[2] = r4(n.position.z);
        _eu.setFromQuaternion(n.quaternion, "YXZ"); o.rot[0] = r4(_eu.x / DEG); o.rot[1] = r4(_eu.y / DEG); o.rot[2] = r4(_eu.z / DEG);
      });
      const now = performance.now();
      if (now - inspT > 120) { inspT = now; syncInspValues(); if (hierPending) { hierPending = false; renderHier(false); } }
    }
    const _eu = new T.Euler();
    function play() {
      if (playing) { stop(); return; }
      if (document.activeElement && root.contains(document.activeElement) && document.activeElement.blur) document.activeElement.blur();
      ctx.closeMenu();
      playSnap = JSON.stringify(sc); playSel = sel ? Object.assign({}, sel) : null;
      if (cons.clearOnPlay) clearConsole();
      playing = true; paused = false; hudText = "";
      log("log", "Entering Play Mode", "EditorApplication");
      sim = makeSim(W, { log, input: () => input.state(), hud: (t) => { hudText = t; syncPlayUi(); }, changed: () => { hierPending = true; } });
      try { sim.start(); } catch (e) { log("error", e.message || String(e)); }
      const c = sim.counts(); if (!W.mainCamera()) log("warn", "No cameras rendering: add a Camera tagged MainCamera to see the Game view.", "Display 1");
      else if (!c.scripts && !c.bodies) log("log", "Tip: add a Rigidbody or a script (Add Component) to see things move in Play mode.", "Editor");
      setView("game"); syncPlayUi(); last = 0; invalidate();
    }
    function stop() {
      if (!playing) return;
      playing = false; paused = false;
      try { sim.dispose(); } catch (e) {}
      sim = null; input.clear();
      const snapS = playSnap; playSnap = null;
      sc = normScene(JSON.parse(snapS)); W.rebuild(sc);
      sel = playSel && ((playSel.kind === "go" && byId(playSel.id)) || playSel.kind === "asset") ? playSel : null;
      if (sel && sel.kind === "go") W.setSelected(sel.id, true);
      hudText = "";
      log("log", "Exiting Play Mode", "EditorApplication");
      setView("scene"); syncPlayUi(); updateGizmo(); renderAll(); invalidate();
    }
    function setPaused(v) {
      if (!playing) { paused = false; return; }
      paused = v; syncPlayUi(); last = 0; invalidate();
    }
    function step() {
      if (!playing) { hint("Step advances one frame in Play mode."); return; }
      paused = true; sim.step(); afterSimFrame(); syncInspValues(); syncPlayUi(); invalidate();
    }
    function setView(v) {
      viewTab = v === "game" ? "game" : "scene";
      root.querySelectorAll(".uty-vtabs .uty-tab").forEach((b) => b.classList.toggle("on", b.dataset.v === viewTab));
      vp.classList.toggle("is-game", viewTab === "game");
      orbit.enabled = viewTab === "scene";
      perspEl.hidden = viewTab !== "scene";
      updateGizmo(); syncPlayUi(); invalidate();
    }

    // ---------------- Scene-view picking ----------------
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    const downs = new Map(); let press = null;
    function ndcAt(cx, cy) { const r = canvas.getBoundingClientRect(); ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); return ndc; }
    function pickAt(cx, cy) { ray.setFromCamera(ndcAt(cx, cy), edCam); const hits = ray.intersectObjects(W.pickables(), false); return hits.length ? hits[0] : null; }
    function groundAt(cx, cy) {
      ray.setFromCamera(ndcAt(cx, cy), edCam);
      const h = ray.intersectObjects(W.pickables().filter((x) => x.isMesh), false)[0];
      if (h) return h.point;
      const p = new T.Vector3(); return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p) ? p : orbit.target.clone();
    }
    canvas.addEventListener("pointerdown", (e) => {
      downs.set(e.pointerId, true);
      if (downs.size > 1) { if (press) press.multi = true; return; }
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), axis: tc.dragging || (tc.axis !== null && tc.object), btn: e.button, multi: false, moved: false };
      if (e.pointerType === "mouse") try { canvas.focus({ preventScroll: true }); } catch (er) {}
    });
    canvas.addEventListener("pointermove", (e) => { if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 7) press.moved = true; });
    const endPress = (e) => {
      downs.delete(e.pointerId);
      const p = press; if (!p || p.id !== e.pointerId) { if (!downs.size) press = null; return; }
      press = null;
      if (e.type !== "pointerup" || p.multi || p.moved || p.axis || p.btn !== 0 || performance.now() - p.t > 700) return;
      if (viewTab !== "scene") return;
      // axis gizmo
      const r = cwrap.getBoundingClientRect(), g = gizRect(), lx = e.clientX - r.left - size.gx, ly = e.clientY - r.top - size.gy;
      if (lx >= g.x && lx <= g.x + g.s && ly >= g.y && ly <= g.y + g.s) {
        ndc.set(((lx - g.x) / g.s) * 2 - 1, -((ly - g.y) / g.s) * 2 + 1); ray.setFromCamera(ndc, axCam);
        const h = ray.intersectObjects(axG.children, false).find((x) => x.object.userData.dir);
        if (h) { const d = h.object.userData.dir.clone(); if (Math.abs(d.y) > 0.9) d.z = -0.0001; d.normalize(); const dist = edCam.position.distanceTo(orbit.target); animateTo(orbit.target.clone().addScaledVector(d, dist), orbit.target.clone()); }
        else if (h || ray.intersectObject(axCube).length) { const d = new T.Vector3(-1, 0.8, -1).normalize(); animateTo(orbit.target.clone().addScaledVector(d, edCam.position.distanceTo(orbit.target)), orbit.target.clone()); }
        return;
      }
      const hit = pickAt(e.clientX, e.clientY);
      const id = hit ? hit.object.userData.id : null;
      if (id) select({ kind: "go", id }); else if (sel) select(null);
    };
    canvas.addEventListener("pointerup", endPress); canvas.addEventListener("pointercancel", endPress);
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("dblclick", (e) => { if (viewTab === "scene" && selGo()) { const h = pickAt(e.clientX, e.clientY); if (h && h.object.userData.id === sel.id) focusSelected(); } });

    // TransformControls -> data
    let tcMoved = false;
    tc.addEventListener("dragging-changed", (e) => { orbit.enabled = !e.value && viewTab === "scene"; });
    tc.addEventListener("change", invalidate);
    tc.addEventListener("mouseDown", () => { tcMoved = false; beginEdit(); });
    tc.addEventListener("objectChange", () => {
      const o = selGo(); const e = o && W.entry(o.id); if (!e) return; tcMoved = true;
      const n = e.node;
      if (tc.mode === "translate") o.pos = n.position.toArray().map(r4);
      else if (tc.mode === "rotate") { _eu.setFromQuaternion(n.quaternion, "YXZ"); o.rot = [_eu.x / DEG, _eu.y / DEG, _eu.z / DEG].map(r4); }
      else o.scl = n.scale.toArray().map(r4);
      if (comp(o, "light") && comp(o, "light").light === "Directional") W.syncSun();
      syncInspValues();
    });
    tc.addEventListener("mouseUp", () => { endEdit(); if (tcMoved) renderInsp(); });

    // ---------------- press / long-press / drag helper (mouse + touch) ----------------
    let drag = null;
    function delegatePress(container, rowSel, H) {
      let st = null;
      const clear = () => { if (st && st.lp) clearTimeout(st.lp); if (st && st.row) st.row.classList.remove("uty-armed"); st = null; };
      container.addEventListener("pointerdown", (e) => {
        const row = e.target.closest(rowSel); if (!row || !container.contains(row) || e.target.closest("input,select,.uty-nopress")) return;
        if (e.button === 2) return;
        clear();
        st = { row, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse", armed: e.pointerType === "mouse", long: false, moved: false };
        if (st.touch) st.lp = setTimeout(() => { if (!st || st.moved) return; st.armed = true; st.long = true; row.classList.add("uty-armed"); try { navigator.vibrate && navigator.vibrate(8); } catch (er) {} }, 420);
      });
      container.addEventListener("pointermove", (e) => {
        if (!st || st.id !== e.pointerId) return;
        const d = Math.hypot(e.clientX - st.x, e.clientY - st.y);
        if (!st.moved && d > (st.touch ? 9 : 5)) {
          st.moved = true;
          if (st.armed && H.drag) { const pl = H.drag(st.row); if (pl) { startDrag(pl, e); try { container.releasePointerCapture && container.releasePointerCapture(e.pointerId); } catch (er) {} } clearTimeout(st.lp); st = null; return; }
          clear();
        }
      });
      container.addEventListener("touchmove", (e) => { if ((st && st.armed && st.touch) || drag) e.preventDefault(); }, { passive: false });
      container.addEventListener("pointerup", (e) => {
        if (!st || st.id !== e.pointerId) return;
        const s = st; clear();
        if (s.moved) return;
        if (s.long) { if (H.ctx) H.ctx(s.row, e); return; }
        const now = performance.now();
        if (H.dbl && s.row.__lastTap && now - s.row.__lastTap < 380) { s.row.__lastTap = 0; H.dbl(s.row, e); return; }
        s.row.__lastTap = now;
        if (H.tap) H.tap(s.row, e);
      });
      container.addEventListener("pointercancel", clear);
      container.addEventListener("contextmenu", (e) => { e.preventDefault(); const row = e.target.closest(rowSel); clear(); if (H.ctx) H.ctx(row, e); });
    }
    function startDrag(payload, e) {
      const g = el(`<div class="uty-ghost">${payload.icon ? ic(payload.icon, 14) : ""}<span></span></div>`); g.querySelector("span").textContent = payload.label;
      root.appendChild(g);
      drag = { payload, ghost: g, target: null };
      const rr = root.getBoundingClientRect();
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        g.style.transform = `translate(${ev.clientX - rr.left + 12}px, ${ev.clientY - rr.top + 8}px)`;
        dropHover(ev.clientX, ev.clientY);
      };
      const end = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", end, true); window.removeEventListener("pointercancel", end, true);
        const d = drag; drag = null; g.remove(); clearDropMarks();
        if (ev.type === "pointerup" && d) doDrop(d.payload, ev.clientX, ev.clientY);
      };
      window.addEventListener("pointermove", move, true); window.addEventListener("pointerup", end, true); window.addEventListener("pointercancel", end, true);
      move(e);
    }
    function clearDropMarks() { root.querySelectorAll(".uty-drop-in,.uty-drop-before,.uty-drop-after,.uty-drop-zone").forEach((x) => x.classList.remove("uty-drop-in", "uty-drop-before", "uty-drop-after", "uty-drop-zone")); }
    function dropInfo(x, y) {
      const t = document.elementFromPoint(x, y); if (!t || !root.contains(t)) return null;
      const row = t.closest(".uty-hrow");
      if (row && hlist.contains(row)) {
        if (!row.dataset.id) return { where: "hroot", row };
        const r = row.getBoundingClientRect(), f = (y - r.top) / r.height;
        return { where: "hrow", row, id: row.dataset.id, zone: f < 0.28 ? "before" : f > 0.72 ? "after" : "in" };
      }
      if (t.closest(".uty-hlist")) return { where: "hempty" };
      if (t.closest(".uty-p-proj")) return { where: "proj" };
      if (t === canvas || t.closest(".uty-cwrap")) return { where: "scene" };
      return null;
    }
    function dropHover(x, y) {
      clearDropMarks(); const d = dropInfo(x, y); if (!d || !drag) return;
      const k = drag.payload.kind;
      if (d.where === "hrow") d.row.classList.add(k === "go" ? (d.zone === "in" ? "uty-drop-in" : d.zone === "before" ? "uty-drop-before" : "uty-drop-after") : "uty-drop-in");
      else if (d.where === "hempty" || d.where === "hroot") hlist.classList.add("uty-drop-zone");
      else if (d.where === "proj" && k === "go") P.proj.classList.add("uty-drop-zone");
      else if (d.where === "scene" && k !== "go") cwrap.classList.add("uty-drop-zone");
    }
    function doDrop(pl, x, y) {
      const d = dropInfo(x, y); if (!d) return;
      if (pl.kind === "go") {
        if (d.where === "hrow") {
          if (d.id === pl.id) return;
          const t = byId(d.id); if (!t) return;
          if (d.zone === "in") reparent(pl.id, d.id, null);
          else if (d.zone === "before") reparent(pl.id, t.parent, d.id);
          else { const sib = childrenOf(t.parent); const i = sib.indexOf(t); const nx = expanded.has(t.id) && childrenOf(t.id).length ? null : sib[i + 1]; if (expanded.has(t.id) && childrenOf(t.id).length) reparent(pl.id, t.id, childrenOf(t.id)[0].id); else reparent(pl.id, t.parent, nx && nx.id !== pl.id ? nx.id : (sib[i + 2] ? sib[i + 2].id : null)); }
        } else if (d.where === "hempty" || d.where === "hroot") reparent(pl.id, null, null);
        else if (d.where === "proj") { const p = makePrefab(pl.id); if (p) select({ kind: "asset", type: "prefab", id: p.id }); }
      } else if (pl.kind === "prefab") {
        if (d.where === "hrow") instantiatePrefab(pl.id, { parent: d.id });
        else if (d.where === "hempty" || d.where === "hroot") instantiatePrefab(pl.id, {});
        else if (d.where === "scene" && viewTab === "scene") { const p = groundAt(x, y); instantiatePrefab(pl.id, { pos: [p.x, p.y + 0.5, p.z] }); }
      } else if (pl.kind === "material") {
        if (d.where === "hrow" && d.id) { if (assignMaterial(d.id, pl.id)) hint("Assigned " + pl.label); }
        else if (d.where === "scene" && viewTab === "scene") { const h = pickAt(x, y); if (h && h.object.isMesh) { if (assignMaterial(h.object.userData.id, pl.id)) { hint("Assigned " + pl.label + " to " + byId(h.object.userData.id).name); select({ kind: "go", id: h.object.userData.id }); } } }
      } else if (pl.kind === "script") {
        const tid = d.where === "hrow" ? d.id : d.where === "scene" && viewTab === "scene" ? ((pickAt(x, y) || { object: { userData: {} } }).object.userData.id) : null;
        if (tid) { addComponent(byId(tid), SCRIPT_OF[pl.id]); select({ kind: "go", id: tid }); }
      }
    }

    // ---------------- Hierarchy ----------------
    function objIcon(o) {
      if (o.prefab) return "prefab";
      if (comp(o, "camera")) return "camera";
      const l = comp(o, "light"); if (l) return l.light === "Directional" ? "sun" : l.light === "Spot" ? "spot" : "bulb";
      return "cube";
    }
    function renderHier(scroll) {
      const f = hsearch.value.trim().toLowerCase();
      const frag = document.createDocumentFragment();
      const sceneRow = el(`<div class="uty-hrow uty-hscene">${ic("chevD", 10)}<span class="uty-hic">${LOGO(13)}</span><b></b><span class="uty-grow"></span><button class="uty-ibtn uty-nopress uty-hmore" aria-label="Scene menu">${ic("more", 13)}</button></div>`);
      sceneRow.querySelector("b").textContent = sc.name + (dirty ? "*" : "");
      sceneRow.querySelector(".uty-hmore").onclick = (e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); ctx.menu([{ label: "Save Scene", key: K + "S", act: save }, { sep: 1 }, { label: "GameObject", sub: createItems(null) }], { x: b.left, y: b.bottom }); };
      frag.appendChild(sceneRow);
      const activeIn = (o) => W.activeInHierarchy(o);
      function addRows(pid, depth) {
        childrenOf(pid).forEach((o) => {
          const kids = childrenOf(o.id).length > 0;
          const match = !f || o.name.toLowerCase().indexOf(f) >= 0;
          if (f && !match) { addRows(o.id, depth); return; }
          const open = expanded.has(o.id) || !!f;
          const row = el(`<div class="uty-hrow${sel && sel.kind === "go" && sel.id === o.id ? " sel" : ""}${activeIn(o) ? "" : " off"}${o.prefab ? " pf" : ""}" data-id="${o.id}" role="treeitem" style="--d:${f ? 0 : depth}"><span class="uty-fold${kids && !f ? "" : " none"}">${kids && !f ? ic(open ? "chevD" : "chevR", 10) : ""}</span><span class="uty-hic">${ic(objIcon(o), 14)}</span><span class="uty-hname"></span>${o.prefab ? `<span class="uty-pfarrow">${ic("chevR", 9)}</span>` : ""}</div>`);
          row.querySelector(".uty-hname").textContent = o.name;
          frag.appendChild(row);
          if (kids && open && !f) addRows(o.id, depth + 1);
        });
      }
      addRows(null, 1);
      hlist.innerHTML = ""; hlist.appendChild(frag);
      if (scroll !== false) { const s = hlist.querySelector(".uty-hrow.sel"); if (s && s.scrollIntoView) { const r = s.getBoundingClientRect(), lr = hlist.getBoundingClientRect(); if (r.top < lr.top || r.bottom > lr.bottom) s.scrollIntoView({ block: "nearest" }); } }
    }
    hsearch.addEventListener("input", () => renderHier());
    hsearch.addEventListener("keydown", (e) => e.stopPropagation());
    hlist.addEventListener("click", (e) => {
      const f = e.target.closest(".uty-fold"); if (!f || f.classList.contains("none")) return;
      const id = f.parentElement.dataset.id; if (!id) return;
      e.stopPropagation(); if (expanded.has(id)) expanded.delete(id); else expanded.add(id); renderHier(false); persistSoon();
    });
    function hierMenu(o, e) {
      const items = o ? [
        { label: "Rename", key: "F2", act: () => renameInline(o.id) },
        { label: "Duplicate", key: K + "D", act: () => { select({ kind: "go", id: o.id }); duplicate(); } },
        { label: "Delete", key: "Del", act: () => { select({ kind: "go", id: o.id }); deleteSelected(); } },
        { sep: 1 },
        { label: "Create Empty Child", act: () => createObject("Empty", { parent: o.id }) },
        { label: "Create Prefab", act: () => { const p = makePrefab(o.id); if (p) select({ kind: "asset", type: "prefab", id: p.id }); } },
        { label: "Unparent", disabled: !o.parent, act: () => reparent(o.id, null, null) },
        { sep: 1 },
        { label: "Frame Selected", key: "F", act: () => { select({ kind: "go", id: o.id }); focusSelected(); } },
        { label: o.active ? "Deactivate" : "Activate", act: () => { edit(() => { o.active = !o.active; }); W.syncActive(o); renderHier(); renderInsp(); invalidate(); } },
        { sep: 1 },
        { label: "3D Object", sub: () => MESHES.map((m) => ({ label: m, act: () => createObject(m, { parent: o.id }) })) },
      ] : createItems(null);
      ctx.menu(items, { x: e.clientX, y: e.clientY });
    }
    delegatePress(hlist, ".uty-hrow", {
      tap: (row) => { if (row.dataset.id) select({ kind: "go", id: row.dataset.id }, { scroll: false }); },
      dbl: (row) => { if (row.dataset.id) { select({ kind: "go", id: row.dataset.id }, { scroll: false }); if (coarse()) focusSelected(); else renameInline(row.dataset.id); } },
      ctx: (row, e) => { const o = row && row.dataset.id ? byId(row.dataset.id) : null; if (o) select({ kind: "go", id: o.id }, { scroll: false }); hierMenu(o, e); },
      drag: (row) => { const o = row.dataset.id && byId(row.dataset.id); return o && !playing ? { kind: "go", id: o.id, label: o.name, icon: objIcon(o) } : null; },
    });
    hlist.addEventListener("pointerdown", (e) => { if (e.target === hlist && sel && sel.kind === "go" && e.button === 0) select(null); });
    function renameInline(id) {
      const row = hlist.querySelector(`.uty-hrow[data-id="${id}"]`), o = byId(id); if (!row || !o) return;
      if (coarse()) { ctx.promptBox("Rename GameObject", "Name", o.name).then((v) => { if (v) renameObj(id, v); }); return; }
      const nm = row.querySelector(".uty-hname");
      const inp = el(`<input class="uty-rename" type="text" maxlength="48" spellcheck="false">`); inp.value = o.name;
      nm.replaceWith(inp); inp.focus(); inp.select();
      let done = false;
      const fin = (ok) => { if (done) return; done = true; if (ok) renameObj(id, inp.value); else renderHier(false); };
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") fin(true); else if (e.key === "Escape") fin(false); });
      inp.addEventListener("blur", () => fin(true));
    }
    function createItems(parent) {
      return [
        { label: "Create Empty", key: K + "Shift+N", act: () => createObject("Empty", { parent }) },
        { sep: 1 },
        { label: "3D Object", sub: () => MESHES.map((m) => ({ label: m, act: () => createObject(m, { parent }) })) },
        { label: "Light", sub: () => [["Directional", "Directional Light"], ["Point", "Point Light"], ["Spot", "Spotlight"]].map((m) => ({ label: m[1], act: () => createObject(m[0], { parent }) })) },
        { label: "Camera", act: () => createObject("Camera", { parent }) },
      ];
    }
    P.hier.querySelector(".uty-hadd").onclick = (e) => { const b = e.currentTarget.getBoundingClientRect(); ctx.menu(createItems(null), { x: b.left, y: b.bottom + 2 }); };

    // ---------------- Inspector ----------------
    let insRefs = [];
    function syncInspValues() {
      insRefs = insRefs.filter((r) => r.el.isConnected);
      insRefs.forEach((r) => { if (document.activeElement !== r.el) { const v = fmt(r.get()); if (r.el.value !== v) r.el.value = v; } });
    }
    function evalNum(s) {
      s = String(s).trim().replace(/,/g, "."); if (s === "") return null;
      if (!/^[-+*/().\d\se]+$/i.test(s)) return null;
      try { const v = Function('"use strict";return (' + s + ")")(); return isFinite(v) ? +v : null; } catch (e) { return null; }
    }
    function numInput(get, set, o) {
      o = o || {};
      const inp = el(`<input class="uty-num" type="text" inputmode="decimal" spellcheck="false" autocomplete="off">`);
      inp.value = fmt(get());
      inp.addEventListener("focus", () => { if (!coarse()) setTimeout(() => inp.select(), 0); });
      const commit = () => { let v = evalNum(inp.value); if (v == null) { inp.value = fmt(get()); return; } if (o.min != null) v = Math.max(o.min, v); if (o.max != null) v = Math.min(o.max, v); if (o.int) v = Math.round(v); if (v !== get()) edit(() => set(v)); inp.value = fmt(get()); if (o.after) o.after(); };
      inp.addEventListener("change", commit);
      inp.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") { commit(); inp.blur(); } else if (e.key === "Escape") { inp.value = fmt(get()); inp.blur(); } });
      insRefs.push({ el: inp, get });
      return inp;
    }
    function scrub(label, get, set, stepv, o) {
      o = o || {};
      label.classList.add("uty-scrub");
      label.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return; e.preventDefault();
        const x0 = e.clientX, v0 = get(); let moved = false;
        try { label.setPointerCapture(e.pointerId); } catch (er) {}
        const mv = (ev) => {
          const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 3) return;
          if (!moved) { moved = true; beginEdit(); }
          let v = v0 + dx * stepv * (ev.shiftKey ? 10 : ev.altKey ? 0.1 : 1);
          if (o.min != null) v = Math.max(o.min, v); if (o.max != null) v = Math.min(o.max, v);
          v = Math.round(v * 1000) / 1000; set(v); syncInspValues(); if (o.live) o.live(); invalidate();
        };
        const up = () => { label.removeEventListener("pointermove", mv); label.removeEventListener("pointerup", up); label.removeEventListener("pointercancel", up); if (moved) { endEdit(); if (o.after) o.after(); } };
        label.addEventListener("pointermove", mv); label.addEventListener("pointerup", up); label.addEventListener("pointercancel", up);
      });
    }
    function row(label, ctrl, cls) { const r = el(`<div class="uty-row ${cls || ""}"><label class="uty-lbl"></label><div class="uty-ctl"></div></div>`); r.querySelector("label").textContent = label; if (ctrl) r.querySelector(".uty-ctl").appendChild(ctrl); return r; }
    function vec3Row(label, arr, after, stepv, o) {
      const box = el(`<div class="uty-v3"></div>`);
      ["X", "Y", "Z"].forEach((ax, i) => {
        const l = el(`<span class="uty-ax uty-ax-${ax.toLowerCase()}">${ax}</span>`);
        const get = () => arr()[i], set = (v) => { arr()[i] = v; after(); };
        const inp = numInput(get, set, o);
        scrub(l, get, set, stepv, Object.assign({}, o || {}, { live: null }));
        const w = el(`<span class="uty-axw"></span>`); w.appendChild(l); w.appendChild(inp); box.appendChild(w);
      });
      return row(label, box, "uty-row-v3");
    }
    function checkbox(get, set) { const c = el(`<label class="uty-check"><input type="checkbox"><i></i></label>`); const i = c.querySelector("input"); i.checked = !!get(); i.onchange = () => { edit(() => set(i.checked)); }; return c; }
    function selectEl(opts, get, set) { const s = el(`<select class="uty-sel"></select>`); opts.forEach((v) => { const op = document.createElement("option"); if (Array.isArray(v)) { op.value = v[0]; op.textContent = v[1]; } else op.value = op.textContent = v; s.appendChild(op); }); s.value = get() == null ? "" : get(); s.onchange = () => edit(() => set(s.value === "" ? null : s.value)); s.addEventListener("keydown", (e) => e.stopPropagation()); return s; }
    function colorEl(get, set, live) {
      const c = el(`<label class="uty-color"><input type="color"><span></span></label>`); const i = c.querySelector("input"), sw = c.querySelector("span");
      i.value = get(); sw.style.background = get();
      let open = false;
      i.addEventListener("input", () => { if (!open) { open = true; beginEdit(); } set(i.value); sw.style.background = i.value; if (live) live(); invalidate(); });
      i.addEventListener("change", () => { if (!open) beginEdit(); open = false; set(i.value); endEdit(); });
      return c;
    }
    function sliderEl(get, set, f, live) {
      const box = el(`<div class="uty-slider"><input type="range"></div>`); const r = box.querySelector("input");
      r.min = f.min; r.max = f.max; r.step = f.step || (f.max - f.min > 10 ? 1 : 0.01); r.value = get();
      let open = false;
      r.addEventListener("input", () => { if (!open) { open = true; beginEdit(); } set(+r.value); syncInspValues(); if (live) live(); invalidate(); });
      r.addEventListener("change", () => { open = false; endEdit(); });
      const n = numInput(get, (v) => { set(v); r.value = v; if (live) live(); }, { min: f.min, max: f.max });
      insRefs.push({ el: r, get });
      box.appendChild(n); return box;
    }
    function foldKey(k) { return L.folded.indexOf(k) >= 0; }
    function compBlock(title, icon, key, opts) {
      opts = opts || {};
      const b = el(`<div class="uty-comp${foldKey(key) ? " folded" : ""}"><div class="uty-ch"><span class="uty-cfold">${ic("chevD", 10)}</span><span class="uty-cic">${ic(icon, 15)}</span><span class="uty-cen"></span><b></b><span class="uty-grow"></span><button class="uty-ibtn uty-cmore" aria-label="Component menu">${ic("more", 13)}</button></div><div class="uty-cb"></div></div>`);
      b.querySelector("b").textContent = title;
      if (opts.enabled) b.querySelector(".uty-cen").appendChild(opts.enabled);
      const head = b.querySelector(".uty-ch");
      head.addEventListener("click", (e) => { if (e.target.closest(".uty-cmore,.uty-check")) return; b.classList.toggle("folded"); const i = L.folded.indexOf(key); if (i >= 0) L.folded.splice(i, 1); else L.folded.push(key); persistSoon(); });
      const more = b.querySelector(".uty-cmore");
      if (opts.menu) more.onclick = (e) => { e.stopPropagation(); const r = more.getBoundingClientRect(); ctx.menu(opts.menu(), { x: r.right - 180, y: r.bottom }); }; else more.style.visibility = "hidden";
      return { el: b, body: b.querySelector(".uty-cb") };
    }
    function liveComp(o, c) {
      const e = W.entry(o.id);
      if (c.type === "light" && e && e.light && e.lightType === c.light && e.lightShadow === (c.shadows !== "No Shadows" && c.light !== "Point")) {
        e.light.color.set(c.color); e.light.intensity = c.intensity * (LIGHT_K[c.light] || 1);
        if (c.light !== "Directional") e.light.distance = Math.max(0.01, c.range);
        if (c.light === "Spot") e.light.angle = (clamp(c.spotAngle, 1, 179) * DEG) / 2;
        if (sel && sel.id === o.id && c.light !== "Directional") W.setSelected(o.id, true);
      } else if (c.type === "camera") { W.updateHelpers(); }
      else if (c.type === "meshfilter" || c.type === "meshrenderer" || c.type === "light" || c.type === "camera") W.attach(o);
      if (c.type === "light") W.syncSun();
      invalidate();
    }
    function addComponent(o, type) {
      if (!o || !COMP[type]) return;
      if (comp(o, type)) { hint("“" + o.name + "” already has a " + COMP[type].name + "."); return; }
      if (COMP[type].collider && o.comps.some((c) => COMP[c.type].collider) && false) return;
      edit(() => {
        const c = compDefaults(type);
        if (type === "follow") { const pl = sc.objects.find((x) => x.tag === "Player" || comp(x, "player")); if (pl && pl.id !== o.id) c.target = pl.id; }
        if (type === "light") { c.light = "Point"; }
        o.comps.push(c);
        if (type === "player" && !comp(o, "rigidbody")) { const rb = compDefaults("rigidbody"); rb.friction = 0; o.comps.push(rb); log("log", "PlayerController requires a Rigidbody: one was added to " + o.name + ".", "RequireComponent"); }
        if (type === "meshrenderer" && !comp(o, "meshfilter")) o.comps.push(compDefaults("meshfilter"));
      });
      W.attach(o); renderInsp(); renderHier(false); invalidate();
    }
    function removeComponent(o, c) {
      edit(() => { o.comps = o.comps.filter((x) => x !== c); });
      W.attach(o); renderInsp(); renderHier(false); invalidate();
    }
    function compMenu(o, c) {
      const i = o.comps.indexOf(c);
      return [
        { label: "Reset", act: () => { edit(() => { const d = compDefaults(c.type); Object.keys(d).forEach((k) => { if (k !== "material" && k !== "target") c[k] = d[k]; }); }); liveComp(o, c); W.attach(o); renderInsp(); } },
        { sep: 1 },
        { label: "Remove Component", act: () => removeComponent(o, c) },
        { label: "Move Up", disabled: i <= 0, act: () => { edit(() => { o.comps.splice(i, 1); o.comps.splice(i - 1, 0, c); }); renderInsp(); } },
        { label: "Move Down", disabled: i >= o.comps.length - 1, act: () => { edit(() => { o.comps.splice(i, 1); o.comps.splice(i + 1, 0, c); }); renderInsp(); } },
      ];
    }
    function fieldCtl(f, c, o, rerender) {
      const get = () => c[f.k], live = () => liveComp(o, c);
      const set = (v) => { c[f.k] = v; live(); };
      const after = () => { if (f.k === "light" || f.k === "clearFlags" || f.k === "mesh" || f.k === "shadows") { W.attach(o); if (sel && sel.id === o.id) W.setSelected(o.id, true); rerender(); } };
      switch (f.type) {
        case "vec3": return vec3Row(f.label, () => c[f.k], () => live(), 0.02);
        case "float": { const n = numInput(get, set, { min: f.min, max: f.max }); const r = row(f.label, n); scrub(r.querySelector("label"), get, set, f.max > 100 ? 0.1 : 0.02, { min: f.min, max: f.max }); return r; }
        case "slider": return row(f.label, sliderEl(get, set, f));
        case "bool": return row(f.label, checkbox(get, (v) => { set(v); after(); }));
        case "enum": return row(f.label, selectEl(f.opts, get, (v) => { set(v); after(); }));
        case "color": return row(f.label, colorEl(get, (v) => { c[f.k] = v; }, live));
        case "objref": {
          const opts = [["", "None (Transform)"]].concat(sc.objects.filter((x) => x.id !== o.id).map((x) => [x.id, x.name]));
          return row(f.label, selectEl(opts, get, (v) => { c[f.k] = v; }));
        }
        case "material": {
          const m = matById(c.material);
          const b = el(`<button class="uty-objf"><span class="uty-mball" style="--c:${m ? m.color : "#dcdcdc"}"></span><span class="uty-objf-n"></span><span class="uty-objf-p">${ic("pivot", 11)}</span></button>`);
          b.querySelector(".uty-objf-n").textContent = m ? m.name : "Default-Material";
          b.onclick = () => {
            const r = b.getBoundingClientRect();
            ctx.menu([{ header: "Select Material" }, { label: "Default-Material", checked: !c.material, act: () => { edit(() => { c.material = null; }); W.attach(o); renderInsp(); invalidate(); } }, { sep: 1 }]
              .concat(sc.assets.materials.map((mm) => ({ label: mm.name, checked: c.material === mm.id, act: () => { edit(() => { c.material = mm.id; }); W.attach(o); renderInsp(); invalidate(); } })))
              .concat([{ sep: 1 }, { label: "Create New Material", act: () => { const nm = createMaterial({ name: o.name + " Material", color: m ? m.color : "#ffffff" }); edit(() => { c.material = nm.id; }); W.attach(o); renderInsp(); renderProj(); invalidate(); } }]), { x: r.left, y: r.bottom });
          };
          return row(f.label, b);
        }
      }
      return null;
    }
    // Material editor (shared by the Mesh Renderer section and the material asset inspector)
    function materialEditor(box, m, onCreate) {
      const ensure = () => { if (m) return m; m = onCreate(); return m; };
      const upd = () => { if (m) W.updateMaterial(m.id); invalidate(); renderProjSoon(); };
      const get = (k, d) => () => (m ? m[k] : d);
      const set = (k) => (v) => { const mm = ensure(); mm[k] = v; upd(); };
      const alb = el(`<div class="uty-alb"></div>`);
      alb.appendChild(colorEl(get("color", "#ffffff"), (v) => { const mm = ensure(); mm.color = v; }, upd));
      alb.appendChild(selectEl(["None", "Grid", "Checker"], get("texture", "None"), (v) => { set("texture")(v); }));
      box.appendChild(row("Albedo", alb));
      box.appendChild(row("Metallic", sliderEl(get("metallic", 0), set("metallic"), { min: 0, max: 1, step: 0.01 })));
      box.appendChild(row("Smoothness", sliderEl(get("smoothness", 0.5), set("smoothness"), { min: 0, max: 1, step: 0.01 })));
      const tn = numInput(get("tiling", 1), set("tiling"), { min: 0.01, max: 1000 }); const tr = row("Tiling", tn); scrub(tr.querySelector("label"), get("tiling", 1), set("tiling"), 0.05, { min: 0.01 }); box.appendChild(tr);
      const em = el(`<div class="uty-alb"></div>`); em.appendChild(checkbox(get("emission", false), (v) => set("emission")(v))); em.appendChild(colorEl(get("emissionColor", "#000000"), (v) => { const mm = ensure(); mm.emissionColor = v; }, upd));
      box.appendChild(row("Emission", em));
    }
    function inspectObject(o) {
      const head = el(`<div class="uty-ih"><span class="uty-ih-ic">${ic(objIcon(o), 26)}</span><div class="uty-ih-r"><div class="uty-ih-l1"><span class="uty-ih-act"></span><input class="uty-ih-name" type="text" maxlength="48" spellcheck="false" aria-label="Name"><label class="uty-ih-static"><span>Static</span></label></div>
        <div class="uty-ih-l2"><label>Tag</label><span class="uty-tagsel"></span><label>Layer</label><span class="uty-laysel"></span></div></div></div>`);
      head.querySelector(".uty-ih-act").appendChild(checkbox(() => o.active, (v) => { o.active = v; W.syncActive(o); renderHier(false); invalidate(); }));
      head.querySelector(".uty-ih-static").prepend(checkbox(() => o.isStatic, (v) => { o.isStatic = v; }));
      const nm = head.querySelector(".uty-ih-name"); nm.value = o.name;
      nm.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") nm.blur(); else if (e.key === "Escape") { nm.value = o.name; nm.blur(); } });
      nm.addEventListener("change", () => renameObj(o.id, nm.value));
      head.querySelector(".uty-tagsel").appendChild(selectEl(TAGS, () => o.tag, (v) => { o.tag = v; }));
      head.querySelector(".uty-laysel").appendChild(selectEl(LAYERS, () => o.layer, (v) => { o.layer = v; }));
      ibody.appendChild(head);
      if (o.prefab) { const pf = sc.assets.prefabs.find((p) => p.id === o.prefab); if (pf) { const pr = el(`<div class="uty-pfbar"><span>Prefab</span><button class="uty-hbtn sm">Select Asset</button></div>`); pr.querySelector("button").onclick = () => select({ kind: "asset", type: "prefab", id: pf.id }); ibody.appendChild(pr); } }
      // Transform
      const tf = compBlock("Transform", "transform", "transform", { menu: () => [{ label: "Reset", act: () => { edit(() => { o.pos = [0, 0, 0]; o.rot = [0, 0, 0]; o.scl = [1, 1, 1]; }); W.setTransform(o); renderInsp(); invalidate(); } }] });
      const after = () => { W.setTransform(o); if (comp(o, "light")) W.syncSun(); W.updateHelpers(); invalidate(); };
      tf.body.appendChild(vec3Row("Position", () => o.pos, after, 0.05));
      tf.body.appendChild(vec3Row("Rotation", () => o.rot, after, 0.5));
      tf.body.appendChild(vec3Row("Scale", () => o.scl, after, 0.01));
      ibody.appendChild(tf.el);
      let matShown = null;
      o.comps.forEach((c) => {
        const def = COMP[c.type]; if (!def) return;
        const hasEnable = c.type !== "rigidbody" && c.type !== "meshfilter";
        const en = hasEnable ? checkbox(() => c.enabled !== false, (v) => { c.enabled = v; W.attach(o); if (sel && sel.id === o.id) W.setSelected(o.id, true); invalidate(); }) : null;
        const blk = compBlock(def.name + (def.script ? " (Script)" : ""), def.icon, c.type, { enabled: en, menu: () => compMenu(o, c) });
        if (def.script) { const sf = el(`<button class="uty-objf dis">${ic("cs", 13)}<span class="uty-objf-n"></span></button>`); sf.querySelector("span").textContent = def.script; sf.onclick = () => select({ kind: "asset", type: "script", id: def.script }); blk.body.appendChild(row("Script", sf)); }
        const rr = () => renderInsp();
        def.fields.forEach((f) => { if (f.show && !f.show(c)) return; const r = fieldCtl(f, c, o, rr); if (r) blk.body.appendChild(r); });
        if (c.type === "meshrenderer") matShown = c;
        ibody.appendChild(blk.el);
      });
      if (matShown) {
        const m = matById(matShown.material);
        const mb = compBlock((m ? m.name : "Default-Material") + " (Material)", "material", "material:" + (m ? m.id : "default"));
        mb.el.classList.add("uty-matblk");
        mb.el.querySelector(".uty-cic").innerHTML = `<span class="uty-mball" style="--c:${m ? m.color : "#dcdcdc"}"></span>`;
        mb.body.appendChild(row("Shader", selectEl(["Standard"], () => "Standard", () => {})));
        materialEditor(mb.body, m, () => { const nm = createMaterial({ name: o.name + " Material", color: "#ffffff" }); matShown.material = nm.id; W.attach(o); later(() => { renderInsp(); renderProj(); }, 0); return nm; });
        if (!m) mb.body.appendChild(el(`<p class="uty-note">Default-Material is built in. Editing it creates a new material for “${esc(o.name)}”.</p>`));
        ibody.appendChild(mb.el);
      }
      const add = el(`<div class="uty-addc"><button class="uty-hbtn">Add Component</button></div>`);
      add.querySelector("button").onclick = (e) => addComponentPopup(o, e.currentTarget);
      ibody.appendChild(add);
    }
    function addComponentPopup(o, anchor) {
      const r = anchor.getBoundingClientRect();
      const items = [];
      ADDABLE.forEach((g) => { items.push({ label: g[0], sub: () => g[1].map((t) => ({ label: COMP[t].name, disabled: !!comp(o, t), act: () => addComponent(o, t) })) }); });
      ctx.menu(items, { x: Math.max(r.left, r.left + r.width / 2 - 110), y: r.bottom + 2 });
    }
    function inspectAsset(a) {
      if (a.type === "material") {
        const m = matById(a.id); if (!m) { ibody.innerHTML = `<div class="uty-empty">This material no longer exists.</div>`; return; }
        const head = el(`<div class="uty-ih"><span class="uty-ih-ic"><span class="uty-mball big" style="--c:${m.color}"></span></span><div class="uty-ih-r"><div class="uty-ih-l1"><input class="uty-ih-name" type="text" maxlength="48" spellcheck="false"></div><div class="uty-ih-l2"><label>Shader</label><span class="uty-shsel"></span></div></div></div>`);
        const nm = head.querySelector("input"); nm.value = m.name;
        nm.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") nm.blur(); });
        nm.addEventListener("change", () => { const v = safeName(nm.value); if (v) { edit(() => { m.name = v; }); renderProj(); } });
        head.querySelector(".uty-shsel").appendChild(selectEl(["Standard"], () => "Standard", () => {}));
        ibody.appendChild(head);
        const blk = compBlock("Main Maps", "material", "mainmaps"); materialEditor(blk.body, m); ibody.appendChild(blk.el);
        const users = sc.objects.filter((o) => { const mr = comp(o, "meshrenderer"); return mr && mr.material === m.id; });
        const info = el(`<div class="uty-assetact"><p class="uty-note">Used by ${users.length} renderer${users.length === 1 ? "" : "s"}. Drag this material onto an object in the Scene view or Hierarchy to assign it.</p></div>`);
        const lg = lastGo && byId(lastGo);
        if (lg && comp(lg, "meshrenderer")) { const b = el(`<button class="uty-hbtn"></button>`); b.textContent = "Assign to “" + lg.name + "”"; b.onclick = () => { assignMaterial(lg.id, m.id); hint("Assigned " + m.name + " to " + lg.name); renderInsp(); }; info.appendChild(b); }
        ibody.appendChild(info);
        const prev = el(`<div class="uty-preview"><span class="uty-mball huge" style="--c:${m.color}"></span></div>`); ibody.appendChild(prev);
      } else if (a.type === "prefab") {
        const p = sc.assets.prefabs.find((x) => x.id === a.id); if (!p) { ibody.innerHTML = `<div class="uty-empty">This prefab no longer exists.</div>`; return; }
        const r = p.objects[0];
        const head = el(`<div class="uty-ih"><span class="uty-ih-ic">${ic("prefab", 26)}</span><div class="uty-ih-r"><div class="uty-ih-l1"><b class="uty-ih-title"></b></div><div class="uty-ih-l2"><small>Prefab Asset</small></div></div></div>`);
        head.querySelector("b").textContent = p.name; ibody.appendChild(head);
        const blk = compBlock("Root GameObject", "cube", "pfroot");
        blk.body.appendChild(el(`<p class="uty-note"></p>`)).textContent = r.name + " · " + p.objects.length + " GameObject" + (p.objects.length === 1 ? "" : "s") + " · Components: Transform" + (r.comps.length ? ", " + r.comps.map((c) => COMP[c.type].name).join(", ") : "");
        ibody.appendChild(blk.el);
        const act = el(`<div class="uty-assetact"><button class="uty-hbtn primary">Instantiate in Scene</button><button class="uty-hbtn">Select Instances</button></div>`);
        act.children[0].onclick = () => instantiatePrefab(p.id, {});
        act.children[1].onclick = () => { const i = sc.objects.find((o) => o.prefab === p.id); if (i) select({ kind: "go", id: i.id }); else hint("No instances of " + p.name + " in the scene."); };
        ibody.appendChild(act);
        ibody.appendChild(el(`<p class="uty-note">Tip: drag the prefab into the Scene view or the Hierarchy to place a copy.</p>`));
      } else if (a.type === "script") {
        const head = el(`<div class="uty-ih"><span class="uty-ih-ic">${ic("cs", 26)}</span><div class="uty-ih-r"><div class="uty-ih-l1"><b class="uty-ih-title"></b></div><div class="uty-ih-l2"><small>C# Script (MonoBehaviour)</small></div></div></div>`);
        head.querySelector("b").textContent = a.id + ".cs"; ibody.appendChild(head);
        const lg = lastGo && byId(lastGo);
        if (lg) { const b = el(`<div class="uty-assetact"><button class="uty-hbtn"></button></div>`); b.querySelector("button").textContent = "Add to “" + lg.name + "”"; b.querySelector("button").onclick = () => { addComponent(lg, SCRIPT_OF[a.id]); select({ kind: "go", id: lg.id }); }; ibody.appendChild(b); }
        const pre = el(`<pre class="uty-code"></pre>`); pre.textContent = CS[a.id] || ""; ibody.appendChild(pre);
      } else if (a.type === "scene") {
        const head = el(`<div class="uty-ih"><span class="uty-ih-ic">${LOGO(24)}</span><div class="uty-ih-r"><div class="uty-ih-l1"><b class="uty-ih-title"></b></div><div class="uty-ih-l2"><small>Scene Asset</small></div></div></div>`);
        head.querySelector("b").textContent = sc.name + ".unity"; ibody.appendChild(head);
        ibody.appendChild(el(`<p class="uty-note">${sc.objects.length} GameObjects · ${sc.assets.materials.length} materials · ${sc.assets.prefabs.length} prefabs. This scene is open in the Editor.</p>`));
        const b = el(`<div class="uty-assetact"><button class="uty-hbtn">Show in Explorer</button></div>`); b.querySelector("button").onclick = () => openFolder(PROJ_ROOT.concat([proj.name, "Assets", "Scenes"])); ibody.appendChild(b);
      } else if (a.type === "folder") {
        const head = el(`<div class="uty-ih"><span class="uty-ih-ic uty-fcol">${ic("folder", 26)}</span><div class="uty-ih-r"><div class="uty-ih-l1"><b class="uty-ih-title"></b></div><div class="uty-ih-l2"><small>Folder</small></div></div></div>`);
        head.querySelector("b").textContent = a.id; ibody.appendChild(head);
      }
    }
    function renderInsp() {
      const st = ibody.scrollTop;
      ibody.innerHTML = ""; insRefs = [];
      if (!sel) { ibody.appendChild(el(`<div class="uty-empty">Select a GameObject in the Hierarchy or Scene view, or an asset in the Project window, to see its properties here.</div>`)); return; }
      if (sel.kind === "go") { const o = byId(sel.id); if (!o) { sel = null; renderInsp(); return; } inspectObject(o); }
      else inspectAsset(sel);
      ibody.scrollTop = st;
    }

    // ---------------- Project window ----------------
    const FOLDERS = ["Materials", "Prefabs", "Scenes", "Scripts"];
    function assetsIn(folder) {
      if (folder === "Materials") return sc.assets.materials.map((m) => ({ type: "material", id: m.id, name: m.name, m }));
      if (folder === "Prefabs") return sc.assets.prefabs.map((p) => ({ type: "prefab", id: p.id, name: p.name }));
      if (folder === "Scenes") return [{ type: "scene", id: sc.name, name: sc.name }];
      if (folder === "Scripts") return Object.keys(CS).map((k) => ({ type: "script", id: k, name: k }));
      return FOLDERS.map((f) => ({ type: "folder", id: f, name: f }));
    }
    function thumb(a) {
      if (a.type === "material") return `<span class="uty-mball big${a.m.texture !== "None" ? " tex" : ""}" style="--c:${a.m.color}"></span>`;
      if (a.type === "prefab") return ic("prefab", 40);
      if (a.type === "script") return `<span class="uty-csdoc">${ic("script", 44)}<b>#</b></span>`;
      if (a.type === "scene") return `<span class="uty-scenet">${LOGO(34)}</span>`;
      return `<span class="uty-fcol">${ic("folder", 48)}</span>`;
    }
    let projT = 0;
    function renderProjSoon() { if (!projT) projT = later(() => { projT = 0; renderProj(); }, 120); }
    function renderProj() {
      const q = psearch.value.trim().toLowerCase();
      ptree.innerHTML = `<div class="uty-tr uty-tr-h">${ic("star", 12)}<span>Favorites</span></div>
        <div class="uty-tr${projFolder === "Assets" && !q ? " sel" : ""}" data-f="Assets">${ic("chevD", 9)}<span class="uty-fcol">${ic("folderO", 13)}</span><span>Assets</span></div>
        ${FOLDERS.map((f) => `<div class="uty-tr sub${projFolder === f && !q ? " sel" : ""}" data-f="${f}"><span class="uty-fcol">${ic("folder", 13)}</span><span>${f}</span></div>`).join("")}
        <div class="uty-tr" data-f="Packages">${ic("chevR", 9)}<span class="uty-fcol">${ic("folder", 13)}</span><span>Packages</span></div>`;
      pcrumb.innerHTML = q ? `<span>Search: <b></b></span>` : projFolder === "Assets" ? `<button data-f="Assets">Assets</button>` : projFolder === "Packages" ? `<button data-f="Packages">Packages</button>` : `<button data-f="Assets">Assets</button>${ic("chevR", 9)}<button data-f="${projFolder}">${projFolder}</button>`;
      if (q) pcrumb.querySelector("b").textContent = q;
      let items;
      if (q) items = FOLDERS.reduce((a, f) => a.concat(assetsIn(f)), []).filter((a) => a.name.toLowerCase().indexOf(q) >= 0);
      else if (projFolder === "Packages") items = ["Core RP Library", "Input System", "Physics", "TextMeshPro", "Unity UI"].map((n) => ({ type: "package", id: n, name: n }));
      else items = assetsIn(projFolder);
      pgrid.innerHTML = items.length ? "" : `<div class="uty-pempty">${q ? "No assets match your search." : "This folder is empty."}</div>`;
      items.forEach((a) => {
        const isSel = sel && sel.kind === "asset" && sel.type === a.type && sel.id === a.id;
        const t = el(`<div class="uty-asset${isSel ? " sel" : ""}" data-type="${a.type}" data-id="${esc(a.id)}" title=""><span class="uty-at">${a.type === "package" ? `<span class="uty-fcol pkg">${ic("cube", 40)}</span>` : thumb(a)}</span><span class="uty-an"></span></div>`);
        t.querySelector(".uty-an").textContent = a.name + (a.type === "script" ? ".cs" : "");
        t.title = a.name;
        pgrid.appendChild(t);
      });
    }
    psearch.addEventListener("input", renderProj);
    psearch.addEventListener("keydown", (e) => e.stopPropagation());
    ptree.addEventListener("click", (e) => { const r = e.target.closest(".uty-tr[data-f]"); if (!r) return; psearch.value = ""; projFolder = r.dataset.f; renderProj(); });
    pcrumb.addEventListener("click", (e) => { const b = e.target.closest("button[data-f]"); if (!b) return; psearch.value = ""; projFolder = b.dataset.f; renderProj(); });
    function openAsset(t) {
      const type = t.dataset.type, id = t.dataset.id;
      if (type === "folder") { projFolder = id; psearch.value = ""; renderProj(); return; }
      if (type === "prefab") { instantiatePrefab(id, {}); return; }
      if (type === "scene") { hint(sc.name + " is already open."); return; }
    }
    delegatePress(pgrid, ".uty-asset", {
      tap: (t) => { const type = t.dataset.type; if (type === "package") { hint("Packages are read-only."); return; } if (type === "folder" && touchCapable() && coarse()) { openAsset(t); return; } select({ kind: "asset", type, id: t.dataset.id }); },
      dbl: (t) => openAsset(t),
      ctx: (t, e) => {
        const type = t && t.dataset.type, id = t && t.dataset.id;
        const items = [{ label: "Create", sub: () => [{ label: "Material", act: () => { const m = createMaterial(); select({ kind: "asset", type: "material", id: m.id }); } }, { label: "Prefab (from selection)", disabled: !selGo(), act: () => { const p = makePrefab(sel.id); if (p) select({ kind: "asset", type: "prefab", id: p.id }); } }] }];
        if (type === "material" || type === "prefab") items.push({ sep: 1 }, { label: "Duplicate", disabled: type !== "material", act: () => { select({ kind: "asset", type, id }); duplicate(); } }, { label: "Rename", act: () => renameAsset(type, id) }, { label: "Delete", act: () => deleteAsset({ type, id }) });
        if (type === "prefab") items.push({ label: "Instantiate", act: () => instantiatePrefab(id, {}) });
        items.push({ sep: 1 }, { label: "Show in Explorer", act: () => openFolder(PROJ_ROOT.concat([proj.name, "Assets"])) });
        ctx.menu(items, { x: e.clientX, y: e.clientY });
      },
      drag: (t) => { const type = t.dataset.type, id = t.dataset.id; if (type === "material") { const m = matById(id); return m && { kind: "material", id, label: m.name, icon: "material" }; } if (type === "prefab") { const p = sc.assets.prefabs.find((x) => x.id === id); return p && { kind: "prefab", id, label: p.name, icon: "prefab" }; } if (type === "script") return { kind: "script", id, label: id + ".cs", icon: "cs" }; return null; },
    });
    function renameAsset(type, id) {
      const a = type === "material" ? matById(id) : sc.assets.prefabs.find((x) => x.id === id); if (!a) return;
      ctx.promptBox("Rename", "Name", a.name).then((v) => { v = safeName(v); if (!v) return; edit(() => { a.name = v; }); renderProj(); renderInsp(); });
    }
    P.proj.querySelector(".uty-padd").onclick = (e) => {
      const b = e.currentTarget.getBoundingClientRect();
      ctx.menu([{ label: "Material", act: () => { const m = createMaterial(); renderProj(); select({ kind: "asset", type: "material", id: m.id }); } }, { label: "Prefab (from selection)", disabled: !selGo(), act: () => { const p = makePrefab(sel.id); if (p) select({ kind: "asset", type: "prefab", id: p.id }); } }, { sep: 1 }, { label: "Show in Explorer", act: () => openFolder(PROJ_ROOT.concat([proj.name, "Assets"])) }], { x: b.left, y: b.bottom + 2 });
    };

    // ---------------- docking layout ----------------
    const LAYOUT = { wide: { left: ["hier"], right: ["insp"], bottom: ["proj", "cons"] }, narrow: { left: ["hier", "proj", "cons"], right: ["insp"], bottom: [] } };
    function renderDock(d) {
      const keys = LAYOUT[mode][d], dock = docks[d];
      dock.hidden = !keys.length;
      if (!keys.length) return;
      if (keys.indexOf(L.active[d]) < 0) L.active[d] = keys[0];
      const tabs = dock.querySelector(".uty-tabs"), bodyEl = dock.querySelector(".uty-dbody");
      tabs.innerHTML = keys.map((k) => `<button class="uty-tab${k === L.active[d] ? " on" : ""}" data-p="${k}">${ic(PANELS[k].icon, 13)}<span>${PANELS[k].name}</span></button>`).join("") + `<span class="uty-grow"></span>` + (d === "bottom" || (mode === "narrow" && d !== "center") ? `<button class="uty-ibtn uty-collapse" title="${L.collapsed ? "Expand" : "Collapse"}" aria-label="Collapse panel">${ic(L.collapsed ? "chevR" : "chevD", 10)}</button>` : "");
      keys.forEach((k) => { if (P[k].parentElement !== bodyEl) bodyEl.appendChild(P[k]); P[k].hidden = k !== L.active[d]; });
    }
    function applyLayoutClasses() {
      const w = root.clientWidth; if (!w) return;
      const m = w < 900 ? "narrow" : "wide";
      if (m !== mode) { mode = m; edEl.classList.toggle("uty-narrow", mode === "narrow"); ["left", "right", "bottom"].forEach(renderDock); }
      applyGrid();
      P.proj.classList.toggle("uty-pnarrow", P.proj.clientWidth > 0 && P.proj.clientWidth < 520);
    }
    function applyGrid() {
      const H = work.clientHeight || 600, Wd = work.clientWidth || 1000;
      if (mode === "wide") {
        const hw = clamp(L.hierW, 140, Math.max(160, Wd * 0.35)), iw = clamp(L.inspW, 220, Math.max(240, Wd * 0.4));
        work.style.gridTemplateColumns = `${hw}px 5px minmax(120px,1fr) 5px ${iw}px`;
        work.style.gridTemplateRows = `minmax(120px,1fr) 5px ${L.collapsed ? 27 : clamp(L.bottomH, 90, Math.max(100, H - 160))}px`;
      } else {
        work.style.gridTemplateColumns = `${L.nLeft}% 5px minmax(120px,1fr)`;
        work.style.gridTemplateRows = `minmax(140px,1fr) 5px ${L.collapsed ? "27px" : L.nBottom + "%"}`;
      }
      edEl.classList.toggle("uty-collapsed", L.collapsed);
    }
    root.querySelectorAll(".uty-dock").forEach((dock) => {
      dock.querySelector(".uty-tabs").addEventListener("click", (e) => {
        const c = e.target.closest(".uty-collapse"); if (c) { L.collapsed = !L.collapsed; ["left", "right", "bottom"].forEach(renderDock); applyGrid(); persistSoon(); return; }
        const b = e.target.closest(".uty-tab"); if (!b) return;
        if (b.dataset.v) { setView(b.dataset.v); return; }
        const d = dock.dataset.dock;
        if (L.collapsed) { L.collapsed = false; }
        L.active[d] = b.dataset.p; renderDock(d); applyGrid(); persistSoon();
        if (b.dataset.p === "proj") P.proj.classList.toggle("uty-pnarrow", P.proj.clientWidth > 0 && P.proj.clientWidth < 520);
        if (b.dataset.p === "cons") renderConsole();
      });
    });
    function showPanel(k) {
      const d = Object.keys(LAYOUT[mode]).find((x) => LAYOUT[mode][x].indexOf(k) >= 0); if (!d) return;
      L.active[d] = k; L.collapsed = false; renderDock(d); applyGrid();
    }
    // splitters
    root.querySelectorAll(".uty-split").forEach((sp) => {
      sp.addEventListener("pointerdown", (e) => {
        e.preventDefault(); try { sp.setPointerCapture(e.pointerId); } catch (er) {}
        const k = sp.dataset.split, x0 = e.clientX, y0 = e.clientY, s0 = Object.assign({}, L), wr = work.getBoundingClientRect();
        sp.classList.add("on");
        const mv = (ev) => {
          const dx = ev.clientX - x0, dy = ev.clientY - y0;
          if (mode === "wide") {
            if (k === "l") L.hierW = clamp(s0.hierW + dx, 140, wr.width * 0.45);
            else if (k === "r") L.inspW = clamp(s0.inspW - dx, 220, wr.width * 0.5);
            else { L.collapsed = false; L.bottomH = clamp(s0.bottomH - dy, 90, wr.height - 140); }
          } else {
            if (k === "l") L.nLeft = clamp(s0.nLeft + (dx / wr.width) * 100, 20, 80);
            else if (k === "b") { L.collapsed = false; L.nBottom = clamp(s0.nBottom - (dy / wr.height) * 100, 15, 80); }
          }
          applyGrid();
        };
        const up = () => { sp.classList.remove("on"); sp.removeEventListener("pointermove", mv); sp.removeEventListener("pointerup", up); sp.removeEventListener("pointercancel", up); renderDock("bottom"); renderDock("left"); persistSoon(); };
        sp.addEventListener("pointermove", mv); sp.addEventListener("pointerup", up); sp.addEventListener("pointercancel", up);
      });
    });

    // ---------------- menus ----------------
    const MENUS = {
      File: () => [
        { label: "New Project…", act: () => guardDirty().then((ok) => { if (ok) ctx.newProject(); }) },
        { label: "Open Project…", act: () => guardDirty().then((ok) => { if (ok) ctx.toHub(); }) },
        { sep: 1 },
        { label: "Save", key: K + "S", act: save },
        { label: "Save As Copy…", act: saveAsCopy },
        { sep: 1 },
        { label: "Build And Run", key: K + "B", act: buildAndRun },
        { sep: 1 },
        { label: "Close Project", act: () => guardDirty().then((ok) => { if (ok) ctx.toHub(); }) },
        { label: "Exit", act: () => guardDirty().then((ok) => { if (ok) ctx.closeWindow(); }) },
      ],
      Edit: () => [
        { label: "Undo", key: K + "Z", disabled: !undoStack.length || playing, act: undo },
        { label: "Redo", key: K + "Y", disabled: !redoStack.length || playing, act: redo },
        { sep: 1 },
        { label: "Duplicate", key: K + "D", disabled: !sel, act: duplicate },
        { label: "Rename", key: "F2", disabled: !selGo(), act: () => renameInline(sel.id) },
        { label: "Delete", key: "Del", disabled: !sel, act: deleteSelected },
        { sep: 1 },
        { label: "Frame Selected", key: "F", disabled: !selGo(), act: focusSelected },
        { sep: 1 },
        { label: playing ? "Stop" : "Play", key: K + "P", act: play },
        { label: "Pause", key: K + "Shift+P", checked: paused, act: () => setPaused(!paused) },
        { label: "Step", key: K + "Alt+P", act: step },
        { sep: 1 },
        { label: "Grid Snapping", checked: snapOn, act: () => { snapOn = !snapOn; applySnap(); persistSoon(); } },
      ],
      Assets: () => [
        { label: "Create", sub: () => [{ label: "Material", act: () => { const m = createMaterial(); renderProj(); showPanel("proj"); select({ kind: "asset", type: "material", id: m.id }); } }, { label: "Prefab (from selection)", disabled: !selGo(), act: () => { const p = makePrefab(sel.id); showPanel("proj"); if (p) select({ kind: "asset", type: "prefab", id: p.id }); } }] },
        { label: "Show in Explorer", act: () => openFolder(PROJ_ROOT.concat([proj.name])) },
        { label: "Open C# Project", act: () => modal("Open C# Project", "<p>The built-in scripts (Rotator, Bobber, PlayerController, FollowCamera, Collectible) are read-only in this edition. Select one in Assets › Scripts to read its source.</p>") },
      ],
      GameObject: () => createItems(null).concat([
        { sep: 1 },
        { label: "Create Empty Child", disabled: !selGo(), act: () => createObject("Empty", { parent: sel.id }) },
        { label: "Move To View", disabled: !selGo(), act: moveToView },
        { label: "Align With View", disabled: !selGo(), act: alignWithView },
      ]),
      Component: () => {
        const o = selGo();
        return [{ label: "Add…", disabled: !o, act: () => { showPanel("insp"); const b = ibody.querySelector(".uty-addc button"); if (b) addComponentPopup(o, b); } }, { sep: 1 }]
          .concat(ADDABLE.map((g) => ({ label: g[0], disabled: !o, sub: () => g[1].map((t) => ({ label: COMP[t].name, disabled: !!comp(o, t), act: () => addComponent(o, t) })) })));
      },
      Window: () => [
        { label: "General", sub: () => [["Scene", () => setView("scene")], ["Game", () => setView("game")], ["Inspector", () => showPanel("insp")], ["Hierarchy", () => showPanel("hier")], ["Project", () => showPanel("proj")], ["Console", () => { showPanel("cons"); renderConsole(); }]].map((x) => ({ label: x[0], act: x[1] })) },
        { sep: 1 },
        { label: "Reset Layout", act: resetLayout },
      ],
      Help: () => [
        { label: "About Unity…", act: about },
        { label: "Keyboard Shortcuts", act: shortcuts },
        { sep: 1 },
        { label: "Unity Hub", act: () => guardDirty().then((ok) => { if (ok) ctx.toHub(); }) },
      ],
    };
    let mbOpen = null;
    function openMenubar(name, btn) {
      const r = btn.getBoundingClientRect();
      root.querySelectorAll(".uty-mb").forEach((b) => b.classList.toggle("on", b === btn));
      mbOpen = name;
      ctx.menu(MENUS[name](), { x: r.left, y: r.bottom }, { keep: $(".uty-menubar"), onClose: () => { mbOpen = null; root.querySelectorAll(".uty-mb").forEach((b) => b.classList.remove("on")); } });
    }
    root.querySelectorAll(".uty-mb").forEach((b) => {
      b.addEventListener("click", () => { if (mbOpen === b.dataset.m) { ctx.closeMenu(); return; } openMenubar(b.dataset.m, b); });
      b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse" && mbOpen && mbOpen !== b.dataset.m) openMenubar(b.dataset.m, b); });
    });
    function resetLayout() { const n = normLayout({}); Object.keys(n).forEach((k) => { if (k !== "folded") L[k] = n[k]; }); ["left", "right", "bottom"].forEach(renderDock); applyGrid(); persistSoon(); invalidate(); }
    function about() {
      modal("About Unity", `<div class="uty-about">${LOGO(64, true)}<div><h3>Unity 6</h3><p>${VERSION} Personal</p><p class="uty-note">A miniature Unity editor for this PC: Three.js rendering, a simple rigid-body physics engine and built-in scripts. Scenes are saved to Documents › Unity Projects.</p></div></div>`, [{ t: "OK", primary: true }]);
    }
    function shortcuts() {
      const rows = [["Q / W / E / R", "Hand, Move, Rotate, Scale tool"], ["F", "Frame selected"], [K + "S", "Save scene"], [K + "P", "Play / Stop"], [K + "Shift+P", "Pause"], [K + "Alt+P", "Step"], [K + "D", "Duplicate"], ["Delete", "Delete selection"], ["F2", "Rename"], [K + "Z / " + K + "Y", "Undo / Redo"], [K + "B", "Build And Run"], [K + "Shift+N", "Create Empty"], ["Hold " + (K === "⌘" ? "⌘" : "Ctrl"), "Snap while dragging a gizmo"], ["WASD / arrows, Space", "Player Controller in Play mode"], ["Drag / one finger", "Orbit the Scene view"], ["Right or middle drag / two fingers", "Pan; wheel or pinch to zoom"]];
      modal("Keyboard Shortcuts", `<table class="uty-keys">${rows.map((r) => `<tr><td><kbd>${esc(r[0])}</kbd></td><td>${esc(r[1])}</td></tr>`).join("")}</table>`, [{ t: "Close", primary: true }], { wide: true });
    }
    const modal = ctx.modal;

    // ---------------- save / build ----------------
    function save() {
      if (playing) { hint("Exit Play mode to save the scene."); log("warn", "Saving is not allowed in Play mode.", "EditorSceneManager"); return false; }
      sc.editorCam = { pos: edCam.position.toArray().map(r4), target: orbit.target.toArray().map(r4) };
      try { writeText(sceneFilePath(proj.name), sceneJson(proj.name, sc)); vfsChanged(); }
      catch (e) { log("error", "Couldn't save the scene: " + (e.message || e)); return false; }
      dirty = false; updateTitle(); persistNow();
      const s = store(); const r = s.recent.find((x) => x.name === proj.name); if (r) { r.ts = Date.now(); saveState(); }
      log("log", "Saved Assets/Scenes/" + sc.name + ".unity", "EditorSceneManager");
      notify("Scene saved", "Documents › Unity Projects › " + proj.name + " › Assets › Scenes › " + sc.name + ".unity", () => openFolder(PROJ_ROOT.concat([proj.name, "Assets", "Scenes"])));
      return true;
    }
    function saveAsCopy() {
      ctx.promptBox("Save project as copy", "Project name", proj.name + " Copy").then((v) => {
        v = safeName(v); if (!v) return;
        if (peekFolder(PROJ_ROOT.concat(v))) { modal("Save As Copy", `<p>A project named “${esc(v)}” already exists.</p>`); return; }
        writeText(sceneFilePath(v), sceneJson(v, playing && playSnap ? JSON.parse(playSnap) : sc)); vfsChanged();
        const s = store(); s.recent.unshift({ name: v, ts: Date.now(), tpl: "core" }); saveState();
        log("log", "Saved a copy of the project as “" + v + "”.", "EditorSceneManager");
      });
    }
    function guardDirty() {
      if (playing) stop();
      if (!dirty) return Promise.resolve(true);
      return modal("Scene(s) Have Been Modified", `<p>Do you want to save the changes you made in the scene <b>${esc(sc.name)}</b>?</p><p class="uty-note">Your changes will be lost if you don't save them.</p>`, [{ t: "Don't Save", v: "discard" }, { t: "Cancel", v: null }, { t: "Save", primary: true, v: "save" }])
        .then((v) => { if (v === "save") return save(); if (v === "discard") { dirty = false; const s = store(); if (s.session && s.session.name === proj.name) s.session = null; saveState(); return true; } return false; });
    }
    let building = false;
    async function buildAndRun() {
      if (building) return;
      if (playing) stop();
      building = true;
      const t0 = performance.now();
      const pr = ctx.progress("Building Player");
      const steps = ["Compiling scripts", "Building scene 0: Assets/Scenes/" + sc.name + ".unity", "Packaging assets", "Creating " + proj.name + ".exe"];
      for (let i = 0; i < steps.length; i++) { pr.set((i + 0.6) / steps.length, steps[i] + "…"); await new Promise((r) => setTimeout(r, 300)); if (disposed) { pr.close(); return; } }
      try { writeText(PROJ_ROOT.concat([proj.name, "Builds", proj.name + ".exe"]), sceneJson(proj.name, sc), { mime: "application/x-msdownload", unityGame: true }); vfsChanged(); } catch (e) {}
      pr.close(); building = false;
      const ms = Math.round(performance.now() - t0);
      log("log", "Build completed with a result of 'Succeeded' in " + Math.max(1, Math.round(ms / 1000)) + " seconds (" + ms + " ms)", "BuildPipeline");
      runPlayer(clone(sc), proj.name);
    }

    // ---------------- toolbar ----------------
    root.querySelectorAll(".uty-tools button").forEach((b) => (b.onclick = () => { tool = b.dataset.tool; updateGizmo(); persistSoon(); }));
    const pivBtn = $(".uty-pivot"), spaceBtn = $(".uty-space");
    function syncPv() { pivBtn.innerHTML = ic(pivotMode === "Pivot" ? "pivot" : "center", 14) + `<span>${pivotMode}</span>`; spaceBtn.innerHTML = ic(space === "Global" ? "global" : "local", 14) + `<span>${space}</span>`; }
    pivBtn.onclick = () => { pivotMode = pivotMode === "Pivot" ? "Center" : "Pivot"; syncPv(); hint("Tool handle: " + pivotMode); persistSoon(); };
    spaceBtn.onclick = () => { space = space === "Global" ? "Local" : "Global"; syncPv(); updateGizmo(); hint("Tool handle rotation: " + space); persistSoon(); };
    $(".uty-snap").onclick = () => { snapOn = !snapOn; applySnap(); hint(snapOn ? "Grid snapping on (0.25 m, 15°)" : "Grid snapping off"); persistSoon(); };
    $(".uty-play").onclick = play;
    $(".uty-pause").onclick = () => { if (!playing) { paused = !paused; root.querySelector(".uty-pause").classList.toggle("on", paused); return; } setPaused(!paused); };
    $(".uty-stepb").onclick = step;
    $(".uty-build").onclick = buildAndRun;
    $(".uty-layers").onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu(LAYERS.map((l) => ({ label: l, checked: true, act: () => {} })), { x: r.left, y: r.bottom }); };
    $(".uty-layout").onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu([{ label: "Default", checked: true, act: resetLayout }, { label: "Collapse bottom panels", checked: L.collapsed, act: () => { L.collapsed = !L.collapsed; ["left", "right", "bottom"].forEach(renderDock); applyGrid(); } }, { sep: 1 }, { label: "Reset All Layouts", act: resetLayout }], { x: r.right - 200, y: r.bottom }); };
    const shadingBtn = $(".uty-shading");
    function syncViewBtns() { shadingBtn.querySelector("span").textContent = L.shading; $(".uty-tgrid").classList.toggle("on", L.grid); $(".uty-tgiz").classList.toggle("on", L.gizmos); $(".uty-tstats").classList.toggle("on", L.stats); $(".uty-aspect").value = L.aspect; }
    shadingBtn.onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); ctx.menu(["Shaded", "Wireframe"].map((s) => ({ label: s, checked: L.shading === s, act: () => { L.shading = s; syncViewBtns(); invalidate(); persistSoon(); } })), { x: r.left, y: r.bottom }); };
    $(".uty-tgrid").onclick = () => { L.grid = !L.grid; syncViewBtns(); invalidate(); persistSoon(); };
    $(".uty-tgiz").onclick = () => { L.gizmos = !L.gizmos; W.setIconsVisible(L.gizmos); syncViewBtns(); invalidate(); persistSoon(); };
    $(".uty-frame").onclick = focusSelected;
    $(".uty-tstats").onclick = () => { L.stats = !L.stats; syncViewBtns(); invalidate(); persistSoon(); };
    $(".uty-aspect").onchange = (e) => { L.aspect = e.target.value; invalidate(); persistSoon(); };
    $(".uty-aspect").addEventListener("keydown", (e) => e.stopPropagation());

    // ---------------- keyboard ----------------
    const onKey = (e) => {
      if (disposed || !ctx.isActive()) return;
      if (ctx.isModal()) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const t = e.target, typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (k === "Escape" && ctx.isMenu()) { ctx.closeMenu(); return; }
      if (mod) {
        let done = true;
        if (k === "s") save();
        else if (k === "z" && !e.shiftKey) { if (typing) return; undo(); }
        else if ((k === "z" && e.shiftKey) || k === "y") { if (typing) return; redo(); }
        else if (k === "d") { if (typing) return; duplicate(); }
        else if (k === "p" && e.altKey) step();
        else if (k === "p" && e.shiftKey) setPaused(!paused);
        else if (k === "p" || e.code === "KeyP") play();
        else if (k === "b") buildAndRun();
        else if (k === "n" && e.shiftKey) createObject("Empty");
        else done = false;
        if (done) { e.preventDefault(); e.stopPropagation(); }
        return;
      }
      if (typing || e.altKey) return;
      if (k === "q" || k === "w" || k === "e" || k === "r") { tool = { q: "hand", w: "move", e: "rotate", r: "scale" }[k]; updateGizmo(); }
      else if (k === "f") focusSelected();
      else if (k === "Delete" || k === "Backspace") { if (sel) { e.preventDefault(); deleteSelected(); } }
      else if (k === "F2") { if (selGo()) { e.preventDefault(); renameInline(sel.id); } }
      else return;
    };
    const onCtrl = (e) => { const h = e.type === "keydown" ? (e.ctrlKey || e.metaKey) : (e.ctrlKey || e.metaKey) && !(e.key === "Control" || e.key === "Meta"); if (h !== ctrlHeld) { ctrlHeld = h; applySnap(); } };
    const onBlurWin = () => { if (ctrlHeld) { ctrlHeld = false; applySnap(); } };
    document.addEventListener("keydown", onKey);
    window.addEventListener("keydown", onCtrl, true); window.addEventListener("keyup", onCtrl, true); window.addEventListener("blur", onBlurWin);
    const onVis = () => { if (!document.hidden) { last = 0; invalidate(); } };
    document.addEventListener("visibilitychange", onVis);

    // ---------------- lifecycle ----------------
    function renderAll() { renderHier(); renderInsp(); renderProj(); renderConsole(); updateTitle(); syncPlayUi(); }
    function dispose() {
      if (disposed) return;
      try { persistNow(); } catch (e) {}
      disposed = true;
      cancelAnimationFrame(raf); raf = 0; clearTimeout(hidT);
      timers.forEach((t) => clearTimeout(t)); timers.clear();
      try { ro.disconnect(); } catch (e) {}
      document.removeEventListener("keydown", onKey); document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("keydown", onCtrl, true); window.removeEventListener("keyup", onCtrl, true); window.removeEventListener("blur", onBlurWin);
      input.dispose();
      try { if (sim) sim.dispose(); } catch (e) {}
      sim = null; ctx.closeMenu();
      try { tc.detach(); tc.dispose(); } catch (e) {}
      try { orbit.dispose(); } catch (e) {}
      try { W.dispose(); } catch (e) {}
      try { axGeo.dispose(); axCube.geometry.dispose(); axMats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); wireMat.dispose(); grid1.geometry.dispose(); grid1.material.dispose(); grid2.geometry.dispose(); grid2.material.dispose(); } catch (e) {}
      try { renderer.dispose(); renderer.forceContextLoss(); } catch (e) {}
      undoStack.length = 0; redoStack.length = 0; logs.length = 0;
    }
    const api = {
      get projectName() { return proj.name; },
      get dirty() { return dirty; },
      get scene() { return sc; },
      get selection() { return sel; },
      get playing() { return playing; },
      get paused() { return paused; },
      get tool() { return tool; },
      get view() { return viewTab; },
      get logs() { return logs.slice(); },
      get mode() { return mode; },
      save, play, stop, step, pause: () => setPaused(!paused), undo, redo, duplicate, deleteSelected, focusSelected, buildAndRun,
      select: (id) => select(id ? { kind: "go", id } : null),
      selectAsset: (type, id) => select({ kind: "asset", type, id }),
      create: (kind, opts) => createObject(kind, opts),
      addComponent: (id, type) => addComponent(byId(id), type),
      reparent, makePrefab, instantiatePrefab, assignMaterial, createMaterial: () => createMaterial(),
      setTool: (t) => { tool = t; updateGizmo(); },
      setView, showPanel,
      find: (name) => sc.objects.find((o) => o.name === name) || null,
      node: (id) => (W.entry(id) ? W.entry(id).node : null),
      world: () => W,
      camera: () => edCam, orbit: () => orbit, tc: () => tc, renderer: () => renderer,
      screenOf: (id) => { const e = W.entry(id); if (!e) return null; const p = new T.Vector3(); e.node.getWorldPosition(p); p.project(edCam); const r = canvas.getBoundingClientRect(); return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height }; },
      invalidate, debug: () => ({ raf, playing, paused, disposed, objects: sc.objects.length, view: viewTab, mode, sim: sim ? sim.counts() : null, time: sim ? sim.time : 0 }),
    };

    // ---------------- init ----------------
    syncPv(); syncViewBtns(); applySnap();
    edEl.classList.toggle("uty-narrow", false);
    mode = "";
    applyLayoutClasses();
    if (!mode) { mode = "wide"; ["left", "right", "bottom"].forEach(renderDock); }
    setView("scene");
    renderAll();
    if (proj.fresh) { log("log", "Project “" + proj.name + "” created with Unity " + VERSION + ".", "Unity Hub"); }
    if (sc.objects.some((o) => comp(o, "player"))) log("log", "Press Play (" + K + "P) to try the sample scene.", "Editor");
    invalidate();
    return { api, dispose, persistNow };
  }

  // =====================================================================
  //  Registration: app, icon, Store listing (not installed by default), .unity / built .exe files
  // =====================================================================
  window.AppRegistry = window.AppRegistry || {};
  AppRegistry.unity = function () { return open(); };
  function hookVfs() {
    if (!window.VFS || VFS.__utyHook || typeof VFS.openNode !== "function") return;
    const orig = VFS.openNode; VFS.__utyHook = true;
    VFS.openNode = function (name, node) {
      if (node && node.type === "file") {
        if (node.unityGame || /\.unity$/i.test(name || "")) {
          if (node.unityGame) { readText(node).then((t) => { const p = t ? parseSceneFile(t) : null; if (p) runPlayer(p.scene, p.project || String(name).replace(/\.exe$/i, "")); else notify("Unity", "This game build is damaged."); }); return; }
          open({ name, node }); return;
        }
      }
      return orig.apply(this, arguments);
    };
  }
  function register() {
    try {
      if (window.Icon && Icon.register) Icon.register("unity", `<svg viewBox="0 0 256 256" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" rx="56" fill="#000"/><g fill="#fff"><path d="M128.0 36.0 L204.6 80.2 L128.0 124.5 L51.4 80.2 Z"/><path d="M121.5 224.2 L44.9 180.0 L44.9 91.5 L121.5 135.8 Z"/><path d="M211.1 91.5 L211.1 180.0 L134.5 224.2 L134.5 135.8 Z"/></g></svg>`);
      if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === "unity"))
        Catalog.storeApps.push({ id: "unity", name: "Unity", cat: "Productivity", price: 0, builtin: "unity", desc: "Make games and real-time 3D: Unity Hub with 3D Core and 3D Sample templates, then the Editor with Scene and Game views, Hierarchy, Inspector, Project and Console. Move, rotate and scale with gizmos, add Rigidbody physics and scripts, press Play, then Build And Run your game." });
      hookVfs();
    } catch (e) {}
  }
  register();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", register);

  window.UnityEditor = {
    open: () => open(),
    get instance() { return inst ? inst.api : null; },
    get editor() { return inst ? inst.api.editor : null; },
    template: (k) => template(k),
    runPlayer: (sc, name) => runPlayer(sc, name || "Game"),
    players: () => players.size,
    version: VERSION,
  };
})();
