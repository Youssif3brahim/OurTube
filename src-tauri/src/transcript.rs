use regex::Regex;
use tokio::process::Command;

use crate::models::{AppSettings, TranscriptRecord, TranscriptSegment};
use crate::sidecar::{
    apply_no_window, download_whisper_model, ensure_ytdlp, ffmpeg_path, whisper_cli_path,
};

/// Cleans YouTube rolling auto-generated caption duplicates and merges consecutive segments.
pub fn clean_rolling_captions(lines: &[&str]) -> Vec<String> {
    let mut cleaned: Vec<String> = Vec::new();
    for raw in lines {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        if let Some(last) = cleaned.last_mut() {
            if last == line || last.ends_with(line) {
                continue;
            }
            if line.starts_with(last.as_str()) {
                *last = line.to_string();
                continue;
            }
        }
        cleaned.push(line.to_string());
    }
    cleaned
}

fn parse_vtt_timestamp(ts: &str) -> Option<u64> {
    let parts: Vec<&str> = ts.trim().split(':').collect();
    match parts.len() {
        3 => {
            let h: u64 = parts[0].parse().ok()?;
            let m: u64 = parts[1].parse().ok()?;
            let s: f64 = parts[2].replace(',', ".").parse().ok()?;
            Some(h * 3600 + m * 60 + s as u64)
        }
        2 => {
            let m: u64 = parts[0].parse().ok()?;
            let s: f64 = parts[1].replace(',', ".").parse().ok()?;
            Some(m * 60 + s as u64)
        }
        _ => None,
    }
}

pub fn parse_vtt_to_segments(vtt: &str) -> Vec<TranscriptSegment> {
    let tag_re = Regex::new(r"<[^>]+>").unwrap();
    let time_re = Regex::new(r"([\d:.,]+)\s+-->\s+([\d:.,]+)").unwrap();
    let mut segments = Vec::new();

    let mut cur_start = 0u64;
    let mut cur_end = 0u64;
    let mut cur_lines: Vec<String> = Vec::new();
    let mut in_cue = false;

    for raw_line in vtt.lines() {
        let line = raw_line.trim();
        if let Some(caps) = time_re.captures(line) {
            if in_cue && !cur_lines.is_empty() {
                let text = cur_lines.join(" ").trim().to_string();
                if !text.is_empty() {
                    segments.push(TranscriptSegment {
                        start_sec: cur_start,
                        end_sec: cur_end.max(cur_start + 1),
                        text,
                        chapter_title: None,
                    });
                }
            }
            cur_start = parse_vtt_timestamp(caps.get(1).map(|m| m.as_str()).unwrap_or("")).unwrap_or(0);
            cur_end = parse_vtt_timestamp(caps.get(2).map(|m| m.as_str()).unwrap_or("")).unwrap_or(cur_start + 4);
            cur_lines.clear();
            in_cue = true;
        } else if in_cue {
            if line.is_empty() {
                let text = cur_lines.join(" ").trim().to_string();
                if !text.is_empty() {
                    segments.push(TranscriptSegment {
                        start_sec: cur_start,
                        end_sec: cur_end.max(cur_start + 1),
                        text,
                        chapter_title: None,
                    });
                }
                cur_lines.clear();
                in_cue = false;
            } else {
                let clean = tag_re.replace_all(line, "").trim().to_string();
                if !clean.is_empty() && cur_lines.last() != Some(&clean) {
                    cur_lines.push(clean);
                }
            }
        }
    }

    if in_cue && !cur_lines.is_empty() {
        let text = cur_lines.join(" ").trim().to_string();
        if !text.is_empty() {
            segments.push(TranscriptSegment {
                start_sec: cur_start,
                end_sec: cur_end.max(cur_start + 1),
                text,
                chapter_title: None,
            });
        }
    }

    // Deduplicate rolling captions across adjacent segments
    let mut deduped: Vec<TranscriptSegment> = Vec::new();
    for seg in segments {
        if let Some(last) = deduped.last_mut() {
            if last.text == seg.text || last.text.ends_with(&seg.text) {
                continue;
            }
            if seg.text.starts_with(&last.text) {
                last.text = seg.text;
                last.end_sec = seg.end_sec;
                continue;
            }
        }
        deduped.push(seg);
    }
    deduped
}

/// Fallback chain:
/// 1. Manual subtitles
/// 2. Auto-generated captions (cleaned; optional skip for Arabic)
/// 3. Caller falls back to local Whisper via `run_local_whisper`
pub async fn fetch_subtitles_chain(
    url: &str,
    title: &str,
    settings: &AppSettings,
) -> Result<TranscriptRecord, String> {
    let ytdlp = ensure_ytdlp().await?;
    let temp_dir = std::env::temp_dir().join(format!("ourtube-sub-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&temp_dir)
        .await
        .map_err(|e| e.to_string())?;

    let out_tmpl = temp_dir.join("sub.%(ext)s").to_string_lossy().into_owned();

    // 1. Try manual subtitles first
    let mut cmd = Command::new(&ytdlp);
    apply_no_window(&mut cmd);
    let _ = cmd
        .args([
            "--skip-download",
            "--write-subs",
            "--sub-langs",
            "ar,en",
            "--sub-format",
            "vtt",
            "-o",
            &out_tmpl,
            url,
        ])
        .output()
        .await;

    if let Some(vtt) = read_first_vtt(&temp_dir).await {
        let segments = parse_vtt_to_segments(&vtt);
        let _ = tokio::fs::remove_dir_all(&temp_dir).await;
        if !segments.is_empty() {
            return Ok(TranscriptRecord {
                id: uuid::Uuid::new_v4().to_string(),
                title: title.to_string(),
                channel: "YouTube".into(),
                url: url.to_string(),
                duration_label: "Video".into(),
                language_label: "Subtitles".into(),
                source: "manual_subtitles".into(),
                model_label: "Manual Subtitles".into(),
                segments,
            });
        }
    }

    // 2. Try auto-generated captions (unless skipped for Arabic)
    if !(settings.skip_arabic_auto_captions && settings.whisper_language == "ar") {
        let mut auto_cmd = Command::new(&ytdlp);
        apply_no_window(&mut auto_cmd);
        let _ = auto_cmd
            .args([
                "--skip-download",
                "--write-auto-subs",
                "--sub-langs",
                "ar,en",
                "--sub-format",
                "vtt",
                "-o",
                &out_tmpl,
                url,
            ])
            .output()
            .await;

        if let Some(vtt) = read_first_vtt(&temp_dir).await {
            let segments = parse_vtt_to_segments(&vtt);
            let _ = tokio::fs::remove_dir_all(&temp_dir).await;
            if !segments.is_empty() {
                return Ok(TranscriptRecord {
                    id: uuid::Uuid::new_v4().to_string(),
                    title: title.to_string(),
                    channel: "YouTube".into(),
                    url: url.to_string(),
                    duration_label: "Video".into(),
                    language_label: "Auto-Captions".into(),
                    source: "auto_cleaned".into(),
                    model_label: "YouTube Auto-Captions (Cleaned)".into(),
                    segments,
                });
            }
        }
    }

    let _ = tokio::fs::remove_dir_all(&temp_dir).await;
    Err("NO_CAPTIONS".into())
}

async fn read_first_vtt(dir: &std::path::Path) -> Option<String> {
    let mut entries = tokio::fs::read_dir(dir).await.ok()?;
    while let Ok(Some(entry)) = entries.next_entry().await {
        let p = entry.path();
        if p.extension().and_then(|e| e.to_str()) == Some("vtt") {
            return tokio::fs::read_to_string(&p).await.ok();
        }
    }
    None
}

pub async fn run_local_whisper(
    url: &str,
    title: &str,
    model: &str,
    language: &str,
) -> Result<TranscriptRecord, String> {
    let model_path = download_whisper_model(model).await?;
    let ytdlp = ensure_ytdlp().await?;
    let temp_dir = std::env::temp_dir().join(format!("ourtube-wh-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&temp_dir)
        .await
        .map_err(|e| e.to_string())?;

    let audio_path = temp_dir.join("audio.m4a");
    let wav_path = temp_dir.join("audio.wav");
    let audio_str = audio_path.to_string_lossy().into_owned();
    let wav_str = wav_path.to_string_lossy().into_owned();
    let model_str = model_path.to_string_lossy().into_owned();

    let mut dl_cmd = Command::new(&ytdlp);
    apply_no_window(&mut dl_cmd);
    let dl_out = dl_cmd
        .args([
            "-f",
            "bestaudio/best",
            "-o",
            &audio_str,
            url,
        ])
        .output()
        .await
        .map_err(|e| e.to_string())?;
    if !dl_out.status.success() {
        let _ = tokio::fs::remove_dir_all(&temp_dir).await;
        return Err("Failed to fetch audio for Whisper transcription".into());
    }

    // Convert to 16kHz mono PCM WAV required by whisper.cpp
    let mut ff_cmd = Command::new(ffmpeg_path());
    apply_no_window(&mut ff_cmd);
    let ff_out = ff_cmd
        .args([
            "-y",
            "-i",
            &audio_str,
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            &wav_str,
        ])
        .output()
        .await
        .map_err(|e| e.to_string())?;
    if !ff_out.status.success() {
        let _ = tokio::fs::remove_dir_all(&temp_dir).await;
        return Err("ffmpeg failed to decode audio to 16kHz WAV".into());
    }

    let mut wh_cmd = Command::new(whisper_cli_path());
    apply_no_window(&mut wh_cmd);
    let lang_arg = match language {
        "ar" | "en" => language,
        _ => "auto",
    };
    let wh_out = wh_cmd
        .args([
            "-m",
            &model_str,
            "-l",
            lang_arg,
            "-f",
            &wav_str,
            "--output-vtt",
        ])
        .output()
        .await
        .map_err(|e| format!("whisper-cli not found or failed: {e}"))?;

    let vtt_path = temp_dir.join("audio.wav.vtt");
    let segments = if vtt_path.exists() {
        let content = tokio::fs::read_to_string(&vtt_path).await.unwrap_or_default();
        parse_vtt_to_segments(&content)
    } else if wh_out.status.success() {
        let text = String::from_utf8_lossy(&wh_out.stdout).trim().to_string();
        vec![TranscriptSegment {
            start_sec: 0,
            end_sec: 60,
            text,
            chapter_title: Some("Transcript".into()),
        }]
    } else {
        Vec::new()
    };

    let _ = tokio::fs::remove_dir_all(&temp_dir).await;
    if segments.is_empty() {
        return Err("Whisper produced empty output".into());
    }

    Ok(TranscriptRecord {
        id: uuid::Uuid::new_v4().to_string(),
        title: title.to_string(),
        channel: "OurTube Local Whisper".into(),
        url: url.to_string(),
        duration_label: "Audio".into(),
        language_label: language.to_string(),
        source: "whisper".into(),
        model_label: format!("Whisper {model}"),
        segments,
    })
}

pub fn estimate_whisper_minutes(duration_sec: u64, model: &str) -> u64 {
    let factor = if model == "small" { 3 } else { 5 };
    ((duration_sec / 60) / factor).max(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deduplicates_rolling_captions() {
        let lines = vec![
            "مرحبا بكم",
            "مرحبا بكم في درس جديد",
            "مرحبا بكم في درس جديد",
            "نتعلم Rust",
        ];
        assert_eq!(
            clean_rolling_captions(&lines),
            vec!["مرحبا بكم في درس جديد", "نتعلم Rust"]
        );
    }
}
