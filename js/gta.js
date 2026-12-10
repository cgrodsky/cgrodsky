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
      if (key === "kick") fitAdd("kicks", 1);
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
    function setHealth(v) { if (cheat.god && v < health) v = health; health = clamp(v, 0, 100); healthFill.style.width = health + "%"; healthFill.style.background = health < 25 ? "#e5484d" : health < 55 ? "#f5a623" : "#38c172"; if (health <= 0 && !dead) wasted(); }
    function addWanted(n) { if (dead) return; const prev = wanted; wanted = clamp(wanted + n, 0, 5); stats.maxWanted = Math.max(stats.maxWanted, wanted); wantedT = 0; updateStars(); if (wanted > prev) for (let i = 0; i < Math.min(2, wanted); i++) if (cops.length < wanted * 2) spawnCop(); }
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
      if (!cheat.ammo) ammo--; fitAdd("shots", 1); updateWeaponHUD(); recoil = 0.05; shake = Math.max(shake, 0.22); muzzle();
      const origin = new T.Vector3(player.pos.x, 3.4, player.pos.z);
      const dir = new T.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).normalize();
      tracer(origin.clone().addScaledVector(dir, 2), origin.clone().addScaledVector(dir, 120));
      let best = null, bd = 1e9;
      npcs.forEach((n) => { if (!n.alive) return; const to = new T.Vector3(n.grp.position.x - origin.x, 0, n.grp.position.z - origin.z); const d = to.length(); if (d > 95) return; to.normalize(); if (to.dot(dir) > 0.985 && d < bd) { bd = d; best = n; } });
      if (best) { setTimeout(() => killNPC(best), 50); addWanted(1); fitAdd("hits", 1); }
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
        inCar = v; stats.car = true; carStolen(v); v.speed = 0; if (char) char.visible = false; carHintEl.textContent = "";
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
    };
    const GRID = ["carscan", "valet", "ride", "homes", "bank", "fitness", "buzz", "gallery", "news", "weather", "jobs", "settings"], DOCK = ["phone", "messages", "camera", "map"];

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
      { name: "Dex", role: "Mechanic", col: "#f59e0b", svc: "Bring my car", price: () => 250, run() {
        if (inCar) return { fail: "You're already driving, genius." };
        if (!vehicles.length) return { fail: "No cars around yet. Give me a minute." };
        let best = vehicles[0], bd = 1e9; vehicles.forEach((v) => { const d = v.pos.distanceTo(player.pos); if (d < bd) { bd = d; best = v; } });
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
        if (inv.revolver) ammo = 6; inv.grenade += 2; updateWeaponHUD();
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
      pickups.forEach((pu) => { if (pu.got) return; g.fillStyle = pu.key === "revolver" ? "#ffd23f" : "#66ff88"; g.beginPath(); g.arc((pu.spot.x - player.pos.x) * sc, (pu.spot.z - player.pos.z) * sc, 4.5, 0, 7); g.fill(); });
      npcs.forEach((n) => { if (!n.alive) return; g.fillStyle = "#94a3b8"; g.fillRect((n.grp.position.x - player.pos.x) * sc - 1.5, (n.grp.position.z - player.pos.z) * sc - 1.5, 3, 3); });
      const blink = Math.floor(nowMs() / 300) % 2;
      cops.forEach((c) => { g.fillStyle = blink ? "#3b82f6" : "#ef4444"; g.beginPath(); g.arc((c.grp.position.x - player.pos.x) * sc, (c.grp.position.z - player.pos.z) * sc, 3.5, 0, 7); g.fill(); });
      g.rotate(-player.yaw + Math.PI); g.fillStyle = "#38bdf8"; g.strokeStyle = "#fff"; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(0, -8); g.lineTo(-5.5, 6); g.lineTo(0, 3); g.lineTo(5.5, 6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }

    // ---- jobs ----
    const JOBS = [
      { id: "gun", name: "Find the magnum", tip: "Follow the yellow ring on Maps.", pay: 500, done: () => pickups.some((p) => p.key === "revolver" && p.got) },
      { id: "nade", name: "Stock up on grenades", tip: "Green ring on Maps.", pay: 300, done: () => pickups.some((p) => p.key === "grenade" && p.got) },
      { id: "car", name: "Take a car", tip: "Walk up to a car and press E or ENTER.", pay: 400, done: () => stats.car },
      { id: "heat", name: "Shake off 3 stars", tip: "Get 3 stars, then lose them.", pay: 1000, done: () => stats.maxWanted >= 3 && wanted === 0 },
    ];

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
    function openSpot(x, z) { for (let r = 0; r < 40; r += 3) for (let a = 0; a < 6.28; a += 0.8) { const nx = clamp(x + Math.cos(a) * r, -140, 140), nz = clamp(z + Math.sin(a) * r, -140, 140); if (!nearestBlocked(nx, nz) && !nearestBlocked(nx + 1.5, nz) && !nearestBlocked(nx - 1.5, nz)) return [nx, nz]; } return [0, 8]; }
    let PLACES = null;
    const places = () => PLACES || (PLACES = [["Downtown", 0, 8, "Center"], ["North End", 0, -110, "North"], ["South Pier", 0, 110, "Waterfront"], ["East Market", 110, 0, "East"], ["West Docks", -110, 0, "West"], ["Hilltop", 90, -90, "Uptown"], ["Old Town", -90, 90, "Historic"]].map((p) => { const s = openSpot(p[1], p[2]); return { name: p[0], x: s[0], z: s[1], area: p[3] }; }));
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
      setTimeout(() => { player.pos.set(p.x, 0, p.z); }, 900);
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
      return { now: Math.round(base + 3 * Math.sin((hr - 9) / 24 * 6.28)), c: hr > 19 || hr < 6 ? "moon" : cond(1), hours, today: [base + 5, base - 6], tomorrow: [base + 4 - (seed % 3), base - 7], sunset: "6:" + String(5 + (seed % 20)).padStart(2, "0") + " PM" };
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
      if (!(phoneOpen && phoneView === "camera" && camSelfie) || inCar || cine.active) return false;
      const f = player.yaw; camera.position.set(player.pos.x + Math.sin(f) * 4.6, 4.3, player.pos.z + Math.cos(f) * 4.6);
      camera.lookAt(player.pos.x, 3.5, player.pos.z); return true;
    }

    const EXTRA = {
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
            <div class="gph-scan-tip">${t.owned ? "This one's yours. No alarm will go off." : i.alarm ? "Taking it sets off the alarm (+1 star)." : "Quiet car. Nobody will notice."}${!t.owned && i.tracker ? " The tracker tips off police after 15 seconds of driving." : ""}</div></div>`;
        } else html += `<div class="gph-empty">${svg("carscan", 40)}<div>No car in range.</div><small>Walk up to a parked car to scan it.</small></div>`;
        html += `<div class="gph-sec">Nearby</div>` + (near.length ? near.slice(0, 5).map((x) => `<div class="gph-tx" data-nav><span>${escP(x.v.name)}<small>${carInfo(x.v).risk} to take</small></span><b>${Math.round(x.d * 3.28)} ft</b></div>`).join("") : `<div class="gph-empty small">No cars around.</div>`);
        show("carscan", html, true);
      },
      valet() {
        show("valet", bar("Valet") + `<div class="gph-sub">My vehicles · ${spotsOwned() ? spotsOwned() + " garage spot" + (spotsOwned() > 1 ? "s" : "") : "no garage yet"}</div>` +
          (vehicles.length ? vehicles.map((v, i) => `<div class="gph-veh ${v === inCar ? "on" : ""}"><span class="gph-veh-ic">${svg("valet", 20)}</span><span class="gph-inm">${escP(v.name)}<small>${v === inCar ? "You're driving it" : Math.round(v.pos.distanceTo(player.pos) * 3.28) + " ft away"}</small></span>${v === inCar ? "" : `<button class="gph-pay" data-nav data-veh="${i}">Deliver $100</button>`}</div>`).join("") : `<div class="gph-empty">No vehicles yet.</div>`), true);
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
          show("ride", bar("Ride") + `<div class="gph-sub">Where to?</div>` + ps2.map((p, i) => `<button class="gph-item" data-nav data-pl="${i}"><span class="gph-av" style="background:#e11d48">${svg("map", 16)}</span><span class="gph-inm">${escP(p.name)}<small>${escP(p.area)} · ${rideFt(p).toLocaleString("en-US")} ft</small></span><span class="gph-chev">›</span></button>`).join(""));
          gphScreen.querySelectorAll("[data-pl]").forEach((b) => b.onclick = () => { rideTo = ps2[+b.dataset.pl]; EXTRA.ride(); });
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
          <div class="gph-wx-card"><div class="gph-wx-ttl">2-day forecast</div><div class="gph-wx-row"><span>Today</span>${wx("sun", 18)}<b>${w.today[0]}° / ${w.today[1]}°</b></div><div class="gph-wx-row"><span>Tomorrow</span>${wx("cloud", 18)}<b>${w.tomorrow[0]}° / ${w.tomorrow[1]}°</b></div></div>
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
        show("map", bar("Maps", `<button class="gph-zm" data-nav data-z="-1">−</button><button class="gph-zm" data-nav data-z="1">+</button>`) +
          `<canvas id="gph-map" width="232" height="300"></canvas><div class="gph-legend"><span><i style="background:#38bdf8"></i>You</span><span><i style="background:#ffd23f"></i>Magnum</span><span><i style="background:#66ff88"></i>Grenades</span><span><i style="background:#f8fafc"></i>Cars</span><span><i style="background:#3b82f6"></i>Police</span></div>`);
        gphScreen.querySelectorAll(".gph-zm").forEach((b) => b.onclick = () => { mapZoom = clamp(mapZoom * (b.dataset.z > 0 ? 1.4 : 1 / 1.4), 0.25, 2.5); drawPhoneMap(); });
        drawPhoneMap(); return;
      }
      if (id === "bank") {
        html = bar("Bank") + `<div class="gph-card"><small>Checking · Coastline Bank</small><b>${money(ps.cash)}</b><span>•••• 4720</span></div><div class="gph-sec">Recent activity</div>` +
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
        show("jobs", bar("Jobs") + JOBS.map((j) => { const claimed = !!pset.jobs[j.id], ok = j.done();
          return `<div class="gph-job ${claimed ? "claimed" : ok ? "ready" : ""}"><span class="gph-inm">${escP(j.name)}<small>${claimed ? "Paid" : ok ? "Done! Collect your pay." : escP(j.tip)}</small></span>${claimed ? `<span class="gph-pay done">✓</span>` : ok ? `<button class="gph-pay" data-nav data-job="${j.id}">${money(j.pay)}</button>` : `<span class="gph-pay off">${money(j.pay)}</span>`}</div>`; }).join(""));
        gphScreen.querySelectorAll("[data-job]").forEach((b) => b.onclick = () => { const j = JOBS.find((x) => x.id === b.dataset.job); if (!j || pset.jobs[j.id]) return; pset.jobs[j.id] = 1; setCash(ps.cash + j.pay, "Job · " + j.name); addMsg("Dispatch", "Nice work on \"" + j.name + "\". " + money(j.pay) + " sent to your account."); phoneApp("jobs"); });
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
          `<div class="gph-sec">Wallpaper</div><div class="gph-walls">${WALLS.map((w, i) => `<button class="gph-wl ${i === pset.wall ? "on" : ""}" data-nav data-wall="${i}" style="background:${w.bg}" aria-label="${w.n}"><span>${w.n}</span></button>`).join("")}</div>`, true);
        gphScreen.querySelector('[data-set="gfx"]').onclick = () => { setQuality(QUALITIES[(QUALITIES.indexOf(quality) + 1) % QUALITIES.length]); phoneApp("settings"); };
        gphScreen.querySelector('[data-set="cheats"]').onclick = () => phoneApp("cheats");
        gphScreen.querySelectorAll("[data-ring]").forEach((b) => b.onclick = () => { pset.ringtone = b.dataset.ring; saveP(); const was = pset.sound; pset.sound = true; ring(); pset.sound = was; phoneApp("settings"); });
        gphScreen.querySelector('[data-set="sound"]').onclick = () => { pset.sound = !pset.sound; saveP(); phoneApp("settings"); };
        gphScreen.querySelectorAll("[data-wall]").forEach((b) => b.onclick = () => { pset.wall = +b.dataset.wall; applyWall(); saveP(); phoneApp("settings"); });
        return;
      }
      phoneHome();
    }
    function phoneThread(name) {
      threadOf = name; const t = pset.threads[name] || [];
      show("thread", bar(escP(name)) + `<div class="gph-bubbles">${t.map((m) => `<div class="gph-bub ${m.in ? "in" : "out"}">${escP(m.t)}</div>`).join("")}</div>` +
        `<div class="gph-quick">${["👍", "On my way", "Can't talk"].map((q) => `<button data-nav data-q="${escP(q)}">${escP(q)}</button>`).join("")}</div>`);
      const b = gphScreen.querySelector(".gph-bubbles"); gphScreen.scrollTop = gphScreen.scrollHeight;
      gphScreen.querySelectorAll("[data-q]").forEach((x) => x.onclick = () => { t.push({ in: false, t: x.dataset.q }); pset.threads[name] = t; saveP(); tone([520], 0.06, 0.03); phoneThread(name); });
      void b;
    }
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
      keys[k] = e.type === "keydown";
      if (phoneOpen && e.type === "keydown" && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Backspace", "Escape"].includes(e.key)) { phoneKey(e.key); e.preventDefault(); return; }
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
        const spd = (running ? 12 * cardioBoost() : 6) * mag;
        const nx = player.pos.x + Math.sin(dir) * spd * dt;
        const nz = player.pos.z + Math.cos(dir) * spd * dt;
        if (!nearestBlocked(nx, player.pos.z)) player.pos.x = nx;
        if (!nearestBlocked(player.pos.x, nz)) player.pos.z = nz;
        player.pos.x = clamp(player.pos.x, -150, 150); player.pos.z = clamp(player.pos.z, -150, 150);
        fitTrack(spd * dt, running);   // phone Fitness app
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
      phoneFrame();

      // camera
      if (cine.active) {
        cineCamera(dt);
      } else if (selfieCamera()) {
        // phone camera in selfie mode faces the player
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
