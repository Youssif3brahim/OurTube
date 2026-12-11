use std::path::Path;
use std::sync::Mutex;

use rusqlite::{params, Connection};

use crate::models::{
    AppSettings, DownloadTaskSpec, LibraryEntry, QueueItem, QueueStatus, TranscriptRecord,
};

pub struct Database {
    conn: Mutex<Connection>,
}

impl Database {
    pub fn open(path: &Path) -> Result<Self, rusqlite::Error> {
        if let Some(parent) = path.parent() {
            let _ = std::fs::create_dir_all(parent);
        }
        let conn = Connection::open(path)?;
        conn.execute_batch(
            r#"
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS queue_items (
                id TEXT PRIMARY KEY,
                status TEXT NOT NULL,
                payload TEXT NOT NULL,
                spec_json TEXT,
                created_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS library_entries (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                completed_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS transcripts (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                created_at INTEGER NOT NULL
            );
            "#,
        )?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }

    pub fn load_settings(&self) -> AppSettings {
        let conn = self.conn.lock().unwrap();
        let raw: Result<String, _> =
            conn.query_row("SELECT json FROM settings WHERE id = 1", [], |r| r.get(0));
        raw.ok()
            .and_then(|s| serde_json::from_str::<AppSettings>(&s).ok())
            .unwrap_or_default()
    }

    pub fn save_settings(&self, settings: &AppSettings) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let json = serde_json::to_string(settings).unwrap_or_default();
        conn.execute(
            "INSERT INTO settings (id, json) VALUES (1, ?1)
             ON CONFLICT(id) DO UPDATE SET json = excluded.json",
            params![json],
        )?;
        Ok(())
    }

    pub fn upsert_queue_item(
        &self,
        item: &QueueItem,
        spec: Option<&DownloadTaskSpec>,
    ) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let status_str = serde_json::to_string(&item.status).unwrap_or_else(|_| "\"queued\"".into());
        let json = serde_json::to_string(item).unwrap_or_default();
        let spec_json = spec.and_then(|s| serde_json::to_string(s).ok());
        let now = chrono::Utc::now().timestamp();
        conn.execute(
            "INSERT INTO queue_items (id, status, payload, spec_json, created_at) VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               status = excluded.status,
               payload = excluded.payload,
               spec_json = COALESCE(excluded.spec_json, queue_items.spec_json)",
            params![item.id, status_str, json, spec_json, now],
        )?;
        Ok(())
    }

    pub fn load_queue_items(&self) -> Vec<(QueueItem, Option<DownloadTaskSpec>)> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = match conn
            .prepare("SELECT payload, spec_json FROM queue_items ORDER BY created_at DESC")
        {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt.query_map([], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
        });
        let mut out = Vec::new();
        if let Ok(iter) = rows {
            for row in iter.flatten() {
                if let Ok(mut item) = serde_json::from_str::<QueueItem>(&row.0) {
                    if item.status == QueueStatus::Downloading {
                        item.status = QueueStatus::Queued;
                    }
                    let spec = row
                        .1
                        .and_then(|s| serde_json::from_str::<DownloadTaskSpec>(&s).ok());
                    out.push((item, spec));
                }
            }
        }
        out
    }

    pub fn clear_completed_queue(&self) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM queue_items WHERE status = '\"completed\"'", [])?;
        Ok(())
    }

    pub fn insert_library_entry(&self, entry: &LibraryEntry) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let json = serde_json::to_string(entry).unwrap_or_default();
        let now = chrono::Utc::now().timestamp();
        conn.execute(
            "INSERT INTO library_entries (id, payload, completed_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET payload = excluded.payload",
            params![entry.id, json, now],
        )?;
        Ok(())
    }

    pub fn list_library_entries(&self) -> Vec<LibraryEntry> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = match conn
            .prepare("SELECT payload FROM library_entries ORDER BY completed_at DESC")
        {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let rows = stmt.query_map([], |r| r.get::<_, String>(0));
        let mut out = Vec::new();
        if let Ok(iter) = rows {
            for row in iter.flatten() {
                if let Ok(entry) = serde_json::from_str::<LibraryEntry>(&row) {
                    out.push(entry);
                }
            }
        }
        out
    }

    pub fn delete_library_entry(&self, id: &str) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM library_entries WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn save_transcript(&self, record: &TranscriptRecord) -> Result<(), rusqlite::Error> {
        let conn = self.conn.lock().unwrap();
        let json = serde_json::to_string(record).unwrap_or_default();
        let now = chrono::Utc::now().timestamp();
        conn.execute(
            "INSERT INTO transcripts (id, payload, created_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET payload = excluded.payload",
            params![record.id, json, now],
        )?;
        Ok(())
    }

    pub fn list_transcripts(&self) -> Vec<TranscriptRecord> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            match conn.prepare("SELECT payload FROM transcripts ORDER BY created_at DESC") {
                Ok(s) => s,
                Err(_) => return Vec::new(),
            };
        let rows = stmt.query_map([], |r| r.get::<_, String>(0));
        let mut out = Vec::new();
        if let Ok(iter) = rows {
            for row in iter.flatten() {
                if let Ok(rec) = serde_json::from_str::<TranscriptRecord>(&row) {
                    out.push(rec);
                }
            }
        }
        out
    }
}
