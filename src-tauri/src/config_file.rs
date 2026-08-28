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

/// How long a backup stamp may be, well past a date and a time.
const MAX_STAMP: usize = 32;

/// Exit codes pkexec uses for a dismissed dialog and for a failed launch.
const PKEXEC_NOT_AUTHORIZED: i32 = 126;
const PKEXEC_FAILED_TO_RUN: i32 = 127;

/// What the privileged script exits with when it found no usable fallback.
const NO_FALLBACK: i32 = 3;

/// Partition roots a Limine install lives on, longest first so that
/// `/boot/efi` is not mistaken for `/boot`.
const ESP_ROOTS: &[&str] = &["/boot/efi", "/efi", "/boot"];

/// Where `limine-install` puts the fallback loader on an ESP.
const FALLBACK_TAIL: &str = "EFI/BOOT/BOOTX64.EFI";

/// The package's own loader, which the fallback is copied from untouched.
///
/// A fallback that still matches this byte for byte carries no enrolled hash,
/// so it boots a config the enrolled loader would refuse. That is the whole
/// recovery path for `ENABLE_ENROLL_LIMINE_CONFIG`.
pub const FALLBACK_SOURCE: &str = "/usr/share/limine/BOOTX64.EFI";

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

    /// Nothing was written: this system enrolls the config hash and no
    /// un-enrolled loader was found to recover with.
    NoFallback(String),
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
///
/// `require_fallback` refuses the write outright unless an un-enrolled loader
/// is there to boot from. On a system that enrolls the config hash, a save
/// with no fallback is what the Limine documentation warns will leave an
/// unbootable machine, so the check happens before anything is touched.
///
/// `backup` carries the stamp the copy is named after, or nothing to skip it.
#[tauri::command]
pub fn write_config(
    path: String,
    text: String,
    backup: Option<String>,
    require_fallback: bool,
) -> Result<WriteOutcome, ConfigError> {
    let path = accept(&path)?;
    let gate = require_fallback && Path::new(FALLBACK_SOURCE).is_file();

    let backup_path = match &backup {
        Some(stamp) => Some(backup_path_for(&path, accept_stamp(stamp)?)),
        None => None,
    };

    if is_writable(&path) {
        if gate && !fallback_is_pristine() {
            return Err(no_fallback());
        }

        // Opening for append succeeded, so the file is there to be copied.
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
    let backed_up = write_as_root(&path, &text, backup_path.as_deref(), gate)?;

    Ok(WriteOutcome {
        escalated: true,
        backup_path: backed_up.then(|| backup_path.map(display)).flatten(),
    })
}

/// Every place a fallback loader could sit, across the usual ESP roots.
///
/// All of them are tried rather than only the one holding the config: a
/// separate `/boot` and ESP is a normal layout, and a fallback anywhere is
/// still something the firmware can boot.
fn fallback_candidates() -> Vec<PathBuf> {
    ESP_ROOTS
        .iter()
        .map(|root| Path::new(root).join(FALLBACK_TAIL))
        .collect()
}

/// True when some fallback loader still matches the package's own copy.
fn fallback_is_pristine() -> bool {
    let Ok(reference) = fs::read(FALLBACK_SOURCE) else {
        return false;
    };

    fallback_candidates()
        .iter()
        .any(|candidate| fs::read(candidate).is_ok_and(|found| found == reference))
}

/// Why the gate refused, said in terms of what the user can go and fix.
///
/// A fallback left behind by an older Limine fails this too. That is worth
/// treating the same: a loader that no longer matches the installed version
/// is not something to find out about while trying to recover with it.
fn no_fallback() -> ConfigError {
    ConfigError::NoFallback(format!(
        "This system enrolls the config hash into the bootloader, and the boot partition \
         has no un-enrolled fallback loader at {FALLBACK_TAIL} matching the installed \
         Limine. It is either missing or left over from an older version. Without one, a \
         config the bootloader rejects cannot be recovered from this machine."
    ))
}

/// Copy the new text into place as root, reporting whether a backup was made.
///
/// The text goes to a temporary file the user owns and pkexec is handed only
/// paths, as positional arguments to a fixed script: nothing the config
/// contains is ever seen by the shell.
fn write_as_root(
    path: &Path,
    text: &str,
    backup: Option<&Path>,
    gate: bool,
) -> Result<bool, ConfigError> {
    let staged = stage(text)?;

    // The fallback check comes first so that a machine with no way back keeps
    // the config it has. Nothing after the check can fail without set -e
    // stopping the rest.
    let script = r#"
set -e
dest="$1"
src="$2"
copy="$3"
reference="$4"
gate="$5"
shift 5

if [ "$gate" = "1" ]; then
    usable=0
    for candidate in "$@"; do
        if cmp -s -- "$candidate" "$reference"; then
            usable=1
            break
        fi
    done
    if [ "$usable" = "0" ]; then
        exit 3
    fi
fi

if [ -n "$copy" ] && [ -f "$dest" ]; then
    cp -f -- "$dest" "$copy"
    echo backed-up
fi
cat -- "$src" > "$dest"
"#;

    let mut command = Command::new("pkexec");
    command
        .arg("/bin/sh")
        .arg("-c")
        .arg(script)
        .arg("sh")
        .arg(path)
        .arg(&staged)
        .arg(backup.unwrap_or(Path::new("")))
        .arg(FALLBACK_SOURCE)
        .arg(if gate { "1" } else { "0" });

    for candidate in fallback_candidates() {
        command.arg(candidate);
    }

    let output = command.output();
    let _ = fs::remove_file(&staged);

    let output = output.map_err(|error| match error.kind() {
        std::io::ErrorKind::NotFound => ConfigError::NoPkexec(
            "pkexec is not installed, so this config cannot be written without root.".into(),
        ),
        _ => ConfigError::Io(error.to_string()),
    })?;

    if output.status.code() == Some(NO_FALLBACK) {
        return Err(no_fallback());
    }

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

/// The copy is stamped rather than rotated, so one session cannot bury the
/// backup another one took.
fn backup_path_for(path: &Path, stamp: &str) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".{stamp}{BACKUP_SUFFIX}"));
    path.with_file_name(name)
}

/// A stamp only ever becomes part of a file name, and that name is handed to
/// a root shell, so nothing but plain date and time characters is allowed.
fn accept_stamp(stamp: &str) -> Result<&str, ConfigError> {
    let plain = stamp
        .chars()
        .all(|part| part.is_ascii_alphanumeric() || part == '-' || part == '_');

    if stamp.is_empty() || stamp.len() > MAX_STAMP || !plain {
        return Err(ConfigError::Rejected(
            "That is not a usable name for a backup.".into(),
        ));
    }
    Ok(stamp)
}

/// Writability as this user, tested without changing the file.
fn is_writable(path: &Path) -> bool {
    fs::OpenOptions::new().append(true).open(path).is_ok()
}

fn display(path: PathBuf) -> String {
    path.to_string_lossy().into_owned()
}
