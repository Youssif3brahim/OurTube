pub mod commands;
pub mod db;
pub mod filename;
pub mod models;
pub mod providers;
pub mod queue;
pub mod sidecar;
pub mod transcript;

use std::sync::Arc;
use std::time::Duration;
use tauri::{Emitter, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;

use crate::commands::AppState;
use crate::db::Database;
use crate::providers::ProviderRegistry;
use crate::queue::QueueManager;

fn is_supported_media_url(text: &str) -> bool {
    let t = text.trim();
    if !(t.starts_with("https://") || t.starts_with("http://")) {
        return false;
    }
    t.contains("youtube.com") || t.contains("youtu.be") || t.contains("open.spotify.com")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let app_data = app
                .path()
                .app_local_data_dir()
                .unwrap_or_else(|_| std::path::PathBuf::from("."));
            let db_path = app_data.join("ourtube.db");
            let db = Arc::new(Database::open(&db_path).expect("failed to open sqlite db"));
            let settings = db.load_settings();
            let queue = QueueManager::new(db.clone(), settings.max_parallel_downloads);

            app.manage(AppState {
                db: db.clone(),
                queue: queue.clone(),
                registry: ProviderRegistry::new(),
            });

            // Resume any queued downloads persisted from previous session
            let startup_handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                queue.resume_pending_on_startup(&startup_handle).await;
            });

            // Background clipboard watcher for YouTube & Spotify links
            let clip_handle = app.handle().clone();
            let clip_db = db.clone();
            tauri::async_runtime::spawn(async move {
                let mut last_seen = String::new();
                loop {
                    tokio::time::sleep(Duration::from_secs(2)).await;
                    let cfg = clip_db.load_settings();
                    if !cfg.clipboard_watcher {
                        continue;
                    }
                    if let Ok(text) = clip_handle.clipboard().read_text() {
                        let trimmed = text.trim().to_string();
                        if trimmed != last_seen && is_supported_media_url(&trimmed) {
                            last_seen = trimmed.clone();
                            let _ = clip_handle.emit("clipboard:link", trimmed);
                        }
                    }
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::resolve_url,
            commands::enqueue_items,
            commands::enqueue_spotify,
            commands::get_queue,
            commands::queue_action,
            commands::get_library,
            commands::remove_library_entry,
            commands::get_transcripts,
            commands::fetch_transcript,
            commands::check_sidecars,
            commands::update_ytdlp,
            commands::redownload_ytdlp,
            commands::run_whisper,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OurTube");
}
