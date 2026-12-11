# OurTube

Clean, fast desktop downloader for videos, audio, playlists, and AI-ready transcripts from YouTube, Spotify (matched via YouTube Music), and any `yt-dlp`-supported platform.

## Architecture

- **Frontend:** React 19 + TypeScript + Vite (`src/`), RTL-first Arabic & English UI, dark-first with light/system themes, teal `#2DD4BF` accent, IBM Plex Sans Arabic typography, zero red UI tokens.
- **Desktop Core:** Tauri 2 + Rust (`src-tauri/`):
  - `providers/` — Trait-based `ProviderRegistry` (`youtube`, `spotify`, `generic`)
  - `queue.rs` — Tokio concurrent queue manager with configurable parallelism, pause/resume/cancel, and exponential backoff retry
  - `db.rs` — SQLite persistence (`rusqlite` bundled)
  - `sidecar.rs` — `yt-dlp` AppData self-updater & recovery, `ffmpeg` muxing/tagging, and on-demand `whisper.cpp` models
  - `transcript.rs` — Manual subtitles → cleaned auto-captions → local `whisper.cpp` fallback chain, multi-format exporters (`TXT`, `Timestamps`, `SRT`, `Markdown`, `JSON`), and token chunking
  - `filename.rs` — Cross-platform & Windows-safe filename sanitizer supporting Arabic UTF-8

## Development

### Web / UI Preview

```powershell
npm install
npm run dev
```

### Production Build (Frontend)

```powershell
npx tsc --noEmit
npm run build
```

### Desktop App (Tauri 2)

Requires Rust (`rustup`), MSVC Build Tools (Windows), and WebView2:

```powershell
npm run tauri dev
npm run tauri build
```

## License & Legal

Licensed under the [MIT License](LICENSE). Users are solely responsible for respecting copyright and platform terms of service. DRM-protected services (Netflix, Shahid, Disney+) are explicitly out of scope; Spotify links are matched on YouTube Music using Spotify metadata only.

Third-party tools: `yt-dlp` (The Unlicense), `FFmpeg` (LGPL v2.1+), `whisper.cpp` (MIT).
