use std::path::{Path, PathBuf};

/// Sanitizes filenames for Windows, macOS, and Linux while preserving Arabic UTF-8 characters.
pub fn sanitize_filename(input: &str, max_chars: usize) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        if ch.is_control() || matches!(ch, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') {
            out.push('_');
        } else {
            out.push(ch);
        }
    }

    let collapsed = out.split_whitespace().collect::<Vec<_>>().join(" ");
    let trimmed = collapsed.trim_end_matches(|c| c == '.' || c == ' ');

    let upper = trimmed.to_ascii_uppercase();
    let is_reserved = matches!(
        upper.as_str(),
        "CON"
            | "PRN"
            | "AUX"
            | "NUL"
            | "COM1"
            | "COM2"
            | "COM3"
            | "COM4"
            | "COM5"
            | "COM6"
            | "COM7"
            | "COM8"
            | "COM9"
            | "LPT1"
            | "LPT2"
            | "LPT3"
            | "LPT4"
            | "LPT5"
            | "LPT6"
            | "LPT7"
            | "LPT8"
            | "LPT9"
    );

    let safe = if trimmed.is_empty() {
        "OurTube_Download".to_string()
    } else if is_reserved {
        format!("_{trimmed}")
    } else {
        trimmed.to_string()
    };

    safe.chars().take(max_chars).collect()
}

pub fn render_template(
    template: &str,
    artist: Option<&str>,
    title: &str,
    index: Option<u32>,
    channel: Option<&str>,
    ext: &str,
) -> String {
    let idx = format!("{:02}", index.unwrap_or(1));
    let rendered = template
        .replace("{artist}", artist.or(channel).unwrap_or("Artist"))
        .replace("{title}", title)
        .replace("{index}", &idx)
        .replace("{channel}", channel.or(artist).unwrap_or("Channel"));

    format!("{}.{}", sanitize_filename(&rendered, 140), ext)
}

pub fn playlist_output_path(
    base_folder: &Path,
    playlist_name: Option<&str>,
    index: Option<u32>,
    file_name: &str,
) -> PathBuf {
    match playlist_name {
        Some(name) => {
            let folder = sanitize_filename(name, 80);
            let numbered = format!("{:02} - {}", index.unwrap_or(1), file_name);
            base_folder.join(folder).join(numbered)
        }
        None => base_folder.join(file_name),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preserves_arabic_and_strips_windows_chars() {
        let cleaned = sanitize_filename("محاضرة: الذكاء*الاصطناعي? <2026>..", 120);
        assert_eq!(cleaned, "محاضرة_ الذكاء_الاصطناعي_ _2026_");
    }

    #[test]
    fn guards_reserved_device_names() {
        assert_eq!(sanitize_filename("CON", 80), "_CON");
    }
}
