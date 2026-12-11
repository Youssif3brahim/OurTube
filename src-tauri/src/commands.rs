use std::sync::Arc;
use tauri::{AppHandle, State};
use url::Url;

use crate::db::Database;
use crate::filename::{playlist_output_path, render_template};
use crate::models::{
    AppSettings, DownloadOptions, DownloadTaskSpec, LibraryEntry, MediaItem, QueueAction,
    QueueItem, QueueStatus, ResolveResponse, ResolvedCollection, SidecarStatus, SpotifyCollection,
    SpotifyTrackMatch, TranscriptRecord,
};
use crate::providers::ProviderRegistry;
use crate::queue::QueueManager;
use crate::{sidecar, transcript};

pub struct AppState {
    pub db: Arc<Database>,
    pub queue: QueueManager,
    pub registry: ProviderRegistry,
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, String> {
    Ok(state.db.load_settings())
}

#[tauri::command]
pub async fn save_settings(
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<(), String> {
    state.db.save_settings(&settings).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn resolve_url(
    state: State<'_, AppState>,
    url: String,
) -> Result<ResolveResponse, String> {
    let parsed = Url::parse(&url).map_err(|e| format!("Invalid URL: {e}"))?;
    let provider = state.registry.select(&parsed);
    provider.resolve(&parsed).await
}

#[tauri::command]
pub async fn enqueue_items(
    app: AppHandle,
    state: State<'_, AppState>,
    collection: ResolvedCollection,
    items: Vec<MediaItem>,
    options: DownloadOptions,
) -> Result<Vec<QueueItem>, String> {
    let settings = state.db.load_settings();
    let base_dir = std::path::PathBuf::from(&settings.download_folder);
    let ext = if options.mode == "audio" {
        options.audio_format.split('_').next().unwrap_or("mp3")
    } else {
        &options.video_container
    };

    let batch: Vec<(QueueItem, DownloadTaskSpec)> = items
        .into_iter()
        .map(|item| {
            let chosen_q = item.selected_quality.clone();
            let file_name = render_template(
                &options.naming_template,
                item.artist.as_deref(),
                &item.title,
                Some(item.index),
                Some(&collection.channel_or_author),
                ext,
            );
            let out_path = playlist_output_path(
                &base_dir,
                if collection.is_playlist {
                    Some(&collection.title)
                } else {
                    None
                },
                Some(item.index),
                &file_name,
            );
            let target_dir = out_path
                .parent()
                .unwrap_or(&base_dir)
                .to_string_lossy()
                .into_owned();
            let out_template = out_path.with_extension("%(ext)s").to_string_lossy().into_owned();

            let qi = QueueItem {
                id: uuid::Uuid::new_v4().to_string(),
                title: item.title,
                subtitle: format!(
                    "{} · {}",
                    chosen_q.as_deref().unwrap_or(&options.quality),
                    collection.channel_or_author
                ),
                provider: collection.provider.clone(),
                media_kind: options.mode.clone(),
                format_label: ext.to_uppercase(),
                status: QueueStatus::Queued,
                progress: 0.0,
                speed_mbps: 0.0,
                eta_label: "--:--".into(),
                size_label: format!("{:.1} MB", item.estimated_size_mb),
                error_message: None,
                requires_cookies: None,
                retry_count: 0,
                max_retries: 3,
                output_path: Some(out_path.to_string_lossy().into_owned()),
                source_url: item.url,
                transcript_id: None,
            };

            let spec = DownloadTaskSpec {
                options: options.clone(),
                playlist_name: if collection.is_playlist {
                    Some(collection.title.clone())
                } else {
                    None
                },
                target_dir,
                output_template: out_template,
                selected_quality: chosen_q,
                spotify_artist: None,
                spotify_album: None,
                spotify_title: None,
            };

            (qi, spec)
        })
        .collect();

    Ok(state.queue.enqueue_batch(&app, batch).await)
}

#[tauri::command]
pub async fn enqueue_spotify(
    app: AppHandle,
    state: State<'_, AppState>,
    spotify: SpotifyCollection,
    tracks: Vec<SpotifyTrackMatch>,
    audio_format: String,
) -> Result<Vec<QueueItem>, String> {
    let settings = state.db.load_settings();
    let base_dir = std::path::PathBuf::from(&settings.download_folder);
    let ext = settings
        .audio_format
        .split('_')
        .next()
        .unwrap_or("mp3")
        .to_string();

    let batch: Vec<(QueueItem, DownloadTaskSpec)> = tracks
        .into_iter()
        .filter(|t| t.included)
        .enumerate()
        .map(|(idx, track)| {
            let file_name = render_template(
                &settings.naming_template,
                Some(&track.artist),
                &track.title,
                Some((idx + 1) as u32),
                Some(&track.artist),
                &ext,
            );
            let out_path = playlist_output_path(
                &base_dir,
                Some(&spotify.playlist_title),
                Some((idx + 1) as u32),
                &file_name,
            );
            let target_dir = out_path
                .parent()
                .unwrap_or(&base_dir)
                .to_string_lossy()
                .into_owned();
            let out_template = out_path.with_extension("%(ext)s").to_string_lossy().into_owned();

            let qi = QueueItem {
                id: uuid::Uuid::new_v4().to_string(),
                title: format!("{} - {}", track.title, track.artist),
                subtitle: format!("{audio_format} · Spotify → YouTube Music"),
                provider: crate::models::ProviderKind::Spotify,
                media_kind: "audio".into(),
                format_label: audio_format.clone(),
                status: QueueStatus::Queued,
                progress: 0.0,
                speed_mbps: 0.0,
                eta_label: "--:--".into(),
                size_label: "9.2 MB".into(),
                error_message: None,
                requires_cookies: None,
                retry_count: 0,
                max_retries: 3,
                output_path: Some(out_path.to_string_lossy().into_owned()),
                source_url: track.selected_candidate.youtube_url,
                transcript_id: None,
            };

            let spec = DownloadTaskSpec {
                options: DownloadOptions {
                    preset: settings.default_preset.clone(),
                    mode: "audio".into(),
                    quality: "best".into(),
                    video_container: settings.video_container.clone(),
                    audio_format: settings.audio_format.clone(),
                    subtitle_mode: "none".into(),
                    include_transcript: false,
                    naming_template: settings.naming_template.clone(),
                    cookies_browser: settings.cookies_browser.clone(),
                },
                playlist_name: Some(spotify.playlist_title.clone()),
                target_dir,
                output_template: out_template,
                selected_quality: None,
                spotify_artist: Some(track.artist),
                spotify_album: Some(track.album),
                spotify_title: Some(track.title),
            };

            (qi, spec)
        })
        .collect();

    Ok(state.queue.enqueue_batch(&app, batch).await)
}

#[tauri::command]
pub async fn get_queue(state: State<'_, AppState>) -> Result<Vec<QueueItem>, String> {
    Ok(state.queue.list().await)
}

#[tauri::command]
pub async fn queue_action(
    app: AppHandle,
    state: State<'_, AppState>,
    action: QueueAction,
    id: Option<String>,
) -> Result<Vec<QueueItem>, String> {
    state.queue.apply_action(&app, action, id).await;
    Ok(state.queue.list().await)
}

#[tauri::command]
pub async fn get_library(state: State<'_, AppState>) -> Result<Vec<LibraryEntry>, String> {
    Ok(state.db.list_library_entries())
}

#[tauri::command]
pub async fn remove_library_entry(state: State<'_, AppState>, id: String) -> Result<(), String> {
    state
        .db
        .delete_library_entry(&id)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_transcripts(state: State<'_, AppState>) -> Result<Vec<TranscriptRecord>, String> {
    Ok(state.db.list_transcripts())
}

#[tauri::command]
pub async fn fetch_transcript(
    state: State<'_, AppState>,
    url: String,
    title: String,
) -> Result<TranscriptRecord, String> {
    let settings = state.db.load_settings();
    let rec = transcript::fetch_subtitles_chain(&url, &title, &settings).await?;
    let _ = state.db.save_transcript(&rec);
    Ok(rec)
}

#[tauri::command]
pub async fn check_sidecars(state: State<'_, AppState>) -> Result<SidecarStatus, String> {
    let settings = state.db.load_settings();
    Ok(sidecar::inspect_sidecars(&settings.whisper_model).await)
}

#[tauri::command]
pub async fn update_ytdlp() -> Result<String, String> {
    sidecar::update_ytdlp().await
}

#[tauri::command]
pub async fn redownload_ytdlp() -> Result<String, String> {
    sidecar::download_ytdlp(true).await
}

#[tauri::command]
pub async fn run_whisper(
    state: State<'_, AppState>,
    title: String,
    url: String,
    model: String,
    language: String,
) -> Result<TranscriptRecord, String> {
    let record = transcript::run_local_whisper(&url, &title, &model, &language).await?;
    let _ = state.db.save_transcript(&record);
    Ok(record)
}
