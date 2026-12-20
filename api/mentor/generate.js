/**
 * Vercel Serverless Function: /api/mentor/generate
 * Direct proxy to Gemini Flash with zero extra layers.
 */

const GEMINI_FLASH_MODEL = "gemini-3-flash-preview";

function resolveApiKey(customApiKey) {
  if (customApiKey && customApiKey.trim().length >= 20) return customApiKey.trim();
  const key = [process.env.VITE_GEMINI_API_KEY, process.env.GEMINI_API_KEY].find(
    (k) => typeof k === "string" && k.trim().length >= 20
  );
  return key ? key.trim() : "";
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Credentials", true);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,OPTIONS,POST");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "X-CSRF-Token, X-Requested-With, Accept, Content-Type"
  );

  if (req.method === "OPTIONS") {
    res.status(200).end();
    return;
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { prompt, contents: rawContents, model: requestedModel, customApiKey } = req.body || {};
  const apiKey = resolveApiKey(customApiKey);
  if (!apiKey) {
    return res.status(400).json({
      status: "missing_key",
      error: "No valid Gemini API key configured.",
    });
  }

  const contents =
    Array.isArray(rawContents) && rawContents.length > 0
      ? rawContents
      : prompt
      ? [{ role: "user", parts: [{ text: String(prompt) }] }]
      : null;

  if (!contents) {
    return res.status(400).json({ error: "Missing required prompt or contents" });
  }

  const model = requestedModel || GEMINI_FLASH_MODEL;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  try {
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
      return res.status(geminiRes.status).json({
        status: "provider_error",
        model,
        error: errData?.error?.message || `Gemini returned HTTP ${geminiRes.status}`,
      });
    }

    const data = await geminiRes.json();
    const text =
      data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";

    if (!text) {
      return res.status(502).json({
        status: "empty_response",
        model,
        error: "Gemini returned an empty response.",
      });
    }

    return res.status(200).json({
      status: "success",
      model,
      text,
      rawContent: text,
    });
  } catch (err) {
    return res.status(500).json({
      status: "server_error",
      error: err?.name === "AbortError" ? "Request timed out" : err?.message || "Internal server error",
    });
  }
}
