# Sonora

**Tu música, tu espacio. Sin anuncios.**

Sonora is a lightweight, responsive music-player web app inspired by familiar streaming-service layouts, with its own visual identity.

## Run locally

No build step or dependencies are required. Open `index.html` in a modern browser, or serve this folder with any static web server.

## Current features

- Responsive desktop and mobile layout.
- Import audio files from your device.
- HTML audio playback with play/pause, previous/next, seek and volume.
- Shuffle and repeat controls.
- Local in-memory library for the current session.
- Create playlist names (visual prototype).
- Custom SVG favicon.

## Important notes

- Sonora currently plays audio files selected by the user. It does not provide a licensed streaming catalogue.
- Imported files are held in the browser session and are not uploaded to a server.
- Playlist persistence, user accounts, cloud sync, metadata providers and licensed music sources are future work.
- Only import or play audio that you have permission to use.

## Structure

- `index.html` — app structure
- `styles.css` — responsive visual design
- `app.js` — local library and player interactions
- `assets/favicon.svg` — Sonora icon
