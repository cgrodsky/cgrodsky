/* Claude proxy for the Windows 12 site — a Cloudflare Worker.
 *
 * The API key lives ONLY in Cloudflare as a secret named ANTHROPIC_API_KEY (Worker > Settings >
 * Variables and Secrets). It is never in this file, the website or GitHub.
 *
 * Built in: Copilot calls this with no passcode, from the website (any browser, any device) and from
 * the iPad app (which loads the site from its own files, so its Origin is "null").
 *
 * What it allows (everything else is refused or stripped):
 *   - POST only, JSON body up to 6 MB (photos), from the site's origins (browser CORS).
 *   - Model is always Claude Haiku 5.5 (claude-haiku-5-5), the cheapest model, whatever is asked.
 *   - max_tokens is capped at MAX_OUT; effort is "low" (cheapest thinking).
 *   - Only `system`, `messages`, `max_tokens` and `stream` are passed through.
 *   - Optional per-network rate limit when a RATE_LIMITER binding is attached (set generously:
 *     a school or home Wi-Fi shares one address across every device on it).
 * A Worker URL is public, so keep a monthly spend limit on the key in the Claude Console.
 */
const MODEL = "claude-haiku-5-5";
const MAX_OUT = 4096;
const MAX_BODY = 6 * 1024 * 1024; // room for photos attached from phones and tablets
const ALLOWED_ORIGINS = ["https://cgrodsky.github.io", "null"];

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": ok ? origin : ALLOWED_ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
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
    if (env.RATE_LIMITER) {
      const who = request.headers.get("CF-Connecting-IP") || "anon";
      const { success } = await env.RATE_LIMITER.limit({ key: who });
      if (!success) return json(429, { error: "Too many messages at once. Wait a minute and try again." }, origin);
    }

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
