use async_trait::async_trait;
use regex::Regex;
use tokio::process::Command;
use url::Url;

use crate::models::{
    DownloadOptions, MediaItem, ResolveResponse, SpotifyCandidate, SpotifyCollection,
    SpotifyTrackMatch,
};
use crate::providers::Provider;
use crate::sidecar::{apply_no_window, ensure_ytdlp};

/// Spotify strategy (Spec Section 5):
/// Never download DRM audio from Spotify. Read metadata, search YouTube Music
/// matching title + artist + duration (±3s, preferring Topic / Official Audio),
/// show Match Review UI, then download from YouTube and tag with Spotify metadata.
pub struct SpotifyProvider;

pub fn score_candidate(
    track_title: &str,
    artist: &str,
    target_duration_sec: i64,
    cand_title: &str,
    cand_channel: &str,
    cand_duration_sec: i64,
) -> u8 {
    let mut score: i32 = 55;
    let lower_title = cand_title.to_lowercase();
    let lower_chan = cand_channel.to_lowercase();

    if lower_title.contains(&track_title.to_lowercase()) {
        score += 18;
    }
    if lower_title.contains(&artist.to_lowercase()) || lower_chan.contains(&artist.to_lowercase()) {
        score += 12;
    }
    if lower_chan.ends_with("- topic") || lower_title.contains("official audio") {
        score += 12;
    }
    if lower_title.contains("live") || lower_title.contains("remix") || lower_title.contains("cover") {
        score -= 22;
    }

    if target_duration_sec > 0 && cand_duration_sec > 0 {
        let diff = (target_duration_sec - cand_duration_sec).abs();
        if diff <= 3 {
            score += 8;
        } else if diff > 15 {
            score -= 25;
        }
    }

    score.clamp(10, 99) as u8
}

fn format_mm_ss(sec: u64) -> String {
    format!("{}:{:02}", sec / 60, sec % 60)
}

fn parse_spotify_embed_tracks(html: &str) -> Option<(String, Vec<(String, String, u64)>)> {
    let re = Regex::new(r#"<script id="__NEXT_DATA__" type="application/json">([\s\S]*?)</script>"#).ok()?;
    let caps = re.captures(html)?;
    let json: serde_json::Value = serde_json::from_str(caps.get(1)?.as_str()).ok()?;
    let entity = &json["props"]["pageProps"]["state"]["data"]["entity"];
    let title = entity["name"]
        .as_str()
        .or_else(|| entity["title"].as_str())
        .unwrap_or("Spotify Playlist")
        .to_string();

    let mut out = Vec::new();
    if let Some(track_list) = entity["trackList"].as_array() {
        for tr in track_list {
            let name = tr["title"].as_str().unwrap_or("Unknown Track").to_string();
            let artist = tr["subtitle"].as_str().unwrap_or("Unknown Artist").to_string();
            let dur_ms = tr["duration"].as_u64().unwrap_or(180_000);
            out.push((name, artist, dur_ms / 1000));
        }
    } else if entity["type"].as_str() == Some("track") {
        let artist = entity["artists"]
            .as_array()
            .and_then(|a| a.first())
            .and_then(|x| x["name"].as_str())
            .unwrap_or("Artist")
            .to_string();
        let dur_ms = entity["duration"].as_u64().unwrap_or(180_000);
        out.push((title.clone(), artist, dur_ms / 1000));
    }

    if out.is_empty() {
        None
    } else {
        Some((title, out))
    }
}

async fn search_ytm_candidates(
    ytdlp_bin: &str,
    track_title: &str,
    artist: &str,
    target_sec: u64,
) -> Vec<SpotifyCandidate> {
    let query = format!("ytsearch3:{artist} {track_title} official audio");
    let mut cmd = Command::new(ytdlp_bin);
    apply_no_window(&mut cmd);
    let output = cmd
        .args(["--dump-json", "--flat-playlist", "--no-warnings", &query])
        .output()
        .await;

    let mut candidates = Vec::new();
    if let Ok(out) = output {
        if out.status.success() {
            let stdout = String::from_utf8_lossy(&out.stdout);
            for (idx, line) in stdout.lines().enumerate() {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                    let c_title = v["title"].as_str().unwrap_or(track_title).to_string();
                    let c_chan = v["uploader"]
                        .as_str()
                        .or_else(|| v["channel"].as_str())
                        .unwrap_or("YouTube Music")
                        .to_string();
                    let c_dur = v["duration"].as_u64().unwrap_or(target_sec);
                    let id = v["id"].as_str().unwrap_or("").to_string();
                    let url = if !id.is_empty() {
                        format!("https://www.youtube.com/watch?v={id}")
                    } else {
                        v["url"].as_str().unwrap_or("").to_string()
                    };
                    let conf = score_candidate(
                        track_title,
                        artist,
                        target_sec as i64,
                        &c_title,
                        &c_chan,
                        c_dur as i64,
                    );
                    let tag = if c_chan.to_lowercase().ends_with("- topic") {
                        "Topic"
                    } else if c_title.to_lowercase().contains("official audio") {
                        "Official Audio"
                    } else if c_title.to_lowercase().contains("live") {
                        "Live"
                    } else if c_title.to_lowercase().contains("remix") {
                        "Remix"
                    } else {
                        "User Upload"
                    };

                    candidates.push(SpotifyCandidate {
                        id: format!("cand-{idx}-{id}"),
                        title: c_title,
                        channel: c_chan,
                        duration_label: format_mm_ss(c_dur),
                        duration_diff_sec: c_dur as i64 - target_sec as i64,
                        confidence: conf,
                        source_tag: tag.into(),
                        youtube_url: url,
                    });
                }
            }
        }
    }

    candidates.sort_by(|a, b| b.confidence.cmp(&a.confidence));
    candidates
}

#[async_trait]
impl Provider for SpotifyProvider {
    fn can_handle(&self, url: &Url) -> bool {
        url.host_str()
            .map(|h| h.contains("spotify.com"))
            .unwrap_or(false)
            || url.scheme() == "spotify"
    }

    async fn resolve(&self, url: &Url) -> Result<ResolveResponse, String> {
        let embed_url = url.as_str().replace("open.spotify.com/", "open.spotify.com/embed/");
        let client = reqwest::Client::new();
        let embed_html = client
            .get(&embed_url)
            .header("User-Agent", "Mozilla/5.0")
            .send()
            .await
            .ok()
            .and_then(|r| if r.status().is_success() { Some(r) } else { None });

        let html_text = match embed_html {
            Some(resp) => resp.text().await.unwrap_or_default(),
            None => String::new(),
        };

        let parsed = parse_spotify_embed_tracks(&html_text);
        let (playlist_title, raw_tracks) = match parsed {
            Some(p) => p,
            None => {
                // Fallback to oEmbed for title
                let oembed_url = format!("https://open.spotify.com/oembed?url={url}");
                let oembed = client
                    .get(&oembed_url)
                    .send()
                    .await
                    .ok();
                let title = match oembed {
                    Some(resp) => resp
                        .json::<serde_json::Value>()
                        .await
                        .ok()
                        .and_then(|v| v["title"].as_str().map(String::from))
                        .unwrap_or_else(|| "Spotify Import".into()),
                    None => "Spotify Import".into(),
                };
                (title.clone(), vec![(title, "Spotify Artist".into(), 210)])
            }
        };

        let ytdlp_bin = ensure_ytdlp().await.unwrap_or_else(|_| "yt-dlp".into());
        let mut tracks = Vec::new();
        let mut confirmed = 0usize;
        let mut needs_review = 0usize;

        for (idx, (t_title, t_artist, t_sec)) in raw_tracks.into_iter().take(40).enumerate() {
            let mut candidates = search_ytm_candidates(&ytdlp_bin, &t_title, &t_artist, t_sec).await;
            let selected = if !candidates.is_empty() {
                candidates.remove(0)
            } else {
                SpotifyCandidate {
                    id: format!("cand-fallback-{idx}"),
                    title: format!("{t_artist} - {t_title}"),
                    channel: "YouTube Search".into(),
                    duration_label: format_mm_ss(t_sec),
                    duration_diff_sec: 0,
                    confidence: 70,
                    source_tag: "Official Audio".into(),
                    youtube_url: format!("ytsearch1:{t_artist} {t_title} audio"),
                }
            };

            if selected.confidence >= 80 {
                confirmed += 1;
            } else {
                needs_review += 1;
            }

            tracks.push(SpotifyTrackMatch {
                id: format!("sp-{}", idx + 1),
                title: t_title,
                artist: t_artist,
                album: playlist_title.clone(),
                year: 2026,
                spotify_duration_label: format_mm_ss(t_sec),
                selected_candidate: selected,
                alternatives: candidates,
                included: true,
            });
        }

        let total_tracks = tracks.len();
        Ok(ResolveResponse::Spotify {
            spotify: SpotifyCollection {
                id: uuid::Uuid::new_v4().to_string(),
                playlist_title,
                total_tracks,
                confirmed_count: confirmed,
                needs_review_count: needs_review,
                url: url.to_string(),
                tracks,
            },
        })
    }

    async fn download(
        &self,
        item: &MediaItem,
        opts: &DownloadOptions,
        output_dir: &str,
    ) -> Result<String, String> {
        crate::providers::youtube::YouTubeProvider
            .download(item, opts, output_dir)
            .await
    }
}
