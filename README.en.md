<p align="center">
  <img src="assets/framenotes_icon_128.png" alt="FrameNotes icon" width="96" />
</p>

<h1 align="center">FrameNotes</h1>

<p align="center">
  Take notes on YouTube without losing track of the video.
</p>

<p align="center">
  <a href="README.md">Español</a> · <strong>English</strong>
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/framenotes-%E2%80%93-notas-con-ma/lcgenppfchnocpclfmfbffkidheldfnk?hl=en"><strong>Install from the Chrome Web Store</strong></a> · <a href="#install-from-source">Install from source</a> · <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="docs/media/framenotes-demo.mp4">
    <img src="docs/media/framenotes-demo.gif" alt="FrameNotes demo: creating a tagged note, reading notes on the progress bar, sentence-based transcript, speed control, popup and Obsidian sync" width="720" />
  </a>
</p>

## What it does

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/notas-dark-en.webp" />
    <img src="docs/media/features/notas-light-en.webp" alt="Notes at the exact second: note editor open with the new-note button highlighted" width="49%" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/marcadores-dark-en.webp" />
    <img src="docs/media/features/marcadores-light-en.webp" alt="Markers on the progress bar: note preview when hovering a marker" width="49%" />
  </picture>
</p>
<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/transcripcion-dark-en.webp" />
    <img src="docs/media/features/transcripcion-light-en.webp" alt="Transcript in full sentences: panel open with its button highlighted" width="49%" />
  </picture>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/media/features/velocidad-dark-en.webp" />
    <img src="docs/media/features/velocidad-light-en.webp" alt="Speed from 0.1× to 16×: speed menu open with its button highlighted" width="49%" />
  </picture>
</p>

## More features

- **Your collection**: from the extension icon, all your notes organized by folder and video, with search and Markdown export.
- **Obsidian sync** (optional): each video is saved as a note in your vault. [How to connect it](#connect-to-obsidian).
- **Rewind on pause**: when you pause, it goes back a few seconds so you can pick up the context.
- **In English and Spanish**, with light and dark themes.

## Privacy

No servers of our own and no analytics. Your notes are stored in your browser, and the extension only connects to YouTube and, if you enable Obsidian, to your own computer.

## Connect to Obsidian

1. In Obsidian, install and enable the [Local REST API](https://github.com/coddingtonbear/obsidian-local-rest-api) plugin and copy its key.
2. In the FrameNotes settings, open **Obsidian** and paste the key.
3. Click **Test connection** with Obsidian open.

If Obsidian is closed, your notes wait and sync as soon as it is available again. If you edit a note in Obsidian, FrameNotes never overwrites it without asking you.

## Install from source

1. Clone or download this repository.
2. Open `chrome://extensions`, turn on **Developer mode** and click **Load unpacked** with the project folder.

## Contribute

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers the design decisions and technical details. It is written in Spanish, like the code comments.

## License

[MIT](LICENSE).
