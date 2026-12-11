# OurTube — Product & Technical Specification

> Desktop app for downloading videos, audio, playlists and transcripts from YouTube and other platforms.
> Status: design phase. Reference design: https://claude.ai/artifact/BpmU5XpinzxY1jeSygVHtt

---

## 1. Vision & Scope

**Goal:** A clean, fast desktop downloader where the user pastes any link and gets video, audio, a full playlist, or an AI-ready transcript.

**Nature of the project:** Personal / portfolio / learning project. Open source (MIT). Priority is engineering quality and design, not mass distribution.

**Legal stance**
- Distributed via GitHub Releases only (no app stores).
- First-run notice: the user is responsible for respecting copyright and platform terms.
- DRM-protected platforms (Netflix, Shahid, Disney+, etc.) are explicitly out of scope.
- Spotify audio is **never** downloaded from Spotify (see section 5).

---

## 2. Decisions Log

| # | Topic | Decision |
|---|-------|----------|
| 1 | Audience | Personal / portfolio project |
| 2 | Engine | Wrapper around **yt-dlp + ffmpeg** run as sidecars, with in-app yt-dlp auto-updater |
| 3 | Spotify | Import playlist metadata, match each track on YouTube Music, review screen before download |
| 4 | Platforms (MVP) | YouTube, Spotify, Generic (any URL yt-dlp supports) via a Provider architecture |
| 5 | UX | Simple home screen (paste link + presets), advanced options hidden |
| 6 | Features (MVP) | See section 6 |
| 7 | Transcripts | Fallback chain ending in local Whisper (Arabic + English) |
| 8 | Stack | **Tauri 2 + React + TypeScript + Rust** |
| 9 | Platforms | Windows 10/11 first; CI builds for Linux/macOS |
| 10 | Look | Dark-first, teal accent, IBM Plex Sans Arabic, RTL-ready, no red |

---

## 3. Architecture

```
React + TS (UI)  <-- Tauri Commands / Events -->  Rust core
                                                   |- Provider registry
                                                   |- Queue manager (Tokio)
                                                   |- Process supervisor (sidecars)
                                                   |- SQLite (rusqlite / sqlx)
                                                   '- Transcript pipeline
Sidecars: yt-dlp (downloaded to AppData, self-updating), ffmpeg (bundled, LGPL build), whisper.cpp (bundled, CPU default, Vulkan optional)
```

### 3.1 Provider architecture
Each platform is a Rust trait implementation:

```rust
trait Provider {
    fn can_handle(&self, url: &Url) -> bool;
    async fn resolve(&self, url: &Url) -> Result<Vec<Item>>;   // video, track or playlist entries
    async fn download(&self, item: &Item, opts: &Options) -> Result<Output>;
}
```

MVP providers: `YouTube`, `Spotify`, `Generic`. The URL type is auto-detected, so the user never picks a platform. Adding Apple Music, SoundCloud or Anghami later means adding one file.

### 3.2 Queue manager (core learning piece)
- Parallel downloads, configurable limit (default 3).
- Pause / Resume / Cancel per item and for the whole queue.
- Persisted in SQLite, so it resumes after app close or connection loss.
- Automatic retry (3 attempts, exponential backoff) and clear per-item error states.
- Progress parsed from yt-dlp JSON output and pushed to the UI via Tauri Events.

### 3.3 Sidecar handling
- **yt-dlp:** downloaded on first run into AppData and updated from there (it cannot be modified inside the install directory). Includes "Re-download yt-dlp" for antivirus false positives.
- **ffmpeg:** merges separate video/audio streams, converts audio, embeds covers.
- **whisper.cpp:** local speech-to-text. Models are downloaded on demand, not shipped.
- Each sidecar needs a per-target-triple binary in the Tauri config.

### 3.4 Windows specifics
- WebView2 install mode configured in the installer.
- Sanitise forbidden filename characters (`\ / : * ? " < > |`) and support Arabic names and long paths.
- Updater for the app itself via Tauri Updater.

---

## 4. Download Experience

**Video:** Best / 2160p / 1440p / 1080p / 720p / 480p / 360p. Containers: MP4, MKV, WebM. Only qualities actually available for the video are shown.

**Audio:** MP3 (128/192/256/320), M4A/AAC, Opus, FLAC (with a note that conversion does not improve source quality).

**Presets:** Best quality, Mobile 720p, Audio MP3 320, Audio FLAC, Transcript only. An "Advanced" panel exposes everything.

**Playlists:** paste one link, then choose items with checkboxes (select all / none), thumbnails, durations and estimated size. One quality for all, with per-item override. Deleted, private or geo-blocked items are skipped and listed in a final report. Files are numbered (`01 - Title.mp4`) inside a folder named after the playlist.

---

## 5. Spotify Strategy

Spotify audio is DRM-protected and is not downloaded from Spotify. The flow:

1. Read playlist / album / track metadata from the Spotify link.
2. For each track, search YouTube Music matching **title + artist + duration (±3 s)**, preferring "Topic" / "Official Audio" results.
3. Show a **Match Review** screen with a confidence score per track and a "Swap" action for weak matches.
4. Download from YouTube; write tags and cover art using **Spotify metadata** (album, year, cover).

Limitation (communicated in-app): audio quality is YouTube's, not Spotify's original.

---

## 6. MVP Feature List

- Link auto-detection and Provider system
- Video and audio downloads with quality/format selection
- Full playlist download from a single link
- Spotify import with match review
- Queue with pause/resume/retry, persistent across restarts
- **Clipboard watcher** (offers to download copied links)
- Automatic metadata and cover art (ID3 tags)
- Subtitle download (language choice, embed or SRT)
- File naming templates (`{artist} - {title}`)
- **Cookies from browser** (age-restricted / account-only content)
- Transcript feature (section 7)
- Dark / light theme, Arabic + English UI, RTL support
- Library (history with search and open file/folder)

---

## 7. Transcript Feature

Purpose: get a clean text of a video to send to an AI for summarising.

**Fallback chain**
1. **Manual subtitles** from the uploader (most accurate).
2. **Auto-generated captions** from YouTube. These contain rolling duplicate lines, so a **cleaner** removes repetition and merges lines into paragraphs. For Arabic, the user can skip auto captions if quality is poor.
3. **Local Whisper** (whisper.cpp) when no captions exist. The app asks first and shows an estimated time: "No captions found. Transcription will take about 12 min with the Small model. Continue?"

**Models:** default `large-v3-turbo` (quantized, roughly 600–800 MB) for Arabic + English; `small` as a fallback for weak machines. Language is auto-detected with a manual override (mixed Arabic/English speech can confuse detection).

**Outputs:** TXT, TXT with timestamps, SRT/VTT, Markdown, JSON.

**AI helpers**
- "Copy for AI" button: transcript with a header (title, channel, URL, duration) and an optional ready prompt.
- Uses video chapters as section headings when available.
- Chunking for long videos to fit token limits.
- **Transcript-only mode**: fetch text without downloading the video.

---

## 8. Screens (reference design)

| Screen | Purpose |
|--------|---------|
| Onboarding *(not drawn)* | Download yt-dlp, responsibility notice, choose folder and language |
| **Home** | Paste link, presets, clipboard banner, recent downloads |
| **Playlist / Link Preview** | Item selection, quality, transcript option, skipped items |
| **Spotify Match Review** | Track-to-YouTube matches with confidence and swap |
| **Queue** | Progress, speed, pause/cancel, retry on failure |
| Library *(not drawn)* | History, search, open file/folder |
| **Transcript** | View text, export formats, Copy for AI |
| **Settings** | Defaults, naming template, folder, cookies, Whisper model, yt-dlp updates, language/theme |

**Visual identity**
- Dark-first with light mode; subtle Mica effect on the sidebar (Windows 11).
- Single accent: teal `#2DD4BF`. Background `#0F1316`, panels `#161C20`, borders `#243038`, muted text `#93A4AD`.
- Font: IBM Plex Sans Arabic. Full RTL layout.
- No red, to keep a distinct identity from YouTube.

---

## 9. Roadmap

**V2:** clip/trim before download, SponsorBlock, channel/playlist subscriptions (auto-download new items), scheduler and speed limiter, cloud Whisper option (user's own API key), Apple Music / SoundCloud / Anghami providers.

**Ideas:** smart dedupe (skip what is already downloaded), built-in file converter, CLI sharing the same core, GPU (Vulkan) Whisper toggle.

---

## 10. Distribution & Quality

- License: **MIT**. Third-party licenses (ffmpeg, yt-dlp, whisper.cpp) listed on an About page.
- Releases through GitHub Releases with `.msi`/`.exe` installer.
- GitHub Actions builds Windows + Linux (+ unsigned macOS) on each release.
- Write cross-platform code from day one (no hardcoded paths).

---

## 11. Open Questions

- Final accent colour confirmation (teal assumed).
- Library and Onboarding screen designs.
- Whether to bundle ffmpeg or download it on first run, like yt-dlp.
- Spotify access method: official API (needs app credentials) vs public embed parsing.
