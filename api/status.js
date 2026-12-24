const TIMEOUT_MS = 5000;

async function timedFetch(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const started = Date.now();
  try {
    const response = await fetch(url, { ...options, signal: controller.signal, cache: "no-store" });
    return { response, latency: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}

function result(name, status, latency, message) {
  return { name, status, latency, message };
}

async function checkHttp(name, url, expectedStatuses, options, successMessage) {
  try {
    const { response, latency } = await timedFetch(url, options);
    if (expectedStatuses.includes(response.status)) return result(name, "operational", latency, successMessage);
    if (response.status >= 500) return result(name, "down", latency, "El servicio respondió con un error HTTP " + response.status + ".");
    return result(name, "degraded", latency, "Respuesta inesperada: HTTP " + response.status + ".");
  } catch (error) {
    return result(name, "down", null, error?.name === "AbortError" ? "Tiempo de espera agotado." : "No se pudo establecer conexión.");
  }
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Método no permitido." });
  }

  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const protocol = req.headers["x-forwarded-proto"] || "https";
  if (!host) return res.status(500).json({ error: "No se pudo determinar el host." });
  const origin = protocol + "://" + host;

  const [site, aiRoute, firebaseConfig] = await Promise.all([
    checkHttp("Sitio web", origin + "/", [200], {}, "La página principal responde."),
    checkHttp("API de Sonora AI", origin + "/api/ai", [405], {}, "El endpoint está disponible; se comprobó sin consumir créditos."),
    (async () => {
      try {
        const { response, latency } = await timedFetch(origin + "/api/firebase-config");
        if (!response.ok) return { check: result("Firebase", "down", latency, "La configuración no está disponible (HTTP " + response.status + ")."), config: null };
        const config = await response.json();
        if (!config.apiKey || !config.projectId) return { check: result("Firebase", "degraded", latency, "Faltan datos de configuración."), config: null };
        return { check: result("Firebase", "operational", latency, "La configuración pública de Firebase está disponible."), config };
      } catch {
        return { check: result("Firebase", "down", null, "No se pudo consultar la configuración.") , config: null };
      }
    })()
  ]);

  const config = firebaseConfig.config;
  const firebaseAuth = config
    ? await checkHttp("Firebase Authentication", "https://identitytoolkit.googleapis.com/v1/projects?key=" + encodeURIComponent(config.apiKey) + "&projectNumber=" + encodeURIComponent(config.messagingSenderId || ""), [200], {}, "Firebase Authentication responde.")
    : result("Firebase Authentication", "unknown", null, "No se pudo comprobar sin la configuración de Firebase.");

  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const gemini = geminiKey
    ? await checkHttp("Google Gemini", "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1&key=" + encodeURIComponent(geminiKey), [200], {}, "La API de Gemini acepta la clave configurada.")
    : result("Google Gemini", "unknown", null, "No está configurado GEMINI_API_KEY en el servidor.");

  const groq = groqKey
    ? await checkHttp("Groq", "https://api.groq.com/openai/v1/models", [200], { headers: { Authorization: "Bearer " + groqKey } }, "La API de Groq acepta la clave configurada.")
    : result("Groq", "unknown", null, "No está configurado GROQ_API_KEY en el servidor.");

  const checks = [site, aiRoute, firebaseConfig.check, firebaseAuth, gemini, groq];
  const hasDown = checks.some(item => item.status === "down");
  const hasUnknown = checks.some(item => item.status === "unknown");
  const hasDegraded = checks.some(item => item.status === "degraded");
  const overall = hasDown ? "down" : hasUnknown || hasDegraded ? "degraded" : "operational";

  return res.status(200).json({
    overall,
    checkedAt: new Date().toISOString(),
    checks
  });
}
