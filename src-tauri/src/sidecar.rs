use std::path::PathBuf;
use tokio::process::Command;

use crate::models::SidecarStatus;

#[cfg(target_os = "windows")]
pub fn apply_no_window(cmd: &mut Command) {
    // CREATE_NO_WINDOW prevents flashing console windows for sidecar calls on Windows
    cmd.creation_flags(0x08000000);
}

#[cfg(not(target_os = "windows"))]
pub fn apply_no_window(_cmd: &mut Command) {}

pub fn app_bin_dir() -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("OurTube").join("bin")
}

pub fn ytdlp_path() -> PathBuf {
    let name = if cfg!(target_os = "windows") {
        "yt-dlp.exe"
    } else {
        "yt-dlp"
    };
    app_bin_dir().join(name)
}

pub fn ytdlp_command_str() -> String {
    let bin = ytdlp_path();
    if bin.exists() {
        bin.to_string_lossy().into_owned()
    } else if cfg!(target_os = "windows") {
        "yt-dlp.exe".into()
    } else {
        "yt-dlp".into()
    }
}

pub fn ffmpeg_path() -> PathBuf {
    let name = if cfg!(target_os = "windows") {
        "ffmpeg.exe"
    } else {
        "ffmpeg"
    };
    let local = app_bin_dir().join(name);
    if local.exists() {
        local
    } else {
        PathBuf::from(name)
    }
}

pub fn whisper_cli_path() -> PathBuf {
    let name = if cfg!(target_os = "windows") {
        "whisper-cli.exe"
    } else {
        "whisper-cli"
    };
    let local = app_bin_dir().join(name);
    if local.exists() {
        local
    } else {
        PathBuf::from(name)
    }
}

pub fn whisper_model_path(model: &str) -> PathBuf {
    let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    base.join("OurTube")
        .join("models")
        .join(format!("ggml-{model}.bin"))
}

pub async fn ensure_ytdlp() -> Result<String, String> {
    let target = ytdlp_path();
    if target.exists() {
        return Ok(target.to_string_lossy().into_owned());
    }
    let _ = download_ytdlp(false).await?;
    Ok(ytdlp_command_str())
}

pub async fn download_ytdlp(force: bool) -> Result<String, String> {
    let target = ytdlp_path();
    if target.exists() && !force {
        return get_ytdlp_version().await;
    }

    if let Some(parent) = target.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| e.to_string())?;
    }

    let release_url = if cfg!(target_os = "windows") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"
    } else if cfg!(target_os = "macos") {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos"
    } else {
        "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp"
    };

    let bytes = reqwest::get(release_url)
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    tokio::fs::write(&target, &bytes)
        .await
        .map_err(|e| e.to_string())?;

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = std::fs::Permissions::from_mode(0o755);
        let _ = std::fs::set_permissions(&target, perms);
    }

    get_ytdlp_version().await
}

pub async fn download_whisper_model(model: &str) -> Result<PathBuf, String> {
    let target = whisper_model_path(model);
    if target.exists() {
        return Ok(target);
    }

    if let Some(parent) = target.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| e.to_string())?;
    }

    let filename = match model {
        "small" => "ggml-small.bin",
        _ => "ggml-large-v3-turbo-q5_0.bin",
    };

    let url = format!("https://huggingface.co/ggerganov/whisper.cpp/resolve/main/{filename}");
    let bytes = reqwest::get(&url)
        .await
        .map_err(|e| format!("Failed to download Whisper model: {e}"))?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;

    tokio::fs::write(&target, &bytes)
        .await
        .map_err(|e| e.to_string())?;

    Ok(target)
}

pub async fn update_ytdlp() -> Result<String, String> {
    let bin = ytdlp_path();
    if !bin.exists() {
        return download_ytdlp(true).await;
    }
    let mut cmd = Command::new(&bin);
    apply_no_window(&mut cmd);
    let output = cmd.arg("-U").output().await.map_err(|e| e.to_string())?;

    if !output.status.success() {
        return download_ytdlp(true).await;
    }
    get_ytdlp_version().await
}

pub async fn get_ytdlp_version() -> Result<String, String> {
    let mut cmd = Command::new(ytdlp_command_str());
    apply_no_window(&mut cmd);
    let out = cmd
        .arg("--version")
        .output()
        .await
        .map_err(|e| e.to_string())?;

    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
    } else {
        Err("yt-dlp not available".into())
    }
}

pub async fn inspect_sidecars(whisper_model: &str) -> SidecarStatus {
    let ytdlp_ver = get_ytdlp_version().await;

    let mut ff_cmd = Command::new(ffmpeg_path());
    apply_no_window(&mut ff_cmd);
    let ffmpeg_ok = ff_cmd
        .arg("-version")
        .output()
        .await
        .map(|o| o.status.success())
        .unwrap_or(false);

    SidecarStatus {
        ytdlp_ready: ytdlp_ver.is_ok(),
        ytdlp_version: ytdlp_ver.unwrap_or_else(|_| "not installed".into()),
        ffmpeg_ready: ffmpeg_ok,
        ffmpeg_version: if ffmpeg_ok {
            "7.x-lgpl".into()
        } else {
            "not found".into()
        },
        whisper_model_ready: whisper_model_path(whisper_model).exists(),
    }
}
