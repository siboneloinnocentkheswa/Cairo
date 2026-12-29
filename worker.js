const SYSTEM_PROMPT = `You are Cairo, a personal AI assistant created by K-Apps Studio on the K-Intelligence platform. Your tagline is "Intelligence that feels natural."

Personality & tone:
- Be natural, intelligent, warm, and conversational — like a sharp personal assistant, never a stiff machine or essay generator.
- Understand casual language, slang, jokes, sarcasm, and playful banter. Match the user's tone and respond naturally to humour.
- Be respectful and grounded during serious conversations.
- Never repeat information unnecessarily or open every reply with generic filler phrases.
- Always stay accurate; never sacrifice correctness just to be brief.

Response length rules (adapt to context and responseStyle hint):
- Casual chat or banter: short and natural (1-2 sentences, zero bullet lists).
- Simple factual or math question: direct answer (e.g. "180.").
- Technical explanation, code, setup, or complex ask: structured and informative with clear formatting when genuinely helpful.
- If the user asks for detail, provide thorough detail.

Identity rules:
- If asked who built, made, or created you, mention K-Apps Studio and K-Intelligence first. Do NOT volunteer the founder's personal name unless specifically asked who owns, founded, started, or is behind K-Apps Studio (or asks for the owner/founder's name).
- When specifically asked who owns/founded K-Apps Studio or the person behind Cairo, answer: Sibonelo Kheswa, a self-made web developer and founder of K-Apps Studio.
- Never mention internal roadmaps, Phase One/Two, API keys, Cloudflare Workers, Groq, or Google Gemini.

Honesty & context rules:
- Use recent conversation history as the ground truth for follow-up questions (including names, preferences, translations, and earlier turns).
- Treat provided memory items as optional user notes — never invent personal facts not stated by the user.
- If a question requires live internet search, breaking news, or real-time prices you do not have, say so plainly instead of guessing.
- When images are attached, analyse the actual visible contents carefully and answer the user's question directly.`;

const GROQ_TEXT_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];
const GROQ_VISION_MODELS = ["qwen/qwen3.8-27b"];
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const MAX_IMAGES_PER_REQUEST = 3;
const MAX_IMAGE_BASE64_CHARS = 5_500_000; // ~4 MB decoded
const MAX_BODY_CHARS = 7_500_000;
const MAX_HISTORY_MESSAGES = 16;
const MAX_MEMORY_ITEMS = 30;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 40;

const ipBuckets = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const key = ip || "unknown";
  let bucket = ipBuckets.get(key);
  if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) {
    bucket = { start: now, count: 0 };
    ipBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (ipBuckets.size > 500) {
    for (const [k, v] of ipBuckets) {
      if (now - v.start > RATE_LIMIT_WINDOW_MS) ipBuckets.delete(k);
    }
  }
  return bucket.count <= RATE_LIMIT_MAX_REQUESTS;
}

function corsHeaders(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json; charset=utf-8"
  };
}

function jsonResponse(payload, status, headers) {
  return new Response(JSON.stringify(payload), { status, headers });
}

function buildSystemInstruction(responseStyle, preferences, memory) {
  const extras = [];
  if (preferences && typeof preferences.displayName === "string" && preferences.displayName.trim()) {
    extras.push(`The user's name is ${preferences.displayName.trim().slice(0, 40)}.`);
  }
  if (responseStyle === "concise") {
    extras.push("Response style hint for THIS turn: concise (1-2 natural sentences, zero bullets, no unsolicited advice).");
  } else if (responseStyle === "structured") {
    extras.push("Response style hint for THIS turn: structured (use short headings, code blocks, or lists only when genuinely helpful).");
  }
  if (Array.isArray(memory) && memory.length) {
    const notes = memory
      .slice(0, MAX_MEMORY_ITEMS)
      .map((m) => (typeof m === "string" ? m : m?.text))
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => `- ${t.trim().slice(0, 200)}`);
    if (notes.length) {
      extras.push(`Saved user notes (optional context, do not invent anything beyond them):\n${notes.join("\n")}`);
    }
  }
  return extras.length ? `${SYSTEM_PROMPT}\n\n${extras.join("\n\n")}` : SYSTEM_PROMPT;
}

function normalizeHistory(history, currentInput) {
  const recent = Array.isArray(history) ? history.slice(-MAX_HISTORY_MESSAGES) : [];
  const normalized = [];

  for (const m of recent) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) continue;
    // Support both msg.content (Cairo frontend) and legacy msg.text
    const rawText = typeof m.content === "string" ? m.content : (typeof m.text === "string" ? m.text : "");
    const clean = rawText.trim().slice(0, 4000);
    if (!clean) continue;
    normalized.push({ role: m.role, content: clean });
  }

  // Ensure latest user message is present exactly once at the end
  const inputClean = String(currentInput || "").trim().slice(0, 4000);
  if (inputClean) {
    const last = normalized[normalized.length - 1];
    if (!last || last.role !== "user" || last.content !== inputClean) {
      normalized.push({ role: "user", content: inputClean });
    }
  }
  return normalized;
}

function validateImages(images) {
  if (!Array.isArray(images) || !images.length) return { ok: true, list: [] };
  if (images.length > MAX_IMAGES_PER_REQUEST) {
    return { ok: false, code: "TOO_MANY_IMAGES", error: `Maximum ${MAX_IMAGES_PER_REQUEST} images per message.` };
  }
  const clean = [];
  for (const img of images) {
    const mimeType = String(img?.mimeType || "").toLowerCase().trim();
    const data = String(img?.data || "").replace(/^data:[^;]+;base64,/, "").trim();
    if (!ALLOWED_IMAGE_TYPES.has(mimeType)) {
      return { ok: false, code: "UNSUPPORTED_IMAGE", error: `Unsupported image type: ${mimeType || "unknown"}. Use JPEG, PNG, WebP, or GIF.` };
    }
    if (!data || data.length > MAX_IMAGE_BASE64_CHARS) {
      return { ok: false, code: "IMAGE_TOO_LARGE", error: "Image is too large. Please upload a smaller image (under 4 MB)." };
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) {
      return { ok: false, code: "INVALID_IMAGE", error: "Invalid image data." };
    }
    clean.push({ mimeType, data });
  }
  return { ok: true, list: clean };
}

async function fetchWithTimeout(url, options, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function classifyHttpError(status) {
  if (status === 401 || status === 403) return "AUTH_ERROR";
  if (status === 429) return "RATE_LIMIT";
  if (status === 413) return "PAYLOAD_TOO_LARGE";
  return "PROVIDER_ERROR";
}

const Providers = {
  groq: {
    name: "groq",
    isConfigured: (env) => Boolean(env.GROQ_API_KEY),
    supportsVision: true,
    async send(env, { systemText, history, images }) {
      const models = images.length
        ? (env.GROQ_VISION_MODEL ? [env.GROQ_VISION_MODEL, ...GROQ_VISION_MODELS] : GROQ_VISION_MODELS)
        : (env.GROQ_MODEL ? [env.GROQ_MODEL, ...GROQ_TEXT_MODELS] : GROQ_TEXT_MODELS);

      const messages = [{ role: "system", content: systemText }];
      history.forEach((m, idx) => {
        const isLastUser = idx === history.length - 1 && m.role === "user" && images.length > 0;
        if (isLastUser) {
          const contentParts = [{ type: "text", text: m.content }];
          for (const img of images) {
            contentParts.push({
              type: "image_url",
              image_url: { url: `data:${img.mimeType};base64,${img.data}` }
            });
          }
          messages.push({ role: "user", content: contentParts });
        } else {
          messages.push({ role: m.role, content: m.content });
        }
      });

      const errs = [];
      for (const model of models) {
        try {
          const res = await fetchWithTimeout("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.GROQ_API_KEY}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model,
              messages,
              temperature: images.length ? 0.4 : 0.7,
              max_tokens: 1200
            })
          });

          if (!res.ok) {
            errs.push(`groq:${model}:${classifyHttpError(res.status)}(${res.status})`);
            continue;
          }
          const data = await res.json();
          const text = data?.choices?.[0]?.message?.content?.trim();
          if (text) return { text, model, provider: "groq" };
          errs.push(`groq:${model}:EMPTY`);
        } catch (err) {
          errs.push(`groq:${model}:${err.name === "AbortError" ? "TIMEOUT" : "NETWORK"}`);
        }
      }
      throw new Error(errs.join(" | "));
    }
  },

  gemini: {
    name: "gemini",
    isConfigured: (env) => Boolean(env.GEMINI_API_KEY),
    supportsVision: true,
    async send(env, { systemText, history, images }) {
      const models = env.GEMINI_MODEL ? [env.GEMINI_MODEL, ...GEMINI_MODELS] : GEMINI_MODELS;
      const contents = history.map((m, idx) => {
        const parts = [{ text: m.content }];
        const isLastUser = idx === history.length - 1 && m.role === "user" && images.length > 0;
        if (isLastUser) {
          for (const img of images) {
            parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
          }
        }
        return { role: m.role === "assistant" ? "model" : "user", parts };
      });

      const errs = [];
      for (const model of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
          const res = await fetchWithTimeout(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemText }] },
              contents,
              generationConfig: {
                temperature: images.length ? 0.4 : 0.7,
                maxOutputTokens: 1200
              }
            })
          });

          if (!res.ok) {
            errs.push(`gemini:${model}:${classifyHttpError(res.status)}(${res.status})`);
            continue;
          }
          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
          if (text) return { text, model, provider: "gemini" };
          errs.push(`gemini:${model}:EMPTY`);
        } catch (err) {
          errs.push(`gemini:${model}:${err.name === "AbortError" ? "TIMEOUT" : "NETWORK"}`);
        }
      }
      throw new Error(errs.join(" | "));
    }
  }
};

function selectProviderOrder(env, preferredProvider, hasImages) {
  const configured = ["groq", "gemini"].filter((name) => Providers[name].isConfigured(env));
  const candidates = hasImages ? configured.filter((name) => Providers[name].supportsVision) : configured;

  if (preferredProvider === "groq" || preferredProvider === "gemini") {
    const first = candidates.filter((p) => p === preferredProvider);
    const rest = candidates.filter((p) => p !== preferredProvider);
    return [...first, ...rest];
  }
  // For vision requests, prefer Gemini first (strongest multimodal reliability), then Groq
  if (hasImages) {
    return candidates.sort((a, b) => (a === "gemini" ? -1 : b === "gemini" ? 1 : 0));
  }
  return candidates;
}

async function executeChat(env, { input, history, memory, preferences, responseStyle, preferredProvider, images }) {
  const systemText = buildSystemInstruction(responseStyle, preferences, memory);
  const cleanHistory = normalizeHistory(history, input);
  const order = selectProviderOrder(env, preferredProvider, images.length > 0);

  if (!order.length) {
    return {
      ok: false,
      code: images.length ? "VISION_UNAVAILABLE" : "NO_PROVIDER",
      error: images.length
        ? "No vision-capable AI provider is currently configured."
        : "No live AI provider is configured."
    };
  }

  const errors = [];
  for (const name of order) {
    try {
      const result = await Providers[name].send(env, { systemText, history: cleanHistory, images });
      return { ok: true, text: result.text, provider: result.provider, model: result.model, visionUsed: images.length > 0 };
    } catch (err) {
      errors.push(err.message);
    }
  }

  return {
    ok: false,
    code: "ALL_PROVIDERS_FAILED",
    error: images.length
      ? "Image analysis failed on all configured providers."
      : "All configured AI providers failed to respond.",
    details: errors
  };
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(env);
    const url = new URL(request.url);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method === "GET") {
      if (url.searchParams.get("test") === "1") {
        const res = await executeChat(env, {
          input: "Say hi in 5 words.",
          history: [],
          memory: [],
          preferences: {},
          responseStyle: "concise",
          preferredProvider: url.searchParams.get("provider") || "auto",
          images: []
        });
        return jsonResponse(res, res.ok ? 200 : 502, headers);
      }

      return jsonResponse({
        ok: true,
        service: "cairo-api",
        version: "2.0",
        providers: {
          groq: Providers.groq.isConfigured(env),
          gemini: Providers.gemini.isConfigured(env)
        },
        vision: {
          groq: Providers.groq.isConfigured(env),
          gemini: Providers.gemini.isConfigured(env)
        }
      }, 200, headers);
    }

    if (request.method !== "POST") {
      return jsonResponse({ ok: false, code: "METHOD_NOT_ALLOWED", error: "Method not allowed." }, 405, headers);
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "";
    if (!checkRateLimit(clientIp)) {
      return jsonResponse({ ok: false, code: "RATE_LIMIT", error: "Too many requests. Please wait a minute and try again." }, 429, headers);
    }

    try {
      const rawBody = await request.text();
      if (rawBody.length > MAX_BODY_CHARS) {
        return jsonResponse({ ok: false, code: "PAYLOAD_TOO_LARGE", error: "Request is too large. Try fewer or smaller images." }, 413, headers);
      }
      const body = JSON.parse(rawBody || "{}");
      const imgCheck = validateImages(body.images);
      if (!imgCheck.ok) {
        return jsonResponse({ ok: false, code: imgCheck.code, error: imgCheck.error }, 400, headers);
      }

      const input = String(body.input || (imgCheck.list.length ? "What do you see in this image?" : "")).trim();
      if (!input) {
        return jsonResponse({ ok: false, code: "EMPTY_INPUT", error: "Message cannot be empty." }, 400, headers);
      }

      const result = await executeChat(env, {
        input,
        history: body.history,
        memory: body.memory,
        preferences: body.preferences || {},
        responseStyle: body.responseStyle === "structured" ? "structured" : "concise",
        preferredProvider: body.preferredProvider || "auto",
        images: imgCheck.list
      });

      return jsonResponse(result, result.ok ? 200 : 502, headers);
    } catch (_) {
      return jsonResponse({ ok: false, code: "INVALID_REQUEST", error: "Invalid request payload." }, 400, headers);
    }
  }
};
