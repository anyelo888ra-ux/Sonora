export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Método no permitido." }); }
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 1500) return res.status(400).json({ error: "Escribe un mensaje de hasta 1500 caracteres." });
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
  const selection = typeof req.body?.selection === "string" ? req.body.selection : "gemini:gemini-3.5-flash-lite";
  const parts = selection.split(":");
  const provider = parts.shift();
  const model = parts.join(":");
  const system = "Eres Sonora AI, el asistente musical de Sonora. Responde en español, con amabilidad y claridad. Ayuda con géneros, playlists y funciones de Sonora. No afirmes poder buscar o reproducir contenido que no está conectado. Respeta derechos de autor y no facilites descargas ni extracción de audio de plataformas.";
  const safeHistory = history.filter(x => x && ["user","model","assistant"].includes(x.role) && typeof x.text === "string").map(x => ({ role: x.role === "model" ? "assistant" : x.role, content: x.text.slice(0,1500) }));
  try {
    if (provider === "groq") {
      const key = process.env.GROQ_API_KEY;
      if (!key) return res.status(503).json({ error: "Groq no está configurado. Añade GROQ_API_KEY en Vercel." });
      const allowed = new Set(["llama-3.3-70b-versatile","llama-3.1-8b-instant","openai/gpt-oss-120b"]);
      if (!allowed.has(model)) return res.status(400).json({ error: "Modelo Groq no permitido." });
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...safeHistory, { role: "user", content: message }], temperature: 0.7, max_tokens: 700 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { console.error("Groq API error", response.status, data?.error?.message); return res.status(502).json({ error: "Groq rechazó la solicitud.", details: data?.error?.message || "Error del proveedor." }); }
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (!reply) return res.status(502).json({ error: "Groq no devolvió texto." });
      return res.status(200).json({ reply, provider: "groq", model });
    }
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: "Gemini no está configurado. Añade GEMINI_API_KEY en Vercel." });
    const allowed = new Set(["gemini-3.5-flash-lite","gemini-3.8-flash"]);
    const selected = provider === "gemini" && allowed.has(model) ? model : "gemini-3.5-flash-lite";
    const contents = safeHistory.map(x => ({ role: x.role === "assistant" ? "model" : "user", parts: [{ text: x.content }] }));
    contents.push({ role: "user", parts: [{ text: message }] });
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(selected) + ":generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: 700 } })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { console.error("Gemini API error", response.status, data?.error?.message); return res.status(502).json({ error: "Gemini rechazó la solicitud.", details: data?.error?.message || "Error del proveedor.", model: selected }); }
    const reply = data?.candidates?.[0]?.content?.parts?.map(x => x.text || "").join("").trim();
    if (!reply) return res.status(502).json({ error: "Gemini no devolvió texto." });
    return res.status(200).json({ reply, provider: "gemini", model: selected });
  } catch (error) {
    console.error("Sonora AI request failed:", error?.message || "unknown");
    return res.status(500).json({ error: "No se pudo conectar con el proveedor de IA.", details: error?.message || "Error de red." });
  }
}