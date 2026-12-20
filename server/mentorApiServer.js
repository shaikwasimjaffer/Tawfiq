import fs from "fs";
import path from "path";

const GEMINI_FLASH_MODEL = "gemini-3-flash-preview";

const rateLimitMap = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 30;

function isRateLimited(ip) {
  const now = Date.now();
  const timestamps = rateLimitMap.get(ip) || [];
  const valid = timestamps.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (valid.length >= MAX_REQUESTS_PER_WINDOW) {
    rateLimitMap.set(ip, valid);
    return true;
  }
  valid.push(now);
  rateLimitMap.set(ip, valid);
  return false;
}

function readEnvFileKey(filename) {
  try {
    const filePath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(filePath)) return "";
    const content = fs.readFileSync(filePath, "utf8");
    const candidates = [];
    for (const line of content.split(/\r?\n/)) {
      const match = line.match(/^\s*(VITE_GEMINI_API_KEY|GEMINI_API_KEY)\s*=\s*(.+)\s*$/);
      if (match) {
        const val = match[2].trim().replace(/^["']|["']$/g, "");
        if (val.length >= 20) {
          candidates.push(val);
        }
      }
    }
    return candidates[0] || "";
  } catch {
    return "";
  }
}

function resolveServerGeminiKey(customApiKey) {
  if (customApiKey && customApiKey.trim().length >= 20) {
    return customApiKey.trim();
  }
  const envKey = [process.env.VITE_GEMINI_API_KEY, process.env.GEMINI_API_KEY].find(
    (k) => typeof k === "string" && k.trim().length >= 20
  );
  if (envKey) return envKey.trim();

  return (
    readEnvFileKey(".env.local") ||
    readEnvFileKey(".env.production.local") ||
    readEnvFileKey(".env") ||
    ""
  );
}

export function createMentorApiMiddleware() {
  return async (req, res, next) => {
    const url = req.url?.split("?")[0];
    if (url !== "/api/mentor/generate" || req.method !== "POST") {
      return next();
    }

    const clientIp =
      req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req.socket?.remoteAddress ||
      "127.0.0.1";

    if (isRateLimited(clientIp)) {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          error: "Rate limit exceeded. Please wait a moment.",
          status: "rate_limited",
        })
      );
      return;
    }

    let body = "";
    let size = 0;
    const MAX_SIZE = 128 * 1024;

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_SIZE) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Payload too large." }));
        req.destroy();
        return;
      }
      body += chunk;
    });

    req.on("end", async () => {
      try {
        let payload;
        try {
          payload = JSON.parse(body || "{}");
        } catch {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Malformed JSON payload" }));
          return;
        }

        const apiKey = resolveServerGeminiKey(payload.customApiKey);
        if (!apiKey) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              status: "missing_key",
              error: "No valid Gemini API key found.",
            })
          );
          return;
        }

        const contents = Array.isArray(payload.contents) && payload.contents.length > 0
          ? payload.contents
          : payload.prompt
          ? [{ role: "user", parts: [{ text: String(payload.prompt) }] }]
          : null;

        if (!contents) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "Missing required prompt or contents" }));
          return;
        }

        const model = payload.model || GEMINI_FLASH_MODEL;
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 30000);

        const geminiRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ contents }),
        });

        clearTimeout(timeout);

        if (!geminiRes.ok) {
          const errData = await geminiRes.json().catch(() => ({}));
          const msg = errData?.error?.message || `Gemini returned HTTP ${geminiRes.status}`;
          res.writeHead(geminiRes.status, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ status: "provider_error", error: msg, model }));
          return;
        }

        const data = await geminiRes.json();
        const text =
          data.candidates?.[0]?.content?.parts
            ?.map((p) => p.text || "")
            .join("")
            .trim() || "";

        if (!text) {
          res.writeHead(502, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              status: "empty_response",
              error: "Gemini returned an empty response.",
              model,
            })
          );
          return;
        }

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            status: "success",
            model,
            text,
            rawContent: text,
          })
        );
      } catch (err) {
        console.error("[MentorApiServer] Error:", err?.message || err);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: err?.name === "AbortError" ? "Request timed out" : err?.message || "Internal server error",
            status: "server_error",
          })
        );
      }
    });
  };
}
