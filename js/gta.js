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
        <div class="gta-help">Drag look · WASD move · Shift run · F fire · R reload · G grenade · Space kick · T phone · C cam</div>
        <button class="gta-qbtn" id="gta-qbtn" title="Graphics quality">${UE_MARK}<span id="gta-qlbl">UE5</span></button>
        <div class="gta-qmenu" id="gta-qmenu" hidden>
          <div class="gta-qm-hd">${UE_MARK}<span id="gta-qm-name">Unreal Engine 5</span></div>
          <div class="gta-qm-sub">Graphics quality</div>
          <button data-q="low">Low<small>Classic look · fastest</small></button>
          <button data-q="high">High<small>Physical sky · soft shadows · filmic tone mapping</small></button>
          <button data-q="epic">Epic<small>High + bloom · 2K shadows · MSAA</small></button>
        </div>
      </div>
      <div class="gta-stick" id="gta-stick"><div class="gta-nub" id="gta-nub"></div></div>
      <div class="gta-carhint" id="gta-carhint"></div>
      <div class="gta-speed" id="gta-speed"></div>
      <div class="gta-btns">
        <button class="gta-b" data-k="car">ENTER</button>
        <button class="gta-b fire" data-k="fire">FIRE</button>
        <button class="gta-b" data-k="reload">RELOAD</button>
        <button class="gta-b" data-k="throw">GRENADE</button>
        <button class="gta-b" data-k="kick">KICK</button>
        <button class="gta-b" data-k="phone">PHONE</button>
        <button class="gta-b" data-k="run">RUN</button>
        <button class="gta-b" data-k="cam">CAM</button>
      </div>
      <div class="gta-phone" id="gta-phone">
        <div class="gph-frame">
          <div class="gph-notch"></div>
          <div class="gph-status"><span id="gph-time">12:00</span><span class="gph-sig">Badger &nbsp;5G&nbsp; &#9646;&#9646;&#9646;&#9646;</span></div>
          <div class="gph-screen" id="gph-screen"></div>
          <div class="gph-home" id="gph-homebtn"></div>
        </div>
      </div>
      <div class="gta-flash" id="gta-flash"></div>
      <div class="gta-cine" id="gta-cine">
        <div class="gta-bar top"></div><div class="gta-bar bot"></div>
        <div class="gta-title" id="gta-title"></div>
        <div class="gta-sub" id="gta-sub"></div>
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
    const ground = new T.Mesh(new T.PlaneGeometry(1000, 1000), new T.MeshLambertMaterial({ color: 0x3a3d44 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    dual(ground, new T.MeshStandardMaterial({ color: 0x464a52, roughness: 0.9, metalness: 0 })); ground.receiveShadow = true;

    // road markings (dashed centre lines along the avenues)
    const lineMat = new T.MeshBasicMaterial({ color: 0xf4d54a });
    const lineMatHi = new T.MeshStandardMaterial({ color: 0xf4d54a, roughness: 0.7 });
    const BLOCK = 44;
    const lineGeoA = new T.PlaneGeometry(1.1, 6), lineGeoB = new T.PlaneGeometry(6, 1.1);
    for (let g = -3; g <= 3; g++) {
      for (let d = -140; d < 140; d += 12) {
        const a = new T.Mesh(lineGeoA, lineMat); a.rotation.x = -Math.PI / 2; a.position.set(g * BLOCK, 0.05, d + 3); scene.add(a); dual(a, lineMatHi).receiveShadow = true;
        const b = new T.Mesh(lineGeoB, lineMat); b.rotation.x = -Math.PI / 2; b.position.set(d + 3, 0.05, g * BLOCK); scene.add(b); dual(b, lineMatHi).receiveShadow = true;
      }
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
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        if (gx === 0 && gz === 0) continue;                    // spawn plaza
        const shop = SHOPS[gx + "," + gz];
        if (!shop && (gx + gz) % 5 === 0) continue;            // occasional empty lot (never skip a shop)
        const cx = gx * BLOCK, cz = gz * BLOCK;
        let hw = 12 + Math.random() * 6, hd = 12 + Math.random() * 6, h = 16 + Math.random() * 46;
        if (shop) { hw = 15; hd = 15; h = 20; }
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
        const pad = new T.Mesh(new T.BoxGeometry(hw * 2 + 6, 0.6, hd * 2 + 6), new T.MeshLambertMaterial({ color: 0x8b8f96 }));
        pad.position.set(cx, 0.3, cz); scene.add(pad); dual(pad, new T.MeshStandardMaterial({ color: 0x8b8f96, roughness: 0.85 })); shadowify(pad);
        buildings.push({ x: cx, z: cz, hw: hw + 1.4, hd: hd + 1.4 });
        if (shop) {
          const [nx, nz] = shop.front;
          const sign = new T.Mesh(new T.PlaneGeometry(hw * 1.7, 6), glowMat(0xffffff, 1.5, { map: signTexture(shop.sign, "#12161d") }));
          sign.position.set(cx + nx * (hw + 0.2), h * 0.62, cz + nz * (hd + 0.2));
          sign.rotation.y = nx !== 0 ? nx * Math.PI / 2 : (nz > 0 ? 0 : Math.PI); scene.add(sign);
          pickupSpots[shop.key] = { x: cx + nx * (hw + 5), z: cz + nz * (hd + 5) };
        }
      }
    }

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
    [[22, 6, 0, 0xb23b3b], [-22, -10, Math.PI, 0x2f5fb0], [8, 24, Math.PI / 2, 0xd6a52a], [-6, -26, 0, 0x2d8f4e], [26, -20, Math.PI, 0x7a3fb0]].forEach((c) => car(c[0], c[1], c[2], c[3]));

    // ---- character (built later, after FBX loads) ----
    let char = null, mixer = null, actions = {}, current = null, charReady = false, faceOffset = 0;
    const player = { pos: new T.Vector3(0, 0, 8), yaw: Math.PI, moving: false };

    // ---- weapons / combat / NPC / cinematic state ----
    let handBone = null, heldWeapon = null, equipped = null, ammo = 6, shake = 0, recoil = 0;
    let reloading = false, reloadT = 0, reloadStart = 0, phoneOpen = false, phoneView = "home";
    const vehicles = []; let inCar = null;
    const carHintEl = host.querySelector("#gta-carhint"), speedEl = host.querySelector("#gta-speed");
    const cops = []; let wanted = 0, wantedT = 0, health = 100, dead = false;
    const healthFill = host.querySelector("#gta-health-fill"), starsEl = host.querySelector("#gta-stars"), wastedEl = host.querySelector("#gta-wasted");
    const inv = { revolver: false, grenade: 0 };
    const weaponModels = {};          // name -> loaded Object3D (original, cloned per use)
    const pickups = [];               // {key, holder, ring, spot, got}
    const npcs = [];                  // {grp, dir, spd, phase, alive, deadT}
    const bullets = [];               // tracer lines {ln, t}
    const grenadesLive = [];          // thrown {m, vel, t}
    const explosions = [];            // {mesh, t}
    const HANDROT = { x: -1.2, y: 0, z: 0 };   // orient held gun in the hand (tuned)
    const cine = { active: false, t: 0, dur: 0, mode: null };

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
    const CLIPS = { idle: "greeting", walk: "drunkwalk", strafe: "strafe", kick: "kick", nod: "acknowledge" };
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
      ["kick", "nod", "wave"].forEach((k) => { if (actions[k]) { actions[k].setLoop(T.LoopOnce); actions[k].clampWhenFinished = true; } });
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
      actions[key].reset().setEffectiveWeight(1).fadeIn(0.12).play();
      if (current && current !== actions[key]) current.fadeOut(0.12);
      current = actions[key];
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
    function makePed(color) {
      const g = new T.Group();
      const M = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.85 });
      const torso = new T.Mesh(new T.BoxGeometry(1.1, 1.5, 0.6), M(color)); torso.position.y = 2.4; g.add(torso);
      const head = new T.Mesh(new T.BoxGeometry(0.7, 0.7, 0.7), M(0xcaa17a)); head.position.y = 3.5; g.add(head);
      const legL = new T.Mesh(new T.BoxGeometry(0.4, 1.6, 0.4), M(0x2b2f38)); legL.position.set(-0.3, 1.0, 0); g.add(legL);
      const legR = legL.clone(); legR.position.x = 0.3; g.add(legR);
      const armL = new T.Mesh(new T.BoxGeometry(0.35, 1.3, 0.35), M(color)); armL.position.set(-0.75, 2.5, 0); g.add(armL);
      const armR = armL.clone(); armR.position.x = 0.75; g.add(armR);
      g.userData = { legL, legR, armL, armR }; return g;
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
    function setHealth(v) { health = clamp(v, 0, 100); healthFill.style.width = health + "%"; healthFill.style.background = health < 25 ? "#e5484d" : health < 55 ? "#f5a623" : "#38c172"; if (health <= 0 && !dead) wasted(); }
    function addWanted(n) { if (dead) return; const prev = wanted; wanted = clamp(wanted + n, 0, 5); wantedT = 0; updateStars(); if (wanted > prev) for (let i = 0; i < Math.min(2, wanted); i++) if (cops.length < wanted * 2) spawnCop(); }
    function spawnCop() {
      const g = makePed(0x1c3f8f);            // navy uniform
      const cap = new T.Mesh(new T.BoxGeometry(0.75, 0.28, 0.75), new T.MeshStandardMaterial({ color: 0x0d1b3a })); cap.position.y = 3.95; g.add(g.userData.cap = cap);
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 30;
      g.position.set(player.pos.x + Math.cos(a) * r, 0, player.pos.z + Math.sin(a) * r); scene.add(g); shadowify(g, true, false);
      cops.push({ grp: g, phase: Math.random() * 6, cd: 1 + Math.random() });
    }
    function updateCops(dt) {
      // keep the right number of cops for the wanted level
      const want = wanted * 2;
      if (!dead && cops.length < want && Math.random() < 0.08) spawnCop();
      for (let i = cops.length - 1; i >= 0; i--) {
        const c = cops[i];
        if (wanted === 0) { scene.remove(c.grp); cops.splice(i, 1); continue; }
        const dx = player.pos.x - c.grp.position.x, dz = player.pos.z - c.grp.position.z, d = Math.hypot(dx, dz) || 1;
        const spd = 5.5, nx = c.grp.position.x + (dx / d) * spd * dt, nz = c.grp.position.z + (dz / d) * spd * dt;
        if (!nearestBlocked(nx, nz)) { c.grp.position.x = nx; c.grp.position.z = nz; }
        c.grp.rotation.y = Math.atan2(dx, dz);
        c.phase += dt * 10; const sw = Math.sin(c.phase) * 0.6, u = c.grp.userData;
        u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw; u.armR.rotation.x = sw;
        // shoot at the player when close and wanted >= 2
        c.cd -= dt;
        if (d < 34 && wanted >= 2 && c.cd <= 0) {
          c.cd = 1.4;
          const from = new T.Vector3(c.grp.position.x, 3.2, c.grp.position.z);
          tracer(from, new T.Vector3(player.pos.x, 3.2, player.pos.z));
          if (Math.random() < 0.55) setHealth(health - (4 + wanted * 2));
        }
        if (d < 22 && wanted >= 1) shake = Math.max(shake, 0.05);
      }
    }
    function updateWanted(dt) {
      if (dead || wanted === 0) return;
      wantedT += dt;
      if (wantedT > 12) { wanted = clamp(wanted - 1, 0, 5); wantedT = 0; updateStars(); } // evade: decays over time
    }
    function wasted() {
      dead = true; wastedEl.hidden = false; shake = Math.max(shake, 1);
    }
    function respawn() {
      dead = false; wastedEl.hidden = true; wanted = 0; wantedT = 0; updateStars(); setHealth(100);
      cops.forEach((c) => scene.remove(c.grp)); cops.length = 0;
      inCar = null; if (char) char.visible = true;
      player.pos.set(0, 0, 8); player.yaw = Math.PI;
    }
    host.querySelector(".gta-respawn").onclick = respawn;

    // -- weapon pickups --
    function placePickup(key) {
      const spot = pickupSpots[key]; if (!spot || !weaponModels[key]) return;
      const disp = normModel(weaponModels[key], key === "revolver" ? 2.4 : 1.5);
      const holder = new T.Group(); holder.add(disp); holder.position.set(spot.x, 2.6, spot.z); scene.add(holder); shadowify(holder, true, false);
      const ring = new T.Mesh(new T.TorusGeometry(1.7, 0.13, 8, 24), glowMat(key === "revolver" ? 0xffd23f : 0x66ff88, 2.2));
      ring.rotation.x = Math.PI / 2; ring.position.set(spot.x, 0.5, spot.z); scene.add(ring);
      pickups.push({ key, holder, ring, spot, got: false });
    }
    function loadWeapons() {
      loadGLB("assets/models/gta/revolver.glb").then((o) => { weaponModels.revolver = o; placePickup("revolver"); }).catch((e) => console.warn("[GTA] revolver", e));
      loadGLB("assets/models/gta/grenade.glb").then((o) => { weaponModels.grenade = o; placePickup("grenade"); }).catch((e) => console.warn("[GTA] grenade", e));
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
      else { inv.grenade += 3; }
      updateWeaponHUD(); pickupCine(key);
    }
    function equip(key) {
      equipped = key;
      if (!handBone || !weaponModels[key]) { updateWeaponHUD(); return; }
      if (heldWeapon) { handBone.remove(heldWeapon); heldWeapon = null; }
      const m = weaponModels[key].clone(true); const box = new T.Box3().setFromObject(m); const s = box.getSize(new T.Vector3()); const c = box.getCenter(new T.Vector3());
      m.position.sub(c); m.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      const wrap = new T.Group(); wrap.add(m); wrap.scale.setScalar(24 / (Math.max(s.x, s.y, s.z) || 1)); shadowify(wrap, true, false);
      wrap.position.set(0, 7, 3); wrap.rotation.set(HANDROT.x, HANDROT.y, HANDROT.z);
      handBone.add(wrap); heldWeapon = wrap;
      updateWeaponHUD();
    }
    function updateWeaponHUD() {
      let s = "";
      if (equipped === "revolver") s = `<span class="wpn">.357 MAGNUM</span> <span class="ammo">${ammo} / 6</span>`;
      if (inv.grenade > 0) s += `${s ? " &nbsp; " : ""}<span class="wpn">GRENADE ×${inv.grenade}</span>`;
      weaponEl.innerHTML = s;
    }
    // -- shooting --
    function muzzle() {
      if (!heldWeapon) return;
      const p = new T.Vector3(); heldWeapon.getWorldPosition(p);
      const fwd = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      const f = new T.Mesh(new T.SphereGeometry(0.5, 8, 6), new T.MeshBasicMaterial({ color: glowColor(0xffe08a, 6), transparent: true, opacity: 0.95 }));
      f.position.copy(p).addScaledVector(fwd, 1.2); scene.add(f); explosions.push({ mesh: f, t: 0.35, flash: true });
    }
    function tracer(a, b) {
      const geo = new T.BufferGeometry().setFromPoints([a, b]);
      const ln = new T.Line(geo, new T.LineBasicMaterial({ color: glowColor(0xfff2a0, 3), transparent: true, opacity: 0.9 })); scene.add(ln); bullets.push({ ln, t: 0 });
    }
    function fire() { if (dead) return;
      if (equipped !== "revolver" || !char || reloading) return;
      if (ammo <= 0) { startReload(); return; }
      ammo--; updateWeaponHUD(); recoil = 0.05; shake = Math.max(shake, 0.22); muzzle();
      const origin = new T.Vector3(player.pos.x, 3.4, player.pos.z);
      const dir = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).normalize();
      tracer(origin.clone().addScaledVector(dir, 2), origin.clone().addScaledVector(dir, 120));
      let best = null, bd = 1e9;
      npcs.forEach((n) => { if (!n.alive) return; const to = new T.Vector3(n.grp.position.x - origin.x, 0, n.grp.position.z - origin.z); const d = to.length(); if (d > 95) return; to.normalize(); if (to.dot(dir) > 0.985 && d < bd) { bd = d; best = n; } });
      if (best) { setTimeout(() => killNPC(best), 50); addWanted(1); }
      if (ammo <= 0) startReload();
    }
    // -- reload (with a hand/weapon animation) --
    function startReload() { if (dead) return;
      if (reloading || equipped !== "revolver" || ammo >= 6) return;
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
      if (k >= 1) { reloading = false; ammo = 6; updateWeaponHUD(); actionEl.textContent = "RELOADED"; setTimeout(() => { if (actionEl.textContent === "RELOADED") actionEl.textContent = ""; }, 600); if (heldWeapon) { heldWeapon.rotation.set(HANDROT.x, HANDROT.y, HANDROT.z); heldWeapon.position.y = 7; } }
    }
    // -- grenades --
    function throwGrenade() { if (dead) return;
      if (inv.grenade <= 0 || !char || !weaponModels.grenade) return;
      inv.grenade--; updateWeaponHUD(); oneShot("wave");
      const m = normModel(weaponModels.grenade, 0.9); shadowify(m, true, false);
      const fwd = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      m.position.set(player.pos.x, 3.4, player.pos.z).addScaledVector(fwd, 1.5); scene.add(m);
      grenadesLive.push({ m, vel: fwd.clone().multiplyScalar(24).setY(13), t: 0 });
    }
    function explode(pos) {
      shake = Math.max(shake, 0.8);
      flashEl.classList.add("on"); setTimeout(() => flashEl.classList.remove("on"), 90);
      const s = new T.Mesh(new T.SphereGeometry(1, 16, 12), new T.MeshBasicMaterial({ color: glowColor(0xffa63a, 4), transparent: true, opacity: 0.95 }));
      s.position.copy(pos); scene.add(s); explosions.push({ mesh: s, t: 0, blast: true });
      const smoke = new T.Mesh(new T.SphereGeometry(1, 12, 10), new T.MeshBasicMaterial({ color: 0x333333, transparent: true, opacity: 0.6 }));
      smoke.position.copy(pos); scene.add(smoke); explosions.push({ mesh: smoke, t: -0.1, blast: true, smoke: true });
      let hit = false; npcs.forEach((n) => { if (n.alive && n.grp.position.distanceTo(pos) < 13) { killNPC(n); hit = true; } });
      if (hit) addWanted(2);
    }
    function updateEffects(dt) {
      shake = Math.max(0, shake - dt * 1.6); recoil = Math.max(0, recoil - dt * 0.4);
      for (let i = bullets.length - 1; i >= 0; i--) { const b = bullets[i]; b.t += dt; b.ln.material.opacity = 0.9 * (1 - b.t / 0.12); if (b.t > 0.12) { scene.remove(b.ln); b.ln.geometry.dispose(); b.ln.material.dispose(); bullets.splice(i, 1); } }
      for (let i = grenadesLive.length - 1; i >= 0; i--) { const g = grenadesLive[i]; g.vel.y -= 30 * dt; g.m.position.addScaledVector(g.vel, dt); g.m.rotation.x += dt * 9; g.t += dt; if (g.m.position.y <= 0.5 || g.t > 2) { explode(g.m.position.clone().setY(0.6)); scene.remove(g.m); grenadesLive.splice(i, 1); } }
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
      const v = { g, name: desc.name, pos: new T.Vector3(x, 0, z), yaw, speed: 0, maxSpeed: desc.maxSpeed, accel: desc.accel, turn: desc.turn };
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
    function nearestVehicle() { let best = null, bd = 1e9; vehicles.forEach((v) => { const d = (v.pos.x - player.pos.x) ** 2 + (v.pos.z - player.pos.z) ** 2; if (d < bd) { bd = d; best = v; } }); return bd < 28 ? best : null; }
    function toggleCar() { if (dead) return;
      if (!charReady) return;
      if (inCar) {
        const v = inCar; inCar = null; if (char) char.visible = true;
        player.pos.set(v.pos.x + Math.cos(v.yaw) * 3.2, 0, v.pos.z - Math.sin(v.yaw) * 3.2); player.yaw = v.yaw;
        speedEl.textContent = ""; carHintEl.textContent = "";
      } else {
        const v = nearestVehicle(); if (!v) return;
        inCar = v; v.speed = 0; if (char) char.visible = false; carHintEl.textContent = "";
      }
    }
    function driveCar(dt) {
      const v = inCar; let thr = 0, steer = 0;
      if (!cine.active) {
        if (keys.w) thr += 1; if (keys.s) thr -= 1; if (keys.a) steer += 1; if (keys.d) steer -= 1;
        if (sMag > 0.2) { thr += -Math.sin(sAng) * sMag; steer += -Math.cos(sAng) * sMag; }
      }
      v.speed += thr * v.accel * dt; v.speed *= (1 - dt * 0.7);
      v.speed = clamp(v.speed, -v.maxSpeed * 0.4, v.maxSpeed);
      const frac = clamp(Math.abs(v.speed) / v.maxSpeed, 0, 1);
      v.yaw += steer * v.turn * dt * frac * Math.sign(v.speed || 1);
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const nx = v.pos.x + fx * v.speed * dt, nz = v.pos.z + fz * v.speed * dt;
      if (nearestBlocked(nx, v.pos.z)) v.speed *= -0.25; else v.pos.x = clamp(nx, -150, 150);
      if (nearestBlocked(v.pos.x, nz)) v.speed *= -0.25; else v.pos.z = clamp(nz, -150, 150);
      v.g.position.set(v.pos.x, 0, v.pos.z); v.g.rotation.y = v.yaw;
      player.pos.set(v.pos.x, 0, v.pos.z); player.yaw = v.yaw;
      camYaw = lerpAngle(camYaw, v.yaw, clamp(dt * 3, 0, 1));
      speedEl.textContent = Math.round(Math.abs(v.speed) * 2.2) + " MPH";
      // run over pedestrians
      if (Math.abs(v.speed) > 6) npcs.forEach((n) => { if (n.alive && n.grp.position.distanceTo(v.pos) < 2.6) { killNPC(n); addWanted(1); } });
    }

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
    function startCine(mode, dur) { cine.active = true; cine.t = 0; cine.start = nowMs(); cine.dur = dur; cine.mode = mode; cineEl.classList.add("on"); }
    function endCine() { if (!cine.active) return; cine.active = false; cineEl.classList.remove("on"); titleEl.textContent = ""; subEl.textContent = ""; }
    function startIntro() {
      startCine("intro", 6.5); titleEl.textContent = ""; subEl.textContent = "LOS SANTOS";
      setTimeout(() => { if (cine.mode === "intro" && cine.active) { titleEl.textContent = "GRAND THEFT AUTO"; subEl.textContent = ""; } }, 3200);
    }
    function pickupCine(key) { startCine("pickup", 2.2); titleEl.textContent = key === "revolver" ? ".357 MAGNUM" : "GRENADES"; subEl.textContent = "ACQUIRED"; }
    function cineCamera(dt) {
      cine.t = (nowMs() - cine.start) / 1000;   // wall-clock, so cutscenes run the same length regardless of frame rate
      const cx0 = player.pos.x, cz0 = player.pos.z;
      if (cine.mode === "intro") {
        const k = clamp(cine.t / cine.dur, 0, 1), a = k * 2.4 + 0.6, r = lerp(120, 16, k), y = lerp(78, 6, k * k);
        camera.position.set(cx0 + Math.cos(a) * r, y, cz0 + Math.sin(a) * r); camera.lookAt(cx0, 3, cz0);
      } else { // pickup close-up orbit
        const a = cine.t * 2.2 + player.yaw, r = 6.5;
        camera.position.set(cx0 + Math.sin(a) * r, 4.2, cz0 + Math.cos(a) * r); camera.lookAt(cx0, 3.2, cz0);
      }
      if (cine.t >= cine.dur) endCine();
    }

    // -- phone (in-game smartphone) --
    const phoneEl = host.querySelector("#gta-phone"), gphScreen = host.querySelector("#gph-screen"), gphTime = host.querySelector("#gph-time");
    const PHONE_APPS = [
      { id: "contacts", name: "Contacts", ic: "&#128100;", col: "#2f7d4f" },
      { id: "map", name: "Maps", ic: "&#128506;", col: "#2a6fb0" },
      { id: "snap", name: "Snapmatic", ic: "&#128247;", col: "#c0392b" },
      { id: "messages", name: "Messages", ic: "&#128172;", col: "#1f9d55" },
      { id: "web", name: "Weazel", ic: "&#127760;", col: "#8e44ad" },
      { id: "settings", name: "Settings", ic: "&#9881;", col: "#555b66" },
    ];
    function togglePhone(force) { phoneOpen = force === undefined ? !phoneOpen : force; phoneEl.classList.toggle("open", phoneOpen); if (phoneOpen) phoneHome(); }
    function phoneHome() {
      phoneView = "home";
      gphScreen.innerHTML = `<div class="gph-grid">${PHONE_APPS.map((a) => `<button class="gph-app" data-app="${a.id}"><span class="gph-ic" style="background:${a.col}">${a.ic}</span><span class="gph-nm">${a.name}</span></button>`).join("")}</div>`;
      gphScreen.querySelectorAll(".gph-app").forEach((b) => b.onclick = () => phoneApp(b.dataset.app));
    }
    function phoneApp(id) {
      phoneView = id; let html = "";
      if (id === "contacts") { const n = ["Lamar", "Franklin", "Roman", "Lester", "Trevor", "Brucie", "Mom"]; html = `<div class="gph-hd">Contacts</div>` + n.map((x) => `<div class="gph-item" data-call="${x}"><span class="gph-av">${x[0]}</span><span class="gph-inm">${x}</span><span class="gph-ph">&#128222;</span></div>`).join(""); }
      else if (id === "map") { html = `<div class="gph-hd">Maps</div><canvas id="gph-map" width="228" height="330"></canvas>`; }
      else if (id === "snap") { html = `<div class="gph-hd">Snapmatic</div><div class="gph-snap">&#128248;<div>Say cheese, Los Santos.</div></div>`; }
      else if (id === "messages") { const m = [["Lamar", "Homie where you at??"], ["Lester", "New score. Come by the factory."], ["Unknown", "You did NOT see nothing."]]; html = `<div class="gph-hd">Messages</div>` + m.map((x) => `<div class="gph-msg"><b>${x[0]}</b><span>${x[1]}</span></div>`).join(""); }
      else if (id === "web") { html = `<div class="gph-hd">Weazel News</div><div class="gph-news">&#128680; Chaos downtown as a lone maniac tears through Los Santos. LSPD "completely baffled." More at 11.</div>`; }
      else if (id === "settings") { html = `<div class="gph-hd">Settings</div><div class="gph-item" data-gfx>Graphics &middot; ${engineLabel()}</div><div class="gph-item">Brightness</div><div class="gph-item">Ringtone &middot; Badger</div><div class="gph-item">Airplane mode</div><div class="gph-item">Do not disturb</div>`; }
      gphScreen.innerHTML = html;
      if (id === "contacts") gphScreen.querySelectorAll("[data-call]").forEach((it) => it.onclick = () => phoneCall(it.dataset.call));
      if (id === "settings") { const g = gphScreen.querySelector("[data-gfx]"); if (g) g.onclick = () => { setQuality(QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]); phoneApp("settings"); }; }
    }
    function phoneCall(name) {
      phoneView = "call";
      gphScreen.innerHTML = `<div class="gph-call"><div class="gph-av big">${name[0]}</div><div class="gph-caller">${name}</div><div class="gph-calling">calling&hellip;</div><button class="gph-hang">End Call</button></div>`;
      gphScreen.querySelector(".gph-hang").onclick = phoneHome;
    }
    function drawPhoneMap() {
      const cv = host.querySelector("#gph-map"); if (!cv) return; const g = cv.getContext("2d"); const W = 228, H = 330, sc = 0.7;
      g.clearRect(0, 0, W, H); g.fillStyle = "#222c36"; g.fillRect(0, 0, W, H);
      g.save(); g.translate(W / 2, H / 2);
      buildings.forEach((b) => { g.fillStyle = "#3a4652"; g.fillRect((b.x - player.pos.x) * sc - b.hw * sc, (b.z - player.pos.z) * sc - b.hd * sc, b.hw * 2 * sc, b.hd * 2 * sc); });
      pickups.forEach((pu) => { if (pu.got) return; g.fillStyle = pu.key === "revolver" ? "#ffd23f" : "#66ff88"; g.beginPath(); g.arc((pu.spot.x - player.pos.x) * sc, (pu.spot.z - player.pos.z) * sc, 4, 0, 7); g.fill(); });
      npcs.forEach((n) => { if (!n.alive) return; g.fillStyle = "#e05a4a"; g.fillRect((n.grp.position.x - player.pos.x) * sc - 1.5, (n.grp.position.z - player.pos.z) * sc - 1.5, 3, 3); });
      g.fillStyle = "#4ea3ff"; g.beginPath(); g.moveTo(0, -6); g.lineTo(-4, 5); g.lineTo(4, 5); g.closePath(); g.fill();
      g.restore();
    }
    host.querySelector("#gph-homebtn").onclick = () => { if (phoneView !== "home") phoneHome(); else togglePhone(false); };

    // ---- input ----
    const keys = {};
    let camYaw = Math.PI, camPitch = 0.28, camDist = 11, camMode = 0, running = false;
    const dom = renderer.domElement; dom.tabIndex = 0;
    const kh = (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      keys[k] = e.type === "keydown";
      if (e.type === "keydown") {
        if (cine.active) { endCine(); e.preventDefault(); return; }   // any key skips a cutscene
        if (k === "f") fire();
        if (k === "r") startReload();
        if (k === "t") togglePhone();
        if (k === "g") throwGrenade();
        if (k === " ") oneShot("kick");
        if (k === "e") toggleCar();                // enter / exit vehicle
        if (k === "q") oneShot("nod");
        if (k === "c") camMode = (camMode + 1) % 2;
        if (k === "shift") running = true;
      }
      if (e.type === "keyup" && k === "shift") running = false;
      if ([" ", "w", "a", "s", "d", "e", "q", "c", "f", "g", "r", "t", "Shift"].includes(k)) e.preventDefault();
    };
    dom.addEventListener("keydown", kh); dom.addEventListener("keyup", kh);

    // drag look
    let drag = false, lx = 0, ly = 0;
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
      if (k === "cam") { b.onpointerdown = () => { camMode = (camMode + 1) % 2; }; return; }
      if (k === "fire") { b.onpointerdown = () => fire(); return; }
      if (k === "reload") { b.onpointerdown = () => startReload(); return; }
      if (k === "throw") { b.onpointerdown = () => throwGrenade(); return; }
      if (k === "phone") { b.onpointerdown = () => togglePhone(); return; }
      if (k === "car") { b.onpointerdown = () => toggleCar(); return; }
      b.onpointerdown = () => oneShot(k);
    });

    // ---- update ----
    function nearestBlocked(nx, nz) {
      for (const bd of buildings) { if (Math.abs(nx - bd.x) < bd.hw && Math.abs(nz - bd.z) < bd.hd) return true; }
      return false;
    }
    let last = 0, raf = 0;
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

      // ---- driving vs on-foot ----
      if (dead) {
        // frozen while WASTED — no movement, driving, or actions
      } else if (inCar) {
        driveCar(dt);
        if (char) char.visible = false;
      } else {
      // movement input (camera-relative) — suspended during a cutscene
      let ix = 0, iz = 0;
      if (!cine.active) {
        if (keys.w) iz -= 1; if (keys.s) iz += 1; if (keys.a) ix -= 1; if (keys.d) ix += 1;
        if (sMag > 0.15) { ix += Math.cos(sAng) * sMag; iz += Math.sin(sAng) * sMag; }
      }
      const mag = Math.min(1, Math.hypot(ix, iz));
      player.moving = mag > 0.12 && charReady;

      if (player.moving) {
        const dir = Math.atan2(ix, -iz) + camYaw;
        const spd = (running ? 12 : 6) * mag;
        const nx = player.pos.x + Math.sin(dir) * spd * dt;
        const nz = player.pos.z + Math.cos(dir) * spd * dt;
        if (!nearestBlocked(nx, player.pos.z)) player.pos.x = nx;
        if (!nearestBlocked(player.pos.x, nz)) player.pos.z = nz;
        player.pos.x = clamp(player.pos.x, -150, 150); player.pos.z = clamp(player.pos.z, -150, 150);
        player.yaw = lerpAngle(player.yaw, dir, clamp(dt * 10, 0, 1));
        if (current !== actions.kick && current !== actions.nod) fadeTo("walk", 0.2);
      } else if (charReady && current !== actions.kick && current !== actions.nod && current !== actions.wave) {
        fadeTo("idle", 0.3);
      }
      if (actions.walk) actions.walk.setEffectiveTimeScale(running ? 1.6 : 1.0);
      if (char) { char.visible = true; char.position.set(player.pos.x, 0, player.pos.z); char.rotation.y = player.yaw + faceOffset; }
      // proximity hint for stealing a car
      const nv = nearestVehicle();
      carHintEl.textContent = nv ? "\u{1F697}  Steal " + nv.name + "  ·  E" : "";
      }

      if (mixer) mixer.update(dt);
      updateNPCs(dt); if (!cine.active && !dead) { updateCops(dt); updateWanted(dt); } updateEffects(dt); if (!dead) checkPickups(); updateReload(dt);
      if (phoneOpen) { if (phoneView === "map") drawPhoneMap(); const d = new Date(); if (gphTime) gphTime.textContent = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }

      // camera
      if (cine.active) {
        cineCamera(dt);
      } else {
        const tgt = new T.Vector3(player.pos.x, 3.2, player.pos.z);
        const cd = camMode === 0 ? camDist : 5.5, cp = (camMode === 0 ? camPitch : 0.1) + recoil;
        const cxp = tgt.x - Math.sin(camYaw) * Math.cos(cp) * cd;
        const czp = tgt.z - Math.cos(camYaw) * Math.cos(cp) * cd;
        const cyp = tgt.y + Math.sin(cp) * cd + 2;
        camera.position.lerp(new T.Vector3(cxp, cyp, czp), clamp(dt * 8, 0, 1));
        if (shake > 0.001) camera.position.x += (Math.sin(ts * 0.05) * shake), camera.position.y += (Math.cos(ts * 0.07) * shake);
        camera.lookAt(tgt);
      }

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
    bootSequence(startIntro);   // Rockstar-style publisher splash, then the LOS SANTOS cinematic
    host.__gta = { player, cine, pickups: () => pickups.map((p) => ({ key: p.key, got: p.got })), equipped: () => equipped, ammo: () => ammo, grenades: () => inv.grenade, npcAlive: () => npcs.filter((n) => n.alive).length, reloading: () => reloading, reloadT: () => reloadT, fire, throwGrenade, startReload, togglePhone, phoneApp: (id) => phoneApp(id), setPos: (x, z) => player.pos.set(x, 0, z),
      wanted: () => wanted, health: () => health, cops: () => cops.length, addWanted: (n) => addWanted(n), hurt: (n) => setHealth(health - n),
      vehicles: () => vehicles.length, inCar: () => !!inCar, nearCar: () => { const v = nearestVehicle(); return v ? v.name : null; }, toggleCar: () => toggleCar(), charReady: () => charReady, cineActive: () => cine.active,
      setQuality: (q) => setQuality(q), renderer,
      engine: () => ({ label: engineLabel(), quality, sky: !!(skyMesh && skyMesh.visible), env: !!envRT, post: !!composer, bloom: !!(composer && bloomPass), shadows: renderer.shadowMap.enabled && sun.castShadow, shadowMap: sun.shadow.mapSize.x, toneMapping: renderer.toneMapping, pixelRatio: renderer.getPixelRatio(), addons: addons ? { sky: !!addons.Sky, post: !!addons.post } : "loading" }) };
    requestAnimationFrame(frame);
    setTimeout(() => dom.focus(), 40);

    return { dispose: teardown };
  }

  window.GTA = { start };
})();
