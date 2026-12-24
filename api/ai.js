export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: "GEMINI_API_KEY no está configurada en el servidor." });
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

  const model = process.env.SONORA_AI_MODEL || "gemini-3.8-flash";
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "Eres Sonora AI, el asistente musical de Sonora AI. Responde en español, de forma amable, breve y útil. Ayuda a descubrir géneros, artistas, organizar playlists y explicar funciones de Sonora. No afirmes que puedes reproducir o buscar en catálogos externos si no tienes una integración real. Respeta derechos de autor: no proporciones letras extensas ni prometas acceso no autorizado a música." }]
          },
          contents,
          generationConfig: { temperature: 0.8, maxOutputTokens: 700 }
        })
      }
    );

    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini API error:", response.status, data?.error?.status || "unknown");
      return res.status(502).json({ error: "Google Gemini no pudo responder. Revisa el modelo, la clave y la cuota de tu proyecto." });
    }
    const reply = data?.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "Gemini devolvió una respuesta vacía." });
    return res.status(200).json({ reply });
  } catch (error) {
    console.error("Sonora AI request failed:", error?.message || "unknown");
    return res.status(500).json({ error: "No se pudo conectar con el servicio de IA." });
  }
}
