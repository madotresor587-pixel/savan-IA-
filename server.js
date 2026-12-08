require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/api/status", (_req, res) => {
  res.json({ name: "SAVANÉ IA", ready: Boolean(process.env.GEMINI_API_KEY), model: MODEL });
});

app.post("/api/chat", async (req, res) => {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: "L'assistant n'est pas encore configuré. Ajoute GEMINI_API_KEY dans le fichier .env." });

    const { messages, image } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: "Écris un message pour commencer." });
    }

    const contents = messages.slice(-20).map((m, i) => {
      const role = m.role === "assistant" ? "model" : "user";
      const parts = [{ text: String(m.content || "").slice(0, 12000) }];
      if (i === messages.slice(-20).length - 1 && image && typeof image.data === "string") {
        parts.push({ inline_data: { mime_type: image.mimeType, data: image.data } });
      }
      return { role, parts };
    });

    const systemInstruction = {
      parts: [{ text: "Tu es SAVANÉ IA, un assistant intelligent, utile, honnête et bienveillant créé par MADO. Tu réponds naturellement en français par défaut, mais tu peux communiquer dans plusieurs langues. Tu aides à apprendre, écrire, programmer, analyser des idées et résoudre des problèmes. Explique clairement, structure les réponses et n'invente jamais des faits. Si tu ne sais pas, dis-le. Pour les sujets sensibles, donne des informations prudentes et adaptées à l'âge." }]
    };

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: systemInstruction,
        contents,
        generationConfig: { temperature: 0.7, maxOutputTokens: 2048 }
      })
    });

    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini API:", data.error?.message || response.status);
      return res.status(response.status === 429 ? 429 : 502).json({ error: data.error?.message || "Le service IA est momentanément indisponible." });
    }
    const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
    if (!answer) return res.status(502).json({ error: "Je n'ai pas reçu de réponse. Réessaie." });
    res.json({ answer, model: MODEL });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Une erreur est survenue. Réessaie dans un instant." });
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, "0.0.0.0", () => console.log(`SAVANÉ IA disponible sur http://localhost:${PORT}`));
