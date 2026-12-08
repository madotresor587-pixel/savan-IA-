const API = "https://generativelanguage.googleapis.com/v1beta/models/";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL || "gemini-3.8-flash";

function reply(statusCode, data) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(data)
  };
}

function getRoute(event) {
  let pathname = event.path || "/";
  const prefix = "/.netlify/functions/api";

  if (pathname.startsWith(prefix)) {
    pathname = pathname.slice(prefix.length) || "/";
  }

  if (pathname === "/") {
    try {
      const original = new URL(event.rawUrl).pathname;
      if (original.startsWith("/api/")) pathname = original;
    } catch {}
  }

  if (pathname === "/status" || pathname === "/chat" || pathname === "/image") {
    pathname = "/api" + pathname;
  } else if (!pathname.startsWith("/api/") && pathname !== "/api/status") {
    pathname = "/api" + (pathname.startsWith("/") ? pathname : "/" + pathname);
  }
  return pathname;
}

function parseBody(event) {
  if (!event.body) return {};
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  return JSON.parse(raw);
}

async function fetchGemini(model, payload) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw Object.assign(
      new Error("Clé Gemini absente côté Netlify. Vérifie GEMINI_API_KEY dans les variables d'environnement, puis redéploie."),
      { status: 503 }
    );
  }

  const url = API + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(key);
  let response;

  // Une seule tentative supplémentaire évite les longues attentes en cas de quota ou de panne.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(22000)
      });
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "AbortError") {
        throw Object.assign(new Error("Gemini met trop de temps à répondre. Réessaie avec une demande plus courte."), { status: 504 });
      }
      throw Object.assign(new Error("Connexion à l'API Gemini impossible : " + error.message), { status: 502 });
    }

    if (response.ok || ![429, 500, 502, 503, 504].includes(response.status) || attempt === 1) break;
    await new Promise(resolve => setTimeout(resolve, 350));
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.error?.message || ("Erreur HTTP Gemini " + response.status);
    let message = detail;
    if (response.status === 429) message = "Quota Gemini atteint ou trop de demandes. Vérifie les quotas de ta clé API.";
    if (response.status === 401 || response.status === 403) message = "Clé Gemini refusée ou API non autorisée. Vérifie la clé dans Google AI Studio.";
    if (response.status === 404) message = "Le modèle Gemini configuré n'est pas disponible pour cette clé : " + model;
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

function makeChatPayload(input) {
  // Contexte réduit pour accélérer l'envoi et la génération.
  const recent = input.messages.slice(-12);
  const contents = recent.map((m, index) => {
    const parts = [{ text: String(m.content || "").slice(0, 8000) }];
    if (index === recent.length - 1 && input.attachment) {
      parts.push({
        inline_data: {
          mime_type: input.attachment.mimeType,
          data: input.attachment.data
        }
      });
    }
    return {
      role: m.role === "assistant" ? "model" : "user",
      parts
    };
  });

  const payload = {
    system_instruction: {
      parts: [{
        text: "Tu es SAVANÉ IA, assistant intelligent créé par MADO. Réponds en français par défaut. Commence par la réponse utile, sois rapide, clair et naturel. Fais une réponse concise par défaut et développe si la demande le nécessite. Pour les sujets complexes, structure les étapes. N'invente pas de faits, signale les incertitudes et respecte les règles de sécurité adaptées à l'âge de l'utilisateur."
      }]
    },
    contents,
    generationConfig: {
      temperature: 0.45,
      maxOutputTokens: 4096
    }
  };

  if (input.webSearch) payload.tools = [{ google_search: {} }];
  return payload;
}

exports.handler = async (event) => {
  const route = getRoute(event);

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
      },
      body: ""
    };
  }

  if (event.httpMethod === "GET" && route === "/api/status") {
    return reply(200, {
      name: "SAVANÉ IA",
      ready: Boolean(process.env.GEMINI_API_KEY),
      model: MODEL,
      fallbackModel: FALLBACK_MODEL,
      imageModel: IMAGE_MODEL
    });
  }

  if (event.httpMethod !== "POST") {
    return reply(405, { error: "Méthode non autorisée." });
  }

  let input;
  try {
    input = parseBody(event);
  } catch {
    return reply(400, { error: "Le contenu envoyé n'est pas un JSON valide." });
  }

  if (route === "/api/chat") {
    const messages = input.messages;
    if (!Array.isArray(messages) || !messages.length) {
      return reply(400, { error: "Écris un message pour commencer." });
    }

    const attachment = input.attachment;
    if (attachment && (
      !["image/png", "image/jpeg", "image/webp", "application/pdf"].includes(attachment.mimeType) ||
      typeof attachment.data !== "string" ||
      attachment.data.length > 5500000
    )) {
      return reply(400, { error: "Fichier non accepté ou trop volumineux. Choisis un fichier de moins de 4 Mo." });
    }

    try {
      const payload = makeChatPayload({
        messages,
        attachment,
        webSearch: Boolean(input.webSearch)
      });

      let data;
      let usedModel = MODEL;
      try {
        data = await fetchGemini(MODEL, payload);
      } catch (primaryError) {
        // En cas de surcharge Google (429/503), tenter une seule fois un second modèle.
        if (![429, 503].includes(primaryError.status) || FALLBACK_MODEL === MODEL) {
          throw primaryError;
        }
        console.warn("SAVANE primary model busy; trying fallback:", FALLBACK_MODEL);
        try {
          data = await fetchGemini(FALLBACK_MODEL, payload);
          usedModel = FALLBACK_MODEL;
        } catch (fallbackError) {
          console.error("SAVANE fallback error:", fallbackError.message, "status:", fallbackError.status);
          const first = primaryError.message || "Modèle principal indisponible.";
          const second = fallbackError.message || "Modèle de secours indisponible.";
          throw Object.assign(
            new Error("Échec des deux modèles. Principal : " + first + " | Secours : " + second),
            { status: fallbackError.status || primaryError.status || 503 }
          );
        }
      }

      const answer = data.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

      if (!answer) {
        const reason = data.promptFeedback?.blockReason;
        return reply(502, {
          error: reason
            ? "Gemini a bloqué cette demande (" + reason + "). Reformule-la."
            : "Gemini n'a renvoyé aucun texte. Réessaie avec une question reformulée."
        });
      }
      return reply(200, { answer, model: usedModel });
    } catch (error) {
      console.error("SAVANE chat error:", error.message);
      return reply(error.status || 502, { error: error.message || "Erreur inconnue avec Gemini." });
    }
  }

  if (route === "/api/image") {
    const prompt = String(input.prompt || "").trim();
    if (!prompt || prompt.length > 1500) {
      return reply(400, { error: "Décris l'image (1 500 caractères maximum)." });
    }

    try {
      const data = await fetchGemini(IMAGE_MODEL, {
        contents: [{
          role: "user",
          parts: [{ text: "Create an image based on this description: " + prompt }]
        }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] }
      });

      const parts = data.candidates?.[0]?.content?.parts || [];
      const image = parts.find(part => part.inlineData?.data || part.inline_data?.data);
      const note = parts.filter(part => part.text).map(part => part.text).join("\n");

      if (!image) return reply(502, { error: note || "Le modèle n'a pas renvoyé d'image." });

      const payload = image.inlineData || image.inline_data;
      return reply(200, {
        image: payload.data,
        mimeType: payload.mimeType || payload.mime_type || "image/png",
        note
      });
    } catch (error) {
      console.error("SAVANE image error:", error.message);
      return reply(error.status || 502, { error: error.message || "Génération d'image impossible." });
    }
  }

  return reply(404, { error: "Route API inconnue : " + route });
};
