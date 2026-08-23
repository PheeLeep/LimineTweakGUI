use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

/// Directories a Limine install is normally found in, best guess first.
const SEARCH_DIRS: &[&str] = &[
    "/boot",
    "/boot/limine",
    "/boot/EFI/BOOT",
    "/boot/EFI/limine",
    "/boot/efi",
    "/boot/efi/EFI/BOOT",
    "/boot/efi/EFI/limine",
    "/efi",
    "/efi/EFI/BOOT",
    "/efi/EFI/limine",
];

/// `limine.cfg` is the pre-8.x name, still on plenty of machines.
const CONFIG_NAMES: &[&str] = &["limine.conf", "limine.cfg"];

/// Suffix for the copy taken before a save.
///
/// Deliberately not a plain `.bak`: limine-entry-tool already rotates
/// `limine.conf.bak` and `limine.conf.old` on the ESP, and overwriting its
/// backup would cost the user the copy they would want to go back to.
const BACKUP_SUFFIX: &str = ".ltgui.bak";

/// Exit codes pkexec uses for a dismissed dialog and for a failed launch.
const PKEXEC_NOT_AUTHORIZED: i32 = 126;
const PKEXEC_FAILED_TO_RUN: i32 = 127;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigLocation {
    path: String,
    writable: bool,
    size: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Discovery {
    locations: Vec<ConfigLocation>,

    /// True when a candidate could not even be looked at without root, which
    /// is the normal state of an ESP mounted with dmask=0077.
    locked: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConfigFile {
    path: String,
    text: String,
    writable: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteOutcome {
    /// True when the write went through pkexec rather than straight to disk.
    escalated: bool,
    backup_path: Option<String>,
}

#[derive(Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum ConfigError {
    NotFound(String),
    Rejected(String),
    Cancelled(String),
    NoPkexec(String),
    Io(String),
}

/// Every Limine config this machine appears to have.
#[tauri::command]
pub fn find_configs() -> Discovery {
    let mut locations = Vec::new();
    let mut locked = false;

    for path in candidates() {
        match fs::metadata(&path) {
            Ok(metadata) if metadata.is_file() => locations.push(ConfigLocation {
                writable: is_writable(&path),
                size: metadata.len(),
                path: path.to_string_lossy().into_owned(),
            }),
            Ok(_) => {}
            Err(error) => {
                // Denied means the answer is unknown, not that nothing is there.
                if error.kind() == std::io::ErrorKind::PermissionDenied {
                    locked = true;
                }
            }
        }
    }

    Discovery { locations, locked }
}

/// Look for and read a config as root, in one authorization prompt.
///
/// An ESP is usually mounted so that only root may even list it, so searching
/// and opening have to happen in the same privileged step: doing them apart
/// would ask the user for a password twice on startup.
#[tauri::command]
pub fn unlock_config(path: Option<String>) -> Result<ConfigFile, ConfigError> {
    let wanted = match path {
        Some(path) => accept(&path)?.to_string_lossy().into_owned(),
        None => String::new(),
    };

    let script = r#"
target="$1"
shift
first=""
for candidate in "$@"; do
    if [ -f "$candidate" ]; then
        if [ -z "$first" ]; then first="$candidate"; fi
    fi
done
if [ -z "$target" ]; then target="$first"; fi
printf '%s\n' "$target"
if [ -n "$target" ]; then cat -- "$target"; fi
"#;

    let mut command = Command::new("pkexec");
    command
        .arg("/bin/sh")
        .arg("-c")
        .arg(script)
        .arg("sh")
        .arg(&wanted);
    for candidate in candidates() {
        command.arg(candidate);
    }

    let output = command.output().map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => ConfigError::NoPkexec(
            "pkexec is not installed, so a root owned config cannot be opened.".into(),
        ),
        _ => ConfigError::Io(error.to_string()),
    })?;

    if !output.status.success() {
        return Err(escalation_error(output.status.code()));
    }

    // The first line names the file that was opened, the rest is its contents.
    let text = String::from_utf8_lossy(&output.stdout).into_owned();
    let (found, contents) = text.split_once('\n').unwrap_or((text.as_str(), ""));

    if found.is_empty() {
        return Err(ConfigError::NotFound(
            "No Limine config was found in the usual places.".into(),
        ));
    }

    Ok(ConfigFile {
        path: found.to_string(),
        text: contents.to_string(),
        // Root was needed to read it, so it will be needed to write it too.
        writable: false,
    })
}

fn candidates() -> Vec<PathBuf> {
    let mut paths = Vec::with_capacity(SEARCH_DIRS.len() * CONFIG_NAMES.len());
    for dir in SEARCH_DIRS {
        for name in CONFIG_NAMES {
            paths.push(Path::new(dir).join(name));
        }
    }
    paths
}

#[tauri::command]
pub fn read_config(path: String) -> Result<ConfigFile, ConfigError> {
    let path = accept(&path)?;

    let text = fs::read_to_string(&path).map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => {
            ConfigError::NotFound(format!("{} does not exist.", path.display()))
        }
        std::io::ErrorKind::PermissionDenied => ConfigError::Rejected(format!(
            "{} cannot be read by this user.",
            path.display()
        )),
        _ => ConfigError::Io(error.to_string()),
    })?;

    Ok(ConfigFile {
        writable: is_writable(&path),
        path: path.to_string_lossy().into_owned(),
        text,
    })
}

/// Save the config, asking for authorization only when the file needs root.
///
/// The previous contents are copied beside it first, so a config that stops
/// booting can be put back by hand from a live USB.
#[tauri::command]
pub fn write_config(
    path: String,
    text: String,
    backup: bool,
) -> Result<WriteOutcome, ConfigError> {
    let path = accept(&path)?;

    if is_writable(&path) {
        // Opening for append succeeded, so the file is there to be copied.
        let backup_path = backup.then(|| backup_path_for(&path));
        if let Some(target) = &backup_path {
            fs::copy(&path, target).map_err(|error| ConfigError::Io(error.to_string()))?;
        }
        fs::write(&path, &text).map_err(|error| ConfigError::Io(error.to_string()))?;

        return Ok(WriteOutcome {
            escalated: false,
            backup_path: backup_path.map(display),
        });
    }

    // Whether the config is even there is not knowable from here when the ESP
    // is root-only, so the privileged step reports back what it actually did.
    let backed_up = write_as_root(&path, &text, backup)?;

    Ok(WriteOutcome {
        escalated: true,
        backup_path: backed_up.then(|| display(backup_path_for(&path))),
    })
}

/// Copy the new text into place as root, reporting whether a backup was made.
///
/// The text goes to a temporary file the user owns and pkexec is handed only
/// paths, as positional arguments to a fixed script: nothing the config
/// contains is ever seen by the shell.
fn write_as_root(path: &Path, text: &str, backup: bool) -> Result<bool, ConfigError> {
    let staged = stage(text)?;

    let script = r#"
set -e
dest="$1"
src="$2"
if [ "$4" = "1" ] && [ -f "$dest" ]; then
    cp -f -- "$dest" "$dest$3"
    echo backed-up
fi
cat -- "$src" > "$dest"
"#;

    let output = Command::new("pkexec")
        .arg("/bin/sh")
        .arg("-c")
        .arg(script)
        .arg("sh")
        .arg(path)
        .arg(&staged)
        .arg(BACKUP_SUFFIX)
        .arg(if backup { "1" } else { "0" })
        .output();

    let _ = fs::remove_file(&staged);

    let output = output.map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => ConfigError::NoPkexec(
            "pkexec is not installed, so this config cannot be written without root.".into(),
        ),
        _ => ConfigError::Io(error.to_string()),
    })?;

    if !output.status.success() {
        return Err(escalation_error(output.status.code()));
    }

    Ok(String::from_utf8_lossy(&output.stdout).contains("backed-up"))
}

/// What pkexec's exit code means for the user.
pub fn escalation_error(code: Option<i32>) -> ConfigError {
    match code {
        Some(PKEXEC_NOT_AUTHORIZED) => {
            ConfigError::Cancelled("The authorization request was dismissed.".into())
        }
        Some(PKEXEC_FAILED_TO_RUN) => {
            ConfigError::NoPkexec("pkexec could not run as root.".into())
        }
        Some(code) => ConfigError::Io(format!("The privileged step exited with status {code}.")),
        None => ConfigError::Io("The privileged step was interrupted.".into()),
    }
}

/// Put the new text somewhere root can read it back from.
fn stage(text: &str) -> Result<PathBuf, ConfigError> {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|since| since.as_nanos())
        .unwrap_or_default();

    let staged = std::env::temp_dir().join(format!("limine-tweak-{}-{nanos}.conf", std::process::id()));

    let mut file =
        fs::File::create(&staged).map_err(|error| ConfigError::Io(error.to_string()))?;
    file.write_all(text.as_bytes())
        .map_err(|error| ConfigError::Io(error.to_string()))?;

    Ok(staged)
}

/// Only ever touch a Limine config.
///
/// The frontend is the only caller, but `write_config` ends up running as
/// root, so the target is checked here rather than trusted.
fn accept(path: &str) -> Result<PathBuf, ConfigError> {
    let path = PathBuf::from(path);

    if !path.is_absolute() || path.components().any(|part| part == Component::ParentDir) {
        return Err(ConfigError::Rejected(
            "The config path must be absolute and free of \"..\".".into(),
        ));
    }

    let name = path
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or_default();

    if !CONFIG_NAMES.contains(&name) {
        return Err(ConfigError::Rejected(format!(
            "{name} is not a Limine config file name."
        )));
    }
    Ok(path)
}

fn backup_path_for(path: &Path) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(BACKUP_SUFFIX);
    path.with_file_name(name)
}

/// Writability as this user, tested without changing the file.
fn is_writable(path: &Path) -> bool {
    fs::OpenOptions::new().append(true).open(path).is_ok()
}

fn display(path: PathBuf) -> String {
    path.to_string_lossy().into_owned()
}
