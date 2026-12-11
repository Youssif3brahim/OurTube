use std::collections::BTreeSet;
use async_trait::async_trait;
use tokio::process::Command;
use url::Url;

use crate::models::{
    DownloadOptions, MediaItem, ProviderKind, ResolveResponse, ResolvedCollection,
};
use crate::providers::Provider;
use crate::sidecar::{apply_no_window, ensure_ytdlp, ffmpeg_path};

pub struct YouTubeProvider;

fn format_duration(dur: u64) -> String {
    if dur == 0 {
        return "--:--".into();
    }
    let h = dur / 3600;
    let m = (dur % 3600) / 60;
    let s = dur % 60;
    if h > 0 {
        format!("{h}:{m:02}:{s:02}")
    } else {
        format!("{m}:{s:02}")
    }
}

fn extract_available_qualities(val: &serde_json::Value) -> Vec<String> {
    let mut heights = BTreeSet::new();
    if let Some(formats) = val["formats"].as_array() {
        for fmt in formats {
            if let Some(h) = fmt["height"].as_u64() {
                if fmt["vcodec"].as_str().unwrap_or("none") != "none" {
                    let bucket = match h {
                        2160.. => 2160,
                        1440..=2159 => 1440,
                        1080..=1439 => 1080,
                        720..=1079 => 720,
                        480..=719 => 480,
                        360..=479 => 360,
                        _ => continue,
                    };
                    heights.insert(bucket);
                }
            }
        }
    }

    if heights.is_empty() {
        return vec![
            "1080p".into(),
            "720p".into(),
            "480p".into(),
            "360p".into(),
        ];
    }

    heights.into_iter().rev().map(|h| format!("{h}p")).collect()
}

pub fn build_download_args(
    url: &str,
    opts: &DownloadOptions,
    selected_quality: Option<&str>,
    output_path_template: &str,
) -> Vec<String> {
    let mut args = vec![
        "--newline".to_string(),
        "--continue".to_string(),
        "--no-mtime".to_string(),
        "--add-metadata".to_string(),
    ];

    let ff = ffmpeg_path();
    if ff.exists() {
        if let Some(parent) = ff.parent() {
            args.push("--ffmpeg-location".into());
            args.push(parent.to_string_lossy().into_owned());
        }
    }

    if opts.cookies_browser != "none" && !opts.cookies_browser.is_empty() {
        args.push("--cookies-from-browser".into());
        args.push(opts.cookies_browser.clone());
    }

    if opts.mode == "audio" {
        let (codec, quality_arg) = match opts.audio_format.as_str() {
            "mp3_320" => ("mp3", "320K"),
            "mp3_256" => ("mp3", "256K"),
            "mp3_192" => ("mp3", "192K"),
            "mp3_128" => ("mp3", "128K"),
            "m4a" => ("m4a", "0"),
            "opus" => ("opus", "0"),
            "flac" => ("flac", "0"),
            _ => ("mp3", "320K"),
        };
        args.extend([
            "-f".into(),
            "bestaudio/best".into(),
            "-x".into(),
            "--audio-format".into(),
            codec.into(),
            "--audio-quality".into(),
            quality_arg.into(),
            "--embed-thumbnail".into(),
        ]);
    } else {
        let q = selected_quality.unwrap_or(&opts.quality);
        let height_cap = q.trim_end_matches('p').parse::<u32>().ok();
        let format_selector = match height_cap {
            Some(h) => format!("bv*[height<={h}]+ba/b[height<={h}]/best"),
            None => "bv*+ba/b".to_string(),
        };
        args.extend([
            "-f".into(),
            format_selector,
            "--merge-output-format".into(),
            opts.video_container.clone(),
        ]);

        match opts.subtitle_mode.as_str() {
            "embed_ar" => args.extend(["--write-subs".into(), "--sub-langs".into(), "ar".into(), "--embed-subs".into()]),
            "embed_en" => args.extend(["--write-subs".into(), "--sub-langs".into(), "en".into(), "--embed-subs".into()]),
            "srt_ar" => args.extend(["--write-subs".into(), "--sub-langs".into(), "ar".into(), "--convert-subs".into(), "srt".into()]),
            "srt_en" => args.extend(["--write-subs".into(), "--sub-langs".into(), "en".into(), "--convert-subs".into(), "srt".into()]),
            _ => {}
        }
    }

    args.extend(["-o".into(), output_path_template.to_string(), url.to_string()]);
    args
}

#[async_trait]
impl Provider for YouTubeProvider {
    fn can_handle(&self, url: &Url) -> bool {
        matches!(
            url.host_str(),
            Some("youtube.com")
                | Some("www.youtube.com")
                | Some("m.youtube.com")
                | Some("youtu.be")
                | Some("music.youtube.com")
        )
    }

    async fn resolve(&self, url: &Url) -> Result<ResolveResponse, String> {
        let cmd_str = ensure_ytdlp().await?;
        let mut cmd = Command::new(&cmd_str);
        apply_no_window(&mut cmd);

        let output = cmd
            .args([
                "--dump-single-json",
                "--flat-playlist",
                "--no-warnings",
                url.as_str(),
            ])
            .output()
            .await
            .map_err(|e| format!("Failed to launch yt-dlp: {e}"))?;

        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).into_owned());
        }

        let val: serde_json::Value =
            serde_json::from_slice(&output.stdout).map_err(|e| e.to_string())?;

        let title = val["title"].as_str().unwrap_or("YouTube Media").to_string();
        let channel = val["uploader"]
            .as_str()
            .or_else(|| val["channel"].as_str())
            .unwrap_or("YouTube")
            .to_string();

        let is_playlist = val["entries"].is_array();
        let mut items = Vec::new();
        let mut total_dur_sec = 0u64;

        if let Some(entries) = val["entries"].as_array() {
            for (idx, entry) in entries.iter().enumerate() {
                let entry_title = entry["title"].as_str().unwrap_or("[Unavailable video]");
                let unavailable = entry_title.contains("[Private video]")
                    || entry_title.contains("[Deleted video]")
                    || entry_title == "[Unavailable video]";
                let dur = entry["duration"].as_u64().unwrap_or(0);
                total_dur_sec += dur;
                let entry_id = entry["id"]
                    .as_str()
                    .map(String::from)
                    .unwrap_or_else(|| format!("yt-{idx}"));
                let entry_url = entry["url"]
                    .as_str()
                    .map(|u| {
                        if u.starts_with("http") {
                            u.to_string()
                        } else {
                            format!("https://www.youtube.com/watch?v={u}")
                        }
                    })
                    .unwrap_or_else(|| format!("https://www.youtube.com/watch?v={entry_id}"));

                items.push(MediaItem {
                    id: entry_id,
                    index: (idx + 1) as u32,
                    title: entry_title.to_string(),
                    artist: entry["uploader"]
                        .as_str()
                        .map(String::from)
                        .or_else(|| Some(channel.clone())),
                    duration_sec: dur,
                    duration_label: format_duration(dur),
                    available_qualities: extract_available_qualities(entry),
                    selected_quality: None,
                    estimated_size_mb: ((dur.max(60) as f64) / 60.0) * 11.5,
                    available: !unavailable,
                    unavailable_reason: if unavailable {
                        Some("محذوف أو خاص أو محجوب".into())
                    } else {
                        None
                    },
                    url: entry_url,
                    media_kind: "video".into(),
                    has_captions: Some(true),
                });
            }
        } else {
            let dur = val["duration"].as_u64().unwrap_or(0);
            total_dur_sec = dur;
            let size_bytes = val["filesize_approx"].as_f64().unwrap_or(0.0);
            let est_mb = if size_bytes > 0.0 {
                size_bytes / (1024.0 * 1024.0)
            } else {
                ((dur.max(60) as f64) / 60.0) * 12.0
            };
            let has_subs = val["subtitles"].as_object().map(|m| !m.is_empty()).unwrap_or(false)
                || val["automatic_captions"]
                    .as_object()
                    .map(|m| !m.is_empty())
                    .unwrap_or(false);

            items.push(MediaItem {
                id: val["id"].as_str().unwrap_or("yt-single").to_string(),
                index: 1,
                title: title.clone(),
                artist: Some(channel.clone()),
                duration_sec: dur,
                duration_label: format_duration(dur),
                available_qualities: extract_available_qualities(&val),
                selected_quality: None,
                estimated_size_mb: est_mb,
                available: true,
                unavailable_reason: None,
                url: url.to_string(),
                media_kind: "video".into(),
                has_captions: Some(has_subs),
            });
        }

        let total_count = items.len();
        Ok(ResolveResponse::Collection {
            collection: ResolvedCollection {
                id: val["id"].as_str().unwrap_or("yt-col").to_string(),
                provider: ProviderKind::Youtube,
                is_playlist,
                title,
                channel_or_author: channel,
                total_count,
                total_duration_label: format_duration(total_dur_sec),
                url: url.to_string(),
                items,
            },
        })
    }

    async fn download(
        &self,
        item: &MediaItem,
        opts: &DownloadOptions,
        output_dir: &str,
    ) -> Result<String, String> {
        let cmd_str = ensure_ytdlp().await?;
        let output_template = format!("{output_dir}/%(title)s.%(ext)s");
        let args = build_download_args(&item.url, opts, item.selected_quality.as_deref(), &output_template);

        let mut command = Command::new(&cmd_str);
        apply_no_window(&mut command);
        command.args(args);

        let status = command.status().await.map_err(|e| e.to_string())?;
        if status.success() {
            Ok(output_dir.to_string())
        } else {
            Err("yt-dlp exited with non-zero status".into())
        }
    }
}
