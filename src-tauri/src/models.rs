use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProviderKind {
    Youtube,
    Spotify,
    Generic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaItem {
    pub id: String,
    pub index: u32,
    pub title: String,
    pub artist: Option<String>,
    pub duration_sec: u64,
    pub duration_label: String,
    pub available_qualities: Vec<String>,
    pub selected_quality: Option<String>,
    pub estimated_size_mb: f64,
    pub available: bool,
    pub unavailable_reason: Option<String>,
    pub url: String,
    pub media_kind: String,
    pub has_captions: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedCollection {
    pub id: String,
    pub provider: ProviderKind,
    pub is_playlist: bool,
    pub title: String,
    pub channel_or_author: String,
    pub total_count: usize,
    pub total_duration_label: String,
    pub url: String,
    pub items: Vec<MediaItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyCandidate {
    pub id: String,
    pub title: String,
    pub channel: String,
    pub duration_label: String,
    pub duration_diff_sec: i64,
    pub confidence: u8,
    pub source_tag: String,
    pub youtube_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyTrackMatch {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub year: u32,
    pub spotify_duration_label: String,
    pub selected_candidate: SpotifyCandidate,
    pub alternatives: Vec<SpotifyCandidate>,
    pub included: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SpotifyCollection {
    pub id: String,
    pub playlist_title: String,
    pub total_tracks: usize,
    pub confirmed_count: usize,
    pub needs_review_count: usize,
    pub url: String,
    pub tracks: Vec<SpotifyTrackMatch>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ResolveResponse {
    Collection { collection: ResolvedCollection },
    Spotify { spotify: SpotifyCollection },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum QueueStatus {
    Downloading,
    Queued,
    Paused,
    Completed,
    Failed,
    Cancelled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum QueueAction {
    Pause,
    Resume,
    Cancel,
    Retry,
    PauseAll,
    ResumeAll,
    ClearCompleted,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadOptions {
    pub preset: String,
    pub mode: String,
    pub quality: String,
    pub video_container: String,
    pub audio_format: String,
    pub subtitle_mode: String,
    pub include_transcript: bool,
    pub naming_template: String,
    pub cookies_browser: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadTaskSpec {
    pub options: DownloadOptions,
    pub playlist_name: Option<String>,
    pub target_dir: String,
    pub output_template: String,
    pub selected_quality: Option<String>,
    pub spotify_artist: Option<String>,
    pub spotify_album: Option<String>,
    pub spotify_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub provider: ProviderKind,
    pub media_kind: String,
    pub format_label: String,
    pub status: QueueStatus,
    pub progress: f64,
    pub speed_mbps: f64,
    pub eta_label: String,
    pub size_label: String,
    pub error_message: Option<String>,
    pub requires_cookies: Option<bool>,
    pub retry_count: u32,
    pub max_retries: u32,
    pub output_path: Option<String>,
    pub source_url: String,
    pub transcript_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryEntry {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub provider: ProviderKind,
    pub media_kind: String,
    pub format_label: String,
    pub size_label: String,
    pub completed_at: String,
    pub file_path: String,
    pub folder_path: String,
    pub source_url: String,
    pub playlist_name: Option<String>,
    pub transcript_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptSegment {
    pub start_sec: u64,
    pub end_sec: u64,
    pub text: String,
    pub chapter_title: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptRecord {
    pub id: String,
    pub title: String,
    pub channel: String,
    pub url: String,
    pub duration_label: String,
    pub language_label: String,
    pub source: String,
    pub model_label: String,
    pub segments: Vec<TranscriptSegment>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub language: String,
    pub theme: String,
    pub default_preset: String,
    pub video_container: String,
    pub audio_format: String,
    pub naming_template: String,
    pub download_folder: String,
    pub cookies_browser: String,
    pub whisper_model: String,
    pub whisper_language: String,
    pub skip_arabic_auto_captions: bool,
    pub ytdlp_auto_update: bool,
    pub ytdlp_version: String,
    pub max_parallel_downloads: usize,
    pub clipboard_watcher: bool,
    pub onboarding_completed: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        let default_dir = dirs::download_dir()
            .unwrap_or_else(|| std::path::PathBuf::from("."))
            .join("OurTube");
        Self {
            language: "ar".into(),
            theme: "dark".into(),
            default_preset: "best".into(),
            video_container: "mp4".into(),
            audio_format: "mp3_320".into(),
            naming_template: "{artist} - {title}".into(),
            download_folder: default_dir.to_string_lossy().into_owned(),
            cookies_browser: "chrome".into(),
            whisper_model: "large-v3-turbo".into(),
            whisper_language: "auto".into(),
            skip_arabic_auto_captions: false,
            ytdlp_auto_update: true,
            ytdlp_version: "2026.12.01".into(),
            max_parallel_downloads: 3,
            clipboard_watcher: true,
            onboarding_completed: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SidecarStatus {
    pub ytdlp_ready: bool,
    pub ytdlp_version: String,
    pub ffmpeg_ready: bool,
    pub ffmpeg_version: String,
    pub whisper_model_ready: bool,
}
