/* Shared AIML API key and base URL.
   The key is hardcoded per user request; rotate it whenever you're done. */
window.AIML_KEY = "c8a1efa1c822ea8d82c0fe53f13b893e";
window.AIML_BASE = "https://api.aimlapi.com/v1";

/* AviationStack (flight data) for the FlightStats site.
   Free-tier AviationStack only serves over HTTP, which an HTTPS page blocks as
   mixed content — so we route through a public HTTPS read proxy. If the proxy
   is down or the key is out of quota, the site falls back to placeholder data. */
window.FLIGHT_API = {
  key: "3d2cdb800b6b92b0738df8ce393967e8",
  http: "http://api.aviationstack.com/v1",
  proxy: "https://api.allorigins.win/raw?url=",
};

/* Brandfetch — real brand logos for the icon picker & DoorDash Retail.
   Hardcoded per user request (rotate it whenever you're done). The Brand API
   returns CORS access-control-allow-origin:* so it works straight from the
   browser. If it's ever unavailable we fall back to a keyless favicon source. */
window.BRANDFETCH_API_KEY = "2aGHRy7xjDUaw49bTCmi/wFKDwb0iVIavy10eg3evno=";
window.BRANDFETCH_BASE = "https://api.brandfetch.io/v2";

/* Poof (poof.bg) — used by Canva's "Remove background" on image elements.
   POST https://api.poof.bg/v1/remove with header x-api-key and a multipart
   image_file; returns the cut-out PNG as binary. */
window.POOF_API_KEY = "pk_471c354e1dd7facbeb1c54d4ace3d3ac";

/* GIPHY — powers the GIPHY app in Canva's Apps panel. GET the search/trending
   endpoints with api_key in the query; the API is CORS-enabled for browsers. */
window.GIPHY_API_KEY = "k6lB9GA3q2cXzeOfXVS2UROmXC1RjLoS";

/* QRCoder — powers the QR Code generator. GET the v4 endpoint with key + text;
   returns a QR PNG that can be used straight as an <img src>. */
window.QRCODER_API_KEY = "ZMlBVgqOiHv1aobL3F6kTn4AwPKW8Chc";

/* Shared AI text generation — used by Copilot-style "generate text" buttons in
   apps like Word and Acrobat. Chat-completions against the AIML (OpenAI-compatible)
   endpoint. Returns the generated text, or throws on error. */
window.AIText = {
  async generate(prompt, opts) {
    opts = opts || {};
    let key = window.AIML_KEY;
    try { if (window.State && State.data && State.data.copilot && State.data.copilot.apiKey) key = State.data.copilot.apiKey; } catch (e) {}
    const sys = opts.system || "You are a helpful writing assistant. Write clear, well-structured prose. Return only the requested text — no preamble, no markdown fences, no commentary.";
    const res = await fetch(window.AIML_BASE + "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
      body: JSON.stringify({
        model: opts.model || "openai/gpt-4o-mini",
        messages: [{ role: "system", content: sys }, { role: "user", content: prompt }],
        max_tokens: opts.max || 700,
        temperature: opts.temperature == null ? 0.8 : opts.temperature,
      }),
    });
    if (!res.ok) { let d = "HTTP " + res.status; try { const j = await res.json(); d += " — " + (j.error && j.error.message || j.message || ""); } catch (e) {} throw new Error(d); }
    const data = await res.json();
    return ((data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || "").trim();
  },
  // Popover: ask what to write, generate, and resolve the text (or null if cancelled).
  compose(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      const host = document.getElementById("screen") || document.body;
      const wrap = document.createElement("div");
      wrap.className = "aitext-modal";
      wrap.innerHTML =
        '<div class="aitext-card">' +
        '<div class="aitext-head"><img src="assets/ai_gen.png?v=1" alt=""><b>' + (opts.title || "Generate text with AI") + "</b></div>" +
        '<textarea class="aitext-in" rows="3" placeholder="' + (opts.placeholder || "Describe what to write…") + '"></textarea>' +
        '<div class="aitext-err"></div>' +
        '<div class="aitext-foot"><button class="aitext-cancel">Cancel</button><button class="aitext-go">Generate</button></div>' +
        "</div>";
      host.appendChild(wrap);
      const ta = wrap.querySelector(".aitext-in"), go = wrap.querySelector(".aitext-go"), err = wrap.querySelector(".aitext-err");
      const close = (v) => { wrap.remove(); resolve(v); };
      setTimeout(() => ta.focus(), 30);
      wrap.querySelector(".aitext-cancel").onclick = () => close(null);
      wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(null); });
      async function run() {
        const p = ta.value.trim(); if (!p) { ta.focus(); return; }
        go.disabled = true; go.textContent = "Generating…"; err.textContent = "";
        try {
          const text = await window.AIText.generate(opts.prefix ? opts.prefix + " " + p : p, opts);
          close(text || "");
        } catch (e) { err.textContent = "Couldn't generate — " + (e.message || e); go.disabled = false; go.textContent = "Generate"; }
      }
      go.onclick = run;
      ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) run(); if (e.key === "Escape") close(null); });
    });
  },
};

/* Built-in AI (Claude) for every app, on every device.
   The site calls its own Cloudflare servers, which hold the key, so there is nothing to set up.
   There are two copies of the server on different addresses: school and office web filters often
   block one (workers.dev) but not the other (pages.dev). Each request tries them in turn and
   remembers the one that answered, so the next request goes straight there. */
window.ClaudeAI = (function () {
  "use strict";
  const ENDPOINTS = ["https://claude-proxy.cgrodsky.workers.dev", "https://cgrodsky-ai.pages.dev"];
  const PREF = "w12.aiEndpoint";
  let preferred = 0;
  try { const i = Number(localStorage.getItem(PREF)); if (i > 0 && i < ENDPOINTS.length) preferred = i; } catch (e) {}
  const order = () => [preferred].concat(ENDPOINTS.map((_, i) => i).filter((i) => i !== preferred));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function post(url, body, ms) {
    const ctl = window.AbortController ? new AbortController() : null;
    const t = ctl ? setTimeout(() => ctl.abort(), ms) : 0;
    try {
      return await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: ctl ? ctl.signal : undefined });
    } finally { clearTimeout(t); }
  }
  function blockedError() {
    const e = new Error("This network is blocking the AI (a school or work web filter, or no internet). Try again on another Wi-Fi, or ask the network admin to allow cgrodsky-ai.pages.dev.");
    e.blocked = true; return e;
  }

  // payload: { system, messages, max_tokens } in the Claude format. Resolves to the parsed reply.
  async function request(payload) {
    const body = JSON.stringify(payload);
    let lastErr = null;
    for (const i of order()) {
      for (let tries = 0; tries < 2; tries++) {
        let res;
        try { res = await post(ENDPOINTS[i], body, 90000); }
        catch (e) { lastErr = e; break; }                         // blocked, offline or timed out: try the next server
        const type = res.headers.get("content-type") || "";
        if (!/json/i.test(type)) { lastErr = new Error("HTTP " + res.status); break; } // a filter's block page
        if ((res.status === 429 || res.status === 529 || res.status >= 500) && tries === 0) { await wait(1500); continue; }
        let data = null;
        try { data = await res.json(); } catch (e) { lastErr = e; break; }
        if (!res.ok) {
          const msg = (data && data.error && (data.error.message || data.error)) || ("HTTP " + res.status);
          if (res.status === 403 && /not allowed/i.test(String(msg)) && i !== order()[order().length - 1]) { lastErr = new Error(msg); break; }
          const err = new Error(typeof msg === "string" ? msg : JSON.stringify(msg)); err.status = res.status; throw err;
        }
        if (i !== preferred) { preferred = i; try { localStorage.setItem(PREF, String(i)); } catch (e) {} }
        return data;
      }
    }
    if (navigator.onLine === false) throw new Error("You're offline. Connect to the internet and try again.");
    const e = blockedError(); e.cause = lastErr; throw e;
  }
  const textOf = (data) => ((data && data.content) || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();

  // Claude needs: first turn from the user, roles alternating, no empty turns, no trailing assistant turn.
  function tidy(messages) {
    const out = [];
    messages.forEach((m) => {
      if (!m || (m.role !== "user" && m.role !== "assistant")) return;
      let c = m.content;
      if (typeof c === "string") { c = c.trim(); if (!c) return; }
      else if (!Array.isArray(c) || !c.length) return;
      const prev = out[out.length - 1];
      if (prev && prev.role === m.role) {
        const a = typeof prev.content === "string" ? [{ type: "text", text: prev.content }] : prev.content;
        const b = typeof c === "string" ? [{ type: "text", text: c }] : c;
        prev.content = a.concat(b);
      } else out.push({ role: m.role, content: c });
    });
    while (out.length && out[0].role !== "user") out.shift();
    while (out.length && out[out.length - 1].role !== "user") out.pop();
    return out;
  }

  async function chat(system, messages, maxTokens) {
    const msgs = tidy(messages);
    if (!msgs.length) throw new Error("Nothing to answer.");
    const p = { messages: msgs, max_tokens: maxTokens || 1024 };
    if (system) p.system = system;
    const t = textOf(await request(p));
    if (!t) throw new Error("No answer came back.");
    return t;
  }
  async function ask(prompt, opts) {
    opts = opts || {};
    return chat(opts.system, [{ role: "user", content: prompt }], opts.max || 1024);
  }

  // Claude draws a picture as SVG (shown as an <img>, so nothing in it can run).
  async function draw(prompt) {
    const data = await request({
      system: "You are an illustrator. Draw the requested picture as one complete, self-contained SVG: viewBox=\"0 0 768 512\", a full background, gradients and layered shapes for depth, bold colours, no text unless asked, no external images or fonts, no scripts. Reply with only the SVG markup, starting with <svg and ending with </svg>.",
      messages: [{ role: "user", content: "Draw: " + prompt }], max_tokens: 4096,
    });
    const m = /<svg[\s\S]*<\/svg>/i.exec(textOf(data));
    if (!m) throw new Error("No picture came back.");
    let svg = m[0].replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "").replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, "");
    if (!/xmlns=/.test(svg)) svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  // Shrink a photo (data: URL) so it uploads quickly from a phone or tablet. Resolves to a JPEG data URL.
  function shrinkImage(dataUrl, maxSide) {
    maxSide = maxSide || 1280;
    return new Promise((resolve) => {
      if (!/^data:image\//.test(dataUrl || "") || /^data:image\/(gif|svg)/.test(dataUrl)) return resolve(dataUrl);
      const img = new Image();
      img.onload = () => {
        try {
          const s = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          if (s === 1 && dataUrl.length < 900000) return resolve(dataUrl);
          const c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.85));
        } catch (e) { resolve(dataUrl); }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  return { endpoints: ENDPOINTS, request, chat, ask, draw, tidy, textOf, shrinkImage };
})();

/* The older AI service (api.aimlapi.com) no longer accepts the site's key, so every app that still
   calls it is answered by Claude instead: chat and text completions become Claude messages, and
   image generation becomes a Claude drawing. Apps keep their own code and offline fallbacks. */
(function () {
  "use strict";
  if (!window.fetch || window.fetch.__claudeShim) return;
  const realFetch = window.fetch.bind(window);
  const AIML = /^https:\/\/api\.aimlapi\.com\/v1\/(chat\/completions|completions|images\/generations)\b/;
  const reply = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { "content-type": "application/json" } });
  const fail = (e) => reply({ error: { message: (e && e.message) || String(e) } }, (e && e.status) || 502);

  function toClaude(messages) {
    let system = "";
    const out = [];
    (messages || []).forEach((m) => {
      if (!m) return;
      if (m.role === "system") { system += (system ? "\n\n" : "") + (typeof m.content === "string" ? m.content : ""); return; }
      if (Array.isArray(m.content)) {
        const parts = [];
        m.content.forEach((p) => {
          if (p.type === "text" && p.text) parts.push({ type: "text", text: p.text });
          const u = p.type === "image_url" && (p.image_url && (p.image_url.url || p.image_url));
          const mm = typeof u === "string" && /^data:(image\/(?:png|jpeg|gif|webp));base64,(.+)$/.exec(u);
          if (mm) parts.push({ type: "image", source: { type: "base64", media_type: mm[1], data: mm[2] } });
        });
        out.push({ role: m.role, content: parts });
      } else out.push({ role: m.role, content: String(m.content == null ? "" : m.content) });
    });
    return { system, messages: out };
  }

  async function handle(kind, body) {
    if (kind === "images/generations") {
      const url = await ClaudeAI.draw(String(body.prompt || ""));
      return { data: [{ url }], images: [{ url }] };
    }
    if (kind === "completions") {
      const text = await ClaudeAI.chat("Continue the text naturally. Reply with only the continuation.", [{ role: "user", content: String(body.prompt || "") }], Math.min(Number(body.max_tokens) || 600, 2048));
      return { choices: [{ text, index: 0, finish_reason: "stop" }] };
    }
    const c = toClaude(body.messages);
    const text = await ClaudeAI.chat(c.system, c.messages, Math.min(Number(body.max_tokens) || 1024, 4096));
    return { choices: [{ index: 0, message: { role: "assistant", content: text }, finish_reason: "stop" }] };
  }

  const shim = function (input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    const m = AIML.exec(url);
    if (!m || !init || typeof init.body !== "string") return realFetch(input, init);
    let body;
    try { body = JSON.parse(init.body); } catch (e) { return realFetch(input, init); }
    return handle(m[1], body).then((o) => reply(o), fail);
  };
  shim.__claudeShim = true;
  window.fetch = shim;
})();
