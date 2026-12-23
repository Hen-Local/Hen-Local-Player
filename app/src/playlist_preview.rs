use serde::{Deserialize, Serialize};
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};
use tokio::{process::Command, time::timeout};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Preview {
    video: bool,
    duration_ms: u64,
    jpeg: Option<Vec<u8>>,
}

#[derive(Deserialize)]
struct Report {
    streams: Vec<Stream>,
    format: Format,
}

#[derive(Deserialize)]
struct Stream {
    codec_type: String,
    disposition: Option<Disposition>,
}

#[derive(Deserialize)]
struct Disposition {
    attached_pic: u8,
}

#[derive(Deserialize)]
struct Format {
    duration: Option<String>,
}

// Only read local media. A bad file must not stall the visible playlist.
fn command(binary: &Path) -> Command {
    let mut cmd = Command::new(binary);
    #[cfg(windows)]
    cmd.creation_flags(0x08000000);
    cmd.kill_on_drop(true)
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .args(["-v", "error", "-protocol_whitelist", "file,pipe"]);
    cmd
}

async fn frame(ffmpeg: &Path, path: &Path, seconds: f64) -> Option<Vec<u8>> {
    let output = command(ffmpeg)
        .args(["-threads", "1", "-ss", &format!("{seconds:.3}"), "-i"])
        .arg(path)
        .args([
            "-map",
            "0:V:0",
            "-frames:v",
            "1",
            "-filter_threads",
            "1",
            "-vf",
            "scale=192:108:force_original_aspect_ratio=decrease",
            "-threads",
            "1",
            "-c:v",
            "mjpeg",
            "-q:v",
            "4",
            "-f",
            "image2pipe",
            "pipe:1",
        ])
        .output()
        .await
        .ok()?;
    (output.status.success() && output.stdout.starts_with(&[0xff, 0xd8])).then_some(output.stdout)
}

async fn preview(path: &Path) -> Option<Preview> {
    if !crate::playback::supported_media_path(path)
        || !tokio::fs::metadata(path).await.ok()?.is_file()
    {
        return None;
    }
    let path = tokio::fs::canonicalize(path).await.ok()?;
    let tools = hlp_media::Tools::resolve();
    let output = command(&tools.ffprobe)
        .args([
            "-show_entries",
            "stream=codec_type:stream_disposition=attached_pic:format=duration",
            "-of",
            "json",
            "-i",
        ])
        .arg(&path)
        .output()
        .await
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let report: Report = serde_json::from_slice(&output.stdout).ok()?;
    let video = report.streams.iter().any(|s| {
        s.codec_type == "video" && !s.disposition.as_ref().is_some_and(|d| d.attached_pic != 0)
    });
    if !video && !report.streams.iter().any(|s| s.codec_type == "audio") {
        return None;
    }
    let duration = report
        .format
        .duration
        .and_then(|s| s.parse::<f64>().ok())
        .filter(|s| s.is_finite() && *s > 0.)
        .unwrap_or_default();
    let mut jpeg = None;
    if video {
        // Seek past the opening fade, but keep short clips within their timeline.
        let seek = (duration * 0.12).min(12.);
        jpeg = frame(&tools.ffmpeg, &path, seek).await;
        if jpeg.is_none() && seek > 0. {
            jpeg = frame(&tools.ffmpeg, &path, 0.).await;
        }
    }
    Some(Preview {
        video,
        duration_ms: (duration * 1000.).round() as u64,
        jpeg,
    })
}

#[tauri::command]
pub async fn playlist_preview(path: PathBuf) -> Option<Preview> {
    timeout(Duration::from_secs(6), preview(&path))
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn missing_or_non_file_has_no_preview() {
        assert!(playlist_preview(PathBuf::from("missing-queue-entry.mp4"))
            .await
            .is_none());
        assert!(playlist_preview(PathBuf::from(".")).await.is_none());
    }

    #[tokio::test]
    #[ignore = "requires local FFmpeg tools and generated fixtures"]
    async fn local_playlist_frames_and_audio() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures");
        for name in [
            "fixture_ja.mp4",
            "fixture_fr.mkv",
            "fixture_es.avi",
            "fixture_zh.mov",
            "fixture_de.webm",
        ] {
            let row = playlist_preview(root.join(name)).await.unwrap();
            assert!(row.video && row.duration_ms > 0, "{name}");
            let bytes = row.jpeg.expect("video preview");
            assert!(bytes.starts_with(&[0xff, 0xd8]) && bytes.ends_with(&[0xff, 0xd9]));
        }
        let row = playlist_preview(root.join("fixture_en.m4a")).await.unwrap();
        assert!(!row.video && row.duration_ms > 0 && row.jpeg.is_none());
    }
}
