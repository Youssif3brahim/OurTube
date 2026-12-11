use std::collections::HashMap;
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use regex::Regex;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{oneshot, Mutex, Semaphore};

use crate::db::Database;
use crate::models::{
    DownloadTaskSpec, LibraryEntry, QueueAction, QueueItem, QueueStatus,
};
use crate::providers::youtube::build_download_args;
use crate::sidecar::{apply_no_window, ensure_ytdlp};

#[derive(Clone)]
pub struct QueueManager {
    db: Arc<Database>,
    items: Arc<Mutex<Vec<QueueItem>>>,
    specs: Arc<Mutex<HashMap<String, DownloadTaskSpec>>>,
    abort_handles: Arc<Mutex<HashMap<String, oneshot::Sender<()>>>>,
    semaphore: Arc<Semaphore>,
}

impl QueueManager {
    pub fn new(db: Arc<Database>, max_parallel: usize) -> Self {
        let loaded = db.load_queue_items();
        let mut items = Vec::with_capacity(loaded.len());
        let mut specs = HashMap::new();
        for (item, spec) in loaded {
            if let Some(s) = spec {
                specs.insert(item.id.clone(), s);
            }
            items.push(item);
        }

        Self {
            db,
            items: Arc::new(Mutex::new(items)),
            specs: Arc::new(Mutex::new(specs)),
            abort_handles: Arc::new(Mutex::new(HashMap::new())),
            semaphore: Arc::new(Semaphore::new(max_parallel.max(1))),
        }
    }

    pub async fn enqueue_batch(
        &self,
        app: &AppHandle,
        batch: Vec<(QueueItem, DownloadTaskSpec)>,
    ) -> Vec<QueueItem> {
        let mut added = Vec::with_capacity(batch.len());
        {
            let mut items_guard = self.items.lock().await;
            let mut specs_guard = self.specs.lock().await;
            for (item, spec) in batch {
                let _ = self.db.upsert_queue_item(&item, Some(&spec));
                specs_guard.insert(item.id.clone(), spec);
                items_guard.insert(0, item.clone());
                added.push(item);
            }
        }

        self.emit_snapshot(app).await;

        for item in &added {
            self.spawn_worker(app.clone(), item.id.clone());
        }
        added
    }

    pub async fn list(&self) -> Vec<QueueItem> {
        self.items.lock().await.clone()
    }

    pub async fn resume_pending_on_startup(&self, app: &AppHandle) {
        let pending_ids: Vec<String> = {
            let guard = self.items.lock().await;
            guard
                .iter()
                .filter(|q| q.status == QueueStatus::Queued)
                .map(|q| q.id.clone())
                .collect()
        };
        for id in pending_ids {
            self.spawn_worker(app.clone(), id);
        }
    }

    pub async fn apply_action(&self, app: &AppHandle, action: QueueAction, id: Option<String>) {
        match action {
            QueueAction::Pause => {
                if let Some(target_id) = id {
                    self.abort_active(&target_id).await;
                    self.set_item_state(&target_id, QueueStatus::Paused, None)
                        .await;
                }
            }
            QueueAction::Resume => {
                if let Some(target_id) = id {
                    self.set_item_state(&target_id, QueueStatus::Queued, None)
                        .await;
                    self.spawn_worker(app.clone(), target_id);
                }
            }
            QueueAction::Cancel => {
                if let Some(target_id) = id {
                    self.abort_active(&target_id).await;
                    self.set_item_state(&target_id, QueueStatus::Cancelled, None)
                        .await;
                }
            }
            QueueAction::Retry => {
                if let Some(target_id) = id {
                    {
                        let mut guard = self.items.lock().await;
                        if let Some(found) = guard.iter_mut().find(|q| q.id == target_id) {
                            found.status = QueueStatus::Queued;
                            found.progress = 0.0;
                            found.error_message = None;
                            found.requires_cookies = None;
                            found.retry_count = 0;
                            let _ = self.db.upsert_queue_item(found, None);
                        }
                    }
                    self.spawn_worker(app.clone(), target_id);
                }
            }
            QueueAction::PauseAll => {
                let ids: Vec<String> = {
                    let guard = self.items.lock().await;
                    guard
                        .iter()
                        .filter(|q| {
                            q.status == QueueStatus::Downloading || q.status == QueueStatus::Queued
                        })
                        .map(|q| q.id.clone())
                        .collect()
                };
                for target_id in ids {
                    self.abort_active(&target_id).await;
                    self.set_item_state(&target_id, QueueStatus::Paused, None)
                        .await;
                }
            }
            QueueAction::ResumeAll => {
                let ids: Vec<String> = {
                    let guard = self.items.lock().await;
                    guard
                        .iter()
                        .filter(|q| q.status == QueueStatus::Paused)
                        .map(|q| q.id.clone())
                        .collect()
                };
                for target_id in ids {
                    self.set_item_state(&target_id, QueueStatus::Queued, None)
                        .await;
                    self.spawn_worker(app.clone(), target_id);
                }
            }
            QueueAction::ClearCompleted => {
                {
                    let mut guard = self.items.lock().await;
                    guard.retain(|q| q.status != QueueStatus::Completed);
                }
                let _ = self.db.clear_completed_queue();
            }
        }
        self.emit_snapshot(app).await;
    }

    async fn abort_active(&self, id: &str) {
        let mut handles = self.abort_handles.lock().await;
        if let Some(tx) = handles.remove(id) {
            let _ = tx.send(());
        }
    }

    async fn set_item_state(&self, id: &str, status: QueueStatus, err: Option<String>) {
        let mut guard = self.items.lock().await;
        if let Some(found) = guard.iter_mut().find(|q| q.id == id) {
            found.status = status;
            found.speed_mbps = 0.0;
            if let Some(e) = err {
                found.error_message = Some(e);
            }
            let _ = self.db.upsert_queue_item(found, None);
        }
    }

    async fn emit_snapshot(&self, app: &AppHandle) {
        let snapshot = self.items.lock().await.clone();
        let _ = app.emit("queue:updated", &snapshot);
    }

    fn spawn_worker(&self, app: AppHandle, id: String) {
        let manager = self.clone();
        tokio::spawn(async move {
            let _permit = manager.semaphore.acquire().await;

            let (item_opt, spec_opt) = {
                let guard = manager.items.lock().await;
                let specs = manager.specs.lock().await;
                (
                    guard.iter().find(|q| q.id == id).cloned(),
                    specs.get(&id).cloned(),
                )
            };

            let (mut item, spec) = match (item_opt, spec_opt) {
                (Some(i), Some(s)) => (i, s),
                _ => return,
            };

            let mut attempt = 0u32;
            while attempt < item.max_retries {
                // Check if user paused or cancelled before starting
                {
                    let guard = manager.items.lock().await;
                    if let Some(cur) = guard.iter().find(|q| q.id == id) {
                        if cur.status != QueueStatus::Queued && cur.status != QueueStatus::Downloading
                        {
                            return;
                        }
                    } else {
                        return;
                    }
                }

                if attempt > 0 {
                    let backoff = Duration::from_secs(2u64.pow(attempt));
                    tokio::time::sleep(backoff).await;
                }

                let _ = tokio::fs::create_dir_all(&spec.target_dir).await;
                manager
                    .set_item_state(&id, QueueStatus::Downloading, None)
                    .await;
                manager.emit_snapshot(&app).await;

                let (tx, rx) = oneshot::channel::<()>();
                {
                    let mut handles = manager.abort_handles.lock().await;
                    handles.insert(id.clone(), tx);
                }

                let result = manager.run_ytdlp_download(&app, &id, &item, &spec, rx).await;

                {
                    let mut handles = manager.abort_handles.lock().await;
                    handles.remove(&id);
                }

                match result {
                    Ok(()) => {
                        let completed_at = chrono::Local::now().format("%Y-%m-%d %H:%M").to_string();
                        let out_path = item
                            .output_path
                            .clone()
                            .unwrap_or_else(|| spec.output_template.clone());

                        {
                            let mut guard = manager.items.lock().await;
                            if let Some(cur) = guard.iter_mut().find(|q| q.id == id) {
                                cur.status = QueueStatus::Completed;
                                cur.progress = 100.0;
                                cur.speed_mbps = 0.0;
                                cur.eta_label = "00:00".into();
                                let _ = manager.db.upsert_queue_item(cur, None);
                                item = cur.clone();
                            }
                        }

                        let lib_entry = LibraryEntry {
                            id: format!("lib-{}", item.id),
                            title: item.title.clone(),
                            subtitle: format!("{} · {}", item.format_label, item.size_label_or_default()),
                            provider: item.provider.clone(),
                            media_kind: item.media_kind.clone(),
                            format_label: item.format_label.clone(),
                            size_label: item.size_label.clone(),
                            completed_at,
                            file_path: out_path,
                            folder_path: spec.target_dir.clone(),
                            source_url: item.source_url.clone(),
                            playlist_name: spec.playlist_name.clone(),
                            transcript_id: item.transcript_id.clone(),
                        };
                        let _ = manager.db.insert_library_entry(&lib_entry);
                        let library = manager.db.list_library_entries();
                        let _ = app.emit("library:updated", &library);
                        manager.emit_snapshot(&app).await;
                        return;
                    }
                    Err(DownloadErr::Aborted) => {
                        manager.emit_snapshot(&app).await;
                        return;
                    }
                    Err(DownloadErr::Process { message, auth_needed }) => {
                        attempt += 1;
                        let mut guard = manager.items.lock().await;
                        if let Some(cur) = guard.iter_mut().find(|q| q.id == id) {
                            cur.retry_count = attempt;
                            cur.requires_cookies = if auth_needed { Some(true) } else { None };
                            if attempt >= cur.max_retries {
                                cur.status = QueueStatus::Failed;
                                cur.error_message = Some(message);
                                cur.speed_mbps = 0.0;
                            }
                            let _ = manager.db.upsert_queue_item(cur, None);
                        }
                        manager.emit_snapshot(&app).await;
                    }
                }
            }
        });
    }

    async fn run_ytdlp_download(
        &self,
        app: &AppHandle,
        id: &str,
        item: &QueueItem,
        spec: &DownloadTaskSpec,
        mut abort_rx: oneshot::Receiver<()>,
    ) -> Result<(), DownloadErr> {
        let cmd_str = ensure_ytdlp().await.map_err(|e| DownloadErr::Process {
            message: e,
            auth_needed: false,
        })?;

        let args = build_download_args(
            &item.source_url,
            &spec.options,
            spec.selected_quality.as_deref(),
            &spec.output_template,
        );

        let mut cmd = Command::new(&cmd_str);
        apply_no_window(&mut cmd);
        cmd.args(args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = cmd.spawn().map_err(|e| DownloadErr::Process {
            message: format!("Failed to spawn yt-dlp: {e}"),
            auth_needed: false,
        })?;

        let stdout = child.stdout.take();
        let stderr = child.stderr.take();

        let stderr_handle = tokio::spawn(async move {
            let mut buf = String::new();
            if let Some(err) = stderr {
                let mut reader = BufReader::new(err).lines();
                while let Ok(Some(line)) = reader.next_line().await {
                    buf.push_str(&line);
                    buf.push('\n');
                }
            }
            buf
        });

        let mut lines = stdout.map(|s| BufReader::new(s).lines());

        loop {
            tokio::select! {
                _ = &mut abort_rx => {
                    let _ = child.kill().await;
                    return Err(DownloadErr::Aborted);
                }
                line_res = async {
                    match &mut lines {
                        Some(reader) => reader.next_line().await,
                        None => Ok(None),
                    }
                } => {
                    match line_res {
                        Ok(Some(line)) => {
                            if let Some((pct, speed_mbps, eta)) = parse_progress_line(&line) {
                                let mut guard = self.items.lock().await;
                                if let Some(cur) = guard.iter_mut().find(|q| q.id == id) {
                                    cur.progress = pct;
                                    cur.speed_mbps = speed_mbps;
                                    cur.eta_label = eta;
                                    let _ = self.db.upsert_queue_item(cur, None);
                                }
                                drop(guard);
                                self.emit_snapshot(app).await;
                            }
                        }
                        Ok(None) => break,
                        Err(_) => break,
                    }
                }
            }
        }

        let status = child.wait().await.map_err(|e| DownloadErr::Process {
            message: e.to_string(),
            auth_needed: false,
        })?;
        let stderr_text = stderr_handle.await.unwrap_or_default();

        if status.success() {
            Ok(())
        } else {
            let lower = stderr_text.to_lowercase();
            let auth_needed = lower.contains("sign in")
                || lower.contains("cookies")
                || lower.contains("private video")
                || lower.contains("members-only");
            let summary = stderr_text
                .lines()
                .rev()
                .find(|l| !l.trim().is_empty())
                .unwrap_or("Download failed")
                .to_string();
            Err(DownloadErr::Process {
                message: summary,
                auth_needed,
            })
        }
    }
}

trait SizeFallback {
    fn size_label_or_default(&self) -> &str;
}

impl SizeFallback for QueueItem {
    fn size_label_or_default(&self) -> &str {
        if self.size_label == "--" || self.size_label.is_empty() {
            "Ready"
        } else {
            &self.size_label
        }
    }
}

enum DownloadErr {
    Aborted,
    Process { message: String, auth_needed: bool },
}

pub fn parse_progress_line(line: &str) -> Option<(f64, f64, String)> {
    let re = Regex::new(r"(\d+(?:\.\d+)?)%.*?at\s+([\d.]+)\s*(KiB|MiB|GiB|KB|MB)/s\s+ETA\s+(\S+)").ok()?;
    let caps = re.captures(line)?;
    let pct = caps.get(1)?.as_str().parse::<f64>().ok()?;
    let raw_speed = caps.get(2)?.as_str().parse::<f64>().unwrap_or(0.0);
    let unit = caps.get(3)?.as_str();
    let mbps = match unit {
        "KiB" | "KB" => raw_speed / 1024.0,
        "GiB" => raw_speed * 1024.0,
        _ => raw_speed,
    };
    let eta = caps.get(4)?.as_str().to_string();
    Some((pct, mbps, eta))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ytdlp_progress_line() {
        let line = "[download]  72.4% of ~185.00MiB at  4.20MiB/s ETA 00:18";
        let parsed = parse_progress_line(line).unwrap();
        assert!((parsed.0 - 72.4).abs() < 0.01);
        assert!((parsed.1 - 4.20).abs() < 0.01);
        assert_eq!(parsed.2, "00:18");
    }
}
