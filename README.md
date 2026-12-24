# Sonora AI

**Tu música, tu espacio.**

Sonora AI es un reproductor web independiente con biblioteca local, playlists y una interfaz de asistente musical preparada para Google Gemini.

## Ejecutar localmente

La interfaz no requiere compilación. Para probar la función de IA se necesita desplegar en Vercel (o usar un entorno compatible con funciones Node) y configurar la variable de entorno indicada abajo.

## Variables de entorno

En Vercel abre **Project → Settings → Environment Variables** y crea:

- `GEMINI_API_KEY`: tu clave de Google AI Studio. Solo la usa `api/ai.js` en el servidor; nunca la pongas en `app.js`, HTML, repositorio ni variables `NEXT_PUBLIC_`.
- `GROQ_API_KEY` (opcional): clave de GroqCloud para habilitar Llama y GPT-OSS en el selector de Sonora AI. Solo se usa en `api/ai.js`; no la publiques ni la pongas en variables `NEXT_PUBLIC_`.
- `SONORA_AI_MODEL` ya no es necesario para elegir el modelo desde la interfaz. El selector permite `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `llama-3.3-70b-versatile`, `llama-3.1-8b-instant` y `openai/gpt-oss-120b` (los modelos Groq requieren `GROQ_API_KEY`).
- `SONORA_AI_FALLBACK_MODEL` (opcional): modelo alternativo para probar si el principal devuelve 429, 500 o 503.
- `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID` y opcionalmente `FIREBASE_MEASUREMENT_ID`: configuración pública de la aplicación web Firebase, servida mediante `/api/firebase-config`.

Después de guardar las variables, vuelve a desplegar el proyecto. No compartas la clave en capturas ni commits. Si alguna vez se publica accidentalmente, revócala y genera otra.

## Funciones actuales

- Diseño adaptable para escritorio y móvil.
- Importación y reproducción de archivos de audio locales.
- Controles de reproducción, volumen, progreso, aleatorio y repetición.
- Creación de playlists, añadir archivos locales y guardar enlaces oficiales de YouTube/Spotify.
- Inicio de sesión con Google mediante Firebase Authentication y sincronización de metadatos de playlists mediante Cloud Firestore.
- Vista inicial del catálogo propio, que muestra únicamente pistas publicadas en la colección `catalog` de Firestore.
- Selector de proveedor/modelo entre Gemini y Groq. Los modelos disponibles dependen de las claves y del acceso habilitado en cada proveedor.
- Sección de Sonora AI conectada a una función de servidor para Gemini.
- Sección de créditos e inspiración visual.

## Limitaciones

- Los archivos locales se mantienen en memoria durante la sesión del navegador; no se suben a Sonora.
- Las playlists se guardan localmente y, al iniciar sesión, se sincronizan con Firestore por usuario. Las referencias a archivos locales no sincronizan el audio; cada dispositivo debe importar sus propios archivos.
- Los enlaces de vídeos y playlists de YouTube y el contenido de Spotify se reproducen con sus reproductores oficiales incrustados; Sonora no descarga ni extrae audio de esas plataformas. Las exportaciones de playlists guardan metadatos y enlaces (JSON/CSV), no archivos de música. El catálogo propio de Sonora todavía está pendiente de incorporar pistas con licencia.
- El catálogo Sonora requiere cargar metadatos y URLs HTTPS de audio autorizado en la colección `catalog`. No incluye música comercial de terceros.
- El límite actual de 20 créditos diarios de Sonora AI se cuenta en el navegador; no es todavía un límite seguro por cuenta y puede reiniciarse si se borran los datos locales. La disponibilidad y las cuotas dependen de cada proveedor.
- Sonora Recap 2027 registra reproducciones iniciadas durante 2027 en el navegador y se desbloquea el 1 de enero de 2028. Los datos locales no se sincronizan entre dispositivos.

## Historia ficticia del universo Sonora

- NEXUS.AI coordina el ecosistema de proyectos.
- NEXUS-chan acompaña las sesiones y puede integrarse como compañera virtual.
- Sonora AI es el espacio musical independiente.
- DeepAI Fake es un personaje retirado de la historia tras su eliminación en la simulación.

## Créditos e inspiración

- Diseño, marca e implementación: Sonora AI.
- Inspiración general de distribución y controles: Spotify Web Player. Sonora AI es independiente y no está afiliado, patrocinado ni respaldado por Spotify.
- Asistente: Google Gemini API.

## Estructura

- `index.html` — interfaz
- `styles.css` — estilos y HUD
- `app.js` — reproductor, biblioteca, playlists, enlaces externos y chat
- `api/ai.js` — endpoint servidor para Gemini y Groq
- `assets/favicon.svg` — favicon

## Configuración de Firebase

1. En Firebase Authentication, habilita Google y agrega el dominio de Vercel en **Authorized domains** (por ejemplo, `sonora-one-pi.vercel.app`).
2. En Vercel configura las variables `FIREBASE_*` documentadas arriba y vuelve a desplegar.
3. Publica las reglas de `firestore.rules` en Firestore Rules.
4. La colección `catalog` es de solo lectura desde el navegador. Publica solo pistas con derechos de distribución o reproducción.
