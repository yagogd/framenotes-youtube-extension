<p align="center">
  <img src="assets/framenotes_icon_128.png" alt="Icono de FrameNotes" width="96" />
</p>

<h1 align="center">FrameNotes</h1>

<p align="center">
  Toma notas en YouTube sin perder el hilo del vídeo.
</p>

<p align="center">
  <strong>Español</strong> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/framenotes-%E2%80%93-notas-con-ma/lcgenppfchnocpclfmfbffkidheldfnk?hl=es"><strong>Instalar desde la Chrome Web Store</strong></a> · <a href="#instalar-desde-el-código">Instalar desde el código</a> · <a href="CONTRIBUTING.md">Colaborar</a>
</p>

<p align="center">
  <a href="docs/media/framenotes-demo.mp4">
    <img src="docs/media/framenotes-demo.gif" alt="Demostración de FrameNotes: crear una nota con tag, ver las notas en la barra de progreso, transcripción por frases, control de velocidad, popup y sincronización con Obsidian" width="720" />
  </a>
</p>

## Qué hace

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/notas-dark.webp" />
    <img src="docs/media/features/notas-light.webp" alt="Notas en el segundo exacto: editor de notas abierto con el botón de nueva nota marcado" width="49%" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/marcadores-dark.webp" />
    <img src="docs/media/features/marcadores-light.webp" alt="Marcadores en la barra: vista previa de una nota al pasar el ratón por un marcador" width="49%" />
  </picture>
</p>
<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/transcripcion-dark.webp" />
    <img src="docs/media/features/transcripcion-light.webp" alt="Transcripción por frases completas: panel abierto con su botón marcado" width="49%" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/velocidad-dark.webp" />
    <img src="docs/media/features/velocidad-light.webp" alt="Velocidad de 0,1× a 16×: menú de velocidad abierto con su botón marcado" width="49%" />
  </picture>
</p>

## Más funciones

- **Tu colección**: desde el icono de la extensión, todas tus notas organizadas por carpeta y vídeo, con búsqueda y exportación a Markdown.
- **Sincronización con Obsidian** (opcional): cada vídeo se guarda como una nota en tu vault. [Cómo conectarlo](#conectar-con-obsidian).
- **Retroceso al pausar**: al pausar, retrocede unos segundos para retomar el contexto.
- **En español e inglés**, con tema claro y oscuro.

## Privacidad

Sin servidores propios ni analíticas. Tus notas se guardan en tu navegador y la extensión solo se conecta a YouTube y, si activas Obsidian, a tu propio equipo.

## Conectar con Obsidian

1. En Obsidian, instala y activa el plugin [Local REST API](https://github.com/coddingtonbear/obsidian-local-rest-api) y copia su clave.
2. En la configuración de FrameNotes, abre **Obsidian** y pega la clave.
3. Pulsa **Probar conexión** con Obsidian abierto.

Si Obsidian está cerrado, las notas esperan y se sincronizan cuando vuelve a estar disponible. Si editas una nota en Obsidian, FrameNotes nunca la sobrescribe sin preguntarte.

## Instalar desde el código

1. Clona o descarga este repositorio.
2. Abre `chrome://extensions`, activa el **modo desarrollador** y pulsa **Cargar descomprimida** con la carpeta del proyecto.

## Colaborar

Las contribuciones son bienvenidas. En [CONTRIBUTING.md](CONTRIBUTING.md) tienes todas las decisiones de diseño y explicacion técnica.

## Licencia

[MIT](LICENSE).
