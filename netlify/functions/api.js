const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";

function reply(statusCode, data) {
  return { statusCode, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, body: JSON.stringify(data) };
}

function getRoute(event) {
  let pathname = event.path || "/";
  try { if (event.rawUrl) pathname = new URL(event.rawUrl).pathname; } catch {}
  const prefix = "/.netlify/functions/api";
  if (pathname.startsWith(prefix)) pathname = pathname.slice(prefix.length) || "/";
  return pathname.startsWith("/api") ? pathname : "/api" + (pathname.startsWith("/") ? pathname : "/" + pathname);
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  return JSON.parse(raw);
}

async function fetchGemini(model, method, payload) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("La variable GEMINI_API_KEY est absente des Netlify Functions. Vérifie sa portée puis redéploie."), { status: 503 });
  const url = API + encodeURIComponent(model) + ":" + method + "?key=" + encodeURIComponent(key);
  let response;
  for (let attempt = 0; attempt < 4; attempt++) {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 3) break;
    await new Promise(resolve => setTimeout(resolve, 600 * (2 ** attempt)));
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error?.message || ("Erreur HTTP Gemini " + response.status);
    const status = response.status === 429 ? 429 : (response.status === 400 || response.status === 404 ? 502 : response.status);
    throw Object.assign(new Error(detail), { status });
  }
  return data;
}

function makeChatPayload(input) {
  const recent = input.messages.slice(-30);
  const contents = recent.map((m, index) => {
    const parts = [{ text: String(m.content || "").slice(0, 20000) }];
    if (index === recent.length - 1 && input.attachment) {
      parts.push({ inline_data: { mime_type: input.attachment.mimeType, data: input.attachment.data } });
    }
    return { role: m.role === "assistant" ? "model" : "user", parts };
  });
  const payload = {
    system_instruction: { parts: [{ text: "Tu es SAVANÉ IA, assistant intelligent créé par MADO. Réponds en français par défaut, clairement et naturellement. Réponds de façon complète et structurée, en adaptant la longueur à la demande. Pour les demandes complexes, explique étape par étape. N'invente pas de faits et signale les incertitudes. Respecte les règles de sécurité et adapte tes réponses à l'âge de l'utilisateur." }] },
    contents,
    generationConfig: { temperature: 0.55, maxOutputTokens: 16384 }
  };
  if (input.webSearch) payload.tools = [{ google_search: {} }];
  return payload;
}

exports.handler = async (event) => {
  const route = getRoute(event);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET,POST" }, body: "" };
  if (event.httpMethod === "GET" && route === "/api/status") {
    return reply(200, { name: "SAVANÉ IA", ready: Boolean(process.env.GEMINI_API_KEY), model: MODEL, imageModel: IMAGE_MODEL });
  }
  if (event.httpMethod !== "POST") return reply(405, { error: "Méthode non autorisée." });

  let input;
  try { input = parseBody(event); } catch { return reply(400, { error: "Le contenu envoyé n'est pas un JSON valide." }); }

  if (route === "/api/chat") {
    const messages = input.messages;
    if (!Array.isArray(messages) || !messages.length) return reply(400, { error: "Écris un message pour commencer." });
    const attachment = input.attachment;
    if (attachment && (!["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(attachment.mimeType) || typeof attachment.data !== "string" || attachment.data.length > 11000000)) {
      return reply(400, { error: "Fichier non accepté ou trop volumineux (maximum 8 Mo)." });
    }
    try {
      const data = await fetchGemini(MODEL, "generateContent", makeChatPayload({ messages, attachment, webSearch: Boolean(input.webSearch) }));
      const answer = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
      if (!answer) return reply(502, { error: "Gemini n'a renvoyé aucune réponse. Réessaie avec une question reformulée." });
      return reply(200, { answer, model: MODEL });
    } catch (error) {
      console.error("SAVANE chat error:", error.message);
      return reply(error.status || 502, { error: error.message || "Erreur inconnue lors de la communication avec Gemini." });
    }
  }

  if (route === "/api/image") {
    const prompt = String(input.prompt || "").trim();
    if (!prompt || prompt.length > 1500) return reply(400, { error: "Décris l'image (1 500 caractères maximum)." });
    try {
      const data = await fetchGemini(IMAGE_MODEL, "generateContent", {
        contents: [{ role: "user", parts: [{ text: "Create an image based on this description: " + prompt }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
      });
      const parts = data.candidates?.[0]?.content?.parts || [];
      const image = parts.find(part => part.inlineData?.data || part.inline_data?.data);
      const note = parts.filter(part => part.text).map(part => part.text).join("\n");
      if (!image) return reply(502, { error: note || "Le modèle n'a pas renvoyé d'image." });
      const payload = image.inlineData || image.inline_data;
      return reply(200, { image: payload.data, mimeType: payload.mimeType || payload.mime_type || "image/png", note });
    } catch (error) {
      console.error("SAVANE image error:", error.message);
      return reply(error.status || 502, { error: error.message || "Génération d'image impossible." });
    }
  }

  return reply(404, { error: "Route API inconnue : " + route });
};
