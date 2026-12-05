/* Auto Clicker — laid out like OP Auto Clicker 3.0 (click interval, click options, click repeat,
   cursor position, Start/Stop, Hotkey setting, Record & Playback), with its grey mouse logo.
   Original notes:
   You set a fixed click point (its own cursor marker, drawn inverted so it shows on any
   background); the clicker clicks THERE at up to 200 clicks/second, so it keeps clicking the
   same spot while your real mouse is free to do other things. (A "Follow mouse" option can
   make it track the pointer instead.) Toggle with the Start button or F6. Point it at the
   Microsoft Store's "Get" / price button and it buys apps — which still spends the sim's
   balance, so it's "not actually free", just automated. It clicks real sim UI only; it
   never leaves the page and does nothing to your real device. */
(function () {
  "use strict";
  if (window.AutoClicker) return;

  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Logo: the plain grey mouse of OP Auto Clicker.
  const LOGO = `<svg viewBox="0 0 48 48" width="100%" height="100%"><g fill="#9e9e9e"><path d="M11.5 18.2V16A12.5 12.5 0 0 1 23 3.6v14.6z"/><path d="M25 3.6A12.5 12.5 0 0 1 36.5 16v2.2H25z"/><path d="M11.5 20.2h25V32a12.5 12.5 0 0 1-25 0z"/></g></svg>`;
  try { if (window.Icon && Icon.register) Icon.register("autoclicker", LOGO); } catch (e) {}

  const DEF = { h: 0, m: 0, s: 0, ms: 100, button: "left", type: "single", repeat: "until", times: 1, pos: "current", x: 0, y: 0, hotkey: "F6", rec: [] };
  const cfg = () => {
    State.data.appData = State.data.appData || {};
    const c = (State.data.appData.autoclicker = Object.assign({}, DEF, State.data.appData.autoclicker));
    if (!Array.isArray(c.rec)) c.rec = [];
    return c;
  };
  const intervalMs = (c) => clamp(((+c.h || 0) * 3600 + (+c.m || 0) * 60 + (+c.s || 0)) * 1000 + (+c.ms || 0), 5, 864e5);

  let running = false, timer = 0, count = 0;
  let mx = innerWidth / 2, my = innerHeight / 2;     // live pointer
  let tx = null, ty = null;                           // picked location
  let marker = null, arming = false, badge = null, panels = [];
  let recording = false, recLast = 0, playing = false;

  function track(e) {
    const t = e.touches && e.touches[0];
    mx = t ? t.clientX : e.clientX; my = t ? t.clientY : e.clientY;
  }
  addEventListener("mousemove", track, true);
  addEventListener("touchmove", track, true);
  addEventListener("pointermove", track, true);

  // ---- the picked location marker (an inverted cursor) ----
  function placeMarker(x, y) {
    tx = x; ty = y;
    const c = cfg(); c.x = Math.round(x); c.y = Math.round(y); c.pos = "pick"; State.save();
    if (!marker) {
      marker = el(`<div class="ac-marker gbs-skip" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 8.5-6.3 1.4 4 7.1-2.8 1.6-4-7.1L4 18z" fill="#fff" stroke="#000" stroke-width="1"/></svg>
        <span class="ac-marker-ring"></span></div>`);
      document.body.appendChild(marker);
    }
    marker.style.left = x + "px"; marker.style.top = y + "px";
    marker.classList.toggle("ac-hide", cfg().pos !== "pick");
    panels.forEach(syncPanel);
  }
  function clearMarker() { tx = ty = null; if (marker) marker.classList.add("ac-hide"); panels.forEach(syncPanel); }
  function showMarkerFromCfg() { const c = cfg(); if (c.pos === "pick") placeMarker(c.x, c.y); else if (marker) marker.classList.add("ac-hide"); }

  function armTarget() {
    if (arming) return;
    arming = true;
    document.body.classList.add("ac-arming");
    const hint = el(`<div class="ac-arm-hint gbs-skip">Click where you want it to click (Esc to cancel)</div>`);
    document.body.appendChild(hint);
    const onDown = (e) => {
      if (e.target.closest(".ac-win, .ac-badge, .ac-arm-hint")) return;
      e.preventDefault(); e.stopPropagation();
      // swallow the click that follows this press, so picking a spot doesn't click it
      const eat = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
      ["mousedown", "mouseup", "click", "pointerup"].forEach((t2) => addEventListener(t2, eat, { capture: true, once: true }));
      setTimeout(() => ["mousedown", "mouseup", "click", "pointerup"].forEach((t2) => removeEventListener(t2, eat, true)), 600);
      const t = e.touches && e.touches[0];
      placeMarker(t ? t.clientX : e.clientX, t ? t.clientY : e.clientY);
      done();
    };
    const done = () => {
      arming = false; document.body.classList.remove("ac-arming");
      hint.remove();
      removeEventListener("pointerdown", onDown, true);
      removeEventListener("keydown", onEsc, true);
    };
    const onEsc = (e) => { if (e.key === "Escape") { e.preventDefault(); done(); } };
    addEventListener("pointerdown", onDown, true);
    addEventListener("keydown", onEsc, true);
  }

  // One click (or double click) with the chosen mouse button at x, y.
  function clickAt(x, y, button, type) {
    const target = document.elementFromPoint(x, y);
    if (!target) return false;
    if (target.closest(".ac-win, .ac-badge, .ac-marker, .ac-arm-hint")) return false;
    const btn = button === "right" ? 2 : button === "middle" ? 1 : 0;
    const opts = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, view: window, button: btn, buttons: 1 << (btn === 2 ? 1 : btn === 1 ? 2 : 0) };
    const once = (detail) => {
      const o = Object.assign({ detail }, opts);
      target.dispatchEvent(new PointerEvent("pointerdown", Object.assign({ pointerId: 1, pointerType: "mouse", isPrimary: true }, o)));
      target.dispatchEvent(new MouseEvent("mousedown", o));
      target.dispatchEvent(new PointerEvent("pointerup", Object.assign({ pointerId: 1, pointerType: "mouse", isPrimary: true }, o)));
      target.dispatchEvent(new MouseEvent("mouseup", o));
      if (btn === 0) target.dispatchEvent(new MouseEvent("click", o));
      else if (btn === 2) target.dispatchEvent(new MouseEvent("contextmenu", o));
      else target.dispatchEvent(new MouseEvent("auxclick", o));
    };
    try {
      once(1);
      if (type === "double") { once(2); if (btn === 0) target.dispatchEvent(new MouseEvent("dblclick", Object.assign({ detail: 2 }, opts))); }
    } catch (e) { return false; }
    return true;
  }

  function start() {
    if (running || playing) return;
    const c = cfg();
    running = true; count = 0;
    showBadge();
    const tick = () => {
      const c2 = cfg();
      const x = c2.pos === "pick" ? c2.x : mx, y = c2.pos === "pick" ? c2.y : my;
      clickAt(x, y, c2.button, c2.type); count++;
      updateBadge(); panels.forEach(syncPanel);
      if (c2.repeat === "times" && count >= Math.max(1, +c2.times || 1)) stop();
    };
    tick();
    if (running) timer = setInterval(tick, intervalMs(c));
    panels.forEach(syncPanel);
  }
  function stop() {
    if (playing) playing = false;
    if (!running) { panels.forEach(syncPanel); return; }
    running = false; clearInterval(timer); timer = 0;
    hideBadge(); panels.forEach(syncPanel);
  }
  const toggle = () => (running || playing ? stop() : start());

  // ---- Record & Playback: record your clicks (where and when), then play them back ----
  function onRecDown(e) {
    if (!recording) return;
    if (e.target.closest(".ac-win, .ac-badge, .ac-marker, .ac-arm-hint, .ac-rec-bar")) return;
    const now = performance.now(), c = cfg();
    c.rec.push([Math.round(e.clientX), Math.round(e.clientY), c.rec.length ? Math.round(now - recLast) : 0, e.button === 2 ? "right" : e.button === 1 ? "middle" : "left"]);
    recLast = now; if (c.rec.length > 500) c.rec.shift();
    State.save(); panels.forEach(syncPanel);
  }
  function startRecording() { const c = cfg(); c.rec = []; State.save(); recording = true; recLast = performance.now(); addEventListener("pointerdown", onRecDown, true); panels.forEach(syncPanel); }
  function stopRecording() { recording = false; removeEventListener("pointerdown", onRecDown, true); panels.forEach(syncPanel); }
  async function playback() {
    const c = cfg(); if (!c.rec.length || running || playing) return;
    playing = true; count = 0; showBadge(); panels.forEach(syncPanel);
    const rounds = c.repeat === "times" ? Math.max(1, +c.times || 1) : Infinity;
    for (let r = 0; r < rounds && playing; r++) {
      for (const [x, y, dt, b] of c.rec) {
        if (!playing) break;
        await new Promise((res) => setTimeout(res, Math.max(dt, 30)));
        if (!playing) break;
        clickAt(x, y, b, "single"); count++; updateBadge(); panels.forEach(syncPanel);
      }
      if (playing) await new Promise((res) => setTimeout(res, intervalMs(c)));
    }
    playing = false; hideBadge(); panels.forEach(syncPanel);
  }

  function showBadge() {
    if (badge) return;
    badge = el(`<div class="ac-badge gbs-skip" role="status"><span class="ac-badge-ic">${LOGO}</span> OP Auto Clicker <b class="ac-badge-n">0</b> · ${esc(cfg().hotkey)} to stop</div>`);
    document.body.appendChild(badge);
  }
  function updateBadge() { if (badge) { const n = badge.querySelector(".ac-badge-n"); if (n) n.textContent = count; } }
  function hideBadge() { if (badge) { badge.remove(); badge = null; } }

  function syncPanel(p) {
    if (!p.isConnected) return;
    const c = cfg(), busy = running || playing;
    const hk = c.hotkey;
    p.querySelector(".ac-start").textContent = `Start (${hk})`;
    p.querySelector(".ac-stop").textContent = `Stop (${hk})`;
    p.querySelector(".ac-start").disabled = busy || recording;
    p.querySelector(".ac-stop").disabled = !busy;
    p.querySelector(".ac-status").textContent = recording ? `Recording… ${c.rec.length} click${c.rec.length === 1 ? "" : "s"} recorded` : playing ? `Playing back · ${count} click${count === 1 ? "" : "s"}` : running ? `Clicking · ${count} click${count === 1 ? "" : "s"}` : "Ready";
    p.querySelector(".ac-x").value = c.x; p.querySelector(".ac-y").value = c.y;
    p.querySelectorAll("input[name^=acpos]").forEach((r) => { r.checked = r.value === c.pos; });
    p.querySelectorAll("input[name^=acrep]").forEach((r) => { r.checked = r.value === c.repeat; });
    p.querySelectorAll("fieldset, .ac-bigbtn:not(.ac-stop)").forEach((f) => { if (f.matches("fieldset")) f.disabled = busy; });
    const rb = p.querySelector(".ac-rec-toggle"); if (rb) { rb.textContent = recording ? "Stop recording" : "Record"; rb.classList.toggle("ac-recording", recording); rb.disabled = busy; }
    const pb = p.querySelector(".ac-rec-play"); if (pb) pb.disabled = recording || busy || !c.rec.length;
    const rn = p.querySelector(".ac-rec-n"); if (rn) rn.textContent = c.rec.length ? `${c.rec.length} recorded click${c.rec.length === 1 ? "" : "s"}` : "Nothing recorded yet";
  }

  function open() {
    const ref = WM.createWindow({ title: "OP Auto Clicker 3.0", icon: Icon.mini("autoclicker", "OP Auto Clicker"), width: Math.min(540, innerWidth - 24), height: Math.min(470, innerHeight - 90), appId: "autoclicker" });
    const body = ref.body || ref.content || (ref.el && ref.el.querySelector(".win-body"));
    const c = cfg(), uid = Math.random().toString(36).slice(2, 7);
    const num = (cls, v, w) => `<input class="${cls}" type="number" min="0" value="${v}" style="width:${w || 58}px" inputmode="numeric">`;
    const keys = Array.from({ length: 12 }, (_, i) => "F" + (i + 1));
    const root = el(`
      <div class="ac-win">
        <fieldset class="ac-g"><legend>Click interval</legend>
          <div class="ac-iv">${num("ac-h", c.h)}<span>hours</span>${num("ac-m", c.m)}<span>mins</span>${num("ac-s", c.s)}<span>secs</span>${num("ac-ms", c.ms)}<span>milliseconds</span></div>
        </fieldset>
        <div class="ac-two">
          <fieldset class="ac-g"><legend>Click options</legend>
            <label class="ac-l"><span>Mouse button:</span><select class="ac-btn"><option value="left">Left</option><option value="right">Right</option><option value="middle">Middle</option></select></label>
            <label class="ac-l"><span>Click type:</span><select class="ac-type"><option value="single">Single</option><option value="double">Double</option></select></label>
          </fieldset>
          <fieldset class="ac-g"><legend>Click repeat</legend>
            <div class="ac-l"><label class="ac-r"><input type="radio" name="acrep${uid}" value="times"> Repeat</label><span class="ac-spin"><input class="ac-times" type="number" min="1" value="${c.times}" inputmode="numeric"><span class="ac-spin-b"><button type="button" data-d="1" aria-label="More">▲</button><button type="button" data-d="-1" aria-label="Fewer">▼</button></span></span><span>times</span></div>
            <label class="ac-r"><input type="radio" name="acrep${uid}" value="until"> Repeat until stopped</label>
          </fieldset>
        </div>
        <fieldset class="ac-g"><legend>Cursor position</legend>
          <div class="ac-cp"><label class="ac-r"><input type="radio" name="acpos${uid}" value="current"> Current location</label>
            <span class="ac-grow"></span>
            <input type="radio" name="acpos${uid}" value="pick" aria-label="Picked location"><button type="button" class="ac-pick">Pick location</button>
            <label class="ac-xy">X ${num("ac-x", c.x, 56)}</label><label class="ac-xy">Y ${num("ac-y", c.y, 56)}</label></div>
        </fieldset>
        <div class="ac-btns">
          <button type="button" class="ac-bigbtn ac-start">Start (F6)</button>
          <button type="button" class="ac-bigbtn ac-stop" disabled>Stop (F6)</button>
          <button type="button" class="ac-bigbtn ac-hk">Hotkey setting</button>
          <button type="button" class="ac-bigbtn ac-rp">Record &amp; Playback</button>
        </div>
        <div class="ac-sub ac-hk-pane" hidden>
          <label class="ac-l"><span>Start / Stop hotkey:</span><select class="ac-hkey">${keys.map((k) => `<option${k === c.hotkey ? " selected" : ""}>${k}</option>`).join("")}</select></label>
        </div>
        <div class="ac-sub ac-rp-pane" hidden>
          <button type="button" class="ac-smbtn ac-rec-toggle">Record</button>
          <button type="button" class="ac-smbtn ac-rec-play">Play</button>
          <span class="ac-rec-n"></span>
        </div>
        <div class="ac-status" role="status">Ready</div>
      </div>`);
    body.appendChild(root);
    panels.push(root);
    const q = (s2) => root.querySelector(s2);
    q(".ac-btn").value = c.button; q(".ac-type").value = c.type;
    const saveNum = (cls, key, min) => { const i = q(cls); i.onchange = () => { const v = Math.max(min, Math.floor(+i.value || 0)); i.value = v; cfg()[key] = v; State.save(); }; };
    saveNum(".ac-h", "h", 0); saveNum(".ac-m", "m", 0); saveNum(".ac-s", "s", 0); saveNum(".ac-ms", "ms", 0); saveNum(".ac-times", "times", 1);
    q(".ac-x").onchange = q(".ac-y").onchange = () => { placeMarker(Math.max(0, +q(".ac-x").value || 0), Math.max(0, +q(".ac-y").value || 0)); };
    q(".ac-btn").onchange = () => { cfg().button = q(".ac-btn").value; State.save(); };
    q(".ac-type").onchange = () => { cfg().type = q(".ac-type").value; State.save(); };
    root.querySelectorAll(`input[name=acrep${uid}]`).forEach((r) => r.onchange = () => { cfg().repeat = r.value; State.save(); panels.forEach(syncPanel); });
    root.querySelectorAll(`input[name=acpos${uid}]`).forEach((r) => r.onchange = () => { cfg().pos = r.value; State.save(); showMarkerFromCfg(); panels.forEach(syncPanel); });
    root.querySelectorAll(".ac-spin-b button").forEach((b) => b.onclick = () => { const i = q(".ac-times"); i.value = Math.max(1, (+i.value || 1) + +b.dataset.d); i.onchange(); cfg().repeat = "times"; State.save(); panels.forEach(syncPanel); });
    q(".ac-pick").onclick = armTarget;
    q(".ac-start").onclick = start;
    q(".ac-stop").onclick = stop;
    q(".ac-hk").onclick = () => { const pn = q(".ac-hk-pane"); pn.hidden = !pn.hidden; q(".ac-rp-pane").hidden = true; };
    q(".ac-rp").onclick = () => { const pn = q(".ac-rp-pane"); pn.hidden = !pn.hidden; q(".ac-hk-pane").hidden = true; };
    q(".ac-hkey").onchange = () => { cfg().hotkey = q(".ac-hkey").value; State.save(); panels.forEach(syncPanel); };
    q(".ac-rec-toggle").onclick = () => (recording ? stopRecording() : startRecording());
    q(".ac-rec-play").onclick = playback;
    showMarkerFromCfg();
    syncPanel(root);
    return ref;
  }

  addEventListener("keydown", (e) => {
    // F-keys type nothing, so the hotkey works everywhere (like OP's global hotkey)
    if (e.key === cfg().hotkey) { e.preventDefault(); if (recording) stopRecording(); else toggle(); }
  }, true);

  if (window.AppRegistry) AppRegistry.autoclicker = function () { return open(); };
  try {
    if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === "autoclicker"))
      Catalog.storeApps.push({ id: "autoclicker", name: "Auto Clicker", cat: "Utilities", price: 0, builtin: "autoclicker", desc: "OP Auto Clicker 3.0: set the click interval (hours, minutes, seconds, milliseconds), left/right/middle button, single or double clicks, repeat a number of times or until stopped, click where the mouse is or at a picked location, change the hotkey (F6), and record & play back clicks. It clicks inside Windows 12 only." });
    const ex = (window.EXTRA_DEFAULT_APPS = window.EXTRA_DEFAULT_APPS || []);
    if (ex.indexOf("autoclicker") < 0) ex.push("autoclicker");
  } catch (e) {}

  window.AutoClicker = { start, stop, toggle, open, setPoint: placeMarker, armTarget, clearPoint: clearMarker, setInterval: (ms) => { const c = cfg(); c.h = c.m = c.s = 0; c.ms = clamp(ms, 5, 864e5); State.save(); }, record: startRecording, stopRecording, playback, running: () => running || playing };
})();
