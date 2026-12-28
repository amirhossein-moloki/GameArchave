use std::future::Future;
use std::path::{Component, Path, PathBuf};
use std::pin::Pin;

use axum::extract::multipart::Field;
use tokio::fs;
use url::Url;
use uuid::Uuid;

use crate::error::{AppError, AppResult};

pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// Storage abstraction for uploaded media (local persistent volume or S3-compatible object storage).
pub trait MediaStorage: Send + Sync {
    fn save<'a>(
        &'a self,
        subdir: &'a str,
        original_filename: &'a str,
        content_type: Option<&'a str>,
        bytes: &'a [u8],
        max_bytes: usize,
        kind: UploadKind,
    ) -> BoxFuture<'a, AppResult<SavedUpload>>;

    fn delete<'a>(&'a self, relative_path: &'a str) -> BoxFuture<'a, ()>;
}

/// Local filesystem implementation of `MediaStorage` backed by `UPLOADS_DIR`.
#[derive(Debug, Clone)]
pub struct LocalStorage {
    pub uploads_dir: PathBuf,
}

impl LocalStorage {
    pub fn new(uploads_dir: PathBuf) -> Self {
        Self { uploads_dir }
    }
}

impl MediaStorage for LocalStorage {
    fn save<'a>(
        &'a self,
        subdir: &'a str,
        original_filename: &'a str,
        content_type: Option<&'a str>,
        bytes: &'a [u8],
        max_bytes: usize,
        kind: UploadKind,
    ) -> BoxFuture<'a, AppResult<SavedUpload>> {
        Box::pin(save_upload(
            &self.uploads_dir,
            subdir,
            original_filename,
            content_type,
            bytes,
            max_bytes,
            kind,
        ))
    }

    fn delete<'a>(&'a self, relative_path: &'a str) -> BoxFuture<'a, ()> {
        Box::pin(delete_stored_file(&self.uploads_dir, relative_path))
    }
}

/// Reads a multipart field chunk-by-chunk, aborting immediately if `max_bytes` is exceeded.
pub async fn read_field_bounded(mut field: Field<'_>, max_bytes: usize) -> AppResult<Vec<u8>> {
    let mut buf = Vec::new();
    while let Some(chunk) = field
        .chunk()
        .await
        .map_err(|e| AppError::Validation(format!("Failed reading upload: {e}")))?
    {
        if buf.len().saturating_add(chunk.len()) > max_bytes {
            return Err(AppError::PayloadTooLarge(format!(
                "File exceeds maximum allowed size of {} MB",
                (max_bytes / (1024 * 1024)).max(1)
            )));
        }
        buf.extend_from_slice(&chunk);
    }
    Ok(buf)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UploadKind {
    Image,
    Video,
}

#[derive(Debug, Clone)]
pub struct SavedUpload {
    pub relative_path: String,
    pub mime_type: String,
    pub size_bytes: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ExternalVideoEmbed {
    pub provider: &'static str,
    pub embed_id: String,
    pub canonical_url: String,
}

/// Validates extension, MIME type, size limit, and magic-byte signature, then writes with a UUID filename.
pub async fn save_upload(
    uploads_dir: &Path,
    subdir: &str,
    original_filename: &str,
    content_type: Option<&str>,
    bytes: &[u8],
    max_bytes: usize,
    kind: UploadKind,
) -> AppResult<SavedUpload> {
    if bytes.is_empty() {
        return Err(AppError::Validation("Uploaded file is empty".to_string()));
    }
    if bytes.len() > max_bytes {
        return Err(AppError::PayloadTooLarge(format!(
            "File exceeds maximum allowed size of {} MB",
            max_bytes / (1024 * 1024)
        )));
    }

    let ext = Path::new(original_filename)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_default();

    let (normalized_ext, canonical_mime) = match kind {
        UploadKind::Image => validate_image(&ext, content_type, bytes)?,
        UploadKind::Video => validate_video(&ext, content_type, bytes)?,
    };

    let target_dir = uploads_dir.join(subdir);
    fs::create_dir_all(&target_dir)
        .await
        .map_err(|e| AppError::Internal(format!("Failed to create upload dir: {e}")))?;

    let filename = format!("{}.{}", Uuid::new_v4(), normalized_ext);
    let full_path = target_dir.join(&filename);

    fs::write(&full_path, bytes)
        .await
        .map_err(|e| AppError::Internal(format!("Failed to write uploaded file: {e}")))?;

    Ok(SavedUpload {
        relative_path: format!("{subdir}/{filename}"),
        mime_type: canonical_mime.to_string(),
        size_bytes: bytes.len() as i64,
    })
}

fn validate_image(
    ext: &str,
    content_type: Option<&str>,
    bytes: &[u8],
) -> AppResult<(&'static str, &'static str)> {
    let is_jpeg = bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;
    let is_png = bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n";
    let is_webp = bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP";

    let mime_ok = |expected: &str| {
        content_type
            .map(|m| m.split(';').next().unwrap_or("").trim().eq_ignore_ascii_case(expected))
            .unwrap_or(true)
    };

    if is_jpeg && matches!(ext, "jpg" | "jpeg") && (mime_ok("image/jpeg") || mime_ok("image/jpg")) {
        return Ok(("jpg", "image/jpeg"));
    }
    if is_png && ext == "png" && mime_ok("image/png") {
        return Ok(("png", "image/png"));
    }
    if is_webp && ext == "webp" && mime_ok("image/webp") {
        return Ok(("webp", "image/webp"));
    }

    Err(AppError::Validation(
        "Invalid image file: only JPEG, PNG, and WebP with matching file signature are allowed"
            .to_string(),
    ))
}

fn validate_video(
    ext: &str,
    content_type: Option<&str>,
    bytes: &[u8],
) -> AppResult<(&'static str, &'static str)> {
    let is_mp4 = bytes.len() >= 12 && &bytes[4..8] == b"ftyp";
    let is_webm = bytes.len() >= 4 && bytes[0..4] == [0x1A, 0x45, 0xDF, 0xA3];

    let mime_ok = |expected: &str| {
        content_type
            .map(|m| m.split(';').next().unwrap_or("").trim().eq_ignore_ascii_case(expected))
            .unwrap_or(true)
    };

    if is_mp4 && ext == "mp4" && mime_ok("video/mp4") {
        return Ok(("mp4", "video/mp4"));
    }
    if is_webm && ext == "webm" && mime_ok("video/webm") {
        return Ok(("webm", "video/webm"));
    }

    Err(AppError::Validation(
        "Invalid video file: only MP4 and WebM with matching file signature are allowed".to_string(),
    ))
}

/// Safely deletes a stored file under `uploads_dir`, rejecting path traversal attempts.
pub async fn delete_stored_file(uploads_dir: &Path, relative_path: &str) {
    let rel = Path::new(relative_path);
    if rel.is_absolute()
        || rel
            .components()
            .any(|c| matches!(c, Component::ParentDir | Component::RootDir | Component::Prefix(_)))
    {
        return;
    }
    let full: PathBuf = uploads_dir.join(rel);
    if let Err(e) = fs::remove_file(&full).await {
        if e.kind() != std::io::ErrorKind::NotFound {
            tracing::warn!(path = %full.display(), error = ?e, "Failed to delete media file");
        }
    }
}

/// Parses and validates external video URLs strictly for YouTube, Aparat, and Vimeo.
pub fn parse_external_video_url(raw_url: &str) -> AppResult<ExternalVideoEmbed> {
    let trimmed = raw_url.trim();
    let parsed = Url::parse(trimmed)
        .map_err(|_| AppError::Validation("Invalid external video URL".to_string()))?;

    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(AppError::Validation(
            "External video URL must use http or https".to_string(),
        ));
    }

    let host = parsed
        .host_str()
        .map(|h| h.to_ascii_lowercase())
        .unwrap_or_default();
    let segments: Vec<&str> = parsed
        .path_segments()
        .map(|s| s.filter(|p| !p.is_empty()).collect())
        .unwrap_or_default();

    // YouTube
    if matches!(
        host.as_str(),
        "youtube.com"
            | "www.youtube.com"
            | "m.youtube.com"
            | "youtube-nocookie.com"
            | "www.youtube-nocookie.com"
    ) {
        let id_opt = if segments.first() == Some(&"watch") {
            parsed
                .query_pairs()
                .find(|(k, _)| k == "v")
                .map(|(_, v)| v.into_owned())
        } else if matches!(segments.first(), Some(&"embed" | &"shorts" | &"live")) {
            segments.get(1).map(|s| (*s).to_string())
        } else {
            None
        };
        if let Some(id) = id_opt.filter(|id| is_valid_youtube_id(id)) {
            return Ok(ExternalVideoEmbed {
                provider: "youtube",
                canonical_url: format!("https://www.youtube.com/watch?v={id}"),
                embed_id: id,
            });
        }
    } else if host == "youtu.be" {
        if let Some(id) = segments.first().filter(|id| is_valid_youtube_id(id)) {
            return Ok(ExternalVideoEmbed {
                provider: "youtube",
                canonical_url: format!("https://www.youtube.com/watch?v={id}"),
                embed_id: (*id).to_string(),
            });
        }
    }

    // Aparat
    if matches!(host.as_str(), "aparat.com" | "www.aparat.com") {
        if segments.first() == Some(&"v") {
            if let Some(id) = segments.get(1).filter(|id| is_valid_aparat_id(id)) {
                return Ok(ExternalVideoEmbed {
                    provider: "aparat",
                    canonical_url: format!("https://www.aparat.com/v/{id}"),
                    embed_id: (*id).to_string(),
                });
            }
        }
    }

    // Vimeo
    if matches!(host.as_str(), "vimeo.com" | "www.vimeo.com" | "player.vimeo.com") {
        let id_opt = if host == "player.vimeo.com" && segments.first() == Some(&"video") {
            segments.get(1)
        } else {
            segments.first()
        };
        if let Some(id) = id_opt.filter(|id| is_valid_vimeo_id(id)) {
            return Ok(ExternalVideoEmbed {
                provider: "vimeo",
                canonical_url: format!("https://vimeo.com/{id}"),
                embed_id: (*id).to_string(),
            });
        }
    }

    Err(AppError::Validation(
        "Unsupported external video URL: only YouTube, Aparat, and Vimeo are allowed".to_string(),
    ))
}

fn is_valid_youtube_id(id: &str) -> bool {
    (6..=20).contains(&id.len())
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

fn is_valid_aparat_id(id: &str) -> bool {
    (3..=32).contains(&id.len()) && id.chars().all(|c| c.is_ascii_alphanumeric())
}

fn is_valid_vimeo_id(id: &str) -> bool {
    (4..=20).contains(&id.len()) && id.chars().all(|c| c.is_ascii_digit())
}
