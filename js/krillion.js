/* Krillion — a Store listing that plays "Krillion Unlimited", the version of the rare-answer trivia game
   hosted by Everythingle at https://everythingle.com/games/krillion/. The original game is the daily
   Krillion at https://krillion.io/ (an independent developer's site). Neither is part of Windows 12, and
   nothing is recreated or copied here: the window is a LOCKED mini browser around a plain <iframe>.
     - Bar: only a Reload button and, centred, a non-editable address pill with a lock that names the
       site really being shown — "everythingle.com" — in the Mojang pixel face with pink/cyan offsets.
     - Loading screen (every open and every Reload): "Credit to krillion.io" in that same face (the only
       other place it is used) and a small "Hosted by Everythingle" line.
     - krillion.io itself sends `X-Frame-Options: SAMEORIGIN` + `frame-ancestors 'self'`, so it can't be
       framed; Everythingle's page sends neither. No proxying, no copied HTML — just the iframe.
     - If the frame is readable and still empty ("blocked"), a notice box says so. If nothing has loaded
       after a while ("stalled") or the device is offline, a slim hint strip appears under the bar. Both
       offer "Open in a new tab". A cross-origin page that fired load is treated as loaded (we can't see
       inside it). The footer always links to the original on krillion.io (new tab).
   The iframe is sandboxed WITHOUT allow-top-navigation, so the embedded page can never navigate the
   simulation away. Styles are injected here (every class prefixed kr-). Icon: assets/krillion.png
   (fallback: the SVG registered below, same artwork as assets/krillion.svg). */
(function () {
  "use strict";
  if (window.Krillion) return;

  const URL_ = "https://everythingle.com/games/krillion/"; // what the window shows (it allows framing)
  const HOST = "everythingle.com";
  const ORIGINAL_URL = "https://krillion.io/";             // the original game: credited, linked, never framed
  const ORIGINAL_HOST = "krillion.io";
  const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals";
  const ALLOW = "autoplay; fullscreen; clipboard-write";
  const STALL_MS = 9000;    // no load event yet (slow / offline / engine that never fires it) -> say so
  const CREDIT_MS = 1500;   // the credit screen stays at least this long so it can be read
  // "MojangRegular" is declared in css/style.css (assets/MojangRegular.ttf, a CC0 FontStruct face).
  const PIXEL = '"MojangRegular", "MojangBold", ui-monospace, "SF Mono", Menlo, Consolas, "Courier New", monospace';

  function el(html) { const d = document.createElement("div"); d.innerHTML = String(html).trim(); return d.firstElementChild; }
  const svg = (p, s) => `<svg viewBox="0 0 24 24" width="${s || 18}" height="${s || 18}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${p}</svg>`;
  const IC = {
    lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/><path d="M12 14.6v2.2"/>', 15),
    reload: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.2h-4.2"/>', 18),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><path d="M12 7.6v.2"/>', 20),
    ext: svg('<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5 11 13"/><path d="M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10"/>', 16),
    x: svg('<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>', 16),
  };

  // Generic, original icon (a globe and a question bubble) — not Krillion's own logo.
  const ICON_SVG = `<svg viewBox="0 0 256 256" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="krIcBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#26307a"/><stop offset="1" stop-color="#0b1030"/></linearGradient><linearGradient id="krIcQ" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff86c0"/><stop offset="1" stop-color="#e2378a"/></linearGradient></defs><rect x="8" y="8" width="240" height="240" rx="58" fill="url(#krIcBg)"/><g fill="none" stroke="#5fe3ff" stroke-width="11" stroke-linecap="round"><circle cx="110" cy="110" r="62"/><ellipse cx="110" cy="110" rx="26" ry="62"/><path d="M48 110h124M58 78h104M58 142h104"/></g><circle cx="178" cy="178" r="52" fill="url(#krIcQ)" stroke="#0b1030" stroke-width="10"/><path d="M162 163.5a16.5 16.5 0 1 1 23.2 15.1c-5 2.3-7.2 5.6-7.2 10.4v2.5" fill="none" stroke="#fff" stroke-width="11.5" stroke-linecap="round"/><circle cx="178" cy="208" r="7" fill="#fff"/></svg>`;

  const CSS = `
.win-body.kr-host { padding: 0; overflow: hidden; }
.kr {
  --kr-navy: #0b1026; --kr-navy-2: #121a3d; --kr-pill: #0f1635; --kr-line: rgba(95, 227, 255, .28);
  --kr-pink: #ff7ab8; --kr-cyan: #5fe3ff; --kr-text: #e8ecff; --kr-dim: #a8b0d6; --kr-hot: #ff3f74; --kr-ice: #35d2ff;
  height: 100%; box-sizing: border-box; padding-bottom: var(--kr-safe-b, 0px);
  display: flex; flex-direction: column; min-width: 0; background: var(--kr-navy); color: var(--kr-text);
  font-family: "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
  --kr-pixel: ${PIXEL};
}
.kr button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
.kr-bar {
  flex: 0 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 8px;
  height: 46px; padding: 0 10px; background: linear-gradient(180deg, var(--kr-navy-2), var(--kr-navy));
  border-bottom: 1px solid var(--kr-line); -webkit-user-select: none; user-select: none;
}
.kr-reload {
  justify-self: start; display: inline-flex; align-items: center; gap: 6px; height: 34px; min-width: 34px; padding: 0 12px 0 9px;
  border: 1px solid rgba(255, 255, 255, .14); border-radius: 17px; background: rgba(255, 255, 255, .06); cursor: pointer;
  font-size: .82rem; font-weight: 600; color: var(--kr-text) !important; touch-action: manipulation;
}
.kr-reload:hover { background: rgba(255, 255, 255, .12); }
.kr-reload:active { background: rgba(255, 255, 255, .18); }
.kr-reload:focus-visible { outline: 2px solid var(--kr-cyan); outline-offset: 2px; }
.kr-reload svg { color: var(--kr-cyan); flex-shrink: 0; }
.kr-pill {
  display: inline-flex; align-items: center; justify-content: center; gap: 9px; height: 32px; min-width: 168px; padding: 0 18px 0 14px;
  border-radius: 16px; background: var(--kr-pill); border: 1px solid var(--kr-line);
  box-shadow: inset 0 0 0 1px rgba(255, 122, 184, .12), 0 0 14px rgba(95, 227, 255, .12);
  cursor: default; pointer-events: none; white-space: nowrap;
}
.kr-pill-ic { width: 16px; height: 16px; display: inline-flex; align-items: center; justify-content: center; color: var(--kr-cyan); flex-shrink: 0; }
.kr-pill-t { font-family: var(--kr-pixel); font-size: 13px; line-height: 1; letter-spacing: 1.5px; text-transform: uppercase; color: #f6f8ff; text-shadow: -1.5px 0 0 var(--kr-hot), 1.5px 0 0 var(--kr-ice); padding-top: 1px; }
.kr-spin { width: 13px; height: 13px; border-radius: 50%; border: 2px solid rgba(95, 227, 255, .25); border-top-color: var(--kr-pink); animation: krSpin .8s linear infinite; }
@keyframes krSpin { to { transform: rotate(360deg); } }
.kr-stage { position: relative; flex: 1; min-height: 0; background: var(--kr-navy); }
.kr-frame { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; display: block; background: transparent; }
.kr-load {
  position: absolute; inset: 0; z-index: 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px;
  padding: 20px; text-align: center; background: linear-gradient(180deg, #0f1740 0%, #0b1026 60%, #080c1e 100%);
  opacity: 1; transition: opacity .28s ease;
}
.kr-load::before { content: ""; position: absolute; inset: 0; pointer-events: none; background: repeating-linear-gradient(0deg, rgba(255, 255, 255, .035) 0 1px, transparent 1px 4px); }
.kr-load.kr-out { opacity: 0; pointer-events: none; }
.kr-load[hidden] { display: none; }
.kr-credit {
  position: relative; max-width: 100%; font-family: var(--kr-pixel); font-size: clamp(17px, 4.6cqw, 40px); line-height: 1.35; letter-spacing: .08em;
  text-transform: uppercase; color: #f6f8ff; text-shadow: -.09em 0 0 var(--kr-hot), .09em 0 0 var(--kr-ice); overflow-wrap: anywhere;
}
.kr-load-sub { position: relative; display: inline-flex; align-items: center; gap: 9px; font-size: .84rem; color: var(--kr-dim); }
.kr-note {
  position: absolute; z-index: 2; top: 14px; left: 50%; transform: translateX(-50%); width: min(520px, calc(100% - 24px));
  display: flex; align-items: flex-start; gap: 10px; padding: 12px 8px 12px 14px; border-radius: 12px;
  background: rgba(15, 22, 53, .97); border: 1px solid var(--kr-line); box-shadow: 0 12px 34px rgba(0, 0, 0, .45);
  font-size: .88rem; line-height: 1.4; animation: krIn .2s ease;
}
.kr-note[hidden] { display: none; }
@keyframes krIn { from { opacity: 0; transform: translate(-50%, -6px); } to { opacity: 1; transform: translate(-50%, 0); } }
.kr-note-ic { color: var(--kr-cyan); flex-shrink: 0; margin-top: 1px; display: inline-flex; }
.kr-note-body { flex: 1; min-width: 0; }
.kr-note-body p { margin: 0 0 10px; color: var(--kr-text); }
.kr-play {
  display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 16px; border: 0; border-radius: 18px; cursor: pointer;
  background: var(--kr-pink); color: #0b1026 !important; font-weight: 700; font-size: .88rem; touch-action: manipulation;
}
.kr-play:hover { background: #ff92c6; }
.kr-play:focus-visible, .kr-note-x:focus-visible { outline: 2px solid var(--kr-cyan); outline-offset: 2px; }
.kr-note-x {
  flex-shrink: 0; width: 34px; height: 34px; margin: -6px 0 0; border: 0; border-radius: 8px; background: transparent; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; color: var(--kr-dim) !important; touch-action: manipulation;
}
.kr-note-x:hover { background: rgba(255, 255, 255, .08); color: var(--kr-text) !important; }
.kr-hint {
  flex: 0 0 auto; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-height: 40px; box-sizing: border-box;
  padding: 4px 6px 4px 12px; background: #151d47; border-bottom: 1px solid var(--kr-line); font-size: .84rem; line-height: 1.35;
  animation: krHintIn .18s ease;
}
.kr-hint[hidden] { display: none; }
@keyframes krHintIn { from { opacity: 0; } to { opacity: 1; } }
.kr-hint-ic { color: var(--kr-cyan); display: inline-flex; flex-shrink: 0; }
.kr-hint-t { flex: 1 1 150px; min-width: 0; color: var(--kr-text); }
.kr-hint-acts { display: inline-flex; align-items: center; gap: 4px; margin-left: auto; }
.kr-hint-play {
  display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 13px; border: 0; border-radius: 15px; cursor: pointer;
  background: var(--kr-pink); color: #0b1026 !important; font-weight: 700; font-size: .8rem; white-space: nowrap; touch-action: manipulation;
}
.kr-hint-play[hidden] { display: none; }
.kr-hint-play:hover { background: #ff92c6; }
.kr-hint-x {
  width: 32px; height: 32px; border: 0; border-radius: 8px; background: transparent; cursor: pointer; touch-action: manipulation;
  display: inline-flex; align-items: center; justify-content: center; color: var(--kr-dim) !important;
}
.kr-hint-x:hover { background: rgba(255, 255, 255, .08); color: var(--kr-text) !important; }
.kr-hint-play:focus-visible, .kr-hint-x:focus-visible { outline: 2px solid var(--kr-cyan); outline-offset: 2px; }
.kr-foot { flex: 0 0 auto; padding: 5px 12px 6px; text-align: center; font-size: .72rem; line-height: 1.5; color: var(--kr-dim); background: var(--kr-navy); border-top: 1px solid rgba(255, 255, 255, .06); }
.kr-foot-o { white-space: nowrap; }
.kr-link { display: inline-flex; align-items: center; gap: 4px; margin: 0; padding: 0 2px; vertical-align: middle; border: 0; background: none; cursor: pointer; font-size: inherit; color: var(--kr-cyan) !important; text-decoration: underline; text-underline-offset: 2px; touch-action: manipulation; }
.kr-link svg { width: 12px; height: 12px; }
.kr-link:focus-visible { outline: 2px solid var(--kr-cyan); outline-offset: 2px; border-radius: 4px; }
.kr-coarse .kr-foot { padding: 4px 12px; }
.kr-coarse .kr-link { min-height: 36px; padding: 0 6px; }
.kr-coarse .kr-bar { height: 52px; }
.kr-coarse .kr-reload { height: 40px; min-width: 40px; border-radius: 20px; }
.kr-coarse .kr-pill { height: 36px; border-radius: 18px; }
.kr-coarse .kr-play { height: 42px; border-radius: 21px; }
.kr-coarse .kr-note-x { width: 42px; height: 42px; }
.kr-coarse .kr-hint { min-height: 52px; }
.kr-coarse .kr-hint-play { height: 40px; border-radius: 20px; padding: 0 16px; }
.kr-coarse .kr-hint-x { width: 42px; height: 42px; }
@container kr (max-width: 430px) {
  .kr-reload span { display: none; }
  .kr-reload { padding: 0; justify-content: center; }
  .kr-pill { min-width: 0; padding: 0 12px; }
}
.kr { container: kr / inline-size; }
@media (prefers-reduced-motion: reduce) {
  .kr-spin { animation-duration: 2.4s; }
  .kr-note, .kr-hint { animation: none; }
  .kr-load { transition: none; }
}`;

  function ensureStyle() {
    if (!document.getElementById("kr-style")) {
      const s = document.createElement("style"); s.id = "kr-style"; s.textContent = CSS; document.head.appendChild(s);
    }
    // Warm up the pixel face (declared with font-display: swap) so the pill and credit don't flash a fallback.
    try { if (document.fonts && document.fonts.load) document.fonts.load('16px "MojangRegular"', "CREDIT TO KRILLION.IO EVERYTHINGLE.COM").catch(() => {}); } catch (e) {}
  }

  function taskbarHeight() {
    const t = document.querySelector(".taskbar");
    if (!t || !t.offsetHeight || getComputedStyle(t).display === "none") return 0;
    const r = t.getBoundingClientRect();
    return r.top > innerHeight / 2 ? Math.min(120, Math.max(0, Math.round(innerHeight - r.top))) : 0;
  }

  let inst = null;

  function open() {
    if (inst && inst.win.isConnected) { inst.focus(); return inst.api; }
    ensureStyle();
    const coarse = !!(window.matchMedia && matchMedia("(pointer: coarse)").matches);
    const availH = innerHeight - taskbarHeight();
    const W = Math.max(340, Math.min(1120, innerWidth - 24)), H = Math.max(380, Math.min(780, availH - 24));
    const left = Math.max(0, Math.round((innerWidth - W) / 2)), top = Math.max(0, Math.min(16, Math.round((availH - H) / 2)));
    let closed = false;
    const timers = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!closed) fn(); }, ms); timers.add(t); return t; };
    const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
    let unfit = null;
    let uncredit = null;
    const cleanup = () => { if (closed) return; closed = true; clearTimers(); if (uncredit) uncredit(); if (unfit) unfit(); if (inst && inst.win === win) inst = null; };

    const ref = WM.createWindow({ title: "Krillion", icon: Icon.mini("krillion", "Krillion"), width: W, height: H, left, top, appId: "krillion", onClose: () => cleanup() });
    const body = ref.body, win = ref.win || body.closest(".win");
    win.classList.add("kr-win"); body.classList.add("kr-host");
    win.addEventListener("wm-cleanup", cleanup);
    // iPad (either orientation) and small screens: use the whole screen.
    if (coarse || innerWidth < 900 || availH < 600) {
      try { const mx = win.querySelector(".win-controls .max"); if (mx && !mx.disabled && !win.classList.contains("maximized")) mx.click(); } catch (e) {}
    }

    body.innerHTML = `<div class="kr${coarse ? " kr-coarse" : ""}">
      <div class="kr-bar">
        <button type="button" class="kr-reload" aria-label="Reload ${HOST}" title="Reload">${IC.reload}<span>Reload</span></button>
        <div class="kr-pill" role="img" aria-label="Address: ${HOST}, locked"><span class="kr-pill-ic">${IC.lock}</span><span class="kr-pill-t">${HOST}</span></div>
        <span aria-hidden="true"></span>
      </div>
      <div class="kr-hint" role="status" hidden>
        <span class="kr-hint-ic">${IC.info}</span>
        <span class="kr-hint-t"></span>
        <span class="kr-hint-acts">
          <button type="button" class="kr-hint-play">Open in a new tab ${IC.ext}</button>
          <button type="button" class="kr-hint-x" aria-label="Dismiss" title="Dismiss">${IC.x}</button>
        </span>
      </div>
      <div class="kr-stage">
        <div class="kr-load" role="status" aria-live="polite">
          <div class="kr-credit">Credit to ${ORIGINAL_HOST}</div>
          <div class="kr-load-sub"><span class="kr-spin" aria-hidden="true"></span><span>Hosted by Everythingle</span></div>
        </div>
        <div class="kr-note" role="status" hidden>
          <span class="kr-note-ic">${IC.info}</span>
          <div class="kr-note-body">
            <p>${HOST} didn't load in this window.</p>
            <button type="button" class="kr-play">Open in a new tab ${IC.ext}</button>
          </div>
          <button type="button" class="kr-note-x" aria-label="Dismiss" title="Dismiss">${IC.x}</button>
        </div>
      </div>
      <div class="kr-foot"><span>Krillion Unlimited is hosted by Everythingle and isn't part of Windows 12.</span> <span class="kr-foot-o">Original game: <button type="button" class="kr-link kr-orig" aria-label="Open the original game on ${ORIGINAL_HOST} in a new tab">${ORIGINAL_HOST}${IC.ext}</button></span></div>
    </div>`;
    const root = body.querySelector(".kr"), stage = body.querySelector(".kr-stage"), note = body.querySelector(".kr-note"), pillIc = body.querySelector(".kr-pill-ic");
    const hint = body.querySelector(".kr-hint"), hintT = body.querySelector(".kr-hint-t"), hintPlay = body.querySelector(".kr-hint-play");
    const loadEl = body.querySelector(".kr-load");
    // Maximised, the WM leaves 48 px for the taskbar but the floating (iPad) one is taller: keep the footer clear of it.
    let safeB = -1, fitT = 0, ro = null;
    function fit() {
      if (closed || !win.isConnected || win.style.display === "none") return;
      let b = 0;
      if (win.classList.contains("maximized")) {
        const t = document.querySelector(".taskbar");
        if (t && t.offsetHeight && getComputedStyle(t).display !== "none") {
          const tr = t.getBoundingClientRect(), wr = win.getBoundingClientRect();
          if (tr.top > wr.top + 100) b = Math.max(0, Math.min(100, Math.round(wr.bottom - tr.top)));
        }
      }
      if (b !== safeB) { safeB = b; root.style.setProperty("--kr-safe-b", b + "px"); }
    }
    const onResize = () => { clearTimeout(fitT); fitT = setTimeout(fit, 120); };
    window.addEventListener("resize", onResize);
    try { ro = new ResizeObserver(onResize); ro.observe(win); } catch (e) {}
    unfit = () => { clearTimeout(fitT); window.removeEventListener("resize", onResize); try { if (ro) ro.disconnect(); } catch (e) {} };
    requestAnimationFrame(fit);
    const st = { loads: 0, reloads: 0, loading: false, state: "loading", notice: null, dismissed: false, credit: false };
    const HINT = {
      stalled: "Krillion is taking a while to load.",
      offline: "You're offline. Connect to the internet, then select Reload.",
    };
    let frame = null, gen = 0, creditAt = 0, creditT = 0;
    // The credit screen: up on every (re)load, down once the page has loaded and it has been readable.
    function showCredit() {
      clearTimeout(creditT); creditAt = Date.now(); st.credit = true;
      loadEl.hidden = false; loadEl.classList.remove("kr-out");
    }
    function hideCredit() {
      if (!st.credit) return;
      const my = gen, wait = Math.max(0, CREDIT_MS - (Date.now() - creditAt));
      clearTimeout(creditT);
      creditT = setTimeout(() => {
        if (closed || my !== gen) return;
        st.credit = false; loadEl.classList.add("kr-out");
        creditT = setTimeout(() => { if (!closed && my === gen && !st.credit) loadEl.hidden = true; }, 320);
      }, wait);
    }

    function setLoading(on) {
      st.loading = on;
      pillIc.innerHTML = on ? `<span class="kr-spin" aria-hidden="true"></span>` : IC.lock;
      body.querySelector(".kr-pill").setAttribute("aria-busy", on ? "true" : "false");
    }
    function showNotice(why) {
      if (closed) return;
      st.state = navigator.onLine === false ? "offline" : why;
      if (st.dismissed) return;
      hideNotice();
      if (st.state === "blocked") { st.notice = "box"; note.hidden = false; return; }
      hintT.textContent = HINT[st.state] || HINT.stalled;
      hintPlay.hidden = st.state === "offline"; // a new tab can't load offline either
      st.notice = "hint"; hint.hidden = false;
    }
    function hideNotice() { st.notice = null; note.hidden = true; hint.hidden = true; }

    // Did it fail to render? Readable + about:blank / empty body => blocked (the frame never left its initial
    // empty document). Unreadable => a cross-origin page is in there, which is what a working load looks like.
    function inspect(f) {
      let doc = null;
      try { doc = f.contentDocument; } catch (e) { doc = null; }
      if (!doc) return "unknown";
      let href = "";
      try { href = String((doc.location && doc.location.href) || doc.URL || ""); } catch (e) {}
      const b = doc.body;
      const empty = !b || (!b.childElementCount && !String(b.textContent || "").trim());
      if (href === "about:blank" || /^chrome-error:/.test(href) || empty) return "blocked";
      return "loaded";
    }

    function mount() {
      const my = ++gen;
      clearTimers(); hideNotice(); st.state = "loading"; // st.dismissed is kept: a dismissed notice stays dismissed
      showCredit();
      if (frame) { try { frame.remove(); } catch (e) {} }
      const f = document.createElement("iframe");
      f.className = "kr-frame";
      f.title = "Krillion Unlimited on " + HOST;
      f.setAttribute("sandbox", SANDBOX);
      f.setAttribute("allow", ALLOW);
      f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      f.setAttribute("allowfullscreen", "");
      const t0 = Date.now();
      f.addEventListener("load", () => {
        if (my !== gen || closed) return;
        // Some engines fire a load for the initial about:blank right as the frame is inserted; ignore it.
        if (Date.now() - t0 < 40 && inspect(f) === "blocked" && !st.loads) return;
        st.loads++; setLoading(false); hideCredit();
        if (inspect(f) === "blocked") showNotice("blocked");
        else if (navigator.onLine === false) showNotice("offline");
        else { st.state = "loaded"; hideNotice(); } // also clears a "taking a while" hint after a late load
      });
      f.src = URL_;
      stage.insertBefore(f, note);
      frame = f; setLoading(true);
      later(() => { if (my === gen && st.loading) { setLoading(false); hideCredit(); showNotice("stalled"); } }, STALL_MS);
    }

    body.querySelector(".kr-reload").onclick = () => { st.reloads++; mount(); };
    uncredit = () => clearTimeout(creditT);
    // A direct window.open inside the tap handler, so iPad Safari treats it as user-initiated.
    const play = () => { window.open(URL_, "_blank", "noopener"); };
    body.querySelector(".kr-orig").onclick = () => { window.open(ORIGINAL_URL, "_blank", "noopener"); };
    const dismiss = () => { st.dismissed = true; hideNotice(); };
    body.querySelector(".kr-play").onclick = play;
    hintPlay.onclick = play;
    body.querySelector(".kr-note-x").onclick = dismiss;
    body.querySelector(".kr-hint-x").onclick = dismiss;

    mount();

    const api = {
      win,
      reload: () => { st.reloads++; mount(); },
      close: () => ref.close(),
      get frame() { return frame; },
      debug: () => ({ state: st.state, notice: !!st.notice, noticeKind: st.notice, noticeText: st.notice === "box" ? note.querySelector("p").textContent : st.notice === "hint" ? hintT.textContent : "", dismissed: st.dismissed, credit: st.credit, creditText: loadEl.querySelector(".kr-credit").textContent, pill: body.querySelector(".kr-pill-t").textContent, loading: st.loading, loads: st.loads, reloads: st.reloads, src: frame && frame.getAttribute("src"), sandbox: frame && frame.getAttribute("sandbox"), closed }),
    };
    inst = { win, api, focus: () => { try { win.style.display = ""; ref.focus(); } catch (e) {} } };
    return api;
  }

  // =====================================================================
  //  Registration: app, icon, Store listing (not installed by default)
  // =====================================================================
  window.AppRegistry = window.AppRegistry || {};
  AppRegistry.krillion = function () { return open(); };
  function register() {
    try {
      if (window.Icon && Icon.register) Icon.register("krillion", ICON_SVG);
      if (window.Catalog && Catalog.storeApps && !Catalog.storeApps.find((a) => a.id === "krillion")) {
        Catalog.storeApps.push({
          id: "krillion", name: "Krillion", cat: "Games", genre: "quiz", price: 0, builtin: "krillion", web: URL_, webCredit: "Original game by krillion.io.",
          desc: "A free trivia game on the web: type your own answers, and the rarer a correct answer is, the more it scores. Plays Krillion Unlimited from everythingle.com. Original game by krillion.io.",
        });
      }
    } catch (e) {}
  }
  register();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", register);

  window.Krillion = {
    open: () => open(),
    url: URL_, originalUrl: ORIGINAL_URL,
    get api() { return inst ? inst.api : null; },
    debug: () => (inst ? inst.api.debug() : null),
  };
})();
