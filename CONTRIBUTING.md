# Contribuir a FrameNotes

Gracias por querer echar una mano. Esta guía explica cómo arrancar el proyecto y las decisiones de diseño que conviene conocer antes de abrir un PR.

## Puesta en marcha

1. Clona el repositorio.
2. Abre `chrome://extensions`, activa el **modo desarrollador** y pulsa **Cargar descomprimida** con la carpeta del proyecto.
3. Tras cambiar código, recarga la extensión y refresca la pestaña de YouTube.
4. Para pasar los tests: `node --test tests/*.test.js`.

## Decisiones de diseño

### Sin build ni dependencias

- JavaScript plano, sin bundler ni paquetes.
- Node solo se usa para los tests.
- Los scripts de contenido se cargan en el orden de `manifest.json`. Si creas un módulo, añádelo después de los que use.
- Comparten estado a través de `globalThis.__YTX`, definido en `src/content/namespace.js`.
- El popup usa módulos ES (`src/popup/`).

### Dos mundos de ejecución

Chrome aísla los scripts de contenido del JavaScript de la página. FrameNotes usa ambos lados:

- **Mundo aislado** (`src/content`, `src/ui`, `src/notes`, `src/transcript`): interfaz, notas y almacenamiento, con acceso a las APIs de la extensión.
- **Mundo de la página** (`src/injected`): acceso a los datos internos del reproductor de YouTube, como las pistas de subtítulos.

Se comunican con `window.postMessage`, y cada mensaje se identifica con un campo `source` (por ejemplo `YT_TRANSCRIPT_EXTENSION`). Comprueba siempre `event.source === window` y ese campo antes de procesar un mensaje.

### Cómo se obtienen los subtítulos

Pedir los subtítulos directamente a YouTube no es fiable: a menudo vuelven vacíos o con un `429`.
Por eso primero se aprovechan los que ya pide el propio reproductor, y solo si no hay se prueba otra vía.

```mermaid
flowchart LR
    A["El reproductor pide<br/>/api/timedtext"] --> B["timedtext-capture.js<br/>guarda la respuesta"]
    B --> C{"¿Hay subtítulos<br/>capturados?"}
    C -- Sí --> OK(["Transcripción lista"])
    C -- No --> D["Petición directa<br/>a /api/timedtext"]
    D -- Funciona --> OK
    D -- Falla --> E["Endpoint interno<br/>de transcripción"]
    E --> OK
```

- La captura está en `src/injected/timedtext-capture.js` y se carga en `document_start`, antes que el reproductor.
- Si tocas esta parte, prueba con vídeos con subtítulos manuales, automáticos y sin subtítulos.

### Frases en lugar de trozos

`src/transcript/transcript-parser.js` convierte los fragmentos de YouTube (`json3` o XML) en bloques que terminan en un signo de puntuación final, conservando los tiempos. Es la base de la transcripción por frases y de las notas creadas desde una frase. Como no depende del DOM ni de las APIs del navegador, sus pruebas pueden ejecutarse fuera del navegador.

### Primero local, Obsidian después

`chrome.storage.local` es siempre la fuente de verdad: una nota se guarda en local antes de intentar sincronizarla. La sincronización vive solo en el *service worker* (`src/background.js` + `src/obsidian/`), que es el único que habla con Local REST API y el único que lee el token.

- Los vídeos pendientes se reintentan al arrancar el navegador y cada minuto (`chrome.alarms`).
- Tras cada sincronización se guarda un hash del contenido escrito. Si después el archivo en Obsidian no coincide, alguien lo editó fuera: la nota se marca en conflicto y nunca se sobrescribe en segundo plano.

### YouTube es una SPA

Cambiar de vídeo no recarga la página. `src/content/youtube-navigation.js` escucha `yt-navigate-finish` para reiniciar la transcripción, los marcadores y el estado del vídeo. Cualquier función que dependa del vídeo actual debe reaccionar a ese cambio, no solo a la carga inicial.

### Idiomas

- Ficha y manifest: `_locales/es` y `_locales/en`.
- Interfaz: los textos se escriben en español en el código y su traducción al inglés va en `src/utils/i18n.js`. Si añades un texto visible, añade también su traducción.

## Estructura

```text
src/
├── background.js        service worker: sincronización con Obsidian y reintentos
├── content/             arranque, navegación SPA y puente con el mundo de la página
├── injected/            código en el mundo de la página: captura y obtención de subtítulos
├── transcript/          parser, búsqueda, sincronización y renderizado de la transcripción
├── notes/               almacenamiento, vistas y organización de notas
├── obsidian/            generación de Markdown, hashes y cliente de Local REST API
├── ui/                  panel de transcripción y controles del reproductor
├── popup/               popup y página de configuración
└── utils/               tiempo e i18n
tests/                   pruebas con node:test
docs/                    vídeo de demo y capturas de la Chrome Web Store
```

## Permisos

La Chrome Web Store revisa cada permiso; no añadas uno nuevo sin justificarlo.

| Permiso | Para qué |
|---|---|
| `storage` | Notas, ajustes y estado de sincronización |
| `activeTab` | Aplicar la velocidad elegida en el popup a la pestaña de YouTube |
| `alarms` | Reintentar la sincronización pendiente con Obsidian |
| `youtube.com`, `video.google.com` | Reproductor y subtítulos |
| `127.0.0.1`, `localhost` | Hablar con Local REST API en tu equipo |
