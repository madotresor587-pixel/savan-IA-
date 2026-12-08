require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const API = "https://generativelanguage.googleapis.com/v1beta/models/";

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "16mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 20, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/api/status", (_req, res) => res.json({
  name: "SAVANÉ IA", ready: Boolean(process.env.GEMINI_API_KEY),
  model: MODEL, imageModel: IMAGE_MODEL, imageGeneration: Boolean(process.env.GEMINI_API_KEY)
}));

async function gemini(model, body) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw Object.assign(new Error("Ajoute GEMINI_API_KEY dans le fichier .env pour activer SAVANÉ IA."), { status: 503 });
  const response = await fetch(`${API}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error?.message || "Le service IA est momentanément indisponible."), { status: response.status === 429 ? 429 : 502 });
  return data;
}

const systemInstruction = {
  parts: [{ text: "Tu es SAVANÉ IA, un assistant intelligent, utile, honnête et bienveillant créé par MADO. Réponds en français par défaut, mais parle les langues demandées. Aide à apprendre, écrire, programmer, analyser des idées et résoudre des problèmes. Structure clairement tes réponses, n'invente pas de faits et indique tes incertitudes. Pour les sujets sensibles, reste prudent et adapté à l'âge." }]
};

app.post("/api/chat", async (req, res) => {
  try {
    const { messages, attachment, webSearch } = req.body || {};
    if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "Écris un message pour commencer." });
    if (attachment && (!["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(attachment.mimeType) || typeof attachment.data !== "string" || attachment.data.length > 11_000_000)) {
      return res.status(400).json({ error: "Fichier non accepté ou trop volumineux (maximum 8 Mo)." });
    }
    const recent = messages.slice(-20);
    const contents = recent.map((m, i) => {
      const parts = [{ text: String(m.content || "").slice(0, 12000) }];
      if (i === recent.length - 1 && attachment) parts.push({ inline_data: { mime_type: attachment.mimeType, data: attachment.data } });
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
    const body = { system_instruction: systemInstruction, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 3000 } };
    if (webSearch) body.tools = [{ google_search: {} }];
    const data = await gemini(MODEL, body);
    const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!answer) return res.status(502).json({ error: "Je n'ai pas reçu de réponse. Réessaie." });
    res.json({ answer, model: MODEL, webSearch: Boolean(webSearch) });
  } catch (error) {
    console.error("Chat:", error.message);
    res.status(error.status || 500).json({ error: error.message || "Une erreur est survenue." });
  }
});

app.post("/api/image", async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt || prompt.length > 1500) return res.status(400).json({ error: "Décris l'image à créer (1 500 caractères maximum)." });
    const data = await gemini(IMAGE_MODEL, {
      contents: [{ role: "user", parts: [{ text: "Create an image based on this description: " + prompt }] }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
    });
    const parts = data.candidates?.[0]?.content?.parts || [];
    const image = parts.find(p => p.inlineData?.data || p.inline_data?.data);
    const text = parts.filter(p => p.text).map(p => p.text).join("\n");
    if (!image) return res.status(502).json({ error: text || "Le modèle n'a pas renvoyé d'image. Vérifie que ton accès au modèle de génération est activé." });
    const payload = image.inlineData || image.inline_data;
    res.json({ image: payload.data, mimeType: payload.mimeType || payload.mime_type || "image/png", note: text });
  } catch (error) {
    console.error("Image:", error.message);
    res.status(error.status || 500).json({ error: error.message || "Impossible de créer l'image." });
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`SAVANÉ IA disponible sur http://localhost:${PORT}`));
