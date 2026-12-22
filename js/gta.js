/* GTA — a real 3D open-world engine built on the loaded Three.js.
   A third-person character walks a block city, animated by real Mixamo motion
   clips (drunk walk, strafe, kick, greeting, acknowledge) loaded from FBX.
   The character mesh is built by hanging limb boxes off the Mixamo skeleton, so
   no external skinned model is needed — the clips drive the bones directly. */
(function () {
  "use strict";
  function el(html) { const d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstElementChild; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const _fbx = {};
  function loadFBX(url) {
    if (_fbx[url]) return Promise.resolve(_fbx[url]);
    return new Promise((res, rej) => {
      if (!window.FBXLoader) { rej(new Error("no FBXLoader")); return; }
      new window.FBXLoader().load(url, (o) => { _fbx[url] = o; res(o); }, undefined, rej);
    });
  }
  // Lock a clip's Hips horizontal translation so the character animates in place
  // and world movement is driven by code (no foot-sliding / double motion).
  function stripRootMotion(clip) {
    clip.tracks.forEach((t) => {
      if (/Hips\.position$/.test(t.name)) {
        const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
      }
    });
    return clip;
  }

  // ---- "Unreal Engine 5" render path: addons (Sky + post-processing) ----
  // Loaded once through the page's import map. If anything fails (offline), the
  // game keeps running on the plain renderer path.
  let _addons = null;
  function loadAddons() {
    if (_addons) return _addons;
    const imp = (p) => { try { return import("three/addons/" + p); } catch (e) { return Promise.reject(e); } };
    _addons = Promise.all([
      imp("objects/Sky.js").then((m) => m.Sky).catch(() => null),
      Promise.all([imp("postprocessing/EffectComposer.js"), imp("postprocessing/RenderPass.js"), imp("postprocessing/UnrealBloomPass.js"), imp("postprocessing/OutputPass.js")])
        .then(([a, b, c, d]) => ({ EffectComposer: a.EffectComposer, RenderPass: b.RenderPass, UnrealBloomPass: c.UnrealBloomPass, OutputPass: d.OutputPass }))
        .catch(() => null),
    ]).then(([Sky, post]) => {
      if (!Sky && !post) _addons = null;           // let a later launch retry (e.g. came back online)
      return { Sky, post };
    });
    return _addons;
  }

  // Original rendition of the "U in a circle" engine mark (no image files).
  const UE_MARK = `<svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="45.5" fill="none" stroke="currentColor" stroke-width="4"/>
      <path fill="currentColor" d="M27 30.5 37.5 25v33.5c0 6.6 3.4 10.2 8.8 10.2 4.4 0 7.9-2.4 10.2-6.3V31.8L67 26.5v45.2l-4.2 3.4-5.4-5.1c-3.5 3.9-8 5.9-13.3 5.9C33.6 75.9 27 69.5 27 58.4Z"/>
      <path fill="currentColor" d="M69.5 25.4 75 22.3v43.2l-5.5 4.5Z" opacity=".55"/>
    </svg>`;

  function injectStyle() {
    if (document.getElementById("gta-ue5-css")) return;
    const s = document.createElement("style"); s.id = "gta-ue5-css";
    s.textContent = `
.gta-wasted[hidden], .gta-qmenu[hidden] { display: none; }
.gta-vig { position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: 0; transition: opacity .4s; background: radial-gradient(ellipse 75% 70% at 50% 50%, transparent 55%, rgba(0,0,0,.34) 100%); }
.gta-vig.on { opacity: 1; }
.gta-ue { position: absolute; inset: 0; background: #000; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; opacity: 0; transition: opacity .35s ease; pointer-events: none; }
.gta-ue.vis { opacity: 1; }
.gta-ue svg { width: min(24vmin, 132px); height: auto; transform: scale(.9); transition: transform 1.8s cubic-bezier(.15,.7,.2,1); filter: drop-shadow(0 0 22px rgba(255,255,255,.16)); }
.gta-ue.vis svg { transform: scale(1); }
.gta-ue-pb { font: 600 11px/1 system-ui, sans-serif; letter-spacing: .34em; text-transform: uppercase; opacity: .62; margin-right: -.34em; }
.gta-ue-wm { font: 300 21px/1 system-ui, sans-serif; letter-spacing: .4em; text-transform: uppercase; margin-right: -.4em; }
.gta-ue-wm b { font-weight: 800; letter-spacing: .1em; margin-left: .2em; }
.gta-tl { position: absolute; top: 10px; left: 14px; z-index: 5; max-width: 46%; display: flex; flex-direction: column; align-items: flex-start; gap: 7px; pointer-events: none; }
.gta-tl .gta-help { position: static; max-width: none; }
.gta-qbtn { pointer-events: auto; display: inline-flex; align-items: center; gap: 6px; background: rgba(8,10,14,.62); color: #fff; border: 1px solid rgba(255,255,255,.26); border-radius: 999px; padding: 5px 11px 5px 6px; font: 700 11px/1 system-ui, sans-serif; letter-spacing: .06em; cursor: pointer; backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.gta-qbtn svg { width: 17px; height: 17px; }
.gta-qbtn:hover { background: rgba(8,10,14,.8); }
.gta-qmenu { pointer-events: auto; width: 236px; background: rgba(10,12,16,.9); color: #e9edf2; border: 1px solid rgba(255,255,255,.16); border-radius: 12px; padding: 10px; box-shadow: 0 12px 34px rgba(0,0,0,.5); font: 500 12px/1.35 system-ui, sans-serif; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
.gta-qm-hd { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 13px; padding: 2px 2px 8px; border-bottom: 1px solid rgba(255,255,255,.1); margin-bottom: 8px; }
.gta-qm-hd svg { width: 22px; height: 22px; flex: 0 0 22px; }
.gta-qm-sub { font-size: 10px; letter-spacing: .12em; text-transform: uppercase; opacity: .55; margin: 0 2px 6px; }
.gta-qmenu button { display: block; width: 100%; text-align: left; background: rgba(255,255,255,.05); color: inherit; border: 1px solid transparent; border-radius: 8px; padding: 8px 10px; margin-top: 5px; font: 700 13px system-ui, sans-serif; cursor: pointer; }
.gta-qmenu button small { display: block; font-weight: 500; font-size: 11px; opacity: .6; margin-top: 2px; }
.gta-qmenu button.on { border-color: rgba(255,255,255,.55); background: rgba(255,255,255,.12); }
.gta-qmenu button:hover { background: rgba(255,255,255,.1); }
`;
    document.head.appendChild(s);
  }

  function start(body, opts) {
    // Three.js loads as an async ES module from a CDN. If GTA is opened before it
    // finishes (common right after boot), window.THREE is still undefined — so wait
    // for it and then start, instead of failing with "refresh and try again".
    if (!window.THREE) {
      body.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#cdd;font:600 15px/1.5 system-ui,sans-serif;text-align:center">Loading 3D engine…</div>`;
      let started = false, tries = 0;
      const go = () => {
        if (started) return;
        if (window.THREE) { started = true; start(body, opts); }
        else if (++tries <= 200) { setTimeout(go, 50); }
        else { body.innerHTML = `<div style="padding:24px;color:#334">3D engine (Three.js) failed to load. Check your connection and reopen.</div>`; }
      };
      window.addEventListener("three-ready", go, { once: true });
      go();
      return null;
    }
    const T = window.THREE;
    injectStyle();

    body.innerHTML = `<div class="gta">
      <div class="gta-hud">
        <div class="gta-top"><span class="gta-cash">$4,720</span><span class="gta-loc" id="gta-loc">Los Santos</span></div>
        <div class="gta-stars" id="gta-stars">☆☆☆☆☆</div>
        <div class="gta-health"><div class="gta-health-fill" id="gta-health-fill"></div></div>
      </div>
      <div class="gta-wasted" id="gta-wasted" hidden><div class="gta-wasted-t">WASTED</div><button class="gta-respawn">Respawn</button></div>
      <div class="gta-weapon" id="gta-weapon"></div>
      <div class="gta-action" id="gta-action"></div>
      <div class="gta-vig" id="gta-vig"></div>
      <div class="gta-tl">
        <div class="gta-help">Drag look · WASD move · Shift run · F fire · R reload · G grenade · Space kick · T phone · M map · C cam · E car<span class="gta-help-drv"> — Driving: W gas · S brake/reverse · Space handbrake · Shift boost · H horn</span><span class="gta-help-fly"> — Flying: W/S throttle · A/D turn · ↑ or Space climb · ↓ dive · E exit on the ground</span></div>
        <button class="gta-qbtn" id="gta-qbtn" title="Graphics quality">${UE_MARK}<span id="gta-qlbl">UE5</span></button>
        <canvas class="gta-radar" id="gta-radar" width="150" height="150"></canvas>
        <div class="gta-qmenu" id="gta-qmenu" hidden>
          <div class="gta-qm-hd">${UE_MARK}<span id="gta-qm-name">Unreal Engine 5</span></div>
          <div class="gta-qm-sub">Graphics quality</div>
          <button data-q="low">Low<small>Classic look · fastest</small></button>
          <button data-q="high">High<small>Physical sky · soft shadows · filmic tone mapping</small></button>
          <button data-q="epic">Epic<small>High + bloom · 2K shadows · MSAA</small></button>
        </div>
      </div>
      <div class="gta-wpd" id="gta-wpd" hidden></div>
      <div class="gta-map" id="gta-map" hidden>
        <canvas id="gta-map-cv"></canvas>
        <div class="gta-map-top"><span class="gta-map-ttl">City map</span><span class="gta-map-info" id="gta-map-info"></span><button class="gta-map-x" data-mp="close" aria-label="Close map">✕</button></div>
        <div class="gta-map-zoom"><button data-mp="in" aria-label="Zoom in">+</button><button data-mp="out" aria-label="Zoom out">−</button><button data-mp="me" aria-label="Center on me">◎</button></div>
        <div class="gta-map-places" id="gta-map-places"></div>
        <div class="gta-map-legend"><span><i style="background:#38bdf8"></i>You</span><span><i style="background:#d946ef"></i>Route</span><span><i style="background:#ffd23f"></i>Magnum</span><span><i style="background:#66ff88"></i>Grenades</span><span><i style="background:#ff8a3d"></i>Rifle</span><span><i style="background:#e2e8f0"></i>Cars</span><span><i style="background:#3b82f6"></i>Police</span></div>
        <div class="gta-map-hint">Tap the map to set a route · drag to move · pinch or scroll to zoom</div>
      </div>
      <div class="gta-obj" id="gta-obj" hidden></div>
      <div class="gta-hot" id="gta-hot" hidden></div>
      <div class="gta-mres" id="gta-mres" hidden></div>
      <div class="gta-os" id="gta-os" hidden></div>
      <div class="gta-shop" id="gta-shop" hidden><div class="gta-shop-card" role="dialog" aria-modal="true"></div></div>
      <div class="gta-stick" id="gta-stick"><div class="gta-nub" id="gta-nub"></div></div>
      <div class="gta-carhint" id="gta-carhint"></div>
      <div class="gta-speed" id="gta-speed"></div>
      <div class="gta-drift" id="gta-drift"></div>
      <div class="gta-flt" id="gta-flt" hidden></div>
      <div class="gta-dash" id="gta-dash" hidden><canvas id="gta-dial" width="168" height="168"></canvas>
        <div class="gta-dash-bars"><div class="gdb"><span>BOOST</span><b><i id="gta-boost"></i></b></div><div class="gdb"><span>CAR</span><b><i id="gta-dmg"></i></b></div></div></div>
      <div class="gta-btns">
        <button class="gta-b" data-k="car">ENTER</button>
        <button class="gta-b fire foot" data-k="fire">FIRE</button>
        <button class="gta-b drv" data-k="horn">HORN</button>
        <button class="gta-b foot" data-k="reload">RELOAD</button>
        <button class="gta-b foot" data-k="throw">GRENADE</button>
        <button class="gta-b drv boost" data-k="boost">BOOST</button>
        <button class="gta-b drv" data-k="hb">DRIFT</button>
        <button class="gta-b drv pedal brake" data-k="brake">BRAKE</button>
        <button class="gta-b drv pedal gas" data-k="gas">GAS</button>
        <button class="gta-b foot" data-k="kick">KICK</button>
        <button class="gta-b" data-k="phone">PHONE</button>
        <button class="gta-b foot" data-k="run">RUN</button>
        <button class="gta-b" data-k="cam">CAM</button>
      </div>
      <div class="gta-phone" id="gta-phone">
        <div class="gph-frame">
          <div class="gph-wall" id="gph-wall"></div>
          <div class="gph-island"></div>
          <div class="gph-status"><span id="gph-time">12:00</span><span class="gph-sbr"><svg width="16" height="10" viewBox="0 0 16 10"><rect x="0" y="7" width="3" height="3" rx=".6" fill="currentColor"/><rect x="4.3" y="5" width="3" height="5" rx=".6" fill="currentColor"/><rect x="8.6" y="2.5" width="3" height="7.5" rx=".6" fill="currentColor"/><rect x="12.9" y="0" width="3" height="10" rx=".6" fill="currentColor"/></svg><svg width="22" height="11" viewBox="0 0 22 11"><rect x=".5" y=".5" width="18" height="10" rx="3" fill="none" stroke="currentColor" opacity=".5"/><rect x="2" y="2" width="13" height="7" rx="1.6" fill="currentColor"/><rect x="19.6" y="3.5" width="1.6" height="4" rx=".8" fill="currentColor" opacity=".5"/></svg></span></div>
          <div class="gph-screen" id="gph-screen"></div>
          <div class="gph-home" id="gph-homebtn" title="Home"></div>
        </div>
      </div>
      <div class="gph-toast" id="gph-toast"></div>
      <div class="gta-flash" id="gta-flash"></div>
      <div class="gta-cine" id="gta-cine">
        <div class="gta-bar top"></div><div class="gta-bar bot"></div>
        <div class="gta-title" id="gta-title"></div>
        <div class="gta-sub" id="gta-sub"></div>
        <div class="gta-line" id="gta-line"></div>
        <div class="gta-skip">tap to skip ▸</div>
      </div>
      <div class="gta-load" id="gta-load">Loading Los Santos…</div>
      <div class="gta-boot" id="gta-boot"><img class="gta-boot-img" id="gta-boot-img" alt="">
        <div class="gta-ue" id="gta-ue"><div class="gta-ue-pb">Powered by</div>${UE_MARK}<div class="gta-ue-wm">Unreal Engine<b>5</b></div></div>
        <div class="gta-boot-skip">tap to skip ▸</div></div>
    </div>`;
    const host = body.querySelector(".gta");
    const loadEl = host.querySelector("#gta-load");
    const actionEl = host.querySelector("#gta-action");
    const weaponEl = host.querySelector("#gta-weapon");
    const flashEl = host.querySelector("#gta-flash");
    const cineEl = host.querySelector("#gta-cine");
    const titleEl = host.querySelector("#gta-title");
    const subEl = host.querySelector("#gta-sub");

    // ---- renderer / scene / camera ----
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(60, 1, 0.1, 900);
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none";
    host.insertBefore(renderer.domElement, host.firstChild);

    // ---- Unreal Engine 5 quality presets (Low = the classic look) ----
    const QUALITIES = ["low", "high", "epic"], QNAME = { low: "Low", high: "High", epic: "Epic" };
    const isTouch = (navigator.maxTouchPoints || 0) > 1 || !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    function gtaStore(create) {
      try { const d = window.State && State.data; if (!d) return null; if (!d.appData) { if (!create) return null; d.appData = {}; } if (!d.appData.gta && create) d.appData.gta = {}; return d.appData.gta || null; } catch (_) { return null; }
    }
    let quality = (() => { const s = gtaStore(false); const q = (opts && opts.quality) || (s && s.quality); return QUALITIES.includes(q) ? q : (isTouch ? "high" : "epic"); })();
    let addons = null;                     // { Sky, post } once the dynamic imports settle
    let skyMesh = null, pmrem = null, envRT = null, composer = null, bloomPass = null, postFailed = false, torn = false;
    let pr = 1, curW = 0, curH = 0, curPR = 0;
    const matMeshes = [];                  // meshes with a classic (low) and UE5 (high/epic) material
    const canvasTex = [];                  // canvas textures whose colour space follows the preset
    const glowMats = [];                   // {m, base, k} HDR-tinted unlit materials (car lights, signs…)
    const envMats = [];                    // metallic materials that get the sky reflection
    const winMats = [];                    // building materials with emissive lit windows
    function dual(mesh, hiMat) { mesh.userData.lowMat = mesh.material; mesh.userData.hiMat = hiMat; matMeshes.push(mesh); if (quality !== "low") mesh.material = hiMat; return mesh; }
    function shadowify(obj, cast, receive) { obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast !== false; o.receiveShadow = receive !== false; } }); return obj; }
    const glowK = (k) => quality === "epic" ? k : quality === "high" ? Math.min(k, 1.4) : 1;
    function glowMat(hex, k, extra) { const m = new T.MeshBasicMaterial(Object.assign({ color: hex }, extra || {})); const base = new T.Color(hex); glowMats.push({ m, base, k }); m.color.copy(base).multiplyScalar(glowK(k)); return m; }
    const glowColor = (hex, k) => new T.Color(hex).multiplyScalar(glowK(k));   // for short-lived effects

    const skyCol = new T.Color(0x9dc4e8);
    const fogLow = new T.Fog(0x9dc4e8, 120, 520);
    const HAZE = 0xa9c2dc;                                   // matches the physical sky near the horizon
    const fogHi = new T.FogExp2(HAZE, 0.0022), hazeCol = new T.Color(HAZE);
    scene.background = skyCol; scene.fog = fogLow;
    const hemi = new T.HemisphereLight(0xdfeaff, 0x6b6357, 0.95); scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff2d6, 1.0); sun.position.set(80, 140, 40); scene.add(sun); scene.add(sun.target);
    // sun direction: same compass bearing as the classic light, lower in the sky for longer shadows
    const SKY_GAIN = 0.5, EXPOSURE = 1.0;
    const SUN_EL = 40 * Math.PI / 180, SUN_AZ = Math.atan2(40, 80);
    const SUN_DIR = new T.Vector3(Math.cos(SUN_EL) * Math.cos(SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL) * Math.sin(SUN_AZ));
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;

    // ---- ground ----
    const ground = new T.Mesh(new T.PlaneGeometry(1000, 680), new T.MeshLambertMaterial({ color: 0x3a3d44 }));   // stops at the beach, where the ocean starts
    ground.rotation.x = -Math.PI / 2; ground.position.z = -160; scene.add(ground);
    dual(ground, new T.MeshStandardMaterial({ color: 0x464a52, roughness: 0.9, metalness: 0 })); ground.receiveShadow = true;

    // road markings: dashed centre lines on the streets between the blocks, plus stop lines at every intersection
    const lineMat = new T.MeshBasicMaterial({ color: 0xf4d54a });
    const lineMatHi = new T.MeshStandardMaterial({ color: 0xf4d54a, roughness: 0.7 });
    const BLOCK = 44, STREETS = [-110, -66, -22, 22, 66, 110];   // street centre lines (blocks sit at multiples of BLOCK)
    {
      const dashes = [], stops = [];
      STREETS.forEach((S) => { for (let d = -140; d < 140; d += 12) { if (STREETS.some((C) => Math.abs(C - (d + 3)) < 9)) continue; dashes.push([S, d + 3, 0], [d + 3, S, 1]); } });
      STREETS.forEach((X) => STREETS.forEach((Z) => [1, -1].forEach((sg) => { stops.push([X + 3 * sg, Z - sg * 6.6, 0], [X - sg * 6.6, Z - 3 * sg, 1]); })));
      const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(-Math.PI / 2, 0, 0), one = new T.Vector3(1, 1, 1);
      const inst = (geo, matLo, matHi, list) => {
        const im = new T.InstancedMesh(geo, matLo, list.length);
        list.forEach(([x, z, rot], i) => { e.set(-Math.PI / 2, 0, rot ? Math.PI / 2 : 0); q.setFromEuler(e); m.compose(new T.Vector3(x, 0.05, z), q, one); im.setMatrixAt(i, m); });
        im.instanceMatrix.needsUpdate = true; scene.add(im); dual(im, matHi).receiveShadow = true; return im;
      };
      inst(new T.PlaneGeometry(0.5, 5), lineMat, lineMatHi, dashes);
      inst(new T.PlaneGeometry(2.8, 0.55), new T.MeshBasicMaterial({ color: 0xe9edf2 }), new T.MeshStandardMaterial({ color: 0xe9edf2, roughness: 0.7 }), stops);
    }

    // ---- city buildings (grid of blocks) ----
    // returns the facade texture plus a matching emissive mask (lit windows only) for the UE5 look
    function cityTexture() {
      const c = document.createElement("canvas"); c.width = 64; c.height = 128; const x = c.getContext("2d");
      const e = document.createElement("canvas"); e.width = 64; e.height = 128; const ex = e.getContext("2d");
      const base = ["#3b4250", "#4a4038", "#394a44", "#4a3a48", "#354055"][Math.floor(Math.random() * 5)];
      x.fillStyle = base; x.fillRect(0, 0, 64, 128); ex.fillStyle = "#000"; ex.fillRect(0, 0, 64, 128);
      for (let yy = 0; yy < 12; yy++) for (let xx = 0; xx < 4; xx++) {
        const lit = Math.random() < 0.45;
        x.fillStyle = lit ? "#ffe6a3" : "#28303c";
        x.fillRect(6 + xx * 14, 6 + yy * 10, 9, 6);
        if (lit) { ex.fillStyle = "#ffd98a"; ex.fillRect(6 + xx * 14, 6 + yy * 10, 9, 6); }
      }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; canvasTex.push(t);
      const te = new T.CanvasTexture(e); te.wrapS = te.wrapT = T.RepeatWrapping; te.colorSpace = T.SRGBColorSpace;
      t.userData.emi = te; return t;
    }
    // storefront sign texture
    function signTexture(text, bg) {
      const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d");
      x.fillStyle = bg; x.fillRect(0, 0, 256, 64); x.fillStyle = "#ffe27a"; x.font = "bold 34px Impact, system-ui"; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(text, 128, 34); const t = new T.CanvasTexture(c); canvasTex.push(t); return t;
    }
    // small emissive head/tail lights — bloom on Epic
    const lampGeo = new T.BoxGeometry(0.42, 0.16, 0.06);
    const headMat = glowMat(0xfff1d0, 3), tailMat = glowMat(0xff2a18, 6);
    function addCarLights(parent, halfW, halfL, y, alongX) {
      [[1, headMat], [-1, tailMat]].forEach(([s, m]) => [-1, 1].forEach((side) => {
        const l = new T.Mesh(lampGeo, m);
        if (alongX) { l.rotation.y = Math.PI / 2; l.position.set(s * (halfL + 0.01), y, side * halfW * 0.68); }
        else l.position.set(side * halfW * 0.68, y, s * (halfL + 0.01));
        parent.add(l);
      }));
    }
    // themed shops: revolver at the gun store, grenade at the army-surplus store
    const SHOPS = { "1,0": { key: "revolver", sign: "AMMU-NATION", col: 0x6e2020, front: [-1, 0] }, "0,-1": { key: "grenade", sign: "ARMY SURPLUS", col: 0x3c4a28, front: [0, 1] } };
    const pickupSpots = {};
    const buildings = []; // AABBs for collision {x,z,hw,hd}
    let cityModels = null, cityPlaced = -1; const skyObs = [];   // skyline buildings outside the map (only planes can reach them)
    const bldPlan = [];   // what stands on each block (boxes until the real building models load)
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        if (gx === 0 && gz === 0) continue;                    // spawn plaza
        const shop = SHOPS[gx + "," + gz];
        if (!shop && (gx + gz) % 5 === 0) continue;            // occasional empty lot (never skip a shop)
        const cx = gx * BLOCK, cz = gz * BLOCK;
        let hw = 10 + Math.random() * 3, hd = 10 + Math.random() * 3, h = 16 + Math.random() * 46;   // leaves 12-unit, two-lane streets
        if (shop) { hw = 12; hd = 12; h = 20; }
        let hiMat;
        const b = new T.Mesh(new T.BoxGeometry(hw * 2, h, hd * 2), shop
          ? (hiMat = new T.MeshStandardMaterial({ color: shop.col, roughness: 0.8, metalness: 0.05 }), new T.MeshLambertMaterial({ color: shop.col }))
          : (() => {
            const tex = cityTexture(); tex.repeat.set(Math.round(hw / 3), Math.round(h / 6));
            const emi = tex.userData.emi; emi.repeat.copy(tex.repeat);
            hiMat = new T.MeshStandardMaterial({ map: tex, emissiveMap: emi, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.62, metalness: 0.2 });
            winMats.push(hiMat);
            return new T.MeshLambertMaterial({ map: tex });
          })());
        b.position.set(cx, h / 2, cz); scene.add(b); dual(b, hiMat); shadowify(b);
        const bEntry = { x: cx, z: cz, hw: hw + 1.4, hd: hd + 1.4, h: h + 0.6 };
        bldPlan.push({ box: b, cx, cz, hw, hd, h, shop, bld: bEntry });
        const pad = new T.Mesh(new T.BoxGeometry(hw * 2 + 6, 0.6, hd * 2 + 6), new T.MeshLambertMaterial({ color: 0x8b8f96 }));
        pad.position.set(cx, 0.3, cz); scene.add(pad); dual(pad, new T.MeshStandardMaterial({ color: 0x8b8f96, roughness: 0.85 })); shadowify(pad);
        buildings.push(bEntry);
        if (shop) {
          const [nx, nz] = shop.front;
          const sign = new T.Mesh(new T.PlaneGeometry(hw * 1.7, 6), glowMat(0xffffff, 1.5, { map: signTexture(shop.sign, "#12161d") }));
          sign.position.set(cx + nx * (hw + 0.2), h * 0.62, cz + nz * (hd + 0.2));
          sign.rotation.y = nx !== 0 ? nx * Math.PI / 2 : (nz > 0 ? 0 : Math.PI); scene.add(sign);
          pickupSpots[shop.key] = { x: cx + nx * (hw + 5), z: cz + nz * (hd + 5) };
        }
      }
    }

    // ---- real building models: Kenney "City Kit (Commercial)", CC0 (assets/models/city/License.txt) ----
    // Each block gets a skyscraper, or a cluster of 2-4 mid-rise buildings facing the streets. A ring of
    // low-detail buildings outside the map makes a skyline. One instanced mesh per model keeps it fast on iPad.
    // If anything fails to load, the plain boxes simply stay.
    function loadCityModels() {
      const CITY = "assets/models/city/", pick = (a) => a[Math.floor(Math.random() * a.length)];
      const MID = "abcdefghijklmn".split("").map((c) => "building-" + c), LOW = MID.slice(0, 8);
      const TALL = "abcde".split("").map((c) => "building-skyscraper-" + c);
      const FAR = "abcdefghijklmn".split("").map((c) => "low-detail-building-" + c).concat(["low-detail-building-wide-a", "low-detail-building-wide-b"]);
      const face = (fx, fz) => Math.atan2(-fx, -fz);          // model fronts (doors, shopfronts) look down -Z
      const put = [];                                         // {n, x, z, w, d, hk, rot, box}
      bldPlan.forEach((p) => {
        const n0 = put.length;
        placeBlock(p); for (let i = n0; i < put.length; i++) put[i].plan = p;
      });
      function placeBlock(p) {
        if (p.shop) { put.push({ n: pick(LOW), x: p.cx, z: p.cz, w: p.hw * 2 - 1, d: p.hd * 2 - 1, hk: 1, rot: face(p.shop.front[0], p.shop.front[1]) }); return; }
        if (p.h > 40) { put.push({ n: pick(TALL), x: p.cx, z: p.cz, w: p.hw * 2, d: p.hd * 2, hk: 0.85 + (p.h - 40) / 40, rot: face(...pick([[1, 0], [-1, 0], [0, 1], [0, -1]])) }); return; }
        if (Math.random() < 0.35) {                           // two long buildings, back to back
          const alongX = Math.random() < 0.5;
          [-1, 1].forEach((q) => put.push(alongX
            ? { n: pick(MID), x: p.cx, z: p.cz + q * p.hd / 2, w: p.hw * 2 - 0.6, d: p.hd - 0.6, hk: 0.9 + Math.random() * 0.5, rot: face(0, q) }
            : { n: pick(MID), x: p.cx + q * p.hw / 2, z: p.cz, w: p.hw - 0.6, d: p.hd * 2 - 0.6, hk: 0.9 + Math.random() * 0.5, rot: face(q, 0) }));
          return;
        }
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([qx, qz]) => {
          const fx = Math.random() < 0.5;
          put.push({ n: pick(MID), x: p.cx + qx * p.hw / 2, z: p.cz + qz * p.hd / 2, w: p.hw - 0.7, d: p.hd - 0.7, hk: 0.85 + Math.random() * 0.6, rot: fx ? face(qx, 0) : face(0, qz) });
        });
      }
      for (let x = -246; x <= 246; x += 30) for (let z = -246; z <= 246; z += 30) {
        const m = Math.max(Math.abs(x), Math.abs(z)); if (m < 170 || m > 250 || Math.random() < 0.25) continue;
        if (x > 130 && Math.abs(z) < 160) continue;           // keep the airport side open
        if (z > 140) continue;                                // ...and the ocean side
        const jx = x + (Math.random() - 0.5) * 8, jz = z + (Math.random() - 0.5) * 8, sz = 18 + Math.random() * 8;
        put.push({ n: pick(FAR), x: jx, z: jz, w: sz, d: sz, hk: 1 + Math.random() * 1.6, rot: face(-jx, -jz), far: true });
      }
      put.forEach((q) => mapRects.push({ x: q.x, z: q.z, w: q.w, d: q.d, far: q.far }));
      const names = [...new Set(put.map((q) => q.n))];
      return Promise.all(names.map((n) => loadGLB(CITY + n + ".glb").then((root) => {
        root.updateMatrixWorld(true); let mesh = null; root.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
        if (!mesh) return null;
        const geo = mesh.geometry.clone(); geo.applyMatrix4(mesh.matrixWorld); geo.computeBoundingBox();
        const bb = geo.boundingBox; geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
        const size = bb.getSize(new T.Vector3()); return { n, geo, mat: mesh.material, size };
      }).catch(() => null))).then((list) => {
        if (torn) return 0;
        const got = {}; list.forEach((x) => { if (x) got[x.n] = x; });
        const first = list.find(Boolean); if (!first) return 0;
        const map = first.mat.map; if (map) { map.anisotropy = 4; map.needsUpdate = true; }
        const hiMat = new T.MeshStandardMaterial({ map, roughness: 0.72, metalness: 0.05 }), loMat = new T.MeshLambertMaterial({ map });
        const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), pos = new T.Vector3(), scl = new T.Vector3();
        let placed = 0;
        Object.values(got).forEach((g) => {
          const items = put.filter((p) => p.n === g.n); if (!items.length) return;
          const im = new T.InstancedMesh(g.geo, loMat, items.length);
          items.forEach((p, i) => {
            const turned = Math.abs(Math.sin(p.rot)) > 0.5;            // model x/z swap when rotated 90°
            const mw = turned ? g.size.z : g.size.x, md = turned ? g.size.x : g.size.z;
            const s = Math.min(p.w / mw, p.d / md);
            q.setFromAxisAngle(up, p.rot); pos.set(p.x, p.far ? 0 : 0.6, p.z); scl.set(s, s * p.hk, s);
            m4.compose(pos, q, scl); im.setMatrixAt(i, m4); placed++;
            if (p.plan) p.plan.mh = Math.max(p.plan.mh || 0, s * p.hk * g.size.y + 0.6);
            if (p.far) skyObs.push({ x: p.x, z: p.z, hw: (turned ? g.size.z : g.size.x) * s / 2 + 1, hd: (turned ? g.size.x : g.size.z) * s / 2 + 1, h: s * p.hk * g.size.y });
          });
          im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
          scene.add(im); dual(im, hiMat); shadowify(im);
        });
        // hide the stand-in boxes only once every block has its model
        const missing = put.some((p) => !p.far && !got[p.n]);
        if (!missing) bldPlan.forEach((p) => { p.box.visible = false; if (p.mh) p.bld.h = p.mh; });
        if (quality !== "low") applyQuality();
        return placed;
      });
    }

    // ==================== Harbor County Airport (east of the city, reached along the street at z = -22) ====================
    const AP = { x1: 470, z0: -125, z1: 125, rwZ: 62, rwX0: 205, rwX1: 455, rwW: 22, twZ: 30, rdZ: -22 };
    function inAirport(x, z) { return x >= 148 && x <= AP.x1 && z >= AP.z0 && z <= AP.z1; }
    function outOfWorld(x, z) { return !((Math.abs(x) <= 150 && Math.abs(z) <= 150) || inAirport(x, z) || (Math.abs(x) <= 150 && z > 0 && z <= BEACH.sea - 0.5) || (Math.abs(x - BEACH.pierX) <= 2.6 && z > 0 && z <= BEACH.pierEnd)); }
    const BEACH = { sea: 178, pierX: 30, pierEnd: 232 };
    const apMap = { flat: [], blds: [] };          // what the map draws: surfaces and buildings
    function apTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.anisotropy = 8; canvasTex.push(t); return t; }
    function apFlat(x0, z0, x1, z1, y, col, tex, mapCol) {
      const geo = new T.PlaneGeometry(x1 - x0, z1 - z0), lo = new T.MeshLambertMaterial({ color: tex ? 0xffffff : col, map: tex || null }), hi = new T.MeshStandardMaterial({ color: tex ? 0xffffff : col, map: tex || null, roughness: 0.92, metalness: 0 });
      [lo, hi].forEach((m) => { m.polygonOffset = true; m.polygonOffsetFactor = -1 - y * 10; m.polygonOffsetUnits = -1 - y * 10; });
      const m = new T.Mesh(geo, lo); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); scene.add(m); dual(m, hi); m.receiveShadow = true;
      if (mapCol) apMap.flat.push({ x0, z0, x1, z1, col: mapCol }); return m;
    }
    function apBox(x, y, z, w, h, d, col, opt) {
      opt = opt || {};
      const lo = new T.MeshLambertMaterial({ color: col, map: opt.map || null }), hi = new T.MeshStandardMaterial({ color: col, map: opt.map || null, roughness: opt.rough != null ? opt.rough : 0.7, metalness: opt.metal || 0 });
      if (opt.metal) envMats.push(hi);
      const m = new T.Mesh(opt.geo || new T.BoxGeometry(w, h, d), lo); m.position.set(x, y, z); scene.add(m); dual(m, hi); shadowify(m); return m;
    }
    function apSolid(x, z, w, d, h, mapCol) { buildings.push({ x, z, hw: w / 2 + 1, hd: d / 2 + 1, h }); if (mapCol) apMap.blds.push({ x, z, w, d, col: mapCol }); }
    function buildAirport() {
      // ground: grass, then roads, apron, taxiway and runway on top
      apFlat(152, AP.z0, AP.x1, AP.z1, 0.02, 0x5b8a40, null, "#2f4a2a");
      const road = apTex(256, 64, (g, w, h) => { g.fillStyle = "#3d4048"; g.fillRect(0, 0, w, h); g.fillStyle = "#f4d54a"; for (let x = 8; x < w; x += 64) g.fillRect(x, h / 2 - 2, 34, 4); g.fillStyle = "#d7dbe0"; g.fillRect(0, 3, w, 3); g.fillRect(0, h - 6, w, 3); });
      road.wrapS = T.RepeatWrapping; road.repeat.set(4, 1);
      apFlat(138, AP.rdZ - 6, 226, AP.rdZ + 6, 0.04, 0, road, "#465364");
      apFlat(220, -46, 470, 22, 0.05, 0x8d9299, null, "#5d6670");                          // apron
      const lot = apTex(256, 256, (g, w, h) => { g.fillStyle = "#3a3d44"; g.fillRect(0, 0, w, h); g.strokeStyle = "#e5e7eb"; g.lineWidth = 3; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 100); g.moveTo(x, 156); g.lineTo(x, 246); g.stroke(); } });
      apFlat(160, -72, 214, -30, 0.05, 0, lot, "#3d4652");                                 // car park
      const twy = apTex(512, 64, (g, w, h) => { g.fillStyle = "#4a4e55"; g.fillRect(0, 0, w, h); g.fillStyle = "#f4c430"; g.fillRect(0, h / 2 - 2, w, 4); g.fillStyle = "#f4c430"; g.fillRect(0, 2, w, 2); g.fillRect(0, h - 4, w, 2); });
      twy.wrapS = T.RepeatWrapping; twy.repeat.set(5, 1);
      apFlat(205, AP.twZ - 7, 455, AP.twZ + 7, 0.06, 0, twy, "#525b66");
      [212, 448, 330].forEach((x) => { const t2 = twy.clone(); t2.needsUpdate = true; t2.repeat.set(1, 1); t2.rotation = Math.PI / 2; t2.center.set(0.5, 0.5); canvasTex.push(t2); apFlat(x - 7, AP.twZ + 7, x + 7, AP.rwZ - AP.rwW / 2, 0.06, 0, t2, "#525b66"); });
      const L = AP.rwX1 - AP.rwX0, rw = apTex(2048, 180, (g, w, h) => {
        g.fillStyle = "#33363c"; g.fillRect(0, 0, w, h);
        g.fillStyle = "#eef0f2"; g.fillRect(0, 8, w, 4); g.fillRect(0, h - 12, w, 4);                    // edge lines
        for (let x = 150; x < w - 150; x += 70) g.fillRect(x, h / 2 - 3, 40, 6);                          // centreline
        [[18, 1], [w - 18, -1]].forEach(([x0, dir]) => {
          for (let i = 0; i < 8; i++) { const yy = 22 + i * 18 + (i > 3 ? 8 : 0); g.fillRect(dir > 0 ? x0 : x0 - 60, yy, 60, 9); }  // piano keys
          g.save(); g.translate(x0 + dir * 100, h / 2); g.rotate(dir > 0 ? Math.PI / 2 : -Math.PI / 2); g.font = "bold 64px system-ui"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(dir > 0 ? "09" : "27", 0, 0); g.restore();
          g.fillRect(x0 + dir * 300 - (dir > 0 ? 0 : 90), 34, 90, 16); g.fillRect(x0 + dir * 300 - (dir > 0 ? 0 : 90), h - 50, 90, 16);   // aiming points
        });
      });
      apFlat(AP.rwX0, AP.rwZ - AP.rwW / 2, AP.rwX1, AP.rwZ + AP.rwW / 2, 0.07, 0, rw, "#3a3f47");
      void L;
      // runway edge lights + green thresholds
      { const pts = []; for (let x = AP.rwX0 + 2; x <= AP.rwX1 - 2; x += 12.5) [-1, 1].forEach((sd) => pts.push([x, AP.rwZ + sd * (AP.rwW / 2 + 0.8), 0])); for (let z = -9; z <= 9; z += 3) [AP.rwX0 - 1, AP.rwX1 + 1].forEach((x) => pts.push([x, AP.rwZ + z, 1]));
        const geo = new T.BoxGeometry(0.5, 0.35, 0.5), mw = glowMat(0xfff1c8, 2.4), mg = glowMat(0x37f06b, 2.4);
        [0, 1].forEach((kind) => { const list = pts.filter((q) => q[2] === kind), im = new T.InstancedMesh(geo, kind ? mg : mw, list.length), m4 = new T.Matrix4(); list.forEach((q, i) => { m4.makeTranslation(q[0], 0.25, q[1]); im.setMatrixAt(i, m4); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); }); }
      // terminal: glass box with a white roof and a sign facing the apron
      const glass = { rough: 0.12, metal: 0.65 };
      apBox(290, 0.5, -62, 102, 1, 30, 0xb9bec5);
      apBox(290, 7.5, -62, 98, 13, 26, 0x7fa6c4, glass);
      [-48, 0, 48].forEach((dx) => apBox(290 + dx, 7.5, -48.6, 1.2, 13, 0.6, 0xe5e7eb));
      apBox(290, 14.6, -62, 106, 1.4, 32, 0xf1f3f5);
      apBox(290, 16.6, -68, 40, 3, 12, 0xd1d5db);
      { const c = document.createElement("canvas"); c.width = 1024; c.height = 96; const x = c.getContext("2d"); x.fillStyle = "#0f1720"; x.fillRect(0, 0, 1024, 96); x.fillStyle = "#e8f1ff"; x.font = "bold 58px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("HARBOR COUNTY AIRPORT", 512, 50);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const sign = new T.Mesh(new T.PlaneGeometry(40, 3.75), glowMat(0xffffff, 1.3, { map: t })); sign.position.set(290, 16.6, -61.9); scene.add(sign); }
      apSolid(290, -62, 106, 32, 18, "#9fb4c8");
      // jet bridges out to the gates
      [265, 315].forEach((x) => { apBox(x + 4.6, 5.2, -43.5, 3.4, 3.2, 9, 0xcfd4da); apBox(x + 4.6, 2, -40, 0.8, 4, 0.8, 0x6b7280); });
      // control tower
      apBox(382, 15, -64, 0, 0, 0, 0xc8cdd3, { geo: new T.CylinderGeometry(2.4, 3, 30, 16) });
      apBox(382, 32.5, -64, 0, 0, 0, 0x6e93b0, { geo: new T.CylinderGeometry(5.6, 4.6, 5, 8), rough: 0.1, metal: 0.6 });
      apBox(382, 35.4, -64, 0, 0, 0, 0x30353d, { geo: new T.CylinderGeometry(6.2, 6.2, 0.8, 8) });
      apBox(382, 38.5, -64, 0.3, 5.5, 0.3, 0x9ca3af);
      { const bea = new T.Mesh(new T.SphereGeometry(0.45, 10, 8), glowMat(0xff3b2f, 5)); bea.position.set(382, 41.4, -64); scene.add(bea); }
      apSolid(382, -64, 10, 10, 41, "#b7c2cc");
      // hangars with curved roofs, doors facing the apron
      pickupSpots.rifle = { x: 440, z: -40 };   // the Ranger rifle waits between the hangars
      [425, 455].forEach((x) => {
        apBox(x, 5, -70, 28, 10, 40, 0xa7adb4);
        const roof = apBox(x, 10, -70, 0, 0, 0, 0x8b939c, { geo: new T.CylinderGeometry(14, 14, 40, 20, 1, false, -Math.PI / 2, Math.PI), metal: 0.3, rough: 0.5 });
        roof.rotation.x = -Math.PI / 2; roof.scale.set(1, 1, 0.42);
        apBox(x, 4.5, -49.9, 23, 9, 0.3, 0x4b5563);
        for (let i = -2; i <= 2; i++) apBox(x + i * 4.6, 4.5, -49.7, 0.15, 9, 0.1, 0x374151);
        apSolid(x, -70, 28, 40, 16, "#8a96a3");
      });
      // windsock
      apBox(330, 3, 86, 0.2, 6, 0.2, 0xd1d5db);
      { const sock = new T.Mesh(new T.ConeGeometry(0.8, 3.4, 10, 1, true), glowMat(0xff7a1a, 1.2, { side: T.DoubleSide })); sock.rotation.z = -Math.PI / 2 + 0.15; sock.position.set(331.6, 5.6, 86); scene.add(sock); }
      // low perimeter fence at the edge of the airfield
      { const fm = new T.MeshBasicMaterial({ color: 0xaab3bd, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false });
        [[311, AP.z0, 318, 0], [311, AP.z1, 318, 0], [AP.x1, 0, 250, Math.PI / 2]].forEach(([x, z, w, r]) => { const f = new T.Mesh(new T.PlaneGeometry(w, 2.4), fm); f.position.set(x, 1.2, z); f.rotation.y = r; scene.add(f); }); }
      // airliners parked at the gates (the 707 model the flight simulator uses)
      loadFBX("assets/models/b707.fbx").then((src) => {
        if (torn) return;
        const lo = new T.MeshLambertMaterial({ color: 0xf2f4f7 }), hi = new T.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.35, metalness: 0.25 }); envMats.push(hi);
        [265, 315].forEach((x, i) => {
          const m = src.clone(true); m.traverse((o) => { if (o.isMesh) { o.material = lo; dual(o, hi); } });
          const box = new T.Box3().setFromObject(m), sz = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3()); m.position.sub(c);
          const k = 44 / Math.max(sz.x, sz.z), gr = new T.Group(); gr.add(m); gr.scale.setScalar(k);
          gr.position.set(x, sz.y * k / 2 + 0.1, -21 + i * 2); gr.rotation.y = Math.PI; scene.add(gr); shadowify(gr);
          buildings.push({ x, z: -21 + i * 2, hw: 3.2, hd: 22, h: 12 });
        });
      }).catch((e) => console.warn("[GTA] airliner", e));
      // the planes you can fly
      [[425, -24, 0x1d6fd8, "Skylark"], [455, -24, 0xd8361d, "Skylark Sport"]].forEach(([x, z, col, name]) => makePlane(x, z, 0, col, name));
    }
    // a small high-wing prop plane (original design), nose along +Z
    function makePlane(x, z, yaw, col, name) {
      const g = new T.Group(), body = new T.Group(); g.add(body);
      const M = (c, r, m) => [new T.MeshLambertMaterial({ color: c }), new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m })];
      const add = (geo, mats, px, py, pz) => { const m = new T.Mesh(geo, mats[0]); m.position.set(px, py, pz); dual(m, mats[1]); body.add(m); return m; };
      const white = M(0xf4f6f8, 0.4, 0.2), paint = M(col, 0.35, 0.35), dark = M(0x1a1f26, 0.6, 0.1), glass = M(0x1e3448, 0.08, 0.7);
      envMats.push(white[1], paint[1], glass[1]);
      add(new T.CylinderGeometry(0.78, 0.3, 6.6, 16), white, 0, 1.6, -0.3).rotation.x = Math.PI / 2;
      add(new T.CylinderGeometry(0.55, 0.78, 1.1, 16), white, 0, 1.6, 3.4).rotation.x = Math.PI / 2;
      add(new T.ConeGeometry(0.3, 0.55, 12), dark, 0, 1.6, 4.2).rotation.x = Math.PI / 2;
      add(new T.BoxGeometry(1.62, 0.22, 5.2), paint, 0, 1.5, 0.3);                          // stripe
      add(new T.BoxGeometry(1.3, 0.7, 1.8), glass, 0, 2.2, 1.6);                           // canopy
      add(new T.BoxGeometry(11.4, 0.2, 1.7), white, 0, 2.62, 1.2);                         // wing
      add(new T.BoxGeometry(0.5, 0.22, 1.72), paint, 5.5, 2.62, 1.2); add(new T.BoxGeometry(0.5, 0.22, 1.72), paint, -5.5, 2.62, 1.2);
      [-1, 1].forEach((sd) => { const st = add(new T.BoxGeometry(0.08, 1.4, 0.12), dark, sd * 1.6, 2.0, 1.3); st.rotation.z = sd * 0.75; });
      add(new T.BoxGeometry(0.14, 1.7, 1.3), paint, 0, 2.5, -3.2);                         // fin
      add(new T.BoxGeometry(3.8, 0.12, 0.95), white, 0, 1.75, -3.3);                       // tailplane
      const wheelGeo = new T.CylinderGeometry(0.34, 0.34, 0.22, 14);
      [[1.15, 0.6], [-1.15, 0.6], [0, 3.1]].forEach(([wx, wz]) => { const w = add(wheelGeo, dark, wx, 0.34, wz); w.rotation.z = Math.PI / 2; add(new T.BoxGeometry(0.1, 0.9, 0.1), dark, wx * 0.8, 0.8, wz); });
      const prop = add(new T.BoxGeometry(0.16, 2.7, 0.07), dark, 0, 1.6, 4.28);
      const navL = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), glowMat(0xff2a18, 4)); navL.position.set(5.78, 2.62, 1.2); body.add(navL);
      const navR = new T.Mesh(new T.SphereGeometry(0.12, 8, 6), glowMat(0x22ff66, 4)); navR.position.set(-5.78, 2.62, 1.2); body.add(navR);
      shadowify(g); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
      const p = { g, body, prop, name, pos: new T.Vector3(x, 0, z), yaw, pitch: 0, roll: 0, speed: 0, thr: 0, onGround: true, home: { x, z, yaw }, wreck: false, wreckT: 0 };
      planes.push(p); return p;
    }

    // ==================== street props: ATMs, FIZZ vending machines and the Corner Mart kiosk ====================
    // Models (CC BY 4.0, credits in the phone's Settings): "ATM Machine" by local.yany, "Vending Machine" by Shivansh Singh
    // (re-branded as the made-up FIZZ soda) and a water bottle model (re-labelled). Walk up and press E / ENTER to use them.
    const props = [];        // {kind, x, z, yaw}
    const PROPS = { atm: { url: "assets/models/gta/props/atm.glb", h: 3.5, yaw0: -Math.PI / 2, name: "ATM", icon: "\u{1F3E7}" },
      vend: { url: "assets/models/gta/props/vending.glb", h: 3.9, yaw0: 0, name: "FIZZ machine", icon: "\u{1F964}" },
      mart: { name: "Corner Mart", icon: "\u{1F6D2}" }, pc: { name: "computer", icon: "\u{1F4BB}" },
      safe: { name: "safe", icon: "\u{1F512}" }, bed: { name: "bed", icon: "\u{1F6CF}\uFE0F" }, guns: { name: "AMMU-NATION", icon: "\u{1F52B}" }, surplus: { name: "ARMY SURPLUS", icon: "\u{1FA96}" }, dance: { name: "dance floor", icon: "\u{1FAA9}", hint: "Dance with Riley" }, bowl: { name: "lane 2", icon: "\u{1F3B3}", hint: "Bowl a game ($10)" }, bowldoor: { name: "STRIKE BAY", icon: "\u{1F3B3}", hint: "Go inside" }, bowlexit: { name: "exit", icon: "\u{1F6AA}", hint: "Go outside" }, snack: { name: "Snack Bar", icon: "\u{1F369}" },
      kid: { name: "Sam", icon: "\u{1F9D2}", hint: "Talk to Sam" }, dog: { name: "dog", icon: "\u{1F415}", hint: "Pet the dog" }, arcade: { name: "GameBox", icon: "\u{1F3AE}", hint: "Play GameBox" }, fish: { name: "Fishing spot", icon: "\u{1F3A3}", hint: "Go fishing" }, jetski: { name: "Jet ski rental", icon: "\u{1F6A4}", hint: "Rent a jet ski ($20)" }, hoops: { name: "Beach court", icon: "\u{1F3C0}", hint: "Shoot hoops (free)" }, golf: { name: "Putt Palace", icon: "\u26F3", hint: "Play 3 holes of mini golf ($10)" }, kick: { name: "Field goal challenge", icon: "\u{1F3C8}", hint: "Field goal challenge ($10)" }, snake: { name: "Noodle", icon: "\u{1F40D}", hint: "Check on Noodle the snake" }, partner: { name: "Riley", icon: "\u2764\uFE0F", hint: "Talk to Riley" }, fridge: { name: "fridge", icon: "\u{1F9CA}", hint: "Grab a cold FIZZ from the fridge" },
      movie: { name: "projector", icon: "\u{1F3AC}", hint: "Movie night (projector)" }, todo: { name: "to-do list", icon: "\u{1F4CB}", hint: "Check your to-do list" },
      vault: { name: "bank vault", icon: "\u{1F3E6}", hint: "Crack the vault" }, metro: { name: "Metro", icon: "\u{1F687}", hint: "Ride the Metro ($5)" },
      ferris: { name: "Harbor Wheel", icon: "\u{1F3A1}", hint: "Ride the Harbor Wheel ($10)" },
      body: { name: "FIX & FRESH Auto Body", icon: "\u{1F527}" },
      library: { name: "library", icon: "\u{1F4DA}", hint: "Borrow a book (100 books)" }, shelf: { name: "bookshelf", icon: "\u{1F4D6}", hint: "Read one of your books" } };
    const P_OFF = { mart: 4.4, safe: 2.4, bed: 4.2, guns: 2.6, surplus: 2.6, dance: 0.01, bowl: 0.01, bowldoor: 1.6, bowlexit: 1.6, snack: 1.7, kid: 0.01, partner: 0.01, dog: 0.01, snake: 2.6, arcade: 2.6, hoops: 2, fish: 1.6, jetski: 2.6, golf: 2.4, kick: 2.4, fridge: 2.2, movie: 2, todo: 2, vault: 5, metro: 0.01, ferris: 3, library: 2.6, shelf: 2 }, P_RAD = { dog: 3.2, mart: 4.5, bed: 3.4, guns: 3.4, surplus: 3.4, dance: 6.5, bowl: 3.2, bowldoor: 3.4, bowlexit: 3.4, snack: 3.6, kid: 3.2, partner: 3.2, movie: 2.4, todo: 2.2, vault: 4.5, metro: 7, ferris: 4 };
    function addProp(kind, x, z, yaw) { props.push({ kind, x, z, yaw }); if (!["mart", "pc", "safe", "bed", "guns", "surplus", "dance", "bowl", "bowldoor", "bowlexit", "snack"].includes(kind)) buildings.push({ x, z, hw: 1.1, hd: 1.1, h: 4 }); }
    function planProps() {
      // the kiosk on the plaza, facing where you start
      addProp("mart", 0, -13, 0); addProp("vend", -7.2, -13.6, 0); addProp("atm", 7, -13.6, 0);
      addProp("pc", -13, -12.8, 0); addProp("pc", 250, -41, 0);   // public computers running Sunset OS: the plaza and the airport
      // more on the sidewalks around the city
      const blocks = bldPlan.filter((p) => !p.shop), used = new Set();
      const put = (kind, n) => { for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
        const p = blocks[Math.floor(Math.random() * blocks.length)], key = p.cx + "," + p.cz; if (used.has(key)) continue; used.add(key);
        const [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)], along = (Math.random() < 0.5 ? -1 : 1) * 0.45;
        const x = p.cx + (nx ? nx * (p.hw + 2.4) : along * p.hw), z = p.cz + (nz ? nz * (p.hd + 2.4) : along * p.hd);
        addProp(kind, x, z, Math.atan2(nx, nz)); props[props.length - 1].onPad = true; i++;
      } };
      put("atm", 6); put("vend", 5);
      // the gun counter: a service window in the front wall of AMMU-NATION
      const gs = bldPlan.find((p) => p.shop && p.shop.key === "revolver");
      if (gs) { const [nx, nz] = gs.shop.front; addProp("guns", gs.cx + nx * (gs.hw - 0.1) + (nz ? 6 : 0), gs.cz + nz * (gs.hd - 0.1) + (nx ? 6 : 0), Math.atan2(nx, nz)); }
      const su = bldPlan.find((p) => p.shop && p.shop.key === "grenade");
      if (su) { const [nx, nz] = su.shop.front; addProp("surplus", su.cx + nx * (su.hw - 0.1) + (nz ? -6 : 0), su.cz + nz * (su.hd - 0.1) + (nx ? -6 : 0), Math.atan2(nx, nz)); }
    }
    function buildGunCounter(x, z, yaw) {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
      const box = (w, h, d, px, py, pz, col, m) => { const lo = new T.MeshLambertMaterial({ color: col }), hi = new T.MeshStandardMaterial({ color: col, roughness: 0.5, metalness: m || 0.1 }); const b = new T.Mesh(new T.BoxGeometry(w, h, d), lo); b.position.set(px, py, pz); g.add(b); dual(b, hi); return b; };
      box(6.4, 4.6, 0.5, 0, 2.3, 0.25, 0x2a1414);                 // frame
      { const gl = new T.Mesh(new T.PlaneGeometry(5.2, 2.2), glowMat(0x3b0d0d, 1.2)); gl.position.set(0, 2.6, 0.52); g.add(gl); }
      box(6.2, 0.18, 1.3, 0, 1.75, 0.95, 0x9ca3af, 0.6);         // counter ledge
      box(6.2, 1.66, 0.3, 0, 0.83, 0.6, 0x3f1d1d);
      for (let i = 0; i < 4; i++) { const k = ["pistol", "revolver", "shotgun", "smg"][i]; if (!weaponModels[k] && k !== "revolver") continue; }
      ["pistol", "shotgun", "smg"].forEach((k, i) => { const m = buildGun(k); m.scale.setScalar(k === "pistol" ? 0.9 : 0.7); m.rotation.set(0, Math.PI / 2, 0); m.position.set(-1.6 + i * 1.6, 2.7, 0.62); g.add(m); });
      { const c = document.createElement("canvas"); c.width = 512; c.height = 96; const x2 = c.getContext("2d"); x2.fillStyle = "#7f1d1d"; x2.fillRect(0, 0, 512, 96); x2.fillStyle = "#fde68a"; x2.font = "bold 52px system-ui"; x2.textAlign = "center"; x2.textBaseline = "middle"; x2.fillText("GUN COUNTER", 256, 50);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const sign = new T.Mesh(new T.PlaneGeometry(5, 0.95), glowMat(0xffffff, 1.3, { map: t })); sign.position.set(0, 4.15, 0.52); g.add(sign); }
      shadowify(g); return g;
    }
    function buildSurplusCounter(x, z, yaw) {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
      const box = (w, h, d, px, py, pz, col, m) => { const lo = new T.MeshLambertMaterial({ color: col }), hi = new T.MeshStandardMaterial({ color: col, roughness: 0.7, metalness: m || 0.05 }); const b = new T.Mesh(new T.BoxGeometry(w, h, d), lo); b.position.set(px, py, pz); g.add(b); dual(b, hi); return b; };
      box(6.4, 4.6, 0.5, 0, 2.3, 0.25, 0x2f3a1f);
      { const gl = new T.Mesh(new T.PlaneGeometry(5.2, 2.2), glowMat(0x1d2614, 1.2)); gl.position.set(0, 2.6, 0.52); g.add(gl); }
      box(6.2, 0.18, 1.3, 0, 1.75, 0.95, 0x8b7d5a, 0.2); box(6.2, 1.66, 0.3, 0, 0.83, 0.6, 0x4b5a2e);
      // smoke canisters and an ammo crate on the counter
      const can = new T.CylinderGeometry(0.22, 0.22, 0.75, 10);
      [-2, -1.4, -0.8].forEach((cx, i) => { const c = new T.Mesh(can, new T.MeshLambertMaterial({ color: [0x9aa0a6, 0x6b7280, 0x9aa0a6][i] })); c.position.set(cx, 2.22, 0.95); g.add(c);
        const top = new T.Mesh(new T.CylinderGeometry(0.23, 0.23, 0.12, 10), new T.MeshLambertMaterial({ color: 0x334155 })); top.position.set(cx, 2.63, 0.95); g.add(top); });
      box(1.6, 0.7, 0.9, 1.4, 2.19, 0.95, 0x55653a); box(1.62, 0.12, 0.92, 1.4, 2.4, 0.95, 0x3f4a2b);
      { const c = document.createElement("canvas"); c.width = 512; c.height = 96; const x2 = c.getContext("2d"); x2.fillStyle = "#3c4a28"; x2.fillRect(0, 0, 512, 96); x2.fillStyle = "#f5f0d0"; x2.font = "bold 44px system-ui"; x2.textAlign = "center"; x2.textBaseline = "middle"; x2.fillText("SURPLUS \u00b7 SMOKE $50", 256, 50);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const sign = new T.Mesh(new T.PlaneGeometry(5, 0.95), glowMat(0xffffff, 1.3, { map: t })); sign.position.set(0, 4.15, 0.52); g.add(sign); }
      shadowify(g); return g;
    }
    function buildMart(x, z, yaw) {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; g.scale.setScalar(2); scene.add(g);   // built in metres, the world is ~2 units per metre
      const box = (w, h, d, px, py, pz, col, opt) => { opt = opt || {}; const lo = new T.MeshLambertMaterial({ color: col, map: opt.map || null }), hi = new T.MeshStandardMaterial({ color: col, map: opt.map || null, roughness: opt.rough != null ? opt.rough : 0.6, metalness: opt.metal || 0 }); const m = new T.Mesh(opt.geo || new T.BoxGeometry(w, h, d), lo); m.position.set(px, py, pz); g.add(m); dual(m, hi); return m; };
      box(4.6, 1.1, 0.9, 0, 0.55, 0.6, 0xe5e7eb);                         // counter
      box(4.8, 0.08, 1.1, 0, 1.14, 0.62, 0x94a3b8, { metal: 0.4, rough: 0.3 });
      box(4.6, 3.2, 0.25, 0, 1.6, -0.9, 0xcbd5e1);                        // back wall
      [-2.25, 2.25].forEach((sx) => box(0.2, 3.2, 2, sx, 1.6, 0, 0xcbd5e1));
      const stripe = document.createElement("canvas"); stripe.width = 128; stripe.height = 16; { const c = stripe.getContext("2d"); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? "#ffffff" : "#16a34a"; c.fillRect(i * 16, 0, 16, 16); } }
      const st = new T.CanvasTexture(stripe); st.wrapS = T.RepeatWrapping; st.repeat.set(2, 1); canvasTex.push(st);
      const awn = box(5.2, 0.1, 2.2, 0, 3.35, 0.55, 0xffffff, { map: st }); awn.rotation.x = 0.18;
      box(5.2, 0.5, 0.06, 0, 3.05, 1.65, 0xffffff, { map: st });
      { const c = document.createElement("canvas"); c.width = 512; c.height = 96; const x2 = c.getContext("2d"); x2.fillStyle = "#14532d"; x2.fillRect(0, 0, 512, 96); x2.fillStyle = "#fef08a"; x2.font = "bold 58px system-ui"; x2.textAlign = "center"; x2.textBaseline = "middle"; x2.fillText("CORNER MART", 256, 52);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const sign = new T.Mesh(new T.PlaneGeometry(4.2, 0.8), glowMat(0xffffff, 1.2, { map: t })); sign.position.set(0, 3.9, -0.6); g.add(sign); box(4.4, 0.9, 0.1, 0, 3.9, -0.68, 0x0f172a); }
      // cash register (simple, made here) and shelves behind
      box(0.55, 0.22, 0.45, 1.3, 1.29, 0.55, 0x1f2937);
      const scr = box(0.5, 0.26, 0.04, 1.3, 1.52, 0.42, 0x111827); scr.rotation.x = -0.35;
      { const d = new T.Mesh(new T.PlaneGeometry(0.42, 0.18), glowMat(0x22c55e, 1.8)); d.position.set(1.3, 1.52, 0.445); d.rotation.x = -0.35; g.add(d); }
      box(0.6, 0.08, 0.5, 1.3, 1.16, 0.55, 0x374151);
      [0.9, 1.7, 2.5].forEach((y) => box(4.2, 0.06, 0.5, 0, y, -0.6, 0x9ca3af));
      const goods = [0xef4444, 0xf59e0b, 0x22c55e, 0x3b82f6, 0xa855f7, 0xec4899];
      [0.9, 1.7, 2.5].forEach((y, r) => { for (let i = 0; i < 12; i++) box(0.24, 0.32, 0.22, -1.9 + i * 0.345, y + 0.2, -0.6, goods[(i + r * 2) % goods.length], { rough: 0.5 }); });
      shadowify(g);
      buildings.push({ x, z: z - 0.2, hw: 5, hd: 2.4, h: 8 });
      return g;
    }
    // a desk with a computer on it (made here); its screen shows the Sunset OS logo
    let pcScreenTex = null;
    function sunsetCanvas(w, h) {
      const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
      const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, "#ffb36b"); bg.addColorStop(0.45, "#e2557a"); bg.addColorStop(1, "#33195c"); x.fillStyle = bg; x.fillRect(0, 0, w, h);
      const r = h * 0.26, cx = w / 2, cy = h * 0.5;
      x.save(); x.beginPath(); x.rect(0, 0, w, cy); x.clip(); const sg = x.createLinearGradient(0, cy - r, 0, cy); sg.addColorStop(0, "#fff3b0"); sg.addColorStop(1, "#ff8a3d"); x.fillStyle = sg; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
      x.globalCompositeOperation = "destination-out"; for (let i = 0; i < 4; i++) x.fillRect(cx - r, cy - r * 0.22 * (i + 1) - i * 2, r * 2, 2 + i * 1.5); x.restore();
      x.fillStyle = "#ffffff"; x.font = `700 ${Math.round(h * 0.11)}px system-ui, sans-serif`; x.textAlign = "center"; x.fillText("Sunset OS", cx, h * 0.72);
      return c;
    }
    function buildPC(x, z, yaw) {
      const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; g.scale.setScalar(2); scene.add(g);
      const box = (w, h, d, px, py, pz, col, rough, metal) => { const lo = new T.MeshLambertMaterial({ color: col }), hi = new T.MeshStandardMaterial({ color: col, roughness: rough != null ? rough : 0.6, metalness: metal || 0 }); const m = new T.Mesh(new T.BoxGeometry(w, h, d), lo); m.position.set(px, py, pz); g.add(m); dual(m, hi); return m; };
      box(1.3, 0.05, 0.65, 0, 0.75, 0, 0x8a6a4a, 0.55);                                        // desk top
      [[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]].forEach(([lx, lz]) => box(0.05, 0.73, 0.05, lx, 0.37, lz, 0x2b2f38, 0.4, 0.5));
      box(0.22, 0.46, 0.46, 0.45, 0.25, -0.05, 0x1f2937, 0.4, 0.3);                             // tower
      { const led = new T.Mesh(new T.PlaneGeometry(0.03, 0.03), glowMat(0xff8a3d, 3)); led.position.set(0.45, 0.42, 0.181); g.add(led); }
      box(0.08, 0.2, 0.08, 0, 0.87, -0.15, 0x111827, 0.4, 0.5); box(0.26, 0.02, 0.18, 0, 0.785, -0.15, 0x111827, 0.4, 0.5);   // stand
      box(0.66, 0.4, 0.04, 0, 1.15, -0.16, 0x0b0f17, 0.3, 0.3);                                  // monitor
      if (!pcScreenTex) { pcScreenTex = new T.CanvasTexture(sunsetCanvas(512, 304)); canvasTex.push(pcScreenTex); }
      { const scr = new T.Mesh(new T.PlaneGeometry(0.6, 0.355), glowMat(0xffffff, 1.1, { map: pcScreenTex })); scr.position.set(0, 1.15, -0.138); g.add(scr); }
      box(0.46, 0.02, 0.15, -0.05, 0.785, 0.1, 0x334155, 0.5); box(0.07, 0.02, 0.1, 0.3, 0.785, 0.1, 0x334155, 0.5);   // keyboard and mouse
      box(0.42, 0.05, 0.42, 0, 0.48, 0.55, 0x334155, 0.7); box(0.06, 0.46, 0.06, 0, 0.23, 0.55, 0x2b2f38, 0.4, 0.5);   // stool
      shadowify(g);
      buildings.push({ x: x + Math.sin(yaw) * -0.1, z: z + Math.cos(yaw) * -0.1, hw: 1.5, hd: 0.9, h: 3 });
      return g;
    }
    // ==================== your house: an original Florida-style bungalow on the empty lot near the plaza ====================
    const HOME = { x: -44, z: 45, hw: 11, hd: 7.5 };
    const home = { roof: null, wallMats: [], inside: false, safeCash: [], rect: null };
    let cashSrc = null;
    function buildHouse() {
      const g = new T.Group(); g.position.set(HOME.x, 0, HOME.z); scene.add(g);
      const box = (w, h, d, x, y, z, col, opt) => { opt = opt || {}; const lo = new T.MeshLambertMaterial({ color: col, map: opt.map || null }), hi = new T.MeshStandardMaterial({ color: col, map: opt.map || null, roughness: opt.rough != null ? opt.rough : 0.8, metalness: opt.metal || 0 });
        const m = new T.Mesh(opt.geo || new T.BoxGeometry(w, h, d), lo); m.position.set(x, y, z); (opt.parent || g).add(m); dual(m, hi); if (opt.wall) home.wallMats.push(lo, hi); return m; };
      const solid = (x, z, hw, hd, h) => buildings.push({ x: HOME.x + x, z: HOME.z + z, hw, hd, h: h || 7 });
      const H = 6.4, W = 22, D = 15, STUCCO = 0xf1e4cf, TRIM = 0xffffff;
      // yard, path, porch
      { const lawn = new T.Mesh(new T.PlaneGeometry(32, 32), new T.MeshLambertMaterial({ color: 0x4f7d3a })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, 0.025, -1); g.add(lawn); dual(lawn, new T.MeshStandardMaterial({ color: 0x4f7d3a, roughness: 1 })); lawn.receiveShadow = true; }
      box(3.2, 0.06, 7.5, 0, 0.05, -13.2, 0xd6cfc4);                                  // path to the sidewalk
      box(9, 0.3, 3, 0, 0.15, -9, 0xd6cfc4);                                          // porch
      [-4.2, 4.2].forEach((px) => box(0.4, H, 0.4, px, H / 2, -10.2, TRIM, { wall: true }));            // porch posts
      // floor and walls (walls fade out while you are inside, so the camera can see in)
      { const fl = new T.Mesh(new T.PlaneGeometry(W - 0.6, D - 0.6), new T.MeshLambertMaterial({ color: 0xb08a63 })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.04; g.add(fl); dual(fl, new T.MeshStandardMaterial({ color: 0xb08a63, roughness: 0.55 })); fl.receiveShadow = true; }
      const wall = (w, h, d, x, y, z) => box(w, h, d, x, y, z, STUCCO, { wall: true });
      wall(W, H, 0.5, 0, H / 2, D / 2); wall(0.5, H, D, -W / 2, H / 2, 0); wall(0.5, H, D, W / 2, H / 2, 0);
      wall(9, H, 0.5, -6.5, H / 2, -D / 2); wall(9, H, 0.5, 6.5, H / 2, -D / 2); wall(4, 1.8, 0.5, 0, H - 0.9, -D / 2);
      solid(0, D / 2, W / 2 + 0.5, 0.8); solid(-W / 2, 0, 0.8, D / 2 + 0.5); solid(W / 2, 0, 0.8, D / 2 + 0.5); solid(-6.5, -D / 2, 4.9, 0.8); solid(6.5, -D / 2, 4.9, 0.8);
      // windows (front and back), door left open
      [[-6.5, -D / 2 - 0.3], [6.5, -D / 2 - 0.3], [-5, D / 2 + 0.3], [5, D / 2 + 0.3]].forEach(([wx, wz]) => { box(3.6, 2.4, 0.12, wx, 3.4, wz, 0x7dd3fc, { rough: 0.1, metal: 0.4, wall: true }); box(3.9, 0.25, 0.3, wx, 2.1, wz, TRIM, { wall: true }); });
      { const door = box(3.8, 4.5, 0.2, 0, 2.25, 0, 0x0f766e, { rough: 0.5, wall: true }); const hinge = new T.Group(); hinge.position.set(-2, 0, -D / 2); hinge.rotation.y = -1.9; g.add(hinge); g.remove(door); hinge.add(door); door.position.set(1.9, 2.25, 0); }
      // roof: a low hip roof with tiles, hidden while you are inside
      { const rg = new T.Group(); g.add(rg); home.roof = rg;
        box(W + 2.4, 0.45, D + 2.4, 0, H + 0.1, 0, TRIM, { parent: rg });
        const r = box(1, 1, 1, 0, H + 2.1, 0, 0xb4532a, { parent: rg, rough: 0.7, geo: new T.CylinderGeometry(0.02, 1, 1, 4, 1) }); r.rotation.y = Math.PI / 4; r.scale.set((W + 2.6) / 1.414, 3.6, (D + 2.6) / 1.414); }
      // inside: TV (showing Sunset OS), couch, rug, bed, plant, lamp
      box(5, 1.1, 1.2, -5.5, 0.55, -6.3, 0x3f3f46); solid(-5.5, -6.3, 3, 1.2, 2);
      box(5.2, 2.9, 0.25, -5.5, 2.75, -6.6, 0x111827, { rough: 0.3 });
      { if (!pcScreenTex) { pcScreenTex = new T.CanvasTexture(sunsetCanvas(512, 304)); canvasTex.push(pcScreenTex); } const tv = new T.Mesh(new T.PlaneGeometry(4.9, 2.6), glowMat(0xffffff, 1, { map: pcScreenTex })); tv.position.set(-5.5, 2.75, -6.46); g.add(tv); home.tv = tv; }
      box(2.6, 0.9, 1.5, -5.5, 0.45, 1.3, 0x6b4f35, { rough: 0.6 }); solid(-5.5, 1.3, 1.5, 0.9, 1.5);                 // coffee table (the projector sits on it)
      box(2.2, 2.1, 1.3, 2, 1.05, 6.6, 0xe7e5e4, { rough: 0.5 }); box(2.3, 0.12, 1.4, 2, 2.15, 6.6, 0x57534e, { rough: 0.4 }); solid(2, 6.6, 1.3, 0.9, 2);   // little counter for the to-do list
      solid(-0.5, 6.7, 1.1, 0.9, 4);                                                                                 // fridge spot
      { const sh = new T.Group(); sh.position.set(-10.2, 0, 1.4); sh.rotation.y = Math.PI / 2; g.add(sh); box(3, 4.2, 0.7, 0, 2.1, -0.1, 0x6b4f35, { parent: sh });     // bookshelf with your 5 books
        [0.9, 2.2, 3.5].forEach((y) => box(2.7, 0.1, 0.6, 0, y - 0.45, 0.05, 0x8a6a4a, { parent: sh }));
        [0x1e3a8a, 0x7c3aed, 0x15803d, 0x991b1b, 0xd97706].forEach((c, i) => { const b = box(0.32, 1 - (i % 2) * 0.12, 0.5, -0.9 + i * 0.36, 1.0 + 0.5, 0.1, c, { parent: sh }); b.position.y = 0.5 + b.geometry.parameters.height / 2 + 0.03; if (i === 4) b.rotation.z = 0.25; });
        solid(-10.2, 1.4, 0.6, 1.6, 4); }
      { const rug = new T.Mesh(new T.PlaneGeometry(7, 5), new T.MeshLambertMaterial({ color: 0xc2410c })); rug.rotation.x = -Math.PI / 2; rug.position.set(-5.5, 0.06, -1.5); g.add(rug); }
      box(7, 1.2, 2.4, -5.5, 0.6, 4.6, 0x2563eb, { rough: 0.9 }); box(7, 1.7, 0.7, -5.5, 1.5, 5.75, 0x1d4ed8, { rough: 0.9 }); solid(-5.5, 4.9, 4, 1.8, 2);
      box(5.6, 1.1, 8, 6.4, 0.55, 2.9, 0xe5e7eb, { rough: 0.9 }); home.blanketBox = box(5.6, 0.3, 6.2, 6.4, 1.2, 2.2, 0xf97316, { rough: 0.9 });   // bed with a blanket
      box(4.4, 0.5, 1.4, 6.4, 1.3, 6.1, 0xffffff, { rough: 0.9 }); box(5.8, 3, 0.3, 6.4, 1.5, 7, 0x8a6a4a); solid(6.4, 3, 3.3, 4.6, 2);
      box(1, 1, 1, 9.6, 0.5, -6.2, 0x92400e); { const pl = new T.Mesh(new T.IcosahedronGeometry(1.1, 0), new T.MeshLambertMaterial({ color: 0x15803d })); pl.position.set(9.6, 1.9, -6.2); g.add(pl); }
      box(0.15, 3.6, 0.15, -9.8, 1.8, 6.2, 0x1f2937); { const sh = new T.Mesh(new T.ConeGeometry(0.7, 0.9, 16, 1, true), glowMat(0xfff1c1, 1.4, { side: T.DoubleSide })); sh.position.set(-9.8, 3.7, 6.2); g.add(sh); }
      // the safe: steel, door swung open so you can see what is stacked inside
      { const sg = new T.Group(); sg.position.set(-9.2, 0, -2.6); sg.rotation.y = Math.PI / 2; g.add(sg);
        const steel = 0x374151;
        box(2.4, 0.2, 2, 0, 0.1, 0, steel, { parent: sg, metal: 0.6, rough: 0.35 }); box(2.4, 0.2, 2, 0, 2.9, 0, steel, { parent: sg, metal: 0.6, rough: 0.35 });
        box(0.2, 3, 2, -1.1, 1.5, 0, steel, { parent: sg, metal: 0.6, rough: 0.35 }); box(0.2, 3, 2, 1.1, 1.5, 0, steel, { parent: sg, metal: 0.6, rough: 0.35 }); box(2.4, 3, 0.2, 0, 1.5, -0.9, steel, { parent: sg, metal: 0.6, rough: 0.35 });
        box(2, 0.08, 1.6, 0, 1.5, 0.05, 0x6b7280, { parent: sg, metal: 0.5 });
        const hinge = new T.Group(); hinge.position.set(1.2, 0, 1); hinge.rotation.y = 1.9; sg.add(hinge);
        box(2.4, 3, 0.3, -1.2, 1.5, 0.15, 0x4b5563, { parent: hinge, metal: 0.7, rough: 0.3 });
        const dial = box(1, 1, 1, -1.2, 1.9, 0.38, 0xd1d5db, { parent: hinge, metal: 0.9, rough: 0.2, geo: new T.CylinderGeometry(0.32, 0.32, 0.12, 24) }); dial.rotation.x = Math.PI / 2;
        box(0.12, 0.7, 0.12, -1.9, 1.3, 0.38, 0xd1d5db, { parent: hinge, metal: 0.9, rough: 0.2 });
        home.safeGroup = sg; solid(-9.2, -2.6, 1.6, 1.8, 3); }
      // pool out back, palms out front, a mailbox by the sidewalk
      box(14, 0.3, 4.6, 0, 0.15, 11.2, 0xf8fafc); { const wtr = new T.Mesh(new T.PlaneGeometry(13, 3.8), glowMat(0x38bdf8, 0.9, { transparent: true, opacity: 0.92 })); wtr.rotation.x = -Math.PI / 2; wtr.position.set(0, 0.32, 11.2); g.add(wtr); } solid(0, 11.2, 7, 2.3, 1);
      const palm = (px, pz, lean) => { const pg = new T.Group(); pg.position.set(px, 0, pz); pg.rotation.z = lean; g.add(pg);
        box(1, 1, 1, 0, 5, 0, 0x8b6b4a, { parent: pg, geo: new T.CylinderGeometry(0.28, 0.45, 10, 8) });
        for (let i = 0; i < 7; i++) { const lf = box(1, 1, 1, 0, 10, 0, 0x2f8f46, { parent: pg, geo: new T.ConeGeometry(0.7, 5.5, 4) }); lf.rotation.set(0, i / 7 * Math.PI * 2, 0); lf.rotateX(1.95); lf.translateY(-2.6); }
        solid(px, pz, 0.7, 0.7, 10); };
      palm(-13, -12, 0.08); palm(12.5, -13.5, -0.1); palm(14, 3, 0.05);
      box(0.2, 2.4, 0.2, 5, 1.2, -16, 0x1f2937); box(1, 0.9, 1.6, 5, 2.6, -16, 0x1e40af, { metal: 0.3 });
      { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#0f766e"; x.fillRect(0, 0, 256, 64); x.fillStyle = "#fff"; x.font = "bold 34px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("12 PALM COURT", 128, 34);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const pl = new T.Mesh(new T.PlaneGeometry(2.8, 0.7), glowMat(0xffffff, 1, { map: t })); pl.position.set(-3.2, 4.4, -D / 2 - 0.27); pl.rotation.y = Math.PI; g.add(pl); home.wallMats.push(pl.material); }   // faces the street (-z)
      home.wallMats.forEach((m) => { m.userData.baseOpacity = 1; });
      shadowify(g);
      home.rect = { x: HOME.x, z: HOME.z, w: W, d: D };
      // what you can use inside
      props.push({ kind: "safe", x: HOME.x - 9.2, z: HOME.z - 2.6, yaw: Math.PI / 2 });
      props.push({ kind: "bed", x: HOME.x + 6.4, z: HOME.z + 2.9, yaw: -Math.PI / 2 });
      props.push({ kind: "fridge", x: HOME.x - 0.5, z: HOME.z + 6.7, yaw: Math.PI });
      props.push({ kind: "movie", x: HOME.x - 5.5, z: HOME.z + 1.3, yaw: 0 });
      props.push({ kind: "todo", x: HOME.x + 2, z: HOME.z + 6.6, yaw: Math.PI });
      props.push({ kind: "shelf", x: HOME.x - 10.2, z: HOME.z + 1.4, yaw: Math.PI / 2 });
    }
    function updateHome() {
      const inside = !inCar && !inPlane && Math.abs(player.pos.x - HOME.x) < HOME.hw && Math.abs(player.pos.z - HOME.z) < HOME.hd;
      if (inside === home.inside || cine.active) return; home.inside = inside; sceneCut(false);
    }
    function fillSafe() {   // stack a bundle inside the safe for every $2,500 in it (up to 12)
      if (!cashSrc || !home.safeGroup) return;
      const n = Math.min(12, Math.ceil((pset.safe || 0) / 2500));
      while (home.safeCash.length > n) home.safeGroup.remove(home.safeCash.pop());
      while (home.safeCash.length < n) { const i = home.safeCash.length, m = normModel(cashSrc, 0.9); m.position.set(-0.45 + (i % 2) * 0.9, (i % 12 < 6 ? 0.28 : 1.62) + Math.floor((i % 6) / 2) * 0.12, 0.05); home.safeGroup.add(m); home.safeCash.push(m); }
    }
    // loose cash: bundles dropped on sidewalks around the city. Walk (or drive) over one to grab it; a new one turns up later.
    const loot = [];
    function lootSpot() {
      const blocks = bldPlan.filter((p) => !p.shop);
      for (let t = 0; t < 40; t++) {
        const p = blocks[Math.floor(Math.random() * blocks.length)], [nx, nz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(Math.random() * 4)], along = (Math.random() * 2 - 1) * 0.8;
        const x = p.cx + (nx ? nx * (p.hw + 2.2) : along * p.hw), z = p.cz + (nz ? nz * (p.hd + 2.2) : along * p.hd);
        if (props.some((q) => Math.hypot(q.x - x, q.z - z) < 4) || loot.some((q) => q.live && Math.hypot(q.x - x, q.z - z) < 30)) continue;
        return [x, z];
      }
      return null;
    }
    function placeLoot(l) {
      const at = lootSpot(); if (!at) { l.t = 20; return; }
      l.x = at[0]; l.z = at[1]; l.v = 40 + Math.round(Math.random() * 21) * 10; l.live = true; l.g.visible = true; l.g.position.set(l.x, 0.6, l.z);
    }
    function initLoot() {
      for (let i = 0; i < 10; i++) {
        const g = new T.Group(), m = normModel(cashSrc, 1.2); m.position.y = 0.9; m.rotation.z = 0.35; g.add(m); shadowify(m, true, false);
        const ring = new T.Mesh(new T.TorusGeometry(0.85, 0.07, 6, 20), glowMat(0x4ade80, 2)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.12; g.add(ring);
        scene.add(g); const l = { g, m, live: false, t: 0 }; loot.push(l); placeLoot(l);
      }
    }
    function updateLoot(dt) {
      const px = inCar ? inCar.pos.x : player.pos.x, pz = inCar ? inCar.pos.z : player.pos.z, r = inCar ? 3.6 : 2.2;
      loot.forEach((l) => {
        if (!l.live) { l.t -= dt; if (l.t <= 0) placeLoot(l); return; }
        l.m.rotation.y += dt * 2;
        if (!inPlane && Math.hypot(px - l.x, pz - l.z) < r) {
          l.live = false; l.g.visible = false; l.t = 90 + Math.random() * 60; setCash(ps.cash + l.v, "Found cash"); fitAdd("cash", 1); queueScene("cash");
          tone([988, 1319, 1568], 0.06, 0.04); actionEl.textContent = "+" + money(l.v); setTimeout(() => { if (actionEl.textContent === "+" + money(l.v)) actionEl.textContent = ""; }, 1100);
        }
      });
    }

    // ==================== new places and people (models: credits in the phone's Settings) ====================
    const WM = "assets/models/gta/world/", worldInfo = { palms: 0, loaded: {} };
    function pdone(k) { const d = pset.done || (pset.done = {}); if (!d[k]) { d[k] = 1; saveP(); } }
    const TODO = [["missions", "Finish all 5 story missions"], ["hi5", "High-five Sam"], ["snake", "Feed Noodle the snake"], ["arcade", "Score 30 in Sky Hopper on the GameBox"], ["golf", "Finish a round of mini golf"], ["football", "Make 3 field goals at the stadium"], ["jet", "Steal a fighter jet from the Air Guard base"], ["hijack", "Take the big airliner for a flight"], ["knock", "Send 25 things flying (cones, bins, hydrants...)"], ["fish", "Catch 3 fish off the pier"], ["race", "Win a medal in the street race"], ["hoops", "Make 3 baskets in a row at the beach court"], ["ski", "Ride a jet ski on the ocean"], ["sleep", "Crash in bed after a long day"], ["kiss", "Give Riley a kiss"], ["chat", "Chat with 5 people on the street"], ["ride", "Take Sam for a drive"], ["movie", "Movie night with Sam"], ["ferris", "Ride the Harbor Wheel"],
      ["metro", "Take the Metro"], ["vault", "Crack the bank vault"], ["atm", "Break open an ATM"], ["hotwire", "Hotwire a car"], ["fizz", "Drink a glass-bottle FIZZ"], ["book", "Read a book to the end"], ["paint", "Repaint a car at FIX & FRESH"], ["pump", "Blow up a gas pump"], ["stars", "Find every gold star"], ["mega", "Drink a Mega FIZZ"], ["burnout", "Do a burnout (gas + brake)"], ["smoke", "Throw a smoke grenade"], ["dance", "Dance with Riley at PULSE"], ["bowl", "Bowl a strike at STRIKE BAY"], ["cider", "Pop a bottle of sparkling cider"], ["dog", "Pet a dog"], ["fetch", "Play fetch with a dog"]];
    function todoDone(k) { if (k === "chat") return (pset.chats || 0) >= 5; if (k === "stars") return starCount() >= STARS_N; if (k === "missions") return MISSIONS.length > 0 && MISSIONS.every((m) => misDone(m.id)); return !!(pset.done && pset.done[k]); }
    // talk out loud with the device's built-in voices (no account needed); each character keeps the same voice
    let voices = [];
    function loadVoices() { try { voices = (window.speechSynthesis && speechSynthesis.getVoices() || []).filter((v) => /^en/i.test(v.lang)); } catch (_) {} }
    try { if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; } } catch (_) {}
    const VOICE = { Riley: [1.15, 1.0, 9], Person: [1.0, 1.0, 10], Narrator: [1.0, 0.95, 8], Sam: [1.75, 1.08, 0], Mom: [1.2, 0.95, 1], Kira: [1.35, 1.06, 2], Dex: [0.75, 1.0, 3], Tower: [0.9, 1.12, 4], Security: [0.7, 1.0, 5], You: [1.0, 1.02, 6] };
    function speak(text, who) {
      try { if (!window.speechSynthesis || pset.voice === false || !pset.sound) return; const V = VOICE[who] || [1, 1, 7];
        const u = new SpeechSynthesisUtterance(text.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "")); u.pitch = V[0]; u.rate = V[1]; u.volume = 0.9;
        if (!voices.length) loadVoices(); if (voices.length) u.voice = voices[V[2] % voices.length];
        speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (_) {}
    }
    function hush() { try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (_) {} }
    // GLB models get a cheap material for LOW quality and keep their real one for HIGH
    function lowify(src) { src.traverse((o) => { if (o.isMesh && o.material && !o.userData.dualed) { o.userData.dualed = true; const hi = o.material;
      const lo = new T.MeshLambertMaterial({ map: hi.map || null, color: hi.color || 0xffffff, transparent: hi.transparent, opacity: hi.opacity, alphaTest: hi.alphaTest, side: hi.side }); o.material = lo; o.userData.hiSrc = hi; } }); return src; }
    function placeModel(src, x, z, yaw, h, opt) {
      opt = opt || {}; const box = new T.Box3().setFromObject(src), sz = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
      const m = src.clone(true); m.position.set(-c.x, -box.min.y, -c.z);
      const inner = new T.Group(); inner.add(m); inner.rotation.y = opt.yaw0 || 0; inner.scale.setScalar(h / (opt.byLen ? Math.max(sz.x, sz.z) : sz.y));
      const g = new T.Group(); g.add(inner); g.position.set(x, opt.y || 0, z); g.rotation.y = yaw; (opt.parent || scene).add(g);
      m.traverse((o) => { if (o.isMesh && o.userData.hiSrc) dual(o, o.userData.hiSrc); }); if (opt.shadow !== false) shadowify(g); return g;
    }
    function worldModel(name, fn) { loadGLB(WM + name + ".glb").then((src) => { if (torn) return; lowify(src); worldInfo.loaded[name] = 1; fn(src); if (quality !== "low") applyQuality(); }).catch((e) => console.warn("[GTA] model " + name, e)); }
    function signTex(text, bg, fg, w, h) { const c = document.createElement("canvas"); c.width = w || 512; c.height = h || 96; const x = c.getContext("2d"); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.fillStyle = fg; x.font = `bold ${Math.round(c.height * 0.55)}px system-ui`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, c.width / 2, c.height * 0.54); const t = new T.CanvasTexture(c); canvasTex.push(t); return t; }
    function wbox(parent, w, h, d, x, y, z, col, opt) { opt = opt || {}; const lo = new T.MeshLambertMaterial({ color: col, map: opt.map || null }), hi = new T.MeshStandardMaterial({ color: col, map: opt.map || null, roughness: opt.rough != null ? opt.rough : 0.8, metalness: opt.metal || 0 });
      const m = new T.Mesh(opt.geo || new T.BoxGeometry(w, h, d), lo); m.position.set(x, y, z); parent.add(m); dual(m, hi); return m; }
    function wground(x, z, w, d, col) { const m = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshLambertMaterial({ color: col })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); scene.add(m); dual(m, new T.MeshStandardMaterial({ color: col, roughness: 1 })); m.receiveShadow = true; return m; }
    const wsolid = (x, z, hw, hd, h) => buildings.push({ x, z, hw, hd, h: h || 6 });
    const PARK = [44, -44], WHEEL = [88, -88], BANK = [-88, 88], STATIONS = [{ x: 88, z: 128, name: "NORTH STATION" }, { x: -88, z: -128, name: "SOUTH STATION" }];
    const world = { ferris: null, bankRoof: null, metroCars: [], halls: [] };
    function buildWorld() {
      // ---- Harbor Park: grass, paths, a fountain, benches and maple trees
      { const [px, pz] = PARK; wground(px, pz, 32, 32, 0x4d7c2f); wground(px, pz, 32, 3.2, 0xd6cfc4).position.y = 0.04; wground(px, pz, 3.2, 32, 0xd6cfc4).position.y = 0.045;
        const g = new T.Group(); g.position.set(px, 0, pz); scene.add(g);
        wbox(g, 1, 1, 1, 0, 0.5, 0, 0xcbd5e1, { geo: new T.CylinderGeometry(3.4, 3.6, 1, 28) }); wbox(g, 1, 1, 1, 0, 1.6, 0, 0xcbd5e1, { geo: new T.CylinderGeometry(0.5, 0.7, 2.2, 12) });
        { const w = new T.Mesh(new T.CircleGeometry(3.1, 28), glowMat(0x38bdf8, 0.9, { transparent: true, opacity: 0.9 })); w.rotation.x = -Math.PI / 2; w.position.y = 1.02; g.add(w); world.fountain = w; }
        wsolid(px, pz, 3.4, 3.4, 2);
        [[-9, -4, 0], [9, 4, Math.PI], [-4, 9, Math.PI / 2], [4, -9, -Math.PI / 2]].forEach(([bx, bz, r]) => { const b = new T.Group(); b.position.set(bx, 0, bz); b.rotation.y = r; g.add(b);
          wbox(b, 3.4, 0.2, 1, 0, 1, 0, 0x92400e); wbox(b, 3.4, 0.9, 0.16, 0, 1.6, -0.45, 0x92400e); [-1.4, 1.4].forEach((lx) => wbox(b, 0.18, 1, 0.9, lx, 0.5, 0, 0x1f2937)); });
        const sign = new T.Mesh(new T.PlaneGeometry(6, 1.1), glowMat(0xffffff, 1, { map: signTex("HARBOR PARK", "#14532d", "#fef08a") })); sign.position.set(0, 3.2, -15.2); sign.rotation.y = Math.PI; g.add(sign); wbox(g, 6.4, 1.4, 0.2, 0, 3.2, -15.05, 0x1f2937); [-2.8, 2.8].forEach((sx) => wbox(g, 0.2, 2.6, 0.2, sx, 1.3, -15, 0x1f2937));
        shadowify(g);
        const spots = [[-10, -10], [10, -10], [-10, 10], [10, 10], [-12, 1], [12, -1]];
        spots.forEach(([tx, tz]) => wsolid(px + tx, pz + tz, 0.8, 0.8, 10));
        worldModel("maple", (src) => spots.forEach(([tx, tz], i) => placeModel(src, px + tx, pz + tz, i * 1.3, 15 + (i % 3) * 1.5)));
      }
      // ---- palm trees along the sidewalks (one model, drawn many times at once)
      worldModel("palm", (src) => {
        const spots = []; bldPlan.forEach((p, i) => { if (p.shop) return; const sx = i % 2 ? 1 : -1, sz = i % 3 ? 1 : -1, x = p.cx + sx * (p.hw + 2.1), z = p.cz + sz * (p.hd + 2.1);
          if (props.some((q) => Math.hypot(q.x - x, q.z - z) < 4.5)) return; spots.push([x, z, i * 2.3]); });
        if (!spots.length) return; src.updateMatrixWorld(true);
        const box = new T.Box3().setFromObject(src), sz = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3()), k = 13 / sz.y;
        const base = new T.Matrix4().makeScale(k, k, k).multiply(new T.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
        src.traverse((o) => { if (!o.isMesh) return; const im = new T.InstancedMesh(o.geometry, o.material, spots.length);
          spots.forEach(([x, z, r], i) => { const m = new T.Matrix4().makeTranslation(x, 0.6, z).multiply(new T.Matrix4().makeRotationY(r)).multiply(base).multiply(o.matrixWorld); im.setMatrixAt(i, m); });
          im.instanceMatrix.needsUpdate = true; im.castShadow = true; im.receiveShadow = false; im.computeBoundingSphere(); scene.add(im); if (o.userData.hiSrc) dual(im, o.userData.hiSrc); });
        spots.forEach(([x, z]) => wsolid(x, z, 0.6, 0.6, 12)); worldInfo.palms = spots.length;
      });
      // ---- the Harbor Wheel (a Ferris wheel) with a ticket booth
      { const [wx, wz] = WHEEL; wground(wx, wz, 32, 32, 0xd6c7a1); wsolid(wx, wz, 12, 3.2, 30);
        const g = new T.Group(); g.position.set(wx, 0, wz); scene.add(g);
        wbox(g, 3, 3.2, 2.4, 6, 1.6, -9, 0xdc2626); wbox(g, 3.4, 0.3, 2.8, 6, 3.35, -9, 0xffffff);
        const sign = new T.Mesh(new T.PlaneGeometry(3, 0.7), glowMat(0xffffff, 1.2, { map: signTex("TICKETS", "#7f1d1d", "#fde68a", 256, 64) })); sign.position.set(6, 2.6, -10.22); sign.rotation.y = Math.PI; g.add(sign);
        shadowify(g); wsolid(wx + 6, wz - 9, 1.6, 1.3, 4);
        props.push({ kind: "ferris", x: wx + 6, z: wz - 9, yaw: Math.PI });
        worldModel("ferris", (src) => { world.ferris = placeModel(src, wx, wz, 0, 34); });
      }
      // ---- Coastline Bank with a real vault in the back
      { const [bx, bz] = BANK, W = 26, D = 20, H = 12, g = new T.Group(); g.position.set(bx, 0, bz); scene.add(g);
        wground(bx, bz, W, D, 0xe7e5e4).position.y = 0.05; const C = 0xe9dcc3;
        wbox(g, W, H, 0.6, 0, H / 2, D / 2, C); wbox(g, 0.6, H, D, -W / 2, H / 2, 0, C); wbox(g, 0.6, H, D, W / 2, H / 2, 0, C);
        wbox(g, 8, H, 0.6, -9, H / 2, -D / 2, C); wbox(g, 8, H, 0.6, 9, H / 2, -D / 2, C); wbox(g, 10, 3.5, 0.6, 0, H - 1.75, -D / 2, C);
        [-4, 4].forEach((cx) => wbox(g, 1, 1, 1, cx, H / 2, -D / 2 - 1.6, 0xf5f5f4, { geo: new T.CylinderGeometry(0.7, 0.8, H, 14) }));
        const roof = wbox(g, W + 1.6, 0.8, D + 4.4, 0, H + 0.4, -1.4, 0xa8a29e); world.bankRoof = roof;
        const sign = new T.Mesh(new T.PlaneGeometry(10, 1.6), glowMat(0xffffff, 1.2, { map: signTex("COASTLINE BANK", "#0f172a", "#fbbf24") })); sign.position.set(0, H - 1.6, -D / 2 - 0.32); sign.rotation.y = Math.PI; g.add(sign);
        wbox(g, 1.4, 1.1, 9, -10.4, 0.55, -2, 0x78350f, { rough: 0.5 }); wbox(g, W - 0.4, 1.4, 0.2, 0, 0.7, D / 2 - 0.45, 0x57534e); wbox(g, W + 0.2, 0.8, D + 0.2, 0, H - 0.4, 0, 0xb8a98f);   // teller counter, trim
        shadowify(g);
        wsolid(bx, bz + D / 2, W / 2, 0.8, H); wsolid(bx - W / 2, bz, 0.8, D / 2, H); wsolid(bx + W / 2, bz, 0.8, D / 2, H); wsolid(bx - 9, bz - D / 2, 4.3, 0.8, H); wsolid(bx + 9, bz - D / 2, 4.3, 0.8, H); wsolid(bx - 10.4, bz - 2, 1.1, 4.8, 2);
        world.bankRect = { x: bx, z: bz, hw: W / 2, hd: D / 2 };
        props.push({ kind: "vault", x: bx, z: bz + 4.5, yaw: Math.PI });
        worldModel("vault", (src) => placeModel(src, bx, bz + 4.4, Math.PI, 8.5));
      }
      // ---- Metro: two stations; ride between them
      STATIONS.forEach((st, i) => { const g = new T.Group(); g.position.set(st.x, 0, st.z); g.rotation.y = i ? Math.PI : 0; scene.add(g);
        wbox(g, 34, 0.5, 7, 0, 0.25, 0, 0x9ca3af); wbox(g, 34, 0.1, 0.5, 0, 0.52, 3.3, 0xfacc15);
        wbox(g, 34, 0.3, 9, 0, 6.5, 1, 0x334155); [-14, -5, 5, 14].forEach((cx) => wbox(g, 0.4, 6.4, 0.4, cx, 3.2, -2.6, 0x475569));
        [5.4, 7.6].forEach((rz) => wbox(g, 40, 0.25, 0.3, 0, 0.12, rz, 0x6b7280, { metal: 0.6 }));
        const sign = new T.Mesh(new T.PlaneGeometry(9, 1.3), glowMat(0xffffff, 1.2, { map: signTex("METRO \u00b7 " + st.name, "#1e3a8a", "#ffffff") })); sign.position.set(0, 5.4, -3.6); sign.rotation.y = Math.PI; g.add(sign);
        shadowify(g); const fz = i ? -1 : 1; wsolid(st.x, st.z + fz * 6.5, 18, 1.6, 6);
        props.push({ kind: "metro", x: st.x, z: st.z, yaw: 0, st: i });
      });
      worldModel("subway", (src) => STATIONS.forEach((st, i) => { world.metroCars[i] = placeModel(src, st.x, st.z + (i ? -6.5 : 6.5), Math.PI / 2, 28, { byLen: true, y: 0.1 }); }));
      // ---- home: drink fridge, projector, to-do clipboard, and Sam
      worldModel("fridge", (src) => placeModel(src, HOME.x - 0.5, HOME.z + 6.9, Math.PI, 4.4, { yaw0: -Math.PI / 2 }));
      worldModel("projector", (src) => { world.proj = placeModel(src, HOME.x - 5.5, HOME.z + 1.3, Math.PI, 0.5, { y: 0.9 }); });
      worldModel("clipboard", (src) => { const m = placeModel(src, HOME.x + 2, HOME.z + 6.5, Math.PI + 0.2, 0.06, { y: 2.22 }); m.scale.setScalar(1); m.children[0].scale.multiplyScalar(1); });
      makeKid(); makeMate(); makeDogs(); buildLibrary(); buildHomeExtras(); buildConsole(); buildGolf(); buildStadium(); buildAirBase(); placeJunk(); buildBeach(); buildLamps(); buildVents(); buildClub(); buildBowling(); buildRace(); buildHoops(); buildHeadlights(); buildGas(); placeGold();
    }
    // ---- Sam, your kid: hangs out at home, or tags along with you
    const kid = { g: null, follow: false, x: HOME.x - 4, z: HOME.z - 1.5, yaw: 0, phase: 0, wT: 0, tx: 0, tz: 0, hi5: 0, rode: false, prop: null, sit: false };
    function makeKid() {
      const g = makePed(0x06b6d4, CONTACT.Sam.look); g.scale.setScalar(0.6);
      const pack = new T.Mesh(new T.BoxGeometry(0.8, 0.9, 0.35), new T.MeshLambertMaterial({ color: 0xf59e0b })); pack.position.set(0, 2.5, -0.45); g.add(pack);
      scene.add(g); shadowify(g, true, false); kid.g = g; kid.prop = { kind: "kid", x: kid.x, z: kid.z, yaw: 0 }; props.push(kid.prop);
    }
    function kidHome() { kid.follow = false; kid.rode = false; kid.x = HOME.x - 4; kid.z = HOME.z - 1.5; kid.wT = 0; }
    const KID_JOKES = ["Why did the car get a flat tire? Because there was a fork in the road!", "What do you call a sleeping dinosaur? A dino-snore!", "Why can't a bicycle stand up by itself? It's two tired!",
      "What do you call a fish with no eyes? A fsh!", "Why did the cookie go to the doctor? It felt crummy!", "What has four wheels and flies? A garbage truck!", "Why did the math book look sad? It had too many problems!",
      "What do you call a bear with no teeth? A gummy bear!", "Why do seagulls fly over the sea? Because if they flew over the bay, they'd be bagels!", "How does the ocean say hi? It waves!"];
    function kidSay(text) { toast("messages", "Sam", text); speak(text, "Sam"); }
    function kidDo(a) {
      closeShop();
      if (a === "hi5") { kid.hi5 = 1.1; kid.yaw = Math.atan2(player.pos.x - kid.x, player.pos.z - kid.z); player.yaw = Math.atan2(kid.x - player.pos.x, kid.z - player.pos.z); oneShot("wave");
        setTimeout(() => { tone([1400, 900], 0.05, 0.08); flash("HIGH FIVE! \u270B"); }, 450); pdone("hi5"); speak("Up top!", "Sam"); }
      else if (a === "follow") { if (kid.follow) { kidHome(); kidSay("Okay, see you at home! Bring snacks."); } else { kid.follow = true; kidSay("Yes! Road trip! I call shotgun!"); } }
      else if (a === "joke") { kidSay(KID_JOKES[Math.floor(Math.random() * KID_JOKES.length)]); }
      else if (a === "movie") { if (Math.hypot(player.pos.x - HOME.x, player.pos.z - HOME.z) > 25) { kidSay("The projector's at home, silly!"); return; } movieNight(); }
      else if (a === "cash") { if (ps.cash < 20) { kidSay("You don't have $20... it's okay, I'll share my gum."); return; } setCash(ps.cash - 20, "Gave Sam snack money"); kidSay("Thanks!! Nachos for everyone!"); tone([988, 1319], 0.06, 0.05); }
    }
    function updateKid(dt) {
      if (!kid.g) return; const g = kid.g, inScene = cine.active && cine.mode === "scene" && cine.scene && cine.scene.id === "sam";
      if (cine.active && cine.mode === "movie") { g.visible = true; g.position.set(kid.x, 1.05, kid.z); g.rotation.y = kid.yaw; const u = g.userData; u.legL.rotation.x = u.legR.rotation.x = -1.4; u.armL.rotation.x = u.armR.rotation.x = Math.sin(cine.t * 3) * 0.1 - 0.3; return; }
      let spd = 0;
      if (kid.follow) {
        if (inCar || inPlane) { g.visible = false; kid.rode = true; kid.prop.x = kid.prop.z = 9999; if (inCar && Math.abs(inCar.speed) > 8) pdone("ride"); return; }
        if (kid.rode || Math.hypot(player.pos.x - kid.x, player.pos.z - kid.z) > 40) { kid.rode = false; for (const da of [Math.PI, 2.4, -2.4, 1.6, -1.6, 0]) { const x = player.pos.x + Math.sin(player.yaw + da) * 2.6, z = player.pos.z + Math.cos(player.yaw + da) * 2.6; if (!nearestBlocked(x, z)) { kid.x = x; kid.z = z; break; } } }
        const d = Math.hypot(player.pos.x - kid.x, player.pos.z - kid.z), a = Math.atan2(player.pos.x - kid.x, player.pos.z - kid.z); kid.yaw = a;
        if (d > 3.4 && !cine.active) { spd = Math.min(13, d * 2.4); const nx = kid.x + Math.sin(a) * spd * dt, nz = kid.z + Math.cos(a) * spd * dt;
          if (!nearestBlocked(nx, nz)) { kid.x = nx; kid.z = nz; } else if (!nearestBlocked(nx, kid.z)) kid.x = nx; else if (!nearestBlocked(kid.x, nz)) kid.z = nz; else if (d > 12) kid.rode = true; }
      } else if (!cine.active) {
        kid.wT -= dt; if (kid.wT <= 0) { kid.wT = 3 + Math.random() * 5; kid.tx = HOME.x - 4.5 + (Math.random() * 2 - 1) * 3.2; kid.tz = HOME.z - 1.5 + (Math.random() * 2 - 1) * 1.8; }
        const d = Math.hypot(kid.tx - kid.x, kid.tz - kid.z); if (d > 0.4 && kid.hi5 <= 0) { spd = 2.6; const a = Math.atan2(kid.tx - kid.x, kid.tz - kid.z); kid.x += Math.sin(a) * spd * dt; kid.z += Math.cos(a) * spd * dt; kid.yaw = a; }
      }
      g.visible = !inScene; g.position.set(kid.x, 0, kid.z); g.rotation.y = kid.yaw; kid.prop.x = kid.x; kid.prop.z = kid.z;
      kid.phase += dt * spd * 2.2; const sw = spd ? Math.sin(kid.phase) * 0.6 : 0, u = g.userData;
      u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw;
      if (kid.hi5 > 0) { kid.hi5 -= dt; u.armR.rotation.x = -2.9; u.armR.rotation.z = 0; g.position.y = Math.max(0, Math.sin((1.1 - kid.hi5) * 9) * 0.5); } else u.armR.rotation.x = sw;
    }
    // ---- movie night on the projector (the TV wall becomes the screen)
    let movie = null;
    function movieNight() {
      if (cine.active || inCar || inPlane) return; if (phoneOpen) togglePhone(false);
      const c = document.createElement("canvas"); c.width = 512; c.height = 288; const tex = new T.CanvasTexture(c); canvasTex.push(tex);
      movie = { c, x: c.getContext("2d"), tex, old: home.tv && home.tv.material.map, beam: null, said: 0 };
      if (home.tv) { home.tv.material.map = tex; home.tv.material.needsUpdate = true; }
      { const len = 7.6, beam = new T.Mesh(new T.ConeGeometry(2.4, len, 4, 1, true), new T.MeshBasicMaterial({ color: 0xfff7d6, transparent: true, opacity: 0.12, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
        beam.rotation.x = -Math.PI / 2; beam.rotation.y = Math.PI / 4; beam.position.set(HOME.x - 5.5, 2.4, HOME.z + 1.3 - len / 2 - 0.3); scene.add(beam); movie.beam = beam; }
      kid.x = HOME.x - 6.6; kid.z = HOME.z + 4.4; kid.yaw = Math.PI; player.pos.set(HOME.x - 2.6, 0, HOME.z + 2.8); player.yaw = Math.PI;
      startCine("movie", 13); titleEl.textContent = "MOVIE NIGHT"; subEl.textContent = "WITH SAM"; setTimeout(() => { if (cine.active && cine.mode === "movie") { titleEl.textContent = ""; subEl.textContent = ""; } }, 2400);
      sceneCut(true); tone([523, 659, 784], 0.12, 0.04);
    }
    function drawMovie(t) {
      const { x, c } = movie, W = c.width, H = c.height, k = t / 13;
      const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, k < 0.6 ? "#38bdf8" : "#f97316"); sky.addColorStop(1, k < 0.6 ? "#bae6fd" : "#7c3aed"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
      x.fillStyle = "#fde047"; x.beginPath(); x.arc(W * 0.8, H * (0.2 + k * 0.5), 26, 0, 7); x.fill();
      for (let i = 0; i < 4; i++) { const hx = ((i * 160 - t * 40) % (W + 200) + W + 200) % (W + 200) - 100; x.fillStyle = "#15803d"; x.beginPath(); x.moveTo(hx - 120, H * 0.75); x.quadraticCurveTo(hx, H * 0.35, hx + 120, H * 0.75); x.fill(); }
      x.fillStyle = "#334155"; x.fillRect(0, H * 0.75, W, H * 0.25); x.fillStyle = "#fde047"; for (let i = 0; i < 8; i++) x.fillRect(((i * 80 - t * 160) % W + W) % W, H * 0.86, 40, 5);
      const cx = W * 0.4 + Math.sin(t * 1.3) * 30, cy = H * 0.74 + Math.abs(Math.sin(t * 8)) * -3;
      x.fillStyle = "#dc2626"; x.fillRect(cx - 50, cy - 26, 100, 22); x.fillRect(cx - 28, cy - 42, 54, 18); x.fillStyle = "#93c5fd"; x.fillRect(cx - 22, cy - 38, 18, 12); x.fillRect(cx + 2, cy - 38, 18, 12);
      x.fillStyle = "#111827"; [cx - 30, cx + 30].forEach((wx) => { x.beginPath(); x.arc(wx, cy - 2, 11, 0, 7); x.fill(); });
      x.fillStyle = "#fff"; x.textAlign = "center"; x.font = "bold 34px system-ui";
      if (t < 3) { x.globalAlpha = Math.min(1, (3 - t)); x.fillText("THE GREAT ROAD TRIP", W / 2, H * 0.3); x.globalAlpha = 1; }
      if (t > 10.5) { x.fillStyle = "rgba(0,0,0," + Math.min(1, (t - 10.5)) * 0.8 + ")"; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; x.fillText("THE END", W / 2, H / 2); }
      movie.tex.needsUpdate = true;
    }
    function updateMovie() {
      if (!movie) return; const t = cine.t; drawMovie(t);
      const k = ease(clamp(t / 13, 0, 1)); camera.position.set(HOME.x - 3.4 - k * 2, 5.6 - k * 0.6, HOME.z + 9.5 - k * 1.5); camera.lookAt(HOME.x - 5.5, 2.6, HOME.z - 6.4);
      if (t > 5 && movie.said === 0) { movie.said = 1; speak("Ha ha ha! This is the best movie ever!", "Sam"); lineEl.innerHTML = `<b style="color:${WHO.Sam}">Sam</b> Ha ha! This is the best movie ever!`; lineEl.classList.add("on"); }
      if (t > 9 && movie.said === 1) { movie.said = 2; lineEl.innerHTML = `<b style="color:${WHO.You}">You</b> Popcorn's on me next time.`; speak("Popcorn's on me next time.", "You"); }
    }
    function endMovie() {
      if (!movie) return; if (home.tv) { home.tv.material.map = movie.old; home.tv.material.needsUpdate = true; } if (movie.beam) scene.remove(movie.beam); movie = null;
      lineEl.innerHTML = ""; lineEl.classList.remove("on"); sceneCut(false); kid.x = HOME.x - 3.6; kid.z = HOME.z + 2.2; kid.wT = 0;
      setHealth(100); pdone("movie"); flash("MOVIE NIGHT \u2764 Full health");
    }
    // ---- Ferris wheel ride: the camera goes round the wheel and looks out over the city
    let ferrisT0 = null;
    function ferrisRide() {
      if (cine.active) return; if (ps.cash < 10) { flash("A ticket is $10"); return; } setCash(ps.cash - 10, "Harbor Wheel ticket"); pdone("ferris");
      ferrisT0 = { x: player.pos.x, z: player.pos.z }; startCine("ferris", 14); titleEl.textContent = "HARBOR WHEEL"; subEl.textContent = "ENJOY THE VIEW";
      setTimeout(() => { if (cine.active && cine.mode === "ferris") { titleEl.textContent = ""; subEl.textContent = ""; } }, 2600); tone([659, 784, 988], 0.1, 0.04);
    }
    function updateFerris() {
      const [wx, wz] = WHEEL, t = cine.t, a = -Math.PI / 2 + ease(clamp(t / 14, 0, 1)) * Math.PI * 2, R = 14.5, hy = 18;
      const px = wx + Math.cos(a) * R, py = hy + Math.sin(a) * R; camera.position.set(px, py + 1.5, wz - 2.2);
      const look = Math.atan2(-wx, -wz) + Math.sin(t * 0.4) * 0.7; camera.lookAt(px + Math.sin(look) * 60, py - 10, wz - 2.2 + Math.cos(look) * 60);
    }
    function endFerris() { if (ferrisT0) { player.pos.set(ferrisT0.x, 0, ferrisT0.z); ferrisT0 = null; } flash("What a view! \u{1F3A1}"); }
    // ---- Metro: pay, hop on, and come out at the other station
    let metro = null; const fadeEl = document.createElement("div"); fadeEl.className = "gta-fade"; host.appendChild(fadeEl);
    function metroRide(p) {
      if (!p || cine.active || inCar || inPlane) return; if (ps.cash < 5) { flash("The Metro costs $5"); return; } setCash(ps.cash - 5, "Metro fare"); pdone("metro");
      const from = STATIONS[p.st], to = STATIONS[1 - p.st]; metro = { from, to, i: p.st, moved: false };
      startCine("metro", 6.5); titleEl.textContent = "METRO"; subEl.textContent = "NEXT STOP: " + to.name; tone([784, 659], 0.25, 0.05);
    }
    function updateMetro(dt) {
      if (!metro) return; const t = cine.t, st = metro.moved ? metro.to : metro.from, j = metro.moved ? 1 - metro.i : metro.i, fz = j ? -1 : 1, car = world.metroCars[j];
      fadeEl.classList.toggle("on", t > 2 && t < 3.6);
      if (t > 2.6 && !metro.moved) { metro.moved = true; player.pos.set(metro.to.x + 3, 0, metro.to.z); player.yaw = 0; if (kid.follow) { kid.x = metro.to.x + 1; kid.z = metro.to.z - 1; } }
      const slide = metro.moved ? Math.max(0, 3.8 - t) * 9 : Math.max(0, t - 0.6) * Math.max(0, t - 0.6) * 4;
      if (car) car.position.x = st.x + (metro.moved ? -slide : slide) * (j ? -1 : 1);
      camera.position.set(st.x - 16 * (j ? -1 : 1), 5.5, st.z - fz * 9); camera.lookAt(st.x, 2.5, st.z + fz * 5);
      if (metro.moved) { titleEl.textContent = metro.to.name; subEl.textContent = "WELCOME"; }
    }
    function endMetro() { fadeEl.classList.remove("on"); if (metro) { STATIONS.forEach((st, j) => { const c = world.metroCars[j]; if (c) c.position.x = st.x; }); if (!metro.moved) { player.pos.set(metro.to.x + 3, 0, metro.to.z); } } metro = null; }

    // ==================== books: the Harbor County Library (100 books) and the shelf at home (5 books) ====================
    const ALLBOOKS = (window.GTA_BOOKS || []).concat(window.GTA_BOOKS_MORE || []);
    const HOMEBOOKS = ALLBOOKS.slice(0, 4).concat(ALLBOOKS.slice(4, 5));
    const ENDS = { best: "\u2B50 BEST ENDING", good: "\u{1F44D} GOOD ENDING", funny: "\u{1F602} FUNNY ENDING", bad: "\u{1F480} BAD ENDING" };
    const bookUI = { open: false, src: "library", view: "grid", book: null, page: null, hist: [], genre: "All", q: "" };
    const bookEl = document.createElement("div"); bookEl.className = "gta-book"; bookEl.hidden = true; host.appendChild(bookEl);
    bookEl.addEventListener("keydown", (e) => { if (e.target && e.target.classList && e.target.classList.contains("gb-q") && e.key !== "Escape") return; bookKey(e.key); e.preventDefault(); e.stopPropagation(); });
    const coverCache = {};
    function coverURL(b) {
      if (coverCache[b.id]) return coverCache[b.id];
      const c = document.createElement("canvas"); c.width = 240; c.height = 360; const x = c.getContext("2d"), W = 240, H = 360; let seed = hashStr(b.id); const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0) % 10000) / 10000;
      const g = x.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, b.color || "#1e3a8a"); g.addColorStop(1, shade(b.color || "#1e3a8a", -0.45)); x.fillStyle = g; x.fillRect(0, 0, W, H);
      x.save(); x.globalAlpha = 0.35; x.strokeStyle = x.fillStyle = b.color2 || "#fbbf24"; x.lineWidth = 3;
      const m = b.motif || "dots";
      if (m === "waves") for (let y = 130; y < H; y += 22) { x.beginPath(); for (let i = 0; i <= W; i += 8) x.lineTo(i, y + Math.sin(i / 22 + y) * 7); x.stroke(); }
      else if (m === "stars") for (let i = 0; i < 40; i++) { const sx = rnd() * W, sy = rnd() * H, r = 1 + rnd() * 3; x.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, rr = k % 2 ? r : r * 2.4; x.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); } x.fill(); }
      else if (m === "grid") { for (let i = 0; i < W; i += 24) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (let i = 0; i < H; i += 24) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); } }
      else if (m === "rays") { for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; x.beginPath(); x.moveTo(W / 2, H * 0.58); x.lineTo(W / 2 + Math.cos(a) * 400, H * 0.58 + Math.sin(a) * 400); x.lineWidth = 9; x.stroke(); } }
      else if (m === "stripes") { x.lineWidth = 14; for (let i = -H; i < W + H; i += 34) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + H, H); x.stroke(); } }
      else for (let i = 12; i < W; i += 26) for (let j = 12; j < H; j += 26) { x.beginPath(); x.arc(i, j, 4, 0, 7); x.fill(); }
      x.restore();
      x.fillStyle = "rgba(0,0,0,.28)"; x.fillRect(0, 0, 10, H); x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(10, 0, 2, H);
      x.beginPath(); x.arc(W / 2, H * 0.58, 62, 0, 7); x.fillStyle = "rgba(255,255,255,.16)"; x.fill();
      x.font = "84px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(b.emoji || "\u{1F4D6}", W / 2, H * 0.59);
      x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, 18, W, 92);
      x.fillStyle = "#fff"; x.font = "800 23px Georgia, serif"; const lines = wrapText(x, b.title.toUpperCase(), W - 34).slice(0, 3); lines.forEach((l, i) => x.fillText(l, W / 2 + 4, 64 - (lines.length - 1) * 13 + i * 26));
      x.fillStyle = b.color2 || "#fbbf24"; x.font = "600 14px system-ui"; x.fillText(b.author || "", W / 2 + 4, H - 26);
      return (coverCache[b.id] = c.toDataURL("image/jpeg", 0.82));
    }
    function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + k)))); return "rgb(" + f(n >> 16) + "," + f((n >> 8) & 255) + "," + f(n & 255) + ")"; }
    function wrapText(x, t, w) { const out = []; let line = ""; t.split(" ").forEach((wd) => { const tst = line ? line + " " + wd : wd; if (x.measureText(tst).width > w && line) { out.push(line); line = wd; } else line = tst; }); if (line) out.push(line); return out; }
    function bookState(b) { const st = pset.books || (pset.books = {}); return st[b.id] || (st[b.id] = { p: null, h: [], ends: {} }); }
    function openBooks(src) { if (phoneOpen) togglePhone(false); bookUI.open = true; bookUI.src = src; bookUI.view = "grid"; bookEl.hidden = false; host.classList.add("shop-open"); keys.w = keys.a = keys.s = keys.d = false; renderBooks(); tone([520, 780], 0.05, 0.03); }
    function closeBooks() { bookUI.open = false; bookEl.hidden = true; host.classList.remove("shop-open"); hush(); last = 0; try { dom.focus({ preventScroll: true }); } catch (_) {} }
    function bookBack() { hush(); if (bookUI.view === "read") { bookUI.view = "book"; renderBooks(); } else if (bookUI.view === "book") { bookUI.view = "grid"; renderBooks(); } else closeBooks(); }
    function bookKey(k) {
      if (k === "Escape" || k === "Backspace") return bookBack(); if (k === "e" && bookUI.view === "grid") return closeBooks();
      if (bookUI.view === "read") { const pg = bookUI.book.pages[bookUI.page]; if ((k === "ArrowRight" || k === "Enter" || k === " ") && pg.next) turnPage(pg.next); else if (/^[1-4]$/.test(k) && pg.choices && pg.choices[+k - 1]) turnPage(pg.choices[+k - 1][1]); else if (k === "ArrowLeft") pageBack(); }
    }
    function startBook(b, fresh) { const st = bookState(b); if (fresh || !st.p || !b.pages[st.p]) { st.p = b.start; st.h = []; } bookUI.book = b; bookUI.page = st.p; bookUI.view = "read"; saveP(); renderBooks(); }
    function turnPage(id) { const b = bookUI.book, st = bookState(b); if (!b.pages[id]) return; st.h.push(bookUI.page); st.p = id; bookUI.page = id; hush(); tone([1500], 0.02, 0.02);
      const pg = b.pages[id]; if (pg.end) { st.ends[pg.end] = 1; pdone("book"); } saveP(); renderBooks(); }
    function pageBack() { const st = bookState(bookUI.book); if (!st.h.length) return; bookUI.page = st.p = st.h.pop(); hush(); saveP(); renderBooks(); }
    function renderBooks() {
      const list = bookUI.src === "shelf" ? HOMEBOOKS : ALLBOOKS, src = bookUI.src === "shelf" ? "Your bookshelf" : "Harbor County Library";
      const top = (title, sub) => `<div class="gb-top"><button class="gb-back" data-b="back" aria-label="Back">\u2039</button><div><b>${escP(title)}</b><small>${escP(sub)}</small></div><button class="gb-x" data-b="close" aria-label="Close">\u2715</button></div>`;
      let html = "";
      if (bookUI.view === "grid") {
        const genres = ["All"].concat([...new Set(list.map((b) => b.genre || "Big reads"))]);
        const q = bookUI.q.toLowerCase(), shown = list.filter((b) => (bookUI.genre === "All" || (b.genre || "Big reads") === bookUI.genre) && (!q || (b.title + " " + b.author).toLowerCase().includes(q)));
        html = top(src, list.length + " books \u00b7 free to read") +
          (list.length > 8 ? `<div class="gb-tools"><input class="gb-q" type="search" placeholder="Search books" value="${escP(bookUI.q)}"><div class="gb-chips">${genres.map((g) => `<button class="gb-chip ${g === bookUI.genre ? "on" : ""}" data-g="${escP(g)}">${escP(g)}</button>`).join("")}</div></div>` : "") +
          `<div class="gb-grid">${shown.map((b) => { const st = (pset.books || {})[b.id], n = Object.keys(b.pages).length, done = st && Object.keys(st.ends || {}).length; return `<button class="gb-cv" data-id="${escP(b.id)}"><img alt="" src="${coverURL(b)}"><span>${escP(b.title)}</span><small>${n} pages${done ? " \u00b7 \u2714 read" : st && st.p ? " \u00b7 reading" : ""}</small></button>`; }).join("") || `<p class="gb-none">No books match.</p>`}</div>`;
      } else if (bookUI.view === "book") {
        const b = bookUI.book, st = bookState(b), n = Object.keys(b.pages).length, ends = Object.keys(st.ends || {}), all = [...new Set(Object.values(b.pages).filter((p) => p.end).map((p) => p.end))];
        html = top(b.title, b.author) + `<div class="gb-detail"><img alt="" src="${coverURL(b)}"><div><h3>${escP(b.title)}</h3><p class="gb-by">by ${escP(b.author)}${b.genre ? " \u00b7 " + escP(b.genre) : ""} \u00b7 ${n} pages</p><p>${escP(b.blurb || "")}</p>
          <p class="gb-ends">Endings found: ${ends.length} of ${all.length} ${ends.map((e) => `<i>${ENDS[e] || e}</i>`).join(" ")}</p>
          <div class="gb-acts">${st.p && st.p !== b.start && !(b.pages[st.p] || {}).end ? `<button class="gb-go" data-b="cont">Keep reading</button><button class="gb-go alt" data-b="fresh">Start over</button>` : `<button class="gb-go" data-b="fresh">Read it</button>`}</div></div></div>`;
      } else {
        const b = bookUI.book, pg = b.pages[bookUI.page], st = bookState(b), num = st.h.length + 1;
        html = top(b.title, "Page " + num) + `<div class="gb-page">${String(pg.text).split("\n\n").map((t) => `<p>${escP(t)}</p>`).join("")}</div><div class="gb-nav">` +
          (pg.end ? `<div class="gb-end ${escP(pg.end)}">${ENDS[pg.end] || "THE END"}</div><button class="gb-go" data-b="fresh">Read again (try another path)</button><button class="gb-go alt" data-b="shelf">Pick another book</button>`
            : pg.choices ? `<div class="gb-ch">What do you do?</div>` + pg.choices.map((c, i) => `<button class="gb-choice" data-to="${escP(c[1])}"><kbd>${i + 1}</kbd>${escP(c[0])}</button>`).join("")
            : `<button class="gb-go" data-to="${escP(pg.next)}">Next page \u203A</button>`) +
          `<div class="gb-row">${st.h.length ? `<button class="gb-mini" data-b="prev">\u2039 Previous page</button>` : "<span></span>"}<button class="gb-mini" data-b="aloud">\u{1F50A} Read it to me</button></div></div>`;
      }
      bookEl.innerHTML = `<div class="gb-card ${bookUI.view}">${html}</div>`;
      bookEl.querySelectorAll("[data-b]").forEach((el) => el.onclick = () => { const a = el.dataset.b;
        if (a === "close") closeBooks(); else if (a === "back") bookBack(); else if (a === "cont") startBook(bookUI.book, false); else if (a === "fresh") startBook(bookUI.book, true);
        else if (a === "shelf") { bookUI.view = "grid"; renderBooks(); } else if (a === "prev") pageBack(); else if (a === "aloud") speak(bookUI.book.pages[bookUI.page].text.replace(/\n+/g, " "), "Narrator"); });
      bookEl.querySelectorAll("[data-to]").forEach((el) => el.onclick = () => turnPage(el.dataset.to));
      bookEl.querySelectorAll("[data-id]").forEach((el) => el.onclick = () => { bookUI.book = ALLBOOKS.find((b) => b.id === el.dataset.id); bookUI.view = "book"; renderBooks(); });
      bookEl.querySelectorAll("[data-g]").forEach((el) => el.onclick = () => { bookUI.genre = el.dataset.g; renderBooks(); });
      const qi = bookEl.querySelector(".gb-q"); if (qi) { qi.oninput = () => { bookUI.q = qi.value; const pos = qi.selectionStart; renderBooks(); const n = bookEl.querySelector(".gb-q"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} }; qi.onkeydown = (e) => e.stopPropagation(); }
      const pgEl = bookEl.querySelector(".gb-page"); if (pgEl) pgEl.scrollTop = 0;
    }
    function buildLibrary() {
      const bx = -132, bz = -88, W = 26, D = 20, H = 11, g = new T.Group(); g.position.set(bx, 0, bz); scene.add(g);
      wground(bx, bz, W, D, 0x9a7b5b).position.y = 0.05; const C = 0xc9b8a0;
      wbox(g, W, H, 0.6, 0, H / 2, D / 2, C); wbox(g, 0.6, H, D, -W / 2, H / 2, 0, C); wbox(g, 0.6, H, D, W / 2, H / 2, 0, C);
      wbox(g, 8, H, 0.6, -9, H / 2, -D / 2, C); wbox(g, 8, H, 0.6, 9, H / 2, -D / 2, C); wbox(g, 10, 3.2, 0.6, 0, H - 1.6, -D / 2, C);
      wbox(g, W + 1.2, 1.2, 1.2, 0, H + 0.2, -D / 2 - 1.6, 0xf5f5f4);
      [-4.5, -1.5, 1.5, 4.5].forEach((cx) => wbox(g, 1, 1, 1, cx, H / 2, -D / 2 - 1.4, 0xf5f5f4, { geo: new T.CylinderGeometry(0.5, 0.6, H, 12) }));
      const roof = wbox(g, W + 1.6, 0.8, D + 3.6, 0, H + 0.4, -1, 0x7c2d12); world.halls.push({ roof, rect: { x: bx, z: bz, hw: W / 2, hd: D / 2 } });
      const sign = new T.Mesh(new T.PlaneGeometry(11, 1.4), glowMat(0xffffff, 1.2, { map: signTex("HARBOR COUNTY LIBRARY", "#14532d", "#fef3c7", 640, 80) })); sign.position.set(0, H - 1.5, -D / 2 - 0.32); sign.rotation.y = Math.PI; g.add(sign);
      // shelves full of books
      const shelfAt = [[-8, 0, 0], [-8, 5, 0], [8, 0, 0], [8, 5, 0], [0, 8.6, 0]], spines = [], cols = [0x1e3a8a, 0x7c3aed, 0x15803d, 0x991b1b, 0xd97706, 0x0e7490, 0xbe185d, 0x374151, 0xca8a04];
      shelfAt.forEach(([sx, sz], i) => { const w = i === 4 ? 14 : 8; wbox(g, w, 5, 1, sx, 2.5, sz, 0x5b3a1e); [0.25, 1.5, 2.75, 4].forEach((y) => wbox(g, w - 0.2, 0.12, 1.1, sx, y, sz, 0x7c4a26));
        [0.3, 1.55, 2.8].forEach((y) => { for (let k = -w / 2 + 0.4; k < w / 2 - 0.3; k += 0.3 + ((k * 7) % 3) * 0.04) for (const side of [-1, 1]) { if (i === 4 && side > 0) continue; spines.push([sx + k, y + 0.5, sz + side * 0.28, 0.5 + ((k * 13) % 4) * 0.12]); } });
        wsolid(bx + sx, bz + sz, w / 2 + 0.2, 0.7, 5); });
      { const im = new T.InstancedMesh(new T.BoxGeometry(0.24, 1, 0.5), new T.MeshLambertMaterial(), spines.length), m = new T.Matrix4(), col = new T.Color();
        spines.forEach(([x, y, z, h], i) => { m.makeScale(1, h * 1.6, 1); m.setPosition(x, 0.31 + y - 0.5 + h * 0.8, z); im.setMatrixAt(i, m); im.setColorAt(i, col.setHex(cols[i % cols.length])); }); g.add(im); }
      wbox(g, 5, 1.2, 1.6, 6.5, 0.6, -5, 0x78350f, { rough: 0.5 }); wbox(g, 5.2, 0.1, 1.8, 6.5, 1.25, -5, 0xd6d3d1); wsolid(bx + 6.5, bz - 5, 2.7, 1, 2);   // front desk
      { const lib = makePed(0x0f766e); lib.position.set(6.5, 0, -3.4); lib.rotation.y = Math.PI; g.add(lib); const bun = new T.Mesh(new T.SphereGeometry(0.3, 10, 8), new T.MeshLambertMaterial({ color: 0x9ca3af })); bun.position.set(0, 4, -0.25); lib.add(bun); }
      shadowify(g);
      wsolid(bx, bz + D / 2, W / 2, 0.8, H); wsolid(bx - W / 2, bz, 0.8, D / 2, H); wsolid(bx + W / 2, bz, 0.8, D / 2, H); wsolid(bx - 9, bz - D / 2, 4.3, 0.8, H); wsolid(bx + 9, bz - D / 2, 4.3, 0.8, H);
      props.push({ kind: "library", x: bx + 6.5, z: bz - 5, yaw: Math.PI });
    }

    // ==================== GAS & GO: pumps that burn and blow up, and FIX & FRESH auto body (repair, then paint) ====================
    const GAS = [-132, 132], gas = { pumps: [], bay: { x: -123, z: 141, hw: 4.2, hd: 4.5 }, inBay: false };
    const PAINTS = [["Cherry", "#dc2626"], ["Ocean", "#2563eb"], ["Lime", "#65a30d"], ["Sunset", "#f97316"], ["Grape", "#7c3aed"], ["Snow", "#f8fafc"], ["Midnight", "#0f172a"], ["Gold", "#ca8a04"], ["Pink", "#ec4899"], ["Mint", "#2dd4bf"]];
    function buildGas() {
      const [gx, gz] = GAS; wground(gx, gz, 32, 32, 0x4b5563);
      const g = new T.Group(); g.position.set(gx, 0, gz); scene.add(g);
      // canopy
      wbox(g, 22, 0.8, 11, 0, 7.4, -10, 0xf8fafc); wbox(g, 22.2, 0.6, 11.2, 0, 6.9, -10, 0xdc2626); [[-9, -13.5], [9, -13.5], [-9, -6.5], [9, -6.5]].forEach(([x, z]) => wbox(g, 0.5, 6.8, 0.5, x, 3.4, z, 0xe5e7eb));
      { const sign = new T.Mesh(new T.PlaneGeometry(9, 1.2), glowMat(0xffffff, 1.3, { map: signTex("GAS & GO", "#dc2626", "#ffffff") })); sign.position.set(0, 7.4, -15.56); sign.rotation.y = Math.PI; g.add(sign); }
      // store
      wbox(g, 13, 6, 9, -8, 3, 10, 0xfef3c7); wbox(g, 13.4, 0.6, 9.4, -8, 6.3, 10, 0xdc2626); wbox(g, 8, 3, 0.2, -8, 2.2, 5.45, 0x7dd3fc, { rough: 0.1, metal: 0.3 });
      { const sign = new T.Mesh(new T.PlaneGeometry(7, 1), glowMat(0xffffff, 1.2, { map: signTex("GAS & GO MART", "#991b1b", "#fef3c7") })); sign.position.set(-8, 5.2, 5.38); sign.rotation.y = Math.PI; g.add(sign); }
      wsolid(gx - 8, gz + 10, 6.8, 4.8, 6);
      // auto body garage: drive in and stop
      const bx = gas.bay.x - gx, bz = gas.bay.z - gz;
      wbox(g, 0.5, 7, 10, bx - 4.8, 3.5, bz, 0x9ca3af); wbox(g, 0.5, 7, 10, bx + 4.8, 3.5, bz, 0x9ca3af); wbox(g, 10, 7, 0.5, bx, 3.5, bz + 4.8, 0x9ca3af); wbox(g, 10.4, 0.5, 10.4, bx, 7.2, bz, 0x6b7280);
      { const sign = new T.Mesh(new T.PlaneGeometry(9, 1.3), glowMat(0xffffff, 1.2, { map: signTex("FIX & FRESH", "#1d4ed8", "#fde047") })); sign.position.set(bx, 6.2, bz - 5.3); sign.rotation.y = Math.PI; g.add(sign); }
      { const st = new T.Mesh(new T.PlaneGeometry(8.4, 8.4), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.25 })); st.rotation.x = -Math.PI / 2; st.position.set(bx, 0.07, bz); g.add(st); }
      wsolid(gas.bay.x - 4.8, gas.bay.z, 0.4, 5, 7); wsolid(gas.bay.x + 4.8, gas.bay.z, 0.4, 5, 7); wsolid(gas.bay.x, gas.bay.z + 4.8, 5, 0.4, 7);
      shadowify(g);
      // pumps
      [-6, 0, 6].forEach((px) => { const x = gx + px, z = gz - 10, pg = new T.Group(); pg.position.set(x, 0, z); scene.add(pg);
        wbox(pg, 3.6, 0.4, 2, 0, 0.2, 0, 0xd1d5db); wbox(pg, 1.3, 3.6, 0.9, 0, 2.2, 0, 0xdc2626); wbox(pg, 1, 0.9, 0.05, 0, 3, 0.47, 0x111827); wbox(pg, 1, 0.9, 0.05, 0, 3, -0.47, 0x111827);
        { const d = new T.Mesh(new T.PlaneGeometry(0.8, 0.35), glowMat(0x22c55e, 1.5)); d.position.set(0, 3.1, 0.5); pg.add(d); } wbox(pg, 0.12, 1.6, 0.12, 0.75, 2, 0, 0x111827);
        shadowify(pg); const b = { x, z, hw: 0.9, hd: 0.7, h: 4 }; buildings.push(b);
        const fire = new T.Group(); fire.visible = false; pg.add(fire);
        for (let i = 0; i < 5; i++) { const f = new T.Mesh(new T.ConeGeometry(0.5 + (i % 2) * 0.3, 2.4, 8), glowMat(i % 2 ? 0xffb02e : 0xff5a1f, 3, { transparent: true, opacity: 0.85, depthWrite: false })); f.position.set((i - 2) * 0.35, 4.4, ((i * 7) % 3 - 1) * 0.3); fire.add(f); }
        const scorch = wbox(pg, 1.8, 0.5, 1.4, 0, 0.45, 0, 0x111111); scorch.visible = false;
        gas.pumps.push({ x, z, g: pg, b, fire, scorch, hp: 3, state: "ok", t: 0 }); });
    }
    function ignitePump(q, delay) { if (!q || q.state !== "ok") return; q.state = "burning"; q.t = 3.5 + (delay || 0); q.fire.visible = true; tone([90, 70], 0.3, 0.05); if (!wanted) crime(1, "A gas pump is on fire!"); }
    function shootPumps(origin, dir, range) {
      gas.pumps.forEach((q) => { if (q.state !== "ok") return; const to = new T.Vector3(q.x - origin.x, 0, q.z - origin.z), d = to.length(); if (d > range) return; to.normalize(); if (to.dot(dir) > (d < 10 ? 0.93 : 0.985)) { q.hp--; tone([1800, 900], 0.03, 0.04); if (q.hp <= 0) ignitePump(q, 0); } });
    }
    function updateGas(dt) {
      if (!gas.pumps.length) return;
      gas.pumps.forEach((q) => {
        if (q.state === "ok" && inCar && Math.abs(inCar.speed) > 5 && Math.hypot(inCar.pos.x - q.x, inCar.pos.z - q.z) < 3.8) ignitePump(q, 0);
        if (q.state === "burning") { q.t -= dt; q.fire.children.forEach((f, i) => { f.scale.set(1, 0.8 + Math.sin(nowMs() / 60 + i * 2) * 0.3, 1); });
          if (q.t <= 0) { q.state = "gone"; q.t = 120; q.fire.visible = false; q.g.children.forEach((c) => { if (c !== q.fire && c !== q.scorch) c.visible = false; }); q.scorch.visible = true;
            const at = new T.Vector3(q.x, 2, q.z); explode(at); explode(at.clone().setY(5)); pdone("pump"); addSmokeSource(q.x, 3, q.z, 30, null, 1.3); tone([60, 45], 0.6, 0.1);
            const pd = Math.hypot(player.pos.x - q.x, player.pos.z - q.z); if (!inCar && pd < 9) setHealth(health - (9 - pd) * 9);
            gas.pumps.forEach((o) => { if (o !== q && o.state === "ok" && Math.hypot(o.x - q.x, o.z - q.z) < 9) ignitePump(o, 0.4); }); } }
        else if (q.state === "gone") { q.t -= dt; if (q.t <= 0) { q.state = "ok"; q.hp = 3; q.scorch.visible = false; q.g.children.forEach((c) => { if (c !== q.fire && c !== q.scorch) c.visible = true; }); } }
      });
      // drive into the FIX & FRESH bay and stop to open the menu
      const b = gas.bay, inside = inCar && Math.abs(inCar.pos.x - b.x) < b.hw && Math.abs(inCar.pos.z - b.z) < b.hd;
      if (!inside) gas.inBay = false;
      else if (!gas.inBay && Math.abs(inCar.speed) < 1.5 && !cine.active && !shopOpen) { gas.inBay = true; openShop({ kind: "body", x: b.x, z: b.z, yaw: 0 }); }
    }
    function paintCar(v, hex) {
      let best = null, bv = 0; const col = new T.Color(hex);
      v.g.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material)) return; const m = o.material; if (!m.color || m.transparent || (m.opacity != null && m.opacity < 1)) return;
        const hsl = {}; m.color.getHSL(hsl); if (hsl.l < 0.08 && !o.userData.painted) return;
        o.geometry.computeBoundingBox(); const s = o.geometry.boundingBox.getSize(new T.Vector3()).multiply(o.getWorldScale(new T.Vector3())), vol = s.x * s.y * s.z; if (vol > bv) { bv = vol; best = o; } });
      if (!best) return false; const key = best.material.color.getHex(); const fix = (m) => { const c = m.clone(); c.color.copy(col); return c; };
      v.g.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.color || o.material.color.getHex() !== key) return;
        o.material = fix(o.material); if (o.userData.hiMat) o.userData.hiMat = fix(o.userData.hiMat); if (o.userData.lowMat) o.userData.lowMat = fix(o.userData.lowMat); o.userData.painted = true; });
      v._paint = hex; return true;
    }
    function bodyDo(a) {
      const v = inCar; if (!v) return closeShop(); carVel(v);
      if (a === "fix") { const cost = Math.max(0, Math.round((100 - v.hp) * 6)); if (ps.cash < cost) return shopNote("Not enough cash.", true); setCash(ps.cash - cost, "FIX & FRESH repair"); v.hp = 100; tone([400, 600, 800], 0.08, 0.05); renderShop(); shopNote("All fixed! Now pick a color."); return; }
      if (a.startsWith("paint:")) { if (v.hp < 100) return shopNote("Repair the car first.", true); if (ps.cash < 150) return shopNote("Painting costs $150.", true);
        const c = PAINTS[+a.slice(6)]; if (!c || !paintCar(v, c[1])) return shopNote("Can't paint this one.", true);
        setCash(ps.cash - 150, "FIX & FRESH paint"); pdone("paint"); tone([523, 784, 1047], 0.08, 0.05); closeShop(); flash("Fresh " + c[0] + " paint!" + (wanted ? " The cops lost you." : ""));
        if (wanted) { wanted = 0; wantedT = 0; updateStars(); } }
    }
    // ==================== gold stars hidden around Harbor County ====================
    const STARS_N = 20, stars = [];
    function starCount() { return Object.keys(pset.gold || {}).length; }
    function placeGold() {
      const shape = new T.Shape(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.45 : 1.1; i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const geo = new T.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1 }); geo.center();
      const mat = new T.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.7, metalness: 0.8, roughness: 0.25 });
      const spots = [[0, 20], [44, 44], [-66, -44], [110, 0], [-110, 66], [22, -100], [-22, 120], [88, 88], [-88, -66], [66, -120], [140, -20], [-140, 20], [0, -140], [30, 140], [-120, -140],
        [HOME.x + 10, HOME.z + 12], [PARK[0] + 13, PARK[1] + 13], [WHEEL[0] - 13, WHEEL[1] + 13], [GAS[0] + 13, GAS[1] + 13], [-150 + 18, -88 + 12]];
      spots.slice(0, STARS_N).forEach(([x, z], i) => { const at = openSpot(x, z) || [x, z]; const m = new T.Mesh(geo, mat); m.position.set(at[0], 2.2, at[1]); m.castShadow = true; scene.add(m);
        const ring = new T.Mesh(new T.TorusGeometry(1.4, 0.06, 6, 24), glowMat(0xfde047, 2)); ring.rotation.x = Math.PI / 2; ring.position.set(at[0], 0.12, at[1]); scene.add(ring);
        const got = !!(pset.gold && pset.gold[i]); m.visible = ring.visible = !got; stars.push({ i, x: at[0], z: at[1], m, ring, got }); });
    }
    function updateGold(dt) {
      const t = nowMs() / 1000, px = inCar ? inCar.pos.x : player.pos.x, pz = inCar ? inCar.pos.z : player.pos.z;
      stars.forEach((q) => { if (q.got) return; q.m.rotation.y = t * 2; q.m.position.y = 2.2 + Math.sin(t * 2 + q.i) * 0.3;
        if (!inPlane && Math.hypot(px - q.x, pz - q.z) < (inCar ? 3.2 : 2.2)) { q.got = true; q.m.visible = q.ring.visible = false; (pset.gold || (pset.gold = {}))[q.i] = 1; saveP();
          const n = starCount(), bonus = n === STARS_N ? 5000 : n % 5 === 0 ? 500 : 100; setCash(ps.cash + bonus, "Gold star"); tone([784, 988, 1319, 1568], 0.07, 0.05);
          flash("\u2B50 GOLD STAR " + n + "/" + STARS_N + "  +" + money(bonus)); if (n === STARS_N) setTimeout(() => flash("\u{1F3C6} STAR COLLECTOR! You found them all!"), 1800); } });
    }
    // ==================== Mega FIZZ sugar rush ====================
    let rushT = 0;
    function sugarRush() { rushT = 25; pdone("mega"); host.classList.add("rush"); tone([523, 659, 784, 1047, 1319], 0.06, 0.05); flash("\u26A1 SUGAR RUSH! \u26A1"); }

    // ==================== Riley, your partner ====================
    const mate = { g: null, follow: false, x: HOME.x + 1, z: HOME.z + 4, yaw: Math.PI, phase: 0, wT: 0, tx: 0, tz: 0, rode: false, prop: null, lean: 0 };
    function makeMate() { const g = makePed(0x9333ea, CONTACT.Riley.look); g.scale.setScalar(0.96); scene.add(g); shadowify(g, true, false); mate.g = g; mate.prop = { kind: "partner", x: mate.x, z: mate.z, yaw: 0 }; props.push(mate.prop); }
    const RILEY_TALK = ["My boss tried to microwave fish at work. The whole office smells like the ocean now.", "I saw a seagull steal a whole hot dog on the pier. Respect, honestly.", "Sam made me a card. It says 'World's Okayest Parent'. I'm framing it.",
      "I found a new taco place in Old Town. Date night, maybe?", "Somebody parked a McLaren across three spaces downtown. Wasn't you... right?", "I tried yoga today. The yoga won.", "Did you know there's a library with a hundred books? Sam wants to read them all.",
      "I love you. Also, you left your socks on the couch again.", "The sunset from the Harbor Wheel is the best view in the whole county.", "Kira texted me. She says you still owe her a smoothie."];
    function mateDo(a) {
      closeShop();
      if (a === "kiss") { startKiss(); }
      else if (a === "follow") { if (mate.follow) { mate.follow = false; mate.rode = false; mate.x = HOME.x + 1; mate.z = HOME.z + 4; toast("messages", "Riley", "See you at home \u2764"); speak("See you at home!", "Riley"); } else { mate.follow = true; toast("messages", "Riley", "Let's go! I'll pick the music."); speak("Let's go! I'll pick the music.", "Riley"); } }
      else if (a === "chat") { const t = RILEY_TALK[Math.floor(Math.random() * RILEY_TALK.length)]; sayLine("Riley", t); }
      else if (a === "date") { mate.follow = true; sayLine("Riley", "Date night! Meet me at the Harbor Wheel."); wp = null; flash("\u{1F3A1} Head to the Harbor Wheel"); }
    }
    function updateMate(dt) {
      if (!mate.g) return; const g = mate.g, inScene = cine.active && cine.mode === "scene" && cine.scene && cine.scene.id === "riley";
      if (sport.on && sport.kind === "dance") {
        const b = clubBeat() * Math.PI, u = g.userData, mv = dnc.mv, k = mv >= 0 ? Math.sin(Math.min(1, dnc.mvT / 0.9) * Math.PI) : 0;
        g.visible = true; g.position.set(mate.x, Math.abs(Math.sin(b)) * 0.14, mate.z); g.rotation.x = 0;
        g.rotation.y = mate.yaw + (mv === 0 ? 1 : mv === 1 ? -1 : 0) * Math.min(1, dnc.mvT / 0.5) * Math.PI * 2;
        u.armL.rotation.x = mv === 2 ? -2.9 * k - 0.2 : -0.9 + Math.sin(b) * 0.7; u.armR.rotation.x = mv === 2 ? -2.9 * k - 0.2 : -0.9 - Math.sin(b) * 0.7;
        u.legL.rotation.x = mv === 3 ? -1.1 * k : Math.max(0, Math.sin(b)) * 0.35; u.legR.rotation.x = Math.max(0, -Math.sin(b)) * 0.35; u.head.rotation.x = Math.sin(b * 2) * 0.12;
        mate.prop.x = mate.prop.z = 9999; return;
      }
      let spd = 0;
      if (cine.active && cine.mode === "kiss") { spd = 0; }
      else if (mate.follow) {
        if (inCar || inPlane) { g.visible = false; mate.rode = true; mate.prop.x = mate.prop.z = 9999; return; }
        if (mate.rode || Math.hypot(player.pos.x - mate.x, player.pos.z - mate.z) > 40) { mate.rode = false; for (const da of [2.2, -2.2, Math.PI, 1.4, -1.4]) { const x = player.pos.x + Math.sin(player.yaw + da) * 3, z = player.pos.z + Math.cos(player.yaw + da) * 3; if (!nearestBlocked(x, z)) { mate.x = x; mate.z = z; break; } } }
        const d = Math.hypot(player.pos.x - mate.x, player.pos.z - mate.z), a = Math.atan2(player.pos.x - mate.x, player.pos.z - mate.z); mate.yaw = a;
        if (d > 4 && !cine.active) { spd = Math.min(12, d * 2.2); const nx = mate.x + Math.sin(a) * spd * dt, nz = mate.z + Math.cos(a) * spd * dt;
          if (!nearestBlocked(nx, nz)) { mate.x = nx; mate.z = nz; } else if (!nearestBlocked(nx, mate.z)) mate.x = nx; else if (!nearestBlocked(mate.x, nz)) mate.z = nz; else if (d > 12) mate.rode = true; }
      } else if (!cine.active) {
        mate.wT -= dt; if (mate.wT <= 0) { mate.wT = 4 + Math.random() * 6; mate.tx = HOME.x + 0.5 + (Math.random() * 2 - 1) * 1.5; mate.tz = HOME.z + 2 + (Math.random() * 2 - 1) * 2.4; }
        const d = Math.hypot(mate.tx - mate.x, mate.tz - mate.z); if (d > 0.4) { spd = 2.4; const a = Math.atan2(mate.tx - mate.x, mate.tz - mate.z); mate.x += Math.sin(a) * spd * dt; mate.z += Math.cos(a) * spd * dt; mate.yaw = a; }
      }
      g.visible = !inScene; g.position.set(mate.x, 0, mate.z); g.rotation.y = mate.yaw; mate.prop.x = mate.x; mate.prop.z = mate.z;
      mate.phase += dt * spd * 2; const sw = spd ? Math.sin(mate.phase) * 0.55 : 0, u = g.userData; u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw * 0.8; u.armR.rotation.x = sw * 0.8;
      u.head.rotation.x = mate.lean * 0.35; g.rotation.x = 0;
    }
    // ---- a cheek kiss: a two-shot, Riley leans in, hearts float up
    let kiss = null; const hearts = []; let heartTex = null;
    function heartSprite() {
      if (!heartTex) { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"); x.fillStyle = "#f43f5e"; x.beginPath(); x.moveTo(32, 56); x.bezierCurveTo(-8, 30, 8, -2, 32, 16); x.bezierCurveTo(56, -2, 72, 30, 32, 56); x.fill(); x.fillStyle = "rgba(255,255,255,.55)"; x.beginPath(); x.ellipse(20, 20, 6, 4, -0.6, 0, 7); x.fill(); heartTex = new T.CanvasTexture(c); canvasTex.push(heartTex); }
      return new T.Sprite(new T.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false }));
    }
    function puffHearts(x, y, z, n) { for (let i = 0; i < n; i++) { const s = heartSprite(); s.position.set(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.2); s.scale.setScalar(0.4 + Math.random() * 0.4); scene.add(s); hearts.push({ s, t: 0, vy: 1.2 + Math.random() * 1.2, w: Math.random() * 6 }); } }
    function updateHearts(dt) { for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.t += dt; h.s.position.y += h.vy * dt; h.s.position.x += Math.sin(h.t * 4 + h.w) * dt * 0.6; h.s.material.opacity = Math.max(0, 1 - h.t / 2.2); if (h.t > 2.2) { scene.remove(h.s); h.s.material.dispose(); hearts.splice(i, 1); } } }
    function startKiss() {
      if (cine.active || inCar || inPlane) return; if (phoneOpen) togglePhone(false);
      let ax = mate.x, az = mate.z; const d = Math.hypot(ax - player.pos.x, az - player.pos.z) || 1;   // Riley steps up close
      mate.x = player.pos.x + (ax - player.pos.x) / d * 1.5; mate.z = player.pos.z + (az - player.pos.z) / d * 1.5;
      if (nearestBlocked(mate.x, mate.z)) { mate.x = player.pos.x + Math.sin(player.yaw) * 1.5; mate.z = player.pos.z + Math.cos(player.yaw) * 1.5; }
      mate.yaw = Math.atan2(player.pos.x - mate.x, player.pos.z - mate.z); player.yaw = Math.atan2(mate.x - player.pos.x, mate.z - player.pos.z);
      kiss = { done: false }; startCine("kiss", 4.2);
    }
    function updateKiss() {
      if (!kiss) return; const t = cine.t, mx = (player.pos.x + mate.x) / 2, mz = (player.pos.z + mate.z) / 2, dir = Math.atan2(mate.x - player.pos.x, mate.z - player.pos.z), side = dir + Math.PI / 2, r = 5.4 - Math.min(t, 3) * 0.5;
      camera.position.set(mx + Math.sin(side) * r, 3.8, mz + Math.cos(side) * r); camera.lookAt(mx, 3.2, mz);
      mate.lean = t < 1.4 ? t / 1.4 : t < 2.4 ? 1 : Math.max(0, 1 - (t - 2.4)); if (mate.g) { mate.g.position.set(mate.x, Math.sin(Math.min(1, t / 1.4) * Math.PI / 2) * 0.12, mate.z); mate.g.rotation.y = mate.yaw; mate.g.userData.head.rotation.x = mate.lean * 0.3; }
      if (t > 1.45 && !kiss.done) { kiss.done = true; tone([1200, 1500], 0.06, 0.05); puffHearts(mx, 3.6, mz, 12); speak("Mwah!", "Riley"); lineEl.innerHTML = `<b style="color:${WHO.Riley}">Riley</b> Love you. \u2764`; lineEl.classList.add("on"); }
      if (t > 2 && Math.random() < 0.15) puffHearts(mx, 3.4, mz, 1);
    }
    function endKiss() { kiss = null; mate.lean = 0; if (mate.g) mate.g.userData.head.rotation.x = 0; lineEl.innerHTML = ""; lineEl.classList.remove("on"); pset.kisses = (pset.kisses || 0) + 1; pdone("kiss"); setHealth(Math.min(100, health + 20)); flash("\u2764 Love boost  +20 health"); saveP(); }
    // ==================== talk to people on the street ====================
    const STREET_TALK = ["Nice day, huh? Don't forget sunscreen.", "Have you tried the tacos in Old Town? Life-changing.", "I'm late for work. Again. Don't tell my boss.", "Did you see that guy jump a car off the pier yesterday?",
      "My dog ate my homework. I'm thirty-four.", "The Metro is the only place I can think. And it smells like pretzels.", "I heard someone found a gold star hidden by the fountain in Harbor Park.", "The bank downtown? Super secure. Totally uncrackable. Probably.",
      "Watch out for the cops on Hilltop. They're bored.", "I'm training for a marathon. Today I ran to the fridge.", "If you see a seagull with a hot dog, that's Gary. Don't mess with Gary.", "Gas & Go has the best slushies. Blue raspberry. Trust me.",
      "My kid reads more books than me. There's a library with a hundred of them.", "Is that your car? It's... loud.", "I'm saving up for a ride on the Harbor Wheel. Ten whole dollars!", "Sorry, I don't have any change.",
      "They say if you crash into a gas pump it goes BOOM. Don't try that.", "You look like someone who knows where the good parking is.", "The airport lets anyone fly a plane? That can't be right.", "I lost my phone. Can you call it? Oh wait, I don't know my number.",
      "Have a good one!", "Fun fact: the FIZZ Cherry tastes like a birthday.", "I've been waiting for this bus for an hour. There are no buses.", "Every night the lighthouse in Old Town blinks twice. Spooky, right?"];
    let talkCool = 0, talkNpc = null, talkT = 0;
    function nearestTalker() { if (cine.active || dead || wanted) return null; let best = null, bd = 3.6; npcs.forEach((n) => { if (!n.alive) return; const d = Math.hypot(n.grp.position.x - player.pos.x, n.grp.position.z - player.pos.z); if (d < bd) { bd = d; best = n; } }); return best; }
    function talkTo() {
      const n = nearestTalker(); if (!n || talkCool > 0) return false;
      talkNpc = n; talkT = 3.6; talkCool = 1; n.talk = 3.6; n.grp.rotation.y = Math.atan2(player.pos.x - n.grp.position.x, player.pos.z - n.grp.position.z); player.yaw = Math.atan2(n.grp.position.x - player.pos.x, n.grp.position.z - player.pos.z);
      const line = STREET_TALK[Math.floor(Math.random() * STREET_TALK.length)]; sayLine("Person", line); pset.chats = (pset.chats || 0) + 1; saveP(); oneShot("wave"); return true;
    }
    let sayT = 0;
    function sayLine(who, text) { lineEl.innerHTML = `<b style="color:${WHO[who] || "#e5e7eb"}">${who === "Person" ? "Stranger" : who}</b> ${escP(text)}`; lineEl.classList.add("on"); sayT = 4.2; speak(text, who); }
    function updateTalk(dt) {
      talkCool = Math.max(0, talkCool - dt);
      if (sayT > 0 && !cine.active) { sayT -= dt; if (sayT <= 0) { lineEl.innerHTML = ""; lineEl.classList.remove("on"); } }
      if (talkNpc) { talkT -= dt; const u = talkNpc.grp.userData; u.armR.rotation.x = -0.6 + Math.sin(talkT * 8) * 0.3; if (talkT <= 0) { u.armR.rotation.x = 0; talkNpc.talk = 0; talkNpc = null; } }
    }

    // ==================== time of day: a game clock, day and night, a clock on the wall ====================
    // ---- weather: clear skies, clouds, and rain storms with thunder
    const STORM = new T.Color(0x5b6573);
    const wthr = { kind: "clear", cloud: 0, rain: 0, next: 240, bolt: 0, boltT: 8, drops: null, pos: null };
    function setWeather(kind) { wthr.kind = kind; wthr.next = 180 + Math.random() * 240; if (kind === "rain") toast("messages", "Harbor Weather", "\u{1F327}\uFE0F Rain moving in. Drive carefully!"); }
    function updateWeather(dt) {
      wthr.next -= dt; if (wthr.next <= 0) { const r = Math.random(); setWeather(r < 0.5 ? "clear" : r < 0.75 ? "cloudy" : "rain"); }
      const tc = wthr.kind === "clear" ? 0 : wthr.kind === "cloudy" ? 0.55 : 0.9, tr = wthr.kind === "rain" ? 1 : 0;
      wthr.cloud += (tc - wthr.cloud) * clamp(dt * 0.15, 0, 1); wthr.rain += (tr - wthr.rain) * clamp(dt * 0.2, 0, 1);
      if (!wthr.drops) {
        const N = 1400, pos = new Float32Array(N * 6); for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 50, y = Math.random() * 26, z = (Math.random() - 0.5) * 50; pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6); }
        const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3)); wthr.pos = pos;
        wthr.drops = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xc7d6e6, transparent: true, opacity: 0, depthWrite: false })); wthr.drops.frustumCulled = false; scene.add(wthr.drops);
      }
      const show = wthr.rain > 0.02 && !home.inside; wthr.drops.visible = show;
      if (show) { const a = wthr.pos, fall = 26 * dt, c = camera.position; wthr.drops.position.set(Math.round(c.x), 0, Math.round(c.z)); wthr.drops.material.opacity = 0.55 * wthr.rain;
        for (let i = 0; i < a.length; i += 6) { a[i + 1] -= fall; a[i + 4] -= fall; a[i] += fall * 0.06; a[i + 3] += fall * 0.06; if (a[i + 4] < 0) { const x = (Math.random() - 0.5) * 50, y = 20 + Math.random() * 6, z = (Math.random() - 0.5) * 50; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = x + 0.05; a[i + 4] = y - 0.7; a[i + 5] = z; } }
        wthr.drops.geometry.attributes.position.needsUpdate = true; }
      // thunder: a flash of light, then a rumble a moment later
      wthr.bolt = Math.max(0, wthr.bolt - dt * 4);
      if (wthr.rain > 0.7) { wthr.boltT -= dt; if (wthr.boltT <= 0) { wthr.boltT = 8 + Math.random() * 16; wthr.bolt = 1; const d = 0.4 + Math.random() * 1.5; setTimeout(() => tone([55, 45, 38], 0.35, 0.09), d * 1000); } }
    }
    function gameMin() { if (pset.clock == null) pset.clock = 9 * 60; return pset.clock; }
    const clockEl = document.createElement("div"); clockEl.className = "gta-clock"; host.appendChild(clockEl);
    const DAY = { sky: skyCol.clone ? skyCol.clone() : new T.Color(0x9dc4e8), fog: fogLow.color.clone(), haze: hazeCol.clone(), hfog: fogHi.color.clone() }, NIGHT = new T.Color(0x0b1430), NIGHT_FOG = new T.Color(0x101a33), DUSK = new T.Color(0xf08a4b);
    let dayK = 1, lastMin = -1, clockSave = 0;
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    function fmtTime(m) { m = ((Math.floor(m) % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return ((h + 11) % 12 + 1) + ":" + String(mm).padStart(2, "0") + (h < 12 ? " AM" : " PM"); }
    function updateClock(dt) {
      if (!cine.active || cine.mode !== "sleep") pset.clock = (gameMin() + dt / 0.6) % 1440;   // one game minute every 0.6 seconds: a day takes about 14 minutes
      const m = pset.clock; dayK = smooth(330, 450, m) * (1 - smooth(1080, 1200, m)); const dusk = Math.max(0, 1 - Math.abs(m - 1140) / 70) + Math.max(0, 1 - Math.abs(m - 390) / 60);
      const hi = quality !== "low", bh = hi ? 1.75 : 0.95, bs = hi ? 3.4 : 1.0;
      updateWeather(dt); const dim = 1 - wthr.cloud * 0.45;
      hemi.intensity = bh * (0.28 + 0.72 * dayK) * (1 - wthr.cloud * 0.25) + wthr.bolt * 2.5; sun.intensity = bs * (0.04 + 0.96 * dayK) * dim * dim;
      const sky = DAY.sky.clone().lerp(NIGHT, 1 - dayK).lerp(DUSK, dusk * 0.35).lerp(STORM, wthr.cloud * 0.6 * (0.4 + 0.6 * dayK));
      if (skyCol.copy) skyCol.copy(sky); fogLow.color.copy(DAY.fog).lerp(NIGHT_FOG, 1 - dayK).lerp(DUSK, dusk * 0.25);
      hazeCol.copy(DAY.haze).lerp(NIGHT, 1 - dayK).lerp(DUSK, dusk * 0.3).lerp(STORM, wthr.cloud * 0.6 * (0.4 + 0.6 * dayK)); fogHi.color.copy(DAY.hfog).lerp(NIGHT_FOG, 1 - dayK).lerp(DUSK, dusk * 0.25);
      if (hi && skyMesh) { const night = dayK < 0.35 || wthr.cloud > 0.5; skyMesh.visible = !night; scene.background = night ? hazeCol : null; } else if (!hi) scene.background = skyCol;
      winMats.forEach((w) => { w.emissiveIntensity = 1 + (1 - dayK) * 1.8; });
      const mi = Math.floor(m); if (mi !== lastMin) { lastMin = mi; clockEl.textContent = (wthr.rain > 0.3 ? "\u{1F327}\uFE0F " : wthr.cloud > 0.4 ? "\u2601\uFE0F " : dayK < 0.3 ? "\u{1F319} " : "\u2600\uFE0F ") + fmtTime(m); if (home.clockTex && (home.inside || mi % 5 === 0)) drawWallClock(); }
      clockSave += dt; if (clockSave > 20) { clockSave = 0; saveP(); }
    }
    function drawWallClock() {
      const c = home.clockCv, x = c.getContext("2d"), R = 120, m = pset.clock; x.clearRect(0, 0, 256, 256);
      x.fillStyle = "#fffbeb"; x.beginPath(); x.arc(128, 128, R, 0, 7); x.fill(); x.lineWidth = 10; x.strokeStyle = "#78350f"; x.stroke();
      x.fillStyle = "#1c1917"; x.font = "bold 26px system-ui"; x.textAlign = "center"; x.textBaseline = "middle";
      for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; x.fillText(i, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); }
      const hand = (a, len, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = "round"; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); x.stroke(); };
      hand(((m / 60) % 12) / 12 * Math.PI * 2 - Math.PI / 2, 55, 9, "#1c1917"); hand((m % 60) / 60 * Math.PI * 2 - Math.PI / 2, 82, 6, "#1c1917"); x.fillStyle = "#dc2626"; x.beginPath(); x.arc(128, 128, 8, 0, 7); x.fill();
      home.clockTex.needsUpdate = true;
    }
    // ==================== home extras: wall clock, Noodle the snake, a blanket that dents ====================
    const snake = { g: null, tube: null, head: null, tongue: null, phase: 0, mat: null, lunge: 0, treat: null };
    const blanket = { mesh: null, base: null, d: 0, v: 0, target: 0, ix: 0, iz: 0, t: 0 };
    function buildHomeExtras() {
      // wall clock above the couch
      { const c = document.createElement("canvas"); c.width = c.height = 256; home.clockCv = c; home.clockTex = new T.CanvasTexture(c); canvasTex.push(home.clockTex);
        const m = new T.Mesh(new T.CircleGeometry(1.15, 32), new T.MeshBasicMaterial({ map: home.clockTex, transparent: true })); m.position.set(HOME.x - 5.5, 4.7, HOME.z + 7.17); m.rotation.y = Math.PI; scene.add(m); drawWallClock(); }
      // Noodle's terrarium
      { const tx = HOME.x + 7.6, tz = HOME.z - 5.4, g = new T.Group(); g.position.set(tx, 0, tz); scene.add(g); snake.g = g;
        wbox(g, 3.4, 1.6, 1.9, 0, 0.8, 0, 0x3f2a1d); const sand = wbox(g, 3.2, 0.12, 1.7, 0, 1.68, 0, 0xd6b47a);
        const glass = new T.Mesh(new T.BoxGeometry(3.3, 1.9, 1.8), new T.MeshStandardMaterial({ color: 0xbfe9ff, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.1, depthWrite: false })); glass.position.y = 2.6; g.add(glass);
        wbox(g, 3.4, 0.1, 1.9, 0, 3.58, 0, 0x1f2937); wbox(g, 0.7, 0.45, 0.6, 1.1, 1.9, -0.4, 0x6b7280, { geo: new T.DodecahedronGeometry(0.4, 0) });
        { const br = wbox(g, 1, 1, 1, -0.4, 2.0, 0.3, 0x5b3a1e, { geo: new T.CylinderGeometry(0.06, 0.08, 2.4, 6) }); br.rotation.z = 1.3; }
        { const lamp = new T.Mesh(new T.PlaneGeometry(1.2, 0.3), glowMat(0xfff1c1, 1.4)); lamp.rotation.x = Math.PI / 2; lamp.position.set(-0.6, 3.52, 0); g.add(lamp); }
        snake.mat = new T.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45, metalness: 0.05 });
        { const c = document.createElement("canvas"); c.width = 128; c.height = 16; const x = c.getContext("2d"); x.fillStyle = "#ea580c"; x.fillRect(0, 0, 128, 16); for (let i = 0; i < 128; i += 16) { x.fillStyle = "#b91c1c"; x.fillRect(i, 0, 8, 16); x.fillStyle = "#fde68a"; x.fillRect(i + 8, 6, 3, 4); } const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; t.repeat.set(6, 1); canvasTex.push(t); snake.mat.map = t; snake.mat.color.set(0xffffff); }
        snake.head = new T.Mesh(new T.SphereGeometry(0.13, 12, 8), snake.mat); snake.head.scale.set(1, 0.7, 1.4); g.add(snake.head);
        snake.tongue = new T.Mesh(new T.BoxGeometry(0.02, 0.01, 0.18), new T.MeshBasicMaterial({ color: 0xdc2626 })); g.add(snake.tongue);
        [-1, 1].forEach((sx) => { const e = new T.Mesh(new T.SphereGeometry(0.025, 6, 4), new T.MeshBasicMaterial({ color: 0x111111 })); e.position.set(sx * 0.07, 0.05, 0.08); snake.head.add(e); });
        buildSnakeBody(0); shadowify(g); buildings.push({ x: tx, z: tz, hw: 1.8, hd: 1.1, h: 4 });
        props.push({ kind: "snake", x: tx, z: tz, yaw: -Math.PI / 2 }); }
      // the blanket: a soft sheet that dents where you land
      { const geo = new T.PlaneGeometry(5.6, 6.2, 28, 30), m = new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0xf97316, roughness: 0.95, side: T.DoubleSide }));
        m.rotation.x = -Math.PI / 2; m.position.set(HOME.x + 6.4, 1.32, HOME.z + 2.2); scene.add(m); m.receiveShadow = true; m.castShadow = true; blanket.mesh = m;
        const pa = geo.attributes.position.array; for (let i = 0; i < pa.length; i += 3) { const ex = 2.8 - Math.abs(pa[i]), ey = 3.1 - Math.abs(pa[i + 1]), e = Math.min(ex, ey); pa[i + 2] = e < 0.35 ? -(0.35 - e) * 0.7 : 0; }
        blanket.base = Float32Array.from(pa); geo.computeVertexNormals(); if (home.blanketBox) home.blanketBox.visible = false; }
    }
    function buildSnakeBody(t) {
      const pts = [], N = 26, lg = snake.lunge;
      for (let i = 0; i <= N; i++) { const s = i / N, wave = Math.sin(s * 10 - t * 2.2) * 0.32 * (0.35 + 0.65 * (1 - s)), x = 1.25 - s * 2.5 + (1 - s) * lg * -0.2, z = wave + Math.cos(s * 3 + t * 0.4) * 0.15;
        pts.push(new T.Vector3(x, 1.86 + (1 - s) * lg * 0.35 * Math.max(0, 1 - s * 4), z)); }
      const curve = new T.CatmullRomCurve3(pts.reverse()), geo = new T.TubeGeometry(curve, 48, 0.085, 8, false);
      if (snake.tube) { snake.g.remove(snake.tube); snake.tube.geometry.dispose(); } snake.tube = new T.Mesh(geo, snake.mat); snake.tube.castShadow = true; snake.g.add(snake.tube);
      const hp = curve.getPoint(1), tan = curve.getTangent(1); snake.head.position.copy(hp).addScaledVector(tan, 0.08); snake.head.rotation.y = Math.atan2(tan.x, tan.z);
      const flick = Math.sin(t * 14) > 0.4; snake.tongue.visible = flick; snake.tongue.position.copy(hp).addScaledVector(tan, 0.28); snake.tongue.rotation.y = snake.head.rotation.y;
    }
    let snakeT = 0;
    // ---- dogs: low-poly pups that live at the park and at home. Walk up to one and press E to pet it,
    // give it a treat, throw a stick or take it along. (To use a GLB dog model instead of the built one,
    // set DOG_GLB to its path: it is loaded, scaled to DOG_LEN and swapped in for every dog.)
    const DOG_GLB = null, DOG_LEN = 1.9;
    const DOGS = [
      { name: "Biscuit", breed: "Golden retriever", col: 0xd9a24a, patch: 0xf3dca3, ears: "floppy", x: HOME.x + 8, z: HOME.z - 12, r: 3.5 },
      { name: "Pepper", breed: "Border collie", col: 0x262626, patch: 0xf5f5f4, ears: "half", x: PARK[0] + 7, z: PARK[1] + 5, r: 7 },
      { name: "Maple", breed: "Shiba inu", col: 0xe08a2e, patch: 0xfff1d6, ears: "pointy", x: PARK[0] - 8, z: PARK[1] - 6, r: 7 },
      { name: "Scout", breed: "Beagle", col: 0xf5f0e6, patch: 0x8a4b1f, ears: "floppy", x: PARK[0] - 6, z: PARK[1] + 8, r: 6 },
    ];
    const DOG_LINES = ["{n} wags so hard the whole dog wiggles.", "{n} leans into your hand and closes both eyes.", "{n} rolls over. Belly rubs are required now.", "{n} gives you a quick lick on the hand. Gross. Perfect.",
      "{n} does a little hop and spins in a circle.", "{n} sits perfectly still, like the goodest dog in Harbor County.", "{n} puts a paw on your knee. That's dog for 'more, please'."];
    const dogs = [];
    let dogGeo = null;
    function makeDogMesh(d) {
      if (!dogGeo) dogGeo = { body: new T.CapsuleGeometry(0.4, 0.95, 4, 12), chest: new T.SphereGeometry(0.36, 12, 10), head: new T.SphereGeometry(0.33, 16, 12), snout: new T.BoxGeometry(0.3, 0.22, 0.34), nose: new T.SphereGeometry(0.08, 8, 6),
        eye: new T.SphereGeometry(0.055, 8, 6), earF: new T.BoxGeometry(0.15, 0.3, 0.08), earP: new T.ConeGeometry(0.11, 0.3, 6), leg: new T.CapsuleGeometry(0.1, 0.5, 4, 8), paw: new T.SphereGeometry(0.12, 8, 6), tail: new T.CapsuleGeometry(0.07, 0.5, 4, 8), collar: new T.TorusGeometry(0.3, 0.05, 6, 16) };
      const G = dogGeo, g = new T.Group(), M = (geo, c, x, y, z, parent) => { const m = new T.Mesh(geo, pedMat(c)); m.position.set(x, y, z); (parent || g).add(m); return m; };
      const body = new T.Group(); body.position.set(0, 0.95, 0); g.add(body);
      M(G.body, d.col, 0, 0, 0, body).rotation.x = Math.PI / 2;
      M(G.chest, d.patch, 0, -0.08, 0.5, body).scale.set(0.85, 0.8, 0.7);
      const head = new T.Group(); head.position.set(0, 0.38, 0.78); body.add(head);
      M(G.head, d.col, 0, 0, 0, head);
      M(G.snout, d.patch, 0, -0.1, 0.32, head);
      M(G.nose, 0x111111, 0, -0.03, 0.5, head);
      [-1, 1].forEach((sx) => { M(G.eye, 0x111111, sx * 0.14, 0.1, 0.27, head);
        if (d.ears === "pointy") { M(G.earP, d.col, sx * 0.2, 0.36, -0.02, head).rotation.z = sx * -0.25; }
        else { const e = M(G.earF, d.ears === "half" ? d.col : d.patch, sx * 0.3, 0.05, -0.02, head); e.rotation.z = sx * (d.ears === "half" ? 0.9 : 0.35); e.rotation.x = d.ears === "half" ? -0.4 : 0; } });
      const collar = M(G.collar, 0xdc2626, 0, 0.12, 0.5, body); collar.rotation.x = Math.PI / 2; collar.scale.set(1, 1, 1.4);
      const legs = [[-0.22, 0.42], [0.22, 0.42], [-0.22, -0.4], [0.22, -0.4]].map(([x, z]) => { const l = new T.Group(); l.position.set(x, -0.15, z); body.add(l); M(G.leg, d.col, 0, -0.35, 0, l); M(G.paw, d.patch, 0, -0.68, 0.04, l); return l; });
      const tail = new T.Group(); tail.position.set(0, 0.12, -0.6); body.add(tail); M(G.tail, d.col, 0, 0.22, -0.1, tail); tail.rotation.x = -0.9;
      g.userData = { body, head, legs, tail };
      return g;
    }
    function makeDogs() {
      DOGS.forEach((def) => {
        let x = def.x, z = def.z;
        for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3, 3], [-3, -3]]) { if (!nearestBlocked(def.x + dx, def.z + dz)) { x = def.x + dx; z = def.z + dz; break; } }
        const d = { ...def, hx: x, hz: z, x, z, yaw: Math.random() * 6.28, mode: "wander", wT: 1 + Math.random() * 3, tx: x, tz: z, phase: 0, wag: 0, happy: 0.3, pet: 0, follow: false, rode: false, stick: null, fetchT: 0, bark: 0, sniff: Math.random() * 7 };
        const g = makeDogMesh(d); g.position.set(x, 0, z); scene.add(g); shadowify(g, true, false); d.g = g;
        d.prop = { kind: "dog", x, z, yaw: 0, dog: d, name: d.name, hint: "Pet " + d.name }; props.push(d.prop);
        dogs.push(d);
      });
      if (DOG_GLB) loadGLB(DOG_GLB).then((src) => { lowify(src); dogs.forEach((d) => { const m = normModel(src, DOG_LEN), box = new T.Box3().setFromObject(m); m.position.y -= box.min.y; d.g.children.slice().forEach((c) => d.g.remove(c)); d.g.add(m); d.g.userData = { body: m, head: null, legs: [], tail: null }; shadowify(d.g, true, false); }); }).catch(() => {});
    }
    function dogBark(d) { if (d.bark > 0) return; d.bark = 1.5; tone([440, 330], 0.07, 0.05); setTimeout(() => tone([470, 350], 0.07, 0.05), 140); }
    function dogDo(a) {
      const p = shopOpen; closeShop(); const d = p && p.dog; if (!d) return;
      if (a === "pet") {
        d.pet = 1.6; d.happy = Math.min(1, d.happy + 0.3); d.mode = d.follow ? "follow" : "sit"; dogBark(d);
        puffHearts(d.x, 1.6, d.z, 5); pset.pets = (pset.pets || 0) + 1; pdone("dog"); setHealth(Math.min(100, health + 5)); flash("\u2764 You pet " + d.name + "  +5 health");
        toast("messages", d.name, DOG_LINES[Math.floor(Math.random() * DOG_LINES.length)].replace("{n}", d.name) + " \u{1F415}"); saveP();
      } else if (a === "treat") {
        if (ps.cash < 2) return flash("A dog biscuit costs $2"); setCash(ps.cash - 2, "Dog biscuit"); d.happy = 1; d.pet = 1.2; d.mode = d.follow ? "follow" : "sit"; dogBark(d);
        puffHearts(d.x, 1.6, d.z, 3); tone([300, 220], 0.08, 0.04); toast("messages", d.name, d.name + " takes the biscuit very gently, then crunches it in one bite. \u{1F9B4}");
      } else if (a === "fetch") {
        if (d.stick) return;
        let sx = 0, sz = 0, ok = false;
        for (const dist of [9, 7, 5, 3]) { const x = player.pos.x + Math.sin(player.yaw) * dist, z = player.pos.z + Math.cos(player.yaw) * dist; if (!nearestBlocked(x, z)) { sx = x; sz = z; ok = true; break; } }
        if (!ok) return flash("No room to throw here");
        const st = new T.Mesh(new T.CapsuleGeometry(0.06, 0.7, 4, 6), pedMat(0x7c4a1e)); st.rotation.z = Math.PI / 2; st.position.set(player.pos.x, 2.2, player.pos.z); scene.add(st);
        d.stick = { m: st, x: sx, z: sz, t: 0, air: true, x0: player.pos.x, z0: player.pos.z }; d.mode = "fetch"; d.fetchT = 0; dogBark(d); flash("\u{1FAB5} Fetch, " + d.name + "!");
      } else if (a === "follow") {
        d.follow = !d.follow; d.rode = false;
        if (d.follow) { d.mode = "follow"; dogBark(d); toast("messages", d.name, d.name + " is coming with you! \u{1F43E}"); }
        else { d.mode = "wander"; d.wT = 0; toast("messages", d.name, d.name + " flops down for a nap. Come back any time."); }
      }
    }
    function dogStep(d, nx, nz) { if (!nearestBlocked(nx, nz)) { d.x = nx; d.z = nz; return true; } if (!nearestBlocked(nx, d.z)) { d.x = nx; return true; } if (!nearestBlocked(d.x, nz)) { d.z = nz; return true; } return false; }
    function updateDogs(dt) {
      dogs.forEach((d) => {
        const g = d.g, u = g.userData, pd = Math.hypot(player.pos.x - d.x, player.pos.z - d.z);
        d.bark = Math.max(0, d.bark - dt); d.pet = Math.max(0, d.pet - dt); d.happy = Math.max(0, d.happy - dt * 0.004); d.sniff += dt;
        let spd = 0, sit = false;
        if (d.stick) {   // fetch: the stick flies, the dog chases it and brings it back
          const s = d.stick; s.t += dt;
          if (s.air) { const k = Math.min(1, s.t / 0.9); s.m.position.set(s.x0 + (s.x - s.x0) * k, 2.2 + Math.sin(k * Math.PI) * 3 - k * 1.9, s.z0 + (s.z - s.z0) * k); s.m.rotation.x += dt * 9; if (k >= 1) { s.air = false; s.m.position.y = 0.3; } }
          else if (!s.held) { const dd = Math.hypot(s.x - d.x, s.z - d.z); if (dd > 1.1) { spd = 8; const a = Math.atan2(s.x - d.x, s.z - d.z); d.yaw = a; dogStep(d, d.x + Math.sin(a) * spd * dt, d.z + Math.cos(a) * spd * dt); } else { s.held = true; scene.remove(s.m); u.head && u.head.add(s.m); s.m.position.set(0, -0.12, 0.6); s.m.rotation.set(0, 0, Math.PI / 2); } }
          else { if (pd > 2.4) { spd = 8; const a = Math.atan2(player.pos.x - d.x, player.pos.z - d.z); d.yaw = a; if (!dogStep(d, d.x + Math.sin(a) * spd * dt, d.z + Math.cos(a) * spd * dt) && s.t > 20) { d.x = player.pos.x + 2; d.z = player.pos.z; } }
            else { u.head && u.head.remove(s.m); s.m.geometry.dispose(); d.stick = null; d.happy = Math.min(1, d.happy + 0.4); d.pet = 1; pset.fetches = (pset.fetches || 0) + 1; pdone("fetch"); puffHearts(d.x, 1.6, d.z, 3); dogBark(d);
              flash("\u{1F415} " + d.name + " brought the stick back!"); d.mode = d.follow ? "follow" : "sit"; saveP(); } }
          if (s.t > 40 && d.stick) { if (s.held) u.head && u.head.remove(s.m); else scene.remove(s.m); d.stick = null; d.mode = d.follow ? "follow" : "wander"; }
        } else if (d.follow) {
          if (inCar || inPlane) { g.visible = false; d.rode = true; d.prop.x = d.prop.z = 9999; return; }
          if (d.rode || pd > 60) { d.rode = false; for (const da of [2.4, -2.4, Math.PI, 1.2, -1.2]) { const x = player.pos.x + Math.sin(player.yaw + da) * 3, z = player.pos.z + Math.cos(player.yaw + da) * 3; if (!nearestBlocked(x, z)) { d.x = x; d.z = z; break; } } }
          if (pd > 3.2 && !cine.active && d.pet <= 0) { spd = Math.min(13, pd * 2.4); const a = Math.atan2(player.pos.x - d.x, player.pos.z - d.z); d.yaw = a; if (!dogStep(d, d.x + Math.sin(a) * spd * dt, d.z + Math.cos(a) * spd * dt) && pd > 14) d.rode = true; }
          else { d.yaw = Math.atan2(player.pos.x - d.x, player.pos.z - d.z); sit = pd < 3.2 && d.pet > 0; }
        } else if (pd < 7 && !inCar && !inPlane && !cine.active) {   // runs over to say hi, then sits and wags
          if (d.mode !== "sit" && d.mode !== "come") { d.mode = "come"; dogBark(d); }
          d.yaw = Math.atan2(player.pos.x - d.x, player.pos.z - d.z);
          const mx = (d.x + player.pos.x) / 2, mz = (d.z + player.pos.z) / 2;   // a wall in between: just sit and wag instead of running in place
          if (pd > 2.3 && !nearestBlocked(mx, mz)) { d.mode = "come"; spd = 5; const ox = d.x, oz = d.z; dogStep(d, d.x + Math.sin(d.yaw) * spd * dt, d.z + Math.cos(d.yaw) * spd * dt); if (Math.hypot(d.x - ox, d.z - oz) < spd * dt * 0.3) { spd = 0; d.mode = "sit"; sit = true; } } else { d.mode = "sit"; sit = true; }
        } else {   // wanders around its home spot
          if (d.mode !== "wander") { d.mode = "wander"; d.wT = 0.5; }
          d.wT -= dt; if (d.wT <= 0) { d.wT = 3 + Math.random() * 5; const a = Math.random() * 6.28, r = Math.random() * d.r; d.tx = d.hx + Math.sin(a) * r; d.tz = d.hz + Math.cos(a) * r; }
          const td = Math.hypot(d.tx - d.x, d.tz - d.z);
          if (td > 0.5) { spd = 2.2; const a = Math.atan2(d.tx - d.x, d.tz - d.z); d.yaw += Math.atan2(Math.sin(a - d.yaw), Math.cos(a - d.yaw)) * Math.min(1, dt * 6); if (!dogStep(d, d.x + Math.sin(d.yaw) * spd * dt, d.z + Math.cos(d.yaw) * spd * dt)) d.wT = 0; }
        }
        g.visible = true; g.position.set(d.x, 0, d.z); g.rotation.y = d.yaw; d.prop.x = d.x; d.prop.z = d.z;
        if (!u.legs.length) return;   // a swapped-in GLB has no built-in limbs to animate
        d.phase += dt * spd * 1.7; const sw = spd ? Math.sin(d.phase) * (spd > 4 ? 0.9 : 0.55) : 0;
        u.legs[0].rotation.x = sw; u.legs[3].rotation.x = sw; u.legs[1].rotation.x = -sw; u.legs[2].rotation.x = -sw;
        const wagRate = d.pet > 0 ? 22 : sit || d.mode === "come" || d.follow ? 12 : 5; d.wag += dt * wagRate; u.tail.rotation.y = Math.sin(d.wag) * (d.pet > 0 ? 0.9 : 0.5); u.tail.rotation.x = -0.9 + (d.happy > 0.6 ? 0.3 : 0);
        const bob = spd ? Math.abs(Math.sin(d.phase)) * (spd > 4 ? 0.16 : 0.06) : 0;
        if (sit) { u.body.rotation.x = -0.35; u.body.position.y = 0.72; u.legs[2].rotation.x = -1.3; u.legs[3].rotation.x = -1.3; }
        else { u.body.rotation.x = 0; u.body.position.y = 0.95 + bob; }
        const sniffing = !spd && !sit && d.mode === "wander" && Math.sin(d.sniff * 0.7) > 0.6;
        u.head.rotation.x = d.pet > 0 ? -0.25 + Math.sin(d.pet * 14) * 0.08 : sniffing ? 0.55 : spd > 4 ? 0.15 : 0;
        u.head.rotation.z = d.pet > 0 ? 0.3 : 0;
      });
    }
    function updateSnake(dt) { if (!snake.g) return; const near = Math.hypot(player.pos.x - snake.g.position.x, player.pos.z - snake.g.position.z) < 30 || (cine.active && cine.mode === "feed"); if (!near) return; snakeT += dt * (cine.active && cine.mode === "feed" ? 1.6 : 0.6); buildSnakeBody(snakeT); }
    const SNAKE_FACTS = ["Noodle is a corn snake. Corn snakes are gentle and don't have venom.", "Snakes smell with their tongues! That's why Noodle keeps flicking it.", "Noodle only eats about once a week. Snakes digest really slowly.",
      "Snakes don't have eyelids, so Noodle sleeps with eyes open.", "Corn snakes can live 20 years. Noodle's going to be around a while!"];
    function snakeDo(a) {
      closeShop();
      if (a === "pet") { toast("messages", "Noodle", "Noodle flicks its tongue at you. In snake, that means 'hi'. \u{1F40D}"); tone([660, 880], 0.05, 0.03); }
      else if (a === "name") { sayLine("Narrator", SNAKE_FACTS[Math.floor(Math.random() * SNAKE_FACTS.length)]); }
      else if (a === "feed") { if (ps.cash < 5) return flash("A treat costs $5"); setCash(ps.cash - 5, "Snake food"); startCine("feed", 4.6); snake.lunge = 0;
        const t = new T.Mesh(new T.CapsuleGeometry(0.07, 0.16, 4, 8), new T.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.6 })); t.rotation.z = Math.PI / 2; t.position.set(-0.6, 3.3, 0); snake.g.add(t); snake.treat = t; }
    }
    function updateFeed() {
      const t = cine.t, g = snake.g, cx = g.position.x, cz = g.position.z; camera.position.set(cx - 3.6, 3.2, cz + 1.4); camera.lookAt(cx, 2.1, cz);
      if (snake.treat) { snake.treat.position.y = Math.max(1.86, 3.3 - Math.max(0, t - 0.4) * 3); if (t > 1.7) { snake.lunge = Math.min(1, (t - 1.7) * 6); } if (t > 2.05) { g.remove(snake.treat); snake.treat = null; tone([200, 150], 0.1, 0.06); } }
      else if (t > 2.4) snake.lunge = Math.max(0, snake.lunge - 0.03);
    }
    function endFeed() { if (snake.treat) { snake.g.remove(snake.treat); snake.treat = null; } snake.lunge = 0; pset.snakeFed = gameMin(); pdone("snake"); saveP(); flash("Noodle loved it! \u{1F40D}\u2764"); }
    // ---- crash on the bed after a long day: the blanket dents and crinkles where you land
    let sleepS = null;
    function bedCrash() {
      if (cine.active) return; const b = makePed(0x15803d, { skin: 0xd9a066, hair: 0x1f1410, pants: 0x1f2937, longHair: false }); scene.add(b); shadowify(b, true, false);
      sleepS = { b, landed: false, faded: false, woke: false };
      b.position.set(HOME.x + 2.6, 0, HOME.z + 2.4); b.rotation.y = Math.PI / 2; player.pos.set(HOME.x + 2.6, 0, HOME.z + 2.4); if (char) char.visible = false;
      startCine("sleep", 8); titleEl.textContent = "LONG DAY"; subEl.textContent = ""; sceneCut(true);
    }
    function updateSleep() {
      const S = sleepS; if (!S) return; const t = cine.t, b = S.b, bx = HOME.x + 6.4, bz = HOME.z + 2.4;
      if (char) char.visible = false;
      const k = clamp((t - 0.9) / 0.55, 0, 1), fall = k * k;   // gravity: slow, then fast
      b.rotation.set(0, Math.PI / 2, 0); b.rotateX(fall * Math.PI / 2 * 0.98); b.position.set(HOME.x + 2.6 + fall * 1.2, fall * 1.12 + (S.landed ? Math.max(0, Math.sin((t - 1.45) * 12) * 0.12 * Math.exp(-(t - 1.45) * 4)) : 0), bz);
      const u = b.userData; if (t < 0.9) { u.armL.rotation.x = u.armR.rotation.x = Math.sin(t * 3) * 0.1; } else { u.armL.rotation.z = -fall * 1.2; u.armR.rotation.z = fall * 1.2; }
      if (t > 1.45 && !S.landed) { S.landed = true; blanket.ix = (HOME.x + 2.6 + 1.2 + 2.0) - blanket.mesh.position.x; blanket.iz = bz - blanket.mesh.position.z; blanket.target = 0.16; blanket.v = -1.6; blanket.t = 0; tone([110, 80], 0.12, 0.08); shake = Math.max(shake, 0.15); titleEl.textContent = ""; }
      const cp = t < 1.6 ? [bx - 6, 5.2, bz + 7] : [bx - 3.4 + (t - 1.6) * 0.3, 7.5 + (t - 1.6) * 0.4, bz + 3.2]; camera.position.lerp(new T.Vector3(...cp), 0.08); camera.lookAt(bx - 1, 1.4, bz);
      if (t > 2.6 && t < 5) { titleEl.textContent = "z" + " z".repeat(Math.min(3, Math.floor((t - 2.6) * 1.5))); }
      fadeEl.classList.toggle("on", t > 4.6 && t < 6.6);
      if (t > 5.6 && !S.woke) { S.woke = true; pset.clock = 7 * 60; setHealth(100); titleEl.textContent = "GOOD MORNING"; subEl.textContent = fmtTime(pset.clock); pdone("sleep"); }
    }
    function endSleep() { const S = sleepS; sleepS = null; fadeEl.classList.remove("on"); sceneCut(false); if (S) scene.remove(S.b); blanket.target = 0; if (char) char.visible = true;
      player.pos.set(HOME.x + 2.4, 0, HOME.z + 2.4); player.yaw = -Math.PI / 2; if (pset.clock > 8 * 60) pset.clock = 7 * 60; setHealth(100); saveP(); flash("Rested! Full health \u2600\uFE0F"); }
    function updateBlanket(dt) {
      const B = blanket; if (!B.mesh) return; const k = 60, c = 7; B.v += (-(B.d - B.target) * k - B.v * c) * dt; B.d += B.v * dt; B.t += dt;
      if (Math.abs(B.d) < 0.002 && Math.abs(B.v) < 0.002 && B.target === 0) { if (B.flat) return; B.flat = true; } else B.flat = false;
      const pos = B.mesh.geometry.attributes.position, a = pos.array, base = B.base;
      for (let i = 0; i < a.length; i += 3) { const x = base[i], y = base[i + 1], dx = x - B.ix, dy = -y - B.iz, r2 = (dx * dx) / 2.2 + (dy * dy) / 5.5, dent = Math.exp(-r2);
        const r = Math.sqrt(dx * dx + dy * dy), wr = Math.sin(r * 8 - Math.atan2(dy, dx) * 3) * 0.03 * Math.exp(-r2 * 0.35) * Math.min(1, Math.abs(B.d) * 4);
        a[i + 2] = base[i + 2] - B.d * dent + wr + Math.sin(x * 3 + y * 2) * 0.01; }
      pos.needsUpdate = true; B.mesh.geometry.computeVertexNormals();
    }

    // ==================== GameBox: a console for the safe house, with a game called Sky Hopper ====================
    const arc = { open: false, cv: null, x: null, raf: 0, t: 0, last: 0, score: 0, over: false, started: false, y: 0, vy: 0, obs: [], gems: [], spd: 0, next: 0, clouds: [], dbl: true, boxMesh: null, flash: 0 };
    const arcEl = document.createElement("div"); arcEl.className = "gta-arcade"; arcEl.hidden = true; arcEl.tabIndex = -1;
    arcEl.innerHTML = '<div class="ga-box"><div class="ga-top"><b>\u{1F3AE} GameBox \u00b7 Sky Hopper</b><span class="ga-best"></span><button class="ga-x" aria-label="Close">\u2715</button></div><canvas width="640" height="360"></canvas><div class="ga-help">Tap, click or press Space to jump (you can double-jump!). Grab the gems, dodge the spikes and birds. Esc to quit.</div></div>';
    host.appendChild(arcEl); arc.cv = arcEl.querySelector("canvas"); arc.x = arc.cv.getContext("2d");
    arcEl.querySelector(".ga-x").addEventListener("click", (e) => { e.stopPropagation(); closeArcade(); });
    arc.cv.addEventListener("pointerdown", (e) => { e.preventDefault(); arcKey(" "); });
    arcEl.addEventListener("keydown", (e) => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; arcKey(k); e.preventDefault(); e.stopPropagation(); });
    function buildConsole() {
      props.push({ kind: "arcade", x: HOME.x - 5.5, z: HOME.z - 5.4, yaw: 0 });
      if (pset.console) showConsole();
    }
    function showConsole() {
      if (arc.boxMesh) return; const g = new T.Group(); g.position.set(HOME.x - 5.5, 0, HOME.z - 5.9); scene.add(g); arc.boxMesh = g;
      wbox(g, 2.4, 0.9, 0.9, 0, 0.45, 0, 0x3f2a1d); wbox(g, 1.1, 0.25, 0.7, 0, 1.03, 0, 0x111827, { metal: 0.3, rough: 0.3 });
      const led = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 0.02), glowMat(0x22d3ee, 1.6)); led.position.set(0, 1.0, 0.36); g.add(led);
      [-0.35, 0.35].forEach((dx) => { const pad = wbox(g, 0.5, 0.1, 0.3, dx + 0.6, 0.95, 0.2, 0xe5e7eb); pad.rotation.y = dx * 0.6; });
      shadowify(g);
    }
    function openArcade() {
      if (!pset.console) { flash("Buy a GameBox at the Corner Mart first \u{1F3AE}"); return; }
      if (phoneOpen) togglePhone(false); arc.open = true; arcEl.hidden = false; host.classList.add("shop-open"); keys.w = keys.a = keys.s = keys.d = false;
      arcReset(); arc.started = false; arc.last = 0; cancelAnimationFrame(arc.raf); arc.raf = requestAnimationFrame(arcLoop); try { arcEl.focus({ preventScroll: true }); } catch (_) {}
      tone([392, 523, 659, 784], 0.07, 0.04); pdone("console");
    }
    function closeArcade() { if (!arc.open) return; arc.open = false; arcEl.hidden = true; cancelAnimationFrame(arc.raf); host.classList.remove("shop-open"); last = 0; try { dom.focus({ preventScroll: true }); } catch (_) {} }
    function arcReset() { arc.y = 0; arc.vy = 0; arc.obs = []; arc.gems = []; arc.score = 0; arc.over = false; arc.spd = 260; arc.next = 1.2; arc.t = 0; arc.dbl = true; arc.dist = 0;
      arc.clouds = Array.from({ length: 6 }, (_, i) => ({ x: i * 120 + Math.random() * 60, y: 30 + Math.random() * 90, s: 0.6 + Math.random() * 0.6 })); }
    function arcKey(k) {
      if (k === "Escape" || k === "e" || k === "Backspace") return closeArcade();
      if (k !== " " && k !== "ArrowUp" && k !== "w" && k !== "Enter") return;
      if (arc.over) { if (arc.t > 0.6) { arcReset(); arc.started = true; } return; }
      if (!arc.started) { arc.started = true; }
      if (arc.y <= 0.01) { arc.vy = 620; arc.dbl = true; tone([523, 784], 0.04, 0.03); }
      else if (arc.dbl) { arc.vy = 520; arc.dbl = false; tone([659, 988], 0.04, 0.03); }
    }
    const GROUND = 300;
    function arcLoop(now) {
      if (!arc.open) return; arc.raf = requestAnimationFrame(arcLoop);
      const dt = Math.min(0.05, arc.last ? (now - arc.last) / 1000 : 0.016); arc.last = now; arc.t += dt;
      if (arc.started && !arc.over) arcStep(dt);
      arcDraw();
    }
    function arcStep(dt) {
      arc.spd += dt * 9; arc.dist += arc.spd * dt;
      arc.vy -= 1700 * dt; arc.y = Math.max(0, arc.y + arc.vy * dt); if (arc.y === 0) arc.vy = Math.max(0, arc.vy);
      arc.next -= dt;
      if (arc.next <= 0) {
        const r = Math.random(), lvl = Math.min(1, arc.score / 40);
        if (r < 0.55) arc.obs.push({ k: "spike", x: 680, w: 26 + (Math.random() < lvl * 0.6 ? 30 : 0), h: 34 });
        else if (r < 0.8) arc.obs.push({ k: "bird", x: 680, y: 60 + Math.random() * 70, w: 40, h: 24, ph: 0 });
        else arc.obs.push({ k: "wall", x: 680, w: 30, h: 64 + lvl * 26 });
        if (Math.random() < 0.6) arc.gems.push({ x: 720 + Math.random() * 80, y: 40 + Math.random() * 120 });
        arc.next = Math.max(0.62, 1.35 - lvl * 0.55) + Math.random() * 0.6;
      }
      const px = 110, pw = 34, ph = 44, py = GROUND - arc.y;   // player box: px..px+pw, py-ph..py
      arc.obs.forEach((o) => { o.x -= arc.spd * dt; if (o.k === "bird") o.ph += dt * 10;
        const top = o.k === "bird" ? GROUND - o.y - o.h : GROUND - o.h, bot = o.k === "bird" ? GROUND - o.y : GROUND;
        if (px + pw - 6 > o.x + 4 && px + 6 < o.x + o.w - 4 && py - 4 > top + 4 && py - ph + 4 < bot) arcOver();
        if (!o.passed && o.x + o.w < px) { o.passed = true; arc.score += 1; } });
      arc.gems.forEach((g) => { g.x -= arc.spd * dt; if (!g.got && Math.abs(g.x - (px + pw / 2)) < 26 && Math.abs((GROUND - g.y) - (py - ph / 2)) < 32) { g.got = true; arc.score += 3; arc.flash = 0.25; tone([1047, 1319], 0.04, 0.03); } });
      arc.obs = arc.obs.filter((o) => o.x > -80); arc.gems = arc.gems.filter((g) => g.x > -40 && !g.got);
      arc.clouds.forEach((c) => { c.x -= arc.spd * dt * 0.2 * c.s; if (c.x < -100) { c.x = 700; c.y = 30 + Math.random() * 90; } });
      arc.flash = Math.max(0, arc.flash - dt);
    }
    function arcOver() {
      arc.over = true; arc.t = 0; tone([330, 247, 165], 0.12, 0.05);
      if (arc.score > (pset.hiscore || 0)) { pset.hiscore = arc.score; saveP(); }
      if (arc.score >= 30) pdone("arcade");
    }
    function arcDraw() {
      const x = arc.x, W = 640, H = 360, s = arc.dist;
      const sky = x.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#38bdf8"); sky.addColorStop(1, "#bae6fd"); x.fillStyle = sky; x.fillRect(0, 0, W, H);
      x.fillStyle = "#fde047"; x.beginPath(); x.arc(560, 60, 30, 0, 7); x.fill();
      x.fillStyle = "rgba(255,255,255,.9)"; arc.clouds.forEach((c) => { x.beginPath(); x.ellipse(c.x, c.y, 40 * c.s, 14 * c.s, 0, 0, 7); x.ellipse(c.x + 22 * c.s, c.y - 8 * c.s, 26 * c.s, 14 * c.s, 0, 0, 7); x.fill(); });
      for (let i = 0; i < 4; i++) { const hx = ((i * 220 - s * 0.35) % 880 + 880) % 880 - 120; x.fillStyle = "#4ade80"; x.beginPath(); x.ellipse(hx, GROUND + 10, 150, 70, 0, Math.PI, 0); x.fill(); }
      x.fillStyle = "#65a30d"; x.fillRect(0, GROUND, W, H - GROUND); x.fillStyle = "#4d7c0f"; for (let i = 0; i < 20; i++) { const gx = ((i * 40 - s) % 800 + 800) % 800 - 40; x.fillRect(gx, GROUND, 20, 6); }
      arc.gems.forEach((g) => { const gy = GROUND - g.y; x.fillStyle = "#a855f7"; x.beginPath(); x.moveTo(g.x, gy - 12); x.lineTo(g.x + 10, gy); x.lineTo(g.x, gy + 12); x.lineTo(g.x - 10, gy); x.fill(); x.fillStyle = "rgba(255,255,255,.7)"; x.fillRect(g.x - 3, gy - 6, 3, 5); });
      arc.obs.forEach((o) => {
        if (o.k === "spike") { x.fillStyle = "#64748b"; for (let i = 0; i < o.w; i += 13) { x.beginPath(); x.moveTo(o.x + i, GROUND); x.lineTo(o.x + i + 6.5, GROUND - o.h); x.lineTo(o.x + i + 13, GROUND); x.fill(); } }
        else if (o.k === "wall") { x.fillStyle = "#b45309"; x.fillRect(o.x, GROUND - o.h, o.w, o.h); x.fillStyle = "#92400e"; for (let j = 0; j < o.h; j += 16) x.fillRect(o.x, GROUND - o.h + j, o.w, 2); }
        else { const by = GROUND - o.y - o.h / 2, f = Math.sin(o.ph) * 10; x.fillStyle = "#1e293b"; x.beginPath(); x.ellipse(o.x + 20, by, 16, 9, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(o.x + 12, by); x.lineTo(o.x + 22, by - 8 - f); x.lineTo(o.x + 28, by); x.fill(); x.fillStyle = "#f59e0b"; x.beginPath(); x.moveTo(o.x + 4, by); x.lineTo(o.x - 4, by + 2); x.lineTo(o.x + 4, by + 4); x.fill(); }
      });
      // the hopper: a little round hero with a cape
      { const px = 110, py = GROUND - arc.y, run = arc.started && !arc.over && arc.y === 0 ? Math.sin(arc.dist / 18) : 0;
        x.fillStyle = "#ef4444"; x.beginPath(); x.moveTo(px + 6, py - 38); x.lineTo(px - 14 - Math.abs(run) * 6, py - 22 + run * 4); x.lineTo(px + 8, py - 18); x.fill();
        x.fillStyle = "#1d4ed8"; x.fillRect(px + 6, py - 14, 8, 14 + run * 2); x.fillRect(px + 20, py - 14, 8, 14 - run * 2);
        x.fillStyle = "#facc15"; x.beginPath(); x.arc(px + 17, py - 26, 17, 0, 7); x.fill();
        x.fillStyle = "#111"; x.beginPath(); x.arc(px + 24, py - 30, 3, 0, 7); x.fill(); x.fillRect(px + 20, py - 21, 8, 2); }
      if (arc.flash > 0) { x.fillStyle = "rgba(255,255,255," + arc.flash + ")"; x.fillRect(0, 0, W, H); }
      x.fillStyle = "#0f172a"; x.font = "bold 26px system-ui"; x.textAlign = "left"; x.fillText("Score " + arc.score, 16, 34);
      x.textAlign = "center";
      if (!arc.started) { x.fillStyle = "rgba(15,23,42,.6)"; x.fillRect(120, 110, 400, 110); x.fillStyle = "#fff"; x.font = "bold 34px system-ui"; x.fillText("SKY HOPPER", 320, 155); x.font = "18px system-ui"; x.fillText("Tap or press Space to start", 320, 192); }
      if (arc.over) { x.fillStyle = "rgba(15,23,42,.7)"; x.fillRect(120, 100, 400, 140); x.fillStyle = "#fff"; x.font = "bold 34px system-ui"; x.fillText("GAME OVER", 320, 145); x.font = "20px system-ui"; x.fillText("Score " + arc.score + "  \u00b7  Best " + (pset.hiscore || 0), 320, 180); x.font = "16px system-ui"; x.fillText(arc.t > 0.6 ? "Tap to play again" : "", 320, 215); }
      arcEl.querySelector(".ga-best").textContent = "Best " + (pset.hiscore || 0);
    }

    // ==================== sports: Putt Palace mini golf and the stadium field-goal challenge ====================
    const sport = { on: false, kind: null, aim: 0, aimDir: 0, stage: 0, pw: 0, pwT: 0, wait: 0, el: null };
    const G0 = [132, -132], ST0 = [132, 88];
    // three holes: each lane is a strip of green with walls; the ball rolls with friction and bounces off everything
    const HOLES = [
      { x: -10, tee: [-10, -11], cup: [-10, 8], par: 2, blocks: [] },
      { x: 0, tee: [0, -11], cup: [1.4, 8], par: 3, blocks: [[-1.2, -3, 1.8, 0.35], [1.4, 2.5, 1.6, 0.35]] },
      { x: 10, tee: [10, -11], cup: [10, 8], par: 3, blocks: [[8.1, 4.4, 0.35, 0.9], [11.9, 4.4, 0.35, 0.9]], spin: { x: 10, z: -1, len: 4.6, w: 1.4 } },
    ];
    const GLANE = { hw: 3, z0: -13, z1: 10.5 }, BALL_R = 0.17, GREEN_Y = 0.12;
    const golf = { hole: 0, strokes: 0, total: 0, bx: 0, bz: 0, vx: 0, vz: 0, ball: null, flag: null, line: null, spinners: [], sunk: 0, scores: [], putter: null, lastX: 0, lastZ: 0 };
    function buildGolf() {
      const [gx, gz] = G0; wground(gx, gz, 32, 32, 0x86efac);
      const g = new T.Group(); g.position.set(gx, 0, gz); scene.add(g); golf.g = g;
      const turf = new T.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.95 }), turfLo = new T.MeshLambertMaterial({ color: 0x16a34a });
      HOLES.forEach((H, i) => {
        const len = GLANE.z1 - GLANE.z0, cz = (GLANE.z0 + GLANE.z1) / 2;
        const m = new T.Mesh(new T.BoxGeometry(GLANE.hw * 2, GREEN_Y * 2, len), turfLo); m.position.set(H.x, 0, cz); g.add(m); dual(m, turf); m.receiveShadow = true;
        [[-1, 0], [1, 0]].forEach(([sx]) => wbox(g, 0.3, 0.5, len + 0.3, H.x + sx * (GLANE.hw + 0.15), 0.25, cz, 0xb45309));
        [GLANE.z0 - 0.15, GLANE.z1 + 0.15].forEach((z) => wbox(g, GLANE.hw * 2 + 0.6, 0.5, 0.3, H.x, 0.25, z, 0xb45309));
        H.blocks.forEach(([bx, bz, hw, hd]) => wbox(g, hw * 2, 0.6, hd * 2, bx, 0.3, bz, i === 1 ? 0xf472b6 : 0x60a5fa));
        // cup + flag
        const cup = new T.Mesh(new T.CircleGeometry(0.3, 20), new T.MeshBasicMaterial({ color: 0x0a0a0a })); cup.rotation.x = -Math.PI / 2; cup.position.set(H.cup[0], GREEN_Y + 0.005, H.cup[1]); g.add(cup);
        const pole = wbox(g, 0.05, 2.4, 0.05, H.cup[0], 1.3, H.cup[1], 0xf8fafc); const fl = new T.Mesh(new T.PlaneGeometry(0.8, 0.5), new T.MeshBasicMaterial({ color: [0xef4444, 0xfacc15, 0x3b82f6][i], side: T.DoubleSide })); fl.position.set(H.cup[0] + 0.4, 2.25, H.cup[1]); g.add(fl); H.flagM = fl; H.pole = pole;
        // tee mat + hole number
        wbox(g, 1.4, 0.04, 1.4, H.tee[0], GREEN_Y + 0.02, H.tee[1], 0x14532d);
        const num = new T.Mesh(new T.PlaneGeometry(1.6, 1.6), new T.MeshBasicMaterial({ map: signTex("" + (i + 1), "#ffffff", "#14532d"), transparent: true })); num.position.set(H.x, 1.6, GLANE.z0 - 0.4); num.rotation.y = Math.PI; g.add(num);
        if (H.spin) { const sp = new T.Group(); sp.position.set(H.spin.x, 0, H.spin.z); g.add(sp); wbox(sp, H.spin.len, 0.5, 0.25, 0, 0.45, 0, 0xfbbf24); wbox(sp, 0.5, 1.2, 0.5, 0, 0.6, 0, 0x7c2d12); H.spinM = sp; H.ang = 0; }
      });
      // clubhouse booth on the corner by the streets
      { const bx = -13.5, bz = 13.5; wbox(g, 3.6, 3, 2.6, bx, 1.5, bz + 0.4, 0xfef3c7); wbox(g, 4, 0.4, 3, bx, 3.2, bz + 0.4, 0x15803d);
        const sign = new T.Mesh(new T.PlaneGeometry(7, 1.2), glowMat(0xffffff, 1.2, { map: signTex("PUTT PALACE \u26F3", "#15803d", "#fef08a") })); sign.position.set(-6, 4.2, 15.6); g.add(sign); wbox(g, 0.2, 4.2, 0.2, -9.2, 2.1, 15.6, 0x14532d); wbox(g, 0.2, 4.2, 0.2, -2.8, 2.1, 15.6, 0x14532d);
        props.push({ kind: "golf", x: gx + bx, z: gz + bz - 1.2, yaw: -Math.PI * 0.75 }); }
      golf.ball = new T.Mesh(new T.SphereGeometry(BALL_R, 16, 12), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })); golf.ball.castShadow = true; golf.ball.visible = false; scene.add(golf.ball);
      { const pts = []; for (let i = 0; i < 12; i++) pts.push(new T.Vector3(), new T.Vector3()); const geo = new T.BufferGeometry().setFromPoints(pts); golf.line = new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); golf.line.visible = false; scene.add(golf.line); }
      golf.putter = new T.Group(); { const sh = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 2.1, 6), new T.MeshStandardMaterial({ color: 0x9ca3af, metalness: 0.8, roughness: 0.3 })); sh.position.y = 1.05; golf.putter.add(sh); const hd = new T.Mesh(new T.BoxGeometry(0.42, 0.12, 0.12), new T.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.4 })); hd.position.y = 0.06; golf.putter.add(hd); }
      golf.putter.visible = false; scene.add(golf.putter);
    }
    // ---- shared sports HUD: aim left/right, a power meter, one big button
    function sportHUD(on, label) {
      if (!sport.el) {
        const el = document.createElement("div"); el.className = "gta-sport"; el.innerHTML = '<div class="sp-info"></div><div class="sp-row"><button class="sp-aim" data-aim="-1">\u25C0</button><div class="sp-meter"><i></i></div><button class="sp-aim" data-aim="1">\u25B6</button></div><div class="sp-row"><button class="sp-go">PUTT</button><button class="sp-quit">Quit</button></div><div class="sp-keys">A / D or \u25C0 \u25B6 to aim \u00b7 Space or the big button: start power, then tap again to hit</div>';
        host.appendChild(el); sport.el = el;
        el.querySelectorAll(".sp-aim").forEach((b) => { const d = +b.dataset.aim; b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); sport.aimDir = d; }); ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, () => { if (sport.aimDir === d) sport.aimDir = 0; })); });
        el.querySelector(".sp-go").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); sport.hold = true; sportAct(); });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => el.querySelector(".sp-go").addEventListener(ev, () => { sport.hold = false; }));
        el.querySelector(".sp-quit").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); endSport(true); });
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
      }
      sport.el.hidden = !on; host.classList.toggle("in-sport", on); if (label) sport.el.querySelector(".sp-go").textContent = label;
    }
    function sportInfo(t) { if (sport.el) sport.el.querySelector(".sp-info").innerHTML = t; }
    function sportKey(k, down) {
      if (sport.kind === "dance") return danceKey(k, down);
      if (sport.kind === "ski") { if (k === "Escape" || (k === "e" && down)) { if (down) endSport(true); return true; } return k === " " || k === "f" || k === "g" || k === "t" || k === "x"; }
      if (k === "a" || k === "ArrowLeft") { sport.aimDir = down ? -1 : (sport.aimDir === -1 ? 0 : sport.aimDir); return true; }
      if (k === "d" || k === "ArrowRight") { sport.aimDir = down ? 1 : (sport.aimDir === 1 ? 0 : sport.aimDir); return true; }
      if (!down) return k === " " || k === "Enter" || k === "e";
      if (k === " " || k === "Enter" || k === "e") { sportAct(); return true; }
      if (k === "Escape") { endSport(true); return true; }
      return k === "w" || k === "s" || k === "f";
    }
    function sportAct(force) {
      if (!sport.on || sport.wait > 0) return;
      if (sport.kind === "fish") return fishAct();
      if (sport.kind === "dance") return;
      if (sport.kind === "bowl") { if (bw.over) { bw.over = false; startBowlingAgain(); return; } if (bw.fly || bw.settle) return; }
      if (sport.kind === "ski") return;
      if (sport.kind === "golf" && Math.hypot(golf.vx, golf.vz) > 0.01) return;
      if (sport.kind === "kick" && fg.fly) return;
      if (sport.kind === "hoops" && hp.fly) return;
      if (sport.stage === 0) { sport.stage = 1; sport.pwT = 0; tone([440], 0.03, 0.02); return; }
      if (!force) sport.pw = meterVal();
      sport.stage = 0; if (sport.kind === "golf") golfHit(sport.pw); else if (sport.kind === "hoops") shootHoop(sport.pw); else if (sport.kind === "bowl") bowlThrow(sport.pw); else kickBall(sport.pw);
    }
    const meterVal = () => { const u = (sport.pwT * 0.9) % 2; return u < 1 ? u : 2 - u; };
    function startSport(kind) {
      if (inCar || cine.active || sport.on) return false; const fee = kind === "fish" || kind === "hoops" || kind === "dance" ? 0 : kind === "ski" ? 20 : 10; if (ps.cash < fee) { flash("It costs " + money(fee)); return false; }
      if (fee) setCash(ps.cash - fee, kind === "golf" ? "Putt Palace" : kind === "ski" ? "Jet ski rental" : kind === "bowl" ? "STRIKE BAY bowling" : "Stadium field goals"); sport.on = true; sport.kind = kind; sport.stage = 0; sport.aimDir = 0; sport.wait = 0; sportHUD(true, kind === "golf" ? "PUTT" : kind === "fish" ? "CAST" : kind === "ski" ? "GAS" : kind === "hoops" ? "SHOOT" : kind === "bowl" ? "BOWL" : "KICK"); sport.el.classList.toggle("ski", kind === "ski"); sport.el.classList.toggle("fish", kind === "fish"); sport.el.querySelector(".sp-keys").textContent = kind === "ski" ? "Hold GAS (or W) to go \u00b7 \u25C0 \u25B6 or A / D to steer" : kind === "fish" ? "CAST, wait for the bobber to dip, then REEL fast (Space works too)" : "\u25C0 \u25B6 or A / D to aim \u00b7 tap the big button (or Space) to start the power meter, then again to hit"; try { dom.focus({ preventScroll: true }); } catch (_) {} return true;
    }
    function endSport(quit) {
      if (!sport.on) return; const k = sport.kind; sport.on = false; sport.kind = null; sportHUD(false);
      golf.ball.visible = false; golf.line.visible = false; golf.putter.visible = false; if (fg.ball) { fg.ball.visible = false; fg.tee.visible = false; } golf.line.material.color.set(0xffffff);
      if (quit) flash(k === "golf" ? "Left the mini golf course" : k === "dance" ? "Left the dance floor" : k === "bowl" ? "Left the lane" : "Left the field");
      if (k === "dance") endDance();
      if (k === "bowl") { bw.fly = false; bw.settle = 0; bw.over = false; bw.ball.visible = false; bw.line.visible = false; resetRack(true); const [x, z] = bwL(-3, 0); player.pos.set(x, 0, z); }
      if (k === "ski") { ski.g.visible = true; ski.g.position.set(BEACH.rentX, 0, BEACH.sea + 3); ski.g.rotation.set(0, 0, 0); player.pos.set(BEACH.rentX, 0, BEACH.sea - 3); if (char) char.visible = true; }
      if (k === "hoops") { hp.ball.visible = false; player.pos.set(HOOP.x - 9, 0, HOOP.z + 3); }
      if (k === "fish") { fish.bob.visible = false; fish.line.visible = false; fish.rod.visible = false; }
      if (k === "kick") player.pos.set(ST0[0] - 15, 0, ST0[1] + 4); if (k === "golf") player.pos.set(G0[0] - 13.5, 0, G0[1] + 11);
    }
    function sportCamera(dt) {
      if (sport.kind === "dance") return danceCamera(dt);
      if (sport.kind === "bowl") return bowlCamera(dt);
      const dx = Math.sin(sport.aim), dz = Math.cos(sport.aim);
      let bx, by, bz, back = 5.2, up = 2.6;
      if (sport.kind === "ski") { const sx = ski.x, sz = ski.z, fy = Math.sin(ski.yaw), fz2 = Math.cos(ski.yaw); camera.position.lerp(new T.Vector3(sx - fy * 7, 3.2, sz - fz2 * 7), clamp(dt * 4, 0, 1)); camera.lookAt(sx + fy * 6, 0.8, sz + fz2 * 6); return; }
      if (sport.kind === "hoops") { const dx = Math.sin(sport.aim), dz = Math.cos(sport.aim), P = hp.spot; camera.position.lerp(new T.Vector3(P.x - dx * 4 + dz * 1.8, 3.3, P.z - dz * 4 - dx * 1.8), clamp(dt * 4, 0, 1)); camera.lookAt(HOOP.x - 0.4, 2.9, HOOP.z); return; }
      if (sport.kind === "fish") { const P = fish.spot; camera.position.lerp(new T.Vector3(P.x - 2.2, 3.4, P.z - 3.2), clamp(dt * 4, 0, 1)); camera.lookAt(fish.bobX, 0, fish.bobZ); return; }
      if (sport.kind === "golf") { bx = G0[0] + golf.bx; by = GREEN_Y; bz = G0[1] + golf.bz; } else { const fl = fg.fly; bx = fl ? fg.p.x : fg.spot.x; by = fl ? Math.max(0, fg.p.y - 1) : 0; bz = fl ? fg.p.z : fg.spot.z; back = fl ? 9 : 6.5; up = fl ? 3.5 : 2.4; }
      const want = new T.Vector3(bx - dx * back, by + up, bz - dz * back);
      if (sport.kind === "golf" && Math.hypot(golf.vx, golf.vz) > 0.01) { want.set(G0[0] + golf.lastX - dx * back, GREEN_Y + up + 1.2, G0[1] + golf.lastZ - dz * back); }
      camera.position.lerp(want, clamp(dt * 5, 0, 1)); camera.lookAt(bx + dx * 3, by + 0.4, bz + dz * 3);
    }
    function updateSport(dt) {
      HOLES.forEach((H) => { if (H.spinM) { H.ang += dt * 1.3; H.spinM.rotation.y = H.ang; } if (H.flagM) H.flagM.rotation.y = Math.sin(simNow() * 2 + H.x) * 0.25; });
      if (!sport.on) return;
      if (dead) { endSport(false); return; }
      if (sport.aimDir) sport.aim += sport.aimDir * dt * 1.1;
      if (sport.stage === 1) sport.pwT += dt;
      const mv = sport.stage === 1 ? meterVal() : 0; sport.el.querySelector(".sp-meter i").style.width = Math.round(mv * 100) + "%";
      if (sport.wait > 0) { sport.wait -= dt; if (sport.wait <= 0 && sport.next) { const f = sport.next; sport.next = null; f(); } }
      if (sport.kind === "golf") updateGolf(dt); else if (sport.kind === "fish") updateFish(dt); else if (sport.kind === "ski") updateSki(dt); else if (sport.kind === "hoops") updateHoops(dt); else if (sport.kind === "dance") updateDance(dt); else if (sport.kind === "bowl") { /* updateBowl runs every frame */ } else updateKicks(dt);
    }
    const simNow = () => performance.now() / 1000;
    // ---- golf
    function startGolf() { if (!startSport("golf")) return; golf.hole = 0; golf.total = 0; golf.scores = []; teeUp(); toast("messages", "Putt Palace", "3 holes. Aim, then tap PUTT twice: once to start the power meter and again to hit."); }
    function teeUp() { const H = HOLES[golf.hole]; golf.strokes = 0; golf.bx = H.tee[0]; golf.bz = H.tee[1]; golf.vx = golf.vz = 0; golf.sunk = 0; golf.lastX = golf.bx; golf.lastZ = golf.bz; sport.aim = Math.atan2(H.cup[0] - H.tee[0], H.cup[1] - H.tee[1]); golf.ball.visible = true; golf.putter.visible = true; golf.ball.scale.setScalar(1); golfInfo(); }
    function golfInfo() { const H = HOLES[golf.hole]; sportInfo(`<b>Hole ${golf.hole + 1}</b> \u00b7 Par ${H.par} \u00b7 Strokes ${golf.strokes}${golf.total ? " \u00b7 Total " + golf.total : ""}`); }
    function golfHit(p) { const sp = 1.2 + p * 14; golf.vx = Math.sin(sport.aim) * sp; golf.vz = Math.cos(sport.aim) * sp; golf.strokes++; golfInfo(); tone([1200, 900], 0.03, 0.04 + p * 0.04); if (char && actions.kick) fadeTo("idle", 0.1); }
    function updateGolf(dt) {
      const H = HOLES[golf.hole], gx = G0[0], gz = G0[1];
      if (!golf.sunk) {
        const N = 6, h = dt / N;
        for (let s = 0; s < N; s++) {
          const sp = Math.hypot(golf.vx, golf.vz); if (sp < 0.01) break;
          const dec = Math.max(0, sp - (0.9 + sp * 0.55) * h) / sp; golf.vx *= dec; golf.vz *= dec; if (Math.hypot(golf.vx, golf.vz) < 0.12) { golf.vx = golf.vz = 0; break; }
          golf.bx += golf.vx * h; golf.bz += golf.vz * h;
          // lane walls
          const minX = H.x - GLANE.hw + BALL_R, maxX = H.x + GLANE.hw - BALL_R;
          if (golf.bx < minX) { golf.bx = minX; golf.vx = Math.abs(golf.vx) * 0.75; thock(); } if (golf.bx > maxX) { golf.bx = maxX; golf.vx = -Math.abs(golf.vx) * 0.75; thock(); }
          if (golf.bz < GLANE.z0 + BALL_R) { golf.bz = GLANE.z0 + BALL_R; golf.vz = Math.abs(golf.vz) * 0.75; thock(); } if (golf.bz > GLANE.z1 - BALL_R) { golf.bz = GLANE.z1 - BALL_R; golf.vz = -Math.abs(golf.vz) * 0.75; thock(); }
          // blocks
          H.blocks.forEach(([bx, bz, hw, hd]) => { const ex = hw + BALL_R, ez = hd + BALL_R, dx = golf.bx - bx, dz = golf.bz - bz; if (Math.abs(dx) < ex && Math.abs(dz) < ez) { const px = ex - Math.abs(dx), pz = ez - Math.abs(dz); if (px < pz) { golf.bx = bx + Math.sign(dx) * ex; golf.vx = Math.sign(dx) * Math.abs(golf.vx) * 0.75; } else { golf.bz = bz + Math.sign(dz) * ez; golf.vz = Math.sign(dz) * Math.abs(golf.vz) * 0.75; } thock(); } });
          // the spinning bar pushes the ball
          if (H.spin) { const a = H.ang, ux = Math.cos(a), uz = -Math.sin(a), rx = golf.bx - H.spin.x, rz = golf.bz - H.spin.z, t = clamp(rx * ux + rz * uz, -H.spin.len / 2, H.spin.len / 2), cx = ux * t, cz = uz * t, ddx = rx - cx, ddz = rz - cz, d = Math.hypot(ddx, ddz);
            if (d < BALL_R + 0.13) { const nx = ddx / (d || 1), nz = ddz / (d || 1), om = 1.3, bvx = om * cz, bvz = -om * cx, rvx = golf.vx - bvx, rvz = golf.vz - bvz, vn = rvx * nx + rvz * nz;
              golf.bx = H.spin.x + cx + nx * (BALL_R + 0.13); golf.bz = H.spin.z + cz + nz * (BALL_R + 0.13); if (vn < 0) { golf.vx -= 1.8 * vn * nx; golf.vz -= 1.8 * vn * nz; } golf.vx += bvx * 0.4; golf.vz += bvz * 0.4; thock(); } }
          // the cup: slow enough and it drops; too fast and it lips out
          const cdx = golf.bx - H.cup[0], cdz = golf.bz - H.cup[1], cd = Math.hypot(cdx, cdz), csp = Math.hypot(golf.vx, golf.vz);
          if (cd < 0.3) { if (csp < 5.5) { golf.sunk = 1; golf.vx = golf.vz = 0; golf.bx = H.cup[0]; golf.bz = H.cup[1]; holeDone(); break; } else { golf.vx += -cdx * 4 * h * 10; golf.vz += -cdz * 4 * h * 10; } }
        }
        // six strokes is the most on any hole: then you pick up the ball and take a 7
        if (!golf.sunk && golf.strokes >= 6 && Math.hypot(golf.vx, golf.vz) < 0.01 && sport.wait <= 0) { golf.strokes = 7; golf.sunk = 0.01; golf.ball.visible = false; holeDone(); }
      }
      golf.lastX += (golf.bx - golf.lastX) * Math.min(1, dt * 3); golf.lastZ += (golf.bz - golf.lastZ) * Math.min(1, dt * 3);
      const sunkK = golf.sunk ? Math.min(1, golf.sunk) : 0; if (golf.sunk) golf.sunk += dt * 3;
      golf.ball.position.set(gx + golf.bx, GREEN_Y + BALL_R - sunkK * 0.35, gz + golf.bz); golf.ball.rotation.x += golf.vz * dt / BALL_R; golf.ball.rotation.z -= golf.vx * dt / BALL_R;
      const rolling = Math.hypot(golf.vx, golf.vz) > 0.01, dx = Math.sin(sport.aim), dz = Math.cos(sport.aim);
      // stand beside the ball, holding the putter
      const sx = gx + golf.bx - dz * 0.95 - dx * 0.2, sz = gz + golf.bz + dx * 0.95 - dz * 0.2;
      if (!rolling && !golf.sunk) { player.pos.set(sx, 0, sz); player.yaw = Math.atan2(dz, -dx) * 0 + Math.atan2(gx + golf.bx - sx, gz + golf.bz - sz); }
      const swing = sport.stage === 1 ? -meterVal() * 0.7 : 0;
      golf.putter.visible = !rolling && !golf.sunk; golf.putter.position.set(gx + golf.bx - dx * (0.28 - swing), 0.12, gz + golf.bz - dz * (0.28 - swing)); golf.putter.rotation.set(0, sport.aim, 0); golf.putter.rotateX(swing * 0.6); golf.putter.rotateZ(-0.35);
      // aim line
      golf.line.visible = !rolling && !golf.sunk; if (golf.line.visible) { const a = golf.line.geometry.attributes.position.array, L = 1 + (sport.stage === 1 ? meterVal() : 0.4) * 5; for (let i = 0; i < 12; i++) { const t0 = 0.35 + (i / 12) * L, t1 = t0 + L / 30; a[i * 6] = gx + golf.bx + dx * t0; a[i * 6 + 1] = GREEN_Y + 0.05; a[i * 6 + 2] = gz + golf.bz + dz * t0; a[i * 6 + 3] = gx + golf.bx + dx * t1; a[i * 6 + 4] = GREEN_Y + 0.05; a[i * 6 + 5] = gz + golf.bz + dz * t1; } golf.line.geometry.attributes.position.needsUpdate = true; golf.line.material.color.set(sport.stage === 1 ? 0xfacc15 : 0xffffff); }
    }
    let thockT = 0; function thock() { const n = performance.now(); if (n - thockT < 90) return; thockT = n; tone([300], 0.02, 0.03); }
    function holeDone() {
      const H = HOLES[golf.hole], d = golf.strokes - H.par, word = golf.strokes === 7 ? "Picked up (7)" : golf.strokes === 1 ? "HOLE IN ONE!" : d <= -2 ? "EAGLE!" : d === -1 ? "BIRDIE!" : d === 0 ? "PAR" : d === 1 ? "BOGEY" : "+" + d;
      golf.total += golf.strokes; golf.scores.push(golf.strokes); flash("\u26F3 " + word); tone(d <= 0 ? [523, 659, 784, 1047] : [392, 330], 0.08, 0.05);
      sportInfo(`<b>Hole ${golf.hole + 1}: ${word}</b> \u00b7 ${golf.strokes} stroke${golf.strokes > 1 ? "s" : ""}`);
      sport.wait = 2; sport.next = () => { if (golf.hole < HOLES.length - 1) { golf.hole++; teeUp(); } else finishGolf(); };
    }
    function finishGolf() {
      const par = HOLES.reduce((a, h) => a + h.par, 0), d = golf.total - par, prize = d < 0 ? 200 : d === 0 ? 100 : d <= 2 ? 25 : 0;
      if (prize) setCash(ps.cash + prize, "Putt Palace prize"); pdone("golf"); pset.golfBest = Math.min(pset.golfBest || 99, golf.total); saveP();
      toast("messages", "Putt Palace", `Round over: ${golf.total} strokes (par ${par}). ${prize ? "You won " + money(prize) + "!" : "Practice makes perfect!"} Best: ${pset.golfBest}`);
      endSport(false);
    }
    // ---- football: kick field goals at the stadium
    const fg = { ball: null, tee: null, p: new T.Vector3(), v: new T.Vector3(), fly: false, n: 0, made: 0, spot: new T.Vector3(), wind: 0, spin: 0, judged: false, t: 0 };
    const GOAL_X = 13, BAR_Y = 3, POST_Z = 2.8;
    function buildStadium() {
      const [sx, sz] = ST0; const g = new T.Group(); g.position.set(sx, 0, sz); scene.add(g);
      wground(sx, sz, 34, 34, 0x52525b);
      // the field with stripes
      { const c = document.createElement("canvas"); c.width = 512; c.height = 256; const x = c.getContext("2d"); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "#15803d" : "#16a34a"; x.fillRect(i * 32, 0, 32, 256); }
        x.fillStyle = "#fff"; for (let i = 1; i < 16; i++) x.fillRect(i * 32 - 1, 0, 2, 256); x.fillStyle = "#1d4ed8"; x.fillRect(0, 0, 24, 256); x.fillStyle = "#dc2626"; x.fillRect(488, 0, 24, 256); x.font = "bold 40px system-ui"; x.fillStyle = "rgba(255,255,255,.85)"; x.textAlign = "center"; x.fillText("HARBOR CITY", 256, 140);
        const t = new T.CanvasTexture(c); canvasTex.push(t); const f = new T.Mesh(new T.PlaneGeometry(30, 15), new T.MeshLambertMaterial({ map: t })); f.rotation.x = -Math.PI / 2; f.position.y = 0.05; g.add(f); dual(f, new T.MeshStandardMaterial({ map: t, roughness: 0.95 })); f.receiveShadow = true; }
      // goal posts at both ends
      [-1, 1].forEach((s) => { const x = s * GOAL_X; wbox(g, 0.25, BAR_Y, 0.25, x, BAR_Y / 2, 0, 0xfacc15); wbox(g, 0.18, 0.18, POST_Z * 2, x, BAR_Y, 0, 0xfacc15); [-1, 1].forEach((q) => wbox(g, 0.16, 6, 0.16, x, BAR_Y + 3, q * POST_Z, 0xfacc15)); });
      // stands with a crowd on both long sides
      const crowd = [], cols = [0xef4444, 0x3b82f6, 0xfacc15, 0xffffff, 0x22c55e, 0xf97316, 0xa855f7];
      [-1, 1].forEach((s) => { for (let r = 0; r < 4; r++) { const z = s * (8.6 + r * 1.6), y = 0.5 + r * 1.1; wbox(g, 30, 0.5, 1.6, 0, y, z, 0x9ca3af); for (let i = 0; i < 26; i++) if (Math.random() < 0.8) crowd.push([-13.5 + i * 1.08 + Math.random() * 0.3, y + 0.75, z, cols[Math.floor(Math.random() * cols.length)]]); }
        wbox(g, 30, 5.5, 0.4, 0, 2.75, s * 15.3, 0x6b7280); });
      { const geo = new T.BoxGeometry(0.5, 0.9, 0.4), im = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ color: 0xffffff }), crowd.length), m4 = new T.Matrix4(), c = new T.Color();
        crowd.forEach(([x, y, z, col], i) => { m4.makeTranslation(x, y, z); im.setMatrixAt(i, m4); im.setColorAt(i, c.set(col)); }); g.add(im); fg.crowd = im; fg.crowdBase = crowd; }
      // real stadium seats on every step (the uploaded seat model, one instanced copy per part)
      new Promise((res, rej) => { if (!window.GLTFLoader) return rej(new Error("no loader")); new window.GLTFLoader().load("assets/models/gta/world/seat.glb", (gl) => res(gl.scene), undefined, rej); }).then((m) => {
        m.updateMatrixWorld(true); const box = new T.Box3().setFromObject(m), k = 1.1 / (box.max.y - box.min.y || 1), spots = [];
        [-1, 1].forEach((sd) => { for (let r = 0; r < 4; r++) for (let i = 0; i < 26; i++) spots.push([-13.5 + i * 1.08, 0.75 + r * 1.1, sd * (8.75 + r * 1.6), -sd * Math.PI / 2]); });
        const M = new T.Matrix4(), Q = new T.Quaternion(), Sv = new T.Vector3(k, k, k), P = new T.Vector3(), up = new T.Vector3(0, 1, 0);
        m.traverse((o) => { if (!o.isMesh) return; const geo = o.geometry.clone().applyMatrix4(o.matrixWorld), im = new T.InstancedMesh(geo, o.material, spots.length);
          spots.forEach(([x, y, z, ry], i) => { Q.setFromAxisAngle(up, ry); P.set(x, y, z); M.compose(P, Q, Sv); im.setMatrixAt(i, M); }); im.castShadow = false; im.receiveShadow = true; g.add(im); });
      }).catch((e) => console.warn("[GTA] seats", e));
      // scoreboard + light towers
      { const c = document.createElement("canvas"); c.width = 512; c.height = 160; fg.sbC = c; fg.sbT = new T.CanvasTexture(c); canvasTex.push(fg.sbT); const sb = new T.Mesh(new T.PlaneGeometry(9, 2.8), glowMat(0xffffff, 1.2, { map: fg.sbT })); sb.position.set(16.2, 7, 0); sb.rotation.y = -Math.PI / 2; g.add(sb); wbox(g, 0.6, 5.6, 0.6, 16.4, 2.8, 0, 0x374151); drawBoard("FIELD GOALS", "Step up and kick!"); }
      [[-15, -15], [15, -15], [-15, 15], [15, 15]].forEach(([x, z]) => { wbox(g, 0.5, 14, 0.5, x, 7, z, 0x6b7280); const lamp = new T.Mesh(new T.BoxGeometry(2.4, 1.2, 0.4), glowMat(0xfffbeb, 1.6)); lamp.position.set(x, 14.2, z); lamp.lookAt(sx, 0, sz); g.add(lamp); });
      buildings.push({ x: sx, z: sz - 12.5, hw: 15.5, hd: 3.4, h: 6 }, { x: sx, z: sz + 12.5, hw: 15.5, hd: 3.4, h: 6 });
      { const sign = new T.Mesh(new T.PlaneGeometry(10, 1.5), glowMat(0xffffff, 1.3, { map: signTex("HARBOR CITY STADIUM", "#1e3a8a", "#facc15") })); sign.position.set(-17.1, 4, 0); sign.rotation.y = -Math.PI / 2; g.add(sign); }
      props.push({ kind: "kick", x: sx - 15.5, z: sz + 2.5, yaw: -Math.PI / 2 });
      fg.ball = new T.Mesh(new T.SphereGeometry(0.25, 14, 10), new T.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.7 })); fg.ball.scale.set(1, 1, 1.6); fg.ball.castShadow = true; fg.ball.visible = false; scene.add(fg.ball);
      { const l = new T.Mesh(new T.BoxGeometry(0.06, 0.02, 0.3), new T.MeshBasicMaterial({ color: 0xffffff })); l.position.y = 0.24; fg.ball.add(l); }
      fg.tee = new T.Mesh(new T.CylinderGeometry(0.12, 0.18, 0.2, 8), new T.MeshLambertMaterial({ color: 0xf97316 })); fg.tee.visible = false; scene.add(fg.tee);
    }
    function drawBoard(a, b) { const x = fg.sbC.getContext("2d"); x.fillStyle = "#0b1020"; x.fillRect(0, 0, 512, 160); x.strokeStyle = "#facc15"; x.lineWidth = 6; x.strokeRect(3, 3, 506, 154); x.fillStyle = "#facc15"; x.font = "bold 46px system-ui"; x.textAlign = "center"; x.fillText(a, 256, 66); x.fillStyle = "#fff"; x.font = "bold 34px system-ui"; x.fillText(b, 256, 122); fg.sbT.needsUpdate = true; }
    const KICK_D = [6, 8, 10, 12, 14];
    function startKicks() { if (!startSport("kick")) return; fg.n = 0; fg.made = 0; setupKick(); toast("messages", "Stadium", "5 kicks, each one farther. Aim between the yellow posts and over the bar!"); }
    function setupKick() {
      const d = KICK_D[fg.n], [sx, sz] = ST0, lat = (fg.n % 2 ? 1 : -1) * Math.min(3, fg.n * 0.8);
      fg.spot.set(sx + GOAL_X - d, 0, sz + lat); fg.p.copy(fg.spot).setY(0.42); fg.v.set(0, 0, 0); fg.fly = false; fg.judged = false; fg.wind = (Math.random() - 0.5) * (fg.n * 0.9);
      sport.aim = Math.atan2(sx + GOAL_X - fg.spot.x, sz - fg.spot.z); fg.ball.visible = true; fg.tee.visible = true; fg.tee.position.set(fg.spot.x, 0.15, fg.spot.z); fg.ball.position.copy(fg.p); fg.ball.rotation.set(0.3, sport.aim, 0);
      player.pos.set(fg.spot.x - Math.sin(sport.aim) * 2.2, 0, fg.spot.z - Math.cos(sport.aim) * 2.2); player.yaw = sport.aim;
      const w = Math.abs(fg.wind) < 0.2 ? "calm" : (fg.wind > 0 ? "\u2192 " : "\u2190 ") + Math.abs(fg.wind).toFixed(1); sportInfo(`<b>Kick ${fg.n + 1} of 5</b> \u00b7 ${d * 3} yards \u00b7 Wind ${w} \u00b7 Made ${fg.made}`);
      drawBoard("KICK " + (fg.n + 1) + " / 5", "MADE " + fg.made);
    }
    function kickBall(p) {
      const sp = 7 + p * 13, el = 0.62, dx = Math.sin(sport.aim), dz = Math.cos(sport.aim);
      fg.v.set(dx * Math.cos(el) * sp, Math.sin(el) * sp, dz * Math.cos(el) * sp); fg.fly = true; fg.t = 0; fg.spin = 8 + p * 6; fg.tee.visible = true;
      tone([180, 120], 0.05, 0.07); if (actions.kick) fadeTo("kick", 0.08); setTimeout(() => { if (current === actions.kick) fadeTo("idle", 0.3); }, 700);
      player.pos.set(fg.spot.x - dx * 0.6, 0, fg.spot.z - dz * 0.6);
    }
    function updateKicks(dt) {
      if (!fg.fly) { fg.ball.position.copy(fg.p); if (char) player.yaw = sport.aim; const dx = Math.sin(sport.aim), dz = Math.cos(sport.aim); player.pos.set(fg.spot.x - dx * 2.2, 0, fg.spot.z - dz * 2.2); return; }
      const N = 4, h = dt / N, gx = ST0[0] + GOAL_X;
      for (let s = 0; s < N; s++) {
        const px = fg.p.x; fg.v.y -= 9.8 * h; fg.v.z += fg.wind * 0.35 * h; fg.v.multiplyScalar(1 - 0.05 * h); fg.p.addScaledVector(fg.v, h); fg.t += h;
        // crossing the goal line: through the posts and over the bar?
        if (!fg.judged && px < gx && fg.p.x >= gx) { const z = fg.p.z - ST0[1]; fg.judged = true; const good = fg.p.y > BAR_Y && Math.abs(z) < POST_Z; kickResult(good, good ? "" : fg.p.y <= BAR_Y ? "Short!" : z > 0 ? "Wide right!" : "Wide left!");
          if (Math.abs(Math.abs(z) - POST_Z) < 0.3 && fg.p.y > BAR_Y) { fg.v.z *= -0.6; tone([1400], 0.02, 0.06); } }
        if (fg.p.y < 0.25) { fg.p.y = 0.25; if (fg.v.y < 0) fg.v.y = -fg.v.y * 0.45; fg.v.x *= 0.7; fg.v.z *= 0.7; if (!fg.judged && Math.abs(fg.v.y) < 1.5 && fg.v.length() < 2) { fg.judged = true; kickResult(false, "Short!"); } }
      }
      if (!fg.judged && fg.t > 6) { fg.judged = true; kickResult(false, "Missed!"); }
      fg.ball.position.copy(fg.p); fg.ball.rotateX(fg.spin * dt);
      // the crowd jumps when you make one
      if (fg.cheer > 0) { fg.cheer -= dt; const m4 = new T.Matrix4(); fg.crowdBase.forEach(([x, y, z], i) => { m4.makeTranslation(x, y + Math.max(0, Math.sin(simNow() * 12 + i)) * 0.35 * Math.min(1, fg.cheer), z); fg.crowd.setMatrixAt(i, m4); }); fg.crowd.instanceMatrix.needsUpdate = true; }
    }
    function kickResult(good, why) {
      if (good) { fg.made++; flash("\u{1F3C8} IT'S GOOD!"); tone([523, 659, 784, 1047, 1319], 0.07, 0.06); fg.cheer = 2.5; drawBoard("IT'S GOOD!", "MADE " + fg.made + " of " + (fg.n + 1)); setCash(ps.cash + 50, "Field goal"); }
      else { flash("\u274C " + why); tone([330, 262], 0.12, 0.05); drawBoard(why.toUpperCase(), "MADE " + fg.made + " of " + (fg.n + 1)); }
      sport.wait = 2.2; sport.next = () => { fg.n++; if (fg.n < 5) setupKick(); else finishKicks(); };
    }
    function finishKicks() {
      const bonus = fg.made === 5 ? 250 : 0; if (bonus) setCash(ps.cash + bonus, "Perfect kicking bonus"); if (fg.made >= 3) pdone("football");
      toast("messages", "Stadium", `You made ${fg.made} of 5 field goals!${bonus ? " Perfect! +$250 bonus." : ""}`); drawBoard("FINAL", fg.made + " of 5"); endSport(false);
    }

    // ==================== Air Guard base: fighter jets you can steal, and a big airliner on the taxiway ====================
    function makeJet(x, z, yaw, name, kind) {
      const g = new T.Group(), body = new T.Group(); g.add(body); const big = kind === "airliner";
      const M = (c, r, m) => [new T.MeshLambertMaterial({ color: c }), new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m })];
      const add = (geo, mats, px, py, pz) => { const m = new T.Mesh(geo, mats[0]); m.position.set(px, py, pz); dual(m, mats[1]); body.add(m); return m; };
      const wing = (pts, th) => { const sh = new T.Shape(); sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((q) => sh.lineTo(q[0], q[1])); const geo = new T.ExtrudeGeometry(sh, { depth: th, bevelEnabled: false }); geo.rotateX(Math.PI / 2); return geo; };
      const dark = M(0x1a1f26, 0.6, 0.1), glass = M(0x1e3448, 0.08, 0.7), burn = [];
      if (!big) {
        const skin = M(0x6b7280, 0.45, 0.5), trim = M(0x374151, 0.5, 0.4); envMats.push(skin[1], glass[1]);
        add(new T.CylinderGeometry(0.75, 0.6, 9, 16), skin, 0, 1.7, -0.5).rotation.x = Math.PI / 2;
        add(new T.ConeGeometry(0.75, 3.2, 16), skin, 0, 1.7, 5.6).rotation.x = Math.PI / 2;
        { const c = add(new T.SphereGeometry(0.62, 14, 10), glass, 0, 2.35, 2.6); c.scale.set(0.8, 0.7, 2.1); }
        add(wing([[0, 2.2], [5.2, -2.6], [5.2, -3.6], [-5.2, -3.6], [-5.2, -2.6]], 0.16), skin, 0, 1.6, -0.6);
        add(wing([[0, -3.4], [2.4, -5.6], [2.4, -6.1], [-2.4, -6.1], [-2.4, -5.6]], 0.12), skin, 0, 1.75, 0);
        [-1, 1].forEach((sd) => { const f = add(new T.BoxGeometry(0.12, 2.2, 2.2), trim, sd * 1.1, 3.0, -4.4); f.rotation.z = sd * 0.35; f.rotation.x = -0.3;
          add(new T.BoxGeometry(0.7, 0.9, 2.6), trim, sd * 1.05, 1.35, 0.8);
          const n = add(new T.CylinderGeometry(0.45, 0.5, 0.8, 12), dark, sd * 0.5, 1.6, -5.1); n.rotation.x = Math.PI / 2;
          const b = new T.Mesh(new T.ConeGeometry(0.4, 2.4, 10, 1, true), new T.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.position.set(sd * 0.5, 1.6, -6.7); b.visible = false; body.add(b); burn.push(b); });
        { const st = new T.Mesh(new T.PlaneGeometry(1.2, 1.2), new T.MeshBasicMaterial({ map: signTex("\u2605", "#1e3a8a", "#ffffff"), transparent: true })); st.rotation.x = -Math.PI / 2; st.position.set(3.4, 1.79, -2.2); body.add(st); }
        [[0.9, -0.6], [-0.9, -0.6], [0, 4.0]].forEach(([wx, wz]) => { const w = add(new T.CylinderGeometry(0.3, 0.3, 0.2, 12), dark, wx, 0.3, wz); w.rotation.z = Math.PI / 2; add(new T.BoxGeometry(0.1, 1.0, 0.1), dark, wx, 0.85, wz); });
      } else {
        const white = M(0xf8fafc, 0.35, 0.2), blue = M(0x1d4ed8, 0.35, 0.3), grey = M(0x9ca3af, 0.4, 0.5); envMats.push(white[1], blue[1]);
        add(new T.CylinderGeometry(1.7, 1.7, 24, 20), white, 0, 3.4, 0).rotation.x = Math.PI / 2;
        { const nose = add(new T.SphereGeometry(1.7, 20, 14), white, 0, 3.4, 12); nose.scale.set(1, 1, 1.6); }
        add(new T.ConeGeometry(1.7, 6, 20), white, 0, 3.8, -15).rotation.x = -Math.PI / 2;
        add(new T.BoxGeometry(3.5, 0.5, 24), blue, 0, 3.0, 0); add(new T.BoxGeometry(3.45, 0.32, 22), dark, 0, 4.1, 0.5);   // stripe + window band
        add(new T.BoxGeometry(2.6, 0.7, 1.3), glass, 0, 4.0, 13.6);
        add(wing([[1.5, 4], [15, -4], [15, -6], [-15, -6], [-15, -4], [-1.5, 4]], 0.35), white, 0, 2.4, 1);
        add(wing([[0, -12.5], [6, -16.5], [6, -17.5], [-6, -17.5], [-6, -16.5]], 0.25), white, 0, 4.2, 0);
        { const fin = add(new T.BoxGeometry(0.3, 6, 4.5), blue, 0, 7.2, -15.2); fin.rotation.x = -0.35; }
        [-1, 1].forEach((sd) => { const e = add(new T.CylinderGeometry(0.95, 0.85, 4, 14), grey, sd * 6, 1.7, 3.2); e.rotation.x = Math.PI / 2; add(new T.BoxGeometry(0.3, 0.9, 1.6), white, sd * 6, 2.3, 3.4);
          const b = new T.Mesh(new T.ConeGeometry(0.7, 1.8, 10, 1, true), new T.MeshBasicMaterial({ color: 0xffd7a0, transparent: true, opacity: 0.4, blending: T.AdditiveBlending, depthWrite: false })); b.rotation.x = -Math.PI / 2; b.position.set(sd * 6, 1.7, 0.4); b.visible = false; body.add(b); burn.push(b); });
        [[2.2, -1], [-2.2, -1], [0, 10]].forEach(([wx, wz]) => { const w = add(new T.CylinderGeometry(0.6, 0.6, 0.5, 14), dark, wx, 0.6, wz); w.rotation.z = Math.PI / 2; add(new T.BoxGeometry(0.2, 1.6, 0.2), dark, wx, 1.4, wz); });
        { const nm = new T.Mesh(new T.PlaneGeometry(10, 1.1), new T.MeshBasicMaterial({ map: signTex("HARBOR AIR", "#ffffff", "#1d4ed8"), transparent: true })); nm.position.set(1.72, 4.9, 2); nm.rotation.y = Math.PI / 2; body.add(nm); const nm2 = nm.clone(); nm2.position.x = -1.72; nm2.rotation.y = -Math.PI / 2; body.add(nm2); }
      }
      const prop = new T.Object3D(); body.add(prop);
      shadowify(g); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
      const p = { g, body, prop, name, pos: new T.Vector3(x, 0, z), yaw, pitch: 0, roll: 0, speed: 0, thr: 0, onGround: true, home: { x, z, yaw }, wreck: false, wreckT: 0, burn,
        thrK: big ? 1.7 : 2.6, vmax: big ? 95 : 130, camK: big ? 2.1 : 1.15, reach: big ? 15 : 8, military: !big, airliner: big };
      planes.push(p); return p;
    }
    function buildAirBase() {
      const bx = 360, bz = 104;
      { const m = new T.Mesh(new T.PlaneGeometry(130, 36), new T.MeshLambertMaterial({ color: 0x9ca3af })); m.rotation.x = -Math.PI / 2; m.position.set(bx, 0.06, bz); scene.add(m); dual(m, new T.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.95 })); m.receiveShadow = true; }
      { const m = new T.Mesh(new T.PlaneGeometry(14, 22), new T.MeshLambertMaterial({ color: 0x9ca3af })); m.rotation.x = -Math.PI / 2; m.position.set(bx, 0.065, 80); scene.add(m); dual(m, new T.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.95 })); }   // taxi link to the runway
      const g = new T.Group(); g.position.set(bx, 0, bz); scene.add(g);
      // hangar
      wbox(g, 30, 10, 14, -48, 5, 8, 0x64748b); { const roof = new T.Mesh(new T.CylinderGeometry(7.4, 7.4, 30, 20, 1, false, 0, Math.PI), new T.MeshLambertMaterial({ color: 0x475569 })); roof.rotation.z = Math.PI / 2; roof.rotation.y = 0; roof.position.set(-48, 10, 8); g.add(roof); dual(roof, new T.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.4 })); }
      buildings.push({ x: bx - 48, z: bz + 8, hw: 15.5, hd: 7.5, h: 16 });
      // control hut + sign
      wbox(g, 6, 4, 5, 52, 2, 10, 0x94a3b8); wbox(g, 6.4, 0.4, 5.4, 52, 4.2, 10, 0x1e3a8a); buildings.push({ x: bx + 52, z: bz + 10, hw: 3.5, hd: 3, h: 5 });
      { const sign = new T.Mesh(new T.PlaneGeometry(14, 2), glowMat(0xffffff, 1.2, { map: signTex("HARBOR AIR GUARD BASE", "#1e3a8a", "#facc15") })); sign.position.set(30, 3.6, 18.4); sign.rotation.y = Math.PI; g.add(sign); wbox(g, 0.3, 4.6, 0.3, 23.5, 2.3, 18.4, 0x334155); wbox(g, 0.3, 4.6, 0.3, 36.5, 2.3, 18.4, 0x334155); }
      // fence posts along the back and sides
      for (let i = -64; i <= 64; i += 4) { wbox(g, 0.15, 2.4, 0.15, i, 1.2, 18, 0x9ca3af); }
      { const f = new T.Mesh(new T.PlaneGeometry(128, 2.2), new T.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false })); f.position.set(0, 1.3, 18); g.add(f); }
      // guard tower
      wbox(g, 0.3, 7, 0.3, 60, 3.5, -14, 0x475569); wbox(g, 0.3, 7, 0.3, 62.5, 3.5, -14, 0x475569); wbox(g, 3.4, 2, 3.4, 61.2, 8, -14, 0x334155); { const l = new T.Mesh(new T.SphereGeometry(0.4, 10, 8), glowMat(0xef4444, 2)); l.position.set(61.2, 9.4, -14); g.add(l); fg.beacon = l; }
      // the jets, noses pointing at the runway
      [["Thunderhawk", -14], ["Nightjar", 6], ["Silver Falcon", 26]].forEach(([n, dx]) => makeJet(bx + dx, bz + 2, Math.PI, n, "jet"));
      makeJet(238, 34, Math.PI / 2, "Harbor Air 77", "airliner");
    }

    // ==================== street physics: cones, bins, news boxes and hydrants you can send flying ====================
    const junk = [], sprays = [];
    const JUNK = {
      cone: { h: 0.9, r: 0.28, m: 0.6, make: () => { const g = new T.Group(); const c = new T.Mesh(new T.ConeGeometry(0.28, 0.8, 12), new T.MeshLambertMaterial({ color: 0xf97316 })); c.position.y = 0.05; g.add(c); const b = new T.Mesh(new T.BoxGeometry(0.6, 0.06, 0.6), new T.MeshLambertMaterial({ color: 0xea580c })); b.position.y = -0.42; g.add(b); const s = new T.Mesh(new T.CylinderGeometry(0.17, 0.2, 0.12, 12), new T.MeshLambertMaterial({ color: 0xffffff })); s.position.y = 0.08; g.add(s); return g; } },
      bin: { h: 1.2, r: 0.42, m: 1.4, make: () => { const g = new T.Group(); const c = new T.Mesh(new T.CylinderGeometry(0.42, 0.36, 1.1, 14), new T.MeshLambertMaterial({ color: 0x166534 })); g.add(c); const l = new T.Mesh(new T.CylinderGeometry(0.46, 0.46, 0.1, 14), new T.MeshLambertMaterial({ color: 0x14532d })); l.position.y = 0.58; g.add(l); return g; } },
      news: { h: 1.3, r: 0.45, m: 2, make: () => { const g = new T.Group(); const c = new T.Mesh(new T.BoxGeometry(0.7, 1.1, 0.6), new T.MeshLambertMaterial({ color: 0x1d4ed8 })); g.add(c); const w = new T.Mesh(new T.PlaneGeometry(0.5, 0.35), new T.MeshBasicMaterial({ color: 0xe5e7eb })); w.position.set(0, 0.2, 0.31); g.add(w); [-0.25, 0.25].forEach((x) => { const lg = new T.Mesh(new T.BoxGeometry(0.06, 0.2, 0.06), new T.MeshLambertMaterial({ color: 0x111827 })); lg.position.set(x, -0.62, 0); g.add(lg); }); return g; } },
      hydrant: { h: 0.9, r: 0.25, m: 3, make: () => { const g = new T.Group(); const red = new T.MeshLambertMaterial({ color: 0xdc2626 }); const c = new T.Mesh(new T.CylinderGeometry(0.2, 0.24, 0.75, 12), red); g.add(c); const t = new T.Mesh(new T.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); t.position.y = 0.37; g.add(t); const n = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.6, 8), red); n.rotation.z = Math.PI / 2; n.position.y = 0.1; g.add(n); return g; } },
    };
    function placeJunk() {
      const kinds = ["cone", "cone", "bin", "bin", "news", "hydrant"];
      bldPlan.forEach((b, i) => {
        for (let k = 0; k < 2; k++) {
          const side = (i + k * 2) % 4, along = (Math.random() - 0.5) * 16, off = Math.max(b.hw, b.hd) + 2.6;
          const x = b.cx + (side === 0 ? off : side === 1 ? -off : along), z = b.cz + (side === 2 ? off : side === 3 ? -off : along);
          if (props.some((q) => Math.hypot(q.x - x, q.z - z) < 4) || nearestBlocked(x, z)) continue;
          addJunk(kinds[(i * 2 + k * 5) % kinds.length], x, z);
        }
      });
      [[-8, 6], [8, 6], [-8, -6], [8, -6]].forEach(([x, z], i) => addJunk(i % 2 ? "cone" : "bin", x, z));   // a few in the plaza
    }
    function addJunk(type, x, z) {
      const J = JUNK[type], m = J.make(); m.position.set(x, J.h / 2, z); m.rotation.y = Math.random() * 6; scene.add(m); shadowify(m, true, false);
      junk.push({ m, type, J, p: m.position, v: new T.Vector3(), w: new T.Vector3(), rest: true, home: [x, z, m.rotation.y], restT: 0, moved: false, sprayed: false });
    }
    function bump(j, vx, vy, vz, spin) {
      if (j.rest) { pset.knocks = (pset.knocks || 0) + 1; if (pset.knocks >= 25) pdone("knock"); }
      j.rest = false; j.moved = true; j.restT = 0; j.v.set(vx / j.J.m, vy / Math.sqrt(j.J.m), vz / j.J.m); j.w.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin);
      if (j.type === "hydrant" && !j.sprayed) { j.sprayed = true; startSpray(j.home[0], j.home[1]); }
      clank(j.type);
    }
    let clankT = 0; function clank(type) { const n = performance.now(); if (n - clankT < 60) return; clankT = n; tone(type === "cone" ? [520, 380] : type === "bin" ? [180, 140] : [240, 200], 0.04, 0.04); }
    function kickJunk() {
      const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
      junk.forEach((j) => { const dx = j.p.x - player.pos.x, dz = j.p.z - player.pos.z, d = Math.hypot(dx, dz); if (d < 2.4 && (dx * fx + dz * fz) > -0.2) bump(j, fx * 9 + dx * 2, 6, fz * 9 + dz * 2, 10); });
    }
    function shootJunk(o, dir, range) {
      junk.forEach((j) => { const rx = j.p.x - o.x, ry = j.p.y - o.y, rz = j.p.z - o.z, t = rx * dir.x + ry * dir.y + rz * dir.z; if (t < 0 || t > range) return;
        const px = rx - dir.x * t, py = ry - dir.y * t, pz = rz - dir.z * t; if (px * px + py * py * 0.3 + pz * pz < 0.7) bump(j, dir.x * 7, 4, dir.z * 7, 14); });
    }
    function blastJunk(pos) {
      junk.forEach((j) => { const dx = j.p.x - pos.x, dz = j.p.z - pos.z, d = Math.hypot(dx, dz); if (d < 12) { const k = (12 - d) * 1.6; bump(j, dx / (d || 1) * k, 6 + k, dz / (d || 1) * k, 18); } });
    }
    function startSpray(x, z) {
      const N = 160, geo = new T.BufferGeometry(), pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
      for (let i = 0; i < N; i++) { life[i] = Math.random() * 1.6; pos[i * 3 + 1] = -10; }
      geo.setAttribute("position", new T.BufferAttribute(pos, 3)); const pts = new T.Points(geo, new T.PointsMaterial({ color: 0xbfe3ff, size: 0.22, transparent: true, opacity: 0.8, depthWrite: false }));
      pts.frustumCulled = false; scene.add(pts); sprays.push({ pts, pos, vel, life, x, z, t: 0 });
      const stub = new T.Mesh(new T.CylinderGeometry(0.15, 0.2, 0.3, 10), new T.MeshLambertMaterial({ color: 0x7f1d1d })); stub.position.set(x, 0.15, z); scene.add(stub); sprays[sprays.length - 1].stub = stub;
    }
    function updateJunk(dt) {
      const px = player.pos.x, pz = player.pos.z, up = new T.Vector3(), ax = new T.Vector3();
      // cars plough through anything in the way
      const movers = vehicles.filter((v) => !v.wreck && Math.abs(v.speed || 0) > 2 && Math.hypot(v.pos.x - px, v.pos.z - pz) < 90);
      for (const j of junk) {
        if (Math.abs(j.p.x - px) > 100 || Math.abs(j.p.z - pz) > 100) continue;
        if (j.p.y < 2.2) for (const v of movers) { const dx = j.p.x - v.pos.x, dz = j.p.z - v.pos.z; if (dx * dx + dz * dz < 6.2) { const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), sp = Math.abs(v.speed); if ((dx * fx + dz * fz) * Math.sign(v.speed) > -0.5) { bump(j, fx * sp * Math.sign(v.speed) * 1.15 + dx * 2, 3 + sp * 0.35, fz * sp * Math.sign(v.speed) * 1.15 + dz * 2, sp * 0.6); if (v === inCar) v.speed *= 0.985; } } }
        if (j.rest) { if (j.moved) { j.restT += dt; if (j.restT > 60 && Math.hypot(j.p.x - px, j.p.z - pz) > 60) { j.moved = false; j.m.rotation.set(0, j.home[2], 0); j.p.set(j.home[0], j.J.h / 2, j.home[1]); } } continue; }
        j.v.y -= 22 * dt; j.p.addScaledVector(j.v, dt);
        const wl = j.w.length(); if (wl > 0.01) { ax.copy(j.w).divideScalar(wl); j.m.rotateOnWorldAxis(ax, wl * dt); }
        if (j.p.y < 6 && nearestBlocked(j.p.x, j.p.z)) { j.p.x -= j.v.x * dt; j.p.z -= j.v.z * dt; j.v.x *= -0.4; j.v.z *= -0.4; clank(j.type); }
        up.set(0, 1, 0).applyQuaternion(j.m.quaternion); const lying = Math.abs(up.y) < 0.7, floorY = lying ? j.J.r : j.J.h / 2;
        if (j.p.y < floorY) { j.p.y = floorY; if (j.v.y < -2) clank(j.type); j.v.y = Math.abs(j.v.y) * 0.3; j.v.x *= 0.72; j.v.z *= 0.72; j.w.multiplyScalar(0.6);
          if (j.v.length() < 0.6) { j.rest = true; j.v.set(0, 0, 0); j.w.set(0, 0, 0);
            if (lying) { const yaw = Math.atan2(up.x, up.z); j.m.rotation.set(0, 0, 0); j.m.rotation.y = yaw; j.m.rotateX(Math.PI / 2); j.p.y = j.J.r; } else { const yaw = j.m.rotation.y; j.m.rotation.set(0, yaw, 0); j.p.y = j.J.h / 2; } } }
      }
      // hydrant fountains
      for (let s = sprays.length - 1; s >= 0; s--) { const S = sprays[s]; S.t += dt; const on = S.t < 20;
        for (let i = 0; i < S.life.length; i++) { S.life[i] -= dt; const k = i * 3;
          if (S.life[i] <= 0) { if (!on) { S.pos[k + 1] = -10; continue; } S.life[i] = 1.4 + Math.random() * 0.4; S.pos[k] = S.x; S.pos[k + 1] = 0.35; S.pos[k + 2] = S.z; const a = Math.random() * 6.28, r = Math.random() * 1.2; S.vel[k] = Math.cos(a) * r; S.vel[k + 1] = 11 + Math.random() * 3; S.vel[k + 2] = Math.sin(a) * r; }
          S.vel[k + 1] -= 18 * dt; S.pos[k] += S.vel[k] * dt; S.pos[k + 1] += S.vel[k + 1] * dt; S.pos[k + 2] += S.vel[k + 2] * dt; if (S.pos[k + 1] < 0.05) { S.pos[k + 1] = 0.05; S.vel[k] *= 0.5; S.vel[k + 2] *= 0.5; S.vel[k + 1] = 0; } }
        S.pts.geometry.attributes.position.needsUpdate = true;
        if (Math.hypot(S.x - px, S.z - pz) < 1.6 && on && !inCar && Math.random() < dt * 2) flash("\u{1F4A6} SPLASH!");
        if (S.t > 22) { scene.remove(S.pts); S.pts.geometry.dispose(); scene.remove(S.stub); sprays.splice(s, 1); const j = junk.find((q) => q.type === "hydrant" && q.home[0] === S.x && q.home[1] === S.z); if (j) j.sprayed = false; } }
    }

    // ==================== Harbor Beach: sand, an ocean with waves, a pier for fishing and jet skis ====================
    BEACH.rentX = -24;
    const ocean = { mesh: null, base: null, t: 0 };
    const fish = { state: "idle", t: 0, bite: 0, bob: null, line: null, rod: null, spot: new T.Vector3(BEACH.pierX, 0, BEACH.pierEnd - 1.5), bobX: 0, bobZ: 0, last: null };
    const ski = { g: null, x: 0, z: 0, yaw: 0, speed: 0, roll: 0, spray: [], t: 0 };
    function buildBeach() {
      const zs = 150, ze = BEACH.sea;
      // sand
      { const sand = new T.Mesh(new T.PlaneGeometry(320, ze - zs + 3, 1, 1), new T.MeshLambertMaterial({ color: 0xe9d5a1 })); sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.025, (zs + ze) / 2 + 0.5); scene.add(sand); dual(sand, new T.MeshStandardMaterial({ color: 0xe9d5a1, roughness: 1 })); sand.receiveShadow = true; }
      // ocean: a big sheet of gentle waves
      { const geo = new T.PlaneGeometry(1400, 700, 70, 36); geo.rotateX(-Math.PI / 2); geo.translate(0, -0.15, ze + 350);
        const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0x1e88c7, transparent: true, opacity: 0.92 })); scene.add(m); dual(m, new T.MeshStandardMaterial({ color: 0x1677b3, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.9 })); envMats.push(m.userData.hiMat || m.material);
        ocean.mesh = m; ocean.base = Float32Array.from(geo.attributes.position.array); m.receiveShadow = true; }
      { const foam = new T.Mesh(new T.PlaneGeometry(320, 1.6), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false })); foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.06, ze + 0.4); scene.add(foam); ocean.foam = foam; }
      // the pier
      { const px = BEACH.pierX, len = BEACH.pierEnd - (zs + 6), cz = zs + 6 + len / 2, g = new T.Group(); scene.add(g);
        const deck = new T.CanvasTexture((() => { const c = document.createElement("canvas"); c.width = 64; c.height = 256; const x = c.getContext("2d"); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? "#a47148" : "#94643d"; x.fillRect(0, i * 16, 64, 15); x.fillStyle = "#6b4426"; x.fillRect(0, i * 16 + 15, 64, 1); } return c; })());
        deck.wrapT = T.RepeatWrapping; deck.repeat.set(1, len / 8); canvasTex.push(deck);
        wbox(g, 5.2, 0.3, len, px, 0.45, cz, 0xffffff, { map: deck });
        for (let z = zs + 8; z <= BEACH.pierEnd; z += 6) [-1, 1].forEach((sd) => { wbox(g, 0.35, 3.4, 0.35, px + sd * 2.4, -1.2, z, 0x5b3a1e); wbox(g, 0.15, 1.1, 0.15, px + sd * 2.5, 1.1, z, 0x7c5a3a); });
        [-1, 1].forEach((sd) => wbox(g, 0.12, 0.12, len, px + sd * 2.5, 1.6, cz, 0x7c5a3a));
        wbox(g, 1.2, 0.5, 0.8, px + 1.6, 0.85, BEACH.pierEnd - 1.2, 0x1d4ed8);   // tackle box
        { const sign = new T.Mesh(new T.PlaneGeometry(6, 1), glowMat(0xffffff, 1.1, { map: signTex("HARBOR PIER \u{1F3A3}", "#0c4a6e", "#fef9c3") })); sign.position.set(px, 3.4, zs + 6.5); g.add(sign); wbox(g, 0.2, 3.6, 0.2, px - 2.8, 1.8, zs + 6.5, 0x5b3a1e); wbox(g, 0.2, 3.6, 0.2, px + 2.8, 1.8, zs + 6.5, 0x5b3a1e); }
        shadowify(g); props.push({ kind: "fish", x: px, z: BEACH.pierEnd - 0.2, yaw: Math.PI }); }
      // umbrellas, towels and a lifeguard tower
      const cols = [0xef4444, 0x3b82f6, 0xfacc15, 0x22c55e, 0xec4899, 0xf97316];
      for (let i = 0; i < 12; i++) { const x = -130 + i * 21 + Math.sin(i * 7) * 4, z = 160 + (i % 3) * 5; if (Math.abs(x - BEACH.pierX) < 5 || Math.abs(x - BEACH.rentX) < 6 || (x > 34 && x < 112) || x > 112 || x < -101) continue; const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
        wbox(g, 0.1, 2.6, 0.1, 0, 1.3, 0, 0xf5f5f4); const top = new T.Mesh(new T.ConeGeometry(1.6, 0.7, 12), new T.MeshLambertMaterial({ color: cols[i % cols.length] })); top.position.y = 2.7; g.add(top);
        const tw = new T.Mesh(new T.PlaneGeometry(1, 2.2), new T.MeshLambertMaterial({ color: cols[(i + 2) % cols.length] })); tw.rotation.x = -Math.PI / 2; tw.rotation.z = i; tw.position.set(1.4, 0.05, 0.5); g.add(tw); shadowify(g, true, false); }
      { const g = new T.Group(); g.position.set(-70, 0, 166); scene.add(g); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => wbox(g, 0.2, 3, 0.2, a, 1.5, b, 0xf5f5f4)); wbox(g, 2.6, 1.6, 2.6, 0, 3.8, 0, 0xdc2626); wbox(g, 3, 0.2, 3, 0, 4.7, 0, 0xfef3c7); shadowify(g); buildings.push({ x: -70, z: 166, hw: 1.4, hd: 1.4, h: 5 }); }
      // jet ski rental hut
      { const x = BEACH.rentX, g = new T.Group(); g.position.set(x, 0, 168); scene.add(g); wbox(g, 4, 2.6, 2.6, 0, 1.3, 0, 0x0ea5e9); wbox(g, 4.6, 0.3, 3.2, 0, 2.75, 0, 0xfef08a);
        const sign = new T.Mesh(new T.PlaneGeometry(4, 0.8), glowMat(0xffffff, 1.1, { map: signTex("JET SKIS $20", "#0369a1", "#ffffff") })); sign.position.set(0, 2.2, 1.32); g.add(sign); shadowify(g);
        buildings.push({ x, z: 168, hw: 2.2, hd: 1.5, h: 3 }); props.push({ kind: "jetski", x, z: 169.6, yaw: 0 }); }
      // the jet ski itself, waiting by the water
      { const g = new T.Group(); const hull = new T.Mesh(new T.BoxGeometry(1.1, 0.5, 2.8), new T.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.2 })); hull.position.y = 0.25; g.add(hull);
        const nose = new T.Mesh(new T.ConeGeometry(0.55, 0.9, 4), hull.material); nose.rotation.x = Math.PI / 2; nose.rotation.y = Math.PI / 4; nose.scale.set(1, 1, 0.5); nose.position.set(0, 0.25, 1.8); g.add(nose);
        const seat = new T.Mesh(new T.BoxGeometry(0.6, 0.25, 1.2), new T.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 })); seat.position.set(0, 0.62, -0.3); g.add(seat);
        const bar = new T.Mesh(new T.BoxGeometry(0.9, 0.08, 0.08), seat.material); bar.position.set(0, 0.95, 0.6); g.add(bar); const col = new T.Mesh(new T.BoxGeometry(0.15, 0.5, 0.15), seat.material); col.position.set(0, 0.7, 0.6); g.add(col);
        g.position.set(BEACH.rentX, 0, BEACH.sea + 3); scene.add(g); shadowify(g, true, false); ski.g = g; }
      // fishing gear (only shown while fishing)
      fish.bob = new T.Mesh(new T.SphereGeometry(0.14, 10, 8), new T.MeshLambertMaterial({ color: 0xef4444 })); fish.bob.visible = false; scene.add(fish.bob);
      { const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]); fish.line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xe5e7eb })); fish.line.visible = false; fish.line.frustumCulled = false; scene.add(fish.line); }
      fish.rod = new T.Mesh(new T.CylinderGeometry(0.02, 0.04, 3, 6), new T.MeshLambertMaterial({ color: 0x1f2937 })); fish.rod.visible = false; scene.add(fish.rod);
    }
    const waveH = (x, z, t) => Math.sin(x * 0.08 + t * 1.3) * 0.18 + Math.sin(z * 0.11 - t * 1.7) * 0.22 + Math.sin((x + z) * 0.05 + t) * 0.12;
    function updateOcean(dt) {
      if (!ocean.mesh) return; ocean.t += dt; const t = ocean.t;
      if (Math.abs(player.pos.z - BEACH.sea) > 260 && !(sport.on && sport.kind === "ski")) return;
      const a = ocean.mesh.geometry.attributes.position.array, b = ocean.base;
      for (let i = 0; i < a.length; i += 3) { const k = clamp((b[i + 2] - BEACH.sea) / 20, 0, 1); a[i + 1] = b[i + 1] + waveH(b[i], b[i + 2], t) * k; }
      ocean.mesh.geometry.attributes.position.needsUpdate = true; if ((Math.floor(t * 10) & 1) === 0) ocean.mesh.geometry.computeVertexNormals();
      if (ocean.foam) { ocean.foam.position.z = BEACH.sea + 0.4 + Math.sin(t * 0.9) * 0.6; ocean.foam.material.opacity = 0.35 + Math.sin(t * 0.9) * 0.2; }
    }
    // ---- fishing: cast, wait for the bobber to dip, then reel in fast
    const FISH = [["Sunny Snapper", 30, 2, 6], ["Blue Tang", 40, 1, 3], ["Harbor Bass", 60, 3, 9], ["Spotted Flounder", 45, 2, 7], ["Silver Mackerel", 35, 1, 4], ["Old Boot", 0, 1, 2], ["Golden Koi", 500, 4, 8]];
    function startFishing() { if (!startSport("fish")) return; fish.state = "ready"; fish.rod.visible = true; player.pos.copy(fish.spot); player.yaw = 0; sport.aim = 0; sportInfo("Tap <b>CAST</b> to throw your line."); toast("messages", "Harbor Pier", "Cast your line, wait for the bobber to dip, then tap REEL fast!"); }
    function fishAct() {
      if (fish.state === "ready" || fish.state === "missed") { fish.state = "cast"; fish.t = 0; fish.bite = 2 + Math.random() * 5; fish.bobX = fish.spot.x + (Math.random() - 0.5) * 6; fish.bobZ = fish.spot.z + 9 + Math.random() * 6; tone([660, 440], 0.05, 0.03); sport.el.querySelector(".sp-go").textContent = "REEL!"; sportInfo("Waiting for a bite..."); return; }
      if (fish.state === "cast" || fish.state === "wait") { fish.state = "missed"; sport.el.querySelector(".sp-go").textContent = "CAST"; sportInfo("Too early! The fish swam off. Cast again."); fish.bob.visible = false; fish.line.visible = false; tone([300], 0.08, 0.03); return; }
      if (fish.state === "bite") { const r = Math.random(), F = r < 0.04 ? FISH[6] : r < 0.14 ? FISH[5] : FISH[Math.floor(Math.random() * 5)], lb = (F[2] + Math.random() * (F[3] - F[2])).toFixed(1);
        fish.state = "ready"; fish.last = F[0]; fish.bob.visible = false; fish.line.visible = false; sport.el.querySelector(".sp-go").textContent = "CAST";
        if (F[1]) { setCash(ps.cash + F[1], "Sold a " + F[0]); pset.fishCaught = (pset.fishCaught || 0) + 1; if (pset.fishCaught >= 3) pdone("fish"); saveP(); }
        flash((F[1] ? "\u{1F41F} " : "\u{1F462} ") + F[0] + (F[1] ? " \u00b7 " + lb + " lb" : "")); sportInfo(F[1] ? `You caught a <b>${F[0]}</b> (${lb} lb)! Sold for ${money(F[1])}. Caught so far: ${pset.fishCaught}` : "You reeled in... an old boot. Gross! Try again."); tone(F[1] >= 500 ? [523, 659, 784, 1047, 1319] : [523, 784], 0.07, 0.05); }
    }
    function updateFish(dt) {
      const P = fish.spot; player.pos.copy(P); player.yaw = 0;
      fish.rod.position.set(P.x + 0.5, 2.2, P.z + 1.1); fish.rod.rotation.set(0.9 + (fish.state === "bite" ? Math.sin(performance.now() / 50) * 0.08 : 0), 0, -0.15);
      const tip = new T.Vector3(P.x + 0.62, 3.1, P.z + 2.1);
      if (fish.state === "cast" || fish.state === "wait" || fish.state === "bite") {
        fish.t += dt; const k = clamp(fish.t / 0.7, 0, 1), y = fish.state === "bite" ? -0.25 : waveH(fish.bobX, fish.bobZ, ocean.t) * 0.6 + 0.05;
        fish.bob.visible = true; fish.bob.position.set(lerp(tip.x, fish.bobX, k), k < 1 ? lerp(tip.y, y, k) + Math.sin(k * Math.PI) * 3 : y + (fish.state === "wait" && Math.random() < 0.02 ? -0.06 : 0), lerp(tip.z, fish.bobZ, k));
        fish.line.visible = true; const a = fish.line.geometry.attributes.position.array; a[0] = tip.x; a[1] = tip.y; a[2] = tip.z; a[3] = fish.bob.position.x; a[4] = fish.bob.position.y; a[5] = fish.bob.position.z; fish.line.geometry.attributes.position.needsUpdate = true;
        if (fish.state === "cast" && k >= 1) { fish.state = "wait"; tone([200], 0.03, 0.03); }
        if (fish.state === "wait" && fish.t > fish.bite) { fish.state = "bite"; fish.t2 = 0; sportInfo("<b style='color:#facc15'>BITE! Tap REEL now!</b>"); tone([880, 880], 0.05, 0.05); }
        if (fish.state === "bite") { fish.t2 += dt; if (fish.t2 > 1.4) { fish.state = "missed"; fish.bob.visible = false; fish.line.visible = false; sport.el.querySelector(".sp-go").textContent = "CAST"; sportInfo("Too slow! It got away. Cast again."); } }
      }
    }
    // ---- jet ski: steer with WASD or the stick, hold GAS
    function startSki() { if (!startSport("ski")) return; ski.x = BEACH.rentX; ski.z = BEACH.sea + 3; ski.yaw = 0; ski.speed = 0; ski.roll = 0; pdone("ski"); sportInfo("\u{1F6A4} W / GAS to go \u00b7 A D or the stick to steer \u00b7 E or Quit to return"); toast("messages", "Jet ski rental", "Have fun! Stay out past the waves. We'll bring you back when you're done."); }
    function updateSki(dt) {
      let thr = (keys.w || keys.ArrowUp || pedal.gas || sport.hold ? 1 : 0) - (keys.s || keys.ArrowDown || pedal.brake ? 1 : 0), steer = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0);
      if (sMag > 0.15) { steer += Math.cos(sAng) * sMag; thr = Math.max(thr, -Math.sin(sAng) * sMag); }
      steer = clamp(steer + sport.aimDir, -1, 1); sport.el.querySelector(".sp-meter i").style.width = Math.round(clamp(Math.abs(ski.speed) / 30, 0, 1) * 100) + "%";
      ski.speed += (thr * 16 - ski.speed * 0.35) * dt; ski.speed = clamp(ski.speed, -4, 30);
      ski.yaw -= steer * dt * (0.6 + Math.min(1.4, Math.abs(ski.speed) * 0.08));
      ski.roll += (-steer * Math.min(1, Math.abs(ski.speed) / 10) * 0.45 - ski.roll) * clamp(dt * 4, 0, 1);
      let nx = ski.x + Math.sin(ski.yaw) * ski.speed * dt, nz = ski.z + Math.cos(ski.yaw) * ski.speed * dt;
      if (nz < BEACH.sea + 1.5) { nz = BEACH.sea + 1.5; ski.speed *= 0.6; }
      if (Math.abs(nx - BEACH.pierX) < 3 && nz < BEACH.pierEnd + 0.5) { nx = ski.x; ski.speed *= -0.3; tone([140], 0.05, 0.05); }
      if (nz > BEACH.sea + 320 || Math.abs(nx) > 600) { ski.yaw = lerpAngle(ski.yaw, Math.atan2(-nx, BEACH.sea + 40 - nz), clamp(dt * 1.5, 0, 1)); }
      ski.x = nx; ski.z = nz; ski.t += dt;
      const y = waveH(ski.x, ski.z, ocean.t) * 0.6 + 0.02, pitch = (waveH(ski.x + Math.sin(ski.yaw), ski.z + Math.cos(ski.yaw), ocean.t) - waveH(ski.x, ski.z, ocean.t)) * 0.6 - Math.min(0.18, ski.speed * 0.006);
      ski.g.position.set(ski.x, y, ski.z); ski.g.rotation.order = "YXZ"; ski.g.rotation.set(pitch, ski.yaw, ski.roll);
      player.pos.set(ski.x, 0, ski.z); player.yaw = ski.yaw; if (char) { char.visible = true; char.position.set(ski.x - Math.sin(ski.yaw) * 0.3, y + 0.55, ski.z - Math.cos(ski.yaw) * 0.3); char.rotation.y = ski.yaw + faceOffset; }
      sport.el.querySelector(".sp-info").innerHTML = `\u{1F6A4} <b>${Math.round(Math.abs(ski.speed) * 2.24)} mph</b> \u00b7 E or Quit to return`;
      // spray behind
      if (Math.abs(ski.speed) > 4 && Math.random() < 0.8) { const m = new T.Mesh(new T.SphereGeometry(0.12 + Math.random() * 0.1, 6, 4), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 })); m.position.set(ski.x - Math.sin(ski.yaw) * 1.6 + (Math.random() - 0.5) * 0.6, y + 0.2, ski.z - Math.cos(ski.yaw) * 1.6); scene.add(m); ski.spray.push({ m, vy: 2 + Math.random() * 2, life: 0.8 }); }
      for (let i = ski.spray.length - 1; i >= 0; i--) { const q = ski.spray[i]; q.life -= dt; q.vy -= 9 * dt; q.m.position.y += q.vy * dt; q.m.material.opacity = Math.max(0, q.life); if (q.life <= 0) { scene.remove(q.m); q.m.geometry.dispose(); ski.spray.splice(i, 1); } }
    }

    // ==================== streetlights: they switch on when it gets dark ====================
    const lamps = { head: null, pool: null, on: -1 };
    function buildLamps() {
      const spots = [];
      STREETS.forEach((X) => { for (let Z = -132; Z <= 132; Z += 44) { spots.push([X + 7.3, Z, -1, 0]); spots.push([Z, X - 7.3, 0, 1]); } });
      const N = spots.length, m4 = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
      const pole = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.14, 7, 6), new T.MeshLambertMaterial({ color: 0x374151 }), N);
      const arm = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.12, 1.8), new T.MeshLambertMaterial({ color: 0x374151 }), N);
      lamps.head = new T.InstancedMesh(new T.BoxGeometry(0.7, 0.18, 0.4), new T.MeshBasicMaterial({ color: 0x777777 }), N);
      const c = document.createElement("canvas"); c.width = c.height = 64; { const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, "rgba(255,220,150,0.9)"); gr.addColorStop(1, "rgba(255,200,120,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); }
      const poolMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });
      lamps.pool = new T.InstancedMesh(new T.PlaneGeometry(9, 9), poolMat, N);
      spots.forEach(([x, z, dx, dz], i) => {
        m4.makeTranslation(x, 3.5, z); pole.setMatrixAt(i, m4);
        const yaw = Math.atan2(dx, dz); q.setFromAxisAngle(new T.Vector3(0, 1, 0), yaw);
        m4.compose(new T.Vector3(x + dx * 0.9, 7, z + dz * 0.9), q, one); arm.setMatrixAt(i, m4);
        m4.compose(new T.Vector3(x + dx * 1.7, 6.9, z + dz * 1.7), q, one); lamps.head.setMatrixAt(i, m4);
        const qp = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2); m4.compose(new T.Vector3(x + dx * 2.2, 0.07, z + dz * 2.2), qp, one); lamps.pool.setMatrixAt(i, m4);
      });
      [pole, arm, lamps.head, lamps.pool].forEach((im) => { im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); });
      pole.castShadow = true;
    }
    function updateLamps() {
      if (!lamps.head) return; const night = clamp((0.55 - dayK) / 0.35 + wthr.cloud * 0.4, 0, 1), k = Math.round(night * 20) / 20; if (k === lamps.on) return; lamps.on = k;
      lamps.head.material.color.setRGB(0.47 + k * 0.53, 0.47 + k * 0.4, 0.47 + k * 0.1); lamps.pool.material.opacity = k * 0.55; lamps.pool.visible = k > 0.02;
    }
    // ==================== street race: drive into the start gate, hit every checkpoint, beat the clock ====================
    const RACE_START = [22, 34], RACE_CP = [[22, -66], [22, -110], [110, -110], [110, 22], [110, 110], [-22, 110], [-110, 110], [-110, 22], [-22, 22], [22, 30]];
    const MEDALS = [["\u{1F947} GOLD", 62, 600], ["\u{1F948} SILVER", 78, 300], ["\u{1F949} BRONZE", 100, 120]];
    const race = { on: false, i: 0, t: 0, count: 0, gate: null, ring: null, cool: 0, hud: null };
    function buildRace() {
      const g = new T.Group(); g.position.set(RACE_START[0], 0, RACE_START[1]); scene.add(g); race.gate = g;
      [-1, 1].forEach((sd) => wbox(g, 0.5, 6.5, 0.5, sd * 6.2, 3.25, 0, 0x111827));
      const c = document.createElement("canvas"); c.width = 512; c.height = 64; { const x = c.getContext("2d"); for (let i = 0; i < 32; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? "#111" : "#fff"; x.fillRect(i * 16, j * 16, 16, 16); } }
      const t = new T.CanvasTexture(c); canvasTex.push(t); const ban = new T.Mesh(new T.PlaneGeometry(12.4, 1.4), new T.MeshBasicMaterial({ map: t, side: T.DoubleSide })); ban.position.y = 6.2; g.add(ban);
      const lbl = new T.Mesh(new T.PlaneGeometry(6, 1), glowMat(0xffffff, 1.2, { map: signTex("STREET RACE \u{1F3C1}", "#b91c1c", "#ffffff"), side: T.DoubleSide })); lbl.position.y = 7.4; g.add(lbl);
      const pad = new T.Mesh(new T.RingGeometry(3.2, 3.8, 32), new T.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.8, side: T.DoubleSide })); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.08; g.add(pad); race.pad = pad;
      race.ring = new T.Mesh(new T.TorusGeometry(5.5, 0.35, 10, 40), new T.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })); race.ring.visible = false; scene.add(race.ring);
      race.hud = document.createElement("div"); race.hud.className = "gta-race"; race.hud.hidden = true; host.appendChild(race.hud);
    }
    function placeRing() {
      const cp = RACE_CP[race.i], prev = race.i ? RACE_CP[race.i - 1] : RACE_START; race.ring.position.set(cp[0], 4.2, cp[1]); race.ring.rotation.set(0, Math.atan2(cp[0] - prev[0], cp[1] - prev[1]), 0);
      race.ring.material.color.set(race.i === RACE_CP.length - 1 ? 0xfacc15 : 0x22d3ee); setWaypoint(cp[0], cp[1], race.i === RACE_CP.length - 1 ? "Finish" : "Checkpoint " + (race.i + 1), true);
    }
    function startRace() { race.on = true; race.i = 0; race.t = 0; race.count = 3.5; race.ring.visible = true; placeRing(); race.hud.hidden = false; tone([440], 0.12, 0.05); toast("messages", "Street race", "Hit all " + RACE_CP.length + " checkpoints. Gold under " + MEDALS[0][1] + "s!"); }
    function endRace(done) {
      race.on = false; race.ring.visible = false; race.hud.hidden = true; race.cool = 6; setWaypoint(null);
      if (!done) { flash("RACE CANCELLED"); return; }
      const t = race.t, m = MEDALS.find((q) => t <= q[1]); if (!pset.raceBest || t < pset.raceBest) pset.raceBest = +t.toFixed(2);
      if (m) { setCash(ps.cash + m[2], "Street race prize"); pdone("race"); flash(m[0] + " \u00b7 " + t.toFixed(2) + "s"); tone([523, 659, 784, 1047], 0.08, 0.06); }
      else { flash("FINISHED \u00b7 " + t.toFixed(2) + "s"); tone([392, 330], 0.1, 0.05); }
      toast("messages", "Street race", `Time ${t.toFixed(2)}s${m ? " \u2014 " + m[0] + "! +" + money(m[2]) : " (bronze is under " + MEDALS[2][1] + "s)"}. Best: ${pset.raceBest}s`); saveP();
    }
    function updateRace(dt) {
      if (race.pad) race.pad.material.opacity = 0.5 + Math.sin(performance.now() / 250) * 0.3;
      if (race.cool > 0) race.cool -= dt;
      if (!race.on) {
        if (inCar && race.cool <= 0 && !mis && !sport.on && Math.hypot(inCar.pos.x - RACE_START[0], inCar.pos.z - RACE_START[1]) < 4) startRace();
        return;
      }
      if (!inCar || dead) { endRace(false); return; }
      race.ring.rotation.z += dt * 1.5;
      if (race.count > 0) { const before = Math.ceil(race.count); race.count -= dt; inCar.speed = 0; inCar.pos.set(RACE_START[0], 0, RACE_START[1]); inCar.yaw = Math.PI;
        const n = Math.ceil(race.count); if (n !== before && n > 0) tone([440], 0.12, 0.05); race.hud.innerHTML = `<b>${n > 0 ? n : "GO!"}</b>`; if (race.count <= 0) { tone([880], 0.25, 0.07); } return; }
      race.t += dt; const cp = RACE_CP[race.i];
      race.hud.innerHTML = `\u{1F3C1} <b>${race.t.toFixed(1)}s</b> \u00b7 Checkpoint ${race.i + 1}/${RACE_CP.length}`;
      if (Math.hypot(inCar.pos.x - cp[0], inCar.pos.z - cp[1]) < 7) { race.i++; tone([988, 1319], 0.05, 0.05); if (race.i >= RACE_CP.length) { endRace(true); return; } placeRing(); }
    }

    // ==================== beach basketball: aim, power, swish ====================
    const HOOP = { x: 131, z: 164, y: 3.05, r: 0.45 };
    const hp = { ball: null, p: new T.Vector3(), v: new T.Vector3(), fly: false, n: 0, made: 0, streak: 0, spot: new T.Vector3(), scored: false, t: 0, net: null };
    function buildHoops() {
      const g = new T.Group(); scene.add(g);
      { const c = new T.Mesh(new T.PlaneGeometry(14, 12), new T.MeshLambertMaterial({ color: 0xd97706 })); c.rotation.x = -Math.PI / 2; c.position.set(HOOP.x - 6, 0.04, HOOP.z); g.add(c); dual(c, new T.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 }));
        const arc = new T.Mesh(new T.RingGeometry(5.6, 5.75, 40, 1, Math.PI / 2, Math.PI), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide })); arc.rotation.x = -Math.PI / 2; arc.position.set(HOOP.x - 0.6, 0.05, HOOP.z); g.add(arc);
        const key = new T.Mesh(new T.PlaneGeometry(4.6, 3.4), new T.MeshBasicMaterial({ color: 0xb45309 })); key.rotation.x = -Math.PI / 2; key.position.set(HOOP.x - 2.3, 0.045, HOOP.z); g.add(key); }
      wbox(g, 0.25, 4, 0.25, HOOP.x + 1.2, 2, HOOP.z, 0x1f2937); wbox(g, 1.2, 0.2, 0.2, HOOP.x + 0.6, 3.6, HOOP.z, 0x1f2937);
      const bb = wbox(g, 0.08, 1.1, 1.8, HOOP.x + 0.5, 3.5, HOOP.z, 0xf8fafc); { const sq = new T.Mesh(new T.PlaneGeometry(0.6, 0.45), new T.MeshBasicMaterial({ color: 0xdc2626 })); sq.position.set(HOOP.x + 0.45, 3.35, HOOP.z); sq.rotation.y = -Math.PI / 2; g.add(sq); }
      const rim = new T.Mesh(new T.TorusGeometry(HOOP.r, 0.03, 8, 24), new T.MeshLambertMaterial({ color: 0xea580c })); rim.rotation.x = Math.PI / 2; rim.position.set(HOOP.x, HOOP.y, HOOP.z); g.add(rim);
      hp.net = new T.Mesh(new T.CylinderGeometry(HOOP.r, HOOP.r * 0.6, 0.55, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.8 })); hp.net.position.set(HOOP.x, HOOP.y - 0.28, HOOP.z); g.add(hp.net);
      shadowify(g); buildings.push({ x: HOOP.x + 1.2, z: HOOP.z, hw: 0.4, hd: 0.4, h: 4 });
      hp.ball = new T.Mesh(new T.SphereGeometry(0.24, 16, 12), new T.MeshStandardMaterial({ color: 0xea580c, roughness: 0.7 })); { const seam = new T.Mesh(new T.TorusGeometry(0.242, 0.012, 4, 24), new T.MeshBasicMaterial({ color: 0x111111 })); hp.ball.add(seam); const s2 = seam.clone(); s2.rotation.y = Math.PI / 2; hp.ball.add(s2); }
      hp.ball.castShadow = true; hp.ball.visible = false; scene.add(hp.ball);
      props.push({ kind: "hoops", x: HOOP.x - 9, z: HOOP.z + 4.5, yaw: 0 });
    }
    const HOOP_SPOTS = [[-2.5, 0], [-3.5, -2.2], [-3.5, 2.2], [-4.6, 0], [-5.2, -2], [-5.2, 2], [-6.5, 0]];
    function startHoops() { if (!startSport("hoops")) return; hp.n = 0; hp.made = 0; hp.streak = 0; setupShot(); toast("messages", "Beach court", "Aim at the hoop, start the power meter, then let go at the right moment. Make 3 in a row!"); }
    function setupShot() {
      const [ox, oz] = HOOP_SPOTS[hp.n % HOOP_SPOTS.length]; hp.spot.set(HOOP.x + ox, 0, HOOP.z + oz); hp.fly = false; hp.scored = false;
      sport.aim = Math.atan2(HOOP.x - hp.spot.x, HOOP.z - hp.spot.z); hp.ball.visible = true; hp.p.set(hp.spot.x + Math.sin(sport.aim) * 0.4, 2.1, hp.spot.z + Math.cos(sport.aim) * 0.4); hp.ball.position.copy(hp.p);
      player.pos.copy(hp.spot); player.yaw = sport.aim;
      sportInfo(`<b>Shot ${hp.n + 1}</b> \u00b7 Made ${hp.made} \u00b7 Streak ${hp.streak} \u00b7 Best streak ${pset.hoopStreak || 0}`);
    }
    function shootHoop(p) {
      const d = Math.hypot(HOOP.x - hp.p.x, HOOP.z - hp.p.z), el = 1.15, c = Math.cos(el), dh = HOOP.y - hp.p.y, vreq = Math.sqrt(9.8 * d * d / (2 * c * c * Math.max(0.3, d * Math.tan(el) - dh))), sp = vreq + (p - 0.5) * 1.6;   // a perfect shot sits in the middle of the meter
      hp.v.set(Math.sin(sport.aim) * Math.cos(el) * sp, Math.sin(el) * sp, Math.cos(sport.aim) * Math.cos(el) * sp); hp.fly = true; hp.t = 0; tone([300, 380], 0.04, 0.04); oneShot("wave");
    }
    function updateHoops(dt) {
      hp.net.scale.y += (1 - hp.net.scale.y) * clamp(dt * 6, 0, 1);
      if (!hp.fly) { player.pos.copy(hp.spot); player.yaw = sport.aim; hp.p.set(hp.spot.x + Math.sin(sport.aim) * 0.4, 2.1 + (sport.stage === 1 ? meterVal() * 0.3 : Math.abs(Math.sin(performance.now() / 300)) * 0.05), hp.spot.z + Math.cos(sport.aim) * 0.4); hp.ball.position.copy(hp.p); return; }
      const N = 6, h = dt / N, R = 0.24;
      for (let s = 0; s < N; s++) {
        const py = hp.p.y; hp.v.y -= 9.8 * h; hp.p.addScaledVector(hp.v, h); hp.t += h;
        // backboard
        const bx = HOOP.x + 0.46; if (hp.p.x + R > bx && hp.p.x - R < bx + 0.1 && Math.abs(hp.p.z - HOOP.z) < 0.9 + R * 0.5 && hp.p.y > 2.95 - R && hp.p.y < 4.05 + R && hp.v.x > 0) { hp.p.x = bx - R; hp.v.x *= -0.55; tone([180], 0.03, 0.04); }
        // rim: push the ball off the nearest point of the ring
        const rx = hp.p.x - HOOP.x, rz = hp.p.z - HOOP.z, rd = Math.hypot(rx, rz) || 1e-4, cx = HOOP.x + rx / rd * HOOP.r, cz = HOOP.z + rz / rd * HOOP.r;
        const nx = hp.p.x - cx, ny = hp.p.y - HOOP.y, nz = hp.p.z - cz, nd = Math.hypot(nx, ny, nz);
        if (nd < R + 0.03) { const ux = nx / nd, uy = ny / nd, uz = nz / nd, vn = hp.v.x * ux + hp.v.y * uy + hp.v.z * uz; hp.p.set(cx + ux * (R + 0.031), HOOP.y + uy * (R + 0.031), cz + uz * (R + 0.031)); if (vn < 0) { hp.v.x -= 1.6 * vn * ux; hp.v.y -= 1.6 * vn * uy; hp.v.z -= 1.6 * vn * uz; } tone([520], 0.02, 0.03); }
        // through the hoop, going down?
        if (!hp.scored && py >= HOOP.y && hp.p.y < HOOP.y && Math.hypot(hp.p.x - HOOP.x, hp.p.z - HOOP.z) < HOOP.r - 0.06) { hp.scored = true; hp.net.scale.y = 1.6; hoopResult(true); }
        if (hp.p.y < R) { hp.p.y = R; hp.v.y = Math.abs(hp.v.y) * 0.6; hp.v.x *= 0.8; hp.v.z *= 0.8; if (Math.abs(hp.v.y) > 1) tone([120], 0.03, 0.04); }
      }
      hp.ball.position.copy(hp.p); hp.ball.rotation.z -= dt * 8;
      if (hp.t > 3.2 && !hp.scored && sport.wait <= 0) hoopResult(false);
      if (hp.t > 3.4 && hp.scored && sport.wait <= 0) { sport.wait = 0.01; sport.next = () => { hp.n++; setupShot(); }; }
    }
    function hoopResult(good) {
      if (good) { hp.made++; hp.streak++; if (hp.streak > (pset.hoopStreak || 0)) { pset.hoopStreak = hp.streak; saveP(); } if (hp.streak >= 3) pdone("hoops"); flash(hp.streak >= 3 ? "\u{1F525} ON FIRE! " + hp.streak + " IN A ROW" : "\u{1F3C0} SWISH!"); tone([659, 784, 1047], 0.06, 0.05); if (hp.streak % 5 === 0) setCash(ps.cash + 50, "Hoops streak bonus"); }
      else { hp.streak = 0; flash("MISS"); tone([300, 220], 0.08, 0.04); sport.wait = 1.2; sport.next = () => { hp.n++; setupShot(); }; }
    }
    // ==================== headlights on your car after dark ====================
    const hl = { light: null, on: false };
    function buildHeadlights() {
      hl.light = new T.SpotLight(0xfff1d6, 0, 46, 0.55, 0.5, 1.2); hl.light.castShadow = false; scene.add(hl.light); scene.add(hl.light.target);
    }
    function updateHeadlights() {
      if (!hl.light) return; const want = inCar && !dead && (dayK < 0.45 || wthr.rain > 0.5) ? 1 : 0;
      hl.light.intensity += ((want ? (quality === "low" ? 60 : 140) : 0) - hl.light.intensity) * 0.15; 
      if (inCar && hl.light.intensity > 0.5) { const v = inCar, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), L = (v.len || 4.4) * 0.5; hl.light.position.set(v.pos.x + fx * L, 1.1, v.pos.z + fz * L); hl.light.target.position.set(v.pos.x + fx * (L + 14), 0, v.pos.z + fz * (L + 14)); }
    }

    // ---- smoke: one shared GPU particle cloud (tyre smoke, wrecks, smoke grenades, street steam) ----
    const SMK_N = quality === "low" ? 360 : 620;
    const smk = { pos: new Float32Array(SMK_N * 3), vel: new Float32Array(SMK_N * 3), size: new Float32Array(SMK_N), alpha: new Float32Array(SMK_N), col: new Float32Array(SMK_N * 3), seed: new Float32Array(SMK_N),
      s0: new Float32Array(SMK_N), s1: new Float32Array(SMK_N), life: new Float32Array(SMK_N), age: new Float32Array(SMK_N), a0: new Float32Array(SMK_N), buoy: new Float32Array(SMK_N), drag: new Float32Array(SMK_N), lit: new Float32Array(SMK_N), i: 0, live: 0 };
    const smkGeo = new T.BufferGeometry();
    smkGeo.setAttribute("position", new T.BufferAttribute(smk.pos, 3).setUsage(T.DynamicDrawUsage));
    smkGeo.setAttribute("aSize", new T.BufferAttribute(smk.size, 1).setUsage(T.DynamicDrawUsage));
    smkGeo.setAttribute("aAlpha", new T.BufferAttribute(smk.alpha, 1).setUsage(T.DynamicDrawUsage));
    smkGeo.setAttribute("aColor", new T.BufferAttribute(smk.col, 3).setUsage(T.DynamicDrawUsage));
    smkGeo.setAttribute("aSeed", new T.BufferAttribute(smk.seed, 1));
    smkGeo.setAttribute("aLit", new T.BufferAttribute(smk.lit, 1).setUsage(T.DynamicDrawUsage));
    for (let i = 0; i < SMK_N; i++) smk.seed[i] = Math.random() * 6.28;
    const smkMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 400 }, uLight: { value: 1 } },
      vertexShader: "attribute float aSize; attribute float aAlpha; attribute vec3 aColor; attribute float aSeed; attribute float aLit; uniform float uScale; varying float vA; varying vec3 vC; varying float vS; varying float vL;" +
        "void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vA = aAlpha; vC = aColor; vS = aSeed; vL = aLit;" +
        " gl_PointSize = aAlpha > 0.002 ? min(aSize * uScale / max(-mv.z, 0.5), 420.0) : 0.0; }",
      fragmentShader: "uniform float uLight; varying float vA; varying vec3 vC; varying float vS; varying float vL;" +
        "void main(){ vec2 d = gl_PointCoord - 0.5; float ang = atan(d.y, d.x); float r = dot(d, d) * 4.0 * (1.0 + 0.16 * sin(ang * 5.0 + vS) + 0.08 * sin(ang * 9.0 - vS * 2.0));" +
        " if (r > 1.0) discard; float a = vA * (1.0 - r) * (1.0 - r * 0.6); float sh = 0.82 + 0.18 * (0.5 - d.y);" +
        " gl_FragColor = vec4(vC * sh * mix(1.0, uLight, vL), a); }" });
    const smkPts = new T.Points(smkGeo, smkMat); smkPts.frustumCulled = false; smkPts.renderOrder = 5; scene.add(smkPts);
    // emit one puff. size grows s0 -> s1 over its life, fades out; buoy pushes it up, drag slows it
    function emitSmoke(x, y, z, vx, vy, vz, s0, s1, life, r, g, b, a0, buoy, drag, lit) {
      const i = smk.i; smk.i = (smk.i + 1) % SMK_N;
      smk.pos[i * 3] = x; smk.pos[i * 3 + 1] = y; smk.pos[i * 3 + 2] = z; smk.vel[i * 3] = vx; smk.vel[i * 3 + 1] = vy; smk.vel[i * 3 + 2] = vz;
      smk.col[i * 3] = r; smk.col[i * 3 + 1] = g; smk.col[i * 3 + 2] = b;
      smk.s0[i] = s0; smk.s1[i] = s1; smk.life[i] = life; smk.age[i] = 0; smk.a0[i] = a0; smk.buoy[i] = buoy || 0; smk.drag[i] = drag == null ? 0.8 : drag; smk.lit[i] = lit == null ? 1 : lit;
      smk.size[i] = s0; smk.alpha[i] = 0.001;
    }
    const SMK_RATE = quality === "low" ? 0.5 : 1;
    // how many puffs to emit this frame for a given rate per second (keeps the fraction)
    function smkCount(o, key, rate, dt) { o[key] = (o[key] || 0) + rate * SMK_RATE * dt; const n = Math.floor(o[key]); o[key] -= n; return n; }
    // long-lived smoke sources: wrecks, blown-up pumps, crashed planes
    const smokeSrc = [];
    function addSmokeSource(x, y, z, dur, ref, big) { const o = smokeSrc.find((s) => ref && s.ref === ref); if (o) { o.t = dur; return; } smokeSrc.push({ x, y, z, t: dur, dur, ref, big: big || 1 }); }
    // smoke grenade clouds
    const smokeClouds = []; let smokeHideT = 0;
    function cloudR(c) { return c.t > c.dur ? 0 : Math.min(15, 5 + c.t * 4) * (c.t > c.dur - 2 ? (c.dur - c.t) / 2 : 1); }
    function inSmoke(pt) { return smokeClouds.some((c) => Math.hypot(pt.x - c.x, pt.z - c.z) < cloudR(c) * 0.9); }
    function smokeBlocks(ax, az, bx, bz) {
      for (const c of smokeClouds) { const R = cloudR(c) * 0.85; if (R <= 0) continue; const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; const k = clamp(((c.x - ax) * dx + (c.z - az) * dz) / L, 0, 1);
        if (Math.hypot(ax + dx * k - c.x, az + dz * k - c.z) < R) return true; }
      return false;
    }
    function popSmoke(x, z) {
      smokeClouds.push({ x, z, t: 0, dur: 15 }); pdone && pdone("smoke");
      for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, sp = 3 + Math.random() * 5; emitSmoke(x, 1 + Math.random(), z, Math.cos(a) * sp, 1 + Math.random() * 1.5, Math.sin(a) * sp, 3, 12 + Math.random() * 5, 6, 0.74, 0.76, 0.78, 0.75, 0.1, 0.7, 1); }
      hiss(1.4);
    }
    function hiss(dur) {
      if (!pset.sound) return; try { ensureAudio(); if (!actx) return; const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.5);
        const src = actx.createBufferSource(), f = actx.createBiquadFilter(), gn = actx.createGain(); f.type = "highpass"; f.frequency.value = 2500; gn.gain.value = 0.08;
        src.buffer = buf; src.connect(f); f.connect(gn); gn.connect(actx.destination); src.start(); } catch (e) {}
    }
    // steam vents in the streets: they puff more at night and in the rain
    const VENTS = [];
    function buildVents() {
      const mids = [-88, -44, 0, 44, 88];
      STREETS.forEach((s, si) => mids.forEach((m, mi) => { if ((si * 3 + mi * 2) % 4 !== 0) return; const side = (si + mi) % 2 ? 2.6 : -2.6;
        VENTS.push({ x: s + side, z: m + (mi % 2 ? 7 : -7) }); VENTS.push({ x: m + (si % 2 ? -7 : 7), z: s - side }); }));
      const im = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 0.08, 14), new T.MeshLambertMaterial({ color: 0x2b2b2b }), VENTS.length), grate = new T.InstancedMesh(new T.BoxGeometry(1.5, 0.1, 0.12), new T.MeshLambertMaterial({ color: 0x111111 }), VENTS.length * 3);
      const M = new T.Matrix4(); VENTS.forEach((v, i) => { M.makeTranslation(v.x, 0.05, v.z); im.setMatrixAt(i, M); for (let k = 0; k < 3; k++) { M.makeTranslation(v.x, 0.07, v.z + (k - 1) * 0.45); grate.setMatrixAt(i * 3 + k, M); } v.ph = Math.random() * 10; });
      im.receiveShadow = true; scene.add(im); scene.add(grate);
    }
    function updateVents(dt) {
      const night = 1 - dayK, wet = wthr.rain || 0, rate = (0.9 + night * 2.2 + wet * 2.5);
      for (const v of VENTS) {
        const dx = v.x - camera.position.x, dz = v.z - camera.position.z; if (dx * dx + dz * dz > 150 * 150) continue;
        v.ph += dt; const gust = 0.6 + 0.4 * Math.sin(v.ph * 0.9) + (Math.sin(v.ph * 0.23) > 0.85 ? 1.5 : 0);
        const n = smkCount(v, "acc", rate * gust, dt);
        for (let i = 0; i < n; i++) emitSmoke(v.x + (Math.random() - 0.5) * 1.2, 0.4, v.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8, 2.6 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8, 1.2, 5.5 + wet * 2, 2.6 + night, 0.96, 0.97, 1, 0.32 + night * 0.12 + wet * 0.1, 0.5, 0.9, 0.3);
      }
    }
    function updateSmokeFx(dt) {
      // point size: world size -> pixels at this screen height and field of view
      smkMat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
      // tyre smoke, wrecks and steam
      for (let i = smokeSrc.length - 1; i >= 0; i--) { const s = smokeSrc[i]; s.t -= dt;
        if (s.t <= 0 || (s.ref && s.ref.wreck === false)) { smokeSrc.splice(i, 1); continue; }
        const k = s.t / s.dur, n = smkCount(s, "acc", (3 + 9 * k) * s.big, dt);
        for (let j = 0; j < n; j++) emitSmoke(s.x + (Math.random() - 0.5) * 2, s.y, s.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 1.5, 4 + Math.random() * 3, (Math.random() - 0.5) * 1.5, 2.2 * s.big, (9 + Math.random() * 4) * s.big, 4.5, 0.07, 0.065, 0.06, 0.62 + 0.25 * k, 0.9, 0.5, 1);
        if (s.dur - s.t < 10 && Math.random() < dt * 8) emitSmoke(s.x + (Math.random() - 0.5) * 1.5, s.y - 0.5, s.z + (Math.random() - 0.5) * 1.5, 0, 3, 0, 1.2, 2.4, 0.5, 2.4, 0.9, 0.25, 0.8, 1, 0.5, 0);
      }
      for (let i = smokeClouds.length - 1; i >= 0; i--) { const c = smokeClouds[i]; c.t += dt; if (c.t > c.dur + 6) { smokeClouds.splice(i, 1); continue; }
        if (c.t < c.dur - 2.5) { const R = cloudR(c), n = smkCount(c, "acc", 16, dt);
          for (let j = 0; j < n; j++) { const a = Math.random() * 6.28, rr = Math.sqrt(Math.random()) * R * 0.75; emitSmoke(c.x + Math.cos(a) * rr, 1 + Math.random() * 3, c.z + Math.sin(a) * rr, Math.cos(a) * 1.2, 0.4 + Math.random() * 0.6, Math.sin(a) * 1.2, 6, 15 + Math.random() * 6, 5.5, 0.7, 0.72, 0.74, 0.7, 0.05, 0.6, 1); } } }
      // hiding in smoke: the police lose sight and your stars drain away
      if (wanted > 0 && !dead && inSmoke(player.pos)) { smokeHideT += dt; heat.seen = false;
        if (smokeHideT > 3.5) { smokeHideT = 0; if (wanted <= 1) { loseCops(); flash("HIDDEN IN THE SMOKE"); } else { wanted--; updateStars(); flash("HIDING IN SMOKE  \u2605-1"); } } }
      else smokeHideT = Math.max(0, smokeHideT - dt);
      updateVents(dt);
      // move, grow and fade every puff
      let live = 0; const wind = 0.7;
      for (let i = 0; i < SMK_N; i++) { if (smk.life[i] <= 0) continue; smk.age[i] += dt; const k = smk.age[i] / smk.life[i];
        if (k >= 1) { smk.life[i] = 0; smk.alpha[i] = 0; continue; } live++;
        const dr = Math.exp(-smk.drag[i] * dt), j = i * 3;
        smk.vel[j] *= dr; smk.vel[j + 1] = smk.vel[j + 1] * dr + smk.buoy[i] * dt; smk.vel[j + 2] *= dr;
        smk.pos[j] += (smk.vel[j] + wind) * dt; smk.pos[j + 1] += smk.vel[j + 1] * dt; smk.pos[j + 2] += (smk.vel[j + 2] + wind * 0.4) * dt;
        const e = 1 - (1 - k) * (1 - k); smk.size[i] = smk.s0[i] + (smk.s1[i] - smk.s0[i]) * e;
        smk.alpha[i] = smk.a0[i] * Math.min(1, k * 8) * Math.pow(1 - k, 1.4);
      }
      smk.live = live;
      // night darkens smoke (steam stays a bit brighter)
      smkMat.uniforms.uLight.value = 0.38 + 0.62 * dayK;
      if (live || smk.was) { const at = smkGeo.attributes; at.position.needsUpdate = at.aSize.needsUpdate = at.aAlpha.needsUpdate = at.aColor.needsUpdate = at.aLit.needsUpdate = true; }
      smk.was = live > 0;
    }
    // rear-wheel smoke for burnouts and drifts
    function wheelSmoke(v, rate, dt, big) {
      const n = smkCount(DRV, "smk", rate, dt); if (!n) return;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw), half = (v.len || 4.4) * 0.32;
      for (let i = 0; i < n; i++) { const sd = i % 2 ? 0.95 : -0.95, x = v.pos.x - fx * half + rx * sd, z = v.pos.z - fz * half + rz * sd;
        emitSmoke(x, 0.6, z, -fx * (2 + Math.random() * 2) + rx * sd * 1.2 + (Math.random() - 0.5), 0.8 + Math.random(), -fz * (2 + Math.random() * 2) + rz * sd * 1.2 + (Math.random() - 0.5),
          1.6 * big, (6 + Math.random() * 3) * big, 2.6 + Math.random(), 0.95, 0.95, 0.96, 0.5, 0.35, 0.9, 1); }
    }

    // ---- PULSE: a beach club with a neon dance floor, a light show, a fog machine and music ----
    const CLUB = { x: -120, z: 163, W: 30, D: 20, H: 9 };
    const club = { g: null, inner: null, cones: [], ball: null, mixer: null, gain: null, noise: null, nextT: 0, step: 0, strips: [], tt: [], fogCol: [0.85, 0.8, 1], near: false };
    function buildClub() {
      const { x: cx, z: cz, W, D, H } = CLUB, g = new T.Group(); g.position.set(cx, 0, cz); scene.add(g); club.g = g;
      wground(cx, cz, W, D, 0x120d1c).position.y = 0.06;
      const C = 0x1c1830;
      wbox(g, W, H, 0.6, 0, H / 2, D / 2, C); wbox(g, 0.6, H, D, -W / 2, H / 2, 0, C); wbox(g, 0.6, H, D, W / 2, H / 2, 0, C);
      wbox(g, 12, H, 0.6, -9, H / 2, -D / 2, C); wbox(g, 12, H, 0.6, 9, H / 2, -D / 2, C); wbox(g, 6, H - 4.4, 0.6, 0, H - (H - 4.4) / 2, -D / 2, C);
      wsolid(cx, cz + D / 2, W / 2, 0.5, H); wsolid(cx - W / 2, cz, 0.5, D / 2, H); wsolid(cx + W / 2, cz, 0.5, D / 2, H); wsolid(cx - 9, cz - D / 2, 6, 0.5, H); wsolid(cx + 9, cz - D / 2, 6, 0.5, H);
      const roof = wbox(g, W + 1, 0.6, D + 1, 0, H + 0.3, 0, 0x0f0c18); world.halls.push({ roof, rect: { x: cx, z: cz, hw: W / 2, hd: D / 2 } });
      // neon trim and the sign over the door
      const strip = (w, x, y, z, col, rotY) => { const m = new T.Mesh(new T.BoxGeometry(w, 0.22, 0.12), glowMat(col, 1.6)); m.position.set(x, y, z); if (rotY) m.rotation.y = rotY; g.add(m); club.strips.push(m); return m; };
      strip(W + 0.4, 0, H - 0.2, -D / 2 - 0.4, 0xff2bd6); strip(W + 0.4, 0, 0.5, -D / 2 - 0.4, 0x22d3ee); strip(D + 0.4, -W / 2 - 0.4, H - 0.2, 0, 0xff2bd6, Math.PI / 2); strip(D + 0.4, W / 2 + 0.4, H - 0.2, 0, 0xff2bd6, Math.PI / 2);
      strip(6.4, 0, 4.5, -D / 2 - 0.4, 0x22d3ee);
      const sign = new T.Mesh(new T.PlaneGeometry(10, 1.9), glowMat(0xffffff, 1.5, { map: signTex("PULSE \u00b7 BEACH CLUB", "#14061f", "#ff5be1", 640, 120) })); sign.position.set(0, H - 1.7, -D / 2 - 0.34); sign.rotation.y = Math.PI; g.add(sign);
      const inner = new T.Group(); g.add(inner); club.inner = inner;
      // DJ booth with spinning records
      wbox(inner, 7, 1.5, 1.8, 0, 0.75, D / 2 - 2.6, 0x111827); { const p = new T.Mesh(new T.PlaneGeometry(6.6, 1.1), glowMat(0x22d3ee, 1.2)); p.position.set(0, 0.75, D / 2 - 3.52); p.rotation.y = Math.PI; inner.add(p); club.strips.push(p); }
      [-1.6, 1.6].forEach((x) => { const t = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, 0.06, 20), new T.MeshLambertMaterial({ color: 0x0a0a0a })); t.position.set(x, 1.54, D / 2 - 2.6); inner.add(t); const l = new T.Mesh(new T.BoxGeometry(0.5, 0.03, 0.08), new T.MeshBasicMaterial({ color: 0xff2bd6 })); l.position.y = 0.04; t.add(l); club.tt.push(t); });
      wbox(inner, 1.4, 3.4, 1.2, -5.2, 1.7, D / 2 - 1.4, 0x0b0b10); wbox(inner, 1.4, 3.4, 1.2, 5.2, 1.7, D / 2 - 1.4, 0x0b0b10);          // speakers
      [-5.2, 5.2].forEach((x) => [1, 2.5].forEach((y) => { const c = new T.Mesh(new T.CircleGeometry(0.45, 18), new T.MeshLambertMaterial({ color: 0x27272a })); c.position.set(x, y, D / 2 - 2.02); c.rotation.y = Math.PI; inner.add(c); }));
      // fog machines either side of the booth
      [-3.8, 3.8].forEach((x) => wbox(inner, 0.9, 0.6, 0.9, x, 0.3, D / 2 - 2, 0x3f3f46));
      // disco ball and sweeping light cones from the ceiling
      const ball = new T.Mesh(new T.IcosahedronGeometry(1.1, 2), new T.MeshStandardMaterial({ color: 0xe5e7eb, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: 0x3a3a46 })); ball.position.set(0, H - 2, 1.5); inner.add(ball); club.ball = ball;
      wbox(inner, 0.05, 1.4, 0.05, 0, H - 0.7, 1.5, 0x9ca3af);
      const ch = H - 0.6, cg = new T.ConeGeometry(2.4, ch, 18, 1, true); cg.translate(0, -ch / 2, 0);
      [[-9, -4], [9, -4], [-9, 6], [9, 6], [0, -6]].forEach(([x, z], i) => { const piv = new T.Group(); piv.position.set(x, H - 0.4, z); inner.add(piv);
        const m = new T.Mesh(cg, new T.MeshBasicMaterial({ color: 0xff00ff, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); piv.add(m);
        const hd = new T.Mesh(new T.CylinderGeometry(0.35, 0.45, 0.6, 10), new T.MeshLambertMaterial({ color: 0x18181b })); piv.add(hd); club.cones.push({ piv, m, i }); });
      // the dance floor (animated neon tiles)
      new Promise((res, rej) => { if (!window.GLTFLoader) return rej(new Error("no loader")); new window.GLTFLoader().load("assets/models/gta/world/dancefloor.glb", res, undefined, rej); }).then((gl) => {
        const f = gl.scene; f.scale.setScalar(2.2); f.position.set(0, 0.09, 1.5); inner.add(f);
        if (gl.animations.length) { club.mixer = new T.AnimationMixer(f); gl.animations.forEach((a) => club.mixer.clipAction(a).play()); }
      }).catch((e) => { console.warn("[GTA] dance floor", e); const f = new T.Mesh(new T.PlaneGeometry(15, 15), glowMat(0x7c3aed, 0.8)); f.rotation.x = -Math.PI / 2; f.position.set(0, 0.09, 1.5); inner.add(f); });
      addProp("dance", cx, cz + 1.5, 0);
    }
    // ---- club music: a little four-on-the-floor loop made with WebAudio (120 BPM, A minor)
    const CLUB_BASS = [55, 43.65, 65.41, 49], CLUB_CH = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]];
    function clubNote(type, f, t, dur, vol, f2, lp) {
      const o = actx.createOscillator(), gn = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.5);
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      let last = o; if (lp) { const fl = actx.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = lp; o.connect(fl); last = fl; }
      last.connect(gn); gn.connect(club.gain); o.start(t); o.stop(t + dur + 0.02);
    }
    function clubNoise(t, dur, vol, hp) {
      const src = actx.createBufferSource(), fl = actx.createBiquadFilter(), gn = actx.createGain(); src.buffer = club.noise; fl.type = "highpass"; fl.frequency.value = hp;
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0008, t + dur); src.connect(fl); fl.connect(gn); gn.connect(club.gain); src.start(t); src.stop(t + dur + 0.02);
    }
    function clubStep(st, t) {
      const bar = Math.floor(st / 16) % 4, s = st % 16, ch = CLUB_CH[bar];
      if (s % 4 === 0) clubNote("sine", 150, t, 0.28, 0.9, 42);
      if (s === 4 || s === 12) clubNoise(t, 0.16, 0.35, 1200);
      if (s % 4 === 2) clubNoise(t, 0.09, 0.16, 7000); else if (s % 2 === 1) clubNoise(t, 0.035, 0.06, 9000);
      if (s % 4 === 2 || s === 15) clubNote("sawtooth", CLUB_BASS[bar] * 2, t, 0.2, 0.22, 0, 500);
      if (s === 0 || s === 6 || s === 10) ch.forEach((f) => clubNote("square", f, t, 0.18, 0.035, 0, 1800));
      if (bar % 2 === 1 && s % 2 === 0) clubNote("triangle", ch[(s / 2) % 3] * 2, t, 0.12, 0.05);
    }
    function updateClubMusic(d) {
      const inside = Math.abs(player.pos.x - CLUB.x) < CLUB.W / 2 && Math.abs(player.pos.z - CLUB.z) < CLUB.D / 2;
      const vol = !pset.sound || dead ? 0 : inside ? 0.45 : 0.45 * clamp(1 - (d - 16) / 34, 0, 1) * 0.6;
      if (vol <= 0.005 && !club.gain) return;
      try { ensureAudio(); } catch (e) { return; } if (!actx) return;
      if (!club.gain) { club.gain = actx.createGain(); club.gain.gain.value = 0; club.gain.connect(actx.destination); const n = actx.sampleRate; club.noise = actx.createBuffer(1, n, n); const dd = club.noise.getChannelData(0); for (let i = 0; i < n; i++) dd[i] = Math.random() * 2 - 1; }
      club.gain.gain.setTargetAtTime(vol, actx.currentTime, 0.15);
      if (vol <= 0.005) return;
      const now = actx.currentTime; if (club.nextT < now - 0.1) { club.nextT = now + 0.05; club.step = 0; }
      while (club.nextT < now + 0.25) { clubStep(club.step, club.nextT); club.nextT += 0.125; club.step++; }
    }
    // beat clock (seconds into the loop), shared by the lights and the dance game
    const clubBeat = () => actx && actx.state === "running" && club.gain && pset.sound ? (actx.currentTime - (club.nextT - club.step * 0.125)) * 2 : simNow() * 2;
    function updateClub(dt) {
      if (!club.g) return;
      const d = Math.hypot(player.pos.x - CLUB.x, player.pos.z - CLUB.z);
      updateClubMusic(d);
      club.near = d < 90; club.inner.visible = club.near; if (!club.near) return;
      if (club.mixer) club.mixer.update(dt);
      const b = clubBeat(), pulse = Math.pow(1 - (b % 1), 3), t = simNow();
      club.ball.rotation.y += dt * 0.7; club.tt.forEach((r) => { r.rotation.y += dt * 3.5; });
      club.cones.forEach((c) => { c.piv.rotation.x = Math.sin(t * 0.8 + c.i * 1.3) * 0.5; c.piv.rotation.z = Math.cos(t * 0.65 + c.i * 2.1) * 0.5;
        c.m.material.color.setHSL(((Math.floor(b / 4) * 0.21 + c.i * 0.2) % 1), 1, 0.55); c.m.material.opacity = 0.08 + 0.12 * pulse; });
      club.strips.forEach((m, i) => { m.material.color.setHSL((Math.floor(b / 2) * 0.13 + i * 0.09) % 1, 1, 0.45 + 0.25 * pulse); });
      // fog machine: low clouds that roll across the dance floor, tinted by the lights
      if (d < 60) { const hue = (Math.floor(b / 4) * 0.21) % 1, col = new T.Color().setHSL(hue, 0.6, 0.85);
        const n = smkCount(club, "fogAcc", 9, dt);
        for (let i = 0; i < n; i++) { const sx = i % 2 ? -3.8 : 3.8; emitSmoke(CLUB.x + sx, 0.5, CLUB.z + CLUB.D / 2 - 2.6, -sx * 0.35 + (Math.random() - 0.5), 0.15, -2.6 - Math.random() * 1.5, 1.5, 8 + Math.random() * 3, 6.5, col.r, col.g, col.b, 0.34, 0.03, 0.45, 0.15); } }
    }
    // ---- dance with Riley: hit the moves on the beat
    const dnc = { on: false, cues: [], t: 0, score: 0, combo: 0, best: 0, hits: 0, el: null, spin: 0, mv: -1, mvT: 0, endT: 0 };
    const DMOVES = ["\u2B05\uFE0F", "\u27A1\uFE0F", "\u2B06\uFE0F", "\u2B07\uFE0F"], DMOVE_NAMES = ["SPIN LEFT", "SPIN RIGHT", "HANDS UP", "KICK"];
    function danceHUD(on) {
      if (!dnc.el) {
        const el = document.createElement("div"); el.className = "gta-dance"; el.innerHTML = '<div class="dn-top"><span>\u{1FAA9} <b class="dn-score">0</b></span><span class="dn-combo"></span><button class="dn-quit">Quit</button></div><div class="dn-lane"><div class="dn-target"></div><div class="dn-notes"></div><div class="dn-judge"></div></div><div class="dn-pads">' +
          [0, 2, 3, 1].map((m) => `<button data-m="${m}">${DMOVES[m]}</button>`).join("") + '</div><div class="dn-keys">Tap the move when it reaches the ring \u00b7 arrow keys or WASD work too</div>';
        host.appendChild(el); dnc.el = el;
        el.querySelectorAll(".dn-pads button").forEach((bt) => bt.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); danceHit(+bt.dataset.m); }));
        el.querySelector(".dn-quit").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); endSport(true); });
        el.addEventListener("pointerdown", (e) => e.stopPropagation());
      }
      dnc.el.hidden = !on;
    }
    function startDance() {
      if (!startSport("dance")) return; if (sport.el) sport.el.hidden = true;
      danceHUD(true); dnc.on = true; dnc.score = 0; dnc.combo = 0; dnc.best = 0; dnc.hits = 0; dnc.spin = 0; dnc.endT = 0; dnc.mv = -1;
      // the moves land on every other beat, starting two beats from the next bar line
      const b0 = Math.ceil(clubBeat() / 4) * 4 + 4; dnc.b0 = b0; dnc.cues = [];
      const notes = dnc.el.querySelector(".dn-notes"); notes.innerHTML = "";
      for (let k = 0; k < 16; k++) { const m = k < 4 ? [2, 3, 0, 1][k] : Math.floor(Math.random() * 4), n = document.createElement("i"); n.textContent = DMOVES[m]; notes.appendChild(n); dnc.cues.push({ b: b0 + k * 2, m, res: null, el: n }); }
      player.pos.set(CLUB.x - 1.8, 0, CLUB.z + 1.5); player.yaw = Math.PI / 2;
      mate.follow = true; mate.rode = false; mate.x = CLUB.x + 1.8; mate.z = CLUB.z + 1.5; mate.yaw = -Math.PI / 2;
      danceInfo(); sayLine("Riley", "Ooh, I love this song! Follow the moves!");
    }
    function danceInfo() { if (!dnc.el) return; dnc.el.querySelector(".dn-score").textContent = dnc.score.toLocaleString("en-US"); dnc.el.querySelector(".dn-combo").textContent = dnc.combo > 1 ? "COMBO \u00d7" + dnc.combo : ""; }
    function danceJudge(txt, cls) { const j = dnc.el.querySelector(".dn-judge"); j.textContent = txt; j.className = "dn-judge " + cls; void j.offsetWidth; j.classList.add("pop"); }
    function danceHit(m) {
      if (!dnc.on || dnc.endT) return; const b = clubBeat();
      const c = dnc.cues.find((q) => !q.res && Math.abs(q.b - b) < 0.75); if (!c) return;
      const off = Math.abs(c.b - b);
      if (c.m !== m) { c.res = "miss"; dnc.combo = 0; danceJudge("WRONG MOVE", "bad"); tone([200, 150], 0.05, 0.03); }
      else { const perfect = off < 0.28; c.res = perfect ? "perfect" : "good"; dnc.combo++; dnc.best = Math.max(dnc.best, dnc.combo); dnc.hits++;
        dnc.score += Math.round((perfect ? 100 : 50) * (1 + Math.min(dnc.combo, 10) * 0.1)); danceJudge(perfect ? "PERFECT!" : "GOOD", perfect ? "perf" : "good");
        dnc.mv = m; dnc.mvT = 0; if (m === 0) dnc.spin += Math.PI * 2; else if (m === 1) dnc.spin -= Math.PI * 2; else if (m === 2) oneShot("wave"); else oneShot("kick"); }
      c.el.classList.add(c.res); danceInfo();
    }
    function danceKey(k, down) {
      const map = { ArrowLeft: 0, a: 0, ArrowRight: 1, d: 1, ArrowUp: 2, w: 2, ArrowDown: 3, s: 3 };
      if (k in map) { if (down) danceHit(map[k]); return true; }
      if (down && (k === "Escape" || k === "e")) { endSport(true); return true; }
      return k === " " || k === "f" || k === "g" || k === "t" || k === "x";
    }
    function updateDance(dt) {
      if (!dnc.on) return; const b = clubBeat();
      const lane = dnc.el.querySelector(".dn-lane").clientWidth || 300;
      dnc.cues.forEach((c) => { const ahead = c.b - b; if (!c.res && ahead < -0.75) { c.res = "miss"; c.el.classList.add("miss"); dnc.combo = 0; danceJudge("MISS", "bad"); danceInfo(); }
        const x = 34 + ahead * (lane - 60) / 6; c.el.style.transform = `translateX(${Math.round(x)}px)`; c.el.style.opacity = ahead > 6 || ahead < -1.5 ? 0 : c.res === "miss" ? 0.25 : c.res ? 0 : 1; });
      if (dnc.spin) { const st = Math.sign(dnc.spin) * Math.min(Math.abs(dnc.spin), dt * 14); player.yaw += st; dnc.spin -= st; if (Math.abs(dnc.spin) < 1e-3) { dnc.spin = 0; player.yaw = Math.PI / 2; } }
      dnc.mvT += dt; if (dnc.mvT > 0.9) dnc.mv = -1;
      const last = dnc.cues[dnc.cues.length - 1];
      if (!dnc.endT && b > last.b + 1.5) {
        dnc.endT = simNow(); const ok = dnc.hits >= 10;
        danceJudge(ok ? (dnc.hits >= 15 ? "AMAZING!" : "NICE MOVES!") : "KEEP PRACTICING", ok ? "perf" : "good");
        sayLine("Riley", ok ? (dnc.hits >= 15 ? "Wow! Who taught you to dance like that?!" : "You've got moves! That was so fun.") : "Ha! We'll get it next time.");
        if (ok) { pdone("dance"); puffHearts(mate.x, 3, mate.z, 8); tone([523, 659, 784, 1047], 0.08, 0.05); }
        toast("messages", "PULSE dance floor", dnc.hits + " / 16 moves \u00b7 " + dnc.score.toLocaleString("en-US") + " points \u00b7 best combo " + dnc.best);
      }
      if (dnc.endT && simNow() - dnc.endT > 3.2) endSport(false);
    }
    function endDance() { dnc.on = false; danceHUD(false); player.yaw = Math.PI / 2; }
    function danceCamera(dt) {
      const t = simNow(), want = new T.Vector3(CLUB.x + Math.sin(t * 0.4) * 2.5, 6.2, CLUB.z + 1.5 - 8.6);
      camera.position.lerp(want, clamp(dt * 3, 0, 1)); camera.lookAt(CLUB.x, -1.2, CLUB.z + 1.5);
    }

    // ---- STRIKE BAY: a bowling alley on the east beach (model in metres, lanes run east toward the pins)
    const BWL = { x: 75, z: 161.5, S: 1.8, mx: 11.6, mz: -27.34, laneZ: -26.07 };
    // model coordinates -> world (the model is turned 180 degrees so the lounge faces the pier)
    const bwW = (mx, mz) => [BWL.x - (mx - BWL.mx) * BWL.S, BWL.z - (mz - BWL.mz) * BWL.S];
    // lane coordinates (u: metres from the foul line toward the pins, v: metres across) -> world
    const bwL = (u, v) => bwW(19.5 - u, BWL.laneZ + v);
    const BW_U0 = 25.1, BW_HALF = 0.5, BW_RB = 0.11, BW_RP = 0.06;
    const bw = { g: null, ball: null, pins: [], ceil: [], line: null, frame: 0, roll: 0, total: 0, first: 0, fly: false, t: 0, settle: 0, b: null, frames: [] };
    function pinGeo() {
      const pts = [[0, 0], [0.028, 0], [0.04, 0.05], [0.058, 0.14], [0.06, 0.2], [0.045, 0.28], [0.028, 0.34], [0.03, 0.4], [0.034, 0.44], [0.028, 0.49], [0, 0.5]].map(([r, y]) => new T.Vector2(r, y));
      return new T.LatheGeometry(pts, 12);
    }
    function buildBowling() {
      const [x0, z0] = bwW(30.19, -32.62), [x1, z1] = bwW(-7, -22.06);
      const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1), cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2, W = maxX - minX, D = maxZ - minZ, H = 7.2;
      BWL.box = { minX, maxX, minZ, maxZ };
      const g = new T.Group(); g.position.set(cx, 0, cz); scene.add(g); bw.g = g;
      const C = 0x1e3a5f;
      wbox(g, W + 0.8, H, 0.4, 0, H / 2, -D / 2 - 0.2, C); wbox(g, W + 0.8, H, 0.4, 0, H / 2, D / 2 + 0.2, C); wbox(g, 0.4, H, D, -W / 2 - 0.2, H / 2, 0, C); wbox(g, 0.4, H, D, W / 2 + 0.2, H / 2, 0, C);
      const roof = wbox(g, W + 1.4, 0.5, D + 1.4, 0, H + 0.25, 0, 0x0f172a); world.halls.push({ roof, rect: { x: cx, z: cz, hw: W / 2, hd: D / 2 } });
      wsolid(cx, minZ - 0.2, W / 2 + 0.4, 0.4, H); wsolid(cx, maxZ + 0.2, W / 2 + 0.4, 0.4, H); wsolid(minX - 0.2, cz, 0.4, D / 2, H); wsolid(maxX + 0.2, cz, 0.4, D / 2, H);
      // the lanes themselves are off-limits on foot; the ball returns are solid
      { const [lx] = bwL(0.4, 0); wsolid((lx + maxX) / 2, cz, (maxX - lx) / 2, D / 2 - 0.4, 2); }
      [-29.8, -27.33, -24.86].forEach((mz) => { const [x, z] = bwW(22.15, mz); wsolid(x, z, 2.1, 0.8, 1.6); });
      // outside: neon stripes, a pin on the roof, signs and a front door facing the pier
      const neon = (w, x, y, z, col, ry) => { const m = new T.Mesh(new T.BoxGeometry(w, 0.25, 0.12), glowMat(col, 1.6)); m.position.set(x, y, z); if (ry) m.rotation.y = ry; g.add(m); return m; };
      neon(W + 0.8, 0, H - 0.3, -D / 2 - 0.45, 0xf59e0b); neon(W + 0.8, 0, H - 0.3, D / 2 + 0.45, 0xf59e0b); neon(D, -W / 2 - 0.45, H - 0.3, 0, 0xf59e0b, Math.PI / 2);
      const sTex = signTex("STRIKE BAY \u00b7 BOWLING", "#0b1d3a", "#fbbf24", 640, 110);
      { const m = new T.Mesh(new T.PlaneGeometry(14, 2.4), glowMat(0xffffff, 1.5, { map: sTex })); m.position.set(0, H - 1.8, -D / 2 - 0.42); m.rotation.y = Math.PI; g.add(m); }
      { const m = new T.Mesh(new T.PlaneGeometry(10, 1.7), glowMat(0xffffff, 1.5, { map: sTex })); m.position.set(-W / 2 - 0.42, H - 1.7, 0); m.rotation.y = -Math.PI / 2; g.add(m); }
      { const pin = new T.Mesh(pinGeo(), new T.MeshLambertMaterial({ color: 0xffffff })); pin.scale.setScalar(9); pin.position.set(-W / 2 + 4, H + 0.5, 0); g.add(pin);
        const band = new T.Mesh(new T.CylinderGeometry(0.31, 0.31, 0.25, 12), new T.MeshLambertMaterial({ color: 0xdc2626 })); band.position.set(-W / 2 + 4, H + 0.5 + 0.36 * 9, 0); g.add(band); }
      // doors: outside on the west wall, an EXIT inside
      wbox(g, 0.3, 4.2, 3.6, -W / 2 - 0.45, 2.1, 0, 0x7c2d12); { const m = new T.Mesh(new T.PlaneGeometry(3, 0.7), glowMat(0xffffff, 1.4, { map: signTex("BOWL \u2192", "#7c2d12", "#fde68a", 256, 60) })); m.position.set(-W / 2 - 0.62, 4.7, 0); m.rotation.y = -Math.PI / 2; g.add(m); }
      { const d = new T.Mesh(new T.PlaneGeometry(2.6, 3.8), new T.MeshLambertMaterial({ color: 0x7c2d12 })); d.position.set(-W / 2 + 0.12, 1.9, 0); d.rotation.y = Math.PI / 2; g.add(d);
        const e = new T.Mesh(new T.PlaneGeometry(1.6, 0.5), glowMat(0x22c55e, 1.6, { map: signTex("EXIT", "#14532d", "#bbf7d0", 192, 60) })); e.position.set(-W / 2 + 0.13, 4.2, 0); e.rotation.y = Math.PI / 2; g.add(e); }
      addProp("bowldoor", minX - 0.5, cz, -Math.PI / 2); addProp("bowlexit", minX + 0.4, cz, Math.PI / 2);
      { const [x, z] = bwL(-1.2, 0); addProp("bowl", x, z, 0); }
      buildSnackBar(55, maxZ - 1.0);
      // pins and a ball for lane 2, plus full racks on the other lanes
      const pg = pinGeo(), pm = new T.MeshLambertMaterial({ color: 0xf8fafc }), stripe = new T.MeshLambertMaterial({ color: 0xdc2626 });
      const rack = []; for (let r = 0; r < 4; r++) for (let k = 0; k <= r; k++) rack.push([BW_U0 + r * 0.19, (k - r / 2) * 0.24]);
      bw.rack = rack;
      rack.forEach(() => { const p = new T.Group(); const m = new T.Mesh(pg, pm); p.add(m); const st = new T.Mesh(new T.CylinderGeometry(0.031, 0.031, 0.03, 10), stripe); st.position.y = 0.36; p.add(st); p.scale.setScalar(BWL.S); scene.add(p); bw.pins.push({ g: p }); });
      const rackIM = (geo, mat, k) => { const im = new T.InstancedMesh(geo, mat, 30), M = new T.Matrix4(), Sc = new T.Matrix4().makeScale(BWL.S * k, BWL.S * k, BWL.S * k); let i = 0;
        [-23.54, -28.58, -31.09].forEach((mz) => rack.forEach(([u, v]) => { const [x, z] = bwW(19.5 - u, mz + v); M.makeTranslation(x, 0, z).multiply(Sc); im.setMatrixAt(i++, M); })); scene.add(im); return im; };
      bw.deco = rackIM(pg, pm, 1);
      // the uploaded pin and ball models replace the simple ones once they load
      const glb = (f) => new Promise((res, rej) => { if (!window.GLTFLoader) return rej(new Error("no loader")); new window.GLTFLoader().load("assets/models/gta/world/" + f, (g) => res(g.scene), undefined, rej); });
      glb("pin.glb").then((m) => { let mesh = null; m.updateMatrixWorld(true); m.traverse((o) => { if (o.isMesh && !mesh) mesh = o; }); if (!mesh) return;
        const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld), k = 0.5 / 0.38;
        bw.pins.forEach((p) => { p.g.clear(); const c = new T.Mesh(geo, mesh.material); c.scale.setScalar(k); p.g.add(c); });
        scene.remove(bw.deco); bw.deco = rackIM(geo, mesh.material, k); }).catch((e) => console.warn("[GTA] pin", e));
      glb("ball.glb").then((m) => { const box = new T.Box3().setFromObject(m), r = box.getSize(new T.Vector3()).x / 2 || 0.13; m.scale.setScalar(BW_RB * BWL.S / r); bw.ball.material.visible = false; bw.ball.add(m); }).catch((e) => console.warn("[GTA] ball", e));
      bw.ball = new T.Mesh(new T.SphereGeometry(BW_RB * BWL.S, 18, 14), new T.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.25, metalness: 0.2 })); bw.ball.visible = false; scene.add(bw.ball);
      { const geo = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]); bw.line = new T.Line(geo, new T.LineBasicMaterial({ color: 0xfbbf24 })); bw.line.visible = false; scene.add(bw.line); }
      resetRack(true);
      new Promise((res, rej) => { if (!window.GLTFLoader) return rej(new Error("no loader")); new window.GLTFLoader().load("assets/models/gta/world/bowling.glb", res, undefined, rej); }).then((gl) => {
        const m = gl.scene; m.scale.setScalar(BWL.S); m.rotation.y = Math.PI; m.position.set(BWL.x + BWL.mx * BWL.S, 0, BWL.z + BWL.mz * BWL.S);
        m.traverse((o) => { if (!o.isMesh) return; if (/^Bowling_pin/.test(o.name)) o.visible = false; o.updateWorldMatrix(true, false); const bb = new T.Box3().setFromObject(o); if (bb.min.y > 3.2 * BWL.S) bw.ceil.push(o); });
        scene.add(m); bw.model = m;
      }).catch((e) => console.warn("[GTA] bowling", e));
    }
    // the snack bar along the back wall: espresso machine, juice dispenser, donuts, apples and cider
    const foodModels = {};
    function buildSnackBar(x, z) {
      const g = new T.Group(); g.position.set(x, 0, z); scene.add(g);
      wbox(g, 7, 1.1, 1.2, 0, 0.55, 0, 0x7c2d12); wbox(g, 7.2, 0.08, 1.3, 0, 1.14, 0, 0xe7e5e4, { rough: 0.3 });
      wbox(g, 7, 2.6, 0.3, 0, 2.2, 0.75, 0x44403c); [1.55, 2.3].forEach((y) => wbox(g, 6.6, 0.06, 0.4, 0, y, 0.4, 0xd6d3d1));
      { const sg = new T.Mesh(new T.PlaneGeometry(5, 0.8), glowMat(0xffffff, 1.4, { map: signTex("SNACK BAR", "#7c2d12", "#fde68a", 512, 90) })); sg.position.set(0, 3.9, 0.6); sg.rotation.y = Math.PI; g.add(sg); }
      wsolid(x, z, 3.6, 0.7, 1.2);
      const put = (m, px, py, pz, ry, big) => { m.position.set(px, py, pz); if (ry) m.rotation.y = ry; g.add(m); shadowify(m, !!big, false);
        m.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; if (o.userData.hiSrc) dual(o, o.userData.hiSrc); } }); return m; };
      // normModel centres a model; this sets it down on a surface at height y
      const stand = (src, len, px, y, pz, ry, big) => { const m = normModel(src, len), box = new T.Box3().setFromObject(m); return put(m, px, y - box.min.y, pz, ry, big); };
      const prep = (o) => { o.traverse((q) => { if (q.isMesh && q.material && q.material.transmission) { q.material.transmission = 0; q.material.transparent = true; q.material.opacity = 0.45; q.material.depthWrite = false; } }); return lowify(o); };
      loadGLB("assets/models/gta/world/espresso.glb").then((o) => { foodModels.espresso = prep(o); stand(o, 2.3, -2.1, 1.18, 0.05, Math.PI, true); }).catch((e) => console.warn("[GTA] espresso", e));
      loadGLB("assets/models/gta/world/donut.glb").then((o) => { foodModels.donut = prep(o); const tray = wbox(g, 1.9, 0.06, 0.9, 0.6, 1.21, -0.05, 0xfef3c7);
        for (let i = 0; i < 6; i++) stand(o, 0.46, 0.6 - 0.62 + (i % 3) * 0.62, 1.24, -0.05 - 0.22 + Math.floor(i / 3) * 0.44, i * 0.7); }).catch((e) => console.warn("[GTA] donut", e));
      loadGLB("assets/models/gta/world/apple.glb").then((o) => { foodModels.apple = prep(o); const bowl = new T.Mesh(new T.CylinderGeometry(0.55, 0.35, 0.22, 16, 1, true), new T.MeshLambertMaterial({ color: 0x1e40af, side: T.DoubleSide })); put(bowl, 2.5, 1.29, -0.05);
        for (let i = 0; i < 5; i++) stand(o, 0.34, 2.5 + Math.cos(i * 1.26) * 0.22, 1.2 + (i === 4 ? 0.2 : 0), -0.05 + Math.sin(i * 1.26) * 0.22, i); }).catch((e) => console.warn("[GTA] apple", e));
      loadGLB("assets/models/gta/world/cider.glb").then((o) => { foodModels.cider = prep(o); for (let i = 0; i < 4; i++) stand(o, 0.65, -2.4 + i * 0.5, 1.58, 0.4, i * 0.4); for (let i = 0; i < 3; i++) stand(o, 0.65, 1.6 + i * 0.5, 2.33, 0.4, i); }).catch((e) => console.warn("[GTA] cider", e));
      addProp("snack", x, z, Math.PI);
    }
    function resetRack(all) {
      bw.rack.forEach(([u, v], i) => { const p = bw.pins[i]; if (all || !p.down) { p.u = u; p.v = v; p.vu = p.vv = 0; p.down = false; p.tilt = 0; p.dir = 0; p.gone = false; p.g.visible = true; } else { p.gone = true; p.g.visible = false; } placePin(p); });
    }
    function placePin(p) { const [x, z] = bwL(p.u, p.v); p.g.position.set(x, 0, z); p.g.rotation.set(0, 0, 0); if (p.tilt) { p.g.rotation.y = p.dir; p.g.rotateZ(p.tilt); } }
    const bwInside = () => BWL.box && player.pos.x > BWL.box.minX && player.pos.x < BWL.box.maxX && player.pos.z > BWL.box.minZ && player.pos.z < BWL.box.maxZ;
    function bowlDoor(out) {
      const { minX } = BWL.box, cz = (BWL.box.minZ + BWL.box.maxZ) / 2;
      if (out) { player.pos.set(minX - 3.5, 0, cz); player.yaw = -Math.PI / 2; flash("Left STRIKE BAY"); }
      else { player.pos.set(minX + 3.2, 0, cz); player.yaw = Math.PI / 2; flash("\u{1F3B3} STRIKE BAY \u00b7 $10 a game"); }
      tone([520, 390], 0.05, 0.03);
    }
    function startBowlingAgain() { if (ps.cash < 10) { flash("It costs " + money(10)); return; } setCash(ps.cash - 10, "STRIKE BAY bowling"); bw.frame = 0; bw.roll = 0; bw.total = 0; bw.frames = []; resetRack(true); bw.off = 0; sport.aim = Math.PI / 2; bowlSetup(); bowlInfo(); }
    function startBowling() {
      if (!startSport("bowl")) return;
      bw.frame = 0; bw.roll = 0; bw.total = 0; bw.frames = []; bw.fly = false; bw.settle = 0; resetRack(true);
      sport.aim = Math.PI / 2; bw.off = 0; bowlSetup(); bowlInfo();
    }
    function bowlSetup() { const [x, z] = bwL(-0.7, bw.off - 0.32); player.pos.set(x, 0, z); player.yaw = Math.PI / 2; bw.ball.visible = true; const [bx, bz] = bwL(0, bw.off); bw.ball.position.set(bx, BW_RB * BWL.S, bz); bw.line.visible = true; }
    function bowlInfo(extra) {
      const done = bw.frames.map((f) => f.x ? "X" : f.sp ? f.a + "/" : f.a + f.b).join(" \u00b7 ");
      sportInfo(`<b>STRIKE BAY</b> \u00b7 Frame ${Math.min(bw.frame + 1, 5)}/5 \u00b7 Ball ${bw.roll + 1} \u00b7 Score <b>${bw.total}</b>${done ? "<br><small>" + done + "</small>" : ""}${extra ? "<br>" + extra : ""}`);
    }
    function bowlThrow(p) {
      if (bw.fly) return; const ang = sport.aim - Math.PI / 2;     // + is to the right of the lane (toward -v)
      bw.b = { u: 0, v: bw.off, vu: 6.5 + p * 5.5, vv: -Math.tan(ang) * (6.5 + p * 5.5), hook: (p - 0.72) * 0.7, gutter: false };
      bw.fly = true; bw.t = 0; bw.settle = 0; bw.line.visible = false; oneShot("wave"); tone([140, 110], 0.18, 0.05);
    }
    function bowlStep(h) {
      const b = bw.b;
      if (!b.gutter) b.vv += b.hook * h; b.u += b.vu * h; b.v += b.vv * h;
      if (!b.gutter && Math.abs(b.v) > BW_HALF && b.u < BW_U0 - 0.3) { b.gutter = true; b.v = Math.sign(b.v) * 0.62; b.vv = 0; }
      for (const p of bw.pins) { if (p.gone) continue;
        if (!b.gutter) { const du = p.u - b.u, dv = p.v - b.v, d = Math.hypot(du, dv); if (d < BW_RB + BW_RP && d > 1e-4) { const nu = du / d, nv = dv / d, vn = b.vu * nu + b.vv * nv;
          if (vn > 0) { const k = 1.2 + Math.random() * 0.5; p.vu += nu * vn * k + (Math.random() - 0.5) * 0.5; p.vv += nv * vn * k + (Math.random() - 0.5) * 1.2; b.vu -= nu * vn * 0.3; b.vv -= nv * vn * 0.3; if (vn * k > 0.4) p.down = true; }
          const push = BW_RB + BW_RP - d; p.u += nu * push; p.v += nv * push; } }
        for (const q of bw.pins) { if (q === p || q.gone) continue; const du = q.u - p.u, dv = q.v - p.v, d = Math.hypot(du, dv); if (d < BW_RP * 2.1 && d > 1e-4) { const nu = du / d, nv = dv / d, rel = (p.vu - q.vu) * nu + (p.vv - q.vv) * nv;
          if (rel > 0) { const j = rel * (0.7 + Math.random() * 0.2); p.vu -= nu * j; p.vv -= nv * j; q.vu += nu * j; q.vv += nv * j; if (j > 0.45) { p.down = true; q.down = true; } } const push = (BW_RP * 2.1 - d) / 2; p.u -= nu * push; p.v -= nv * push; q.u += nu * push; q.v += nv * push; } }
      }
      for (const p of bw.pins) { if (p.gone) continue; const f = Math.exp(-(p.down ? 2.2 : 6) * h); p.vu *= f; p.vv *= f; p.u += p.vu * h; p.v += p.vv * h;
        if (p.u > BW_U0 + 1.1 || Math.abs(p.v) > 0.75) { p.gone = true; p.down = true; p.g.visible = false; } }
    }
    function updateBowl(dt) {
      if (!bw.g) return;
      // hide the alley's ceiling while you're inside so the camera can see in
      const inside = bwInside() && !inCar; if (bw.ceilIn !== inside) { bw.ceilIn = inside; bw.ceil.forEach((o) => { o.visible = !inside; }); }
      if (!(sport.on && sport.kind === "bowl")) return;
      sport.aim = Math.PI / 2;
      if (!bw.fly && !bw.settle && !bw.over) {           // aiming: slide left / right along the foul line
        if (sport.aimDir) { bw.off = clamp(bw.off + sport.aimDir * dt * 0.35, -0.42, 0.42); bowlSetup(); }
        const ang = sport.aim - Math.PI / 2, [ax, az] = bwL(0, bw.off), [bx, bz] = bwL(BW_U0, bw.off - Math.tan(ang) * BW_U0);
        const a = bw.line.geometry.attributes.position; a.setXYZ(0, ax, 0.12, az); a.setXYZ(1, bx, 0.12, bz); a.needsUpdate = true; bw.line.visible = true; return;
      }
      if (bw.fly) { bw.t += dt; const n = 6; for (let i = 0; i < n; i++) bowlStep(dt / n);
        const b = bw.b, [x, z] = bwL(b.u, b.v); bw.ball.position.set(x, BW_RB * BWL.S, z); bw.ball.rotation.z -= b.vu * dt * 4;
        if (b.u > BW_U0 + 1.3 || bw.t > 6) { bw.fly = false; bw.ball.visible = false; bw.settle = 2.2; tone([90, 70], 0.25, 0.06); } }
      else if (bw.settle) { bw.settle -= dt; const n = 4; for (let i = 0; i < n; i++) { const b = bw.b; b.u = 99; bowlStep(dt / n); } if (bw.settle <= 0) { bw.settle = 0; bowlScore(); } }
      bw.pins.forEach((p) => { if (p.gone) return; if (p.down) { const sp = Math.hypot(p.vu, p.vv); if (sp > 0.05) p.dir = Math.atan2(p.vv, p.vu); p.tilt = Math.min(Math.PI / 2, p.tilt + dt * 7); } placePin(p); });
    }
    function bowlScore() {
      const downNow = bw.pins.filter((p) => p.down).length;
      if (bw.roll === 0) {
        bw.first = downNow;
        if (downNow === 10) { bw.frames.push({ x: true, a: 10, b: 0 }); bw.total += 20; flash("\u{1F3B3} STRIKE!"); pdone("bowl"); tone([523, 659, 784, 1047], 0.08, 0.06); return bowlNext(); }
        bw.roll = 1; flash(downNow ? downNow + " PIN" + (downNow > 1 ? "S" : "") : "GUTTER BALL"); resetRack(false); bowlSetup(); bowlInfo(); return;
      }
      const second = downNow - bw.first, spare = downNow === 10;
      bw.frames.push({ sp: spare, a: bw.first, b: second }); bw.total += downNow + (spare ? 5 : 0);
      flash(spare ? "\u2728 SPARE!" : second + " more \u00b7 " + downNow + " this frame"); if (spare) tone([523, 784], 0.08, 0.05);
      bowlNext();
    }
    function bowlNext() {
      bw.frame++; bw.roll = 0; resetRack(true);
      if (bw.frame >= 5) { const best = pset.bowlBest || 0; if (bw.total > best) { pset.bowlBest = bw.total; saveP(); }
        toast("messages", "STRIKE BAY", "Final score " + bw.total + (bw.total > best ? " \u00b7 new best!" : " \u00b7 best " + best)); bowlInfo("<b>Game over!</b> Tap BOWL to play again or Quit.");
        bw.over = true; bw.ball.visible = false; bw.line.visible = false; return; }
      bowlSetup(); bowlInfo();
    }
    function bowlCamera(dt) {
      let cu = -3.6, cy = 2.4, lu = 16, ly = 0.3;
      if (bw.fly && bw.b) { cu = Math.min(bw.b.u - 3, BW_U0 - 3.6); cy = 1.4; lu = cu + 8; }
      else if (bw.settle) { cu = BW_U0 - 3.6; cy = 1.5; lu = BW_U0 + 0.4; ly = 0; }
      const [x, z] = bwL(cu, bw.b && (bw.fly || bw.settle) ? 0 : bw.off), [lx, lz] = bwL(lu, 0);
      camera.position.lerp(new T.Vector3(x, cy * BWL.S, z), clamp(dt * 4, 0, 1)); camera.lookAt(lx, ly * BWL.S, lz);
    }
    // ---- every frame
    function updateWorld(dt) {
      updateSmokeFx(dt); updateClub(dt); updateBowl(dt);
      updateClock(dt); updateLamps(); updateRace(dt); updateHeadlights(); updateSport(dt); updateJunk(dt); updateOcean(dt); updateSnake(dt); updateBlanket(dt); updateKid(dt); updateMate(dt); updateDogs(dt); updateHearts(dt); updateTalk(dt); updateGas(dt); updateGold(dt);
      if (rushT > 0) { rushT -= dt; if (rushT <= 0) { host.classList.remove("rush"); flash("Sugar crash... \u{1F634}"); } }
      if (world.fountain) world.fountain.position.y = 1.02 + Math.sin(nowMs() / 400) * 0.03;
      if (world.bankRoof && world.bankRect) { const r = world.bankRect, ins = !inCar && Math.abs(player.pos.x - r.x) < r.hw && Math.abs(player.pos.z - r.z) < r.hd + 1; world.bankRoof.visible = !ins; }
      world.halls.forEach((h) => { const r = h.rect; h.roof.visible = inCar || !(Math.abs(player.pos.x - r.x) < r.hw && Math.abs(player.pos.z - r.z) < r.hd + 1); });
    }
    function loadProps() {
      buildHouse(); try { buildWorld(); } catch (e) { console.warn("[GTA] world", e); }
      loadGLB("assets/models/gta/props/cash.glb").then((src) => { if (torn) return; cashSrc = src; initLoot(); fillSafe(); }).catch((e) => console.warn("[GTA] cash", e));
      planProps();
      props.filter((p) => p.kind === "mart").forEach((p) => { p.g = buildMart(p.x, p.z, p.yaw); });
      props.filter((p) => p.kind === "pc").forEach((p) => { p.g = buildPC(p.x, p.z, p.yaw); });
      props.filter((p) => p.kind === "guns").forEach((p) => { p.g = buildGunCounter(p.x, p.z, p.yaw); });
      props.filter((p) => p.kind === "surplus").forEach((p) => { p.g = buildSurplusCounter(p.x, p.z, p.yaw); });
      loadGLB("assets/models/gta/props/water.glb").then((src) => { if (torn) return; const mart = props.find((p) => p.kind === "mart"); if (!mart) return;
        for (let i = 0; i < 5; i++) { const b = normModel(src, 0.34); b.position.set(-1.6 + i * 0.26, 1.35, 0.45); mart.g.add(b); shadowify(b, true, false); } }).catch(() => {});
      ["atm", "vend"].forEach((kind) => {
        const def = PROPS[kind];
        loadGLB(def.url).then((src) => {
          if (torn) return;
          src.traverse((o) => { if (o.isMesh && o.material && !o.userData.dualed) { o.userData.dualed = true; const hi = o.material, lo = new T.MeshLambertMaterial({ map: hi.map || null, color: hi.color || 0xffffff }); o.material = lo; o.userData.hiSrc = hi; } });
          const box = new T.Box3().setFromObject(src), sz = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
          props.filter((p) => p.kind === kind).forEach((p) => {
            const m = src.clone(true); m.position.set(-c.x, -box.min.y, -c.z);
            const inner = new T.Group(); inner.add(m); inner.rotation.y = def.yaw0; inner.scale.setScalar(def.h / sz.y);
            const g = new T.Group(); g.add(inner); g.position.set(p.x, p.onPad ? 0.6 : 0, p.z); g.rotation.y = p.yaw; scene.add(g);
            m.traverse((o) => { if (o.isMesh && o.userData.hiSrc) dual(o, o.userData.hiSrc); }); shadowify(g); p.g = g;
          });
          if (quality !== "low") applyQuality();
        }).catch((e) => console.warn("[GTA] prop " + kind, e));
      });
    }
    function nearProp() {
      let best = null, bd = 1e9;
      props.forEach((p) => { const off = P_OFF[p.kind] || 2.6, fx = p.x + Math.sin(p.yaw) * off, fz = p.z + Math.cos(p.yaw) * off, d = Math.hypot(player.pos.x - fx, player.pos.z - fz); if (d < bd) { bd = d; best = p; } });
      return best && bd < (P_RAD[best.kind] || 3) ? best : null;
    }
    // ---- the menu you get at an ATM, a FIZZ machine or the Corner Mart (the game waits while it is open) ----
    let shopOpen = null;
    const MART = [
      { id: "water", n: "Harbor Spring water", d: "+12 health", p: 3, hp: 12, i: "\u{1F4A7}" },
      { id: "snack", n: "Granola bar", d: "+15 health", p: 4, hp: 15, i: "\u{1F36B}" },
      { id: "sand", n: "Turkey sandwich", d: "+30 health", p: 9, hp: 30, i: "\u{1F96A}" },
      { id: "kit", n: "First-aid kit", d: "Full health", p: 25, hp: 100, i: "\u{1FA79}" },
      { id: "lotto", n: "Scratch card", d: "Win up to $500", p: 5, i: "\u{1F3AB}" },
      { id: "console", n: "GameBox console", d: "Delivered to your safe house TV", p: 250, i: "\u{1F3AE}" },
    ];
    const SNACK = [
      { id: "donut", n: "Glazed donut", d: "+15 health", p: 3, hp: 15, i: "\u{1F369}" },
      { id: "apple", n: "Crisp apple", d: "+10 health", p: 2, hp: 10, i: "\u{1F34E}" },
      { id: "juice", n: "Fresh orange juice", d: "+12 health", p: 3, hp: 12, i: "\u{1F9C3}" },
      { id: "espresso", n: "Espresso", d: "+8 health \u00b7 wide awake", p: 4, hp: 8, i: "\u2615" },
      { id: "cider", n: "Harbor Springs sparkling cider", d: "+25 health \u00b7 pop the cork!", p: 6, hp: 25, i: "\u{1F37E}" },
    ];
    const FIZZ = [
      { id: "mega", n: "Mega FIZZ (sugar rush!)", d: "Run super fast for 25 seconds", p: 10, hp: 5, i: "\u26A1" },
      { id: "classic", n: "FIZZ Classic", d: "+8 health", p: 2, hp: 8, i: "\u{1F964}" },
      { id: "zero", n: "FIZZ Zero", d: "+8 health", p: 2, hp: 8, i: "\u{1F9CA}" },
      { id: "cherry", n: "FIZZ Cherry", d: "+10 health", p: 3, hp: 10, i: "\u{1F352}" },
      { id: "glass", n: "FIZZ Cane \u00b7 glass bottle", d: "+25 health \u00b7 real cane sugar", p: 4, hp: 25, i: "\u{1FAE7}" },
    ];
    const shopEl = host.querySelector("#gta-shop"), shopCard = shopEl.querySelector(".gta-shop-card");
    const sav = () => pset.savings || 0;
    function shopNote(t, bad) { const n = shopCard.querySelector(".gta-shop-note"); if (n) { n.textContent = t; n.classList.toggle("bad", !!bad); } }
    function renderShop() {
      const p = shopOpen; if (!p) return; const def = PROPS[p.kind]; let body = "";
      if (p.kind === "safe") {
        body = `<div class="gta-shop-bal"><span>Cash<b>${money(ps.cash)}</b></span><span>In the safe<b>${money(pset.safe || 0)}</b></span></div>
          <div class="gta-shop-sec">Put in <small>cash in your safe is safe from police fines</small></div>
          <div class="gta-shop-row">${[100, 1000, "all"].map((a, i) => `<button data-atm="dep" data-amt="${a}"><kbd>${i + 1}</kbd>${a === "all" ? "All" : "$" + a}</button>`).join("")}</div>
          <div class="gta-shop-sec">Take out</div>
          <div class="gta-shop-row">${[100, 1000, "all"].map((a, i) => `<button data-atm="wd" data-amt="${a}"><kbd>${i + 4}</kbd>${a === "all" ? "All" : "$" + a}</button>`).join("")}</div>`;
      } else if (p.kind === "bed") {
        body = `<div class="gta-shop-bal one"><span>Health<b>${Math.round(health)}</b></span><span>Wanted<b>${wanted ? "\u2605".repeat(wanted) : "None"}</b></span></div>
          <button class="gta-shop-it" data-buy="sleep"><kbd>1</kbd><i>\u{1F634}</i><span>Sleep<small>Full health, and you wake up here after being wasted or busted</small></span><b>Free</b></button>`;
      } else if (p.kind === "atm") {
        const robbed = (p.robbedUntil || 0) > Date.now();
        if (atmStage === "pin") body = `<div class="atm"><div class="atm-scr"><div class="atm-logo">COASTLINE BANK</div><div class="atm-msg">Please enter your PIN</div><div class="atm-pin">${"\u25CF ".repeat(atmPin.length)}${"_ ".repeat(4 - atmPin.length)}</div><small>Any 4 numbers · tap the keys or type them</small></div>
          <div class="atm-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "\u232B", 0, "OK"].map((k) => `<button data-pin="${k}">${k}</button>`).join("")}</div>
          <button class="atm-rob" data-rob="1" ${robbed ? "disabled" : ""}>${robbed ? "Already busted open" : "\u{1F528} Break it open (crime)"}</button></div>`;
        else if (atmStage === "rob") body = `<div class="atm"><div class="atm-scr warn"><div class="atm-logo">\u26A0 TAMPER ALARM</div><div class="atm-msg">Cracking the cash box\u2026</div><div class="atm-bar"><i style="width:${Math.round(atmRob * 100)}%"></i></div><small>Police are on the way</small></div></div>`;
        else body = `<div class="atm"><div class="atm-scr"><div class="atm-logo">COASTLINE BANK</div><div class="atm-bal"><span>Cash<b>${money(ps.cash)}</b></span><span>Savings<b>${money(sav())}</b></span></div><small>Money in savings is safe from police fines</small></div>
          <div class="gta-shop-sec">Deposit</div>
          <div class="gta-shop-row">${[100, 500, "all"].map((a, i) => `<button data-atm="dep" data-amt="${a}"><kbd>${i + 1}</kbd>${a === "all" ? "All" : "$" + a}</button>`).join("")}</div>
          <div class="gta-shop-sec">Withdraw</div>
          <div class="gta-shop-row">${[100, 500, "all"].map((a, i) => `<button data-atm="wd" data-amt="${a}"><kbd>${i + 4}</kbd>${a === "all" ? "All" : "$" + a}</button>`).join("")}</div>
          <button class="atm-rob" data-rob="1" ${robbed ? "disabled" : ""}>${robbed ? "This ATM is empty" : "\u{1F528} Break it open (crime)"}</button></div>`;
      } else if (p.kind === "kid") {
        body = `<div class="gta-shop-bal one"><span>Sam<b>${kid.follow ? "With you" : "At home"}</b></span><span>Cash<b>${money(ps.cash)}</b></span></div>` +
          [["hi5", "\u270B", "High five!", "Up top"], ["follow", kid.follow ? "\u{1F3E0}" : "\u{1F6B6}", kid.follow ? "Go home, Sam" : "Come with me", kid.follow ? "Sam walks back home" : "Sam follows you and rides in your car"],
           ["joke", "\u{1F602}", "Tell me a joke", "Sam knows a LOT of jokes"], ["movie", "\u{1F3AC}", "Movie night", "Watch a movie on the projector at home"], ["cash", "\u{1F4B5}", "Give Sam $20", "For snacks"]]
            .map((r, i) => `<button class="gta-shop-it" data-buy="kid:${r[0]}"><kbd>${i + 1}</kbd><i>${r[1]}</i><span>${r[2]}<small>${r[3]}</small></span><b></b></button>`).join("");
      } else if (p.kind === "body") {
        const v = inCar, hp = v ? Math.round(v.hp == null ? 100 : v.hp) : 100, cost = Math.max(0, Math.round((100 - hp) * 6)), fixed = hp >= 100;
        body = `<div class="gta-shop-bal one"><span>${escP(v ? v.name : "No car")}<b>${hp}% health</b></span><span>Cash<b>${money(ps.cash)}</b></span></div>
          <button class="gta-shop-it" data-buy="body:fix" ${fixed ? "disabled" : ""}><kbd>1</kbd><i>\u{1F527}</i><span>${fixed ? "Fully repaired \u2714" : "Repair everything"}<small>${fixed ? "Good as new" : "Fix every dent, then you can paint it"}</small></span><b>${fixed ? "" : money(cost)}</b></button>
          <div class="gta-shop-sec">Paint \u00b7 ${money(150)}${fixed ? "" : " \u00b7 repair the car first"}</div>
          <div class="paint-row">${PAINTS.map((c, i) => `<button class="paint-sw" data-buy="body:paint:${i}" style="background:${c[1]}" title="${c[0]}" ${fixed ? "" : "disabled"}><span>${c[0]}</span></button>`).join("")}</div>`;
      } else if (p.kind === "partner") {
        body = `<div class="gta-shop-bal one"><span>Riley<b>${mate.follow ? "With you" : "At home"}</b></span><span>Love<b>${"\u2764".repeat(Math.min(5, 1 + Math.floor((pset.kisses || 0) / 3)))}</b></span></div>` +
          [["kiss", "\u{1F48B}", "Kiss on the cheek", "Aww"], ["follow", mate.follow ? "\u{1F3E0}" : "\u{1F46B}", mate.follow ? "See you at home" : "Come with me", mate.follow ? "Riley heads home" : "Riley follows you and rides along"],
           ["chat", "\u{1F4AC}", "How was your day?", "Riley always has a story"], ["date", "\u{1F3A1}", "Date night", "Ride the Harbor Wheel together ($10)"]]
            .map((r, i) => `<button class="gta-shop-it" data-buy="mate:${r[0]}"><kbd>${i + 1}</kbd><i>${r[1]}</i><span>${r[2]}<small>${r[3]}</small></span><b></b></button>`).join("");
      } else if (p.kind === "dog") {
        const d = p.dog;
        body = `<div class="gta-shop-bal one"><span>${d.name}<b>${d.follow ? "With you" : d.mode === "fetch" ? "Fetching!" : d.happy > 0.6 ? "Very happy" : "Happy"}</b></span><span>Dogs petted<b>${pset.pets || 0}</b></span></div>` +
          [["pet", "\u270B", "Pet " + d.name, "Good dog!"], ["treat", "\u{1F9B4}", "Give a treat", "A dog biscuit ($2)"], ["fetch", "\u{1FAB5}", "Throw a stick", d.name + " brings it right back"],
           ["follow", d.follow ? "\u{1F3E0}" : "\u{1F43E}", d.follow ? "Stay here" : "Come with me", d.follow ? d.name + " stays and plays here" : d.name + " trots along with you"]]
            .map((r, i) => `<button class="gta-shop-it" data-buy="dog:${r[0]}"><kbd>${i + 1}</kbd><i>${r[1]}</i><span>${r[2]}<small>${r[3]}</small></span><b></b></button>`).join("");
      } else if (p.kind === "snake") {
        const ago = pset.snakeFed == null ? null : Math.max(0, Math.floor((gameMin() - pset.snakeFed) / 60));
        body = `<div class="gta-shop-bal one"><span>Noodle<b>${ago == null ? "Hungry!" : ago < 24 ? "Full \u{1F60B}" : "Hungry!"}</b></span><span>Last meal<b>${ago == null ? "Never" : ago + "h ago"}</b></span></div>` +
          [["feed", "\u{1F42D}", "Feed Noodle", "A frozen mouse treat ($5)"], ["pet", "\u270B", "Pet Noodle", "Very gently"], ["name", "\u{1F4AC}", "Snake facts", "Learn something about Noodle"]]
            .map((r, i) => `<button class="gta-shop-it" data-buy="snake:${r[0]}"><kbd>${i + 1}</kbd><i>${r[1]}</i><span>${r[2]}<small>${r[3]}</small></span><b></b></button>`).join("");
      } else if (p.kind === "todo") {
        const L = TODO.map(([k, t]) => [k === "stars" ? t + " (" + starCount() + "/" + STARS_N + ")" : t, todoDone(k)]), n = L.filter((x) => x[1]).length;
        body = `<div class="gta-shop-bal one"><span>Done<b>${n} / ${L.length}</b></span><span>Cash<b>${money(ps.cash)}</b></span></div><div class="todo">` + L.map(([t, ok]) => `<div class="todo-i ${ok ? "ok" : ""}"><i>${ok ? "\u2714" : ""}</i>${escP(t)}</div>`).join("") + `</div>`;
      } else if (p.kind === "vault") {
        const robbed = (p.robbedUntil || 0) > Date.now();
        body = atmStage === "rob" ? `<div class="atm"><div class="atm-scr warn"><div class="atm-logo">\u26A0 VAULT ALARM</div><div class="atm-msg">Drilling the time lock\u2026</div><div class="atm-bar"><i style="width:${Math.round(atmRob * 100)}%"></i></div><small>Every cop in Harbor County is coming</small></div></div>`
          : `<div class="atm"><div class="atm-scr"><div class="atm-logo">COASTLINE BANK \u00b7 VAULT</div><div class="atm-msg">${robbed ? "The vault is empty. Come back later." : "Time lock: CLOSED"}</div><small>${robbed ? "They're still counting what's missing" : "There's a LOT of cash behind this door"}</small></div>
            <button class="atm-rob" data-rob="1" ${robbed ? "disabled" : ""}>${robbed ? "Already cracked" : "\u{1F529} Drill the vault (crime, 3 stars)"}</button></div>`;
      } else if (p.kind === "surplus") {
        body = `<div class="gta-shop-bal one"><span>Cash<b>${money(ps.cash)}</b></span><span>Smoke<b>${inv.smoke}</b></span><span>Grenades<b>${inv.grenade}</b></span></div>` +
          `<button class="gta-shop-it" data-buy="smoke:1"><kbd>1</kbd><i>\u{1F32B}\uFE0F</i><span>Smoke grenade<small>Huge gray cloud for 15 s. Cops can't see you inside it.</small></span><b>${money(50)}</b></button>` +
          `<button class="gta-shop-it" data-buy="smoke:3"><kbd>2</kbd><i>\u{1F32B}\uFE0F</i><span>Smoke grenades \u00d73<small>Throw with G. H or tap the label to switch</small></span><b>${money(150)}</b></button>` +
          `<button class="gta-shop-it" data-buy="nades"><kbd>3</kbd><i>\u{1F4A3}</i><span>Grenades \u00d73<small>The loud kind</small></span><b>${money(150)}</b></button>`;
      } else if (p.kind === "guns") {
        body = `<div class="gta-shop-bal one"><span>Cash<b>${money(ps.cash)}</b></span><span>Grenades<b>${inv.grenade}</b></span></div>` +
          GUN_ORDER.map((k, i) => { const G2 = GUNS[k], own = inv[k]; return `<button class="gta-shop-it" data-buy="gun:${k}"><kbd>${i + 1}</kbd><i>${{ pistol: "\u{1F52B}", revolver: "\u{1F920}", shotgun: "\u{1F4A5}", smg: "\u26A1", rifle: "\u{1F3AF}" }[k]}</i><span>${own ? "Ammo: " : ""}${escP(G2.n)}<small>${own ? "Refill to " + G2.mag + " rounds" : { pistol: "12 rounds, quick and light", revolver: "6 heavy rounds", shotgun: "Close range, hits up to 3", smg: "40 rounds, hold FIRE", rifle: "30 rounds, long range" }[k]}</small></span><b>${money(own ? G2.ammoP : G2.price)}</b></button>`; }).join("") +
          `<button class="gta-shop-it" data-buy="nades"><kbd>6</kbd><i>\u{1F4A3}</i><span>Grenades \u00d73<small>Throw with G or GRENADE</small></span><b>${money(150)}</b></button>`;
      } else {
        const list = p.kind === "vend" ? FIZZ : p.kind === "snack" ? SNACK : MART;
        body = `<div class="gta-shop-bal one"><span>Cash<b>${money(ps.cash)}</b></span><span>Health<b>${Math.round(health)}</b></span></div>` +
          list.map((it, i) => `<button class="gta-shop-it" data-buy="${it.id}"><kbd>${i + 1}</kbd><i>${it.i}</i><span>${escP(it.n)}<small>${escP(it.d)}</small></span><b>${money(it.p)}</b></button>`).join("");
      }
      shopCard.innerHTML = `<div class="gta-shop-top"><i>${def.icon}</i><span>${p.kind === "dog" ? p.name : p.kind === "safe" || p.kind === "bed" ? "Your " + def.name : def.name}<small>${p.kind === "dog" ? p.dog.breed + (p.dog.follow ? " \u00b7 with you" : "") : p.kind === "snake" ? "Your pet corn snake" : p.kind === "partner" ? "Your partner" : p.kind === "body" ? "Repairs and fresh paint" : p.kind === "kid" ? "Your kid" : p.kind === "todo" ? "Things to do in Harbor County" : p.kind === "vault" ? "Coastline Bank" : p.kind === "atm" ? "Coastline Bank" : p.kind === "vend" ? "Ice-cold soda" : p.kind === "snack" ? "Donuts, drinks and apples" : p.kind === "guns" ? "Guns and ammo" : p.kind === "surplus" ? "Smoke grenades and gear" : p.kind === "safe" || p.kind === "bed" ? "12 Palm Court" : "Open 24 hours"}</small></span><button class="gta-shop-x" data-shop="close" aria-label="Close">\u2715</button></div>${body}<div class="gta-shop-note"></div><div class="gta-shop-hint">Number keys to choose · E or Esc to leave</div>`;
      shopCard.querySelector("[data-shop=close]").onclick = () => closeShop();
      shopCard.querySelectorAll("[data-atm]").forEach((b) => b.onclick = () => atmMove(b.dataset.atm, b.dataset.amt));
      shopCard.querySelectorAll("[data-buy]").forEach((b) => b.onclick = () => buyItem(b.dataset.buy));
      shopCard.querySelectorAll("[data-pin]").forEach((b) => b.onclick = () => atmKey(b.dataset.pin));
      const rb = shopCard.querySelector("[data-rob]"); if (rb) rb.onclick = () => p.kind === "vault" ? robVault() : robATM();
    }
    let atmStage = "pin", atmPin = "", atmRob = 0, atmTimer = 0;
    function atmKey(k) {
      if (atmStage !== "pin") return;
      if (k === "\u232B") atmPin = atmPin.slice(0, -1); else if (k === "OK") { if (atmPin.length < 4) return shopNote("Enter 4 numbers.", true); } else if (atmPin.length < 4) atmPin += k;
      tone([1200], 0.04, 0.03);
      if (atmPin.length === 4 && (k === "OK" || atmPin.length === 4)) { atmStage = "menu"; tone([660, 990], 0.06, 0.03); }
      renderShop(); if (atmStage === "menu") shopNote("Welcome back!");
    }
    function robATM() {
      const p = shopOpen; if (!p || p.kind !== "atm" || atmStage === "rob" || (p.robbedUntil || 0) > Date.now()) return;
      atmStage = "rob"; atmRob = 0; renderShop(); crime(2, "ATM robbery reported.");
      clearInterval(atmTimer);
      atmTimer = setInterval(() => {
        if (shopOpen !== p) { clearInterval(atmTimer); atmStage = "pin"; return; }
        atmRob += 0.05; tone([180 + Math.random() * 120], 0.05, 0.03);
        if (atmRob >= 1) {
          clearInterval(atmTimer); const take = 150 + Math.round(Math.random() * 30) * 10; p.robbedUntil = Date.now() + 5 * 60000;
          setCash(ps.cash + take, "ATM robbery"); pdone("atm"); tone([988, 1319, 1568], 0.06, 0.05); closeShop(); flash("ATM ROBBED +" + money(take)); addWanted(wanted < 2 ? 2 - wanted : 0);
        } else renderShop();
      }, 150);
    }
    function robVault() {
      const p = shopOpen; if (!p || p.kind !== "vault" || atmStage === "rob" || (p.robbedUntil || 0) > Date.now()) return;
      atmStage = "rob"; atmRob = 0; renderShop(); addWanted(Math.max(0, 2 - wanted)); clearInterval(atmTimer);
      atmTimer = setInterval(() => {
        if (shopOpen !== p) { clearInterval(atmTimer); atmStage = "pin"; return; }
        atmRob += 0.025; tone([140 + Math.random() * 90, 120], 0.05, 0.04); if (Math.random() < 0.3) tone([880, 660], 0.09, 0.03);
        if (atmRob >= 1) {
          clearInterval(atmTimer); const take = 2500 + Math.round(Math.random() * 25) * 100; p.robbedUntil = Date.now() + 10 * 60000;
          setCash(ps.cash + take, "Bank vault"); pdone("vault"); tone([523, 659, 784, 1047], 0.08, 0.06); closeShop(); flash("VAULT CRACKED +" + money(take)); addWanted(Math.max(0, 3 - wanted)); shake = Math.max(shake, 0.4);
        } else renderShop();
      }, 200);
    }
    function atmMove(dir, amt) {
      const safe = shopOpen.kind === "safe", key = safe ? "safe" : "savings", have = pset[key] || 0;
      const from = dir === "dep" ? ps.cash : have, a = amt === "all" ? from : Math.min(+amt, from);
      if (a <= 0) return shopNote(dir === "dep" ? "No cash to put in." : safe ? "The safe is empty." : "Your savings are empty.", true);
      if (dir === "dep") { pset[key] = have + a; if (safe) { ps.cash -= a; setCash(ps.cash); } else setCash(ps.cash - a, "ATM deposit to savings"); }
      else { pset[key] = have - a; if (safe) { ps.cash += a; setCash(ps.cash); } else setCash(ps.cash + a, "ATM withdrawal from savings"); }
      if (safe) fillSafe();
      tone([660, 990], 0.05, 0.03); renderShop(); shopNote((dir === "dep" ? (shopOpen.kind === "safe" ? "Put in " : "Deposited ") : (shopOpen.kind === "safe" ? "Took out " : "Withdrew ")) + money(a) + ".");
    }
    function buyItem(id) {
      if (id.startsWith("kid:")) return kidDo(id.slice(4));
      if (id.startsWith("body:")) return bodyDo(id.slice(5));
      if (id.startsWith("mate:")) return mateDo(id.slice(5));
      if (id.startsWith("snake:")) return snakeDo(id.slice(6));
      if (id.startsWith("dog:")) return dogDo(id.slice(4));
      if (id.startsWith("smoke:")) {
        const n = +id.slice(6), cost = n * 50;
        if (ps.cash < cost) return shopNote("You need " + money(cost - ps.cash) + " more cash. Try an ATM.", true);
        setCash(ps.cash - cost, "ARMY SURPLUS · Smoke grenade" + (n > 1 ? "s" : "")); inv.smoke += n; nadeSel = "smoke"; updateWeaponHUD(); renderShop(); tone([300, 420], 0.05, 0.04);
        return shopNote((n > 1 ? "Three smoke grenades." : "One smoke grenade.") + " Throw with G.");
      }
      if (id.startsWith("gun:") || id === "nades") {
        const k = id.slice(4), G2 = GUNS[k], cost = id === "nades" ? 150 : inv[k] ? G2.ammoP : G2.price;
        if (ps.cash < cost) return shopNote("You need " + money(cost - ps.cash) + " more cash. Try an ATM.", true);
        if (id !== "nades" && inv[k] && getAmmo(k) >= G2.mag) return shopNote("Your " + G2.n + " is already full.", true);
        setCash(ps.cash - cost, "AMMU-NATION · " + (id === "nades" ? "Grenades" : G2.n));
        if (id === "nades") { inv.grenade += 3; nadeSel = "grenade"; updateWeaponHUD(); renderShop(); tone([300, 420], 0.05, 0.04); return shopNote("Three grenades. Throw with G."); }
        const fresh = !inv[k]; inv[k] = true; setAmmo(k, G2.mag); if (fresh || !equipped) equip(k); else updateWeaponHUD();
        gunSound2("pistol"); renderShop(); return shopNote(fresh ? "Bought the " + G2.n + ". Swap guns with X or tap the gun name." : "Refilled the " + G2.n + ".");
      }
      if (id === "sleep") {
        if (wanted) return shopNote("You can't sleep with the police after you.", true);
        pset.homeSpawn = 1; saveP(); closeShop(); bedCrash(); return;
      }
      const it = (shopOpen.kind === "vend" ? FIZZ : shopOpen.kind === "snack" ? SNACK : MART).find((x) => x.id === id); if (!it) return;
      if (ps.cash < it.p) return shopNote("You need " + money(it.p - ps.cash) + " more cash. Try an ATM.", true);
      setCash(ps.cash - it.p, (shopOpen.kind === "vend" ? "FIZZ machine · " : shopOpen.kind === "snack" ? "STRIKE BAY snack bar · " : "Corner Mart · ") + it.n);
      if (it.id === "glass") { closeShop(); pdone("fizz"); drinkScene(it.hp); return; }
      if (it.id === "cider") { closeShop(); const go = () => { pdone("cider"); drinkScene(it.hp, "cider"); }; if (foodModels.cider) go(); else loadGLB("assets/models/gta/world/cider.glb").then((o) => { foodModels.cider = o; }).catch(() => {}).then(go); return; }
      if (it.id === "mega") { closeShop(); sugarRush(); return; }
      if (it.id === "console") { if (pset.console) { setCash(ps.cash + it.p, "Refund"); return shopNote("You already have a GameBox at home!", true); } pset.console = 1; saveP(); showConsole(); tone([523, 659, 784], 0.07, 0.04); renderShop(); return shopNote("GameBox delivered to your safe house! Play it at the TV."); }
      let note = "";
      if (it.id === "lotto") {
        const r = Math.random(), win = r < 0.02 ? 500 : r < 0.08 ? 100 : r < 0.25 ? 10 : r < 0.4 ? 5 : 0;
        if (win) { setCash(ps.cash + win, "Scratch card win"); chime(); } note = win ? "Scratch, scratch… you won " + money(win) + "!" : "Scratch, scratch… no luck this time.";
      } else { const was = health; setHealth(health + it.hp); note = it.n + (health > was ? " · +" + Math.round(health - was) + " health" : " · already at full health"); }
      tone(shopOpen.kind === "vend" ? [180, 120] : [880, 1320], 0.06, 0.035); renderShop(); shopNote(note);
    }
    function openShop(p) {
      shopOpen = p; atmStage = "pin"; atmPin = ""; if (phoneOpen) togglePhone(false); keys.w = keys.a = keys.s = keys.d = false;
      renderShop(); shopEl.hidden = false; host.classList.add("shop-open"); tone([520, 780], 0.05, 0.03);
      if (p.g) player.yaw = Math.atan2(p.x - player.pos.x, p.z - player.pos.z);
    }
    function closeShop() { if (!shopOpen) return; shopOpen = null; shopEl.hidden = true; host.classList.remove("shop-open"); last = 0; try { dom.focus({ preventScroll: true }); } catch (_) {} }
    function shopKey(k) {
      if (k === "Escape" || k === "e" || k === "Backspace") return closeShop();
      if (shopOpen.kind === "atm" && atmStage === "pin") { if (/^[0-9]$/.test(k)) atmKey(k); else if (k === "Enter") atmKey("OK"); return; }
      const n = parseInt(k, 10); if (!(n >= 1)) return;
      const btn = shopCard.querySelectorAll("[data-atm],[data-buy]")[n - 1]; if (btn) btn.click();
    }
    shopEl.addEventListener("pointerdown", (e) => { if (e.target === shopEl) closeShop(); });

    // ==================== Sunset OS: the operating system on the computers in the city ====================
    let osOpen = null, osApp = null, osTimer = 0, osWeb = "start", osMail = null;
    const osEl = host.querySelector("#gta-os");
    const SOS_LOGO = '<svg viewBox="0 0 48 48" class="sos-logo"><path d="M6 30a18 18 0 0 1 36 0z" fill="#ff8a3d"/><path d="M12.6 18a18 18 0 0 1 22.8 0z" fill="#ffd166"/><path d="M4 25.5h40M4 21h40" stroke="#33195c" stroke-width="2.2"/><path d="M4 34.5h40M11 40h26" stroke="#ffb36b" stroke-width="3" stroke-linecap="round"/></svg>';
    const OSWALLS = [
      { n: "Golden hour", bg: "radial-gradient(60% 40% at 50% 62%,#ffe08a 0%,#ff8a3d55 40%,transparent 70%),linear-gradient(180deg,#ffb36b 0%,#e2557a 48%,#33195c 100%)" },
      { n: "Dusk", bg: "radial-gradient(50% 35% at 30% 75%,#fb923c88,transparent 70%),linear-gradient(180deg,#7c3aed 0%,#c026d3 45%,#0f172a 100%)" },
      { n: "Pier lights", bg: "radial-gradient(40% 30% at 70% 30%,#fde68a66,transparent 70%),linear-gradient(170deg,#0ea5e9 0%,#1e3a8a 55%,#020617 100%)" },
    ];
    const OSAPPS = [
      { id: "web", n: "Horizon", sub: "Web browser", ic: "\u{1F310}", bg: "linear-gradient(150deg,#fb923c,#db2777)" },
      { id: "bank", n: "Bank", sub: "Coastline Bank online", ic: "\u{1F3E6}", bg: "linear-gradient(150deg,#34d399,#047857)" },
      { id: "stocks", n: "Market", sub: "Buy and sell shares", ic: "\u{1F4C8}", bg: "linear-gradient(150deg,#60a5fa,#1d4ed8)" },
      { id: "mail", n: "Mail", sub: "Inbox", ic: "\u2709\uFE0F", bg: "linear-gradient(150deg,#38bdf8,#0369a1)" },
      { id: "notes", n: "Notes", sub: "Your notes", ic: "\u{1F4DD}", bg: "linear-gradient(150deg,#fde047,#ca8a04)" },
      { id: "settings", n: "Settings", sub: "Sunset OS", ic: "\u2699\uFE0F", bg: "linear-gradient(150deg,#94a3b8,#475569)" },
    ];
    const STOCKS = [
      { s: "HBR", n: "Harbor Shipping", b: 42 }, { s: "FZZ", n: "FIZZ Beverages", b: 18 }, { s: "ORB", n: "Orbit Mobile", b: 126 },
      { s: "SKY", n: "Skylark Aviation", b: 64 }, { s: "CST", n: "Coastline Bank", b: 88 },
    ];
    const stockPrice = (st, t) => { const h = hashStr(st.s); t = t == null ? Date.now() / 1000 : t;
      return Math.max(1, st.b * (1 + 0.16 * Math.sin(t / (311 + h % 97) + h) + 0.07 * Math.sin(t / (53 + h % 17) + h * 2) + 0.03 * Math.sin(t / (9 + h % 5) + h * 3))); };
    const px2 = (v) => "$" + v.toFixed(2);
    const osClock = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    function osShell() {
      const wall = OSWALLS[pset.osWall || 0] || OSWALLS[0];
      osEl.innerHTML = `<div class="sos" tabindex="-1" style="background:${wall.bg}">
        <div class="sos-boot">${SOS_LOGO}<b>Sunset OS</b><i><span></span></i></div>
        <div class="sos-top"><span class="sos-brand">${SOS_LOGO}Sunset OS</span><span class="sos-appname"></span><span class="sos-sp"></span><span class="sos-cash"></span><span class="sos-clock"></span><button class="sos-pw" data-os="off" aria-label="Shut down">\u23FB</button></div>
        <div class="sos-desk">${OSAPPS.map((a) => `<button class="sos-ico" data-app="${a.id}"><i style="background:${a.bg}">${a.ic}</i><span>${a.n}</span></button>`).join("")}</div>
        <div class="sos-win" hidden><div class="sos-wbar"><span class="sos-wt"></span><button data-os="close" aria-label="Close window">\u2715</button></div><div class="sos-wbody"></div></div>
        <div class="sos-dock">${OSAPPS.map((a) => `<button data-app="${a.id}" title="${a.n}"><i style="background:${a.bg}">${a.ic}</i></button>`).join("")}</div>
      </div>`;
      osEl.querySelectorAll("[data-app]").forEach((b) => b.onclick = () => osOpenApp(b.dataset.app));
      osEl.querySelector("[data-os=off]").onclick = () => closeOS();
      osEl.querySelector("[data-os=close]").onclick = () => osOpenApp(null);
      osTick(); osFocus();
    }
    const osFocus = () => { const el = osEl.querySelector(".sos"); if (el && !osEl.contains(document.activeElement)) try { el.focus({ preventScroll: true }); } catch (_) {} };
    function osTick(timer) {
      if (!osOpen) return; const c = osEl.querySelector(".sos-clock"); if (c) c.textContent = osClock();
      const m = osEl.querySelector(".sos-cash"); if (m) m.textContent = money(ps.cash);
      if (timer === true && osApp === "stocks") { const n = osEl.querySelector(".sos-note"), keep = n && n.textContent, bad = n && n.classList.contains("bad"); osRender(); if (keep) osNote(keep, bad); }
    }
    function osOpenApp(id) {
      osApp = id; if (id === "web") osWeb = "start"; if (id === "mail") osMail = null;
      const win = osEl.querySelector(".sos-win"); win.hidden = !id; osEl.querySelector(".sos").classList.toggle("has-win", !!id);
      osEl.querySelectorAll(".sos-dock [data-app]").forEach((b) => b.classList.toggle("on", b.dataset.app === id));
      const a = OSAPPS.find((x) => x.id === id); osEl.querySelector(".sos-appname").textContent = a ? a.n : "";
      if (id) { osEl.querySelector(".sos-wt").textContent = a.n + " \u2014 " + a.sub; osRender(); tone([600], 0.04, 0.025); }
      osFocus();
    }
    function osNote(t, bad) { const n = osEl.querySelector(".sos-note"); if (n) { n.textContent = t; n.classList.toggle("bad", !!bad); } }
    const goTo = (x, z, label) => { setWaypoint(x, z, label); closeOS(); toast("map", "GPS", "Route set to " + label + "."); };
    function osRender() { osRenderApp(); osFocus(); }   // re-rendering drops focus; keep it inside the OS so Esc still works
    function osRenderApp() {
      const body = osEl.querySelector(".sos-wbody"); if (!body || !osApp) return; let h = "";
      if (osApp === "bank") {
        h = `<div class="sos-cards"><div class="sos-card"><small>Checking</small><b>${money(ps.cash)}</b></div><div class="sos-card sv"><small>Savings · safe from police fines</small><b>${money(pset.savings || 0)}</b></div></div>
          <div class="sos-row"><span>Move to savings</span>${[100, 1000, "all"].map((a) => `<button data-tr="dep" data-amt="${a}">${a === "all" ? "All" : money(a)}</button>`).join("")}</div>
          <div class="sos-row"><span>Move to checking</span>${[100, 1000, "all"].map((a) => `<button data-tr="wd" data-amt="${a}">${a === "all" ? "All" : money(a)}</button>`).join("")}</div>
          <div class="sos-note"></div><div class="sos-h">Recent activity</div>` +
          ((pset.bank || []).slice(0, 8).map((t) => `<div class="sos-tx"><span>${escP(t.t)}</span><b class="${t.a < 0 ? "neg" : "pos"}">${t.a < 0 ? "\u2212" : "+"}${money(Math.abs(t.a))}</b></div>`).join("") || `<p class="sos-dim">No activity yet.</p>`);
      } else if (osApp === "stocks") {
        const own = pset.stocks || {}, now = Date.now() / 1000; let worth = 0;
        h = `<div class="sos-stk">` + STOCKS.map((st) => {
          const p = stockPrice(st, now), p0 = stockPrice(st, now - 600), ch = (p - p0) / p0 * 100, hold = own[st.s] || { n: 0, cost: 0 }; worth += hold.n * p;
          const pts = []; for (let i = 0; i <= 40; i++) pts.push(stockPrice(st, now - 600 + i * 15)); const lo = Math.min(...pts), hi = Math.max(...pts);
          const line = pts.map((v, i) => (i * 3) + "," + (26 - (v - lo) / ((hi - lo) || 1) * 24).toFixed(1)).join(" ");
          return `<div class="sos-sr"><span class="sos-sym"><b>${st.s}</b><small>${st.n}</small></span><svg viewBox="0 0 120 28" class="sos-spark ${ch >= 0 ? "up" : "dn"}"><polyline points="${line}"/></svg>
            <span class="sos-pr"><b>${px2(p)}</b><small class="${ch >= 0 ? "pos" : "neg"}">${ch >= 0 ? "+" : ""}${ch.toFixed(1)}%</small></span>
            <span class="sos-own">${hold.n ? hold.n + " shares<small class='" + (hold.n * p >= hold.cost ? "pos" : "neg") + "'>" + (hold.n * p >= hold.cost ? "+" : "\u2212") + money(Math.abs(hold.n * p - hold.cost)) + "</small>" : "<small>none</small>"}</span>
            <span class="sos-bs"><button data-buy="${st.s}" data-n="1">Buy 1</button><button data-buy="${st.s}" data-n="10">Buy 10</button><button data-sell="${st.s}" ${hold.n ? "" : "disabled"}>Sell all</button></span></div>`;
        }).join("") + `</div><div class="sos-note"></div><p class="sos-dim">Prices move every few seconds, all day long. Your shares: ${money(worth)}.</p>`;
      } else if (osApp === "mail") {
        const mails = [
          { id: "hi", f: "Sunset Team", s: "Welcome to Sunset OS", b: "Thanks for using a public Sunset OS computer. Browse the web with Horizon, check your bank, trade on the Market and keep notes. Your notes and shares are saved to your account." },
          { id: "bank", f: "Coastline Bank", s: "Your savings: " + money(pset.savings || 0), b: "Money in savings can't be taken by police fines. Move money between checking and savings in the Bank app or at any ATM in the city." },
          { id: "air", f: "Harbor County Airport", s: "Take a Skylark up for free", b: "Two Skylark planes are parked by the hangars. Walk up and press E to fly. Hold GAS to speed up and pull back to climb.", go: [360, -24, "Airport"] },
          { id: "job", f: "Dispatch", s: "Package runs are open", b: "We need a courier. Get the package across town before the timer runs out. Longer trips pay more.", act: "Start a courier run" },
        ];
        if (!inv.rifle) mails.splice(1, 0, { id: "lost", f: "Airport Security", s: "Lost property: rifle case", b: "A tan rifle case was left between the two hangars at the airport. If it's yours, come and pick it up.", go: [440, -40, "Ranger rifle"] });
        const m = mails.find((x) => x.id === osMail);
        h = `<div class="sos-mail"><div class="sos-ml">${mails.map((x) => `<button data-mail="${x.id}" class="${x.id === osMail ? "on" : ""}"><b>${escP(x.f)}</b><span>${escP(x.s)}</span></button>`).join("")}</div>
          <div class="sos-mr">${m ? `<h3>${escP(m.s)}</h3><small>From ${escP(m.f)}</small><p>${escP(m.b)}</p>${m.go ? `<button class="sos-btn" data-go="${m.id}">Set GPS route</button>` : ""}${m.act ? `<button class="sos-btn" data-job="1">${m.act}</button>` : ""}` : `<p class="sos-dim">Pick an email to read it.</p>`}</div></div>`;
        body.innerHTML = h;
        body.querySelectorAll("[data-mail]").forEach((b) => b.onclick = () => { osMail = b.dataset.mail; osRender(); });
        const go = body.querySelector("[data-go]"); if (go) go.onclick = () => { const g = m.go; goTo(g[0], g[1], g[2]); };
        const jb = body.querySelector("[data-job]"); if (jb) jb.onclick = () => { closeOS(); startCourier(); };
        return;
      } else if (osApp === "notes") {
        h = `<textarea class="sos-notes" placeholder="Write anything here. It saves by itself.">${escP(pset.notes || "")}</textarea>`;
        body.innerHTML = h; const ta = body.querySelector("textarea");
        ta.oninput = () => { pset.notes = ta.value.slice(0, 4000); saveP(); };
        ta.onkeydown = (e) => { if (e.key === "Escape") { e.preventDefault(); osBack(); } e.stopPropagation(); };
        return;
      } else if (osApp === "settings") {
        h = `<div class="sos-about">${SOS_LOGO}<span><b>Sunset OS 1.0</b><small>"Golden Hour" · public computer</small></span></div>
          <div class="sos-h">Wallpaper</div><div class="sos-walls">${OSWALLS.map((w, i) => `<button data-wall="${i}" class="${(pset.osWall || 0) === i ? "on" : ""}" style="background:${w.bg}"><span>${w.n}</span></button>`).join("")}</div>
          <div class="sos-h">Credits</div><div class="sos-credits">${CREDITS.map((c) => `<p><b>${escP(c[0])}</b> by ${escP(c[1])}<small>${escP(c[2])}</small></p>`).join("")}</div>`;
        body.innerHTML = h;
        body.querySelectorAll("[data-wall]").forEach((b) => b.onclick = () => { pset.osWall = +b.dataset.wall; saveP(); osEl.querySelector(".sos").style.background = OSWALLS[pset.osWall].bg; osRender(); });
        return;
      } else if (osApp === "web") {
        const PAGES = {
          start: { u: "horizon://start", t: "New tab" }, news: { u: "harborpost.news", t: "Harbor Post" }, weather: { u: "weather.harbor", t: "Weather" },
          flights: { u: "flyharbor.air", t: "Harbor County Airport" }, fizz: { u: "drinkfizz.com", t: "FIZZ" },
        };
        const pg = PAGES[osWeb] || PAGES.start; let c = "";
        if (osWeb === "start") c = `<div class="sos-start">${SOS_LOGO}<div class="sos-search">Search or type a site</div><div class="sos-tiles">${[["news", "\u{1F4F0}", "Harbor Post"], ["weather", "\u26C5", "Weather"], ["flights", "\u2708\uFE0F", "Airport"], ["fizz", "\u{1F964}", "FIZZ"]].map((t) => `<button data-pg="${t[0]}"><i>${t[1]}</i>${t[2]}</button>`).join("")}</div></div>`;
        if (osWeb === "news") { const killed = npcs.filter((n) => !n.alive).length;
          const items = [wanted ? "Police chase a " + wanted + "-star suspect through downtown" : "Quiet day downtown as traffic flows freely", killed ? killed + " pedestrian" + (killed > 1 ? "s" : "") + " hurt in street incidents" : "Pier café named best brunch spot of the year", "Skylark Aviation shares " + (stockPrice(STOCKS[3]) > 64 ? "climb" : "dip") + " as flight school opens at the airport", "FIZZ machines now on more city sidewalks", "Corner Mart on the plaza is open around the clock"];
          c = `<div class="sos-site news"><h2>Harbor Post</h2>${items.map((x, i) => `<article><b>${escP(x)}</b><small>${["City", "Local", "Business", "Food & drink", "Local"][i]} · ${i + 1}h ago</small></article>`).join("")}</div>`; }
        if (osWeb === "weather") { const w = weatherData();
          c = `<div class="sos-site wx"><h2>Weather in the city</h2><div class="sos-wxnow">${wx(w.c, 64)}<b>${w.now}°</b></div><div class="sos-wxh">${w.hours.map((x) => `<div><small>${x.h}</small>${wx(x.c, 28)}<b>${x.t}°</b></div>`).join("")}</div></div>`; }
        if (osWeb === "flights") { const now = new Date();
          const rows = [["SL 101", "Skylark tour · city loop", 8], ["HC 220", "Island Hopper", 22], ["HC 418", "Northport", 41], ["SL 205", "Skylark Sport · sunset flight", 55]].map((r) => { const d = new Date(now.getTime() + r[2] * 60000); return `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</td><td>${r[2] < 15 ? "Boarding" : "On time"}</td></tr>`; }).join("");
          c = `<div class="sos-site fl"><h2>Harbor County Airport</h2><p>Departures</p><table>${rows}</table><button class="sos-btn" data-gps="air">Get directions to the airport</button></div>`; }
        if (osWeb === "fizz") c = `<div class="sos-site fizz"><h2>FIZZ</h2><p>Ice-cold soda. Classic, Zero and Cherry, $2 to $3 from any FIZZ machine in the city.</p><button class="sos-btn" data-gps="fizz">Find the nearest FIZZ machine</button></div>`;
        h = `<div class="sos-web"><div class="sos-url"><button data-pg="start" aria-label="Home">\u2302</button><span>${pg.u}</span></div><div class="sos-page">${c}</div></div>`;
        body.innerHTML = h;
        body.querySelectorAll("[data-pg]").forEach((b) => b.onclick = () => { osWeb = b.dataset.pg; osRender(); });
        const gp = body.querySelector("[data-gps]"); if (gp) gp.onclick = () => {
          if (gp.dataset.gps === "air") return goTo(360, -24, "Airport");
          const v = props.filter((p) => p.kind === "vend").sort((a, b) => Math.hypot(a.x - player.pos.x, a.z - player.pos.z) - Math.hypot(b.x - player.pos.x, b.z - player.pos.z))[0];
          if (v) goTo(v.x + Math.sin(v.yaw) * 3, v.z + Math.cos(v.yaw) * 3, "FIZZ machine");
        };
        return;
      }
      body.innerHTML = h;
      body.querySelectorAll("[data-tr]").forEach((b) => b.onclick = () => {
        const dep = b.dataset.tr === "dep", from = dep ? ps.cash : (pset.savings || 0), a = b.dataset.amt === "all" ? from : Math.min(+b.dataset.amt, from);
        if (a <= 0) return osNote(dep ? "No cash in checking." : "Your savings are empty.", true);
        pset.savings = (pset.savings || 0) + (dep ? a : -a); setCash(ps.cash + (dep ? -a : a), dep ? "Online transfer to savings" : "Online transfer from savings");
        tone([660, 990], 0.05, 0.03); osRender(); osNote((dep ? "Moved " : "Took out ") + money(a) + "."); osTick();
      });
      body.querySelectorAll("[data-buy]").forEach((b) => b.onclick = () => {
        const st = STOCKS.find((x) => x.s === b.dataset.buy), n = +b.dataset.n, p = stockPrice(st), cost = Math.round(p * n * 100) / 100;
        if (ps.cash < cost) return osNote("You need " + money(Math.ceil(cost - ps.cash)) + " more cash.", true);
        const own = pset.stocks || (pset.stocks = {}), hd = own[st.s] || (own[st.s] = { n: 0, cost: 0 }); hd.n += n; hd.cost += cost;
        setCash(ps.cash - cost, "Market · bought " + n + " " + st.s); tone([520, 780], 0.04, 0.03); osRender(); osNote("Bought " + n + " " + st.s + " at " + px2(p) + "."); osTick();
      });
      body.querySelectorAll("[data-sell]").forEach((b) => b.onclick = () => {
        const st = STOCKS.find((x) => x.s === b.dataset.sell), hd = (pset.stocks || {})[st.s]; if (!hd || !hd.n) return;
        const val = stockPrice(st) * hd.n, gain = val - hd.cost; delete pset.stocks[st.s];
        setCash(ps.cash + val, "Market · sold " + st.s); tone([780, 520], 0.04, 0.03); osRender(); osNote("Sold for " + money(val) + (gain >= 0 ? ", a profit of " : ", a loss of ") + money(Math.abs(gain)) + ".", gain < 0); osTick();
      });
    }
    function openOS(p) {
      osOpen = p || { kind: "pc" }; if (phoneOpen) togglePhone(false); keys.w = keys.a = keys.s = keys.d = false; fireHeld = false;
      osShell(); osApp = null; osEl.hidden = false; host.classList.add("os-open");
      const sos = osEl.querySelector(".sos"); sos.classList.add("booting"); setTimeout(() => sos.classList.remove("booting"), 1100);
      clearInterval(osTimer); osTimer = setInterval(() => osTick(true), 2000); tone([392, 523, 659, 784], 0.09, 0.03);
      if (p && p.g) player.yaw = Math.atan2(p.x - player.pos.x, p.z - player.pos.z);
    }
    function closeOS() { if (!osOpen) return; osOpen = null; osApp = null; clearInterval(osTimer); osEl.hidden = true; osEl.innerHTML = ""; host.classList.remove("os-open"); last = 0; try { dom.focus({ preventScroll: true }); } catch (_) {} }
    function osBack() { if (osApp) osOpenApp(null); else closeOS(); }
    osEl.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); osBack(); } e.stopPropagation(); });

    // ---- a few parked cars ----
    function car(x, z, rot, color) {
      const g = new T.Group();
      const bodyMat = new T.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.4 }), glassMat = new T.MeshStandardMaterial({ color: 0x101318, metalness: 0.3, roughness: 0.2 });
      envMats.push(bodyMat, glassMat);
      const body1 = new T.Mesh(new T.BoxGeometry(4.4, 1.4, 2.2), bodyMat); body1.position.y = 1.1; g.add(body1);
      const cab = new T.Mesh(new T.BoxGeometry(2.4, 1.1, 2.0), glassMat); cab.position.set(-0.2, 2.0, 0); g.add(cab);
      [[1.5, 1.1], [1.5, -1.1], [-1.5, 1.1], [-1.5, -1.1]].forEach(([wx, wz]) => { const w = new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 0.4, 12), new T.MeshStandardMaterial({ color: 0x0a0a0a })); w.rotation.x = Math.PI / 2; w.position.set(wx, 0.5, wz); g.add(w); });
      shadowify(g);
      addCarLights(g, 1.1, 2.2, 1.25, true);
      g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    }
    void car;   // (parked props replaced by live traffic)

    // ---- character (built later, after FBX loads) ----
    let char = null, mixer = null, actions = {}, current = null, charReady = false, faceOffset = 0;
    const player = { pos: new T.Vector3(0, 0, 8), yaw: Math.PI, moving: false };

    // ---- weapons / combat / NPC / cinematic state ----
    let handBone = null, heldWeapon = null, equipped = null, ammo = 6, shake = 0, recoil = 0;
    let reloading = false, reloadT = 0, reloadStart = 0, phoneOpen = false, phoneView = "home";
    const vehicles = []; let inCar = null, inPlane = null; const planes = [];
    const carHintEl = host.querySelector("#gta-carhint"), speedEl = host.querySelector("#gta-speed");
    const cops = []; let wanted = 0, wantedT = 0, health = 100, dead = false;
    const healthFill = host.querySelector("#gta-health-fill"), starsEl = host.querySelector("#gta-stars"), wastedEl = host.querySelector("#gta-wasted");
    const inv = { revolver: false, rifle: false, grenade: 0, pistol: false, smg: false, shotgun: false, smoke: 0 }; let nadeSel = "grenade";
    // every gun: name on the HUD, magazine size, full-auto fire delay (ms), and how big it is in the hand
    const GUNS = {
      pistol: { n: "HARBOR 9MM", mag: 12, hand: 30, price: 300, ammoP: 40 },
      revolver: { n: ".357 MAGNUM", mag: 6, hand: 24, price: 400, ammoP: 50 },
      shotgun: { n: "PUMP SHOTGUN", mag: 6, hand: 82, price: 900, ammoP: 60 },
      smg: { n: "MACHINE GUN", mag: 40, auto: 70, hand: 56, price: 1500, ammoP: 90 },
      rifle: { n: "RANGER RIFLE", mag: 30, auto: 110, hand: 78, price: 2200, ammoP: 100 },
    };
    const GUN_ORDER = ["pistol", "revolver", "shotgun", "smg", "rifle"];
    const gAmmo = { pistol: 12, smg: 40, shotgun: 6 };
    let rAmmo = 30, fireHeld = false, nextShot = 0;   // the Ranger rifle: 30-round magazine, fully automatic
    const getAmmo = (k) => k === "revolver" ? ammo : k === "rifle" ? rAmmo : (gAmmo[k] || 0);
    function setAmmo(k, v) { if (k === "revolver") ammo = v; else if (k === "rifle") rAmmo = v; else gAmmo[k] = v; }
    const longGun = (k) => k === "rifle" || k === "smg" || k === "shotgun";
    // guns built here (no model files): barrel along -Z, pistol grip at the origin, like the rifle model
    function buildGun(key) {
      const g = new T.Group(), metal = new T.MeshStandardMaterial({ color: 0x23272e, roughness: 0.4, metalness: 0.65 }), dark = new T.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.6, metalness: 0.3 }), wood = new T.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.7 });
      const bx = (w, h, d, x, y, z, m, rx) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); if (rx) b.rotation.x = rx; g.add(b); return b; };
      const cyl = (r, l, x, y, z, m) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, l, 12), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); g.add(c); return c; };
      if (key === "pistol") { bx(0.22, 0.3, 1.45, 0, 0.42, -0.45, metal); bx(0.2, 0.78, 0.36, 0, 0.04, 0.06, dark, -0.25); bx(0.05, 0.16, 0.34, 0, 0.18, -0.26, dark); cyl(0.05, 0.1, 0, 0.45, -1.2, dark); }
      if (key === "smg") { bx(0.26, 0.42, 1.7, 0, 0.42, -0.5, metal); cyl(0.07, 0.8, 0, 0.47, -1.7, dark); bx(0.18, 0.85, 0.26, 0, -0.2, -0.6, dark, 0.15); bx(0.2, 0.62, 0.32, 0, 0.02, 0.15, dark, -0.25); bx(0.12, 0.2, 0.9, 0, 0.42, 0.78, dark); bx(0.12, 0.5, 0.12, 0, 0.25, 1.2, dark); }
      if (key === "shotgun") { cyl(0.09, 2.7, 0, 0.52, -1.5, metal); cyl(0.075, 2.1, 0, 0.34, -1.2, dark); bx(0.26, 0.24, 0.75, 0, 0.34, -1.15, wood); bx(0.26, 0.4, 0.95, 0, 0.44, 0.02, metal); bx(0.2, 0.58, 0.3, 0, 0.05, 0.28, wood, -0.3); bx(0.24, 0.42, 1.35, 0, 0.3, 1.1, wood, 0.12); }
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      return g;
    }
    const PUCOL = { revolver: 0xffd23f, rifle: 0xff8a3d, grenade: 0x66ff88 }, puCss = (k) => "#" + PUCOL[k].toString(16).padStart(6, "0");
    const weaponModels = {};          // name -> loaded Object3D (original, cloned per use)
    const pickups = [];               // {key, holder, ring, spot, got}
    const npcs = [];                  // {grp, dir, spd, phase, alive, deadT}
    const bullets = [];               // tracer lines {ln, t}
    const grenadesLive = [];          // thrown {m, vel, t}
    const explosions = [];            // {mesh, t}
    const HANDROT = { x: -1.2, y: 0, z: 0 };   // orient held gun in the hand (tuned)
    const cine = { active: false, t: 0, dur: 0, mode: null };
    const cheat = { god: false, ammo: false }, stats = { car: false, maxWanted: 0 };   // phone Cheats app / Jobs app

    function buildCharacter(rootObj) {
      const skin = new T.MeshStandardMaterial({ color: 0xcf9c72, roughness: 0.8, metalness: 0 });
      const shirt = new T.MeshStandardMaterial({ color: 0x2e6b3a, roughness: 0.7 });   // green jacket
      const pants = new T.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.8 });
      const shoe = new T.MeshStandardMaterial({ color: 0x121212, roughness: 0.6 });
      const hair = new T.MeshStandardMaterial({ color: 0x24170e, roughness: 0.9 });
      const byName = {}; rootObj.traverse((o) => { if (o.isBone) byName[o.name] = o; });
      const clean = (n) => n.replace(/^mixamorig:?/i, "");
      const find = (s) => Object.values(byName).find((b) => clean(b.name) === s);
      // limb: box of `len` along the bone's +Y, plus optional width/depth; parented to bone
      function limb(sfx, len, w, d, mat, yoff) {
        const bone = find(sfx); if (!bone) return null;
        const m = new T.Mesh(new T.BoxGeometry(w, len, d), mat); m.position.set(0, len / 2 + (yoff || 0), 0); bone.add(m); return m;
      }
      function chunk(sfx, w, h, d, mat, ox, oy, oz) {
        const bone = find(sfx); if (!bone) return null;
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(ox || 0, oy || 0, oz || 0); bone.add(m); return m;
      }
      // torso / pelvis / head
      chunk("Spine", 26, 20, 15, shirt, 0, 14, 1);
      chunk("Hips", 22, 15, 14, pants, 0, 0, 0);
      chunk("Head", 17, 20, 18, skin, 0, 8, 2);
      chunk("Head", 18, 8, 19, hair, 0, 15, 1);          // hair cap
      chunk("Neck", 8, 9, 8, skin, 0, 4, 0);
      // arms
      ["Right", "Left"].forEach((s) => {
        limb(s + "Arm", 27.8, 8, 8, shirt);
        limb(s + "ForeArm", 28.3, 7, 7, skin);
        chunk(s + "Hand", 7, 8, 4, skin, 0, 8, 0);
        limb(s + "UpLeg", 44.4, 11, 11, pants);
        limb(s + "Leg", 44.5, 9, 9, pants);
        chunk(s + "Foot", 9, 6, 18, shoe, 0, 6, 4);
      });
      return rootObj;
    }

    // ---- load skeleton + all animation clips ----
    const CLIPS = { idle: "greeting", walk: "drunkwalk", strafe: "strafe", kick: "kick", nod: "acknowledge", fire: "gunplay" };
    loadFBX("assets/models/gta/greeting.fbx").then((root) => {
      buildCharacter(root);
      char = new T.Group();
      root.scale.setScalar(0.02);
      char.add(root);
      char.position.copy(player.pos);
      scene.add(char); shadowify(char, true, false);
      root.traverse((o) => { if (o.isBone && o.name.replace(/^mixamorig:?/i, "") === "RightHand") handBone = o; });
      mixer = new T.AnimationMixer(root);
      // greeting clip already on root
      const add = (key, clip) => { stripRootMotion(clip); const a = mixer.clipAction(clip); actions[key] = a; };
      add("idle", root.animations[0]);
      // "wave" is the greeting clip as a one-shot — clone it so it's a distinct
      // action from the looping idle (clipAction caches per-clip).
      const waveClip = root.animations[0].clone(); stripRootMotion(waveClip); actions.wave = mixer.clipAction(waveClip);
      // load the rest for their clips
      const rest = Object.entries(CLIPS).filter(([k]) => k !== "idle");
      return Promise.all(rest.map(([k, f]) => loadFBX("assets/models/gta/" + f + ".fbx").then((o) => add(k, o.animations[0])).catch(() => {})));
    }).then(() => {
      // one-shots
      ["kick", "nod", "wave", "fire"].forEach((k) => { if (actions[k]) { actions[k].setLoop(T.LoopOnce); actions[k].clampWhenFinished = true; } });
      if (actions.idle) actions.idle.play();
      current = actions.idle;
      mixer.addEventListener("finished", () => { fadeTo(player.moving ? "walk" : "idle", 0.25); });
      charReady = true; loadEl.style.display = "none";
    }).catch((err) => { loadEl.textContent = "Character failed to load."; console.warn("[GTA]", err); });

    function fadeTo(key, dur) {
      const next = actions[key]; if (!next || next === current) return;
      next.reset(); next.setEffectiveWeight(1); next.fadeIn(dur || 0.2).play();
      if (current) current.fadeOut(dur || 0.2);
      current = next;
    }
    let oneShotUntil = 0;
    function oneShot(key) { if (dead) return;
      if (!charReady || !actions[key]) return;
      if (key === "kick") { fitAdd("kicks", 1); kickJunk(); }
      actions[key].reset().setEffectiveWeight(1).fadeIn(0.12).play();
      if (current && current !== actions[key]) current.fadeOut(0.12);
      current = actions[key];
      if (key === "fire") return;
      actionEl.textContent = key === "kick" ? "KICK!" : key === "nod" ? "S'up" : "";
      setTimeout(() => { actionEl.textContent = ""; }, 900);
    }

    // ==================== weapons / NPCs / combat / cutscenes ====================
    const _glb = {};
    function loadGLB(url) {
      if (_glb[url]) return Promise.resolve(_glb[url]);
      return new Promise((res, rej) => { if (!window.GLTFLoader) { rej(new Error("no GLTFLoader")); return; } new window.GLTFLoader().load(url, (g) => { _glb[url] = g.scene; res(g.scene); }, undefined, rej); });
    }
    // clone a model, center it, scale to targetLen on its longest axis, wrap in a group
    function normModel(src, targetLen) {
      const m = src.clone(true); const box = new T.Box3().setFromObject(m); const s = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
      m.position.sub(c); m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const g = new T.Group(); g.add(m); g.scale.setScalar(targetLen / (Math.max(s.x, s.y, s.z) || 1)); return g;
    }

    // -- NPC pedestrians (simple blocky people you can kick / shoot / blow up) --
    // people: rounded bodies, faces, hair, hands and shoes; arms swing from the shoulders and legs from the hips
    const PED = { geo: null, mats: {} };
    const SKIN = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac, 0x6b4226, 0xd9a066], HAIR = [0x1f1410, 0x3b2314, 0x6b4423, 0xc8a24a, 0x111111, 0x8b4513, 0x9ca3af, 0xa0522d];
    const PANTS = [0x1f2937, 0x1e3a8a, 0x374151, 0x3f3f46, 0x57534e, 0x0f172a, 0x7c2d12, 0x4b5563], SHOES = [0x111111, 0xf5f5f5, 0x7c2d12, 0x1f2937, 0xdc2626];
    function pedMat(c) { return PED.mats[c] || (PED.mats[c] = new T.MeshStandardMaterial({ color: c, roughness: 0.78 })); }
    function makePed(color, opt) {
      opt = opt || {};
      if (!PED.geo) PED.geo = { torso: new T.CapsuleGeometry(0.46, 0.75, 4, 12), hips: new T.CapsuleGeometry(0.4, 0.18, 4, 10), head: new T.SphereGeometry(0.36, 18, 14), neck: new T.CylinderGeometry(0.14, 0.17, 0.28, 10),
        upper: new T.CapsuleGeometry(0.16, 0.55, 4, 8), fore: new T.CapsuleGeometry(0.13, 0.5, 4, 8), hand: new T.SphereGeometry(0.14, 10, 8), thigh: new T.CapsuleGeometry(0.21, 0.62, 4, 8), shin: new T.CapsuleGeometry(0.17, 0.6, 4, 8),
        shoe: new T.CapsuleGeometry(0.15, 0.32, 4, 8), eye: new T.SphereGeometry(0.055, 8, 6), white: new T.SphereGeometry(0.085, 8, 6), hair: new T.SphereGeometry(0.39, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), long: new T.CapsuleGeometry(0.3, 0.55, 4, 10),
        nose: new T.ConeGeometry(0.065, 0.17, 6), ear: new T.SphereGeometry(0.09, 8, 6), mouth: new T.BoxGeometry(0.16, 0.035, 0.03), brow: new T.BoxGeometry(0.14, 0.03, 0.03) };
      const G = PED.geo, pick = (a) => a[Math.floor(Math.random() * a.length)], skin = opt.skin || pick(SKIN), hairC = opt.hair || pick(HAIR), pants = opt.pants || pick(PANTS), shoes = pick(SHOES);
      const g = new T.Group(), M = (geo, c, x, y, z, parent) => { const m = new T.Mesh(geo, pedMat(c)); m.position.set(x, y, z); (parent || g).add(m); return m; };
      M(G.hips, pants, 0, 1.78, 0).scale.set(1, 1, 0.72);
      M(G.torso, color, 0, 2.55, 0).scale.set(1, 1, 0.62);
      M(G.neck, skin, 0, 3.18, 0);
      const head = new T.Group(); head.position.set(0, 3.52, 0); g.add(head);
      M(G.head, skin, 0, 0, 0, head).scale.set(0.95, 1.05, 1);
      M(G.hair, hairC, 0, 0.04, -0.03, head).scale.set(1, 1, 1.02);
      if (opt.longHair != null ? opt.longHair : Math.random() < 0.4) M(G.long, hairC, 0, -0.3, -0.2, head).scale.set(1.15, 1, 0.55);
      [-1, 1].forEach((sx) => { M(G.white, 0xffffff, sx * 0.13, 0.04, 0.3, head).scale.set(1, 0.8, 0.5); M(G.eye, 0x1c1917, sx * 0.13, 0.04, 0.34, head); M(G.brow, hairC, sx * 0.13, 0.15, 0.33, head).rotation.z = sx * -0.12; M(G.ear, skin, sx * 0.35, 0, 0, head).scale.set(0.5, 1, 0.8); });
      { const n = M(G.nose, skin, 0, -0.05, 0.37, head); n.rotation.x = Math.PI / 2; } M(G.mouth, 0x7f1d1d, 0, -0.17, 0.33, head);
      const arm = (sx) => { const a = new T.Group(); a.position.set(sx * 0.62, 3.0, 0); g.add(a); M(G.upper, color, 0, -0.36, 0, a); M(G.fore, skin, 0, -0.98, 0.02, a); M(G.hand, skin, 0, -1.36, 0.03, a); a.rotation.z = sx * 0.06; return a; };
      const leg = (sx) => { const l = new T.Group(); l.position.set(sx * 0.22, 1.72, 0); g.add(l); M(G.thigh, pants, 0, -0.45, 0, l); M(G.shin, pants, 0, -1.15, 0, l); const sh = M(G.shoe, shoes, 0, -1.6, 0.1, l); sh.rotation.x = Math.PI / 2; return l; };
      const armL = arm(-1), armR = arm(1), legL = leg(-1), legR = leg(1);
      g.userData = { legL, legR, armL, armR, head }; return g;
    }
    function spawnNPCs() {
      const cols = [0x3355aa, 0xaa5533, 0x557733, 0x774488, 0x888888, 0xaa8822, 0x2a9d8f];
      for (let i = 0; i < 7; i++) {
        const g = makePed(cols[i % cols.length]); const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 74;
        g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); scene.add(g); shadowify(g, true, false);
        npcs.push({ grp: g, dir: Math.random() * Math.PI * 2, spd: 2 + Math.random() * 2, phase: Math.random() * 6, alive: true, deadT: 0 });
      }
    }
    function killNPC(n) { if (!n.alive) return; n.alive = false; n.deadT = 0; n.grp.rotation.set(0, n.grp.rotation.y, Math.PI / 2); n.grp.position.y = 0.6; }
    function updateNPCs(dt) {
      npcs.forEach((n) => {
        if (n.talk > 0) { n.talk -= dt; return; }
        if (!n.alive) { n.deadT += dt; if (n.deadT > 6) { const a = Math.random() * Math.PI * 2, r = 30 + Math.random() * 70; n.grp.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); n.grp.rotation.set(0, 0, 0); n.alive = true; } return; }
        if (Math.random() < 0.012) n.dir += (Math.random() - 0.5);
        const nx = n.grp.position.x + Math.cos(n.dir) * n.spd * dt, nz = n.grp.position.z + Math.sin(n.dir) * n.spd * dt;
        if (nearestBlocked(nx, nz)) { n.dir += Math.PI * 0.7; } else { n.grp.position.x = clamp(nx, -140, 140); n.grp.position.z = clamp(nz, -140, 140); }
        n.grp.rotation.y = -n.dir + Math.PI / 2;
        n.phase += dt * n.spd * 2; const sw = Math.sin(n.phase) * 0.5; const u = n.grp.userData;
        u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw; u.armR.rotation.x = sw;
      });
    }

    // ---- wanted level + police ----
    function updateStars() { let s = ""; for (let i = 0; i < 5; i++) s += i < wanted ? "★" : "☆"; starsEl.textContent = s; }
    function setHealth(v) { if (cheat.god && v < health) v = health; health = clamp(v, 0, 100); healthFill.style.width = health + "%"; healthFill.style.background = health < 25 ? "#e5484d" : health < 55 ? "#f5a623" : "#38c172"; if (health <= 0 && !dead) wasted(); }
    function addWanted(n) { if (dead) return; wanted = clamp(wanted + n, 0, 5); stats.maxWanted = Math.max(stats.maxWanted, wanted); wantedT = 0; heat.last.copy(player.pos); heat.seen = true; heat.unseenT = 0; heat.outT = 0; updateStars(); }
    function spawnCop(atX, atZ) {
      const g = makePed(0x1c3f8f);            // navy uniform
      const cap = new T.Mesh(new T.BoxGeometry(0.75, 0.28, 0.75), new T.MeshStandardMaterial({ color: 0x0d1b3a })); cap.position.y = 3.95; g.add(g.userData.cap = cap);
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30;
      if (atX != null) g.position.set(atX, 0, atZ); else g.position.set(player.pos.x + Math.cos(a) * r, 0, player.pos.z + Math.sin(a) * r);
      scene.add(g); shadowify(g, true, false);
      cops.push({ grp: g, phase: Math.random() * 6, cd: 1 + Math.random() });
    }
    function updateCops(dt) {
      // officers on foot come out of police cars; at 4+ stars backup also arrives on foot
      if (!dead && wanted >= 4 && cops.length < wanted * 2 && Math.random() < 0.02) spawnCop();
      for (let i = cops.length - 1; i >= 0; i--) {
        const c = cops[i];
        if (c.dead) { c.deadT += dt; if (c.deadT > 5) { scene.remove(c.grp); cops.splice(i, 1); } continue; }
        if (wanted === 0) { scene.remove(c.grp); cops.splice(i, 1); continue; }
        const tx = heat.seen ? player.pos.x : heat.last.x, tz = heat.seen ? player.pos.z : heat.last.z;   // chase you, or search where you were last seen
        const dx = tx - c.grp.position.x, dz = tz - c.grp.position.z, d = Math.hypot(dx, dz) || 1, pd = c.grp.position.distanceTo(player.pos);
        const spd = d > 1.8 ? 5.8 : 0, nx = c.grp.position.x + (dx / d) * spd * dt, nz = c.grp.position.z + (dz / d) * spd * dt;
        if (!nearestBlocked(nx, nz)) { c.grp.position.x = nx; c.grp.position.z = nz; }
        else if (!nearestBlocked(nx, c.grp.position.z)) c.grp.position.x = nx; else if (!nearestBlocked(c.grp.position.x, nz)) c.grp.position.z = nz;
        c.grp.rotation.y = Math.atan2(dx, dz);
        c.phase += dt * (spd ? 10 : 0); const sw = Math.sin(c.phase) * 0.6, u = c.grp.userData;
        u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw; u.armR.rotation.x = sw;
        // at 2+ stars they shoot when they can see you
        c.cd -= dt;
        if (pd < 34 && wanted >= 2 && c.cd <= 0 && heat.seen && !(inPlane && inPlane.pos.y > 6)) {
          c.cd = 1.4;
          const from = new T.Vector3(c.grp.position.x, 3.2, c.grp.position.z);
          tracer(from, new T.Vector3(player.pos.x, 3.2, player.pos.z));
          if (Math.random() < 0.5) setHealth(health - (3 + wanted * 2));
        }
        if (pd < 22 && wanted >= 1) shake = Math.max(shake, 0.05);
      }
    }
    function killCop(c) { if (c.dead) return; c.dead = true; c.deadT = 0; c.grp.rotation.set(0, c.grp.rotation.y, Math.PI / 2); c.grp.position.y = 0.6; }
    let deathT = 0, deathKind = "";
    function deathScreen(kind, subText) {
      deathT = 0; deathKind = kind; host.classList.add("dying");
      wastedEl.querySelector(".gta-wasted-t").textContent = kind === "busted" ? "BUSTED" : "WASTED"; wastedEl.classList.toggle("busted", kind === "busted");
      let sub = wastedEl.querySelector(".gta-wasted-sub"); if (!sub) { sub = document.createElement("div"); sub.className = "gta-wasted-sub"; wastedEl.insertBefore(sub, wastedEl.querySelector(".gta-respawn")); }
      sub.textContent = subText; wastedEl.classList.remove("slam"); void wastedEl.offsetWidth; wastedEl.classList.add("slam"); wastedEl.hidden = false;
      if (phoneOpen) togglePhone(false); hush();
      if (kind === "busted") { tone([880, 660, 880, 660], 0.18, 0.05); setTimeout(() => tone([196, 147], 0.4, 0.08), 900); }
      else { tone([294, 220, 165, 110], 0.22, 0.07); setTimeout(() => tone([82, 62], 0.6, 0.09), 900); }
    }
    function wasted() {
      dead = true; shake = Math.max(shake, 1);
      const bill = Math.min(ps.cash, Math.max(50, Math.round(ps.cash * 0.05))); if (bill > 0) setCash(ps.cash - bill, "Hospital bill");
      deathScreen("wasted", "Hospital bill: " + money(bill));
    }
    function respawn() {
      dead = false; wastedEl.hidden = true; host.classList.remove("dying"); wastedEl.classList.remove("slam"); if (char) { char.rotation.x = 0; char.rotation.z = 0; char.position.y = 0; } wanted = 0; wantedT = 0; updateStars(); setHealth(100); heat.seen = false; starsEl.classList.remove("search");
      vehicles.filter((v) => v.ai && v.ai.kind === "police" && v.ai.mode !== "patrol").forEach(removeAI);
      cops.forEach((c) => scene.remove(c.grp)); cops.length = 0;
      if (inPlane) { inPlane = null; host.classList.remove("flying"); stopPlaneSound(); fltEl.hidden = true; }
      inCar = null; setDriving(false); if (char) char.visible = true;
      if (pset.homeSpawn) { player.pos.set(HOME.x + 4, 0, HOME.z - 2); player.yaw = Math.PI; } else { player.pos.set(0, 0, 8); player.yaw = Math.PI; }
    }
    host.querySelector(".gta-respawn").onclick = respawn;

    // -- weapon pickups --
    function placePickup(key) {
      const spot = pickupSpots[key]; if (!spot || !weaponModels[key]) return;
      const disp = normModel(weaponModels[key], key === "revolver" ? 2.4 : key === "rifle" ? 4.2 : 1.5);
      const holder = new T.Group(); holder.add(disp); holder.position.set(spot.x, 2.6, spot.z); scene.add(holder); shadowify(holder, true, false);
      const ring = new T.Mesh(new T.TorusGeometry(1.7, 0.13, 8, 24), glowMat(PUCOL[key], 2.2));
      ring.rotation.x = Math.PI / 2; ring.position.set(spot.x, 0.5, spot.z); scene.add(ring);
      pickups.push({ key, holder, ring, spot, got: false });
    }
    function loadWeapons() {
      loadGLB("assets/models/gta/revolver.glb").then((o) => { weaponModels.revolver = o; placePickup("revolver"); }).catch((e) => console.warn("[GTA] revolver", e));
      // "Gun" by Dries Deryckere (CC BY 4.0), baked so the barrel points -Z with the pistol grip at the origin
      loadGLB("assets/models/gta/rifle.glb").then((o) => { weaponModels.rifle = o; placePickup("rifle"); }).catch((e) => console.warn("[GTA] rifle", e));
      loadGLB("assets/models/gta/grenade.glb").then((o) => { weaponModels.grenade = o; placePickup("grenade"); }).catch((e) => console.warn("[GTA] grenade", e));
      ["pistol", "smg", "shotgun"].forEach((k) => { weaponModels[k] = buildGun(k); });
      // detailed models replace the built pistol and machine gun once they load
      [["pistol", "pistol.glb"], ["smg", "akm.glb"]].forEach(([k, f]) => loadGLB("assets/models/gta/" + f).then((o) => { weaponModels[k] = o; if (equipped === k) equip(k); }).catch((e) => console.warn("[GTA] " + k, e)));
    }
    function checkPickups() {
      pickups.forEach((pu) => {
        if (pu.got) return; pu.holder.rotation.y += 0.03; pu.ring.rotation.z += 0.02; pu.holder.position.y = 2.6 + Math.sin(performanceNow() * 0.003) * 0.25;
        const dx = player.pos.x - pu.spot.x, dz = player.pos.z - pu.spot.z;
        if (dx * dx + dz * dz < 12) { pu.got = true; scene.remove(pu.holder); scene.remove(pu.ring); pickup(pu.key); }
      });
    }
    let _pn = 0; function performanceNow() { return (_pn += 16); }
    function pickup(key) {
      if (key === "revolver") { inv.revolver = true; ammo = 6; equip("revolver"); }
      else if (key === "rifle") { inv.rifle = true; rAmmo = 30; equip("rifle"); }
      else { inv.grenade += 3; }
      updateWeaponHUD(); pickupCine(key);
    }
    function equip(key) {
      equipped = key;
      if (!handBone || !weaponModels[key]) { updateWeaponHUD(); return; }
      if (heldWeapon) { handBone.remove(heldWeapon); heldWeapon = null; }
      const m = weaponModels[key].clone(true); const box = new T.Box3().setFromObject(m); const s = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
      const byGrip = key !== "revolver"; if (!byGrip) m.position.sub(c); m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });   // the rifle and built guns are held by their grip (origin)
      const wrap = new T.Group(); wrap.add(m); wrap.scale.setScalar(((GUNS[key] && GUNS[key].hand) || 24) / (Math.max(s.x, s.y, s.z) || 1)); shadowify(wrap, true, false);
      wrap.position.set(0, 7, 3); wrap.rotation.set(HANDROT.x, HANDROT.y, HANDROT.z);
      handBone.add(wrap); heldWeapon = wrap;
      updateWeaponHUD();
    }
    function updateWeaponHUD() {
      let s = "";
      if (GUNS[equipped]) s = `<span class="wpn">${GUNS[equipped].n}</span> <span class="ammo">${getAmmo(equipped)} / ${GUNS[equipped].mag}</span>`;
      if (GUN_ORDER.filter((k) => inv[k]).length > 1) s += ` <span class="swap" title="Switch weapon (X)">\u21C4</span>`;
      if (inv.smoke > 0 && inv.grenade <= 0) nadeSel = "smoke"; if (inv.grenade > 0 && inv.smoke <= 0) nadeSel = "grenade";
      const both = inv.grenade > 0 && inv.smoke > 0;
      if (inv.grenade > 0) s += `${s ? " &nbsp; " : ""}<span class="wpn nade${both && nadeSel === "grenade" ? " sel" : ""}">${both && nadeSel === "grenade" ? "▸ " : ""}GRENADE ×${inv.grenade}</span>`;
      if (inv.smoke > 0) s += `${s ? " &nbsp; " : ""}<span class="wpn nade${both && nadeSel === "smoke" ? " sel" : ""}">${both && nadeSel === "smoke" ? "▸ " : ""}SMOKE ×${inv.smoke}</span>`;
      weaponEl.innerHTML = s;
    }
    function swapWeapon() { if (dead || reloading || inCar || inPlane) return; const own = GUN_ORDER.filter((k) => inv[k]); if (own.length < 2) return; equip(own[(own.indexOf(equipped) + 1) % own.length]); tone([300, 420], 0.04, 0.03); }
    function swapNade() { if (inv.grenade > 0 && inv.smoke > 0) { nadeSel = nadeSel === "smoke" ? "grenade" : "smoke"; updateWeaponHUD(); flash(nadeSel === "smoke" ? "SMOKE GRENADE READY" : "GRENADE READY"); } }
    weaponEl.addEventListener("pointerdown", (e) => { e.stopPropagation(); if (e.target && e.target.closest && e.target.closest(".nade")) return swapNade(); swapWeapon(); });
    // -- shooting --
    function muzzle() {
      if (!heldWeapon) return;
      const p = new T.Vector3(); heldWeapon.getWorldPosition(p);
      const fwd = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      const f = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), new T.MeshBasicMaterial({ color: glowColor(0xffe08a, 6), transparent: true, opacity: 0.95 }));
      f.position.copy(p).addScaledVector(fwd, longGun(equipped) ? 2.2 : 1.2); if (longGun(equipped)) f.scale.setScalar(equipped === "shotgun" ? 1.1 : 0.7); scene.add(f); explosions.push({ mesh: f, t: 0.35, flash: true });
    }
    function tracer(a, b) {
      const geo = new T.BufferGeometry().setFromPoints([a, b]);
      const ln = new T.Line(geo, new T.LineBasicMaterial({ color: glowColor(0xfff2a0, 3), transparent: true, opacity: 0.9 })); scene.add(ln); bullets.push({ ln, t: 0 });
    }
    function fire() { if (dead) return;
      if (!GUNS[equipped] || !char || reloading) return;
      const rifle = !!GUNS[equipped].auto, sg = equipped === "shotgun";
      if (getAmmo(equipped) <= 0) { startReload(); return; }
      if (!cheat.ammo) setAmmo(equipped, getAmmo(equipped) - 1); fitAdd("shots", 1); updateWeaponHUD(); recoil = sg ? 0.09 : rifle ? 0.03 : 0.05; shake = Math.max(shake, sg ? 0.4 : rifle ? 0.12 : 0.22); muzzle();
      gunSound(rifle, equipped);
      if (!inCar && !inPlane && !(rifle && current === actions.fire && actions.fire && actions.fire.isRunning())) oneShot("fire");
      const origin = new T.Vector3(player.pos.x, 3.4, player.pos.z);
      const dir = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).normalize();
      shootPumps(origin, dir, sg ? 38 : 95); shootJunk(origin, dir, sg ? 38 : 95);
      if (sg) {   // shotgun: a spread of pellets, short range, can drop up to 3 people
        for (let i = -2; i <= 2; i++) { const d2 = dir.clone().applyAxisAngle(new T.Vector3(0, 1, 0), i * 0.07); tracer(origin.clone().addScaledVector(d2, 2), origin.clone().addScaledVector(d2, 38)); }
        const hits = []; const look = (list, alive, kind) => list.forEach((o) => { if (!alive(o)) return; const to = new T.Vector3(o.grp.position.x - origin.x, 0, o.grp.position.z - origin.z), d = to.length(); if (d > 38) return; to.normalize(); if (to.dot(dir) > 0.93) hits.push({ o, d, kind }); });
        look(thugs, (t) => t.alive, "thug"); look(cops, (c) => !c.dead, "cop"); look(npcs, (n) => n.alive, "npc");
        hits.sort((a, b) => a.d - b.d).slice(0, 3).forEach((h) => { fitAdd("hits", 1); setTimeout(() => (h.kind === "thug" ? killThug : h.kind === "cop" ? killCop : killNPC)(h.o), 50); });
        const hc = hits.slice(0, 3); if (hc.some((h) => h.kind === "cop")) addWanted(wanted < 2 ? 2 - wanted : 1); else if (hc.some((h) => h.kind === "npc")) addWanted(1); else if (!wanted && !hc.length) crime(1, "Shots fired.");
        if (getAmmo(equipped) <= 0) startReload();
        return;
      }
      tracer(origin.clone().addScaledVector(dir, 2), origin.clone().addScaledVector(dir, 120));
      let best = null, bd = 1e9;
      npcs.forEach((n) => { if (!n.alive) return; const to = new T.Vector3(n.grp.position.x - origin.x, 0, n.grp.position.z - origin.z); const d = to.length(); if (d > 95) return; to.normalize(); if (to.dot(dir) > 0.985 && d < bd) { bd = d; best = n; } });
      let bestCop = null;
      cops.forEach((c) => { if (c.dead) return; const to = new T.Vector3(c.grp.position.x - origin.x, 0, c.grp.position.z - origin.z); const d = to.length(); if (d > 95) return; to.normalize(); if (to.dot(dir) > 0.985 && d < bd) { bd = d; bestCop = c; } });
      let bestThug = null;
      thugs.forEach((t) => { if (!t.alive) return; const to = new T.Vector3(t.grp.position.x - origin.x, 0, t.grp.position.z - origin.z); const d = to.length(); if (d > 95) return; to.normalize(); if (to.dot(dir) > (d < 12 ? 0.9 : 0.96) && d < bd + 3) { bd = d; bestThug = t; } });
      if (bestThug) { setTimeout(() => killThug(bestThug), 50); fitAdd("hits", 1); }
      else if (bestCop) { setTimeout(() => killCop(bestCop), 50); addWanted(wanted < 2 ? 2 - wanted : 1); fitAdd("hits", 1); }
      else if (best) { setTimeout(() => killNPC(best), 50); addWanted(1); fitAdd("hits", 1); }
      else if (!wanted) crime(1, "Shots fired.");
      if (getAmmo(equipped) <= 0) startReload();
    }
    // -- reload (with a hand/weapon animation) --
    function startReload() { if (dead) return;
      if (reloading || !(GUNS[equipped] && getAmmo(equipped) < GUNS[equipped].mag)) return;
      reloading = true; reloadT = 0; reloadStart = nowMs(); actionEl.textContent = "RELOADING…";
    }
    function updateReload(dt) {
      if (!reloading) return;
      reloadT = (nowMs() - reloadStart) / 1000; const k = clamp(reloadT / 1.3, 0, 1);   // wall-clock ~1.3s regardless of fps
      // tilt the gun down to load, snap back up — plus the character glances down (nod)
      if (heldWeapon) {
        const dip = Math.sin(k * Math.PI);                 // 0→1→0
        heldWeapon.rotation.x = HANDROT.x + dip * 1.1;
        heldWeapon.position.y = 7 - dip * 3; heldWeapon.rotation.z = dip * 0.5;
      }
      if (k >= 1) { reloading = false; if (GUNS[equipped]) setAmmo(equipped, GUNS[equipped].mag); updateWeaponHUD(); actionEl.textContent = "RELOADED"; setTimeout(() => { if (actionEl.textContent === "RELOADED") actionEl.textContent = ""; }, 600); if (heldWeapon) { heldWeapon.rotation.set(HANDROT.x, HANDROT.y, HANDROT.z); heldWeapon.position.y = 7; } }
    }
    // -- grenades --
    function throwGrenade() { if (dead) return;
      const smoky = (nadeSel === "smoke" && inv.smoke > 0) || (inv.grenade <= 0 && inv.smoke > 0);
      if ((!smoky && inv.grenade <= 0) || !char || !weaponModels.grenade) return;
      if (smoky) inv.smoke--; else inv.grenade--; updateWeaponHUD(); oneShot("wave");
      const m = normModel(weaponModels.grenade, 0.9); shadowify(m, true, false);
      if (smoky) m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); if (o.material.color) o.material.color.setHex(0x8a9099); } });
      const fwd = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      m.position.set(player.pos.x, 3.4, player.pos.z).addScaledVector(fwd, 1.5); scene.add(m);
      grenadesLive.push({ m, vel: fwd.clone().multiplyScalar(24).setY(13), t: 0, smoke: smoky });
    }
    function explode(pos) { blastJunk(pos);
      shake = Math.max(shake, 0.8);
      flashEl.classList.add("on"); setTimeout(() => flashEl.classList.remove("on"), 90);
      const s = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: glowColor(0xffa63a, 4), transparent: true, opacity: 0.95 }));
      s.position.copy(pos); scene.add(s); explosions.push({ mesh: s, t: 0, blast: true });
      const smoke = new T.Mesh(new T.SphereGeometry(1, 12, 10), new T.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: 0.6 }));
      smoke.position.copy(pos); scene.add(smoke); explosions.push({ mesh: smoke, t: -0.1, blast: true, smoke: true });
      let hit = false; npcs.forEach((n) => { if (n.alive && n.grp.position.distanceTo(pos) < 13) { killNPC(n); hit = true; } });
      thugs.forEach((t) => { if (t.alive && t.grp.position.distanceTo(pos) < 13) killThug(t); });
      cops.forEach((c) => { if (!c.dead && c.grp.position.distanceTo(pos) < 13) { killCop(c); hit = true; } });
      vehicles.forEach((v) => { if (v.wreck) return; const d = v.pos.distanceTo(pos); if (v.ai && d < 9) { v.ai.bump = 4; v.speed = 0; } else if (!v.ai && d < 8) { carVel(v); v.hp = Math.max(0, v.hp - 70); } });
      gas.pumps.forEach((q) => { if (q.state === "ok" && Math.hypot(q.x - pos.x, q.z - pos.z) < 10) ignitePump(q, 0.6); });
      if (hit) addWanted(2); else crime(1, "An explosion was reported.");
    }
    function updateEffects(dt) {
      shake = Math.max(0, shake - dt * 1.6); recoil = Math.max(0, recoil - dt * 0.4);
      for (let i = bullets.length - 1; i >= 0; i--) { const b = bullets[i]; b.t += dt; b.ln.material.opacity = 0.9 * (1 - b.t / 0.12); if (b.t > 0.12) { scene.remove(b.ln); b.ln.geometry.dispose(); b.ln.material.dispose(); bullets.splice(i, 1); } }
      for (let i = grenadesLive.length - 1; i >= 0; i--) { const g = grenadesLive[i]; g.vel.y -= 30 * dt; g.m.position.addScaledVector(g.vel, dt); g.m.rotation.x += dt * 9; g.t += dt; if (g.m.position.y <= 0.5 || g.t > 2) { if (g.smoke) popSmoke(g.m.position.x, g.m.position.z); else explode(g.m.position.clone().setY(0.6)); scene.remove(g.m); grenadesLive.splice(i, 1); } }
      for (let i = explosions.length - 1; i >= 0; i--) {
        const e = explosions[i]; e.t += dt;
        if (e.flash) { e.mesh.material.opacity = 0.95 * Math.max(0, 1 - (e.t) / 0.08); if (e.t > 0.08) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); explosions.splice(i, 1); } continue; }
        if (e.blast) { const sc = e.smoke ? 1 + Math.max(0, e.t) * 14 : 1 + Math.max(0, e.t) * 26; e.mesh.scale.setScalar(sc); e.mesh.material.opacity = (e.smoke ? 0.6 : 0.95) * Math.max(0, 1 - Math.max(0, e.t) / (e.smoke ? 0.9 : 0.5)); if (e.t > (e.smoke ? 0.9 : 0.5)) { scene.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); explosions.splice(i, 1); } }
      }
    }

    // -- stealable vehicles --
    const CARS = {
      alfa:    { url: "assets/models/gta/alfa.fbx",    name: "Giulia Sprint GTA", len: 4.0, orient: { y: 0 }, maxSpeed: 36, accel: 17, turn: 1.8 },
      mclaren: { url: "assets/models/gta/mclaren.fbx", name: "McLaren P1",        len: 4.6, orient: { y: 0 }, maxSpeed: 58, accel: 28, turn: 1.5 },
    };
    function placeVehicle(model, desc, x, z, yaw) {
      const inner = model.clone(true);
      inner.rotation.set(desc.orient && desc.orient.x || 0, desc.orient && desc.orient.y || 0, desc.orient && desc.orient.z || 0);
      inner.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(inner); const s = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
      inner.position.sub(c); inner.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const scale = desc.len / (Math.max(s.x, s.y, s.z) || 1);
      const scaler = new T.Group(); scaler.add(inner); scaler.scale.setScalar(scale); scaler.position.y = (s.y * scale) / 2;
      upgradeMaterials(inner); shadowify(scaler);
      const alongX = s.x > s.z;                                     // lights at the ends of the long axis (model units)
      addCarLights(scaler, ((alongX ? s.z : s.x) / 2) * 0.92, ((alongX ? s.x : s.z) / 2) * 0.985, 0, alongX);
      scaler.children.forEach((c) => { if (c !== inner && c.isMesh) { c.scale.setScalar(1 / scale); c.position.y = -s.y * 0.12; } });
      const g = new T.Group(); g.add(scaler); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
      const v = { g, name: desc.name, pos: new T.Vector3(x, 0, z), yaw, speed: 0, maxSpeed: desc.maxSpeed, accel: desc.accel, turn: desc.turn, len: desc.len, home: { x, z, yaw } };
      vehicles.push(v); return v;
    }
    // Phong/Lambert (FBX) -> physically based car paint & glass for the UE5 presets
    function upgradeMaterials(root) {
      const conv = (m) => {
        if (!m || m.isMeshStandardMaterial || m.isMeshBasicMaterial) return m;
        const glass = m.transparent && m.opacity < 0.95, textured = !!m.map;
        const n = new T.MeshStandardMaterial({ name: m.name, color: m.color ? m.color.clone() : 0xffffff, map: m.map || null, normalMap: m.normalMap || null,
          transparent: m.transparent, opacity: m.opacity, side: m.side, alphaTest: m.alphaTest || 0, vertexColors: !!m.vertexColors,
          roughness: glass ? 0.06 : textured ? 0.55 : 0.32, metalness: glass ? 0.3 : textured ? 0.15 : 0.55 });
        if (m.emissive) n.emissive.copy(m.emissive); if (m.emissiveMap) n.emissiveMap = m.emissiveMap;
        envMats.push(n); return n;
      };
      root.traverse((o) => { if (o.isMesh && o.material) dual(o, Array.isArray(o.material) ? o.material.map(conv) : conv(o.material)); });
    }
    function loadVehicles() {
      loadFBX(CARS.alfa.url).then((m) => placeVehicle(m, CARS.alfa, 12, 2, -Math.PI / 2)).catch((e) => console.warn("[GTA] alfa", e));
      loadFBX(CARS.mclaren.url).then((m) => placeVehicle(m, CARS.mclaren, -12, 2, Math.PI / 2)).catch((e) => console.warn("[GTA] mclaren", e));
    }
    function nearestVehicle() { let best = null, bd = 1e9; vehicles.forEach((v) => { if (v.wreck) return; const d = (v.pos.x - player.pos.x) ** 2 + (v.pos.z - player.pos.z) ** 2; if (d < bd) { bd = d; best = v; } }); return bd < 28 ? best : null; }
    function toggleCar() { if (dead) return;
      if (!charReady) return;
      if (inPlane) return exitPlane();
      if (!inCar) { const pr = nearProp(); if (pr) return pr.kind === "pc" ? openOS(pr) : pr.kind === "arcade" ? openArcade() : pr.kind === "golf" ? startGolf() : pr.kind === "fish" ? startFishing() : pr.kind === "hoops" ? startHoops() : pr.kind === "dance" ? startDance() : pr.kind === "bowl" ? startBowling() : pr.kind === "bowldoor" ? bowlDoor(false) : pr.kind === "bowlexit" ? bowlDoor(true) : pr.kind === "jetski" ? startSki() : pr.kind === "kick" ? startKicks() : pr.kind === "fridge" ? (pdone("fizz"), drinkScene(25)) : pr.kind === "movie" ? movieNight() : pr.kind === "ferris" ? ferrisRide() : pr.kind === "metro" ? metroRide(pr) : pr.kind === "library" || pr.kind === "shelf" ? openBooks(pr.kind) : openShop(pr); }
      if (!inCar) { const pl = nearestPlane(); if (pl) return enterPlane(pl); }
      if (!inCar && talkTo()) return;
      if (inCar) {
        const v = inCar, fast = Math.abs(v.speed); inCar = null; if (char) char.visible = true; if (hotwire) { hotwire = null; renderHot(); }
        player.pos.set(v.pos.x + Math.cos(v.yaw) * 3.2, 0, v.pos.z - Math.sin(v.yaw) * 3.2); player.yaw = v.yaw;
        if (nearestBlocked(player.pos.x, player.pos.z)) player.pos.set(v.pos.x - Math.cos(v.yaw) * 3.2, 0, v.pos.z + Math.sin(v.yaw) * 3.2);
        speedEl.textContent = ""; carHintEl.textContent = ""; setDriving(false); placeCar(v, 0, 0, 0);
        if (fast > 12) { setHealth(health - Math.min(30, fast * 0.6)); shake = Math.max(shake, 0.5); actionEl.textContent = "BAILED OUT"; setTimeout(() => { if (actionEl.textContent === "BAILED OUT") actionEl.textContent = ""; }, 1200); }
      } else {
        const v = nearestVehicle(); if (!v) return;
        if (v.ai) {                                      // carjacking: the driver gets out and runs
          const pol = v.ai.kind === "police"; v.ai = null; if (v.lights) { v.lights.r.visible = v.lights.b.visible = false; }
          const d = makePed(TCOLS[Math.floor(Math.random() * TCOLS.length)]); d.position.set(v.pos.x + Math.cos(v.yaw) * 2.6, 0, v.pos.z - Math.sin(v.yaw) * 2.6); scene.add(d); shadowify(d, true, false);
          npcs.push({ grp: d, dir: Math.atan2(d.position.z - player.pos.z, d.position.x - player.pos.x), spd: 5, phase: 0, alive: true, deadT: 0 });
          crime(pol ? 2 : 1, pol ? "You stole a police car." : "Carjacking reported.");
        } else { carStolen(v); if (!v.owned && !v.hot) startHotwire(v); }
        if (!v.owned) queueScene("car");
        inCar = v; stats.car = true; carVel(v); v.speed = 0; v.vx = v.vz = 0; v._spd = 0; ownTail(v); if (char) char.visible = false; carHintEl.textContent = ""; setDriving(true);
      }
    }
    // ======== driving: automatic gears, grip & drifting, handbrake, boost, damage, skid marks, engine sound ========
    const pedal = { gas: false, brake: false, hb: false, boost: false, horn: false };
    const DRV = { gear: 1, rpm: 900, steer: 0, shiftT: 0, boost: 1, slip: 0, thr: 0, braking: false, drift: 0, driftT: 0, driftIdle: 0, fov: 60, roll: 0, pitch: 0, lastFwd: 0 };
    const GEAR_TOP = [0.24, 0.42, 0.6, 0.8, 1.0];
    function carVel(v) { if (v.vx == null) { v.vx = Math.sin(v.yaw) * v.speed; v.vz = Math.cos(v.yaw) * v.speed; v._spd = v.speed; } if (v.hp == null) v.hp = 100; }
    function syncExternal(v) {   // other code (police rams, teleports, entering) changes v.speed directly: scale the velocity to match
      if (v._spd != null && Math.abs(v.speed - v._spd) > 0.01) { const k = Math.abs(v._spd) > 0.1 ? v.speed / v._spd : 0; v.vx *= k; v.vz *= k; }
    }
    function hitWall(v, impact) {
      if (impact < 6) return;
      v.hp = Math.max(0, v.hp - (impact - 6) * 1.5); shake = Math.max(shake, Math.min(0.9, impact / 30));
      if (v === inCar && impact > 18) setHealth(health - (impact - 18) * 0.7);
      crashSound(Math.min(1, impact / 30));
    }
    function moveCar(v, dt) {     // integrate position with building collisions (separate axes so cars slide along walls)
      const px0 = v.pos.x, pz0 = v.pos.z, nx = v.pos.x + v.vx * dt, nz = v.pos.z + v.vz * dt;
      if (nearestBlocked(nx, v.pos.z)) { hitWall(v, Math.abs(v.vx)); v.vx *= -0.3; v.vz *= 0.85; } else v.pos.x = nx;
      if (nearestBlocked(v.pos.x, nz)) { hitWall(v, Math.abs(v.vz)); v.vz *= -0.3; v.vx *= 0.85; } else v.pos.z = nz;
      return [px0, pz0];
    }
    // ---- hotwiring: a car that isn't yours won't start until you connect the right wires ----
    const hotEl = host.querySelector("#gta-hot"); let hotwire = null;
    const WIRES = [["Red", "#ef4444"], ["Blue", "#3b82f6"], ["Yellow", "#facc15"]];
    function startHotwire(v) { const seq = []; for (let i = 0; i < 3; i++) seq.push(Math.floor(Math.random() * 3)); hotwire = { v, seq, i: 0 }; renderHot(); }
    function renderHot() {
      if (!hotwire) { hotEl.hidden = true; return; }
      hotEl.hidden = false;
      hotEl.innerHTML = `<div class="hot-t">HOTWIRE IT</div><div class="hot-seq">${hotwire.seq.map((c, i) => `<i class="${i < hotwire.i ? "done" : i === hotwire.i ? "now" : ""}" style="background:${WIRES[c][1]}">${i < hotwire.i ? "\u2713" : WIRES[c][0]}</i>`).join("<b>\u2192</b>")}</div>
        <div class="hot-w">${WIRES.map((w, i) => `<button data-wire="${i}" style="--c:${w[1]}"><kbd>${i + 1}</kbd>${w[0]}</button>`).join("")}</div><small>Touch the wires in that order (keys 1 2 3)</small>`;
      hotEl.querySelectorAll("[data-wire]").forEach((b) => b.onpointerdown = (e) => { e.stopPropagation(); wire(+b.dataset.wire); });
    }
    function wire(c) {
      if (!hotwire || cine.active) return;
      if (hotwire.seq[hotwire.i] === c) {
        hotwire.i++; tone([1400 + hotwire.i * 200], 0.04, 0.04);
        if (hotwire.i >= hotwire.seq.length) { const v = hotwire.v; v.hot = true; hotwire = null; renderHot(); pdone("hotwire"); tone([110, 140, 180], 0.12, 0.06); flash("ENGINE STARTED"); return; }
      } else { shake = Math.max(shake, 0.25); tone([90, 70], 0.08, 0.06); hotwire.i = 0; hotEl.classList.remove("zap"); void hotEl.offsetWidth; hotEl.classList.add("zap"); }
      renderHot();
    }
    function driveCar(dt) {
      const v = inCar; carVel(v); syncExternal(v);
      if (hotwire && hotwire.v !== v) { hotwire = null; renderHot(); }
      let thr = 0, brk = 0, steerIn = 0;
      const hb = !cine.active && (keys[" "] || pedal.hb);
      if (!cine.active && !hotwire) {
        if (keys.w || keys.ArrowUp || pedal.gas) thr = 1;
        if (keys.s || keys.ArrowDown || pedal.brake) brk = 1;
        if (keys.a || keys.ArrowLeft) steerIn += 1; if (keys.d || keys.ArrowRight) steerIn -= 1;
        if (sMag > 0.2) { const f = -Math.sin(sAng) * sMag; if (f > 0.25) thr = Math.max(thr, f); else if (f < -0.25) brk = Math.max(brk, -f); steerIn += -Math.cos(sAng) * sMag; }
      }
      steerIn = clamp(steerIn, -1, 1);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
      let fwd = v.vx * fx + v.vz * fz, lat = v.vx * rx + v.vz * rz;
      // burnout: gas + brake (or handbrake) while nearly stopped spins the back wheels on the spot
      const burnout = thr > 0 && (brk > 0 || hb) && Math.abs(fwd) < 5 && !v.wreck;
      DRV.burn = burnout ? (DRV.burn || 0) + dt : 0;
      if (burnout) { thr = 0; brk = 0; }
      const dmgK = v.hp < 35 ? 0.6 + v.hp / 35 * 0.4 : 1;
      const boosting = (keys.Shift || pedal.boost) && DRV.boost > 0.02 && thr > 0 && fwd > 2;
      const top = v.maxSpeed * dmgK * (boosting ? 1.3 : 1);
      // engine (less push near top speed, a short torque cut while shifting)
      if (thr > 0) {
        if (fwd < -0.5) fwd += v.accel * 2.2 * thr * dt;
        else { const k = 1 - Math.pow(clamp(fwd / top, 0, 1), 2); fwd += v.accel * thr * (0.3 + 0.7 * k) * (boosting ? 1.7 : 1) * (DRV.shiftT > 0 ? 0.3 : 1) * dmgK * dt; }
      }
      // S brakes while rolling forward, then reverses
      DRV.braking = false;
      if (brk > 0) {
        if (fwd > 0.6) { fwd -= v.accel * 2.6 * brk * dt; DRV.braking = true; if (fwd < 0) fwd = 0; }
        else fwd = Math.max(-Math.min(11, v.maxSpeed * 0.32), fwd - v.accel * 0.7 * brk * dt);
      }
      // rolling resistance + air drag, and the handbrake
      const drag = (thr || brk ? 1.2 : 4) + 0.006 * fwd * fwd;
      fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), drag * dt);
      if (hb) { fwd -= Math.sign(fwd) * Math.min(Math.abs(fwd), 9 * dt); DRV.braking = true; }
      if (fwd > top) fwd -= (fwd - top) * Math.min(1, dt * 1.5);
      // boost meter
      DRV.boosting = boosting; DRV.boost = clamp(DRV.boost + (boosting ? -0.32 : 0.07) * dt, 0, 1);
      // steering (bicycle model): less lock at speed, the handbrake swings the rear out
      const maxSteer = 0.6 - 0.42 * clamp(Math.abs(fwd) / 42, 0, 1);
      DRV.steer += clamp(steerIn * maxSteer - DRV.steer, -dt * 3.2, dt * 3.2);
      const wb = (v.len || 4.4) * 0.62;
      let yawRate = fwd * Math.tan(DRV.steer) / wb * (v.turn / 1.8);
      if (hb && Math.abs(fwd) > 5) yawRate *= 1.6;
      // tyre grip pulls sideways sliding back in line (low grip on the handbrake = drift)
      const grip = hb ? 1.4 : Math.abs(lat) > 7 ? 3.2 : 9;
      lat *= Math.exp(-grip * dt);
      v.vx = fx * fwd + rx * lat; v.vz = fz * fwd + rz * lat;
      v.yaw += yawRate * dt;
      if (burnout) v.yaw += steerIn * 1.9 * dt;          // donuts
      const [px0, pz0] = moveCar(v, dt);
      carCollisions(v, px0, pz0);
      // compatibility: v.speed is the forward speed
      const nfx = Math.sin(v.yaw), nfz = Math.cos(v.yaw);
      fwd = v.vx * nfx + v.vz * nfz; v.speed = v._spd = fwd;
      DRV.slip = Math.abs(v.vx * Math.cos(v.yaw) - v.vz * Math.sin(v.yaw)); DRV.thr = thr;
      // automatic gearbox
      const sp = Math.abs(fwd);
      if (fwd < -0.5) { DRV.gear = -1; DRV.rpm = 900 + clamp(sp / 11, 0, 1) * 4800; }
      else {
        if (DRV.gear < 1) DRV.gear = 1;
        if (DRV.gear < 5 && sp > GEAR_TOP[DRV.gear - 1] * v.maxSpeed * 0.96) { DRV.gear++; DRV.shiftT = 0.2; }
        else if (DRV.gear > 1 && sp < GEAR_TOP[DRV.gear - 2] * v.maxSpeed * 0.62) DRV.gear--;
        const lo = DRV.gear > 1 ? GEAR_TOP[DRV.gear - 2] * v.maxSpeed * 0.55 : 0, hi = GEAR_TOP[DRV.gear - 1] * v.maxSpeed;
        const r = clamp((sp - lo) / (hi - lo), 0, 1.05);
        DRV.rpm += ((900 + r * 6100 + (thr && sp < 3 ? 1800 : 0) + (burnout ? 5200 : 0)) - DRV.rpm) * Math.min(1, dt * 10);
      }
      DRV.shiftT = Math.max(0, DRV.shiftT - dt);
      // body lean: squat under power, dive under braking, roll in corners
      const accLong = (fwd - DRV.lastFwd) / Math.max(dt, 1e-3); DRV.lastFwd = fwd;
      DRV.pitch += (clamp(-accLong * 0.0016, -0.045, 0.045) - DRV.pitch) * Math.min(1, dt * 6);
      DRV.roll += (clamp(yawRate * fwd * 0.0022, -0.075, 0.075) - DRV.roll) * Math.min(1, dt * 5);
      placeCar(v, DRV.pitch, DRV.roll, DRV.steer);
      // drifting: marks, smoke and a combo that pays out
      const skidding = (DRV.slip > 4.5 && sp > 6) || (DRV.braking && sp > 14 && brk) || (hb && sp > 8);
      if (skidding) tyreMarks(v, true, dt); else tyreMarks(v, false, dt);
      if (burnout) { wheelSmoke(v, 16 + Math.min(DRV.burn, 2) * 8, dt, 1.25); if (DRV.burn > 1.2) pdone("burnout"); shake = Math.max(shake, 0.05); if (Math.abs(steerIn) > 0.3) tyreMarks(v, true, dt); }
      else if (skidding) wheelSmoke(v, 6 + Math.min(DRV.slip, 14) * 1.4, dt, 0.8 + Math.min(DRV.slip, 14) / 30);
      const hyp = Math.hypot(v.vx, v.vz); if (DRV.slip > 5 && hyp > 10) { DRV.drift += DRV.slip * hyp * dt * 0.5; DRV.driftIdle = 0; }
      else if (DRV.drift > 0) { DRV.driftIdle += dt; if (DRV.driftIdle > 1.1) endDrift(); }
      if (DRV.drift > 0) { driftEl.textContent = "DRIFT  " + Math.round(DRV.drift).toLocaleString("en-US"); driftEl.classList.add("on"); }
      player.pos.set(v.pos.x, 0, v.pos.z); player.yaw = v.yaw;
      // camera follows the direction of travel (unless you're dragging to look around)
      const velYaw = sp > 4 ? Math.atan2(v.vx, v.vz) : v.yaw, lookYaw = fwd < -2 ? v.yaw : lerpAngle(v.yaw, velYaw, 0.5);
      if (!drag) camYaw = lerpAngle(camYaw, lookYaw, clamp(dt * (sp > 3 ? 3 : 1.2), 0, 1));
      speedEl.textContent = ""; carHintEl.textContent = "";
      updateEngine(dt, thr, sp, hb || DRV.slip > 5);
      // run over pedestrians
      if (sp > 6) npcs.forEach((n) => { if (n.alive && n.grp.position.distanceTo(v.pos) < 2.6) { killNPC(n); addWanted(1); } });
      if (sp > 6) thugs.forEach((t) => { if (t.alive && t.grp.position.distanceTo(v.pos) < 2.8) killThug(t); });
    }
    function endDrift() {
      if (DRV.drift > 150) { const pay = Math.round(DRV.drift / 10); setCash(ps.cash + pay, "Drift bonus"); driftEl.textContent = "DRIFT BONUS  +" + money(pay); setTimeout(() => { if (!DRV.drift) driftEl.classList.remove("on"); }, 1400); }
      else driftEl.classList.remove("on");
      DRV.drift = 0; DRV.driftIdle = 0;
    }
    function placeCar(v, pitch, roll, steer) {
      v.g.rotation.order = "YXZ"; v.g.position.set(v.pos.x, 0, v.pos.z); v.g.rotation.set(pitch, v.yaw, roll);
      if (v.wheelsF) v.wheelsF.forEach((w) => { w.rotation.y = steer; });
      if (v.tailM) { const want = DRV.braking && v === inCar ? 16 : 5; if (v._brk !== want) { v._brk = want; v.tailM.color.copy(glowColor(0xff2a18, want)); } }
    }
    function ownTail(v) {   // give a car its own tail-light material so its brake lights can glow
      if (v.tailM) return; v.tailM = tailMat.clone();
      v.g.traverse((o) => { if (o.isMesh && o.material === tailMat) o.material = v.tailM; });
    }
    // unoccupied cars keep rolling (jumping out at speed) and come to a stop; damaged cars smoke, burn and explode
    function updateLooseCars(dt) {
      for (const v of vehicles) {
        if (v.ai || v === inCar || v.vx == null) continue;
        syncExternal(v);
        const sp = Math.hypot(v.vx, v.vz);
        if (sp > 0.05) {
          const k = Math.max(0, sp - 7 * dt) / sp; v.vx *= k; v.vz *= k;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), fwd = v.vx * fx + v.vz * fz; v.yaw += fwd * 0.004 * dt;
          moveCar(v, dt); carCollisions(v, v.pos.x, v.pos.z, true);
          v.speed = v._spd = v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw); placeCar(v, 0, 0, 0);
        } else if (v.speed) { v.vx = v.vz = 0; v.speed = v._spd = 0; }
      }
      for (const v of vehicles) {
        if (v.ai || v.hp == null) continue;
        if (v.wreck) { v.wreckT += dt; if (v.wreckT > 25 && v !== inCar && v.pos.distanceTo(player.pos) > 40) restoreCar(v); continue; }
        if (v.hp < 45 && Math.random() < dt * (v.hp < 20 ? 14 : 6)) puff(v, v.hp <= 0 ? 0xff7a1a : v.hp < 20 ? 0x222222 : 0x9a9a9a, v.hp <= 0, 0.4);
        if (v.hp <= 0) {
          v.burnT = (v.burnT || 0) + dt;
          if (v === inCar && v.burnT > 0.2 && !v.warned) { v.warned = true; actionEl.textContent = "GET OUT — IT'S GOING TO BLOW!"; setTimeout(() => { if (actionEl.textContent.startsWith("GET OUT")) actionEl.textContent = ""; }, 2500); }
          if (v.burnT > 4.5) blowUp(v);
        }
      }
    }
    const charMat = new T.MeshStandardMaterial({ color: 0x1b1a19, roughness: 1, metalness: 0 });
    function blowUp(v) {
      const inside = v === inCar;
      v.wreck = true; explode(v.pos.clone().setY(1.5)); addSmokeSource(v.pos.x, 2.2, v.pos.z, 30, v, 1);
       v.wreckT = 0; v.vx = v.vz = 0; v.speed = v._spd = 0; v.burnT = 0; v.warned = false;
      v._mats = []; v.g.traverse((o) => { if (o.isMesh) { v._mats.push([o, o.material]); o.material = charMat; } });
      if (v.lights) v.lights.r.visible = v.lights.b.visible = false;
      if (inside) { toggleCar(); setHealth(0); }
    }
    function restoreCar(v) {
      if (v._mats) v._mats.forEach(([o, m]) => { o.material = m; }); v._mats = null;
      v.wreck = false; v.hp = 100;
      if (v.home) { v.pos.set(v.home.x, 0, v.home.z); v.yaw = v.home.yaw; }
      placeCar(v, 0, 0, 0);
    }
    // smoke / fire puffs (pooled)
    const puffGeo = new T.IcosahedronGeometry(0.6, 0), puffs = [];
    function puff(v, col, fire, up) {
      let p = puffs.find((q) => !q.live);
      if (!p) { if (puffs.length >= 70) return; p = { m: new T.Mesh(puffGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })), live: false }; scene.add(p.m); puffs.push(p); }
      const fwdOff = fire || up > 0.3 ? (v.len || 4.4) * 0.32 : 0;
      p.m.material.color.copy(fire ? glowColor(col, 3) : new T.Color(col)); p.m.material.opacity = fire ? 0.9 : 0.5;
      p.m.position.set(v.pos.x + Math.sin(v.yaw) * fwdOff + (Math.random() - 0.5), 1.6 + Math.random() * 0.4, v.pos.z + Math.cos(v.yaw) * fwdOff + (Math.random() - 0.5));
      p.m.scale.setScalar(0.6); p.m.visible = true; p.live = true; p.t = 0; p.life = fire ? 0.7 : 1.6; p.up = fire ? 4 : 1.8 + up * 2; p.fire = fire;
    }
    function tyreSmoke(x, z) {
      let p = puffs.find((q) => !q.live); if (!p) { if (puffs.length >= 70) return; p = { m: new T.Mesh(puffGeo, new T.MeshBasicMaterial({ transparent: true, depthWrite: false })), live: false }; scene.add(p.m); puffs.push(p); }
      p.m.material.color.setHex(0xe6e6e6); p.m.material.opacity = 0.3; p.m.position.set(x, 0.5, z); p.m.scale.setScalar(0.5); p.m.visible = true; p.live = true; p.t = 0; p.life = 1.1; p.up = 1.2; p.fire = false;
    }
    function updatePuffs(dt) {
      for (const p of puffs) { if (!p.live) continue; p.t += dt; const k = p.t / p.life; if (k >= 1) { p.live = false; p.m.visible = false; continue; }
        p.m.position.y += p.up * dt; p.m.scale.setScalar(0.6 + k * (p.fire ? 1.2 : p.up < 1.5 ? 1.5 : 2.6)); p.m.material.opacity = (p.fire ? 0.9 : p.up < 1.5 ? 0.3 : 0.45) * (1 - k); }
    }
    // tyre marks: a ring buffer of flat dark strips laid behind the rear wheels
    const SKID_N = 360, skidIM = new T.InstancedMesh(new T.PlaneGeometry(0.42, 1), new T.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), SKID_N);
    skidIM.frustumCulled = false; { const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SKID_N; i++) skidIM.setMatrixAt(i, z); } scene.add(skidIM);
    let skidI = 0; const skidLast = [null, null], skM = new T.Matrix4(), skQ = new T.Quaternion(), skE = new T.Euler();
    function tyreMarks(v, on, dt) {
      if (!on) { skidLast[0] = skidLast[1] = null; return; }
      const half = (v.len || 4.4) * 0.32, rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw), bx = v.pos.x - Math.sin(v.yaw) * half, bz = v.pos.z - Math.cos(v.yaw) * half;
      [-0.95, 0.95].forEach((side, w) => {
        const x = bx + rx * side, z = bz + rz * side, L = skidLast[w];
        if (!L) { skidLast[w] = { x, z }; return; }
        const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d < 0.7) return;
        if (d < 6) {
          skE.set(-Math.PI / 2, Math.atan2(dx, dz), 0, "YXZ"); skQ.setFromEuler(skE);
          skM.compose(new T.Vector3((x + L.x) / 2, 0.07, (z + L.z) / 2), skQ, new T.Vector3(1, d + 0.05, 1)); skidIM.setMatrixAt(skidI, skM); skidI = (skidI + 1) % SKID_N; skidIM.instanceMatrix.needsUpdate = true;
          if (Math.random() < 0.3) tyreSmoke(x, z);
        }
        skidLast[w] = { x, z };
      });
    }
    // engine, tyre squeal, horn and crash sounds (Web Audio)
    let eng = null;
    function updateEngine(dt, thr, sp, squeal) {
      if (!actx || !pset.sound || dead) { stopEngine(); return; }
      if (!eng) {
        try {
          const o1 = actx.createOscillator(), o2 = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain();
          o1.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 700; g.gain.value = 0;
          o1.connect(f); o2.connect(f); f.connect(g).connect(actx.destination); o1.start(); o2.start();
          const len = actx.sampleRate, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
          const n = actx.createBufferSource(), nf = actx.createBiquadFilter(), ng = actx.createGain(); n.buffer = buf; n.loop = true; nf.type = "bandpass"; nf.frequency.value = 2200; nf.Q.value = 4; ng.gain.value = 0;
          n.connect(nf).connect(ng).connect(actx.destination); n.start();
          eng = { o1, o2, f, g, n, ng, horn: null };
        } catch (_) { return; }
      }
      if (!isFinite(DRV.rpm)) DRV.rpm = 900; if (!isFinite(thr)) thr = 0;
      const t = actx.currentTime, hz = DRV.rpm / 60 * 2;
      eng.o1.frequency.setTargetAtTime(hz, t, 0.04); eng.o2.frequency.setTargetAtTime(hz / 2, t, 0.04);
      eng.f.frequency.setTargetAtTime(500 + thr * 1400 + DRV.rpm * 0.12, t, 0.05);
      eng.g.gain.setTargetAtTime((0.022 + thr * 0.03) * (DRV.shiftT > 0.1 ? 0.4 : 1), t, 0.05);
      eng.ng.gain.setTargetAtTime(squeal && sp > 6 ? 0.05 : 0, t, 0.06);
      const hornOn = keys.h || pedal.horn;
      if (hornOn && !eng.horn) { try { const a = actx.createOscillator(), b = actx.createOscillator(), hg = actx.createGain(); a.type = b.type = "square"; a.frequency.value = 392; b.frequency.value = 494; hg.gain.value = 0.045; a.connect(hg); b.connect(hg); hg.connect(actx.destination); a.start(); b.start(); eng.horn = { a, b }; } catch (_) {} }
      if (!hornOn && eng.horn) { try { eng.horn.a.stop(); eng.horn.b.stop(); } catch (_) {} eng.horn = null; }
      if (hornOn) npcs.forEach((n) => { if (n.alive && n.grp.position.distanceTo(player.pos) < 14) n.spd = 5; });
    }
    function stopEngine() {
      if (!eng) return; try { eng.o1.stop(); eng.o2.stop(); eng.n.stop(); if (eng.horn) { eng.horn.a.stop(); eng.horn.b.stop(); } } catch (_) {} eng = null;
    }
    function crashSound(k) {
      if (!actx || !pset.sound) return;
      try {
        const t = actx.currentTime, len = Math.floor(actx.sampleRate * 0.35), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); n.buffer = buf; f.type = "lowpass"; f.frequency.value = 900; g.gain.value = 0.25 * k;
        n.connect(f).connect(g).connect(actx.destination); n.start(t);
      } catch (_) {}
    }
    // dashboard: rev counter, speed, gear, boost and damage
    const dashEl = host.querySelector("#gta-dash"), dial = host.querySelector("#gta-dial"), dg = dial.getContext("2d"), boostFill = host.querySelector("#gta-boost"), dmgFill = host.querySelector("#gta-dmg"), driftEl = host.querySelector("#gta-drift");
    let dashTick = 0;
    function drawDash() {
      if (!inCar) { if (!dashEl.hidden) dashEl.hidden = true; return; }
      if (dashEl.hidden) dashEl.hidden = false;
      if (dashTick++ % 2) return;
      const v = inCar, W = dial.width, R = W / 2, a0 = Math.PI * 0.75, sweep = Math.PI * 1.5, rk = clamp((DRV.rpm - 600) / 6600, 0, 1);
      dg.clearRect(0, 0, W, W);
      dg.fillStyle = "rgba(8,11,16,.72)"; dg.beginPath(); dg.arc(R, R, R - 3, 0, 7); dg.fill();
      dg.lineWidth = 9; dg.lineCap = "round"; dg.strokeStyle = "rgba(255,255,255,.14)"; dg.beginPath(); dg.arc(R, R, R - 16, a0, a0 + sweep); dg.stroke();
      dg.strokeStyle = rk > 0.86 ? "#ff4d4d" : rk > 0.7 ? "#ffb84d" : "#e9eef5"; dg.beginPath(); dg.arc(R, R, R - 16, a0, a0 + sweep * Math.max(0.01, rk)); dg.stroke();
      dg.strokeStyle = "rgba(255,77,77,.8)"; dg.lineWidth = 3; dg.beginPath(); dg.arc(R, R, R - 27, a0 + sweep * 0.86, a0 + sweep); dg.stroke();
      dg.fillStyle = "rgba(255,255,255,.55)"; dg.font = "700 11px system-ui"; dg.textAlign = "center"; dg.textBaseline = "middle";
      for (let i = 0; i <= 7; i++) { const a = a0 + sweep * i / 7; dg.fillText(String(i), R + Math.cos(a) * (R - 36), R + Math.sin(a) * (R - 36)); }
      dg.fillStyle = "#fff"; dg.font = "800 40px system-ui"; dg.fillText(String(Math.round(Math.abs(v.speed) * 2.2)), R, R - 2);
      dg.fillStyle = "rgba(255,255,255,.6)"; dg.font = "700 11px system-ui"; dg.fillText("MPH", R, R + 22);
      dg.fillStyle = DRV.gear < 0 ? "#ffb84d" : "#7bffb0"; dg.font = "800 17px system-ui"; dg.fillText(DRV.gear < 0 ? "R" : Math.abs(v.speed) < 0.3 && !DRV.thr ? "N" : String(DRV.gear), R, R + 44);
      boostFill.style.width = Math.round(DRV.boost * 100) + "%";
      dmgFill.style.width = Math.round(v.hp) + "%"; dmgFill.style.background = v.hp < 25 ? "#ef4444" : v.hp < 55 ? "#f59e0b" : "#22c55e";
    }
    function setDriving(on) {
      host.classList.toggle("driving", on);
      const b = host.querySelector('.gta-b[data-k="car"]'); if (b) b.textContent = on ? "EXIT" : "ENTER";
      if (!on) { Object.keys(pedal).forEach((k) => { pedal[k] = false; }); host.querySelectorAll(".gta-b.held").forEach((x) => x.classList.remove("held")); if (DRV.drift) endDrift(); tyreMarks(null, false); if (camMode === 2) camMode = 0; if (eng) { eng.g.gain.value = 0; } stopEngine(); camera.fov = 60; camera.updateProjectionMatrix(); }
      else { DRV.gear = 1; DRV.rpm = 900; DRV.steer = 0; DRV.lastFwd = 0; }
    }

    // ======== flying: arcade flight for the Skylark planes at the airport ========
    // W/S or GAS/BRAKE: throttle · A/D or stick left/right: bank and turn · ↑/Space or stick up: climb · ↓ or stick down: dive
    const fltEl = host.querySelector("#gta-flt");
    const VR = 22, VSTALL = 17, VMAX = 72, CEIL = 420;
    function nearestPlane() { let best = null, bd = 1e9; planes.forEach((p) => { if (p.wreck || p === inPlane) return; const d = Math.hypot(p.pos.x - player.pos.x, p.pos.z - player.pos.z) - (p.reach || 7.5) + 7.5; if (d < bd) { bd = d; best = p; } }); return bd < 7.5 ? best : null; }
    function enterPlane(p) {
      if (p.military && !p.stolen) { p.stolen = true; addWanted(Math.max(1, 3 - wanted)); pdone("jet"); toast("messages", "Air Guard Base", "\u{1F6A8} INTRUDER ON THE FLIGHT LINE! Somebody just took " + p.name + "!"); }
      if (p.airliner && !p.stolen) { p.stolen = true; addWanted(Math.max(1, 4 - wanted)); pdone("hijack"); toast("messages", "Harbor County Tower", "Heavy " + p.name + ", you are NOT cleared to taxi! Who is flying that plane?!"); }
      inPlane = p; p.thr = 0; if (char) char.visible = false; carHintEl.textContent = ""; camYaw = p.yaw; camMode = 0;
      setDriving(true); host.classList.add("flying"); stats.plane = true;
      flash(isTouch ? "Hold GAS · stick up to climb" : "Hold W · then ↑ to climb");
      queueScene("flight");
    }
    function exitPlane(force) {
      const p = inPlane; if (!p) return;
      if (!force) {
        if (!p.onGround) return flash("LAND FIRST");
        if (p.speed > 4) return flash("STOP FIRST");
      }
      inPlane = null; host.classList.remove("flying"); setDriving(false); stopPlaneSound(); fltEl.hidden = true;
      if (char) char.visible = true; p.thr = 0;
      const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw); let x = p.pos.x - rx * 4.2, z = p.pos.z - rz * 4.2;
      if (nearestBlocked(x, z)) { x = p.pos.x + rx * 4.2; z = p.pos.z + rz * 4.2; }
      if (nearestBlocked(x, z)) { const o = openSpot(p.pos.x, p.pos.z); x = o[0]; z = o[1]; }
      player.pos.set(x, 0, z); player.yaw = p.yaw;
    }
    let flashT = 0;
    function flash(t) { actionEl.textContent = t; clearTimeout(flashT); flashT = setTimeout(() => { if (actionEl.textContent === t) actionEl.textContent = ""; }, 1600); }
    function crashPlane(p) {
      if (p.wreck) return; p.wreck = true; p.wreckT = 0; addSmokeSource(p.pos.x, Math.max(1.5, p.pos.y), p.pos.z, 30, null, 1.5);
      explode(new T.Vector3(p.pos.x, Math.max(0.8, p.pos.y), p.pos.z)); shake = Math.max(shake, 1.2);
      p.g.visible = false;
      if (inPlane === p) {
        exitPlane(true);
        const o = openSpot(p.pos.x, p.pos.z); player.pos.set(o[0], 0, o[1]);
        setHealth(health - 100);
      }
    }
    function updateParkedPlanes(dt) {
      planes.forEach((p) => {
        if (p === inPlane) return;
        p.prop.rotation.z += dt * p.thr * 60;
        if (!p.wreck && p.speed > 0) {                          // an empty plane rolls to a stop
          p.speed = Math.max(0, p.speed - 6 * dt); const nx = p.pos.x + Math.sin(p.yaw) * p.speed * dt, nz = p.pos.z + Math.cos(p.yaw) * p.speed * dt;
          if (!nearestBlocked(nx, nz)) { p.pos.x = nx; p.pos.z = nz; } else p.speed = 0;
          p.g.position.set(p.pos.x, 0, p.pos.z);
        }
        if (p.wreck) { p.wreckT += dt; if (p.wreckT > 20 && Math.hypot(player.pos.x - p.home.x, player.pos.z - p.home.z) > 40) {
          p.wreck = false; p.pos.set(p.home.x, 0, p.home.z); p.yaw = p.home.yaw; p.pitch = p.roll = p.speed = p.thr = 0; p.onGround = true; p.g.visible = true;
          p.g.position.copy(p.pos); p.g.rotation.set(0, p.yaw, 0); p.body.rotation.set(0, 0, 0);
        } }
      });
    }
    function flyPlane(dt) {
      const p = inPlane; if (!p || p.wreck) return;
      // inputs
      let thrIn = (keys.w || pedal.gas ? 1 : 0) - (keys.s || pedal.brake ? 1 : 0);
      let roll = (keys.d ? 1 : 0) - (keys.a ? 1 : 0), climb = (keys.ArrowUp || keys[" "] ? 1 : 0) - (keys.ArrowDown ? 1 : 0);
      if (sMag > 0.15) { roll += Math.cos(sAng) * sMag; climb += -Math.sin(sAng) * sMag; }
      roll = clamp(roll, -1, 1); climb = clamp(climb, -1, 1);
      p.thr = clamp(p.thr + thrIn * 0.6 * dt, 0, 1);
      const braking = p.onGround && thrIn < 0 && p.thr === 0;
      // speed: thrust, drag, gravity along the flight path
      let acc = p.thr * 15 * (p.thrK || 1) - 0.0026 * p.speed * p.speed - Math.sin(p.pitch) * 9.8 * 0.7;
      if (p.onGround) acc -= braking ? 9 : 0.8;
      p.speed = clamp(p.speed + acc * dt, 0, p.vmax || VMAX); if (p.burn) p.burn.forEach((b) => { b.visible = p.thr > 0.75; b.scale.z = 0.7 + Math.random() * 0.6; });
      if (p.onGround) {
        p.roll += (0 - p.roll) * clamp(dt * 6, 0, 1);
        p.yaw -= roll * 0.9 * dt * clamp(p.speed / 6, 0, 1) * (p.speed > 30 ? 0.5 : 1);
        if (p.speed > VR && climb > 0) p.pitch += climb * 0.5 * dt; else p.pitch += (0 - p.pitch) * clamp(dt * 3, 0, 1);
        p.pitch = clamp(p.pitch, 0, 0.3);
        if (p.pitch > 0.08 && p.speed > VR) p.onGround = false;
      } else {
        p.roll += (roll * 0.85 - p.roll) * clamp(dt * 2.2, 0, 1);
        p.pitch += climb * 0.75 * dt;
        if (!climb) p.pitch += (0.02 * p.thr - p.pitch) * clamp(dt * 0.6, 0, 1);
        if (p.speed < VSTALL) p.pitch -= (VSTALL - p.speed) * 0.09 * dt;     // stall: the nose drops
        if (p.pos.y > CEIL) p.pitch = Math.min(p.pitch, -0.05);
        p.pitch = clamp(p.pitch, -0.7, 0.6);
        p.yaw -= Math.tan(p.roll) * 9.8 / Math.max(14, p.speed) * dt * 1.6;
      }
      // move
      const cp = Math.cos(p.pitch), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
      let vy = p.onGround ? 0 : p.speed * Math.sin(p.pitch) - (p.speed < VR ? (VR - p.speed) * 0.45 : 0) - (1 - p.thr) * 3;
      const nx = p.pos.x + fx * p.speed * cp * dt, nz = p.pos.z + fz * p.speed * cp * dt, ny = p.pos.y + vy * dt;
      if (p.onGround) {
        if (nearestBlocked(nx, nz)) { if (p.speed > 12) return crashPlane(p); p.speed = 0; }
        else { p.pos.x = nx; p.pos.z = nz; }
      } else {
        for (const list of [buildings, skyObs]) for (const b of list) if (ny < (b.h || 20) && Math.abs(nx - b.x) < b.hw - 0.6 && Math.abs(nz - b.z) < b.hd - 0.6) return crashPlane(p);
        p.pos.set(nx, ny, nz);
        if (p.pos.y > 30) stats.flew = true;
        if (p.pos.y <= 0) {                                    // touchdown or crash
          if (vy < -7.5 || Math.abs(p.roll) > 0.42 || p.pitch < -0.2 || outOfWorld(p.pos.x, p.pos.z)) { p.pos.y = 0; return crashPlane(p); }
          p.pos.y = 0; p.onGround = true; p.pitch = Math.max(0, p.pitch); shake = Math.max(shake, 0.25); flash("NICE LANDING");
        }
        // keep the flight near the city
        const far = Math.max(Math.abs(p.pos.x - 150), Math.abs(p.pos.z));
        if (far > 430) { const home = Math.atan2(150 - p.pos.x, -p.pos.z); p.yaw = lerpAngle(p.yaw, home, clamp(dt * 0.8, 0, 1)); if (actionEl.textContent !== "TURNING BACK") flash("TURNING BACK"); }
      }
      // pose
      p.g.position.copy(p.pos); p.g.rotation.order = "YXZ"; p.g.rotation.set(-p.pitch, p.yaw, p.roll);
      p.prop.rotation.z += dt * (8 + p.thr * 70);
      player.pos.set(p.pos.x, 0, p.pos.z); player.yaw = p.yaw;
      planeSound(p);
      // HUD
      const kt = Math.round(p.speed * 1.94), ft = Math.round(p.pos.y * 3.28);
      let warn = "";
      if (!p.onGround && p.speed < VSTALL + 2) warn = "STALL";
      else if (!p.onGround && p.pos.y < 25 && vy < -6) warn = "PULL UP";
      else if (p.onGround && p.speed > VR && p.speed < VR + 12) warn = "CLIMB NOW ↑";
      fltEl.hidden = false;
      fltEl.innerHTML = `<div><small>SPEED</small><b>${kt}</b><small>kt</small></div><div><small>ALTITUDE</small><b>${ft.toLocaleString("en-US")}</b><small>ft</small></div><div class="thr"><small>THROTTLE</small><span><i style="width:${Math.round(p.thr * 100)}%"></i></span></div>${warn ? `<em>${warn}</em>` : ""}`;
    }
    function planeCamera(dt) {
      const p = inPlane, dist = (camMode === 1 ? 34 : 20) * (p.camK || 1);
      if (!drag) camYaw = lerpAngle(camYaw, p.yaw, clamp(dt * 2.2, 0, 1));
      const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
      const want = new T.Vector3(p.pos.x - fx * dist, Math.max(2.2, p.pos.y + 5.5 + camPitch * 10 - Math.sin(p.pitch) * dist * 0.5), p.pos.z - fz * dist);
      camera.position.lerp(want, clamp(dt * 4.5, 0, 1));
      camera.lookAt(p.pos.x + fx * 8, p.pos.y + 2.4, p.pos.z + fz * 8);
      camera.rotateZ(-p.roll * 0.2);
      const fov = 60 + clamp(p.speed / VMAX, 0, 1) * 12; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * clamp(dt * 2, 0, 1); camera.updateProjectionMatrix(); }
    }
    let pSnd = null;
    function planeSound(p) {
      if (!pset.sound) { stopPlaneSound(); return; }
      try {
        ensureAudio(); if (!actx) return;
        if (!pSnd) { const o = actx.createOscillator(), o2 = actx.createOscillator(), f = actx.createBiquadFilter(), g = actx.createGain(); o.type = "sawtooth"; o2.type = "square"; f.type = "lowpass"; f.frequency.value = 900; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g).connect(actx.destination); o.start(); o2.start(); pSnd = { o, o2, g }; }
        const fr = 48 + p.thr * 62 + p.speed * 0.5, t = actx.currentTime;
        pSnd.o.frequency.setTargetAtTime(fr, t, 0.08); pSnd.o2.frequency.setTargetAtTime(fr * 0.5, t, 0.08); pSnd.g.gain.setTargetAtTime(0.025 + p.thr * 0.035, t, 0.1);
      } catch (_) {}
    }
    function stopPlaneSound() { if (!pSnd) return; try { pSnd.o.stop(); pSnd.o2.stop(); } catch (_) {} pSnd = null; }

    // ======== traffic: AI drivers that keep to their lane, stop at signals and yield ========
    const ST_HALF = 6, LANE = 3, ROAD_END = 138;
    const laneOf = (axis, S, s) => (axis === "z" ? S + LANE * s : S - LANE * s);     // the fixed coordinate of a lane
    const yawOf = (axis, s) => (axis === "z" ? (s > 0 ? 0 : Math.PI) : (s > 0 ? Math.PI / 2 : -Math.PI / 2));
    // signals: each intersection runs N-S green → yellow → all red → E-W green → yellow → all red
    const SIG_G = 7, SIG_Y = 1.6, SIG_R = 1.2, SIG_HALF = SIG_G + SIG_Y + SIG_R, SIG_T = 2 * SIG_HALF;
    let simT = 0, noAI = false;
    const sigOff = (X, Z) => ((STREETS.indexOf(X) * 3 + STREETS.indexOf(Z) * 5) % 7) / 7 * SIG_T;
    function signal(X, Z, axis) {                    // axis "z" = traffic moving along z (the N-S street at x = X)
      let k = (simT + sigOff(X, Z)) % SIG_T; const mine = axis === "z" ? k < SIG_HALF : k >= SIG_HALF;
      if (!mine) return "r"; k %= SIG_HALF; return k < SIG_G ? "g" : k < SIG_G + SIG_Y ? "y" : "r";
    }
    // traffic lights: one pole + 3 lamps per approach (instanced, so it's only a few draw calls)
    const APPROACH = [];
    STREETS.forEach((X) => STREETS.forEach((Z) => { [1, -1].forEach((s) => { APPROACH.push({ X, Z, axis: "z", s }); APPROACH.push({ X, Z, axis: "x", s }); }); }));
    const poleIM = new T.InstancedMesh(new T.CylinderGeometry(0.14, 0.14, 7, 6), new T.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.6, metalness: 0.5 }), APPROACH.length);
    const headIM = new T.InstancedMesh(new T.BoxGeometry(0.75, 2.3, 0.5), new T.MeshStandardMaterial({ color: 0x15181d, roughness: 0.7 }), APPROACH.length);
    const lampIM = new T.InstancedMesh(new T.BoxGeometry(0.46, 0.46, 0.1), new T.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), APPROACH.length * 3);
    const lineIMs = [poleIM, headIM, lampIM];
    {
      const m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1);
      APPROACH.forEach((ap, i) => {
        // pole on the right-hand curb, just before the intersection, facing oncoming cars
        const px = ap.axis === "z" ? ap.X + ap.s * 7.3 : ap.X - ap.s * 7.6, pz = ap.axis === "z" ? ap.Z - ap.s * 7.6 : ap.Z - ap.s * 7.3;
        const face = ap.axis === "z" ? (ap.s > 0 ? Math.PI : 0) : (ap.s > 0 ? -Math.PI / 2 : Math.PI / 2);
        q.setFromAxisAngle(up, face);
        m.compose(new T.Vector3(px, 3.5, pz), q, one); poleIM.setMatrixAt(i, m);
        m.compose(new T.Vector3(px, 6.6, pz), q, one); headIM.setMatrixAt(i, m);
        const fx = Math.sin(face) * 0.27, fz = Math.cos(face) * 0.27;
        [7.3, 6.6, 5.9].forEach((y, k) => { m.compose(new T.Vector3(px + fx, y, pz + fz), q, one); lampIM.setMatrixAt(i * 3 + k, m); lampIM.setColorAt(i * 3 + k, new T.Color(0x222222)); });
      });
      lineIMs.forEach((im) => { im.instanceMatrix.needsUpdate = true; scene.add(im); });
      shadowify(poleIM, true, false); shadowify(headIM, true, false);
    }
    const LAMP_ON = [new T.Color(2.4, 0.15, 0.1), new T.Color(2.4, 1.5, 0.1), new T.Color(0.15, 2.4, 0.6)], LAMP_OFF = [new T.Color(0.18, 0.03, 0.03), new T.Color(0.18, 0.13, 0.02), new T.Color(0.02, 0.16, 0.06)];
    let sigPaintT = 0;
    function paintSignals() {
      if (simT - sigPaintT < 0.15) return; sigPaintT = simT;
      APPROACH.forEach((ap, i) => { const st = signal(ap.X, ap.Z, ap.axis), on = st === "r" ? 0 : st === "y" ? 1 : 2; for (let k = 0; k < 3; k++) lampIM.setColorAt(i * 3 + k, k === on ? LAMP_ON[k] : LAMP_OFF[k]); });
      lampIM.instanceColor.needsUpdate = true;
    }

    // cars: simple low-poly sedans, vans, taxis and police cruisers (shared geometry)
    const GEO = {
      sedan: new T.BoxGeometry(2.2, 1.25, 4.4), sedanCab: new T.BoxGeometry(2.0, 0.95, 2.3),
      van: new T.BoxGeometry(2.3, 2.0, 5.0), vanCab: new T.BoxGeometry(2.1, 0.8, 1.2),
      wheel: new T.CylinderGeometry(0.5, 0.5, 0.36, 12), bar: new T.BoxGeometry(1.5, 0.26, 0.5), light: new T.BoxGeometry(0.62, 0.24, 0.46), sign: new T.BoxGeometry(0.9, 0.34, 0.36),
    };
    const wheelMat = new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.9 }), glassMat = new T.MeshStandardMaterial({ color: 0x10151c, metalness: 0.4, roughness: 0.12 }); envMats.push(glassMat);
    const copRed = glowMat(0xff2a2a, 5), copBlue = glowMat(0x2a6bff, 5), taxiSign = glowMat(0xffd84a, 1.6);
    const TCOLS = [0xc23a3a, 0x2f6fd0, 0xe8e8ea, 0x1d1f24, 0x3f9a4d, 0x8a5cc7, 0x9aa3ad, 0xc96a2b, 0x24828a, 0x6b4a3a];
    const paintCache = {};
    const paint = (c) => paintCache[c] || (paintCache[c] = (envMats.push(new T.MeshStandardMaterial({ color: c, metalness: 0.45, roughness: 0.38 })), envMats[envMats.length - 1]));
    function buildCar(kind, color) {
      const g = new T.Group(), van = kind === "van", L = van ? 5 : 4.4;
      const body = new T.Mesh(van ? GEO.van : GEO.sedan, kind === "police" ? paint(0xf4f5f7) : paint(color)); body.position.y = 0.55 + (van ? 1.0 : 0.62); g.add(body);
      const cab = new T.Mesh(van ? GEO.vanCab : GEO.sedanCab, glassMat); cab.position.set(0, van ? 1.75 : 1.65, van ? 1.7 : -0.2); g.add(cab);
      if (kind === "police") { const hood = new T.Mesh(GEO.sedanCab, paint(0x15181f)); hood.scale.set(1.12, 0.5, 0.9); hood.position.set(0, 1.0, 0); g.add(hood); }
      const front = [];
      [[1.0, 1.45], [-1.0, 1.45], [1.0, -1.45], [-1.0, -1.45]].forEach(([x, z]) => { const w = new T.Mesh(GEO.wheel, wheelMat); w.rotation.z = Math.PI / 2; w.position.set(x * 1.03, 0.5, z * (van ? 1.15 : 1)); g.add(w); if (z > 0) front.push(w); });
      let lights = null;
      if (kind === "police") {
        const bar = new T.Mesh(GEO.bar, paint(0x111111)); bar.position.set(0, 2.24, -0.2); g.add(bar);
        const r = new T.Mesh(GEO.light, copRed), b = new T.Mesh(GEO.light, copBlue); r.position.set(-0.42, 2.36, -0.2); b.position.set(0.42, 2.36, -0.2); g.add(r, b); lights = { r, b };
      }
      if (kind === "taxi") { const sg = new T.Mesh(GEO.sign, taxiSign); sg.position.set(0, 2.3, -0.2); g.add(sg); }
      addCarLights(g, 1.1, L / 2, 1.0, false);
      shadowify(g, true, false);
      return { g, L, lights, front };
    }
    const CAR_NAMES = { sedan: ["Sedan", "Coupe", "Hatchback", "Compact"], van: ["Box Van", "Minivan"], taxi: ["Taxi"], police: ["Police Cruiser"] };
    function makeAI(kind, axis, S, s, p) {
      const color = kind === "taxi" ? 0xf2c230 : TCOLS[Math.floor(Math.random() * TCOLS.length)], built = buildCar(kind, color);
      const v = { g: built.g, name: CAR_NAMES[kind][Math.floor(Math.random() * CAR_NAMES[kind].length)], pos: new T.Vector3(), yaw: yawOf(axis, s), speed: 0,
        maxSpeed: kind === "police" ? 46 : kind === "van" ? 30 : 38, accel: kind === "police" ? 24 : 16, turn: 1.8, len: built.L, lights: built.lights, wheelsF: built.front,
        ai: { kind, axis, S, s, p, plan: null, vmax: kind === "police" ? 11 : 8 + Math.random() * 4, stuck: 0, ghost: 0, honk: 0, vy: yawOf(axis, s), mode: "patrol", bump: 0 } };
      aiPlace(v); v.g.rotation.y = v.ai.vy; scene.add(v.g); vehicles.push(v); return v;
    }
    const onLane = (a) => a.kind !== "police" || a.mode === "patrol";
    function aiPlace(v) { const a = v.ai, L = onLane(a) ? laneOf(a.axis, a.S, a.s) : a.S; if (a.axis === "z") v.pos.set(L, 0, a.p); else v.pos.set(a.p, 0, L); v.g.position.copy(v.pos); }
    function freeSpot(minD, maxD) {
      for (let tries = 0; tries < 60; tries++) {
        const axis = Math.random() < 0.5 ? "x" : "z", S = STREETS[Math.floor(Math.random() * STREETS.length)], p = (Math.random() * 2 - 1) * 120;
        if (STREETS.some((C) => Math.abs(C - p) < ST_HALF + 6)) continue;
        const s = Math.random() < 0.5 ? 1 : -1, L = laneOf(axis, S, s), x = axis === "z" ? L : p, z = axis === "z" ? p : L;
        const d = Math.hypot(x - player.pos.x, z - player.pos.z); if (d < minD || d > maxD) continue;
        if (vehicles.some((o) => Math.hypot(o.pos.x - x, o.pos.z - z) < 12)) continue;
        return { axis, S, s, p };
      }
      return null;
    }
    const TRAFFIC_N = isTouch ? 10 : 14;
    function spawnTraffic(minD) {
      const sp = freeSpot(minD, 260); if (!sp) return null;
      const r = Math.random(), kind = r < 0.14 ? "taxi" : r < 0.3 ? "van" : "sedan";
      return makeAI(kind, sp.axis, sp.S, sp.s, sp.p);
    }
    function removeAI(v) { scene.remove(v.g); const i = vehicles.indexOf(v); if (i >= 0) vehicles.splice(i, 1); }

    // what's directly in front of a car: returns the free distance ahead
    function gapAhead(v, range, width) {
      const f = { x: Math.sin(v.ai ? v.ai.vy : v.yaw), z: Math.cos(v.ai ? v.ai.vy : v.yaw) }; let gap = 1e9, byPlayer = false;
      const test = (x, z, r, isPlayer) => {
        const dx = x - v.pos.x, dz = z - v.pos.z, fw = dx * f.x + dz * f.z; if (fw <= 0.5 || fw > range) return;
        const lat = Math.abs(dx * f.z - dz * f.x); if (lat > width + r) return;
        const g = fw - v.len / 2 - r - 0.6; if (g < gap) { gap = g; byPlayer = !!isPlayer; }
      };
      vehicles.forEach((o) => { if (o !== v) test(o.pos.x, o.pos.z, 2.3, o === inCar); });
      if (!inCar && !dead) test(player.pos.x, player.pos.z, 0.8, true);
      npcs.forEach((n) => { if (n.alive) test(n.grp.position.x, n.grp.position.z, 0.7); });
      cops.forEach((c) => { if (!c.dead) test(c.grp.position.x, c.grp.position.z, 0.7); });
      return { gap, byPlayer };
    }
    function crossAhead(a) { let best = null, bd = 1e9; STREETS.forEach((C) => { const d = (C - a.p) * a.s; if (d > -ST_HALF && d < bd) { bd = d; best = C; } }); return best; }
    const beyond = (C, s) => STREETS.some((o) => (o - C) * s > 1);
    function chooseTurn(v, C) {
      const a = v.ai, perp = a.axis === "z" ? "x" : "z", opts = [];
      const laneNow = onLane(a) ? laneOf(a.axis, a.S, a.s) : a.S;
      if (beyond(C, a.s)) opts.push({ turn: 0 });
      [1, -1].forEach((s2) => { if (beyond(laneNow, s2) || STREETS.some((o) => (o - a.S) * s2 > 1)) opts.push({ turn: s2, perp }); });
      if (a.kind === "police" && a.mode !== "patrol") {        // pursuit: take the road that heads toward the target
        const tx = a.tx - (a.axis === "z" ? a.S : C), tz = a.tz - (a.axis === "z" ? C : a.S);
        let best = opts[0], bs = -1e9;
        opts.forEach((o) => { const dir = o.turn === 0 ? (a.axis === "z" ? [0, a.s] : [a.s, 0]) : (perp === "z" ? [0, o.turn] : [o.turn, 0]); const sc = dir[0] * tx + dir[1] * tz; if (sc > bs) { bs = sc; best = o; } });
        return best;
      }
      const straight = opts.find((o) => o.turn === 0);
      if (straight && Math.random() < 0.55) return straight;
      const turns = opts.filter((o) => o.turn !== 0); return turns.length ? turns[Math.floor(Math.random() * turns.length)] : straight;
    }
    function stepLane(v, dt, ignoreLights) {
      const a = v.ai;
      // plan the next intersection
      const C = crossAhead(a);
      if (C != null && (!a.plan || a.plan.C !== C) && (C - a.p) * a.s < 24) {
        const o = chooseTurn(v, C);
        a.plan = { C, turn: o ? o.turn : 0 };
        if (a.plan.turn) { const newAxis = a.axis === "z" ? "x" : "z"; a.plan.newAxis = newAxis; a.plan.pTurn = onLane(a) ? laneOf(newAxis, C, a.plan.turn) : C; }
      }
      // speed: follow traffic, stop at red lights
      let target = a.vmax;
      const ga = a.ghost > 0 ? { gap: 1e9, byPlayer: false } : gapAhead(v, 18, onLane(a) ? 1.25 : 0.5);
      target = Math.min(target, Math.max(0, ga.gap) * 1.4);
      if (!ignoreLights && C != null) {
        const X = a.axis === "z" ? a.S : C, Z = a.axis === "z" ? C : a.S, dStop = (C - a.p) * a.s - (ST_HALF + 3);
        if (dStop > -0.4) { const st = signal(X, Z, a.axis); if (st === "r" || (st === "y" && dStop > 4)) target = Math.min(target, Math.max(0, dStop) * 1.2); }
      }
      if (a.bump > 0) { a.bump -= dt; target = 0; }
      v.speed += clamp(target - v.speed, -16 * dt, 6 * dt); if (v.speed < 0.02) v.speed = 0;
      // stuck behind something that isn't moving (not a red light): honk, then squeeze past
      if (v.speed < 1.2 && ga.gap < 3) {
        a.stuck += dt;
        if (ga.byPlayer && a.stuck > 1.2 && simT - a.honk > 4 && v.pos.distanceTo(player.pos) < 40) { a.honk = simT; tone([330, 0, 330], 0.12, 0.04); }
        if (!ga.byPlayer && a.stuck > 5) { a.ghost = 1.4; a.stuck = 0; }
      } else a.stuck = 0;
      if (a.ghost > 0) a.ghost -= dt;
      // move along the lane, turning where the lanes meet (no sideways jump)
      a.p += a.s * v.speed * dt;
      if (a.plan && a.plan.turn && (a.plan.pTurn - a.p) * a.s <= 0) {
        const over = (a.p - a.plan.pTurn) * a.s, laneNow = onLane(a) ? laneOf(a.axis, a.S, a.s) : a.S;
        a.axis = a.plan.newAxis; a.S = a.plan.C; a.s = a.plan.turn; a.p = laneNow + a.s * over; a.plan = null;
      } else if (a.plan && !a.plan.turn && (a.p - a.plan.C) * a.s > ST_HALF + 2) a.plan = null;
      if (Math.abs(a.p) > ROAD_END) { a.s = -a.s; a.p = clamp(a.p, -ROAD_END, ROAD_END); a.plan = null; }   // dead end: U-turn
      v.yaw = yawOf(a.axis, a.s);
      a.vy = lerpAngle(a.vy, v.yaw, clamp(dt * 7, 0, 1));
      aiPlace(v); v.g.rotation.y = a.vy;
    }
    function updateTraffic(dt) {
      simT += dt; paintSignals();
      let n = 0;
      for (let i = vehicles.length - 1; i >= 0; i--) { const v = vehicles[i]; if (!v.ai || v.ai.kind === "police") continue; n++; stepLane(v, dt, false); }
      if (n < TRAFFIC_N && !noAI && Math.random() < 0.05) spawnTraffic(55);
    }

    // ======== wanted system: police that see you, chase you on the roads, search, and arrest ========
    const heat = { last: new T.Vector3(), seen: false, unseenT: 0, outT: 0, chk: 0 };
    const zoneR = () => 22 + wanted * 12;
    function segClear(ax, az, bx, bz) {
      for (const b of buildings) {
        let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az, hw = b.hw - 1.6, hd = b.hd - 1.6;
        const slab = (p, d, lo, hi) => { if (Math.abs(d) < 1e-6) return p >= lo && p <= hi; let u = (lo - p) / d, w = (hi - p) / d; if (u > w) { const t = u; u = w; w = t; } t0 = Math.max(t0, u); t1 = Math.min(t1, w); return t0 <= t1; };
        if (slab(ax, dx, b.x - hw, b.x + hw) && slab(az, dz, b.z - hd, b.z + hd)) return false;
      }
      return true;
    }
    function policeSees(pt) {
      const R = 46 + wanted * 10;
      if (smokeClouds.length && inSmoke(pt)) return false;
      const look = (x, z) => Math.hypot(x - pt.x, z - pt.z) < R && segClear(x, z, pt.x, pt.z) && !(smokeClouds.length && smokeBlocks(x, z, pt.x, pt.z));
      return vehicles.some((v) => v.ai && v.ai.kind === "police" && look(v.pos.x, v.pos.z)) || cops.some((c) => !c.dead && look(c.grp.position.x, c.grp.position.z));
    }
    // a crime: police nearby see it; otherwise a bystander may call it in
    function crime(stars, why) {
      if (dead) return;
      if (wanted > 0 || policeSees(player.pos)) { addWanted(stars); return; }
      const witness = npcs.some((n) => n.alive && n.grp.position.distanceTo(player.pos) < 30);
      if (witness && Math.random() < 0.6) setTimeout(() => { if (!dead && !torn) { addWanted(stars); toast("phone", "Someone called the police", why || "A witness reported you."); } }, 2500);
    }
    function loseCops() {
      wanted = 0; updateStars(); heat.seen = false; starsEl.classList.remove("search");
      actionEl.textContent = "LOST THE POLICE"; setTimeout(() => { if (actionEl.textContent === "LOST THE POLICE") actionEl.textContent = ""; }, 1800);
    }
    function updateHeat(dt) {
      if (wanted === 0) { starsEl.classList.remove("search"); return; }
      heat.chk -= dt; if (heat.chk <= 0) { heat.chk = 0.2; heat.seen = policeSees(player.pos); }
      if (heat.seen) { heat.last.copy(player.pos); heat.unseenT = 0; heat.outT = 0; }
      else {
        heat.unseenT += dt;
        if (player.pos.distanceTo(heat.last) > zoneR()) heat.outT += dt; else heat.outT = Math.max(0, heat.outT - dt * 0.5);
        if (heat.outT > 3 + wanted * 1.5 || heat.unseenT > 30 + wanted * 6) loseCops();
      }
      starsEl.classList.toggle("search", !heat.seen);
    }
    // police cars
    const POLICE_FOR = [1, 1, 2, 2, 3, 4];             // 1 patrol car is always around to witness crimes
    let polSpawnT = 0;
    const policeCars = () => vehicles.filter((v) => v.ai && v.ai.kind === "police");
    function snapToStreet(v) {                          // back onto the road grid from free driving
      const a = v.ai; let best = null;
      STREETS.forEach((S) => {
        const dz = Math.abs(v.pos.x - S); if (!best || dz < best.d) best = { d: dz, axis: "z", S, p: v.pos.z };
        const dx = Math.abs(v.pos.z - S); if (dx < best.d) best = { d: dx, axis: "x", S, p: v.pos.x };
      });
      a.axis = best.axis; a.S = best.S; a.p = clamp(best.p, -ROAD_END, ROAD_END); a.plan = null;
      const fwd = a.axis === "z" ? Math.cos(v.yaw) : Math.sin(v.yaw); a.s = fwd >= 0 ? 1 : -1;
    }
    function updatePolice(dt) {
      const cars = policeCars(), want = POLICE_FOR[wanted] || 4;
      polSpawnT -= dt;
      if (cars.length < want && polSpawnT <= 0 && !noAI) { polSpawnT = wanted ? 1.5 : 8; const sp = freeSpot(wanted ? 70 : 60, wanted ? 140 : 220); if (sp) makeAI("police", sp.axis, sp.S, sp.s, sp.p); }
      if (cars.length > want) { const far = cars.filter((v) => v !== inCar && v.pos.distanceTo(player.pos) > 70); if (far.length) removeAI(far[0]); }
      const target = heat.seen || !wanted ? player.pos : heat.last;
      const flash = Math.floor(simT * 6) % 2 === 0;
      cars.forEach((v) => {
        const a = v.ai, chase = wanted > 0;
        if (v.lights) { v.lights.r.visible = chase ? flash : false; v.lights.b.visible = chase ? !flash : false; }
        if (!chase) { if (a.mode !== "patrol") { a.mode = "patrol"; snapToStreet(v); a.vmax = 10; } stepLane(v, dt, false); return; }
        a.tx = target.x; a.tz = target.z;
        const dist = Math.hypot(target.x - v.pos.x, target.z - v.pos.z);
        // drive straight at you only when the path is wide enough for the car (else stay on the roads)
        const ox = Math.cos(Math.atan2(target.x - v.pos.x, target.z - v.pos.z)) * 1.3, oz = -Math.sin(Math.atan2(target.x - v.pos.x, target.z - v.pos.z)) * 1.3;
        const direct = dist < 34 && simT > (a.noDirect || 0) && segClear(v.pos.x + ox, v.pos.z + oz, target.x + ox, target.z + oz) && segClear(v.pos.x - ox, v.pos.z - oz, target.x - ox, target.z - oz);
        // officers get out when you're on foot and close
        if (!inCar && dist < 18 && Math.abs(v.speed) < 3 && (!a.deployT || simT - a.deployT > 10) && cops.filter((c) => !c.dead).length < wanted * 2 + 1) {
          a.deployT = simT;
          [1, -1].forEach((sd) => { const cx = v.pos.x + Math.cos(v.yaw) * 2.6 * sd, cz = v.pos.z - Math.sin(v.yaw) * 2.6 * sd; spawnCop(nearestBlocked(cx, cz) ? v.pos.x : cx, nearestBlocked(cx, cz) ? v.pos.z : cz); });
        }
        if (direct) {
          if (a.mode !== "direct") a.mode = "direct";
          const want = Math.atan2(target.x - v.pos.x, target.z - v.pos.z);
          v.yaw = lerpAngle(v.yaw, want, clamp(dt * 2.6, 0, 1)); a.vy = v.yaw;
          const close = inCar ? 4.5 : 8;
          const tgtSpd = dist > close ? Math.min(24, dist * 1.6) : 0;
          v.speed += clamp(tgtSpd - v.speed, -26 * dt, 14 * dt);
          const nx = v.pos.x + Math.sin(v.yaw) * v.speed * dt, nz = v.pos.z + Math.cos(v.yaw) * v.speed * dt;
          if (nearestBlocked(nx, nz)) { v.speed *= -0.3; a.blockT = (a.blockT || 0) + dt; if (a.blockT > 0.8) { a.blockT = 0; a.noDirect = simT + 3; } } else { a.blockT = 0; v.pos.x = clamp(nx, -148, 148); v.pos.z = clamp(nz, -148, 148); }
          // ram the player's car
          if (inCar && v.pos.distanceTo(inCar.pos) < 3.6 && Math.abs(v.speed) > 4) { inCar.speed *= 0.55; v.speed *= 0.3; shake = Math.max(shake, 0.35); setHealth(health - 2); }
          v.g.position.copy(v.pos); v.g.rotation.y = v.yaw;
        } else {
          if (a.mode !== "pursuit") { a.mode = "pursuit"; snapToStreet(v); }
          a.vmax = 24; stepLane(v, dt, true);
          // turn around if the target is behind and far along this street
          const along = (a.axis === "z" ? target.z - v.pos.z : target.x - v.pos.x) * a.s, side = Math.abs(a.axis === "z" ? target.x - v.pos.x : target.z - v.pos.z);
          if (along < -30 && side < 20 && v.speed < 30) { a.s = -a.s; a.plan = null; }
        }
      });
    }
    // busted: police hold you down on foot, or box your car in
    let bustT = 0;
    function updateBust(dt) {
      if (dead || wanted === 0 || inPlane) { bustT = 0; return; }
      const near = inCar
        ? Math.abs(inCar.speed) < 2 && policeCars().some((v) => v !== inCar && v.pos.distanceTo(inCar.pos) < 6.5)
        : !player.moving && cops.some((c) => !c.dead && c.grp.position.distanceTo(player.pos) < 2.8);
      bustT = near ? bustT + dt : Math.max(0, bustT - dt * 2);
      actionEl.textContent = near && bustT > 0.4 ? "GETTING ARRESTED…" : actionEl.textContent === "GETTING ARRESTED…" ? "" : actionEl.textContent;
      if (bustT > (inCar ? 2.6 : 1.8)) busted();
    }
    function busted() {
      dead = true; bustT = 0; actionEl.textContent = "";
      const fine = Math.min(ps.cash, Math.max(100, Math.round(ps.cash * 0.1)));
      setCash(ps.cash - fine, "Police fine"); inv.grenade = 0; inv.smoke = 0; updateWeaponHUD();
      deathScreen("busted", "Fine: " + money(fine) + " · grenades taken");
    }
    // radar (top-left): turns with the camera; shows roads, police, the search zone and pickups
    const radar = host.querySelector("#gta-radar"), rg = radar.getContext("2d");
    let radarTick = 0;
    function drawRadar() {
      if (radarTick++ % 2) return;
      const W = radar.width, R = W / 2, sc = 0.62, fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -fz, rz = fx;
      rg.setTransform(1, 0, 0, 1, 0, 0); rg.clearRect(0, 0, W, W);
      rg.save(); rg.beginPath(); rg.arc(R, R, R - 2, 0, 7); rg.clip();
      rg.fillStyle = "#1f2731"; rg.fillRect(0, 0, W, W);
      rg.setTransform(rx * sc, -fx * sc, rz * sc, -fz * sc, R, R);
      rg.translate(-player.pos.x, -player.pos.z);
      rg.strokeStyle = "#4b5665"; rg.lineWidth = ST_HALF * 2;
      STREETS.forEach((S) => { rg.beginPath(); rg.moveTo(S, -150); rg.lineTo(S, 150); rg.moveTo(-150, S); rg.lineTo(150, S); rg.stroke(); });
      rg.fillStyle = "#4b5665"; rg.fillRect(-22, -22, 44, 44);
      apMap.flat.forEach((f, i) => { if (!i) return; rg.fillStyle = "#4b5665"; rg.fillRect(f.x0, f.z0, f.x1 - f.x0, f.z1 - f.z0); });
      apMap.blds.forEach((b) => { rg.fillStyle = "#6b7685"; rg.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d); });
      if (wanted > 0 && !heat.seen) { rg.fillStyle = Math.floor(simT * 3) % 2 ? "rgba(239,68,68,.28)" : "rgba(59,130,246,.28)"; rg.beginPath(); rg.arc(heat.last.x, heat.last.z, zoneR(), 0, 7); rg.fill(); }
      pickups.forEach((pu) => { if (pu.got) return; rg.fillStyle = puCss(pu.key); rg.beginPath(); rg.arc(pu.spot.x, pu.spot.z, 3.2, 0, 7); rg.fill(); });
      if (!mis) MISSIONS.forEach((m) => { if (!misOpen(m)) return; rg.fillStyle = CONTACT[m.who].css; rg.strokeStyle = "#fff"; rg.lineWidth = 1.5; rg.beginPath(); rg.arc(m.at[0], m.at[1], 4.6, 0, 7); rg.fill(); rg.stroke(); });
      thugs.forEach((t) => { if (!t.alive) return; rg.fillStyle = "#ef4444"; rg.beginPath(); rg.arc(t.grp.position.x, t.grp.position.z, 2.2, 0, 7); rg.fill(); });
      vehicles.forEach((v) => { if (v === inCar) return; const pol = v.ai && v.ai.kind === "police"; rg.fillStyle = pol ? (wanted && Math.floor(simT * 6) % 2 ? "#ef4444" : "#3b82f6") : "rgba(220,226,235,.55)"; const r = pol ? 3 : 1.8; rg.fillRect(v.pos.x - r, v.pos.z - r, r * 2, r * 2); });
      cops.forEach((c) => { if (c.dead) return; rg.fillStyle = "#60a5fa"; rg.beginPath(); rg.arc(c.grp.position.x, c.grp.position.z, 1.8, 0, 7); rg.fill(); });
      if (route.length > 1) { rg.strokeStyle = "#d946ef"; rg.lineWidth = 4; rg.lineJoin = "round"; rg.lineCap = "round"; rg.beginPath(); route.forEach((q, i) => (i ? rg.lineTo(q[0], q[1]) : rg.moveTo(q[0], q[1]))); rg.stroke(); }
      rg.restore();
      if (wp) {                                   // waypoint pin, held at the rim when it's off the radar
        const dx = wp.x - player.pos.x, dz = wp.z - player.pos.z; let sx = sc * (rx * dx + rz * dz), sy = -sc * (fx * dx + fz * dz);
        const m = Math.hypot(sx, sy), lim = R - 9; if (m > lim) { sx *= lim / m; sy *= lim / m; }
        rg.fillStyle = "#d946ef"; rg.strokeStyle = "#fff"; rg.lineWidth = 2; rg.beginPath(); rg.arc(R + sx, R + sy, 5.5, 0, 7); rg.fill(); rg.stroke();
      }
      // player arrow (points where the player faces, relative to the camera)
      const py = player.yaw, ax = Math.sin(py) * rx + Math.cos(py) * rz, ay = -(Math.sin(py) * fx + Math.cos(py) * fz), ang = Math.atan2(ax, -ay);
      rg.setTransform(1, 0, 0, 1, R, R); rg.rotate(ang);
      rg.fillStyle = "#fff"; rg.strokeStyle = "rgba(0,0,0,.6)"; rg.lineWidth = 1.5; rg.beginPath(); rg.moveTo(0, -7); rg.lineTo(-5, 5); rg.lineTo(0, 2.5); rg.lineTo(5, 5); rg.closePath(); rg.fill(); rg.stroke();
      rg.setTransform(1, 0, 0, 1, 0, 0);
    }
    // ==================== city map, waypoints and GPS ====================
    // Full-screen map drawn from the game's own streets and buildings (opens with M, a tap on the radar, or the
    // phone's Maps app). Tap to drop a waypoint; a GPS route along the streets shows here and on the radar.
    const mapEl = host.querySelector("#gta-map"), mapCv = host.querySelector("#gta-map-cv"), mapG = mapCv.getContext("2d");
    const wpdEl = host.querySelector("#gta-wpd"), mapInfo = host.querySelector("#gta-map-info");
    const mapRects = [];                       // building footprints {x, z, w, d}, filled when the models load
    let mapOpen = false, mapView = { x: 0, z: 0, k: 2 }, wp = null, route = [], routeT = 0;
    const FUN_PINS = [["\u{1F3E0}", "Safe house", -44, 44], ["\u{1F4DA}", "Library", -132, -88], ["\u{1F3E6}", "Bank", -88, 88], ["\u{1F3A1}", "Ferris wheel", 88, -88], ["\u{1F333}", "Harbor Park", 44, -44],
      ["\u{1F687}", "Metro", 88, 128], ["\u{1F687}", "Metro", -88, -128], ["\u26FD", "Gas & body shop", -132, 132], ["\u26F3", "Mini golf", 132, -132], ["\u{1F3C8}", "Stadium", 132, 88],
      ["\u{1F6E9}\uFE0F", "Air Guard base", 360, 104], ["\u{1F3D6}\uFE0F", "Harbor Beach", -60, 166], ["\u{1F3A3}", "Fishing pier", 30, 228], ["\u{1F6A4}", "Jet skis", -24, 168], ["\u{1F3C1}", "Street race (drive in)", 22, 34], ["\u{1F3C0}", "Beach court", 125, 164], ["\u{1FAA9}", "PULSE club", -120, 163], ["\u{1F3B3}", "STRIKE BAY bowling", 75, 161]];
    const SHOP_PINS = [{ n: "Gun Store", key: "revolver", col: "#ffd23f" }, { n: "Army Surplus", key: "grenade", col: "#66ff88" }, { n: "Ranger rifle", key: "rifle", col: "#ff8a3d" }];
    // GPS: Dijkstra over the street grid's intersections, entering and leaving at the nearest street point
    function streetPoint(x, z) {
      const lo = STREETS[0], hi = STREETS[STREETS.length - 1]; let best = null, bd = 1e9;
      STREETS.forEach((S) => {
        const a = [S, clamp(z, lo, hi), "x", S], b = [clamp(x, lo, hi), S, "z", S];
        [a, b].forEach((c) => { const d = Math.hypot(c[0] - x, c[1] - z); if (d < bd) { bd = d; best = c; } });
      });
      return { x: best[0], z: best[1], axis: best[2], S: best[3] };
    }
    function neighbours(sp) {                   // the two intersections either side of a street point
      const t = sp.axis === "x" ? sp.z : sp.x, out = [];
      let below = null, above = null;
      STREETS.forEach((C) => { if (C <= t + 0.01 && (below === null || C > below)) below = C; if (C >= t - 0.01 && (above === null || C < above)) above = C; });
      [below, above].forEach((C) => { if (C === null) return; out.push(sp.axis === "x" ? [sp.S, C] : [C, sp.S]); });
      return out;
    }
    function planRoute(fx, fz, tx, tz) {
      const inA = (x, z) => inAirport(x, z) && x > 152, G1 = [110, AP.rdZ], G2 = [226, AP.rdZ];
      if (inA(fx, fz) && inA(tx, tz)) return [[fx, fz], [tx, tz]];
      if (inA(tx, tz)) return planRoute(fx, fz, G1[0], G1[1]).concat([G2, [tx, tz]]);
      if (inA(fx, fz)) return [[fx, fz], G2].concat(planRoute(G1[0], G1[1], tx, tz));
      const a = streetPoint(fx, fz), b = streetPoint(tx, tz);
      if (Math.hypot(tx - fx, tz - fz) < 16) return [[fx, fz], [tx, tz]];
      const key = (p) => Math.round(p[0]) + "," + Math.round(p[1]);
      const nodes = {}, add = (p) => (nodes[key(p)] = nodes[key(p)] || { p, e: [] });
      const link = (p, q) => { const A = add(p), B = add(q); if (A === B) return; const d = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); A.e.push([B, d]); B.e.push([A, d]); };
      STREETS.forEach((X, i) => STREETS.forEach((Z, j) => { if (i + 1 < STREETS.length) { link([X, Z], [STREETS[i + 1], Z]); link([Z, X], [Z, STREETS[i + 1]]); } }));
      const A = [a.x, a.z], B = [b.x, b.z];
      neighbours(a).forEach((n) => link(A, n)); neighbours(b).forEach((n) => link(B, n));
      if (a.axis === b.axis && a.S === b.S) link(A, B);           // same street: straight there
      const start = add(A), goal = add(B), dist = new Map([[start, 0]]), prev = new Map(), open = [start];
      while (open.length) {
        open.sort((m, n) => dist.get(m) - dist.get(n)); const u = open.shift(); if (u === goal) break;
        u.e.forEach(([v, d]) => { const nd = dist.get(u) + d; if (nd < (dist.has(v) ? dist.get(v) : 1e9)) { dist.set(v, nd); prev.set(v, u); if (!open.includes(v)) open.push(v); } });
      }
      const path = []; for (let u = goal; u; u = prev.get(u)) path.unshift(u.p);
      return [[fx, fz]].concat(path, [[tx, tz]]);
    }
    const routeLen = () => { let L = 0; for (let i = 1; i < route.length; i++) L += Math.hypot(route[i][0] - route[i - 1][0], route[i][1] - route[i - 1][1]); return L; };
    function setWaypoint(x, z, label, quiet) {
      if (x == null) { const had = wp && wp.onArrive && courier; wp = null; route = []; wpdEl.hidden = true; if (had) endCourier(false, "Route cancelled, so the package went back. No pay."); if (mapOpen) drawBigMap(); return; }
      const sp = inAirport(x, z) && x > 152 ? openSpot(x, z) : openSpot(clamp(x, -146, 146), clamp(z, -146, 146));
      wp = { x: sp[0], z: sp[1], label: label || "Waypoint" }; route = planRoute(player.pos.x, player.pos.z, wp.x, wp.z); routeT = 0;
      if (!quiet) tone([700, 1050], 0.07, 0.04);
      updateWaypoint(0); if (mapOpen) drawBigMap();
    }
    function updateWaypoint(dt) {
      if (!wp) return;
      routeT += dt; if (routeT > 0.6) { routeT = 0; route = planRoute(player.pos.x, player.pos.z, wp.x, wp.z); }
      const d = Math.hypot(wp.x - player.pos.x, wp.z - player.pos.z);
      if (d < 9) { const lbl = wp.label; const cb = wp.onArrive; wp.onArrive = null; setWaypoint(null); chime(); actionEl.textContent = "ARRIVED"; setTimeout(() => { if (actionEl.textContent === "ARRIVED") actionEl.textContent = ""; }, 1400); if (cb) cb(lbl); return; }
      const ft = Math.round(routeLen() * 3.28);
      wpdEl.hidden = false; wpdEl.innerHTML = `<i></i><span>${escP(wp.label)}</span><b>${ft >= 1000 ? (ft / 5280).toFixed(2) + " mi" : ft + " ft"}</b>${wp.timer != null ? `<em class="${wp.timer < 10 ? "low" : ""}">${Math.max(0, Math.ceil(wp.timer))}s</em>` : ""}`;
    }
    // the district you're in (shown in the HUD instead of a fixed city name)
    let locT = 0; const locEl = host.querySelector("#gta-loc");
    function updateLocation(dt) {
      locT += dt; if (locT < 0.5) return; locT = 0;
      let best = null, bd = 1e9; places().forEach((p) => { const d = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); if (d < bd) { bd = d; best = p; } });
      if (best && locEl.textContent !== best.name) locEl.textContent = best.name;
    }
    // drawing
    function mapToScreen(x, z) { const W = mapCv.width / mapDpr, H = mapCv.height / mapDpr; return [(x - mapView.x) * mapView.k + W / 2, (z - mapView.z) * mapView.k + H / 2]; }
    function screenToMap(sx, sy) { const W = mapCv.width / mapDpr, H = mapCv.height / mapDpr; return [(sx - W / 2) / mapView.k + mapView.x, (sy - H / 2) / mapView.k + mapView.z]; }
    let mapDpr = 1;
    function sizeMap() {
      mapDpr = Math.min(2, window.devicePixelRatio || 1);
      const r = mapEl.getBoundingClientRect(), w = Math.max(1, Math.round(r.width * mapDpr)), h = Math.max(1, Math.round(r.height * mapDpr));
      if (mapCv.width !== w || mapCv.height !== h) { mapCv.width = w; mapCv.height = h; }
    }
    function pin(g, x, y, col, txt) {
      g.fillStyle = col; g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 9, y - 11, x - 9, y - 22, x, y - 22); g.bezierCurveTo(x + 9, y - 22, x + 9, y - 11, x, y); g.fill(); g.stroke();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(x, y - 15, 3.2, 0, 7); g.fill();
      if (txt) { g.font = "700 12px system-ui"; g.textAlign = "center"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.7)"; g.strokeText(txt, x, y - 27); g.fillStyle = "#fff"; g.fillText(txt, x, y - 27); }
    }
    function drawBigMap() {
      if (!mapOpen) return; sizeMap();
      const g = mapG, W = mapCv.width / mapDpr, H = mapCv.height / mapDpr, k = mapView.k;
      g.setTransform(mapDpr, 0, 0, mapDpr, 0, 0);
      g.fillStyle = "#13263a"; g.fillRect(0, 0, W, H);                         // outside the city
      g.save(); g.translate(W / 2, H / 2); g.scale(k, k); g.translate(-mapView.x, -mapView.z);
      g.fillStyle = "#1c2a36"; g.fillRect(-250, -250, 500, 500);              // outskirts
      g.fillStyle = "#1d5f8f"; g.fillRect(-700, BEACH.sea, 1400, 600);         // ocean
      g.fillStyle = "#2a3542"; g.fillRect(-150, -150, 300, 300);              // city ground
      g.fillStyle = "#cbb27a"; g.fillRect(-150, 150, 300, BEACH.sea - 150);   // beach
      g.fillStyle = "#8b5e34"; g.fillRect(BEACH.pierX - 2.6, 156, 5.2, BEACH.pierEnd - 156);   // pier
      g.strokeStyle = "#465364"; g.lineWidth = ST_HALF * 2; g.lineCap = "butt";
      STREETS.forEach((S) => { g.beginPath(); g.moveTo(S, -150); g.lineTo(S, 150); g.moveTo(-150, S); g.lineTo(150, S); g.stroke(); });
      g.fillStyle = "#465364"; g.fillRect(-22, -22, 44, 44);                  // spawn plaza
      if (k > 2.2) { g.strokeStyle = "rgba(244,213,74,.55)"; g.lineWidth = 0.5; g.setLineDash([3, 4]); STREETS.forEach((S) => { g.beginPath(); g.moveTo(S, -150); g.lineTo(S, 150); g.moveTo(-150, S); g.lineTo(150, S); g.stroke(); }); g.setLineDash([]); }
      apMap.flat.forEach((f) => { g.fillStyle = f.col; g.fillRect(f.x0, f.z0, f.x1 - f.x0, f.z1 - f.z0); });
      if (k > 1.6) { g.fillStyle = "rgba(255,255,255,.7)"; for (let x = AP.rwX0 + 12; x < AP.rwX1 - 12; x += 14) g.fillRect(x, AP.rwZ - 0.4, 7, 0.8); }
      apMap.blds.forEach((b) => { g.fillStyle = b.col; g.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d); });
      bldPlan.forEach((p) => { g.fillStyle = "#56616e"; g.fillRect(p.cx - p.hw - 3, p.cz - p.hd - 3, p.hw * 2 + 6, p.hd * 2 + 6); });
      if (mapRects.length) mapRects.forEach((r) => { g.fillStyle = r.far ? "#2c3946" : "#8794a4"; g.fillRect(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d); });
      else bldPlan.forEach((p) => { g.fillStyle = "#8794a4"; g.fillRect(p.cx - p.hw, p.cz - p.hd, p.hw * 2, p.hd * 2); });
      bldPlan.forEach((p) => { if (p.shop) { g.fillStyle = "#" + p.shop.col.toString(16).padStart(6, "0"); g.fillRect(p.cx - p.hw, p.cz - p.hd, p.hw * 2, p.hd * 2); } });
      const blink = Math.floor(nowMs() / 300) % 2;
      if (wanted > 0 && !heat.seen) { g.fillStyle = blink ? "rgba(239,68,68,.25)" : "rgba(59,130,246,.25)"; g.beginPath(); g.arc(heat.last.x, heat.last.z, zoneR(), 0, 7); g.fill(); }
      if (route.length > 1) {
        g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = Math.max(3.4, 7 / k); g.lineJoin = "round"; g.lineCap = "round";
        g.beginPath(); route.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.stroke();
        g.strokeStyle = "#d946ef"; g.lineWidth = Math.max(2.2, 4.5 / k); g.stroke();
      }
      g.restore();
      const S = (x, z) => mapToScreen(x, z);
      // district names
      g.textAlign = "center"; g.font = "800 13px system-ui"; g.lineJoin = "round";
      places().forEach((pl) => { const [x, y] = S(pl.x, pl.z); g.lineWidth = 4; g.strokeStyle = "rgba(10,16,24,.8)"; g.strokeText(pl.name.toUpperCase(), x, y + 4); g.fillStyle = "rgba(226,232,240,.9)"; g.fillText(pl.name.toUpperCase(), x, y + 4); });
      // shops
      if (!mis) MISSIONS.forEach((m) => { if (!misOpen(m)) return; const [x, y] = S(m.at[0], m.at[1]); pin(g, x, y, CONTACT[m.who].css, m.who[0] + " · " + m.name); });
      FUN_PINS.forEach(([ic, n, x0, z0]) => { const [x, y] = S(x0, z0); g.font = "15px system-ui"; g.textAlign = "center"; g.fillText(ic, x, y + 5); if (k > 1.3) { g.font = "700 10px system-ui"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(n, x, y + 18); g.fillStyle = "#f8fafc"; g.fillText(n, x, y + 18); } });
      SHOP_PINS.forEach((sp) => { const at = pickupSpots[sp.key]; if (!at) return; const [x, y] = S(at.x, at.z); g.font = "700 11px system-ui"; g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.75)"; g.strokeText(sp.n, x, y - 10); g.fillStyle = sp.col; g.fillText(sp.n, x, y - 10); });
      pickups.forEach((pu) => { if (pu.got) return; const [x, y] = S(pu.spot.x, pu.spot.z); g.fillStyle = puCss(pu.key); g.strokeStyle = "#000"; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke(); });
      vehicles.forEach((v) => { if (v === inCar) return; const [x, y] = S(v.pos.x, v.pos.z), pol = v.ai && v.ai.kind === "police"; g.fillStyle = pol ? (blink ? "#3b82f6" : "#ef4444") : v.owned ? "#22c55e" : "#e2e8f0"; const r = pol ? 5 : 3.5; g.fillRect(x - r, y - r, r * 2, r * 2); });
      cops.forEach((c) => { if (c.dead) return; const [x, y] = S(c.grp.position.x, c.grp.position.z); g.fillStyle = blink ? "#3b82f6" : "#ef4444"; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); });
      planes.forEach((pl) => { if (pl === inPlane || pl.wreck) return; const [x, y] = S(pl.pos.x, pl.pos.z); g.font = "16px system-ui"; g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText("\u2708\uFE0F", x, y + 6); });
      if (wp) { const [x, y] = S(wp.x, wp.z); pin(g, x, y, "#d946ef", wp.label); }
      // you
      const [px, py] = S(player.pos.x, player.pos.z), yaw = inCar ? inCar.yaw : player.yaw;
      g.save(); g.translate(px, py); g.rotate(Math.PI - yaw);
      g.fillStyle = "rgba(56,189,248,.22)"; g.beginPath(); g.arc(0, 0, 16, 0, 7); g.fill();
      g.fillStyle = "#38bdf8"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -11); g.lineTo(-7.5, 8); g.lineTo(0, 4); g.lineTo(7.5, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
      mapInfo.textContent = wp ? wp.label + " · " + Math.round(routeLen() * 3.28).toLocaleString("en-US") + " ft" : "";
    }
    function paintMapPlaces() {
      const el = host.querySelector("#gta-map-places");
      el.innerHTML = (wp ? `<button data-mpl="clear" class="clr">✕ Clear route</button>` : "") + places().map((p, i) => `<button data-mpl="${i}">${escP(p.name)}</button>`).join("") + SHOP_PINS.map((sp) => `<button data-mpl="s:${sp.key}">${sp.n}</button>`).join("");
      el.querySelectorAll("[data-mpl]").forEach((b) => b.onclick = (e) => {
        e.stopPropagation(); const v = b.dataset.mpl;
        if (v === "clear") setWaypoint(null);
        else if (v.startsWith("s:")) { const sp = SHOP_PINS.find((x) => x.key === v.slice(2)), at = pickupSpots[sp.key]; setWaypoint(at.x, at.z, sp.n); }
        else { const p = places()[+v]; setWaypoint(p.x, p.z, p.name); mapView.x = (player.pos.x + p.x) / 2; mapView.z = (player.pos.z + p.z) / 2; }
        paintMapPlaces(); drawBigMap();
      });
    }
    function openMap(on) {
      mapOpen = on === undefined ? !mapOpen : on; mapEl.hidden = !mapOpen; host.classList.toggle("map-open", mapOpen);
      if (mapOpen) {
        if (phoneOpen) togglePhone(false);
        mapView.x = clamp(player.pos.x, -150, 470); mapView.z = clamp(player.pos.z, -150, 150);
        const r = mapEl.getBoundingClientRect(); mapView.k = clamp(Math.min(r.width, r.height) / 330, 1, 6);
        paintMapPlaces(); drawBigMap(); tone([520, 780], 0.05, 0.03);
      } else { last = 0; try { dom.focus({ preventScroll: true }); } catch (_) {} }
    }
    function zoomMap(f, sx, sy) {
      const W = mapCv.width / mapDpr, H = mapCv.height / mapDpr; if (sx == null) { sx = W / 2; sy = H / 2; }
      const [wx, wz] = screenToMap(sx, sy); mapView.k = clamp(mapView.k * f, 0.8, 9);
      mapView.x = wx - (sx - W / 2) / mapView.k; mapView.z = wz - (sy - H / 2) / mapView.k; clampView(); drawBigMap();
    }
    const clampView = () => { mapView.x = clamp(mapView.x, -250, 480); mapView.z = clamp(mapView.z, -250, 250); };
    mapEl.querySelectorAll("[data-mp]").forEach((b) => b.onclick = (e) => {
      e.stopPropagation(); const a = b.dataset.mp;
      if (a === "close") openMap(false); if (a === "in") zoomMap(1.35); if (a === "out") zoomMap(1 / 1.35);
      if (a === "me") { mapView.x = player.pos.x; mapView.z = player.pos.z; drawBigMap(); }
    });
    { // drag / pinch / wheel / tap on the map canvas
      const pts = new Map(); let moved = 0, pinch0 = 0, k0 = 1;
      const local = (e) => { const r = mapCv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      mapCv.addEventListener("pointerdown", (e) => { pts.set(e.pointerId, local(e)); try { mapCv.setPointerCapture(e.pointerId); } catch (_) {} moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); k0 = mapView.k; } e.preventDefault(); });
      mapCv.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return; const p = local(e), o = pts.get(e.pointerId); pts.set(e.pointerId, p);
        if (pts.size === 1) { moved += Math.abs(p[0] - o[0]) + Math.abs(p[1] - o[1]); mapView.x -= (p[0] - o[0]) / mapView.k; mapView.z -= (p[1] - o[1]) / mapView.k; clampView(); drawBigMap(); }
        else if (pts.size === 2) { moved = 99; const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0 > 0) zoomMap((k0 * d / pinch0) / mapView.k, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
      });
      const up = (e) => {
        if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId); pts.delete(e.pointerId);
        if (pts.size === 0 && moved < 8 && e.type === "pointerup") {
          if (wp) { const [x, y] = mapToScreen(wp.x, wp.z); if (Math.hypot(x - p[0], y - 15 - p[1]) < 22) { setWaypoint(null); paintMapPlaces(); return; } }
          const [wx, wz] = screenToMap(p[0], p[1]); if (outOfWorld(wx, wz)) return;
          setWaypoint(wx, wz, "Waypoint"); paintMapPlaces();
        }
        if (pts.size < 2) pinch0 = 0;
      };
      mapCv.addEventListener("pointerup", up); mapCv.addEventListener("pointercancel", up);
      mapCv.addEventListener("wheel", (e) => { const p = local(e); zoomMap(e.deltaY < 0 ? 1.15 : 1 / 1.15, p[0], p[1]); e.preventDefault(); }, { passive: false });
      radar.style.pointerEvents = "auto"; radar.style.cursor = "pointer"; radar.title = "Open map (M)";
      radar.addEventListener("pointerdown", (e) => { e.stopPropagation(); }); radar.addEventListener("click", (e) => { e.stopPropagation(); if (!cine.active) openMap(true); });
    }
    function mapKey(k) {
      if (k === "m" || k === "Escape") return openMap(false);
      const step = 40 / mapView.k;
      if (k === "ArrowLeft" || k === "a") mapView.x -= step; if (k === "ArrowRight" || k === "d") mapView.x += step;
      if (k === "ArrowUp" || k === "w") mapView.z -= step; if (k === "ArrowDown" || k === "s") mapView.z += step;
      if (k === "+" || k === "=") return zoomMap(1.35); if (k === "-") return zoomMap(1 / 1.35);
      if (k === "Backspace" || k === "Delete" || k === "x") { setWaypoint(null); paintMapPlaces(); }
      clampView(); drawBigMap();
    }

    // siren (Web Audio): louder as police get closer
    let siren = null;
    function ensureAudio() { try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (_) {} }
    function updateSiren(dt) {
      if (!actx) return;
      let near = 1e9; if (wanted > 0) policeCars().forEach((v) => { near = Math.min(near, v.pos.distanceTo(player.pos)); });
      const on = pset.sound && near < 120 && !dead;
      if (on && !siren) { try { const o = actx.createOscillator(), g = actx.createGain(); o.type = "triangle"; g.gain.value = 0; o.connect(g).connect(actx.destination); o.start(); siren = { o, g, ph: 0 }; } catch (_) {} }
      if (siren) { siren.ph += dt; siren.o.frequency.setTargetAtTime(880 + 330 * Math.sin(siren.ph * 2.4), actx.currentTime, 0.03); siren.g.gain.setTargetAtTime(on ? 0.05 * clamp(1 - near / 120, 0, 1) : 0, actx.currentTime, 0.15); }
    }
    // running a red light in front of the police
    let lastBox = null;
    function redLightCheck() {
      if (!inCar || Math.abs(inCar.speed) < 6) { lastBox = null; return; }
      const X = STREETS.find((S) => Math.abs(inCar.pos.x - S) < ST_HALF), Z = STREETS.find((S) => Math.abs(inCar.pos.z - S) < ST_HALF);
      if (X == null || Z == null) { lastBox = null; return; }
      const key = X + "," + Z; if (key === lastBox) return; lastBox = key;
      const axis = Math.abs(Math.sin(inCar.yaw)) > Math.abs(Math.cos(inCar.yaw)) ? "x" : "z";
      if (signal(X, Z, axis) === "r" && wanted === 0 && policeSees(inCar.pos)) { addWanted(1); actionEl.textContent = "RAN A RED LIGHT"; setTimeout(() => { if (actionEl.textContent === "RAN A RED LIGHT") actionEl.textContent = ""; }, 1500); }
    }
    // the player's car hitting other cars
    function carCollisions(v, px, pz, loose) {
      for (const o of vehicles) {
        if (o === v) continue; const d = Math.hypot(o.pos.x - v.pos.x, o.pos.z - v.pos.z); if (d > 3.3) continue;
        const spd = v.vx != null ? Math.hypot(v.vx, v.vz) : Math.abs(v.speed);
        if (!loose) { v.pos.x = px; v.pos.z = pz; }
        else { const nx = (v.pos.x - o.pos.x) / (d || 1), nz = (v.pos.z - o.pos.z) / (d || 1); v.pos.x = o.pos.x + nx * 3.31; v.pos.z = o.pos.z + nz * 3.31; }
        if (o.ai) { o.ai.bump = 2.5; o.speed = 0; }
        else if (o.vx != null || !o.ai) { carVel(o); syncExternal(o); o.vx += (v.vx || 0) * 0.55; o.vz += (v.vz || 0) * 0.55; o.speed = o._spd = o.vx * Math.sin(o.yaw) + o.vz * Math.cos(o.yaw); }
        if (v.vx != null) { v.vx *= -0.25; v.vz *= -0.25; } v.speed *= -0.25;
        if (spd > 8) {
          if (v.hp != null) v.hp = Math.max(0, v.hp - (spd - 8) * 1.6); if (!o.ai) { carVel(o); o.hp = Math.max(0, o.hp - (spd - 8) * 1.2); }
          if (v === inCar) {
            crashSound(Math.min(1, spd / 30)); shake = Math.max(shake, Math.min(0.8, spd / 40)); setHealth(health - spd * 0.25);
            if (o.ai && o.ai.kind === "police") crime(1, "You hit a police car."); else if (o.ai && spd > 14) crime(1, "Hit and run.");
          }
        }
        return true;
      }
      return false;
    }
    // ---- start the city moving ----
    for (let i = 0; i < TRAFFIC_N; i++) spawnTraffic(26);
    makeAI("police", "x", STREETS[0], 1, -60);

    // -- boot logo sequence (publisher splash before the game) --
    const BOOT_LOGOS = [                              // add more logos here to extend the sequence
      { ue: true, dur: 1600 },                        // "Powered by Unreal Engine 5" (drawn in SVG/CSS)
      { img: "assets/gta_boot1.png", fit: "cover" },
      { img: "assets/gta_boot2.png", fit: "contain" },
    ];
    function bootSequence(done) {
      const bootEl = host.querySelector("#gta-boot"), imgEl = host.querySelector("#gta-boot-img"), ueEl = host.querySelector("#gta-ue");
      let i = 0, ended = false;
      const timers = [];
      const T2 = (fn, ms) => timers.push(setTimeout(fn, ms));
      function finish() { if (ended) return; ended = true; timers.forEach(clearTimeout); ueEl.classList.remove("vis"); bootEl.classList.remove("on"); T2(() => (bootEl.style.display = "none"), 500); if (done) done(); }
      function next() {
        if (ended) return;
        if (i >= BOOT_LOGOS.length) { finish(); return; }
        const L = BOOT_LOGOS[i]; i++;
        if (L.ue) {
          imgEl.classList.remove("vis");
          requestAnimationFrame(() => requestAnimationFrame(() => { if (!ended) ueEl.classList.add("vis"); }));
          T2(() => { ueEl.classList.remove("vis"); T2(next, 350); }, L.dur - 350);
          return;
        }
        imgEl.classList.remove("vis"); imgEl.style.objectFit = L.fit || "cover"; imgEl.src = L.img + "?v=1";
        requestAnimationFrame(() => requestAnimationFrame(() => imgEl.classList.add("vis")));
        T2(() => { imgEl.classList.remove("vis"); T2(next, 500); }, 2300);
      }
      bootEl.style.display = "flex"; bootEl.classList.add("on");
      bootEl.onpointerdown = finish;
      next();
    }

    // -- cutscenes --
    const nowMs = () => (window.performance && performance.now ? performance.now() : Date.now());
    function startCine(mode, dur) { cine.active = true; cine.t = 0; cine.start = nowMs(); cine.dur = dur; cine.mode = mode; cineEl.classList.add("on"); host.classList.add("in-cine"); }
    function endCine() { if (!cine.active) return; cine.active = false; if (cine.mode === "drink") endDrink(); if (cine.mode === "movie") endMovie(); if (cine.mode === "ferris") endFerris(); if (cine.mode === "metro") endMetro(); if (cine.mode === "sleep") endSleep(); if (cine.mode === "feed") endFeed(); if (cine.mode === "kiss") endKiss(); hush(); cineEl.classList.remove("on"); host.classList.remove("in-cine"); titleEl.textContent = ""; subEl.textContent = "";
      if (cine.mode === "scene") { lineEl.innerHTML = ""; lineEl.classList.remove("on"); sceneCut(false); const sc = cine.scene; cine.scene = null; if (sc && sc.actorObj) scene.remove(sc.actorObj); if (sc && sc.onEnd) sc.onEnd(); if (sc && sc.cb) sc.cb(); } }
    function startIntro() {
      startCine("intro", 6.5); titleEl.textContent = ""; subEl.textContent = "LOS SANTOS";
      setTimeout(() => { if (cine.mode === "intro" && cine.active) { titleEl.textContent = "GRAND THEFT AUTO"; subEl.textContent = ""; } }, 3200);
    }
    // ---- story cutscenes: each plays once (first time you get somewhere or do something), all can be replayed from the phone ----
    const lineEl = host.querySelector("#gta-line");
    const ease = (k) => k * k * (3 - 2 * k), mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const WHO = { Riley: "#f0abfc", Sam: "#67e8f9", Mom: "#f9a8d4", Kira: "#fdba74", Dex: "#86efac", Tower: "#7dd3fc", Security: "#fca5a5", You: "#fde047" };
    // a shot either flies the camera from p0 to p1 looking from l0 to l1 (world or relative to the anchor), or uses cam(k, A)
    const orbit = (r, y, a0, a1, ly) => (k, A) => { const a = A.yaw + a0 + (a1 - a0) * k; return { p: [A.x + Math.sin(a) * r, y, A.z + Math.cos(a) * r], l: [A.x, ly, A.z] }; };
    const SCENES = {
      home: { name: "New place", title: "12 PALM COURT", sub: "HOME", where: "house",
        shots: [
          { d: 4.2, p0: [-30, 40, -46], p1: [-15, 17, -31], l0: [0, 3, 0], l1: [0, 3, -5] },
          { d: 4.2, p0: [-17, 4, -23], p1: [7, 5.5, -21], l0: [-13, 8, -12], l1: [0, 3.2, -7.5] },
          { d: 4.6, cut: true, p0: [7, 10, -3], p1: [-3, 10, 3], l0: [-9, 1.5, -2.6], l1: [6.4, 1, 3] },
          { d: 3.6, cam: (k) => orbit(7.5, 4.6, 2.6, 3.6, 3.2)(k, { x: player.pos.x, z: player.pos.z, yaw: player.yaw }) } ],
        lines: [[0.4, "Mom", "Is that the new place? Palm Court? Fancy!"], [3.6, "You", "It's small, Mom. But it's mine."],
          [6.8, "Mom", "There's a safe in the living room. Keep your money in it, not in your pockets."], [10.6, "You", "And I got a bed."],
          [12.6, "Mom", "Sleep in it! If anything happens to you, that's where you'll wake up."], [15.4, "You", "Love you too, Mom."]] },
      airport: { name: "Airport", title: "HARBOR COUNTY", sub: "AIRPORT", where: "airport",
        shots: [
          { d: 4.6, p0: [205, 60, 92], p1: [335, 44, 96], l0: [300, 0, 62], l1: [405, 0, 62] },
          { d: 4.2, p0: [356, 28, -28], p1: [404, 46, -38], l0: [382, 36, -64], l1: [382, 41, -64] },
          { d: 4.4, p0: [400, 9, 2], p1: [472, 12, 6], l0: [425, 2.5, -24], l1: [455, 2.5, -24] } ],
        lines: [[0.4, "Tower", "Harbor County Tower to anyone on the ground: welcome to the airport."], [4.7, "Tower", "Two Skylarks are fuelled up by the hangars. Walk up to one and press E."],
          [9, "Kira", "Wait, you can FLY now? Take me to the beach first!"]] },
      flight: { name: "First flight", where: "plane",
        shots: [ { d: 4.2, cam: orbit(15, 4.5, 0.6, 2.4, 2) }, { d: 3.6, cam: (k, A) => ({ p: [A.x + Math.sin(A.yaw) * (12 - k * 3), 2.2 + k, A.z + Math.cos(A.yaw) * (12 - k * 3)], l: [A.x, 2.2, A.z] }) } ],
        lines: [[0.3, "Tower", "Skylark, you're cleared for the runway. Full throttle, pull up once you're fast enough."], [4, "You", "How hard can it be?"], [5.9, "Tower", "Please don't land on the terminal."]] },
      cash: { name: "Loose cash", where: "player", title: "LOOSE CASH", sub: "PICKED UP",
        shots: [ { d: 5, cam: orbit(6.5, 3.8, 0.4, 1.9, 2.6) } ],
        lines: [[0.4, "Dex", "Money just lying on the sidewalk? Finders keepers."], [2.8, "Dex", "There's more all over the city. Keep your eyes open."]] },
      rifle: { name: "The rifle case", where: "player", title: "RANGER RIFLE", sub: "ACQUIRED",
        shots: [ { d: 3, cam: orbit(6.5, 4.2, 0, 1.4, 3.2) }, { d: 3, cam: orbit(4.2, 3.6, 2, 2.6, 3.4) } ],
        lines: [[0.5, "Security", "Hey! That case belongs to... you know what? It's yours now."], [3.4, "You", "Thirty rounds. Fully automatic. Nice."]] },
      car: { name: "First ride", where: "car",
        shots: [ { d: 3.4, cam: orbit(10, 3.2, 0.5, 1.7, 1.2) }, { d: 3, cam: orbit(7, 2, 3, 3.5, 1.4) } ],
        lines: [[0.3, "Dex", "Nice wheels. Not yours, but nice."], [3.3, "Dex", "Need a car later? Call me and I'll drop one off."]] },
    };
    const SCENE_ORDER = ["home", "airport", "flight", "cash", "rifle", "car", "sam", "riley"];
    let sceneQ = null;
    function sceneSeen(id) { return !!(pset.scenes && pset.scenes[id]); }
    function queueScene(id) { if (!sceneSeen(id)) sceneQ = id; }
    function sceneCut(on) {   // the house roof/walls cut away during inside shots
      const c = on || home.inside; if (home.roof) home.roof.visible = !c;
      home.wallMats.forEach((m) => { m.transparent = c; m.opacity = c ? 0.16 : 1; m.depthWrite = !c; m.needsUpdate = true; });
    }
    function playScene(id, replay, cb) {
      const sc = SCENES[id]; if (!sc) return false;
      if (!replay && sceneSeen(id)) return false;
      (pset.scenes || (pset.scenes = {}))[id] = 1; saveP();
      if (phoneOpen) togglePhone(false); if (cine.active) endCine(); fireHeld = false;
      if (inCar) { inCar.speed = inCar._spd = 0; inCar.vx = inCar.vz = 0; }
      if (sc.actor && inCar) toggleCar();                                            // talk scenes happen on foot
      if (sc.actor && inPlane && inPlane.onGround && inPlane.speed < 4) exitPlane(true);
      const src = sc.where === "house" ? { x: HOME.x, z: HOME.z, yaw: 0 } : sc.where === "airport" ? { x: 0, z: 0, yaw: 0 }
        : sc.where === "plane" && inPlane ? { x: inPlane.pos.x, z: inPlane.pos.z, yaw: inPlane.yaw } : sc.where === "car" && inCar ? { x: inCar.pos.x, z: inCar.pos.z, yaw: inCar.yaw }
        : { x: player.pos.x, z: player.pos.z, yaw: player.yaw };
      cine.scene = Object.assign({ A: src, id, cb }, sc); cine.lineAt = -1;
      if (sc.actor) spawnActor(cine.scene);
      startCine("scene", sc.shots.reduce((t, x) => t + x.d, 0));
      titleEl.textContent = sc.title || ""; subEl.textContent = sc.sub || ""; lineEl.innerHTML = ""; lineEl.classList.remove("on");
      if (sc.title) setTimeout(() => { if (cine.active && cine.scene && cine.scene.id === id) { titleEl.textContent = ""; subEl.textContent = ""; } }, 2800);
      return true;
    }
    function sceneCamera() {
      const sc = cine.scene; if (!sc) return; const A = sc.A, rel = sc.where === "house";
      let t = cine.t, i = 0; while (i < sc.shots.length - 1 && t > sc.shots[i].d) { t -= sc.shots[i].d; i++; }
      const sh = sc.shots[i], k = ease(clamp(t / sh.d, 0, 1)); let p, l;
      if (sh.cam) { const r = sh.cam(k, A); p = r.p; l = r.l; }
      else { p = mix3(sh.p0, sh.p1, k); l = mix3(sh.l0, sh.l1, k); if (rel) { p = [p[0] + A.x, p[1], p[2] + A.z]; l = [l[0] + A.x, l[1], l[2] + A.z]; } }
      camera.position.set(p[0], p[1], p[2]); camera.lookAt(l[0], l[1], l[2]);
      if (sc.where === "house") sceneCut(!!sh.cut);
      let li = -1; sc.lines.forEach((x, j) => { if (cine.t >= x[0]) li = j; });
      if (sc.actorObj) { const u = sc.actorObj.userData, talk = li >= 0 && sc.lines[li][1] === sc.actor; u.armR.rotation.x = talk ? -0.7 + Math.sin(cine.t * 7) * 0.4 : 0; u.armL.rotation.x = talk ? Math.sin(cine.t * 5) * 0.2 : 0; }
      if (li !== cine.lineAt && li >= 0 && sc.lines[li][1] === "You") oneShot("nod");
      if (li !== cine.lineAt) { cine.lineAt = li; if (li >= 0) { const [, who, text] = sc.lines[li]; lineEl.innerHTML = `<b style="color:${WHO[who] || "#fff"}">${who === "Security" ? "Airport Security" : who}</b> ${escP(text)}`; lineEl.classList.add("on"); speak(text, who); } }
    }
    function sceneTriggers() {   // called every frame outside cutscenes
      if (cine.active || dead || wanted || shopOpen || osOpen) return;
      if (sceneQ) { const id = sceneQ; sceneQ = null; playScene(id); return; }
      if (inPlane) return;
      const x = inCar ? inCar.pos.x : player.pos.x, z = inCar ? inCar.pos.z : player.pos.z;
      if (!sceneSeen("home") && !inCar && Math.abs(x - HOME.x) < 17 && Math.abs(z - HOME.z) < 17) return playScene("home");
      if (sceneSeen("sam") && !sceneSeen("riley") && home.inside && mate.g) { mate.x = HOME.x + 1; mate.z = HOME.z + 4; return playScene("riley"); }
      if (sceneSeen("home") && !sceneSeen("sam") && home.inside && kid.g) { kid.x = HOME.x - 4; kid.z = HOME.z - 1.5; return playScene("sam"); }
      if (!sceneSeen("airport") && x > 196 && inAirport(x, z)) return playScene("airport");
    }
    // ==================== story missions (Mom, Kira and Dex), each with an intro and an ending cutscene ====================
    const objEl = host.querySelector("#gta-obj"), mresEl = host.querySelector("#gta-mres");
    const CONTACT = { Riley: { css: "#d946ef", ped: 0x9333ea, hat: 0x111111, look: { skin: 0xc68642, hair: 0x1f1410, pants: 0x0f172a, longHair: true } }, Sam: { css: "#22d3ee", ped: 0x06b6d4, hat: 0x3b2314, look: { skin: 0xe0ac69, hair: 0x3b2314, pants: 0x1e3a8a, longHair: false } }, Mom: { css: "#ec4899", ped: 0xdb2777, hat: 0x6b4423 }, Kira: { css: "#f97316", ped: 0xf97316, hat: 0x111111 }, Dex: { css: "#22c55e", ped: 0x166534, hat: 0x0f172a } };
    function spawnActor(sc) {   // the character you're talking to steps in front of you
      const A = sc.A; let ax = 0, az = 0;
      for (const da of [0, 0.9, -0.9, 1.8, -1.8, Math.PI]) { const a = player.yaw + da; ax = player.pos.x + Math.sin(a) * 4.2; az = player.pos.z + Math.cos(a) * 4.2; if (!nearestBlocked(ax, az)) break; }
      const c = CONTACT[sc.actor] || CONTACT.Dex, g = makePed(c.ped, c.look || {});
      if (sc.actor === "Mom") { const bun = new T.Mesh(new T.SphereGeometry(0.32, 10, 8), new T.MeshLambertMaterial({ color: c.hat })); bun.position.set(0, 4.0, -0.25); g.add(bun); }
      if (sc.actor === "Kira") { const sh = new T.Mesh(new T.BoxGeometry(0.74, 0.16, 0.1), new T.MeshLambertMaterial({ color: c.hat })); sh.position.set(0, 3.58, 0.37); g.add(sh); }
      if (sc.actor === "Sam") { g.scale.setScalar(0.6); }
      if (sc.actor === "Dex") { const cap = new T.Mesh(new T.BoxGeometry(0.78, 0.22, 0.95), new T.MeshLambertMaterial({ color: c.hat })); cap.position.set(0, 3.94, 0.1); g.add(cap); }
      g.position.set(ax, 0, az); g.rotation.y = Math.atan2(player.pos.x - ax, player.pos.z - az); scene.add(g); shadowify(g, true, false);
      player.yaw = Math.atan2(ax - player.pos.x, az - player.pos.z);
      sc.actorObj = g; A.x = player.pos.x; A.z = player.pos.z; A.ax = ax; A.az = az;
    }
    // camera moves for talking scenes: a slow two-shot, then over each shoulder
    const twoShot = (a0, a1) => (k, A) => { const mx = (A.x + A.ax) / 2, mz = (A.z + A.az) / 2, d = Math.atan2(A.ax - A.x, A.az - A.z), a = d + Math.PI / 2 + a0 + (a1 - a0) * k;
      return { p: [mx + Math.sin(a) * 9, 4.4, mz + Math.cos(a) * 9], l: [mx, 2.9, mz] }; };
    const overShoulder = (toActor) => (k, A) => { const fx = toActor ? A.x : A.ax, fz = toActor ? A.z : A.az, tx = toActor ? A.ax : A.x, tz = toActor ? A.az : A.z, d = Math.atan2(tx - fx, tz - fz);
      return { p: [fx - Math.sin(d) * (3.4 + k * 0.6) + Math.sin(d + Math.PI / 2) * 1.3, 4.5, fz - Math.cos(d) * (3.4 + k * 0.6) + Math.cos(d + Math.PI / 2) * 1.3], l: [tx, 3.1, tz] }; };
    function dialog(name, who, lines, opt) {
      opt = opt || {}; const end = lines[lines.length - 1][0] + 3.4;
      if (opt.phone) return { name, where: "player", title: opt.title, sub: opt.sub, lines, shots: [{ d: end, cam: orbit(7, 4, 0.3, 1.6, 3) }] };
      const d = end / 3;
      return { name, where: "player", actor: who, title: opt.title, sub: opt.sub, lines, shots: [{ d, cam: twoShot(-0.25, 0.25) }, { d, cam: overShoulder(true) }, { d, cam: overShoulder(false) }] };
    }
    SCENES.sam = dialog("Sam", "Sam", [[0.3, "Sam", "You're home! Guess what? I got a gold star at school today!"], [3.8, "You", "That's awesome, kiddo. I'm proud of you."],
      [6.8, "Sam", "Can we have a movie night with the projector? Pleeease?"], [10, "You", "Deal. And if you stay close, you can ride around the city with me."], [14, "Sam", "Best. Day. EVER!"]], { title: "SAM", sub: "YOUR KID" });
    SCENES.riley = dialog("Riley", "Riley", [[0.3, "Riley", "There you are! Sam hasn't stopped talking about you all day."], [3.9, "You", "Missed you."],
      [5.6, "Riley", "Missed you more. Hey, they say the view from the Harbor Wheel is amazing at sunset..."], [9.6, "You", "Is that a hint?"], [11.2, "Riley", "It's a BIG hint."]], { title: "RILEY", sub: "YOUR PARTNER" });
    const MS = {}; let MISSIONS = [];
    function initMissions() {
      const spot = (x, z) => openSpot(x, z);
      MS.momAt = [HOME.x - 6, HOME.z - 15]; MS.mart = [0, -8.6]; MS.kiraAt = spot(96, 28); MS.pier = spot(0, 112); MS.dexAt = spot(-110, 8);
      MS.mclaren = spot(96, -84); MS.north = spot(0, -112); MS.skyAt = [432, -8];
      MISSIONS = [
        { id: "m1", name: "Grocery Run", who: "Mom", at: MS.momAt, pay: 500,
          intro: dialog("Grocery Run", "Mom", [[0.3, "Mom", "Oh good, you're here. I'm making dinner and I'm out of everything."], [3.8, "You", "Everything?"], [5.4, "Mom", "Everything! Run to the Corner Mart on the plaza and grab a bag of groceries."], [9.4, "Mom", "And hurry. The water's already boiling."]], { title: "GROCERY RUN" }),
          steps: [{ go: MS.mart, label: "Corner Mart", text: "Get groceries at the <b>Corner Mart</b>.", time: 85 }, { flash: "GOT THE GROCERIES" },
            { go: MS.momAt, label: "Mom", text: "Bring the groceries back to <b>Mom</b>.", time: 85 }],
          outro: dialog("Grocery Run", "Mom", [[0.3, "Mom", "My hero! The water only boiled over a little."], [3.6, "You", "You're welcome, Mom."], [5.4, "Mom", "Here, take some money. Spend it on something that isn't soda."]]),
          after: ["Mom", "Thank you for the groceries, sweetie. Call your mother more!"] },
        { id: "m2", name: "Beach Day", who: "Kira", at: MS.kiraAt, pay: 800,
          intro: dialog("Beach Day", "Kira", [[0.3, "Kira", "Finally! You promised me a ride to the beach. Weeks ago."], [3.8, "You", "I did say that..."], [5.4, "Kira", "So get us a car. Something fast. South Pier, before the sun goes down."]], { title: "BEACH DAY" }),
          steps: [{ car: true, text: "Get a <b>car</b> for Kira." }, { flash: "KIRA HOPPED IN" },
            { go: MS.pier, car: true, label: "South Pier", text: "Drive Kira to <b>South Pier</b>.", time: 110 }],
          outro: dialog("Beach Day", "Kira", [[0.3, "Kira", "Look at that water! Okay, you're forgiven."], [3.4, "You", "Told you I'd get you here."], [5.2, "Kira", "Gas money. Don't spend it all at the FIZZ machine."]]),
          after: ["Kira", "best beach day ever 🌊 also the airport is doing a sky race, you should enter"] },
        { id: "m3", name: "Hot Wheels", who: "Dex", at: MS.dexAt, pay: 1500,
          intro: dialog("Hot Wheels", "Dex", [[0.3, "Dex", "A guy owes me a lot of money. He drives a McLaren, parked up in Hilltop."], [4.2, "Dex", "Bring it here. The owner will call the cops, so lose them first."], [8, "You", "Steal a supercar and outrun the police. Sure."]], { title: "HOT WHEELS" }),
          steps: [{ steal: MS.mclaren, text: "Steal the <b>McLaren</b> in Hilltop." }, { lose: true, text: "Lose the <b>cops</b>." },
            { go: MS.dexAt, needCar: true, label: "Dex", text: "Bring the McLaren to <b>Dex</b> at West Docks." }],
          outro: dialog("Hot Wheels", "Dex", [[0.3, "Dex", "Beautiful. Not a scratch on it... mostly."], [3.4, "Dex", "Here's your cut. I might have another job soon."]]),
          after: ["Dex", "Some clowns are messing with my garage. Come see me at the docks."] },
        { id: "m4", name: "Garage Trouble", who: "Dex", at: MS.dexAt, pay: 2000, needs: "m3",
          intro: dialog("Garage Trouble", "Dex", [[0.3, "Dex", "Four guys from North End keep spray-painting my garage."], [3.8, "Dex", "Go up there and make them stop. Here, you'll need this."], [7.6, "You", "Got it."]], { title: "GARAGE TROUBLE" }),
          steps: [{ give: "revolver" }, { go: MS.north, label: "North End", text: "Go to <b>North End</b>." }, { thugs: 4, text: "Take out the <b>vandals</b>." }],
          outro: dialog("Garage Trouble", "Dex", [[0.3, "Dex", "(on the phone) I heard. They won't be back. Probably."], [3.6, "You", "They're not painting anything for a while."], [5.6, "Dex", "Money's in your account. Nice work."]], { phone: true }),
          after: ["Dex", "My walls have never looked cleaner. Thanks."] },
        { id: "m5", name: "Sky Race", who: "Kira", at: MS.skyAt, pay: 3000, needs: "m2",
          intro: dialog("Sky Race", "Kira", [[0.3, "Kira", "The tower set up a sky race over the city. Six rings, one plane, you."], [4, "Kira", "Fly through every ring, then land back on the runway."], [7.6, "You", "Easy. I have flown before."], [9.2, "Kira", "Once. You flew once."]], { title: "SKY RACE" }),
          steps: [{ plane: true, text: "Get in a <b>Skylark</b> by the hangars." },
            { rings: [[150, 40, 62], [40, 75, 44], [-66, 80, -22], [22, 80, -110], [110, 75, -66], [190, 45, 62]], text: "Fly through the <b>rings</b>", time: 240 },
            { land: true, text: "Land on the <b>runway</b> and stop." }],
          outro: dialog("Sky Race", "Kira", [[0.3, "Kira", "You went through one ring upside down. On purpose?"], [3.6, "You", "...Yes."], [5, "Kira", "Sure. The prize money is yours, pilot."]]),
          after: ["Kira", "you're officially the best pilot I know (you're the only pilot I know)"] },
      ];
      MISSIONS.forEach((m) => { SCENES[m.id + "a"] = m.intro; SCENES[m.id + "b"] = m.outro; });
      // a glowing marker with the contact's letter where each mission starts
      MISSIONS.forEach((m) => {
        const c = CONTACT[m.who], g = new T.Group(); g.position.set(m.at[0], 0, m.at[1]); scene.add(g);
        const beam = new T.Mesh(new T.CylinderGeometry(1.3, 1.3, 16, 20, 1, true), new T.MeshBasicMaterial({ color: c.css, transparent: true, opacity: 0.28, side: T.DoubleSide, depthWrite: false })); beam.position.y = 8; g.add(beam);
        const ring = new T.Mesh(new T.TorusGeometry(1.6, 0.12, 6, 28), glowMat(new T.Color(c.css).getHex(), 2.4)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; g.add(ring);
        const cv = document.createElement("canvas"); cv.width = cv.height = 128; const x = cv.getContext("2d"); x.fillStyle = c.css; x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fill(); x.lineWidth = 8; x.strokeStyle = "#fff"; x.stroke();
        x.fillStyle = "#fff"; x.font = "800 70px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(m.who[0], 64, 68);
        const tex = new T.CanvasTexture(cv); canvasTex.push(tex); const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, depthWrite: false })); spr.scale.set(2.4, 2.4, 1); spr.position.y = 5.5; g.add(spr);
        m.marker = g; m.spr = spr;
      });
      if (!pset.misMsg) { pset.misMsg = 1; setTimeout(() => { if (!torn) addMsg("Mom", "I'm at your new place on Palm Court. Come see me, I need a favour! (Look for the M on your map.)"); }, 9000); }
    }
    const misDone = (id) => !!(pset.missions && pset.missions[id]);
    const misOpen = (m) => !misDone(m.id) && (!m.needs || misDone(m.needs));
    let mis = null, misBlock = null, misT = 0;
    const thugs = [], rings = [];
    function setObj(html, timer) { if (!html) { objEl.hidden = true; return; } objEl.hidden = false; objEl.innerHTML = `<span>${html}</span>${timer != null ? `<b class="${timer < 15 ? "low" : ""}">${Math.floor(timer / 60)}:${String(Math.max(0, Math.floor(timer % 60))).padStart(2, "0")}</b>` : ""}`; }
    function banner(pass, title, sub) {
      mresEl.className = "gta-mres " + (pass ? "pass" : "fail"); mresEl.innerHTML = `<b>${pass ? "MISSION PASSED" : "MISSION FAILED"}</b><span>${escP(title)}</span>${sub ? `<em>${escP(sub)}</em>` : ""}`; mresEl.hidden = false;
      if (pass) tone([523, 659, 784, 1046, 1319], 0.13, 0.05); else tone([392, 330, 262, 196], 0.18, 0.05);
      clearTimeout(banner.t); banner.t = setTimeout(() => { mresEl.hidden = true; }, 4800);
    }
    function startMission(m, replay) {
      if (mis || cine.active) return; if (courier) endCourier(false, "You dropped the package to do something else.");
      if (inCar) { inCar.speed = inCar._spd = 0; inCar.vx = inCar.vz = 0; }
      mis = { m, step: -1, timer: null, replay: !!replay, car: null, ringI: 0 }; misBlock = m.id;
      playScene(m.id + "a", true, () => nextStep());
    }
    function cleanupMission() {
      thugs.forEach((t) => scene.remove(t.grp)); thugs.length = 0; rings.forEach((r) => scene.remove(r)); rings.length = 0;
      if (mis && mis.carMark) { mis.carMark.parent && mis.carMark.parent.remove(mis.carMark); }
      setObj(null); if (wp && wp.mis) setWaypoint(null);
    }
    function failMission(why) { if (!mis) return; const m = mis.m; cleanupMission(); mis = null; banner(false, m.name, why); }
    function passMission() {
      const m = mis.m, pay = mis.replay && misDone(m.id) ? Math.round(m.pay / 2) : m.pay;
      cleanupMission();
      playScene(m.id + "b", true, () => {
        if (mis && mis.car) { const v = mis.car; if (inCar === v) toggleCar(); removeAI(v); }
        const first = !misDone(m.id); (pset.missions || (pset.missions = {}))[m.id] = 1;
        mis = null; setCash(ps.cash + pay, "Mission · " + m.name); banner(true, m.name, "+" + money(pay)); saveP();
        if (first && m.after) setTimeout(() => { if (!torn) addMsg(m.after[0], m.after[1]); }, 5200);
      });
    }
    function misWaypoint(x, z, label) { setWaypoint(x, z, label, true); if (wp) wp.mis = true; }
    function nextStep() {
      if (!mis) return; mis.step++; const st = mis.m.steps[mis.step];
      if (!st) return passMission();
      mis.timer = st.time != null ? st.time : mis.timer;
      if (st.flash) { flash(st.flash); chime(); return nextStep(); }
      if (st.give) { if (!inv.revolver) { inv.revolver = true; ammo = 6; } if (!equipped) equip("revolver"); updateWeaponHUD(); flash("DEX GAVE YOU A .357"); return nextStep(); }
      if (st.go) misWaypoint(st.go[0], st.go[1], st.label);
      if (st.steal) {
        mis.carT = 0;
        loadFBX(CARS.mclaren.url).then((mdl) => {
          if (!mis || mis.m.steps[mis.step] !== st) return;
          const v = placeVehicle(mdl, CARS.mclaren, st.steal[0], st.steal[1], Math.PI / 2); v.hp = 100; mis.car = v;
          const mk = new T.Mesh(new T.ConeGeometry(0.8, 1.6, 4), glowMat(0x38bdf8, 2.5)); mk.rotation.x = Math.PI; mk.position.y = 5; v.g.add(mk); mis.carMark = mk;
          misWaypoint(st.steal[0], st.steal[1], "McLaren");
        }).catch(() => failMission("The car never showed up."));
      }
      if (st.thugs) spawnThugs(st.thugs, mis.m.steps[mis.step - 1].go);
      if (st.rings) spawnRings(st.rings);
      if (st.plane) misWaypoint(425, -30, "Skylark");
      if (st.land) misWaypoint(330, 62, "Runway");
    }
    function spawnThugs(n, at) {
      for (let i = 0; i < n; i++) {
        const g = makePed(0x7f1d1d), band = new T.Mesh(new T.BoxGeometry(0.74, 0.18, 0.74), new T.MeshLambertMaterial({ color: 0xdc2626 })); band.position.y = 3.62; g.add(band);
        let o = null; for (let k = 0; k < 16 && !o; k++) { const ang = i * 1.57 + k * 0.4, r = 18 + (k % 3) * 4, x = clamp(at[0] + Math.sin(ang) * r, -132, 132), z = clamp(at[1] + Math.cos(ang) * r, -132, 132); if (!nearestBlocked(x, z)) o = [x, z]; } o = o || openSpot(at[0], at[1]); g.position.set(o[0], 0, o[1]); scene.add(g); shadowify(g, true, false);
        thugs.push({ grp: g, alive: true, cd: 1.5 + Math.random(), phase: Math.random() * 6 });
      }
    }
    function killThug(t) { if (!t.alive) return; t.alive = false; t.grp.rotation.set(0, t.grp.rotation.y, Math.PI / 2); t.grp.position.y = 0.6; }
    function updateThugs(dt) {
      thugs.forEach((t) => {
        if (!t.alive) return; const p = t.grp.position, dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 1;
        const spd = d < 50 && d > 2.2 ? 5.2 : 0, nx = p.x + dx / d * spd * dt, nz = p.z + dz / d * spd * dt;
        if (!nearestBlocked(nx, nz)) { p.x = nx; p.z = nz; } else if (!nearestBlocked(nx, p.z)) p.x = nx; else if (!nearestBlocked(p.x, nz)) p.z = nz;
        t.grp.rotation.y = Math.atan2(dx, dz); t.phase += dt * (spd ? 10 : 3); const sw = Math.sin(t.phase) * 0.6, u = t.grp.userData;
        u.legL.rotation.x = spd ? sw : 0; u.legR.rotation.x = spd ? -sw : 0; u.armL.rotation.x = -sw; u.armR.rotation.x = d < 3 ? -1.3 + Math.sin(t.phase * 2) * 0.5 : sw;
        t.cd -= dt; if (d < 2.8 && t.cd <= 0 && !inCar) { t.cd = 1.5; setHealth(health - 5); shake = Math.max(shake, 0.3); }
      });
    }
    function spawnRings(pts) {
      pts.forEach((q, i) => {
        const nx = pts[i + 1] || pts[i - 1], dir = Math.atan2(nx[0] - q[0], nx[2] - q[2]) + (pts[i + 1] ? 0 : Math.PI);
        const r = new T.Mesh(new T.TorusGeometry(11, 0.7, 8, 40), glowMat(0xffb020, 2.2, { transparent: true, opacity: 0.9 })); r.position.set(q[0], q[1], q[2]); r.rotation.y = dir; scene.add(r); rings.push(r);
      });
      mis.ringI = 0; showRings();
    }
    function showRings() { rings.forEach((r, i) => { r.visible = i >= mis.ringI && i <= mis.ringI + 1; r.scale.setScalar(i === mis.ringI ? 1 : 0.8); r.material.opacity = i === mis.ringI ? 0.95 : 0.35; }); const r = rings[mis.ringI]; if (r) misWaypoint(r.position.x, r.position.z, "Ring " + (mis.ringI + 1)); }
    function updateMission(dt) {
      // mission markers: bob the letter, hide finished or locked ones, start one when you step in
      MISSIONS.forEach((m) => { if (!m.marker) return; const on = !mis && !cine.active && misOpen(m); m.marker.visible = on; if (on) m.spr.position.y = 5.5 + Math.sin(nowMs() / 400) * 0.35; });
      if (!mis) {
        if (misBlock) { const b = MISSIONS.find((m) => m.id === misBlock); if (!b || Math.hypot(player.pos.x - b.at[0], player.pos.z - b.at[1]) > 8) misBlock = null; }
        if (cine.active || dead || wanted || inPlane) return;
        const px = inCar ? inCar.pos.x : player.pos.x, pz = inCar ? inCar.pos.z : player.pos.z;
        const m = MISSIONS.find((q) => misOpen(q) && q.id !== misBlock && Math.hypot(px - q.at[0], pz - q.at[1]) < (inCar ? 5 : 3.2));
        if (m) startMission(m);
        return;
      }
      if (cine.active) return;
      if (dead) return failMission(wastedEl.classList.contains("busted") ? "You got busted." : "You got wasted.");
      const st = mis.m.steps[mis.step]; if (!st) return;
      if (mis.timer != null && st.time != null) { mis.timer -= dt; if (mis.timer <= 0) return failMission("Out of time."); }
      if (mis.car && mis.car.wreck) return failMission("The McLaren got wrecked.");
      const px = inCar ? inCar.pos.x : inPlane ? inPlane.pos.x : player.pos.x, pz = inCar ? inCar.pos.z : inPlane ? inPlane.pos.z : player.pos.z;
      let txt = st.text || "";
      if (st.go) {
        const needCar = st.needCar && mis.car, wrongCar = needCar && inCar !== mis.car;
        if (st.car && !inCar) txt = "Get back in a <b>car</b>.";
        else if (wrongCar) { txt = "Get back in the <b>McLaren</b>."; }
        else if (Math.hypot(px - st.go[0], pz - st.go[1]) < 9) { if (inCar && st.car) { inCar.speed = inCar._spd = 0; inCar.vx = inCar.vz = 0; } if (wp && wp.mis) setWaypoint(null); return nextStep(); }
      }
      if (st.car && !st.go && inCar) return nextStep();
      if (st.steal && mis.car && inCar === mis.car) { if (mis.carMark) { mis.car.g.remove(mis.carMark); mis.carMark = null; } if (wp && wp.mis) setWaypoint(null); addWanted(Math.max(0, 2 - wanted)); flash("THE OWNER CALLED THE COPS"); return nextStep(); }
      if (st.lose) { if (inCar !== mis.car) txt = "Get back in the <b>McLaren</b>."; else if (!wanted) { flash("YOU LOST THEM"); return nextStep(); } }
      if (st.thugs) { updateThugs(dt); const left = thugs.filter((t) => t.alive).length; txt = st.text + ` <i>${left} left</i>`; if (!left) return nextStep(); }
      if (st.plane && inPlane) { if (wp && wp.mis) setWaypoint(null); return nextStep(); }
      if (st.rings) {
        if (!inPlane) txt = "Get back in the <b>plane</b>.";
        else { txt = st.text + ` <i>${mis.ringI}/${rings.length}</i>`; rings.forEach((r) => { r.rotation.z += dt * 0.6; });
          const r = rings[mis.ringI]; if (r && inPlane.pos.distanceTo(r.position) < 12.5) { mis.ringI++; tone([880, 1175], 0.06, 0.05); flash("RING " + mis.ringI + "/" + rings.length); r.visible = false; if (mis.ringI >= rings.length) { rings.forEach((q) => scene.remove(q)); rings.length = 0; return nextStep(); } showRings(); } }
      }
      if (st.land) { if (inPlane && inPlane.onGround && inPlane.speed < 2 && inAirport(inPlane.pos.x, inPlane.pos.z)) { if (wp && wp.mis) setWaypoint(null); return nextStep(); } if (!inPlane) txt = "Get back in the <b>plane</b>."; }
      setObj(txt, st.time != null ? mis.timer : null);
    }
    // ==================== glass-bottle FIZZ: pop the cap (fizz!), watch the soda drain as you drink ====================
    let drink = null;
    function fizzSound() {
      try {
        ensureAudio(); if (!actx) return; const t0 = actx.currentTime, len = Math.floor(actx.sampleRate * 1.6), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) { const k = i / len; d[i] = (Math.random() * 2 - 1) * (i < 800 ? 1 : Math.pow(1 - k, 2) * 0.55) * (Math.random() < 0.02 ? 2.2 : 1); }
        const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); n.buffer = buf; f.type = "highpass"; f.frequency.value = 2600; g.gain.value = 0.22;
        n.connect(f); f.connect(g); g.connect(actx.destination); n.start(t0);
        const o = actx.createOscillator(), og = actx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(520, t0); o.frequency.exponentialRampToValueAtTime(180, t0 + 0.07); og.gain.setValueAtTime(0.22, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.09); o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0 + 0.1);
      } catch (_) {}
    }
    function gulp() { tone([150, 110], 0.07, 0.05); }
    function drinkScene(hp, kind) {
      if (cine.active || inCar || inPlane) { setHealth(health + hp); return; }
      renderer.localClippingEnabled = true;
      const g = new T.Group(); let fwd = null, side = null;
      // find an open spot so the close-up camera isn't inside a wall
      const free = (v, d) => { for (let k = 0.5; k <= d; k += 0.5) if (nearestBlocked(player.pos.x + v.x * k, player.pos.z + v.z * k)) return false; return true; };
      for (let i = 0; i < 16 && !fwd; i++) { const a = player.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 8, f = new T.Vector3(Math.sin(a), 0, Math.cos(a));
        for (const sg of [1, -1]) { const sd = new T.Vector3(f.z * sg, 0, -f.x * sg), cam = f.clone().multiplyScalar(1.4).addScaledVector(sd, 3.4);
          if (free(f, 1.8) && free(cam.clone().normalize(), cam.length() + 0.4)) { fwd = f; side = sd; break; } } }
      if (!fwd) { fwd = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)); side = new T.Vector3(fwd.z, 0, -fwd.x); }
      player.yaw = Math.atan2(fwd.x, fwd.z);
      const prof = [[0, 0], [0.17, 0], [0.19, 0.03], [0.19, 0.42], [0.165, 0.55], [0.085, 0.68], [0.065, 0.82], [0.076, 0.85], [0.07, 0.9], [0.0, 0.9]];
      const glass = new T.Mesh(new T.LatheGeometry(prof.map(([r, y]) => new T.Vector2(r, y)), 32), new T.MeshStandardMaterial({ color: 0xbbf7d0, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.1, depthWrite: false, side: T.DoubleSide }));
      const plane = new T.Plane(new T.Vector3(0, -1, 0), 0);
      const inner = prof.slice(1, -2).map(([r, y]) => new T.Vector2(Math.max(0.001, r * 0.9), Math.min(0.86, Math.max(0.02, y))));
      inner.unshift(new T.Vector2(0.001, 0.02)); inner.push(new T.Vector2(0.001, 0.86));
      const liquid = new T.Mesh(new T.LatheGeometry(inner, 32), new T.MeshStandardMaterial({ color: 0x4a1f0c, transparent: true, opacity: 0.92, roughness: 0.2, clippingPlanes: [plane], side: T.DoubleSide }));
      const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const x = cv.getContext("2d"); x.fillStyle = "#dc2626"; x.fillRect(0, 0, 256, 64); x.fillStyle = "#fff"; x.font = "800 40px system-ui"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("FIZZ", 64, 34); x.fillText("FIZZ", 192, 34);
      const lt = new T.CanvasTexture(cv); const label = new T.Mesh(new T.CylinderGeometry(0.193, 0.193, 0.16, 32, 1, true), new T.MeshStandardMaterial({ map: lt, roughness: 0.5 })); label.position.y = 0.26;
      const cap = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.05, 18), new T.MeshStandardMaterial({ color: 0xd4d4d8, metalness: 0.8, roughness: 0.3 })); cap.position.y = 0.915;
      const cider = kind === "cider" && foodModels.cider; let shell = glass;
      if (cider) {   // the sparkling cider bottle: the uploaded model, a cork that pops, foam instead of a visible liquid
        const m = normModel(foodModels.cider, 0.9), bx = new T.Box3().setFromObject(m); m.position.y -= bx.min.y; shell = m; g.add(m);
        m.traverse((o) => { if (o.isMesh) { o.frustumCulled = true; if (o.userData.hiSrc) dual(o, o.userData.hiSrc); } });
        cap.geometry = new T.CylinderGeometry(0.055, 0.05, 0.1, 12); cap.material = new T.MeshStandardMaterial({ color: 0xb8864e, roughness: 0.9 }); cap.position.y = 0.93; g.add(cap);
      } else [glass, liquid, label, cap].forEach((m) => g.add(m));
      g.scale.setScalar(2.2); g.position.copy(player.pos).addScaledVector(fwd, 1.4); g.position.y = 1.6; scene.add(g);
      drink = { g, glass: shell, liquid, plane, cap, hp, cider: !!cider, fwd, side, frac: 0.8, popped: false, capV: new T.Vector3(), bubbles: [], slosh: 0, sloshV: 0, lastTilt: 0, gulpT: 0 };
      startCine("drink", 6); titleEl.textContent = ""; subEl.textContent = "";
    }
    function updateDrink(dt) {
      const d = drink; if (!d) return; const t = cine.t, side = d.side;
      // camera: a close-up from the side
      const c = d.g.position.clone().addScaledVector(side, 3.4).addScaledVector(d.fwd, -0.6); c.y = 2.9; camera.position.lerp(c, 0.2); camera.lookAt(d.g.position.x, 2.6, d.g.position.z);
      // pop the cap
      if (t > 0.9 && !d.popped) { d.popped = true; fizzSound(); d.capV.set(side.x * 1.2, 4.5, side.z * 1.2); for (let i = 0; i < 40; i++) d.bubbles.push(newBubble(d, true)); }
      if (d.popped) { d.cap.position.addScaledVector(d.capV, dt); d.capV.y -= 9 * dt; d.cap.rotation.x += dt * 12; }
      // lift and tilt the bottle to drink, then put it down
      const up = clamp((t - 1.5) / 0.9, 0, 1) * (1 - clamp((t - 4.8) / 0.7, 0, 1)), tilt = up * 1.95;
      d.g.rotation.set(0, 0, 0); d.g.rotateOnWorldAxis(side, -tilt); d.g.position.y = 1.6 + up * 1.5;
      // the soda sloshes when the tilt changes (a little spring) and drains while it's up
      const tv = (tilt - d.lastTilt) / Math.max(dt, 1e-3); d.lastTilt = tilt; d.sloshV += (-tv * 0.06 - d.slosh * 30) * dt - d.sloshV * 3 * dt; d.slosh += d.sloshV * dt;
      if (t > 2.4 && t < 4.7) { d.frac = Math.max(0, d.frac - dt * 0.34); d.gulpT -= dt; if (d.gulpT <= 0) { d.gulpT = 0.55; gulp(); } }
      // the surface stays level in the world (a clipping plane), at a height that leaves "frac" of the bottle filled
      d.g.updateMatrixWorld(true); const box = new T.Box3().setFromObject(d.glass), h = box.min.y + (box.max.y - box.min.y) * d.frac * (tilt > 1.2 ? 0.55 : 0.9);
      const n = new T.Vector3(side.x * d.slosh, -1, side.z * d.slosh).normalize(); d.plane.normal.copy(n); d.plane.constant = -n.y * h - (n.x * d.g.position.x + n.z * d.g.position.z) * 1;
      d.liquid.visible = d.frac > 0.005;
      // bubbles rise inside the soda and pop at the surface
      if (d.popped && d.frac > 0.02 && Math.random() < 0.5) d.bubbles.push(newBubble(d, false));
      for (let i = d.bubbles.length - 1; i >= 0; i--) { const b = d.bubbles[i]; b.m.position.y += b.v * dt; b.m.position.x += Math.sin(t * 9 + i) * 0.002; if (b.m.position.y > (b.foam ? h + 0.35 : h) || (b.life -= dt) <= 0) { scene.remove(b.m); d.bubbles.splice(i, 1); } }
    }
    function newBubble(d, foam) {
      const m = new T.Mesh(new T.SphereGeometry(foam ? 0.035 : 0.02, 6, 4), new T.MeshBasicMaterial({ color: 0xfff7ed, transparent: true, opacity: 0.75 }));
      const p = d.g.position, a = Math.random() * 6.28, r = Math.random() * (foam ? 0.18 : 0.3);
      m.position.set(p.x + Math.cos(a) * r, p.y + (foam ? 1.9 : 0.15 + Math.random() * 0.4), p.z + Math.sin(a) * r); scene.add(m);
      return { m, v: foam ? 0.8 + Math.random() : 0.5 + Math.random() * 0.6, life: foam ? 1.2 : 2.5, foam };
    }
    function endDrink() {
      const d = drink; if (!d) return; drink = null;
      d.bubbles.forEach((b) => scene.remove(b.m)); scene.remove(d.g);
      const was = health; setHealth(health + d.hp); tone([523, 659, 784], 0.08, 0.04);
      actionEl.textContent = "AHHH! +" + Math.round(health - was) + " health"; setTimeout(() => { if (actionEl.textContent.startsWith("AHHH")) actionEl.textContent = ""; }, 1800);
    }
    function pickupCine(key) { if (key === "rifle" && !sceneSeen("rifle")) { playScene("rifle"); return; } startCine("pickup", 2.2); titleEl.textContent = key === "revolver" ? ".357 MAGNUM" : key === "rifle" ? "RANGER RIFLE" : "GRENADES"; subEl.textContent = "ACQUIRED"; }
    function cineCamera(dt) {
      cine.t = (nowMs() - cine.start) / 1000;   // wall-clock, so cutscenes run the same length regardless of frame rate
      const cx0 = player.pos.x, cz0 = player.pos.z;
      if (cine.mode === "intro") {
        const k = clamp(cine.t / cine.dur, 0, 1), a = k * 2.4 + 0.6, r = lerp(120, 16, k), y = lerp(78, 6, k * k);
        camera.position.set(cx0 + Math.cos(a) * r, y, cz0 + Math.sin(a) * r); camera.lookAt(cx0, 3, cz0);
      } else if (cine.mode === "scene") {
        sceneCamera();
      } else if (cine.mode === "drink") {
        updateDrink(dt);
      } else if (cine.mode === "movie") { updateMovie(dt);
      } else if (cine.mode === "ferris") { updateFerris(dt);
      } else if (cine.mode === "metro") { updateMetro(dt);
      } else if (cine.mode === "sleep") { updateSleep(dt);
      } else if (cine.mode === "feed") { updateFeed(dt);
      } else if (cine.mode === "kiss") { updateKiss(dt);
      } else { // pickup close-up orbit
        const a = cine.t * 2.2 + player.yaw, r = 6.5;
        camera.position.set(cx0 + Math.sin(a) * r, 4.2, cz0 + Math.cos(a) * r); camera.lookAt(cx0, 3.2, cz0);
      }
      if (cine.t >= cine.dur) endCine();
    }

    // -- phone (in-game smartphone: original "Orbit" phone) --
    const phoneEl = host.querySelector("#gta-phone"), gphScreen = host.querySelector("#gph-screen"), gphTime = host.querySelector("#gph-time"), gphWall = host.querySelector("#gph-wall"), toastEl = host.querySelector("#gph-toast"), cashEl = host.querySelector(".gta-cash");
    const ps = gtaStore(true) || {};
    if (typeof ps.cash !== "number") ps.cash = 4720;
    const pset = ps.phone || (ps.phone = {});
    if (pset.wall == null) pset.wall = 0; if (pset.sound == null) pset.sound = true; if (!pset.unread) pset.unread = 0;
    if (!Array.isArray(pset.photos)) pset.photos = []; if (!Array.isArray(pset.bank)) pset.bank = []; if (!pset.jobs) pset.jobs = {};
    if (!pset.threads) pset.threads = {
      "Kira": [{ in: true, t: "you still owe me a ride to the beach 🌴" }],
      "Dex": [{ in: true, t: "Need wheels? Call me and I'll drop one right next to you." }],
      "Mom": [{ in: true, t: "Call your mother. Are you eating properly?" }],
    };
    const saveP = () => { try { if (window.State && State.save) State.save(); } catch (_) {} };
    const money = (n) => (n < 0 ? "-$" : "$") + Math.abs(Math.round(n)).toLocaleString("en-US");
    const escP = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    function setCash(v, why) {
      const d = Math.round(v) - ps.cash; ps.cash = Math.max(0, Math.round(v)); cashEl.textContent = money(ps.cash);
      if (why && d) { pset.bank.unshift({ t: why, a: d, at: Date.now() }); if (pset.bank.length > 25) pset.bank.length = 25; }
      saveP();
    }
    setCash(ps.cash);

    const CREDITS = [
      ["City buildings", "Kenney (City Kit Commercial)", "CC0 1.0"],
      ["ATM Machine", "local.yany (skfb.ly/pzPMD)", "CC BY 4.0 · textures resized, normals added"],
      ["Vending Machine", "Shivansh Singh (skfb.ly/o9DsS)", "CC BY 4.0 · logo replaced with the made-up FIZZ brand, textures resized"],
      ["Water bottle", "from the uploaded water-bottles pack", "label replaced with Harbor Spring, textures resized"],
      ["Cash bundle", "Dekrayzis (skfb.ly/6TnEz)", "CC BY 4.0 · converted to GLB, texture resized"],
      ["Gun (Ranger rifle)", "Dries Deryckere (skfb.ly/CJTF)", "CC BY 4.0 · re-oriented, textures resized"],
      ["Character animations", "Mixamo", "Used under the Mixamo terms"],
      ["Palm Trees", "ElectroNick (Sketchfab)", "CC BY 4.0 · one tree kept, textures resized"], ["Maple Trees", "Jagobo (Sketchfab)", "CC BY 4.0 · one tree kept, leaves thinned"],
      ["Ferris wheel", "Steven.Nabil (Sketchfab)", "CC BY 4.0 · simplified"], ["Subway Car", "james_phan (Sketchfab)", "CC BY 4.0 · simplified"], ["Bank Vault", "AJ (Sketchfab)", "CC BY 4.0 · textures resized"],
      ["Blue Clipboard", "Salehin Sajid (Sketchfab)", "CC BY 4.0"], ["Commercial Drink Fridge", "cjpcpc (Sketchfab)", "Sketchfab Standard · labels replaced with made-up sodas"], ["Digital Projector", "assetfactory (Sketchfab)", "Sketchfab Standard · simplified"],
    ];
    const WALLS = [
      { n: "Sunset", bg: "radial-gradient(120% 60% at 50% 100%,#ffb36b 0%,transparent 60%),linear-gradient(170deg,#ff7a59 0%,#c2417a 45%,#3b1d60 100%)" },
      { n: "Ocean", bg: "radial-gradient(90% 50% at 20% 10%,#67e8f9aa,transparent 60%),linear-gradient(165deg,#22d3ee,#2563eb 55%,#1e1b4b)" },
      { n: "Neon", bg: "radial-gradient(circle at 30% 20%,#f0abfc66,transparent 45%),radial-gradient(circle at 80% 80%,#22d3ee55,transparent 45%),linear-gradient(160deg,#0f172a,#312e81 60%,#be185d)" },
      { n: "Mint", bg: "radial-gradient(100% 60% at 80% 0%,#ecfccb88,transparent 60%),linear-gradient(165deg,#a7f3d0,#10b981 50%,#064e3b)" },
    ];
    function applyWall() { gphWall.style.background = WALLS[pset.wall % WALLS.length].bg; }
    applyWall();

    const IC = {
      phone: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
      messages: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/>',
      camera: '<path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="4"/>',
      map: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
      bank: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/>',
      news: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 8h10M7 12h10M7 16h6"/>',
      gallery: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 17l-5-5-9 8"/>',
      jobs: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',
      cheats: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
      carscan: '<path d="M4 17l1.5-4.5A2 2 0 0 1 7.4 11h5.2a2 2 0 0 1 1.9 1.5L16 17M3 17h14v3H3zM6 20v1.5M14 20v1.5"/><circle cx="18" cy="6" r="3"/><path d="M20.2 8.2L22 10"/>',
      valet: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l3 3M14.5 8.5l2 2"/>',
      ride: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7a3.5 3.5 0 0 0 0-7H9a3.5 3.5 0 0 1 0-7h7"/>',
      homes: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
      fitness: '<path d="M20.8 6.6a5 5 0 0 0-8.8-2.3 5 5 0 0 0-8.8 2.3C2.5 11 12 20 12 20s9.5-9 8.8-13.4z"/><path d="M3 12h4l2-3 3 6 2-3h7"/>',
      buzz: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 13.5s-3-1.8-3-3.6a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 1.8-3 3.6-3 3.6z"/>',
      weather: '<circle cx="9" cy="9" r="3.2"/><path d="M9 2.5v1.5M2.5 9H4M4.4 4.4l1 1M13.6 4.4l-1 1"/><path d="M8 20h9a3.5 3.5 0 0 0 .5-7 5 5 0 0 0-9.4 1.5A2.8 2.8 0 0 0 8 20z"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
      buckme: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
    };
    const svg = (k, s) => `<svg viewBox="0 0 24 24" width="${s || 24}" height="${s || 24}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[k]}</svg>`;
    const APPS = {
      phone: { name: "Phone", bg: "linear-gradient(160deg,#4ade80,#16a34a)" },
      messages: { name: "Messages", bg: "linear-gradient(160deg,#60a5fa,#2563eb)" },
      camera: { name: "Camera", bg: "linear-gradient(160deg,#9ca3af,#374151)" },
      map: { name: "Maps", bg: "linear-gradient(160deg,#fbbf24,#ea580c)" },
      jobs: { name: "Jobs", bg: "linear-gradient(160deg,#f472b6,#be185d)" },
      bank: { name: "Bank", bg: "linear-gradient(160deg,#34d399,#047857)" },
      news: { name: "News", bg: "linear-gradient(160deg,#f87171,#b91c1c)" },
      gallery: { name: "Gallery", bg: "linear-gradient(160deg,#fde68a,#f59e0b 40%,#ec4899)" },
      cheats: { name: "Cheats", bg: "linear-gradient(160deg,#a78bfa,#6d28d9)" },
      settings: { name: "Settings", bg: "linear-gradient(160deg,#94a3b8,#475569)" },
      carscan: { name: "CarScan", bg: "linear-gradient(160deg,#2dd4bf,#0f766e)" },
      valet: { name: "Valet", bg: "linear-gradient(160deg,#fb923c,#c2410c)" },
      ride: { name: "Ride", bg: "linear-gradient(160deg,#fb7185,#be123c)" },
      homes: { name: "Homes", bg: "linear-gradient(160deg,#818cf8,#4338ca)" },
      fitness: { name: "Fitness", bg: "linear-gradient(160deg,#1f2937,#030712)" },
      buzz: { name: "Buzz", bg: "linear-gradient(160deg,#fde047,#f97316 50%,#db2777)" },
      weather: { name: "Weather", bg: "linear-gradient(160deg,#7dd3fc,#2563eb)" },
      buckme: { name: "BuckMe", bg: "linear-gradient(160deg,#a3e635,#16a34a 55%,#14532d)" },
    };
    const GRID = ["carscan", "valet", "ride", "homes", "bank", "fitness", "buzz", "gallery", "news", "weather", "jobs", "buckme", "settings"], DOCK = ["phone", "messages", "camera", "map"];

    // sounds (tiny synth beeps; off in Settings)
    let actx = null;
    function tone(freqs, dur, vol) {
      if (!pset.sound) return;
      try {
        actx = actx || new (window.AudioContext || window.webkitAudioContext)();
        const t0 = actx.currentTime;
        freqs.forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, t0 + i * dur); g.gain.linearRampToValueAtTime(vol || 0.06, t0 + i * dur + 0.02); g.gain.linearRampToValueAtTime(0, t0 + (i + 1) * dur); o.connect(g).connect(actx.destination); o.start(t0 + i * dur); o.stop(t0 + (i + 1) * dur + 0.02); });
      } catch (_) {}
    }
    const chime = () => tone([880, 1320], 0.12);
    function gunSound2(kind) {
      try {
        ensureAudio(); if (!actx) return; const t0 = actx.currentTime, P = { shotgun: [1100, 0.42, 0.42, 70], pistol: [2100, 0.26, 0.2, 140], smg: [3200, 0.18, 0.1, 180] }[kind];
        const len = Math.floor(actx.sampleRate * P[2]), buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); n.buffer = buf; f.type = "lowpass"; f.frequency.value = P[0]; g.gain.value = P[1];
        n.connect(f); f.connect(g); g.connect(actx.destination); n.start(t0);
        const o = actx.createOscillator(), og = actx.createGain(); o.frequency.setValueAtTime(P[3], t0); o.frequency.exponentialRampToValueAtTime(40, t0 + 0.12); og.gain.setValueAtTime(0.3, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14); o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0 + 0.15);
      } catch (_) {}
    }
    let noiseBuf = null;
    function gunSound(rifle, kind) {   // a short filtered noise burst with a low thump
      if (kind === "shotgun" || kind === "pistol" || kind === "smg") return gunSound2(kind);
      try {
        ensureAudio(); if (!actx) return; const t0 = actx.currentTime;
        if (!noiseBuf) { noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.3, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2); }
        const n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain(); n.buffer = noiseBuf; f.type = "lowpass"; f.frequency.value = rifle ? 2600 : 1700;
        g.gain.setValueAtTime(rifle ? 0.22 : 0.32, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + (rifle ? 0.16 : 0.28));
        n.connect(f); f.connect(g); g.connect(actx.destination); n.start(t0); n.stop(t0 + 0.3);
        const o = actx.createOscillator(), og = actx.createGain(); o.frequency.setValueAtTime(rifle ? 140 : 110, t0); o.frequency.exponentialRampToValueAtTime(40, t0 + 0.12);
        og.gain.setValueAtTime(0.25, t0); og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14); o.connect(og); og.connect(actx.destination); o.start(t0); o.stop(t0 + 0.15);
      } catch (_) {}
    }
    const ring = () => tone(RINGS[pset.ringtone] || RINGS.classic, 0.2, 0.05);

    let toastT = 0;
    function toast(app, title, text) {
      toastEl.innerHTML = `<span class="gph-t-ic" style="background:${APPS[app].bg}">${svg(app, 16)}</span><span class="gph-t-tx"><b>${escP(title)}</b><span>${escP(text)}</span></span>`;
      toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 3200);
    }
    function addMsg(from, text) {
      (pset.threads[from] || (pset.threads[from] = [])).push({ in: true, t: text });
      if (!(phoneOpen && phoneView === "thread" && threadOf === from)) pset.unread++;
      saveP(); chime(); toast("messages", from, text);
      if (phoneOpen && phoneView === "home") phoneHome();
      if (phoneOpen && phoneView === "thread" && threadOf === from) phoneThread(from);
    }

    // keyboard / controller navigation: arrows move, Enter opens, Backspace or Esc goes back
    let navIdx = 0, kbNav = false;
    const navItems = () => Array.prototype.slice.call(gphScreen.querySelectorAll("[data-nav]"));
    function markNav() { const it = navItems(); it.forEach((x, i) => x.classList.toggle("kb", kbNav && i === navIdx)); if (kbNav && it[navIdx]) it[navIdx].scrollIntoView({ block: "nearest" }); }
    function phoneKey(k) {
      const it = navItems(); kbNav = true;
      if (k === "Backspace" || k === "Escape") { phoneBack(); return; }
      if (k === "Enter") { if (it[navIdx]) it[navIdx].click(); return; }
      const cols = phoneView === "home" ? 4 : phoneView === "gallery" ? 3 : 1;
      const step = (k === "ArrowLeft" ? -1 : k === "ArrowRight" ? 1 : k === "ArrowUp" ? -cols : cols);
      navIdx = clamp(navIdx + step, 0, Math.max(0, it.length - 1)); markNav();
    }
    function show(view, html, keepNav) {
      if (!keepNav || phoneView !== view) navIdx = 0;
      phoneView = view; gphScreen.classList.toggle("app", view !== "home"); phoneEl.classList.toggle("in-app", view !== "home"); gphScreen.innerHTML = html; gphScreen.scrollTop = 0;
      markNav();
      const bk = gphScreen.querySelector(".gph-back"); if (bk) bk.onclick = phoneBack;
    }
    const bar = (title, right) => `<div class="gph-bar"><button class="gph-back" data-nav aria-label="Back">‹</button><b>${title}</b><span class="gph-bar-r">${right || ""}</span></div>`;
    let threadOf = null, photoIdx = 0, callTok = 0;
    function phoneBack() {
      if (phoneView === "thread") return phoneApp("messages");
      if (phoneView === "photo") return phoneApp("gallery");
      if (phoneView === "call") { callTok++; return phoneApp("phone"); }
      if (phoneView === "cheats") return phoneApp("settings");
      if (phoneView === "buckpay") return phoneApp("buckme");
      if (phoneView !== "home") return phoneHome();
      togglePhone(false);
    }
    function togglePhone(force) {
      phoneOpen = force === undefined ? !phoneOpen : force; phoneEl.classList.toggle("open", phoneOpen);
      if (phoneOpen) { kbNav = false; phoneHome(); tone([660], 0.05, 0.03); } else callTok++;
    }
    const appBtn = (id, label) => `<button class="gph-app" data-nav data-app="${id}"><span class="gph-ic" style="background:${APPS[id].bg}">${svg(id, 26)}${id === "messages" && pset.unread ? `<i class="gph-badge">${pset.unread}</i>` : ""}</span>${label === false ? "" : `<span class="gph-nm">${APPS[id].name}</span>`}</button>`;
    function clockStr() { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
    function phoneHome() {
      const d = new Date();
      show("home", `<div class="gph-homev">
        <div class="gph-clock"><div class="gph-clock-t" id="gph-clock">${clockStr()}</div><div class="gph-clock-d">${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</div></div>
        <div class="gph-widget" id="gph-widget"></div>
        <div class="gph-grid">${GRID.map((a) => appBtn(a)).join("")}</div>
      </div><div class="gph-dock">${DOCK.map((a) => appBtn(a, false)).join("")}</div>`);
      gphScreen.querySelectorAll(".gph-app").forEach((b) => b.onclick = () => phoneApp(b.dataset.app));
      paintWidget();
    }
    function paintWidget() {
      const w = host.querySelector("#gph-widget"); if (!w) return;
      let st = ""; for (let i = 0; i < 5; i++) st += `<i class="${i < wanted ? "on" : ""}">★</i>`;
      w.innerHTML = `<div><small>Cash</small><b>${money(ps.cash)}</b></div><div><small>Health</small><span class="gph-hb"><i style="width:${health}%;background:${health < 25 ? "#ef4444" : health < 55 ? "#f59e0b" : "#22c55e"}"></i></span></div><div><small>Wanted</small><span class="gph-st">${st}</span></div>`;
    }

    // ---- contacts & calls (services cost in-game cash) ----
    const CONTACTS = [
      { name: "Dex", role: "Mechanic", col: "#f59e0b", svc: "Bring or fix my car", price: () => (inCar ? 150 : 250), run() {
        if (inCar) {
          if (inCar.hp == null || inCar.hp >= 99) return { fail: "Your ride's fine. Quit calling me." };
          inCar.hp = 100; inCar.burnT = 0; inCar.warned = false; return { say: "Remote tune-up… done. Don't ask how.", text: "Fixed your " + inCar.name + ". That's $150." };
        }
        const mine = vehicles.filter((v) => !v.ai); if (!mine.length) return { fail: "No cars around yet. Give me a minute." };
        let best = mine[0], bd = 1e9; mine.forEach((v) => { const d = v.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = v; } });
        const side = player.yaw + Math.PI / 2; let x = player.pos.x + Math.sin(side) * 4.5, z = player.pos.z + Math.cos(side) * 4.5;
        if (nearestBlocked(x, z)) { x = player.pos.x - Math.sin(side) * 4.5; z = player.pos.z - Math.cos(side) * 4.5; }
        best.pos.set(x, 0, z); best.yaw = player.yaw; best.speed = 0; best.g.position.set(x, 0, z); best.g.rotation.y = best.yaw;
        return { say: "Look next to you. Keys are in it.", text: "Your " + best.name + " is right next to you. Don't scratch it." };
      } },
      { name: "Dr. Reyes", role: "Doctor", col: "#ef4444", svc: "Patch me up", price: () => 200, run() {
        if (health >= 100) return { fail: "You look fine to me. Stop wasting my time." };
        setHealth(100); return { say: "Hold still… there. Good as new.", text: "Take it easy out there. Seriously." };
      } },
      { name: "Sol", role: "Lawyer", col: "#8b5cf6", svc: "Lose the cops", price: () => 150 * Math.max(1, wanted), run() {
        if (!wanted) return { fail: "Nobody's looking for you. Yet." };
        wanted = 0; wantedT = 0; updateStars(); return { say: "I made some calls. You were never there.", text: "You're clean. Try to stay that way." };
      } },
      { name: "Moe", role: "Ammo", col: "#10b981", svc: "Restock", price: () => 150, run() {
        GUN_ORDER.forEach((k) => { if (inv[k]) setAmmo(k, GUNS[k].mag); }); inv.grenade += 2; updateWeaponHUD();
        return { say: "Full cylinder and two pineapples. Enjoy.", text: "Delivered: " + (inv.revolver ? "6 rounds + " : "") + "2 grenades." };
      } },
      { name: "Kira", role: "Friend", col: "#ec4899", talk: ["Beach later? You're driving.", "I saw you on the news. Again.", "Bring snacks this time."] },
      { name: "Mom", role: "Mom", col: "#0ea5e9", talk: ["Are you wearing a jacket?", "Your cousin got a promotion, you know.", "Call me more often, sweetie."] },
    ];
    const byName = (n) => CONTACTS.find((c) => c.name === n);
    function phoneCall(name) {
      const c = byName(name); if (!c) return;
      const tok = ++callTok, price = c.price ? c.price() : 0;
      show("call", `<div class="gph-call"><div class="gph-av big" style="background:${c.col}">${escP(c.name[0])}</div><div class="gph-caller">${escP(c.name)}</div><div class="gph-calling" id="gph-cst">calling…</div><div class="gph-say" id="gph-say"></div><button class="gph-hang" data-nav>${svg("phone", 22)}</button></div>`);
      gphScreen.querySelector(".gph-hang").onclick = () => { callTok++; phoneApp("phone"); };
      ring();
      setTimeout(() => {
        if (tok !== callTok) return;
        const st = host.querySelector("#gph-cst"), say = host.querySelector("#gph-say"); if (!st) return;
        let r;
        if (c.run) {
          if (ps.cash < price) r = { fail: "That's " + money(price) + ". Call me when you have it." };
          else { r = c.run(); if (!r.fail) setCash(ps.cash - price, c.name + " · " + c.svc); }
        } else r = { say: c.talk[Math.floor(Math.random() * c.talk.length)] };
        st.textContent = "00:0" + (1 + Math.floor(Math.random() * 4)); say.textContent = r.fail || r.say; say.classList.toggle("bad", !!r.fail);
        setTimeout(() => {
          if (tok !== callTok) return;
          if (r.text) addMsg(c.name, r.text);
          phoneApp("phone");
        }, 2400);
      }, 1500);
    }

    // ---- camera & gallery ----
    let snapPending = false, vfTick = 0;
    function afterRender() {
      if (!phoneOpen || phoneView !== "camera") return;
      const vf = host.querySelector("#gph-vf");
      if (vf && (vfTick++ % 2 === 0)) {
        const g = vf.getContext("2d"), W = vf.width, H = vf.height, sw = dom.width, sh = dom.height, r = Math.min(sw / W, sh / H);
        try { g.drawImage(dom, (sw - W * r) / 2, (sh - H * r) / 2, W * r, H * r, 0, 0, W, H); } catch (_) {}
      }
      if (snapPending) {
        snapPending = false;
        try {
          const c = document.createElement("canvas"); c.width = 480; c.height = Math.round(480 * dom.height / dom.width) || 270;
          c.getContext("2d").drawImage(dom, 0, 0, c.width, c.height); filterPixels(c);
          pset.photos.unshift(c.toDataURL("image/jpeg", 0.72)); if (pset.photos.length > 9) pset.photos.length = 9; saveP();
          const fl = host.querySelector(".gph-cam"); if (fl) { fl.classList.remove("flash"); void fl.offsetWidth; fl.classList.add("flash"); }
          const th = host.querySelector(".gph-thumb"); if (th) th.innerHTML = `<img src="${pset.photos[0]}" alt="">`;
          tone([1800], 0.04, 0.05);
        } catch (e) { toast("camera", "Camera", "Couldn't save that photo."); }
      }
    }
    function phoneGallery() {
      show("gallery", bar("Gallery") + (pset.photos.length
        ? `<div class="gph-photos">${pset.photos.map((u, i) => `<button class="gph-ph" data-nav data-i="${i}"><img src="${u}" alt=""></button>`).join("")}</div>`
        : `<div class="gph-empty">${svg("gallery", 40)}<div>No photos yet.</div><small>Open Camera and tap the shutter.</small></div>`));
      gphScreen.querySelectorAll(".gph-ph").forEach((b) => b.onclick = () => { photoIdx = +b.dataset.i; phonePhoto(); });
    }
    function phonePhoto() {
      const u = pset.photos[photoIdx]; if (!u) return phoneGallery();
      show("photo", bar("Photo", `<button class="gph-del" data-nav>Delete</button>`) + `<div class="gph-photo"><img src="${u}" alt=""></div>`);
      gphScreen.querySelector(".gph-del").onclick = () => { pset.photos.splice(photoIdx, 1); saveP(); phoneGallery(); };
    }

    // ---- maps ----
    let mapZoom = 0.7;
    function drawPhoneMap() {
      const cv = host.querySelector("#gph-map"); if (!cv) return; const g = cv.getContext("2d"); const W = cv.width, H = cv.height, sc = mapZoom;
      g.clearRect(0, 0, W, H); g.fillStyle = "#1d2733"; g.fillRect(0, 0, W, H);
      g.save(); g.translate(W / 2, H / 2);
      g.strokeStyle = "rgba(255,255,255,.05)"; g.lineWidth = 1;
      for (let k = -300; k <= 300; k += 20) { g.beginPath(); g.moveTo((k - player.pos.x) * sc, -H); g.lineTo((k - player.pos.x) * sc, H); g.stroke(); g.beginPath(); g.moveTo(-W, (k - player.pos.z) * sc); g.lineTo(W, (k - player.pos.z) * sc); g.stroke(); }
      buildings.forEach((b) => { g.fillStyle = "#3a4a5c"; g.fillRect((b.x - player.pos.x) * sc - b.hw * sc, (b.z - player.pos.z) * sc - b.hd * sc, b.hw * 2 * sc, b.hd * 2 * sc); });
      vehicles.forEach((v) => { if (v === inCar) return; g.fillStyle = "#f8fafc"; g.fillRect((v.pos.x - player.pos.x) * sc - 3, (v.pos.z - player.pos.z) * sc - 3, 6, 6); });
      pickups.forEach((pu) => { if (pu.got) return; g.fillStyle = puCss(pu.key); g.beginPath(); g.arc((pu.spot.x - player.pos.x) * sc, (pu.spot.z - player.pos.z) * sc, 4.5, 0, 7); g.fill(); });
      npcs.forEach((n) => { if (!n.alive) return; g.fillStyle = "#94a3b8"; g.fillRect((n.grp.position.x - player.pos.x) * sc - 1.5, (n.grp.position.z - player.pos.z) * sc - 1.5, 3, 3); });
      const blink = Math.floor(nowMs() / 300) % 2;
      if (wanted > 0 && !heat.seen) { g.fillStyle = blink ? "rgba(239,68,68,.25)" : "rgba(59,130,246,.25)"; g.beginPath(); g.arc((heat.last.x - player.pos.x) * sc, (heat.last.z - player.pos.z) * sc, zoneR() * sc, 0, 7); g.fill(); }
      if (route.length > 1) { g.strokeStyle = "#d946ef"; g.lineWidth = 3; g.lineJoin = "round"; g.beginPath(); route.forEach((q, i) => { const x = (q[0] - player.pos.x) * sc, y = (q[1] - player.pos.z) * sc; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke(); }
      if (wp) { g.fillStyle = "#d946ef"; g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc((wp.x - player.pos.x) * sc, (wp.z - player.pos.z) * sc, 5, 0, 7); g.fill(); g.stroke(); }
      vehicles.forEach((v) => { if (v.ai && v.ai.kind === "police") { g.fillStyle = blink ? "#3b82f6" : "#ef4444"; g.fillRect((v.pos.x - player.pos.x) * sc - 4, (v.pos.z - player.pos.z) * sc - 4, 8, 8); } });
      cops.forEach((c) => { if (c.dead) return; g.fillStyle = blink ? "#3b82f6" : "#ef4444"; g.beginPath(); g.arc((c.grp.position.x - player.pos.x) * sc, (c.grp.position.z - player.pos.z) * sc, 3.5, 0, 7); g.fill(); });
      g.rotate(-player.yaw + Math.PI); g.fillStyle = "#38bdf8"; g.strokeStyle = "#fff"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -8); g.lineTo(-5.5, 6); g.lineTo(0, 3); g.lineTo(5.5, 6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }

    // ---- jobs ----
    const JOBS = [
      { id: "gun", name: "Find the magnum", tip: "Follow the yellow ring on Maps.", pay: 500, done: () => pickups.some((p) => p.key === "revolver" && p.got) },
      { id: "nade", name: "Stock up on grenades", tip: "Green ring on Maps.", pay: 300, done: () => pickups.some((p) => p.key === "grenade" && p.got) },
      { id: "car", name: "Take a car", tip: "Walk up to a car and press E or ENTER.", pay: 400, done: () => stats.car },
      { id: "fly", name: "Take to the skies", tip: "Fly a Skylark from the airport above 100 ft.", pay: 750, done: () => !!stats.flew },
      { id: "heat", name: "Shake off 3 stars", tip: "Get 3 stars, then lose them.", pay: 1000, done: () => stats.maxWanted >= 3 && wanted === 0 },
    ];

    // ---- courier runs: a timed drive to a random place, paid by distance ----
    let courier = null;
    function startCourier() {
      const far = places().filter((p) => Math.hypot(p.x - player.pos.x, p.z - player.pos.z) > 70);
      const p = far[Math.floor(Math.random() * far.length)] || places()[1];
      const L = (() => { const r = planRoute(player.pos.x, player.pos.z, p.x, p.z); let n = 0; for (let i = 1; i < r.length; i++) n += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]); return n; })();
      const time = Math.round(L / 11 + 25), pay = Math.round((120 + L * 1.1) / 10) * 10;
      courier = { to: p.name, pay, time };
      setWaypoint(p.x, p.z, p.name); wp.timer = time; wp.onArrive = () => endCourier(true);
      addMsg("Dispatch", "Package for " + p.name + ". You've got " + time + " seconds. " + money(pay) + " if it's on time.");
    }
    function endCourier(ok, why) {
      if (!courier) return; const c = courier; courier = null;
      if (wp && wp.onArrive) setWaypoint(null);
      if (ok) {
        const left = Math.max(0, courierLeft), tip = Math.round(left * 4 / 10) * 10, total = c.pay + tip;
        pset.courierRuns = (pset.courierRuns || 0) + 1; pset.courierBest = Math.max(pset.courierBest || 0, tip);
        setCash(ps.cash + total, "Courier · " + c.to); addMsg("Dispatch", "Delivered to " + c.to + " with " + Math.round(left) + "s to spare. " + money(c.pay) + (tip ? " + " + money(tip) + " tip" : "") + " sent.");
      } else addMsg("Dispatch", why || "Too slow. The customer cancelled. No pay this time.");
    }
    let courierLeft = 0;
    function updateCourier(dt) {
      if (!courier || !wp || wp.timer == null) return;
      wp.timer -= dt; courierLeft = wp.timer;
      if (wp.timer <= 0) endCourier(false);
    }

    // ======== more phone apps (original names and designs) ========
    if (!pset.fit) pset.fit = { dist: 0, run: 0, kicks: 0, shots: 0, hits: 0, eaten: 0 };
    if (!pset.homes) pset.homes = {}; if (!pset.social) pset.social = { follow: {}, like: {} };
    if (pset.savings == null) pset.savings = 0; if (!pset.ringtone) pset.ringtone = "classic"; if (!pset.filter) pset.filter = "none";
    let fitSaveT = 0;
    function fitAdd(k, n) { pset.fit[k] = (pset.fit[k] || 0) + n; if (nowMs() - fitSaveT > 5000) { fitSaveT = nowMs(); saveP(); } }
    function fitTrack(meters, isRun) { fitAdd("dist", meters); if (isRun) fitAdd("run", meters); }
    const LV = { strength: [0, 10, 30, 60, 100], cardio: [0, 300, 1000, 2500, 5000], focus: [0, 3, 10, 25, 50] };
    function level(kind, v) { const t = LV[kind]; let l = 0; for (let i = 1; i < t.length; i++) if (v >= t[i]) l = i; const next = t[l + 1]; return { l, pct: next ? (v - t[l]) / (next - t[l]) : 1, next }; }
    const cardioBoost = () => 1 + 0.05 * level("cardio", pset.fit.run).l;          // fitter = faster sprint
    const burned = () => Math.round(1800 + pset.fit.dist * 0.07 + pset.fit.kicks * 0.6);
    const calBal = () => Math.round(pset.fit.eaten - burned() + 1800);

    // ---- CarScan: what the car you're near is really like ----
    function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function carInfo(v) {
      if (v.info) return v.info;
      const h = hashStr(v.name + vehicles.indexOf(v)), value = Math.round((18000 + v.maxSpeed * v.maxSpeed * 55) / 500) * 500;
      const locked = (h & 1) === 1, alarm = (h & 2) === 2 || v.maxSpeed > 50, tracker = v.maxSpeed > 50 || (h & 4) === 4;
      const score = (locked ? 1 : 0) + (alarm ? 1 : 0) + (tracker ? 2 : 0);
      return (v.info = { locked, alarm, tracker, value, reg: Math.round(value * 0.045), plate: (h % 9000 + 1000) + "-" + String.fromCharCode(65 + (h >>> 8) % 26, 65 + (h >>> 13) % 26, 65 + (h >>> 18) % 26), risk: score >= 3 ? "Hard" : score >= 2 ? "Medium" : "Easy" });
    }
    function carStolen(v) {
      if (v.owned) return; const i = carInfo(v);
      if (i.alarm && !v.alarmed) { v.alarmed = true; addWanted(1); toast("carscan", "Car alarm", "The " + v.name + "'s alarm went off."); }
      if (i.tracker && !v.tracked) { v.tracked = true; setTimeout(() => { if (inCar === v && !torn) { addWanted(1); toast("carscan", "Tracker", "The owner's tracker led police to you."); } }, 15000); }
    }
    // ---- Ride: destinations around the city (nudged off buildings) ----
    function openSpot(x, z) { const ap = inAirport(x, z) && x > 152; for (let r = 0; r < 40; r += 3) for (let a = 0; a < 6.28; a += 0.8) { const nx = ap ? clamp(x + Math.cos(a) * r, 154, AP.x1 - 4) : clamp(x + Math.cos(a) * r, -140, 140), nz = ap ? clamp(z + Math.sin(a) * r, AP.z0 + 4, AP.z1 - 4) : clamp(z + Math.sin(a) * r, -140, 140); if (!nearestBlocked(nx, nz) && !nearestBlocked(nx + 1.5, nz) && !nearestBlocked(nx - 1.5, nz)) return [nx, nz]; } return [0, 8]; }
    let PLACES = null;
    const places = () => PLACES || (PLACES = [["Downtown", 0, 8, "Center"], ["North End", 0, -110, "North"], ["South Pier", 0, 110, "Waterfront"], ["East Market", 110, 0, "East"], ["West Docks", -110, 0, "West"], ["Hilltop", 90, -90, "Uptown"], ["Old Town", -90, 90, "Historic"], ["Airport", 300, -12, "Harbor County Airport"], ["Home", -44, 33, "12 Palm Court"]].map((p) => { const s = openSpot(p[1], p[2]); return { name: p[0], x: s[0], z: s[1], area: p[3] }; }));
    let rideTo = null, rideType = "standard";
    const rideFt = (p) => Math.round(Math.hypot(p.x - player.pos.x, p.z - player.pos.z) * 3.28);
    const rideCost = (p) => Math.max(6, Math.round((4 + rideFt(p) * 0.012) * (rideType === "premium" ? 1.8 : 1)));
    function doRide(p) {
      const cost = rideCost(p);
      if (wanted) return toast("ride", "Ride", "No driver will pick you up with the police on your tail.");
      if (ps.cash < cost) return toast("ride", "Ride", "Not enough cash for this ride.");
      setCash(ps.cash - cost, "Ride to " + p.name); togglePhone(false);
      if (inCar) toggleCar();
      const ov = document.createElement("div"); ov.className = "gph-ride-ov"; ov.innerHTML = `<div>${svg("ride", 40)}<b>Riding to ${escP(p.name)}…</b><small>${rideType === "premium" ? "Premium" : "Standard"} ride</small></div>`; host.appendChild(ov);
      requestAnimationFrame(() => ov.classList.add("on"));
      if (courier) endCourier(false, "You took a ride instead of delivering it yourself. No pay.");
      setTimeout(() => { player.pos.set(p.x, 0, p.z); if (wp && Math.hypot(wp.x - p.x, wp.z - p.z) < 12) setWaypoint(null); }, 900);
      setTimeout(() => { ov.classList.remove("on"); setTimeout(() => ov.remove(), 500); addMsg("Ride", "Thanks for riding! You were dropped off at " + p.name + ". " + money(cost) + " charged."); }, 2200);
    }
    // ---- Homes: garages for sale ----
    const HOMES = [
      { id: "harbor", name: "Harbor Road Garage", price: 9500, spots: 1, area: "Dockside", sky: "#7cc4f5", wall: "#8b95a1", door: "#5b636e" },
      { id: "palm", name: "Palm Lane Lockup", price: 14000, spots: 2, area: "East Market", sky: "#f9b48a", wall: "#c9a27e", door: "#7a5a3c" },
      { id: "loft", name: "Skyline Car Loft", price: 38000, spots: 4, area: "Downtown", sky: "#9db7ff", wall: "#3f4a5a", door: "#1f2630" },
      { id: "sunset", name: "Sunset Storage Unit", price: 6200, spots: 1, area: "South Pier", sky: "#ff9a8b", wall: "#d8d2c4", door: "#8a8170" },
      { id: "hill", name: "Hilltop Twin Garage", price: 21500, spots: 2, area: "Hilltop", sky: "#a5e1c9", wall: "#e2e8f0", door: "#64748b" },
    ];
    const garageArt = (h) => `<svg viewBox="0 0 220 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sk${h.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${h.sky}"/><stop offset="1" stop-color="#fff8"/></linearGradient></defs><rect width="220" height="120" fill="url(#sk${h.id})"/><ellipse cx="40" cy="70" rx="40" ry="22" fill="#2f6b3c" opacity=".8"/><ellipse cx="190" cy="66" rx="36" ry="24" fill="#2f6b3c" opacity=".7"/><rect y="96" width="220" height="24" fill="#c9c2b6"/><path d="M48 52 L110 30 L172 52 L172 98 L48 98Z" fill="${h.wall}"/><path d="M44 54 L110 28 L176 54" fill="none" stroke="#fff" stroke-width="3"/>${h.spots > 1 ? `<rect x="58" y="62" width="48" height="36" fill="${h.door}"/><rect x="114" y="62" width="48" height="36" fill="${h.door}"/>` : `<rect x="78" y="58" width="64" height="40" fill="${h.door}"/>`}<g stroke="#0002">${[66, 72, 78, 84, 90].map((y) => `<line x1="56" x2="164" y1="${y}" y2="${y}"/>`).join("")}</g></svg>`;
    let homeIdx = 0;
    const spotsOwned = () => HOMES.reduce((n, h) => n + (pset.homes[h.id] ? h.spots : 0), 0);
    // ---- Buzz: a social feed ----
    const POSTS = [
      { id: "p1", who: "beachbum_kai", col: "#f59e0b", art: ["#fde68a", "#f97316", "🌅"], cap: "golden hour on the pier never misses", likes: 412, com: 18 },
      { id: "p2", who: "harborpost", col: "#ef4444", art: ["#bfdbfe", "#1d4ed8", "🚓"], cap: "Traffic alert: heavy police presence downtown this afternoon.", likes: 96, com: 41 },
      { id: "p3", who: "gymrat.jo", col: "#22c55e", art: ["#bbf7d0", "#15803d", "🏋️"], cap: "leg day. send help. or snacks.", likes: 233, com: 12 },
      { id: "p4", who: "tacos_n_more", col: "#e11d48", art: ["#fecdd3", "#be123c", "🌮"], cap: "Two-for-one Tuesdays are BACK 🔥", likes: 1290, com: 77 },
      { id: "p5", who: "speedqueen", col: "#8b5cf6", art: ["#ddd6fe", "#6d28d9", "🏎️"], cap: "someone keep their supercar parked downtown with the keys in it?? asking for a friend", likes: 3021, com: 204 },
      { id: "p6", who: "catsofthecity", col: "#0ea5e9", art: ["#bae6fd", "#0369a1", "🐈"], cap: "Mr. Whiskers has claimed the hood of a stranger's car.", likes: 5402, com: 310 },
    ];
    const postArt = (a) => `<div class="gph-post-art" style="background:linear-gradient(150deg,${a[0]},${a[1]})"><span>${a[2]}</span></div>`;
    // ---- Weather (changes by day) ----
    function weatherData() {
      const d = new Date(), seed = hashStr(d.toDateString()), base = 74 + (seed % 9), hr = d.getHours();
      const cond = (k) => ((seed >> k) % 5 === 0 ? "cloud" : (seed >> k) % 7 === 0 ? "rain" : "sun");
      const hours = []; for (let i = 0; i < 5; i++) { const h = (hr + i + 1) % 24; hours.push({ h: (h % 12 || 12) + (h < 12 ? "am" : "pm"), t: Math.round(base + 4 * Math.sin((h - 9) / 24 * 6.28) - (h > 19 || h < 6 ? 6 : 0)), c: h > 19 || h < 6 ? "moon" : cond(i + 2) }); }
      return { now: Math.round(base + 3 * Math.sin((hr - 9) / 24 * 6.28)), c: hr > 19 || hr < 6 ? "moon" : cond(1), hours, today: [base + 5, base - 6], tomorrow: [base + 4 - (seed % 3), base - 7], tc: ["sun", "cloud", "sun", "rain", "cloud"][(seed >> 5) % 5], sunset: "6:" + String(5 + (seed % 20)).padStart(2, "0") + " PM" };
    }
    const WX = {
      sun: '<circle cx="12" cy="12" r="4.5" fill="#fbbf24"/><g stroke="#fbbf24" stroke-width="2" stroke-linecap="round"><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></g>',
      cloud: '<circle cx="9" cy="9" r="3.5" fill="#fbbf24"/><path d="M7 19h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A3 3 0 0 0 7 19z" fill="#f1f5f9"/>',
      rain: '<path d="M7 15h10a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.2A3 3 0 0 0 7 15z" fill="#e2e8f0"/><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" stroke="#60a5fa" stroke-width="2" stroke-linecap="round"/>',
      moon: '<path d="M16 3a8 8 0 1 0 5 13A7 7 0 0 1 16 3z" fill="#e2e8f0"/>',
    };
    const wx = (c, s) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}">${WX[c]}</svg>`;
    const RINGS = { classic: [440, 480, 440, 480], chirp: [1200, 900, 1200, 900], marimba: [523, 659, 784, 1046], retro: [660, 660, 880, 660] };
    // ---- camera extras: selfie, filters, poses ----
    let camSelfie = false;
    const FILTERS = { none: "none", mono: "grayscale(1)", warm: "sepia(.35) saturate(1.3)", vivid: "saturate(1.7) contrast(1.1)", noir: "grayscale(1) contrast(1.5) brightness(.9)" };
    function filterPixels(c) {
      const f = pset.filter; if (f === "none") return;
      const g = c.getContext("2d"), im = g.getImageData(0, 0, c.width, c.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) {
        let r = d[i], gg = d[i + 1], b = d[i + 2]; const y = 0.3 * r + 0.59 * gg + 0.11 * b;
        if (f === "mono") r = gg = b = y;
        else if (f === "noir") { const v = clamp((y - 128) * 1.5 + 118, 0, 255); r = gg = b = v; }
        else if (f === "warm") { r = Math.min(255, r * 1.1 + 12); gg = Math.min(255, gg * 1.02 + 4); b = b * 0.85; }
        else if (f === "vivid") { r = clamp(y + (r - y) * 1.7, 0, 255); gg = clamp(y + (gg - y) * 1.7, 0, 255); b = clamp(y + (b - y) * 1.7, 0, 255); }
        d[i] = r; d[i + 1] = gg; d[i + 2] = b;
      }
      g.putImageData(im, 0, 0);
    }
    function selfieCamera() {
      if (!(phoneOpen && phoneView === "camera" && camSelfie) || inCar || inPlane || cine.active) return false;
      const f = player.yaw; camera.position.set(player.pos.x + Math.sin(f) * 4.6, 4.3, player.pos.z + Math.cos(f) * 4.6);
      camera.lookAt(player.pos.x, 3.5, player.pos.z); return true;
    }

    // ---- BuckMe: send and request money with your contacts ----
    const BUCK = {
      Mom: { col: "#ec4899", max: 60, yes: 0.75, ok: ["Here you go, sweetie. Spend it wisely! 💕", "Fine. But you owe me a phone call.", "Sent. Did you eat today?"], no: ["Money doesn't grow on trees, honey.", "Ask me after you clean your room.", "Not this time. I love you though!"], thx: ["You didn't have to do that! Thank you ❤️", "My kid is the best kid.", "Aww. I'm buying myself a coffee with this."] },
      Kira: { col: "#f97316", max: 40, yes: 0.5, ok: ["ugh fine. you owe me a smoothie", "sent 💸 don't make it weird", "only because you drove me to the beach"], no: ["lol no", "I'm broke too!!", "ask Dex, he's always got cash"], thx: ["wait really?? ty!!", "omg smoothie money 🥤", "you're the best (don't tell anyone I said that)"] },
      Dex: { col: "#22c55e", max: 150, yes: 0.4, ok: ["Consider it an advance. Don't make me regret it.", "Sent. Now go earn it back.", "You're lucky I'm in a good mood."], no: ["I'm not a bank, kid.", "Do a job for me first.", "Nope. Try again later."], thx: ["Huh. Didn't see that coming. Thanks.", "Respect. I'll remember this.", "Keep it up and you'll get the good jobs."] },
    };
    const NOTES = ["🍕 Pizza", "⛽ Gas", "🎮 Games", "🎁 Gift", "🥤 Smoothie", "🏖️ Beach"];
    let buckWho = null, buckAmt = 20, buckNote = 0;
    const buckFeed = () => pset.buck || (pset.buck = []);
    function buckLog(who, a, note, kind) { const f = buckFeed(); f.unshift({ who, a, note, kind, at: Date.now() }); if (f.length > 20) f.length = 20; saveP(); }
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    function buckSend(who, amt) {
      if (ps.cash < amt) { toast("buckme", "BuckMe", "Not enough cash. You have " + money(ps.cash) + "."); return false; }
      setCash(ps.cash - amt, "BuckMe · to " + who); buckLog(who, -amt, NOTES[buckNote], "sent");
      const k = pset.buckLove || (pset.buckLove = {}); k[who] = (k[who] || 0) + amt; saveP();
      tone([660, 990, 1320], 0.08, 0.05); toast("buckme", "Sent " + money(amt), "to " + who + " · " + NOTES[buckNote]);
      setTimeout(() => { if (!torn) addMsg(who, pick(BUCK[who].thx)); }, 2500);
      return true;
    }
    function buckRequest(who, amt) {
      const cd = pset.buckCd || (pset.buckCd = {}), wait = (cd[who] || 0) - Date.now();
      if (wait > 0) { toast("buckme", "BuckMe", who + " needs a break. Try again in " + Math.ceil(wait / 60000) + " min."); return false; }
      cd[who] = Date.now() + 3 * 60000; saveP();
      const b = BUCK[who], love = (pset.buckLove || {})[who] || 0, cap = b.max + Math.min(200, Math.floor(love / 2));
      const yes = amt <= cap && Math.random() < Math.min(0.95, b.yes + love / 1000);
      buckLog(who, 0, NOTES[buckNote], "asked " + money(amt));
      toast("buckme", "Request sent", "Asked " + who + " for " + money(amt));
      setTimeout(() => {
        if (torn) return;
        if (yes) { setCash(ps.cash + amt, "BuckMe · from " + who); buckLog(who, amt, NOTES[buckNote], "got"); tone([523, 784, 1046], 0.09, 0.05); addMsg(who, pick(b.ok)); }
        else { buckLog(who, 0, "", "declined"); addMsg(who, amt > cap ? "That's way too much! Ask for less." : pick(b.no)); }
        if (phoneOpen && (phoneView === "buckme" || phoneView === "buckpay")) phoneApp(phoneView === "buckpay" ? "buckpay" : "buckme");
      }, 3000 + Math.random() * 2500);
      return true;
    }
    const EXTRA = {
      buckme() {
        const f = buckFeed(), when = (t) => new Date(t).toLocaleString("en-US", { hour: "numeric", minute: "2-digit" });
        const html = bar("BuckMe") + `<div class="gph-card buck"><small>BuckMe balance</small><b>${money(ps.cash)}</b><span>Send or ask friends for money</span></div>
          <div class="gph-sec">Friends</div><div class="buck-friends">${Object.keys(BUCK).map((w) => `<button class="buck-fr" data-nav data-buck="${w}"><span class="gph-av" style="background:${BUCK[w].col}">${w[0]}</span>${w}</button>`).join("")}</div>
          <div class="gph-sec">Activity</div>` + (f.length ? f.map((t) => `<div class="gph-tx" data-nav><span>${t.kind === "sent" ? "You paid " + escP(t.who) : t.kind === "got" ? escP(t.who) + " paid you" : t.kind === "declined" ? escP(t.who) + " said no" : "You " + escP(t.kind) + " from " + escP(t.who)}<small>${escP(t.note || "")} ${when(t.at)}</small></span>${t.a ? `<b class="${t.a < 0 ? "neg" : "pos"}">${t.a < 0 ? "−" : "+"}${money(Math.abs(t.a))}</b>` : `<b>·</b>`}</div>`).join("") : `<div class="gph-empty small">No activity yet. Tap a friend to send or ask for money.</div>`);
        show("buckme", html, true);
        gphScreen.querySelectorAll("[data-buck]").forEach((b) => b.onclick = () => { buckWho = b.dataset.buck; EXTRA.buckpay(); });
      },
      buckpay() {
        const w = buckWho || "Mom", b = BUCK[w], cd = ((pset.buckCd || {})[w] || 0) - Date.now();
        const html = bar("Pay " + w) + `<div class="buck-who"><span class="gph-av" style="background:${b.col}">${w[0]}</span><b>${w}</b></div>
          <div class="buck-amt">${money(buckAmt)}</div>
          <div class="buck-chips">${[5, 20, 50, 100, 250].map((a) => `<button class="buck-chip ${a === buckAmt ? "on" : ""}" data-nav data-amt="${a}">$${a}</button>`).join("")}</div>
          <div class="buck-chips notes">${NOTES.map((n, i) => `<button class="buck-chip ${i === buckNote ? "on" : ""}" data-nav data-note="${i}">${n}</button>`).join("")}</div>
          <div class="buck-btns"><button class="buck-go ask" data-nav data-do="ask" ${cd > 0 ? "disabled" : ""}>${cd > 0 ? "Wait " + Math.ceil(cd / 60000) + "m" : "Request"}</button><button class="buck-go" data-nav data-do="pay">Pay</button></div>`;
        show("buckpay", html, true);
        gphScreen.querySelectorAll("[data-amt]").forEach((x) => x.onclick = () => { buckAmt = +x.dataset.amt; EXTRA.buckpay(); });
        gphScreen.querySelectorAll("[data-note]").forEach((x) => x.onclick = () => { buckNote = +x.dataset.note; EXTRA.buckpay(); });
        gphScreen.querySelectorAll("[data-do]").forEach((x) => x.onclick = () => { const ok = x.dataset.do === "pay" ? buckSend(w, buckAmt) : buckRequest(w, buckAmt); if (ok) EXTRA.buckme(); });
      },
      carscan() {
        const near = vehicles.map((v) => ({ v, d: v.pos.distanceTo(player.pos) })).filter((x) => x.v !== inCar).sort((a, b) => a.d - b.d);
        const t = near[0] && near[0].d < 14 ? near[0].v : null;
        let html = bar("CarScan");
        if (t) {
          const i = carInfo(t), yes = (b, good) => `<b class="${b === good ? "ok" : "warn"}">${b ? "Yes" : "No"}</b>`;
          html += `<div class="gph-scan"><div class="gph-scan-hd">${svg("carscan", 22)}<span><b>${escP(t.name)}</b><small>Plate ${i.plate}</small></span><em class="r-${i.risk.toLowerCase()}">${i.risk}</em></div>
            <div class="gph-scan-row"><span>Doors</span><b class="${i.locked ? "warn" : "ok"}">${i.locked ? "Locked" : "Unlocked"}</b></div>
            <div class="gph-scan-row"><span>Alarm</span>${yes(i.alarm, false)}</div>
            <div class="gph-scan-row"><span>Tracker</span>${yes(i.tracker, false)}</div>
            <div class="gph-scan-row"><span>Value</span><b>${money(i.value)}</b></div>
            <div class="gph-scan-row"><span>Registration</span><b>${money(i.reg)}/yr</b></div>
            <div class="gph-scan-tip">${t.ai ? (t.ai.kind === "police" ? "Police cruiser. Stealing it gets you 2 stars. " : "Someone's driving it. Taking it is carjacking. ") : ""}${t.owned ? "This one's yours. No alarm will go off." : i.alarm ? "Taking it sets off the alarm (+1 star)." : "Quiet car. Nobody will notice."}${!t.owned && i.tracker ? " The tracker tips off police after 15 seconds of driving." : ""}</div></div>`;
        } else html += `<div class="gph-empty">${svg("carscan", 40)}<div>No car in range.</div><small>Walk up to a parked car to scan it.</small></div>`;
        html += `<div class="gph-sec">Nearby</div>` + (near.length ? near.slice(0, 5).map((x) => `<div class="gph-tx" data-nav><span>${escP(x.v.name)}<small>${carInfo(x.v).risk} to take</small></span><b>${Math.round(x.d * 3.28)} ft</b></div>`).join("") : `<div class="gph-empty small">No cars around.</div>`);
        show("carscan", html, true);
      },
      valet() {
        show("valet", bar("Valet") + `<div class="gph-sub">My vehicles · ${spotsOwned() ? spotsOwned() + " garage spot" + (spotsOwned() > 1 ? "s" : "") : "no garage yet"}</div>` +
          (vehicles.some((v) => !v.ai) ? vehicles.map((v, i) => v.ai ? "" : `<div class="gph-veh ${v === inCar ? "on" : ""}"><span class="gph-veh-ic">${svg("valet", 20)}</span><span class="gph-inm">${escP(v.name)}<small>${v === inCar ? "You're driving it" : Math.round(v.pos.distanceTo(player.pos) * 3.28) + " ft away"}</small></span>${v === inCar ? "" : `<button class="gph-pay" data-nav data-veh="${i}">Deliver $100</button>`}</div>`).join("") : `<div class="gph-empty">No vehicles yet.</div>`), true);
        gphScreen.querySelectorAll("[data-veh]").forEach((b) => b.onclick = () => {
          const v = vehicles[+b.dataset.veh]; if (!v) return;
          if (ps.cash < 100) return toast("valet", "Valet", "Delivery costs $100.");
          const side = player.yaw + Math.PI / 2; let x = player.pos.x + Math.sin(side) * 4.5, z = player.pos.z + Math.cos(side) * 4.5;
          if (nearestBlocked(x, z)) { x = player.pos.x - Math.sin(side) * 4.5; z = player.pos.z - Math.cos(side) * 4.5; }
          v.pos.set(x, 0, z); v.yaw = player.yaw; v.speed = 0; v.g.position.set(x, 0, z); v.g.rotation.y = v.yaw; v.owned = true;
          setCash(ps.cash - 100, "Valet · " + v.name); addMsg("Valet", "Your " + v.name + " has been delivered. It's parked right beside you."); EXTRA.valet();
        });
      },
      ride() {
        const ps2 = places();
        if (!rideTo) {
          show("ride", bar("Ride") + `<div class="gph-sub">Where to?</div>` + (wp ? `<button class="gph-item" data-nav data-pl="wp"><span class="gph-av" style="background:#d946ef">${svg("map", 16)}</span><span class="gph-inm">${escP(wp.label)}<small>Your map pin · ${rideFt(wp).toLocaleString("en-US")} ft</small></span><span class="gph-chev">›</span></button>` : "") + ps2.map((p, i) => `<button class="gph-item" data-nav data-pl="${i}"><span class="gph-av" style="background:#e11d48">${svg("map", 16)}</span><span class="gph-inm">${escP(p.name)}<small>${escP(p.area)} · ${rideFt(p).toLocaleString("en-US")} ft</small></span><span class="gph-chev">›</span></button>`).join(""));
          gphScreen.querySelectorAll("[data-pl]").forEach((b) => b.onclick = () => { rideTo = b.dataset.pl === "wp" ? { name: wp.label, x: wp.x, z: wp.z, area: "Map pin" } : ps2[+b.dataset.pl]; EXTRA.ride(); });
          return;
        }
        const p = rideTo;
        show("ride", bar("Trip details") + `<div class="gph-trip"><div class="gph-trip-row">${svg("map", 16)}<span><b>${escP(p.name)}</b><small>${escP(p.area)}</small></span><em>${rideFt(p).toLocaleString("en-US")} ft</em></div>
          <div class="gph-seg"><button data-nav data-rt="standard" class="${rideType === "standard" ? "on" : ""}">Standard</button><button data-nav data-rt="premium" class="${rideType === "premium" ? "on" : ""}">Premium</button></div>
          <div class="gph-trip-row"><span><small>Cost</small><b class="gph-cost">${money(rideCost(p))}</b></span><em>${rideType === "premium" ? "Leather seats, no small talk" : "Gets you there"}</em></div></div>
          <button class="gph-big" data-nav data-book>Book ride (${money(rideCost(p))})</button><button class="gph-big ghost" data-nav data-chg>Change destination</button>`);
        gphScreen.querySelectorAll("[data-rt]").forEach((b) => b.onclick = () => { rideType = b.dataset.rt; EXTRA.ride(); });
        gphScreen.querySelector("[data-book]").onclick = () => { const q = rideTo; rideTo = null; doRide(q); };
        gphScreen.querySelector("[data-chg]").onclick = () => { rideTo = null; EXTRA.ride(); };
        gphScreen.querySelector(".gph-back").onclick = () => { rideTo = null; EXTRA.ride(); };
      },
      homes() {
        const avail = HOMES.filter((h) => !pset.homes[h.id]).length; homeIdx = clamp(homeIdx, 0, HOMES.length - 1); const h = HOMES[homeIdx], own = !!pset.homes[h.id];
        show("homes", bar("Homes") + `<div class="gph-sub">${avail} propert${avail === 1 ? "y" : "ies"} available</div>
          <div class="gph-listing"><div class="gph-list-img">${garageArt(h)}<button class="gph-nav l" data-nav data-hm="-1" aria-label="Previous">‹</button><button class="gph-nav r" data-nav data-hm="1" aria-label="Next">›</button><div class="gph-dots">${HOMES.map((_, i) => `<i class="${i === homeIdx ? "on" : ""}"></i>`).join("")}</div>${own ? `<span class="gph-owned">OWNED</span>` : ""}</div>
          <div class="gph-list-body"><b>${escP(h.name)}</b><div class="gph-price">${money(h.price)}</div><div class="gph-meta">${svg("valet", 14)} ${h.spots} parking spot${h.spots > 1 ? "s" : ""}</div><div class="gph-meta">${svg("map", 14)} ${escP(h.area)}</div></div></div>
          ${own ? `<button class="gph-big ghost" disabled>You own this garage</button>` : `<button class="gph-big" data-nav data-buy>Buy for ${money(h.price)}</button>`}`, true);
        gphScreen.querySelectorAll("[data-hm]").forEach((b) => b.onclick = () => { homeIdx = (homeIdx + +b.dataset.hm + HOMES.length) % HOMES.length; EXTRA.homes(); });
        const buy = gphScreen.querySelector("[data-buy]");
        if (buy) buy.onclick = () => { if (ps.cash < h.price) return toast("homes", "Homes", "You need " + money(h.price - ps.cash) + " more."); pset.homes[h.id] = 1; setCash(ps.cash - h.price, "Bought " + h.name); addMsg("Homes", "Congrats! " + h.name + " is yours. " + h.spots + " more parking spot" + (h.spots > 1 ? "s" : "") + " for Valet."); EXTRA.homes(); };
        const img = gphScreen.querySelector(".gph-list-img"); let sx = null;
        img.addEventListener("pointerdown", (e) => { sx = e.clientX; }); img.addEventListener("pointerup", (e) => { if (sx != null && Math.abs(e.clientX - sx) > 30) { homeIdx = (homeIdx + (e.clientX < sx ? 1 : -1) + HOMES.length) % HOMES.length; EXTRA.homes(); } sx = null; });
      },
      fitness() {
        const f = pset.fit, s = level("strength", f.kicks), c = level("cardio", f.run), fo = level("focus", f.hits), bal = calBal();
        const cond = bal < -700 ? ["Hungry", "#f59e0b"] : bal > 900 ? ["Stuffed", "#f59e0b"] : health < 40 ? ["Hurt", "#ef4444"] : ["Healthy", "#22c55e"];
        const ringC = (pct, col, ic) => `<svg viewBox="0 0 44 44" width="52" height="52"><circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="5"/><circle cx="22" cy="22" r="18" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(pct * 113).toFixed(1)} 113" transform="rotate(-90 22 22)"/><text x="22" y="27" text-anchor="middle" font-size="13" fill="${col}">${ic}</text></svg>`;
        const card = (name, lv, col, ic, line) => `<div class="gph-fit" data-nav><span><b style="color:${col}">${name}</b><small>Level ${lv.l}/4</small><em>${line}</em></span>${ringC(lv.pct, col, ic)}</div>`;
        show("fitness", bar("Fitness") + `<div class="gph-fit-hd"><span><b>You</b><small style="color:${cond[1]}">${cond[0]}</small></span></div>` +
          card("Strength", s, "#f472b6", "♥", f.kicks + " kicks" + (s.next ? " · " + (s.next - f.kicks) + " to next level" : " · maxed")) +
          card("Cardio", c, "#34d399", "⚡", Math.round(f.run) + " m sprinted" + (c.next ? " · next at " + c.next + " m" : " · maxed") + (c.l ? " · +" + c.l * 5 + "% sprint speed" : "")) +
          card("Focus", fo, "#a78bfa", "◎", f.hits + " hits of " + f.shots + " shots" + (f.shots ? " (" + Math.round(f.hits / f.shots * 100) + "%)" : "")) +
          `<div class="gph-fit"><span><b style="color:#fbbf24">Nutrition</b><small>${burned().toLocaleString("en-US")} cal burned · ${Math.round(f.eaten + 1800).toLocaleString("en-US")} eaten</small><em>Balance ${bal > 0 ? "+" : ""}${bal.toLocaleString("en-US")} cal · walked ${Math.round(f.dist).toLocaleString("en-US")} m</em></span></div>
          <div class="gph-seg"><button data-nav data-eat="snack">Snack $8</button><button data-nav data-eat="meal">Meal $20</button></div>`, true);
        gphScreen.querySelectorAll("[data-eat]").forEach((b) => b.onclick = () => { const meal = b.dataset.eat === "meal", cost = meal ? 20 : 8; if (ps.cash < cost) return; f.eaten += meal ? 750 : 250; setCash(ps.cash - cost, meal ? "Food · Meal" : "Food · Snack"); if (meal) setHealth(health + 15); EXTRA.fitness(); });
      },
      buzz() {
        const so = pset.social, mine = pset.photos.length;
        show("buzz", bar("Buzz") + `<div class="gph-sub">Following ${Object.keys(so.follow).length} · ${mine} photo${mine === 1 ? "" : "s"} in your Gallery (private)</div>` + POSTS.map((p) => `<div class="gph-post">${postArt(p.art)}<div class="gph-post-b"><div class="gph-post-who"><span class="gph-av sm" style="background:${p.col}">${p.who[0].toUpperCase()}</span><b>@${p.who}</b><button class="gph-follow ${so.follow[p.who] ? "on" : ""}" data-nav data-fo="${p.who}">${so.follow[p.who] ? "Following" : "Follow"}</button></div><p>${escP(p.cap)}</p><div class="gph-post-meta"><button class="gph-like ${so.like[p.id] ? "on" : ""}" data-nav data-lk="${p.id}">${so.like[p.id] ? "♥" : "♡"} ${(p.likes + (so.like[p.id] ? 1 : 0)).toLocaleString("en-US")}</button><span>💬 ${p.com}</span></div></div></div>`).join(""), true);
        gphScreen.querySelectorAll("[data-fo]").forEach((b) => b.onclick = () => { const k = b.dataset.fo; if (so.follow[k]) delete so.follow[k]; else so.follow[k] = 1; saveP(); const y = gphScreen.scrollTop; EXTRA.buzz(); gphScreen.scrollTop = y; });
        gphScreen.querySelectorAll("[data-lk]").forEach((b) => b.onclick = () => { const k = b.dataset.lk; if (so.like[k]) delete so.like[k]; else so.like[k] = 1; saveP(); const y = gphScreen.scrollTop; EXTRA.buzz(); gphScreen.scrollTop = y; });
      },
      weather() {
        const w = weatherData();
        show("weather", `<div class="gph-wx">${bar("Weather")}<div class="gph-wx-loc">${svg("map", 14)} Harbor County</div>
          <div class="gph-wx-now"><span><small>Now</small><b>${w.now}°</b><em>${{ sun: "Clear", cloud: "Partly cloudy", rain: "Showers", moon: "Clear night" }[w.c]}</em></span>${wx(w.c, 70)}</div>
          <div class="gph-wx-hours">${w.hours.map((h) => `<div><small>${h.h}</small>${wx(h.c, 26)}<b>${h.t}°</b></div>`).join("")}</div>
          <div class="gph-wx-card"><div class="gph-wx-ttl">2-day forecast</div><div class="gph-wx-row"><span>Today</span>${wx(w.c === "moon" ? w.hours[0].c === "moon" ? "sun" : w.hours[0].c : w.c, 18)}<b>${w.today[0]}° / ${w.today[1]}°</b></div><div class="gph-wx-row"><span>Tomorrow</span>${wx(w.tc, 18)}<b>${w.tomorrow[0]}° / ${w.tomorrow[1]}°</b></div></div>
          <div class="gph-wx-card gph-wx-row"><span>Sunset</span><b>${w.sunset}</b></div></div>`);
      },
    };

    // ---- apps ----
    function phoneApp(id) {
      let html = "";
      if (EXTRA[id]) return EXTRA[id]();
      if (id === "phone" || id === "contacts") {
        show("phone", bar("Contacts") + CONTACTS.map((c) => `<button class="gph-item" data-nav data-call="${escP(c.name)}"><span class="gph-av" style="background:${c.col}">${escP(c.name[0])}</span><span class="gph-inm">${escP(c.name)}<small>${c.svc ? escP(c.svc) + " · " + money(c.price()) : escP(c.role)}</small></span><span class="gph-callic">${svg("phone", 16)}</span></button>`).join(""));
        gphScreen.querySelectorAll("[data-call]").forEach((it) => it.onclick = () => phoneCall(it.dataset.call));
        return;
      }
      if (id === "messages") {
        const names = Object.keys(pset.threads);
        show("messages", bar("Messages") + (names.length ? names.map((n) => { const t = pset.threads[n], last = t[t.length - 1], c = byName(n); return `<button class="gph-item" data-nav data-th="${escP(n)}"><span class="gph-av" style="background:${c ? c.col : "#64748b"}">${escP(n[0])}</span><span class="gph-inm">${escP(n)}<small>${escP(last ? last.t : "")}</small></span></button>`; }).join("") : `<div class="gph-empty">No messages.</div>`));
        pset.unread = 0; saveP();
        gphScreen.querySelectorAll("[data-th]").forEach((it) => it.onclick = () => phoneThread(it.dataset.th));
        return;
      }
      if (id === "camera") {
        const cap = (x) => x[0].toUpperCase() + x.slice(1);
        show("camera", `<div class="gph-cam"><canvas id="gph-vf" width="232" height="330" style="filter:${FILTERS[pset.filter]}"></canvas><div class="gph-cam-grid"></div>
          <div class="gph-cam-top"><button data-nav data-selfie class="${camSelfie ? "on" : ""}">${camSelfie ? "Selfie" : "Rear"} ⇄</button><button data-nav data-pose="wave">👋 Wave</button><button data-nav data-pose="nod">🙂 Nod</button></div>
          <div class="gph-filters">${Object.keys(FILTERS).map((f) => `<button data-nav data-flt="${f}" class="${pset.filter === f ? "on" : ""}">${cap(f)}</button>`).join("")}</div>
          <div class="gph-cam-ui"><button class="gph-back" data-nav aria-label="Back">‹</button><button class="gph-shutter" data-nav aria-label="Take photo"></button><button class="gph-thumb" data-nav aria-label="Gallery">${pset.photos[0] ? `<img src="${pset.photos[0]}" alt="">` : ""}</button></div></div>`, true);
        gphScreen.querySelector(".gph-shutter").onclick = () => { snapPending = true; };
        gphScreen.querySelector(".gph-thumb").onclick = phoneGallery;
        gphScreen.querySelector("[data-selfie]").onclick = () => { camSelfie = !camSelfie; phoneApp("camera"); };
        gphScreen.querySelectorAll("[data-pose]").forEach((b) => b.onclick = () => oneShot(b.dataset.pose));
        gphScreen.querySelectorAll("[data-flt]").forEach((b) => b.onclick = () => { pset.filter = b.dataset.flt; saveP(); phoneApp("camera"); });
        return;
      }
      if (id === "gallery") return phoneGallery();
      if (id === "map") {
        const dests = places().map((p, i) => ({ k: "p" + i, name: p.name, sub: p.area, x: p.x, z: p.z }))
          .concat(SHOP_PINS.filter((sp) => pickupSpots[sp.key]).map((sp) => ({ k: "s" + sp.key, name: sp.n, sub: "Shop", x: pickupSpots[sp.key].x, z: pickupSpots[sp.key].z })));
        show("map", bar("Maps", `<button class="gph-zm" data-nav data-z="-1">−</button><button class="gph-zm" data-nav data-z="1">+</button>`) +
          `<canvas id="gph-map" width="232" height="230"></canvas>` +
          (wp ? `<div class="gph-route"><span><i></i><b>${escP(wp.label)}</b><small>${Math.round(routeLen() * 3.28).toLocaleString("en-US")} ft by road</small></span><button data-nav data-wpclr>End</button></div>` : "") +
          `<button class="gph-big" data-nav data-full>Open full map</button><div class="gph-sec">Get directions</div>` +
          dests.map((d) => `<button class="gph-item" data-nav data-dst="${d.k}"><span class="gph-av" style="background:${wp && wp.label === d.name ? "#d946ef" : "#ea580c"}">${svg("map", 16)}</span><span class="gph-inm">${escP(d.name)}<small>${escP(d.sub)} · ${Math.round(Math.hypot(d.x - player.pos.x, d.z - player.pos.z) * 3.28).toLocaleString("en-US")} ft</small></span><span class="gph-chev">›</span></button>`).join(""), true);
        gphScreen.querySelectorAll(".gph-zm").forEach((b) => b.onclick = () => { mapZoom = clamp(mapZoom * (b.dataset.z > 0 ? 1.4 : 1 / 1.4), 0.25, 2.5); drawPhoneMap(); });
        gphScreen.querySelector("[data-full]").onclick = () => openMap(true);
        const clr = gphScreen.querySelector("[data-wpclr]"); if (clr) clr.onclick = () => { setWaypoint(null); phoneApp("map"); };
        gphScreen.querySelectorAll("[data-dst]").forEach((b) => b.onclick = () => { const d = dests.find((x) => x.k === b.dataset.dst); setWaypoint(d.x, d.z, d.name); toast("map", "Maps", "Route set to " + d.name + ". Follow the purple line."); phoneApp("map"); });
        drawPhoneMap(); return;
      }
      if (id === "bank") {
        html = bar("Bank") + `<div class="gph-card"><small>Checking · Coastline Bank</small><b>${money(ps.cash)}</b><span>•••• 4720</span></div><div class="gph-card sv"><small>Savings · safe from police fines</small><b>${money(pset.savings || 0)}</b><span>Deposit or withdraw at any ATM</span></div><div class="gph-sec">Recent activity</div>` +
          (pset.bank.length ? pset.bank.map((t) => `<div class="gph-tx" data-nav><span>${escP(t.t)}<small>${new Date(t.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small></span><b class="${t.a < 0 ? "neg" : "pos"}">${t.a < 0 ? "−" : "+"}${money(Math.abs(t.a))}</b></div>`).join("") : `<div class="gph-empty small">No activity yet. Finish a job to get paid.</div>`);
        return show("bank", html);
      }
      if (id === "news") {
        const killed = npcs.filter((n) => !n.alive).length;
        const items = [
          wanted ? ["Harbor Post", "#ef4444", "🚨", "Police chase " + wanted + "-star suspect through downtown"] : ["Harbor Post", "#ef4444", "🏙️", "Quiet day downtown as traffic flows freely"],
          killed ? ["City Daily", "#2563eb", "🚑", killed + " pedestrian" + (killed > 1 ? "s" : "") + " hurt in a string of street incidents"] : ["City Daily", "#2563eb", "☕", "Pier café named best brunch spot of the year"],
          ["Sports Desk", "#16a34a", "🦈", "Harbor Sharks win in overtime, 3–2"],
          ["Tech Wire", "#7c3aed", "📱", "Orbit phones get a wallpaper pack and new apps"],
          ["City Daily", "#2563eb", "🌴", "Beach cleanup this weekend: volunteers wanted"],
          ["Money Matters", "#ca8a04", "📈", "Garage prices climb as downtown parking dries up"],
        ];
        return show("news", bar("News") + items.map((x) => `<div class="gph-news" data-nav><span><b>${escP(x[3])}</b><small style="color:${x[1]}">● ${x[0]}</small></span><i style="background:linear-gradient(150deg,${x[1]}33,${x[1]})">${x[2]}</i></div>`).join(""));
      }
      if (id === "jobs") {
        const cj = courier, best = pset.courierBest || 0;
        const courierCard = cj
          ? `<div class="gph-job ready"><span class="gph-inm">Courier: deliver to ${escP(cj.to)}<small>${Math.max(0, Math.ceil(wp && wp.timer != null ? wp.timer : 0))}s left · follow the purple route</small></span><button class="gph-pay" data-nav data-cour="quit">Quit</button></div>`
          : `<div class="gph-job"><span class="gph-inm">Courier run<small>Get a package across town before the timer runs out. Pays more for longer trips.${pset.courierRuns ? " Done: " + pset.courierRuns + (best ? " · best tip " + money(best) : "") : ""}</small></span><button class="gph-pay" data-nav data-cour="go">Start</button></div>`;
        const storyCards = MISSIONS.map((m) => { const done = misDone(m.id), open = misOpen(m), act = mis && mis.m === m, c = CONTACT[m.who];
          return `<div class="gph-job ${act ? "ready" : done ? "claimed" : ""}"><span class="gph-inm"><span style="color:${c.css}">\u25CF</span> ${escP(m.name)}<small>${act ? "In progress" : done ? "Passed · replay for half pay" : open ? "From " + m.who + " · " + money(m.pay) : "Locked · finish " + escP((MISSIONS.find((q) => q.id === m.needs) || {}).name || "") + " first"}</small></span>${act ? `<button class="gph-pay" data-nav data-mis="quit">Quit</button>` : open ? `<button class="gph-pay" data-nav data-mis="gps:${m.id}">GPS</button>` : done && !mis ? `<button class="gph-pay" data-nav data-mis="play:${m.id}">Replay</button>` : ""}</div>`; }).join("");
        show("jobs", bar("Jobs") + `<div class="gph-sec">Story missions</div>` + storyCards + `<div class="gph-sec">Repeatable</div>` + courierCard + `<div class="gph-sec">One-time</div>` + JOBS.map((j) => { const claimed = !!pset.jobs[j.id], ok = j.done();
          return `<div class="gph-job ${claimed ? "claimed" : ok ? "ready" : ""}"><span class="gph-inm">${escP(j.name)}<small>${claimed ? "Paid" : ok ? "Done! Collect your pay." : escP(j.tip)}</small></span>${claimed ? `<span class="gph-pay done">✓</span>` : ok ? `<button class="gph-pay" data-nav data-job="${j.id}">${money(j.pay)}</button>` : `<span class="gph-pay off">${money(j.pay)}</span>`}</div>`; }).join(""));
        gphScreen.querySelectorAll("[data-job]").forEach((b) => b.onclick = () => { const j = JOBS.find((x) => x.id === b.dataset.job); if (!j || pset.jobs[j.id]) return; pset.jobs[j.id] = 1; setCash(ps.cash + j.pay, "Job · " + j.name); addMsg("Dispatch", "Nice work on \"" + j.name + "\". " + money(j.pay) + " sent to your account."); phoneApp("jobs"); });
        gphScreen.querySelectorAll("[data-mis]").forEach((b) => b.onclick = () => { const [a, id] = b.dataset.mis.split(":"), m = MISSIONS.find((q) => q.id === id);
          if (a === "quit") { failMission("You quit."); phoneApp("jobs"); return; }
          if (a === "gps" && m) { setWaypoint(m.at[0], m.at[1], m.name); togglePhone(false); return; }
          if (a === "play" && m) { togglePhone(false); startMission(m, true); } });
        const cbtn = gphScreen.querySelector("[data-cour]");
        if (cbtn) cbtn.onclick = () => { if (cbtn.dataset.cour === "go") startCourier(); else endCourier(false, "You dropped the package. No pay."); phoneApp("jobs"); };
        return;
      }
      if (id === "cheats") {
        const row = (k, label, on, sub) => `<button class="gph-item gph-tog" data-nav data-cheat="${k}"><span class="gph-inm">${label}<small>${sub}</small></span>${on == null ? "" : `<span class="gph-sw ${on ? "on" : ""}"><i></i></span>`}</button>`;
        show("cheats", bar("Cheats") + row("god", "God mode", cheat.god, "Nothing can hurt you") + row("ammo", "Infinite ammo", cheat.ammo, "Never run out") + row("clear", "Clear wanted level", null, "Police forget you") + row("cash", "Add $1,000", null, "Free money") + row("heal", "Full health", null, "Back to 100%"), true);
        gphScreen.querySelectorAll("[data-cheat]").forEach((b) => b.onclick = () => {
          const k = b.dataset.cheat;
          if (k === "god" || k === "ammo") cheat[k] = !cheat[k];
          if (k === "clear") { wanted = 0; wantedT = 0; updateStars(); }
          if (k === "cash") setCash(ps.cash + 1000, "Cheat · Add $1,000");
          if (k === "heal") setHealth(100);
          if (k === "god" && cheat.god) setHealth(100);
          toast("cheats", "Cheat activated", b.querySelector(".gph-inm").firstChild.textContent + (k === "god" || k === "ammo" ? (cheat[k] ? " on" : " off") : ""));
          phoneApp("cheats");
        });
        return;
      }
      if (id === "settings") {
        show("settings", bar("Settings") +
          `<button class="gph-item" data-nav data-set="gfx"><span class="gph-inm">Graphics<small>${engineLabel()}</small></span><span class="gph-chev">›</span></button>` +
          `<button class="gph-item gph-tog" data-nav data-set="sound"><span class="gph-inm">Sounds<small>Ringtone and alerts</small></span><span class="gph-sw ${pset.sound ? "on" : ""}"><i></i></span></button>` +
          `<button class="gph-item" data-nav data-set="cheats"><span class="gph-inm">Cheats<small>God mode, infinite ammo and more</small></span><span class="gph-chev">›</span></button>` +
          `<div class="gph-sec">Ringtone</div><div class="gph-seg wrap">${Object.keys(RINGS).map((r) => `<button data-nav data-ring="${r}" class="${pset.ringtone === r ? "on" : ""}">${r[0].toUpperCase() + r.slice(1)}</button>`).join("")}</div>` +
          `<div class="gph-sec">Wallpaper</div><div class="gph-walls">${WALLS.map((w, i) => `<button class="gph-wl ${i === pset.wall ? "on" : ""}" data-nav data-wall="${i}" style="background:${w.bg}" aria-label="${w.n}"><span>${w.n}</span></button>`).join("")}</div>` +
          `<div class="gph-sec">Cutscenes</div>${SCENE_ORDER.concat(MISSIONS.flatMap((m) => [m.id + "a", m.id + "b"]).filter(sceneSeen)).map((id) => `<button class="gph-item" data-nav data-scene="${id}"><span class="gph-inm">${SCENES[id].name}${/^m\d[ab]$/.test(id) ? (id.endsWith("a") ? " · start" : " · ending") : ""}<small>${sceneSeen(id) ? "Watch again" : "Not seen yet · watch now"}</small></span><span class="gph-chev">\u25B6</span></button>`).join("")}` +
          `<div class="gph-sec">Credits</div><div class="gph-credits">${CREDITS.map((c) => `<p><b>${escP(c[0])}</b> by ${escP(c[1])}<small>${escP(c[2])}</small></p>`).join("")}</div>`, true);
        gphScreen.querySelector('[data-set="gfx"]').onclick = () => { setQuality(QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]); phoneApp("settings"); };
        gphScreen.querySelector('[data-set="cheats"]').onclick = () => phoneApp("cheats");
        gphScreen.querySelectorAll("[data-scene]").forEach((b) => b.onclick = () => { togglePhone(false); playScene(b.dataset.scene, true); });
        gphScreen.querySelectorAll("[data-ring]").forEach((b) => b.onclick = () => { pset.ringtone = b.dataset.ring; saveP(); const was = pset.sound; pset.sound = true; ring(); pset.sound = was; phoneApp("settings"); });
        gphScreen.querySelector('[data-set="sound"]').onclick = () => { pset.sound = !pset.sound; saveP(); phoneApp("settings"); };
        gphScreen.querySelectorAll("[data-wall]").forEach((b) => b.onclick = () => { pset.wall = +b.dataset.wall; applyWall(); saveP(); phoneApp("settings"); });
        return;
      }
      phoneHome();
    }
    // what people text back (services stay in character; bots like Ride or Dispatch don't reply)
    const REPLIES = {
      Dex: { "Where are you?": "Under a car. Where else.", "Need help": "Call me. Texting doesn't fix engines.", "Thanks!": "Pay me and we're square.", def: ["Yeah?", "Busy. Call if it's about a car."] },
      "Dr. Reyes": { "Need help": "If you're bleeding, CALL. Don't text.", "Thanks!": "Just try not to need me again.", def: ["I'm with a patient.", "Drink some water."] },
      Sol: { "Need help": "Call my office line. Texts are evidence.", "Where are you?": "Court. Always court.", def: ["Don't put anything in writing.", "We'll talk in person."] },
      Moe: { "Need help": "Call me, I'll bring the goods.", def: ["Cash only.", "You didn't get it from me."] },
      Kira: { "On my way": "Finally!! 🙌", "Where are you?": "Pier. Bring snacks.", "Thanks!": "Anytime 💕", "Can't talk": "rude 😤", def: ["lol", "Did you see the news today??", "We should get tacos."] },
      Mom: { "On my way": "Drive safe, sweetie!", "Can't talk": "Too busy for your mother?", "Thanks!": "Love you!", "Where are you?": "At home. Where are YOU?", def: ["Did you eat?", "Call me later ❤️"] },
    };
    const QUICK = ["👍", "On my way", "Where are you?", "Need help", "Thanks!", "Can't talk"];
    function phoneThread(name) {
      threadOf = name; const t = pset.threads[name] || [], c = byName(name), typing = threadTyping === name;
      show("thread", bar(escP(name), c ? `<button class="gph-callbtn" data-nav data-callnow aria-label="Call">${svg("phone", 16)}</button>` : "") +
        `<div class="gph-bubbles">${t.map((m) => `<div class="gph-bub ${m.in ? "in" : "out"}">${escP(m.t)}</div>`).join("")}${typing ? `<div class="gph-bub in typing"><i></i><i></i><i></i></div>` : ""}</div>` +
        `<div class="gph-quick">${QUICK.map((q) => `<button data-nav data-q="${escP(q)}">${escP(q)}</button>`).join("")}</div>`, true);
      gphScreen.scrollTop = gphScreen.scrollHeight;
      const cb = gphScreen.querySelector("[data-callnow]"); if (cb) cb.onclick = () => phoneCall(name);
      gphScreen.querySelectorAll("[data-q]").forEach((x) => x.onclick = () => {
        const q = x.dataset.q; t.push({ in: false, t: q }); pset.threads[name] = t; saveP(); tone([520], 0.06, 0.03);
        const r = REPLIES[name];
        if (r) {
          threadTyping = name; const tok = ++replyTok;
          setTimeout(() => { if (tok !== replyTok) return; threadTyping = null; const opts = r[q] ? [r[q]] : r.def; addMsg(name, opts[Math.floor(Math.random() * opts.length)]); }, 1400 + Math.random() * 1400);
        }
        phoneThread(name);
      });
    }
    let threadTyping = null, replyTok = 0;
    let phTick = 0;
    function phoneFrame() {
      if (!phoneOpen) return;
      if (phoneView === "map") drawPhoneMap();
      if (nowMs() - phTick < 500) return; phTick = nowMs();
      const t = clockStr(); if (gphTime) gphTime.textContent = t;
      if (phoneView === "home") { const c = host.querySelector("#gph-clock"); if (c) c.textContent = t; paintWidget(); }
    }
    host.querySelector("#gph-homebtn").onclick = () => { if (phoneView !== "home") phoneHome(); else togglePhone(false); };
    phoneEl.addEventListener("click", () => setTimeout(() => { try { dom.focus({ preventScroll: true }); } catch (_) {} }, 0));

    // ---- input ----
    const keys = {};
    let camYaw = Math.PI, camPitch = 0.28, camDist = 11, camMode = 0, running = false;
    const dom = renderer.domElement; dom.tabIndex = 0;
    const kh = (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      keys[k] = e.type === "keydown"; if (e.type === "keydown") ensureAudio();
      if (mapOpen) { if (e.type === "keydown") { mapKey(k); e.preventDefault(); } return; }
      if (bookUI.open) { if (e.type === "keydown") { bookKey(k); e.preventDefault(); } return; }
      if (arc.open) { if (e.type === "keydown") { arcKey(k); e.preventDefault(); } return; }
      if (sport.on && sportKey(k, e.type === "keydown")) { e.preventDefault(); return; }
      if (shopOpen) { if (e.type === "keydown") { shopKey(k); e.preventDefault(); } return; }
      if (osOpen) { if (e.type === "keydown" && k === "Escape") { osBack(); e.preventDefault(); } return; }
      if (phoneOpen && e.type === "keydown" && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Backspace", "Escape"].includes(e.key)) { phoneKey(e.key); e.preventDefault(); return; }
      if (e.type === "keydown") {
        if (cine.active) { endCine(); e.preventDefault(); return; }   // any key skips a cutscene
        if (k === "f" && !inPlane && !e.repeat) { fire(); fireHeld = true; nextShot = performance.now() + 110; }
        if (k === "x") swapWeapon();
        if (k === "r") startReload();
        if (k === "t") togglePhone();
        if (k === "m") openMap(true);
        if (k === "g" && !inPlane) throwGrenade();
        if (k === "h") swapNade();
        if (k === " " && !inCar && !inPlane) oneShot("kick");
        if (k === "e") toggleCar();                // enter / exit vehicle
        if (hotwire && /^[123]$/.test(k)) wire(+k - 1);
        if (k === "q") oneShot("nod");
        if (k === "c") camMode = (camMode + 1) % (inCar && !inPlane ? 3 : 2);
        if (k === "shift") running = true;
      }
      if (e.type === "keyup" && k === "shift") running = false;
      if (e.type === "keyup" && k === "f") fireHeld = false;
      if ([" ", "w", "a", "s", "d", "e", "q", "c", "f", "g", "h", "m", "r", "t", "Shift", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(k)) e.preventDefault();
    };
    dom.addEventListener("keydown", kh); dom.addEventListener("keyup", kh);

    // drag look
    let drag = false, lx = 0, ly = 0;
    host.addEventListener("pointerdown", () => ensureAudio(), true);
    dom.addEventListener("pointerdown", (e) => { if (e.target.closest && e.target.closest(".gta-stick,.gta-btns,.gta-phone")) return; if (cine.active) { endCine(); return; } drag = true; lx = e.clientX; ly = e.clientY; dom.setPointerCapture(e.pointerId); dom.focus(); });
    dom.addEventListener("pointermove", (e) => { if (!drag) return; camYaw -= (e.clientX - lx) * 0.005; camPitch = clamp(camPitch + (e.clientY - ly) * 0.004, -0.15, 0.9); lx = e.clientX; ly = e.clientY; });
    dom.addEventListener("pointerup", () => { drag = false; });
    dom.addEventListener("wheel", (e) => { camDist = clamp(camDist + Math.sign(e.deltaY) * 1.2, 6, 22); e.preventDefault(); }, { passive: false });

    // touch joystick
    const stick = host.querySelector("#gta-stick"), nub = host.querySelector("#gta-nub");
    let stickId = null, sMag = 0, sAng = 0;
    stick.addEventListener("pointerdown", (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
    stick.addEventListener("pointermove", (e) => { if (stickId === e.pointerId) moveStick(e); });
    stick.addEventListener("pointerup", () => { stickId = null; sMag = 0; nub.style.transform = "translate(0,0)"; });
    function moveStick(e) {
      const r = stick.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const mag = Math.min(1, Math.hypot(dx, dy) / (r.width / 2)); const ang = Math.atan2(dy, dx);
      sMag = mag; sAng = ang; nub.style.transform = `translate(${Math.cos(ang) * mag * 26}px,${Math.sin(ang) * mag * 26}px)`;
    }
    host.querySelectorAll(".gta-b").forEach((b) => {
      const k = b.dataset.k;
      if (k === "run") { b.onpointerdown = () => { running = !running; b.classList.toggle("on", running); }; return; }
      if (k === "cam") { b.onpointerdown = () => { camMode = (camMode + 1) % (inCar ? 3 : 2); }; return; }
      if (k in pedal) {                             // driving pedals: held down, not tapped
        const on = (e) => { pedal[k] = true; b.classList.add("held"); try { b.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); }, off = () => { pedal[k] = false; b.classList.remove("held"); };
        b.onpointerdown = on; b.onpointerup = off; b.onpointercancel = off; b.onlostpointercapture = off; return;
      }
      if (k === "fire") { const off = () => { fireHeld = false; }; b.onpointerdown = (e) => { fire(); fireHeld = true; nextShot = performance.now() + 110; try { b.setPointerCapture(e.pointerId); } catch (_) {} }; b.onpointerup = off; b.onpointercancel = off; b.onlostpointercapture = off; return; }
      if (k === "reload") { b.onpointerdown = () => startReload(); return; }
      if (k === "throw") { b.onpointerdown = () => throwGrenade(); return; }
      if (k === "phone") { b.onpointerdown = () => togglePhone(); return; }
      if (k === "car") { b.onpointerdown = () => toggleCar(); return; }
      b.onpointerdown = () => oneShot(k);
    });

    // ---- update ----
    function nearestBlocked(nx, nz) {
      if (outOfWorld(nx, nz)) return true;
      for (const bd of buildings) { if (Math.abs(nx - bd.x) < bd.hw && Math.abs(nz - bd.z) < bd.hd) return true; }
      return false;
    }
    let last = 0, raf = 0, mapTick = 0;
    function frame(ts) {
      if (torn) return;
      if (!document.body.contains(host)) { teardown(); return; }
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016; last = ts;
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      if (w !== curW || h !== curH || pr !== curPR) {              // resize only when something changed
        curW = w; curH = h; curPR = pr;
        renderer.setSize(w, h, false);
        if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
        camera.aspect = w / h; camera.updateProjectionMatrix();
      }

      if (mapOpen) { if ((mapTick++ & 3) === 0) drawBigMap(); return; }
      if (bookUI.open) { if (dead) closeBooks(); return; }
      if (arc.open) { if (dead) closeArcade(); return; }                              // the game waits while you read
      if (shopOpen) { if ((shopOpen.kind !== "body" && nearProp() !== shopOpen) || dead) closeShop(); return; }   // the game waits while you shop
      if (osOpen) { if (dead) closeOS(); return; }                                    // ...and while you use a computer
      if (fireHeld && GUNS[equipped] && GUNS[equipped].auto && !inPlane && performance.now() >= nextShot) { nextShot = performance.now() + GUNS[equipped].auto; fire(); }   // hold to keep firing
      if (!dead) { updateLoot(dt); updateHome(); sceneTriggers(); }
      updateWorld(dt);
      updateMission(dt);

      // ---- driving vs on-foot ----
      if (dead) {
        // frozen while WASTED/BUSTED: the body drops, then you respawn by yourself after a few seconds
        deathT += dt;
        if (char && !inCar && !inPlane && deathKind === "wasted") { char.rotation.x = -Math.min(deathT * 2.6, 1.5); char.position.y = Math.min(deathT * 0.5, 0.35); }
        if (deathT > 8.5) respawn();
      } else if (inPlane) {
        flyPlane(dt);
        if (char) char.visible = false;
      } else if (inCar) {
        driveCar(dt);
        if (char) char.visible = false;
      } else {
      // movement input (camera-relative) — suspended during a cutscene
      let ix = 0, iz = 0;
      if (!cine.active && !sport.on) {
        if (keys.w) iz -= 1; if (keys.s) iz += 1; if (keys.a) ix -= 1; if (keys.d) ix += 1;
        if (sMag > 0.15) { ix += Math.cos(sAng) * sMag; iz += Math.sin(sAng) * sMag; }
      }
      const mag = Math.min(1, Math.hypot(ix, iz));
      player.moving = mag > 0.12 && charReady;

      if (player.moving) {
        const dir = Math.atan2(ix, -iz) + camYaw;
        const spd = (running ? 12 * cardioBoost() : 6) * mag * (rushT > 0 ? 1.7 : 1);
        const nx = player.pos.x + Math.sin(dir) * spd * dt;
        const nz = player.pos.z + Math.cos(dir) * spd * dt;
        if (!nearestBlocked(nx, player.pos.z)) player.pos.x = nx;
        if (!nearestBlocked(player.pos.x, nz)) player.pos.z = nz;

        fitTrack(spd * dt, running);   // phone Fitness app
        player.yaw = lerpAngle(player.yaw, dir, clamp(dt * 10, 0, 1));
        if (current !== actions.kick && current !== actions.nod && current !== actions.fire) fadeTo("walk", 0.2);
      } else if (charReady && current !== actions.kick && current !== actions.nod && current !== actions.wave && current !== actions.fire) {
        fadeTo("idle", 0.3);
      }
      if (actions.walk) actions.walk.setEffectiveTimeScale(running ? 1.6 : 1.0);
      if (char) { char.visible = true; char.position.set(player.pos.x, sport.on && sport.kind === "ski" ? ski.g.position.y + 0.45 : 0, player.pos.z); char.rotation.y = player.yaw + faceOffset; }
      // proximity hint for stealing a car
      const nv = nearestVehicle(), np = nearestPlane();
      const npr = nearProp();
      const tp = !npr && !inCar ? nearestTalker() : null;
      carHintEl.textContent = tp ? "\u{1F4AC}  Talk  \u00b7  E" : npr ? PROPS[npr.kind].icon + "  " + (npr.hint || PROPS[npr.kind].hint || "Use the " + PROPS[npr.kind].name) + (npr.kind === "pc" ? " (Sunset OS)" : "") + "  ·  E" : np ? "\u2708\uFE0F  Fly the " + np.name + "  ·  E" : nv ? "\u{1F697}  Steal " + nv.name + "  ·  E" : "";
      }

      if (mixer) mixer.update(dt);
      updateNPCs(dt); updateTraffic(dt); updatePolice(dt); updateLooseCars(dt); updateParkedPlanes(dt); updatePuffs(dt); drawDash();
      if (!cine.active && !dead) { updateCops(dt); updateHeat(dt); updateBust(dt); redLightCheck(); }
      updateCourier(dt); updateWaypoint(dt); updateLocation(dt); drawRadar(); updateSiren(dt); updateEffects(dt); if (!dead) checkPickups(); updateReload(dt);
      phoneFrame();

      // camera
      if (cine.active) {
        cineCamera(dt);
      } else if (sport.on) {
        sportCamera(dt);
      } else if (selfieCamera()) {
        // phone camera in selfie mode faces the player
      } else if (inPlane) {
        planeCamera(dt);
      } else if (inCar && camMode === 2) {
        // hood camera
        const v = inCar, fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), L = (v.len || 4.4);
        camera.position.set(v.pos.x + fx * L * 0.12, 2.5, v.pos.z + fz * L * 0.12);
        if (shake > 0.001) camera.position.y += Math.cos(ts * 0.07) * shake * 0.3;
        camera.lookAt(v.pos.x + fx * 30, 1.9, v.pos.z + fz * 30); camera.rotateZ(-DRV.roll * 1.5);
      } else {
        const tgt = new T.Vector3(player.pos.x, 3.2, player.pos.z);
        const spK = inCar ? clamp(Math.abs(inCar.speed) / inCar.maxSpeed, 0, 1.3) : 0;
        const cd = (camMode === 0 ? camDist : inCar ? 7 : 5.5) * (1 + spK * 0.28), cp = (camMode === 0 ? (inCar ? Math.min(camPitch, 0.34) : camPitch) : inCar ? 0.16 : 0.1) + recoil;
        const cxp = tgt.x - Math.sin(camYaw) * Math.cos(cp) * cd;
        const czp = tgt.z - Math.cos(camYaw) * Math.cos(cp) * cd;
        const cyp = tgt.y + Math.sin(cp) * cd + 2;
        camera.position.lerp(new T.Vector3(cxp, cyp, czp), clamp(dt * 8, 0, 1));
        if (shake > 0.001) camera.position.x += (Math.sin(ts * 0.05) * shake), camera.position.y += (Math.cos(ts * 0.07) * shake);
        camera.lookAt(tgt);
      }

      if (dead) { const k = ease(Math.min(deathT / 3.2, 1)), a = camYaw + deathT * 0.22, o = inCar ? inCar.pos : inPlane ? inPlane.pos : player.pos, r = 7 + k * 7;
        camera.position.set(o.x - Math.sin(a) * r, (inPlane ? o.y : 0) + 3.5 + k * 15, o.z - Math.cos(a) * r); camera.lookAt(o.x, (inPlane ? o.y : 0) + 1.2, o.z); }
      if (inCar) { const want = 60 + clamp(Math.abs(inCar.speed) / inCar.maxSpeed, 0, 1.2) * 12 + (DRV.boosting ? 7 : 0); if (Math.abs(camera.fov - want) > 0.05) { camera.fov += (want - camera.fov) * clamp(dt * 3, 0, 1); camera.updateProjectionMatrix(); } }
      // keep the sun's shadow frustum tight around the player (snapped to whole texels to avoid shimmer)
      if (sun.castShadow) {
        const sc = sun.shadow.camera, texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
        // centre the shadow box a little ahead of the player along the view, where the visible ground is
        let lx = player.pos.x - camera.position.x, lz = player.pos.z - camera.position.z; const ll = Math.hypot(lx, lz) || 1, ahead = cine.active ? 0 : sc.right * 0.45;
        lx = player.pos.x + (lx / ll) * ahead; lz = player.pos.z + (lz / ll) * ahead;
        const fx = Math.round(lx / texel) * texel, fz = Math.round(lz / texel) * texel;
        sun.target.position.set(fx, 0, fz); sun.position.set(fx + SUN_DIR.x * 160, SUN_DIR.y * 160, fz + SUN_DIR.z * 160);
      }
      if (composer) {
        try { composer.render(dt); }
        catch (e) { console.warn("[GTA] post-processing disabled:", e); postFailed = true; disposeComposer(); renderer.render(scene, camera); }
      } else renderer.render(scene, camera);
      afterRender();   // phone camera reads the frame right after it's drawn
    }
    function lerpAngle(a, b, t) { let d = ((b - a + Math.PI) % (2 * Math.PI)) - Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return a + d * t; }

    // ==================== Unreal Engine 5 render path ====================
    const vigEl = host.querySelector("#gta-vig"), qBtn = host.querySelector("#gta-qbtn"), qLbl = host.querySelector("#gta-qlbl"), qMenu = host.querySelector("#gta-qmenu"), qName = host.querySelector("#gta-qm-name");
    function engineLabel() { return "Unreal Engine 5 \u00b7 " + QNAME[quality]; }
    function buildSky() {
      if (skyMesh || !addons || !addons.Sky) return;
      try {
        // the analytic sky is much brighter than our scene's lights: scale it into the same exposure range
        const gain = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("gl_FragColor = vec4( retColor, 1.0 );", "gl_FragColor = vec4( retColor * " + SKY_GAIN.toFixed(3) + ", 1.0 );"); }; };
        skyMesh = new addons.Sky(); skyMesh.scale.setScalar(5000); skyMesh.frustumCulled = false; gain(skyMesh.material);
        const u = skyMesh.material.uniforms;
        u.turbidity.value = 2.4; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
        u.sunPosition.value.copy(SUN_DIR);
        skyMesh.visible = false; scene.add(skyMesh);
        // pre-filtered sky reflection for car paint / glass (one-off)
        pmrem = new T.PMREMGenerator(renderer);
        const envScene = new T.Scene(); const skyCopy = new addons.Sky(); skyCopy.scale.setScalar(5000); skyCopy.material.uniforms = skyMesh.material.uniforms; gain(skyCopy.material); envScene.add(skyCopy);
        envRT = pmrem.fromScene(envScene, 0.02, 0.1, 10000);
        skyCopy.geometry.dispose(); skyCopy.material.dispose();
      } catch (e) { console.warn("[GTA] sky unavailable:", e); }
    }
    function disposeComposer() {
      if (!composer) return;
      try { composer.passes.forEach((p) => p.dispose && p.dispose()); composer.dispose(); } catch (_) {}
      composer = null; bloomPass = null;
    }
    function ensureComposer() {
      if (composer || postFailed || !addons || !addons.post) return;
      const P = addons.post;
      try {
        const rt = new T.WebGLRenderTarget(Math.max(1, curW * pr), Math.max(1, curH * pr), { type: T.HalfFloatType, samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
        composer = new P.EffectComposer(renderer, rt);
        composer.addPass(new P.RenderPass(scene, camera));
        bloomPass = new P.UnrealBloomPass(new T.Vector2(256, 256), 0.5, 0.45, 1.1);   // only HDR emitters exceed 1.1
        composer.addPass(bloomPass);
        composer.addPass(new P.OutputPass());              // ACES tone mapping + sRGB happen here
        curW = 0;                                          // force a resize on the next frame
      } catch (e) { console.warn("[GTA] post-processing unavailable:", e); postFailed = true; disposeComposer(); }
    }
    function applyQuality() {
      const hi = quality !== "low", epic = quality === "epic";
      pr = Math.min(quality === "high" && isTouch ? 1.5 : 2, window.devicePixelRatio || 1);
      renderer.setPixelRatio(pr); curW = 0;
      // tone mapping / exposure / lights
      renderer.toneMapping = hi ? T.ACESFilmicToneMapping : T.NoToneMapping;
      renderer.toneMappingExposure = hi ? EXPOSURE : 1;
      if (hi) { hemi.color.set(0xcfe2ff); hemi.groundColor.set(0x5d5348); hemi.intensity = 1.75; sun.color.set(0xffeedb); sun.intensity = 3.4; }
      else { hemi.color.set(0xdfeaff); hemi.groundColor.set(0x6b6357); hemi.intensity = 0.95; sun.color.set(0xfff2d6); sun.intensity = 1.0; sun.position.set(80, 140, 40); sun.target.position.set(0, 0, 0); }
      // soft sun shadows (2K on Epic, 1K on High)
      renderer.shadowMap.enabled = hi; sun.castShadow = hi;
      const size = epic ? 2048 : 1024, ext = epic ? 46 : 38;
      if (sun.shadow.mapSize.x !== size || !hi) { sun.shadow.mapSize.set(size, size); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
      const sc = sun.shadow.camera; sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix();
      // sky + fog
      if (hi) buildSky();
      if (skyMesh) skyMesh.visible = hi;
      scene.background = hi ? (skyMesh ? null : hazeCol) : skyCol;
      scene.fog = hi ? fogHi : fogLow;
      // materials
      matMeshes.forEach((m) => { m.material = hi ? m.userData.hiMat : m.userData.lowMat; });
      canvasTex.forEach((t) => { const cs = hi ? T.SRGBColorSpace : T.NoColorSpace; if (t.colorSpace !== cs) { t.colorSpace = cs; t.needsUpdate = true; } });
      winMats.forEach((m) => { m.emissiveIntensity = epic ? 0.8 : 0.5; });
      envMats.forEach((m) => {
        if (m.userData.met === undefined) m.userData.met = m.metalness;
        m.envMap = hi && envRT ? envRT.texture : null; m.envMapIntensity = 0.9;
        m.metalness = hi && !envRT ? m.userData.met * 0.35 : m.userData.met;   // metal with nothing to reflect reads black
      });
      glowMats.forEach((g) => g.m.color.copy(g.base).multiplyScalar(glowK(g.k)));
      scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
      // post-processing (Epic only) + vignette
      if (epic) ensureComposer(); else disposeComposer();
      vigEl.classList.toggle("on", hi);
      // labels
      qLbl.textContent = "UE5 \u00b7 " + QNAME[quality].toUpperCase();
      qName.textContent = engineLabel();
      qMenu.querySelectorAll("[data-q]").forEach((b) => b.classList.toggle("on", b.dataset.q === quality));
    }
    function setQuality(q) {
      if (!QUALITIES.includes(q) || torn) return;
      quality = q; applyQuality();
      const s = gtaStore(true); if (s) { s.quality = q; try { State.save(); } catch (_) {} }
    }
    qBtn.onclick = (e) => { e.stopPropagation(); qMenu.hidden = !qMenu.hidden; };
    qMenu.querySelectorAll("[data-q]").forEach((b) => { b.onclick = (e) => { e.stopPropagation(); setQuality(b.dataset.q); qMenu.hidden = true; dom.focus(); }; });
    dom.addEventListener("pointerdown", () => { qMenu.hidden = true; });
    applyQuality();
    loadAddons().then((a) => { if (torn) return; addons = a; if (quality !== "low") applyQuality(); }).catch(() => {});

    function teardown() {
      if (torn) return; torn = true;
      cancelAnimationFrame(raf);
      if (siren) { try { siren.o.stop(); } catch (_) {} siren = null; }
      stopEngine(); stopPlaneSound();
      disposeComposer();
      if (sun.shadow) { if (sun.shadow.map) sun.shadow.map.dispose(); sun.shadow.map = null; }
      if (skyMesh) { scene.remove(skyMesh); skyMesh.geometry.dispose(); skyMesh.material.dispose(); skyMesh = null; }
      if (envRT) { envRT.dispose(); envRT = null; } if (pmrem) { pmrem.dispose(); pmrem = null; }
      // free GPU copies of everything in the world (shared models simply re-upload if reopened)
      const mats = new Set();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => mats.add(m)); });
      matMeshes.forEach((m) => { [].concat(m.userData.lowMat, m.userData.hiMat).forEach((x) => x && mats.add(x)); });
      mats.forEach((m) => { if (!m) return; for (const k in m) { const v = m[k]; if (v && v.isTexture && k !== "envMap") v.dispose(); } m.dispose(); });
      canvasTex.forEach((t) => { t.dispose(); if (t.userData.emi) t.userData.emi.dispose(); });
      try { renderer.renderLists.dispose(); renderer.dispose(); renderer.forceContextLoss(); } catch (_) {}
    }

    // ---- kick off the world ----
    updateStars(); setHealth(100);
    spawnNPCs();
    loadWeapons();
    loadVehicles();
    buildAirport();
    loadProps();
    initMissions();
    cityModels = loadCityModels().then((n) => { cityPlaced = n; if (home.rect) mapRects.push(home.rect); return n; }).catch((e) => { console.warn("[GTA] city models:", e); cityPlaced = 0; return 0; });
    bootSequence(startIntro);   // Rockstar-style publisher splash, then the LOS SANTOS cinematic
    host.__gta = { food: () => Object.keys(foodModels), drinkOn: () => !!drink && drink.cider,
      bowlSim: (off, p) => { const save = bw.b; resetRack(true); bw.b = { u: 0, v: off, vu: 6.5 + p * 5.5, vv: 0, hook: (p - 0.72) * 0.7, gutter: false }; for (let i = 0; i < 900; i++) { if (bw.b.u > 99) bw.b.u = 99; bowlStep(0.01); if (bw.b.u > BW_U0 + 1.3) bw.b.u = 99; } const n = bw.pins.filter((q) => q.down).length; resetRack(true); bw.b = save; return n; },
      bowl: () => ({ on: sport.on && sport.kind === "bowl", frame: bw.frame, roll: bw.roll, total: bw.total, fly: bw.fly, settle: bw.settle, over: !!bw.over, down: bw.pins.filter((p) => p.down).length, model: !!bw.model, frames: bw.frames }), bowlDoorPos: () => { const b = BWL.box; return [b.minX, (b.minZ + b.maxZ) / 2]; },
      dance: () => ({ on: dnc.on, hits: dnc.hits, score: dnc.score, next: (dnc.cues.find((c) => !c.res) || {}).m, nb: (dnc.cues.find((c) => !c.res) || {}).b, beat: clubBeat(), endT: dnc.endT }), danceHit, clubPos: () => [CLUB.x, CLUB.z], clubVol: () => club.gain ? club.gain.gain.value : 0, floorReady: () => !!club.mixer,
      smokeLive: () => smk.live, smokeSrcN: () => smokeSrc.length, cloudsN: () => smokeClouds.length, smokeInv: () => inv.smoke, inSmoke: () => inSmoke(player.pos), giveSmoke: (n) => { inv.smoke += n; nadeSel = "smoke"; updateWeaponHUD(); }, burn: () => DRV.burn, brake: (on) => { pedal.brake = !!on; }, wanted: () => wanted, blowNear: () => { const v = vehicles.find((q) => !q.ai && q.hp != null && !q.wreck && q !== inCar); if (v) blowUp(v); return !!v; }, ventsN: () => VENTS.length, vent0: () => VENTS[0], clouds: () => smokeClouds.map((c) => ({ x: c.x, z: c.z, t: c.t })),
      player, cine, pickups: () => pickups.map((p) => ({ key: p.key, got: p.got })), equipped: () => equipped, ammo: () => ammo, grenades: () => inv.grenade, npcAlive: () => npcs.filter((n) => n.alive).length, reloading: () => reloading, reloadT: () => reloadT, fire, throwGrenade, startReload, togglePhone, phoneApp: (id) => phoneApp(id), setPos: (x, z) => player.pos.set(x, 0, z),
      wanted: () => wanted, health: () => health, cops: () => cops.length, addWanted: (n) => addWanted(n), hurt: (n) => setHealth(health - n),
      vehicles: () => vehicles.length, inCar: () => !!inCar, nearCar: () => { const v = nearestVehicle(); return v ? v.name : null; }, toggleCar: () => toggleCar(), charReady: () => charReady, cineActive: () => cine.active,
      setQuality: (q) => setQuality(q), renderer, city: () => cityPlaced, plane: () => inPlane ? { x: Math.round(inPlane.pos.x), y: +inPlane.pos.y.toFixed(1), z: Math.round(inPlane.pos.z), spd: +inPlane.speed.toFixed(1), thr: +inPlane.thr.toFixed(2), pitch: +inPlane.pitch.toFixed(2), roll: +inPlane.roll.toFixed(2), yaw: +inPlane.yaw.toFixed(2), ground: inPlane.onGround } : null, planes: () => planes.map((p) => ({ n: p.name, wreck: p.wreck, x: Math.round(p.pos.x), z: Math.round(p.pos.z) })), placePlane: (x, z, yaw) => { if (!inPlane) return; inPlane.pos.set(x, 0, z); inPlane.yaw = yaw; inPlane.speed = 0; inPlane.onGround = true; inPlane.pitch = inPlane.roll = 0; camYaw = yaw; }, nearPlane: () => { const p = nearestPlane(); return p ? p.name : null; }, props: () => props.map((p) => ({ k: p.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), yaw: +p.yaw.toFixed(2), loaded: !!p.g })), shop: () => shopOpen && shopOpen.kind, mis: () => mis ? { id: mis.m.id, step: mis.step, timer: mis.timer == null ? null : Math.round(mis.timer), ring: mis.ringI, obj: objEl.textContent } : null, missions: () => MISSIONS.map((m) => ({ id: m.id, at: m.at.map(Math.round), open: misOpen(m), done: misDone(m.id) })), startMission: (id, r) => startMission(MISSIONS.find((m) => m.id === id), r), thugs: () => thugs.map((t) => ({ x: Math.round(t.grp.position.x), z: Math.round(t.grp.position.z), alive: t.alive })), misCar: () => mis && mis.car ? { x: Math.round(mis.car.pos.x), z: Math.round(mis.car.pos.z) } : null, mres: () => mresEl.hidden ? null : mresEl.textContent, give: (k) => { inv[k] = true; setAmmo(k, GUNS[k].mag); equip(k); }, gAmmo: (k) => getAmmo(k), hotwire: () => hotwire ? { i: hotwire.i, seq: hotwire.seq } : null, wire: (c) => wire(c), drinkTest: () => drinkScene(25), kid: () => kid.g ? { x: Math.round(kid.x), z: Math.round(kid.z), follow: kid.follow, vis: kid.g.visible } : null, kidDo: (a) => kidDo(a), deathT: () => +deathT.toFixed(1), pumps: () => gas.pumps.map((q) => q.state), pumpAt: (i) => [gas.pumps[i].x, gas.pumps[i].z], ignite: (i) => ignitePump(gas.pumps[i || 0], 1), stars: () => ({ n: starCount(), live: stars.filter((q) => !q.got).length, first: (stars.find((q) => !q.got) || {}).x != null ? [stars.find((q) => !q.got).x, stars.find((q) => !q.got).z] : null }), bay: () => [gas.bay.x, gas.bay.z], rush: () => rushT, carHp: () => inCar ? inCar.hp : null, setCarHp: (h) => { if (inCar) { carVel(inCar); inCar.hp = h; } }, bodyDo: (a) => bodyDo(a), carColor: () => inCar && inCar._paint, mate: () => mate.g ? { x: Math.round(mate.x), z: Math.round(mate.z), follow: mate.follow } : null, mateDo: (a) => mateDo(a), hearts: () => hearts.length, talk: () => talkTo(), chats: () => pset.chats || 0, openMap: (on, k, x, z) => { openMap(on); if (on && k) { mapView.k = k; if (x != null) { mapView.x = x; mapView.z = z; } } }, setWanted: (n) => { wanted = n; }, misOn: () => !!mis, race: () => race.on ? { cp: race.i, n: RACE_CP.length, t: +race.t.toFixed(1), count: +race.count.toFixed(1) } : { best: pset.raceBest || null }, raceCP: () => race.on && RACE_CP[race.i] ? RACE_CP[race.i] : RACE_START, weather: () => ({ kind: wthr.kind, cloud: +wthr.cloud.toFixed(2), rain: +wthr.rain.toFixed(2) }), setWeather: (k, now) => { setWeather(k); if (now) { wthr.cloud = k === "clear" ? 0 : k === "cloudy" ? 0.55 : 0.9; wthr.rain = k === "rain" ? 1 : 0; } }, clock: () => Math.round(gameMin()), setClock: (m) => { pset.clock = m; }, dayK: () => +dayK.toFixed(2), sleep: () => bedCrash(), junk: () => ({ n: junk.length, flying: junk.filter((j) => !j.rest).length, knocks: pset.knocks || 0, sprays: sprays.length, first: junk.length ? [+junk[0].p.x.toFixed(1), +junk[0].p.z.toFixed(1), junk[0].type] : null }), gas: (on) => { pedal.gas = !!on; return inCar ? +inCar.speed.toFixed(1) : null; }, junkOf: (t) => { const j = junk.find((q) => q.type === t && q.rest); return j ? [+j.p.x.toFixed(1), +j.p.z.toFixed(1)] : null; }, kickNow: () => { oneShot("kick"); return [charReady, !!actions.kick, +player.yaw.toFixed(2)]; }, junkNear: () => { let b = null, bd = 1e9; junk.forEach((j) => { const d = Math.hypot(j.p.x - player.pos.x, j.p.z - player.pos.z); if (d < bd) { bd = d; b = j; } }); return b ? [+b.p.x.toFixed(1), +b.p.z.toFixed(1), b.type, b.rest] : null; }, jets: () => planes.filter((q) => q.military || q.airliner).map((q) => ({ n: q.name, x: Math.round(q.pos.x), z: Math.round(q.pos.z), stolen: !!q.stolen })), fishing: () => ({ state: fish.state, caught: pset.fishCaught || 0, last: fish.last }), skiPos: () => sport.kind === "ski" ? [+ski.x.toFixed(1), +ski.z.toFixed(1), +ski.speed.toFixed(1)] : null, hoops: () => ({ fly: hp.fly, n: hp.n, made: hp.made, streak: hp.streak, best: pset.hoopStreak || 0, ball: hp.fly ? [+hp.p.x.toFixed(2), +hp.p.y.toFixed(2), +hp.p.z.toFixed(2)] : null }), sport: () => sport.on ? { kind: sport.kind, hole: golf.hole, strokes: golf.strokes, total: golf.total, ball: sport.kind === "golf" ? [+golf.bx.toFixed(2), +golf.bz.toFixed(2)] : [+fg.p.x.toFixed(1), +fg.p.y.toFixed(1), +fg.p.z.toFixed(1)], moving: sport.kind === "golf" ? Math.hypot(golf.vx, golf.vz) > 0.01 : fg.fly, stage: sport.stage, aim: +sport.aim.toFixed(2), kicks: fg.n, made: fg.made } : null, startGolf: () => startGolf(), startKicks: () => startKicks(), sportAct: () => sportAct(), sportAim: (a) => { sport.aim = a; }, sportPower: (p) => { sport.stage = 1; sport.pw = p; sport.pwT = 0; sportAct(true); }, cupOf: () => { const H = HOLES[golf.hole]; return [G0[0] + H.cup[0], G0[1] + H.cup[1]]; }, arcade: () => ({ open: arc.open, score: arc.score, over: arc.over, best: pset.hiscore || 0 }), openArcade: () => openArcade(), arcJump: () => arcKey(" "), snakeDo: (a) => snakeDo(a), dent: () => +blanket.d.toFixed(2), books: () => ({ all: ALLBOOKS.length, home: HOMEBOOKS.length, open: bookUI.open, view: bookUI.view, page: bookUI.page }), openBooks: (s) => openBooks(s || "library"), turn: (id) => turnPage(id), world: () => ({ palms: worldInfo.palms, models: Object.keys(worldInfo.loaded) }), movie: () => movieNight(), ferris: () => ferrisRide(), metro: (i) => metroRide(props.filter((q) => q.kind === "metro")[i || 0]), wasted: () => wasted(), done: () => Object.keys(pset.done || {}), look: (y, p) => { camYaw = y; if (p != null) camPitch = p; }, drinkFrac: () => drink ? +drink.frac.toFixed(2) : null, openProp: (kind) => { const p = props.find((q) => q.kind === kind); if (p) openShop(p); return !!p; }, propAt: (kind) => { const p = props.find((q) => q.kind === kind); return p ? [+(p.x + Math.sin(p.yaw) * (P_OFF[kind] || 2.6)).toFixed(1), +(p.z + Math.cos(p.yaw) * (P_OFF[kind] || 2.6)).toFixed(1)] : null; }, carList: () => vehicles.filter((v) => !v.wreck).slice(0, 40).map((v) => [Math.round(v.pos.x), Math.round(v.pos.z), v.name]), planePos: (x, y, z) => { if (inPlane) { inPlane.pos.set(x, y, z); inPlane.onGround = y < 0.5; if (y > 1) { inPlane.speed = 40; inPlane.thr = 0.8; inPlane.pitch = 0; } } }, killThugs: () => thugs.forEach(killThug), scene: () => cine.active && cine.mode === "scene" ? cine.scene.id : null, line: () => lineEl.textContent, playScene: (id) => playScene(id, true), seen: () => Object.keys(pset.scenes || {}), loot: () => loot.map((l) => ({ x: Math.round(l.x), z: Math.round(l.z), v: l.v, live: l.live })), safe: () => pset.safe || 0, inside: () => home.inside, safeStack: () => home.safeCash.length, os: () => osOpen ? (osApp || "desktop") : null, openOS: () => openOS(null), osApp: (id) => osOpenApp(id), swap: () => swapWeapon(), rAmmo: () => rAmmo, savings: () => pset.savings || 0, anim: () => Object.keys(actions).find((k) => actions[k] === current), nearProp: () => { const p = nearProp(); return p && p.kind; }, dogs: () => dogs.map((d) => ({ name: d.name, x: +d.x.toFixed(1), z: +d.z.toFixed(1), mode: d.mode, follow: d.follow, stick: !!d.stick, happy: +d.happy.toFixed(2), vis: d.g.visible })), dogDo: (name, a) => { const d = dogs.find((q) => q.name === name); if (!d) return false; shopOpen = d.prop; dogDo(a); return true; }, wp: () => wp ? { x: Math.round(wp.x), z: Math.round(wp.z), t: wp.timer, label: wp.label } : null, courier: () => courier, cash: () => ps.cash,
      drv: () => inCar ? { spd: +(inCar.speed * 2.2).toFixed(0), gear: DRV.gear, rpm: Math.round(DRV.rpm), slip: +DRV.slip.toFixed(1), hp: Math.round(inCar.hp), boost: +DRV.boost.toFixed(2), drift: Math.round(DRV.drift), fov: +camera.fov.toFixed(1), pos: [Math.round(inCar.pos.x), Math.round(inCar.pos.z)], cash: ps.cash } : null,
      loose: () => vehicles.filter((v) => !v.ai).map((v) => ({ n: v.name, spd: +Math.hypot(v.vx || 0, v.vz || 0).toFixed(1), hp: v.hp == null ? null : Math.round(v.hp), wreck: !!v.wreck })),
      crashTest: () => { if (!inCar) return "no car"; const b = buildings.reduce((a, c) => (Math.hypot(c.x - inCar.pos.x, c.z - inCar.pos.z) < Math.hypot(a.x - inCar.pos.x, a.z - inCar.pos.z) ? c : a)); const yaw = Math.atan2(b.x - inCar.pos.x, b.z - inCar.pos.z); inCar.yaw = yaw; inCar.vx = Math.sin(yaw) * 30; inCar.vz = Math.cos(yaw) * 30; inCar.speed = inCar._spd = 30; return { hpBefore: inCar.hp }; },
      clearAI: () => { noAI = true; vehicles.filter((v) => v.ai).forEach(removeAI); },
      placeCar: (x, z, yaw) => { if (!inCar) return; inCar.pos.set(x, 0, z); inCar.yaw = yaw; inCar.vx = inCar.vz = 0; inCar.speed = inCar._spd = 0; },
      wreckTest: () => { const v = vehicles.find((x) => !x.ai && !x.wreck); if (!v) return "none"; carVel(v); v.hp = 0; return v.name; },
      debug: () => ({ heat: { seen: heat.seen, unseenT: +heat.unseenT.toFixed(1), outT: +heat.outT.toFixed(1), last: [Math.round(heat.last.x), Math.round(heat.last.z)] }, police: vehicles.filter((v) => v.ai && v.ai.kind === "police").map((v) => ({ x: Math.round(v.pos.x), z: Math.round(v.pos.z), mode: v.ai.mode, nd: v.ai.noDirect > simT, spd: +v.speed.toFixed(1), axis: v.ai.axis, S: v.ai.S, s: v.ai.s })), cops: cops.length, simT: +simT.toFixed(1), cine: cine.active, dead, traffic: vehicles.filter((v) => v.ai && v.ai.kind !== "police").map((v) => +v.speed.toFixed(1)) }),
      engine: () => ({ label: engineLabel(), quality, sky: !!(skyMesh && skyMesh.visible), env: !!envRT, post: !!composer, bloom: !!(composer && bloomPass), shadows: renderer.shadowMap.enabled && sun.castShadow, shadowMap: sun.shadow.mapSize.x, toneMapping: renderer.toneMapping, pixelRatio: renderer.getPixelRatio(), addons: addons ? { sky: !!addons.Sky, post: !!addons.post } : "loading" }) };
    requestAnimationFrame(frame);
    setTimeout(() => dom.focus(), 40);

    return { dispose: teardown };
  }

  window.GTA = { start };
})();
