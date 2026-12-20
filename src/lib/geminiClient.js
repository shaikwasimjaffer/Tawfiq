/**
 * Minimal Gemini Flash client for Tawfiq AI.
 * Sends messages directly to Gemini Flash with no RAG, no local fallback,
 * no JSON schema wrappers, and no custom post-processing.
 */

export const GEMINI_MODEL = "gemini-3-flash-preview";

export const GEMINI_CANDIDATE_MODELS = [GEMINI_MODEL];

export function getStoredGeminiKey() {
  if (typeof window !== "undefined") {
    try {
      return localStorage.getItem("tawfiq_custom_gemini_key") || "";
    } catch {}
  }
  return "";
}

export function setStoredGeminiKey(key) {
  if (typeof window !== "undefined") {
    try {
      if (key && key.trim()) {
        localStorage.setItem("tawfiq_custom_gemini_key", key.trim());
      } else {
        localStorage.removeItem("tawfiq_custom_gemini_key");
      }
    } catch {}
  }
}

export function getActiveGeminiKey() {
  const custom = getStoredGeminiKey();
  if (custom) return custom;
  if (typeof import.meta !== "undefined" && import.meta.env?.VITE_GEMINI_API_KEY) {
    return import.meta.env.VITE_GEMINI_API_KEY;
  }
  return "";
}

/**
 * Calls Gemini Flash directly via /api/mentor/generate (which reads the server/env key)
 * and falls back to a direct browser fetch if a custom key is stored or the proxy is unavailable.
 */
export async function askGeminiFlash(userQuery, history = [], signal) {
  const contents = [];
  for (const msg of history) {
    if (!msg?.content) continue;
    contents.push({
      role: msg.role === "assistant" ? "model" : "user",
      parts: [{ text: String(msg.content) }],
    });
  }
  if (
    contents.length === 0 ||
    contents[contents.length - 1].parts[0].text !== userQuery
  ) {
    contents.push({
      role: "user",
      parts: [{ text: String(userQuery) }],
    });
  }

  const customApiKey = getStoredGeminiKey() || undefined;

  // 1. Call server middleware / Vercel serverless endpoint
  try {
    const res = await fetch("/api/mentor/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        model: GEMINI_MODEL,
        contents,
        prompt: userQuery,
        customApiKey,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === "success" && data.text) {
      return { text: data.text, model: data.model || GEMINI_MODEL };
    }
    if (!res.ok && data.error) {
      throw new Error(data.error);
    }
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    const clientKey = getActiveGeminiKey();
    if (!clientKey) throw err;

    // 2. Direct browser fallback when a client-side key is available
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${clientKey}`;
    const directRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({ contents }),
    });
    const directData = await directRes.json().catch(() => ({}));
    if (!directRes.ok) {
      throw new Error(directData?.error?.message || `Gemini HTTP ${directRes.status}`);
    }
    const text =
      directData.candidates?.[0]?.content?.parts
        ?.map((p) => p.text || "")
        .join("")
        .trim() || "";
    if (!text) throw new Error("Gemini returned an empty response.");
    return { text, model: GEMINI_MODEL };
  }

  throw new Error("Unable to get a response from Gemini Flash.");
}

export async function askTawfiqMentor(userQuery, history = [], signal) {
  return askGeminiFlash(userQuery, history, signal);
}
