use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;

use serde::Serialize;

use crate::config_file::{escalation_error, ConfigError};

/// What Limine can draw as a wallpaper.
const IMAGE_EXTENSIONS: &[&str] = &["png", "jpg", "jpeg", "bmp", "qoi"];

/// Directories an image may be read from.
///
/// Reading happens as root when the ESP demands it, so the target is confined
/// rather than trusted: without this, anything with an image extension
/// anywhere on the system could be pulled into the window.
const ALLOWED_ROOTS: &[&str] = &["/boot", "/efi"];

/// Enough for a wallpaper, and small enough to hand to a webview as text.
const MAX_IMAGE_BYTES: u64 = 12 * 1024 * 1024;

/// Depth and count caps, so a strange mount cannot stall the listing.
const MAX_DEPTH: usize = 4;
const MAX_RESULTS: usize = 400;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageIndex {
    root: String,
    paths: Vec<String>,
    /// True when root was needed to read the listing.
    escalated: bool,
}

/// Every image on the boot partition, for the wallpaper picker.
#[tauri::command]
pub fn index_images(root: String) -> Result<ImageIndex, ConfigError> {
    let root = accept_directory(&root)?;

    match walk(&root, 0) {
        Ok(paths) => Ok(ImageIndex {
            root: root.to_string_lossy().into_owned(),
            paths,
            escalated: false,
        }),
        Err(error) if error.kind() == std::io::ErrorKind::PermissionDenied => {
            let paths = index_as_root(&root)?;
            Ok(ImageIndex {
                root: root.to_string_lossy().into_owned(),
                paths,
                escalated: true,
            })
        }
        Err(error) => Err(ConfigError::Io(error.to_string())),
    }
}

/// One image as a data URI the window can show directly.
#[tauri::command]
pub fn read_image(path: String) -> Result<String, ConfigError> {
    let path = accept_image(&path)?;

    let data = match fs::read(&path) {
        Ok(data) => data,
        Err(error) if error.kind() == std::io::ErrorKind::PermissionDenied => {
            return read_as_root(&path);
        }
        Err(error) => return Err(ConfigError::Io(error.to_string())),
    };

    if data.len() as u64 > MAX_IMAGE_BYTES {
        return Err(ConfigError::Rejected("That image is too large to show.".into()));
    }

    Ok(data_uri(&path, &encode_base64(&data)))
}

fn walk(directory: &Path, depth: usize) -> std::io::Result<Vec<String>> {
    if depth > MAX_DEPTH {
        return Ok(Vec::new());
    }

    let mut found = Vec::new();
    for entry in fs::read_dir(directory)? {
        let Ok(entry) = entry else {
            continue;
        };
        let path = entry.path();

        if path.is_dir() {
            // A subdirectory that cannot be read is skipped, not fatal: only
            // the top level being denied means the whole ESP needs root.
            if let Ok(deeper) = walk(&path, depth + 1) {
                found.extend(deeper);
            }
            continue;
        }

        if is_image(&path) {
            found.push(path.to_string_lossy().into_owned());
        }
        if found.len() >= MAX_RESULTS {
            break;
        }
    }
    Ok(found)
}

/// List the images as root, in one authorization prompt.
fn index_as_root(root: &Path) -> Result<Vec<String>, ConfigError> {
    // find's own matching, so no shell globbing is involved.
    let mut command = Command::new("pkexec");
    command
        .arg("find")
        .arg(root)
        .arg("-maxdepth")
        .arg(MAX_DEPTH.to_string())
        .arg("-type")
        .arg("f")
        .arg("(");

    for (index, extension) in IMAGE_EXTENSIONS.iter().enumerate() {
        if index > 0 {
            command.arg("-o");
        }
        command.arg("-iname").arg(format!("*.{extension}"));
    }
    command.arg(")");

    let output = command.output().map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => {
            ConfigError::NoPkexec("pkexec is not installed.".into())
        }
        _ => ConfigError::Io(error.to_string()),
    })?;

    if !output.status.success() {
        return Err(escalation_error(output.status.code()));
    }

    Ok(String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(|line| line.trim().to_string())
        .filter(|line| !line.is_empty())
        .take(MAX_RESULTS)
        .collect())
}

/// Read one image as root, encoding it before it crosses back.
fn read_as_root(path: &Path) -> Result<String, ConfigError> {
    let output = Command::new("pkexec")
        .arg("base64")
        .arg("-w")
        .arg("0")
        .arg("--")
        .arg(path)
        .output()
        .map_err(|error| match error.kind() {
            std::io::ErrorKind::NotFound => {
                ConfigError::NoPkexec("pkexec is not installed.".into())
            }
            _ => ConfigError::Io(error.to_string()),
        })?;

    if !output.status.success() {
        return Err(escalation_error(output.status.code()));
    }

    let encoded = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if encoded.len() as u64 > MAX_IMAGE_BYTES {
        return Err(ConfigError::Rejected("That image is too large to show.".into()));
    }

    Ok(data_uri(path, &encoded))
}

fn data_uri(path: &Path, encoded: &str) -> String {
    let mime = match extension_of(path).as_deref() {
        Some("png") => "image/png",
        Some("bmp") => "image/bmp",
        Some("qoi") => "image/qoi",
        _ => "image/jpeg",
    };
    format!("data:{mime};base64,{encoded}")
}

fn extension_of(path: &Path) -> Option<String> {
    Some(path.extension()?.to_str()?.to_lowercase())
}

fn is_image(path: &Path) -> bool {
    let Some(extension) = extension_of(path) else {
        return false;
    };
    IMAGE_EXTENSIONS.contains(&extension.as_str())
}

/// A directory inside one of the roots this app is allowed to look at.
fn accept_directory(path: &str) -> Result<PathBuf, ConfigError> {
    let path = PathBuf::from(path);

    if !path.is_absolute() || path.components().any(|part| part == Component::ParentDir) {
        return Err(ConfigError::Rejected(
            "The path must be absolute and free of \"..\".".into(),
        ));
    }

    let allowed = ALLOWED_ROOTS
        .iter()
        .any(|root| path.starts_with(root) || Path::new(root).starts_with(&path));

    if !allowed {
        return Err(ConfigError::Rejected(
            "Only the boot partition is searched for images.".into(),
        ));
    }
    Ok(path)
}

fn accept_image(path: &str) -> Result<PathBuf, ConfigError> {
    let path = accept_directory(path)?;

    if !is_image(&path) {
        return Err(ConfigError::Rejected(
            "That file is not an image Limine can use.".into(),
        ));
    }
    Ok(path)
}

/// Base64 without pulling in a crate for it.
fn encode_base64(data: &[u8]) -> String {
    const ALPHABET: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

    let mut encoded = String::with_capacity(data.len().div_ceil(3) * 4);

    for chunk in data.chunks(3) {
        let bytes = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let triple = u32::from_be_bytes([0, bytes[0], bytes[1], bytes[2]]);

        for slot in 0..4 {
            if slot <= chunk.len() {
                let index = (triple >> (18 - slot * 6)) & 0b111111;
                encoded.push(ALPHABET[index as usize] as char);
            } else {
                encoded.push('=');
            }
        }
    }
    encoded
}
