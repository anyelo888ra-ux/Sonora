# Sonora Catalog

Colección Firestore: `catalog`.

Cada documento representa una pista que Sonora tiene derecho a distribuir o reproducir. Publica solo audio propio, de dominio público verificado o con licencia/permiso explícito.

Campos recomendados:
- `title` (string, obligatorio)
- `artist` (string)
- `album` (string)
- `genre` (string)
- `coverUrl` (string HTTPS)
- `audioUrl` (string HTTPS, solo audio autorizado)
- `licenseName` (string)
- `licenseUrl` (string)
- `published` (boolean; solo true aparece en la web)

La web permite lectura pública únicamente de documentos con `published: true`. Las reglas bloquean escrituras desde el navegador. Añade o actualiza pistas desde Firebase Console o desde una futura herramienta administrativa protegida.

Los archivos de audio locales de los usuarios no se suben ni se sincronizan: Firestore sincroniza las listas y sus referencias, no los archivos binarios.
