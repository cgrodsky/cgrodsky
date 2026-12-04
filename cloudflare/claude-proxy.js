/* Claude proxy for the Windows 12 site — a Cloudflare Worker.
 *
 * The API key lives ONLY in Cloudflare as a secret named ANTHROPIC_API_KEY (Worker > Settings >
 * Variables and Secrets > Add > type "Secret"). It is never in this file, the website or GitHub.
 *
 * Passcode: add a second secret named SITE_PASSCODE. The site sends it in the "x-site-passcode"
 * header (typed once per device in the sim); requests without the right passcode are refused, so
 * other visitors to the site can't use the key.
 *
 * What it allows (everything else is refused or stripped):
 *   - POST only, JSON body up to 32 KB, from the site's own origin (browser CORS).
 *   - Model is always Claude Haiku 5.5 (claude-haiku-5-5), the cheapest model, whatever is asked.
 *   - max_tokens is capped at MAX_OUT; effort is "low" (cheapest thinking).
 *   - Only `system`, `messages`, `max_tokens` and `stream` are passed through.
 * A Worker URL is public, so also set a monthly spend limit for the key in the Claude Console:
 * the caps here keep every request cheap, the spend limit caps the total.
 */
const MODEL = "claude-haiku-5-5";
const MAX_OUT = 1024;
const MAX_BODY = 32 * 1024;
const ALLOWED_ORIGINS = ["https://cgrodsky.github.io"];

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, x-site-passcode",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}
// Compare without leaking how many characters matched.
function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a)), y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}
const json = (status, obj, origin) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", ...cors(origin) } });

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== "POST") return json(405, { error: "POST only" }, origin);
    if (!ALLOWED_ORIGINS.includes(origin)) return json(403, { error: "Not allowed from this site" }, origin);
    if (!env.ANTHROPIC_API_KEY) return json(500, { error: "The ANTHROPIC_API_KEY secret is not set on this Worker" }, origin);
    if (!env.SITE_PASSCODE) return json(500, { error: "The SITE_PASSCODE secret is not set on this Worker" }, origin);
    if (!safeEqual(request.headers.get("x-site-passcode") || "", env.SITE_PASSCODE)) return json(401, { error: "Wrong passcode" }, origin);

    const raw = await request.text();
    if (raw.length > MAX_BODY) return json(413, { error: "Request too large" }, origin);
    let body;
    try { body = JSON.parse(raw); } catch (e) { return json(400, { error: "Body must be JSON" }, origin); }
    if (!body || !Array.isArray(body.messages) || !body.messages.length) return json(400, { error: "messages is required" }, origin);

    const out = {
      model: MODEL,
      max_tokens: Math.max(1, Math.min(MAX_OUT, Number(body.max_tokens) || MAX_OUT)),
      messages: body.messages,
      output_config: { effort: "low" },
    };
    if (typeof body.system === "string" || Array.isArray(body.system)) out.system = body.system;
    if (body.stream === true) out.stream = true;

    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2026-10-21",
      },
      body: JSON.stringify(out),
    });
    // Pass the answer (or the stream) straight back, with CORS added.
    const headers = new Headers(upstream.headers);
    Object.entries(cors(origin)).forEach(([k, v]) => headers.set(k, v));
    headers.delete("set-cookie");
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
