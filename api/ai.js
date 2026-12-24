export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Falta configurar GEMINI_API_KEY en las variables de entorno de Vercel."
    });
  }

  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 1500) {
    return res.status(400).json({ error: "Escribe un mensaje de hasta 1500 caracteres." });
  }

  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const contents = history
    .filter(item => item && ["user", "model"].includes(item.role) && typeof item.text === "string")
    .map(item => ({ role: item.role, parts: [{ text: item.text.slice(0, 1500) }] }));
  contents.push({ role: "user", parts: [{ text: message }] });

  const allowedModels = new Set(["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"]);
  const requestedModel = typeof req.body?.model === "string" ? req.body.model : "";
  const primaryModel = allowedModels.has(requestedModel) ? requestedModel : (process.env.SONORA_AI_MODEL || "gemini-2.5-flash").replace(/^models\//, "");
  const fallbackModel = (process.env.SONORA_AI_FALLBACK_MODEL || "").replace(/^models\//, "");
  const requestBody = {
    systemInstruction: {
      parts: [{
        text: "Eres Sonora AI, el asistente musical de Sonora AI. Responde en español, de forma amable, breve y útil. Ayuda a descubrir géneros, artistas, organizar playlists y explicar funciones de Sonora. No afirmes que puedes reproducir o buscar en catálogos externos si no tienes una integración real. Respeta los derechos de autor."
      }]
    },
    contents,
    generationConfig: { maxOutputTokens: 700 }
  };

  async function requestModel(model) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    let response;
    for (let attempt = 0; attempt < 3; attempt++) {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(requestBody)
      });
      if (response.ok || ![429, 500, 503].includes(response.status) || attempt === 2) break;
      await new Promise(resolve => setTimeout(resolve, attempt === 0 ? 450 : 1000));
    }
    const raw = await response.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
    return { response, data, model };
  }

  try {
    let result = await requestModel(primaryModel);
    if (!result.response.ok && [429, 500, 503].includes(result.response.status) &&
        fallbackModel && fallbackModel !== primaryModel) {
      console.warn("Sonora AI primary model unavailable; trying fallback:", primaryModel, fallbackModel);
      result = await requestModel(fallbackModel);
    }

    const { response, data, model } = result;
    if (!response.ok) {
      const googleMessage = data?.error?.message || "Google no proporcionó detalles.";
      const googleStatus = data?.error?.status || String(response.status);
      console.error("Gemini API error:", response.status, googleStatus, googleMessage, "model:", model);
      return res.status(502).json({
        error: response.status === 503
          ? "Gemini está experimentando alta demanda."
          : "Google Gemini rechazó la solicitud.",
        details: googleMessage,
        providerStatus: googleStatus,
        model,
        retryable: [429, 500, 503].includes(response.status)
      });
    }

    const reply = data?.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || "sin contenido";
      console.error("Gemini returned no text:", reason);
      return res.status(502).json({ error: "Gemini no devolvió texto.", details: String(reason), model });
    }

    return res.status(200).json({ reply, model });
  } catch (error) {
    console.error("Sonora AI request failed:", error?.message || "unknown");
    return res.status(500).json({
      error: "No se pudo conectar con Google Gemini.",
      details: error?.message || "Error de red del servidor."
    });
  }
}
