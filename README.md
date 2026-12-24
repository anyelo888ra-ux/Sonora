# Sonora AI

**Tu música, tu espacio.**

Sonora AI es un reproductor web independiente con biblioteca local, playlists y una interfaz de asistente musical preparada para Google Gemini.

## Ejecutar localmente

La interfaz no requiere compilación. Para probar la función de IA se necesita desplegar en Vercel (o usar un entorno compatible con funciones Node) y configurar la variable de entorno indicada abajo.

## Variables de entorno

En Vercel abre **Project → Settings → Environment Variables** y crea:

- `GEMINI_API_KEY`: tu clave de Google AI Studio. Solo la usa `api/ai.js` en el servidor; nunca la pongas en `app.js`, HTML, repositorio ni variables `NEXT_PUBLIC_`.
- `SONORA_AI_MODEL` (opcional): modelo Gemini que quieras usar. Por defecto: `gemini-3.8-flash`.

Después de guardar las variables, vuelve a desplegar el proyecto. No compartas la clave en capturas ni commits. Si alguna vez se publica accidentalmente, revócala y genera otra.

## Funciones actuales

- Diseño adaptable para escritorio y móvil.
- Importación y reproducción de archivos de audio locales.
- Controles de reproducción, volumen, progreso, aleatorio y repetición.
- Creación de playlists con nombres guardados en el navegador.
- Sección de Sonora AI conectada a una función de servidor para Gemini.
- Sección de créditos e inspiración visual.

## Limitaciones

- Los archivos locales se mantienen en memoria durante la sesión del navegador; no se suben a Sonora.
- Las playlists guardan sus nombres y referencias en el navegador; no hay cuentas ni sincronización en la nube.
- El catálogo de Spotify o YouTube no se copia ni se extrae. Futuras integraciones deben usar reproductores/API oficiales y respetar sus condiciones.
- No se incluye un catálogo comercial de canciones. Usa audio propio o con permisos/licencias adecuados.
- La disponibilidad y el coste de Gemini dependen de tu proyecto y cuota de Google.

## Créditos e inspiración

- Diseño, marca e implementación: Sonora AI.
- Inspiración general de distribución y controles: Spotify Web Player. Sonora AI es independiente y no está afiliado, patrocinado ni respaldado por Spotify.
- Asistente: Google Gemini API.

## Estructura

- `index.html` — interfaz
- `styles.css` — estilos y HUD
- `app.js` — reproductor, biblioteca, playlists y chat
- `api/ai.js` — endpoint servidor para Gemini
- `assets/favicon.svg` — favicon
