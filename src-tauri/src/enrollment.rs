use std::fs;
use std::path::Path;
use std::process::Command;

use serde::Serialize;

use crate::config_file::{escalation_error, ConfigError, FALLBACK_SOURCE};

/// The setting that makes a system enroll the config hash into the bootloader.
const SETTING: &str = "ENABLE_ENROLL_LIMINE_CONFIG";

/// Only this file counts.
///
/// `/etc/limine-entry-tool.conf` documents the option but its value is ignored:
/// limine-common-functions blanks the variable before sourcing that file, and
/// says to copy the option into `/etc/default/limine` to enable it.
const SETTING_FILE: &str = "/etc/default/limine";

/// Distro helpers that redo the enrollment properly, best first.
///
/// Composing a `limine enroll-config` call here would mean writing to the
/// bootloader binary on our own guess of its path, so the distro's own script
/// is used when there is one.
const HELPERS: &[&str] = &[
    "/usr/bin/limine-enroll-config",
    "/etc/boot/hooks/post.d/90-limine-enroll-config",
];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Enrollment {
    /// This system pins the config's hash inside the bootloader.
    enabled: bool,
    /// The file the setting was read from, when it is set at all.
    source: Option<String>,
    /// Helper that can redo the enrollment after a save.
    helper: Option<String>,

    /// The loader a fallback is checked against, when this system ships one.
    ///
    /// Without it there is nothing to compare against, so a save cannot be
    /// held back for want of a fallback and the user has to be told as much.
    fallback_reference: Option<String>,
}

/// Whether saving the config here would leave its enrolled hash stale.
///
/// When a hash is enrolled, Limine checks the config against it at boot and,
/// unless `hash_mismatch_panic` is off, refuses a config that has changed. So
/// an edit made outside the distro tooling has to be followed by a re-enroll.
#[tauri::command]
pub fn inspect_enrollment() -> Enrollment {
    let enabled = reads_yes(Path::new(SETTING_FILE));

    Enrollment {
        enabled,
        source: enabled.then(|| SETTING_FILE.to_string()),
        helper: HELPERS
            .iter()
            .find(|helper| Path::new(helper).is_file())
            .map(|helper| helper.to_string()),
        fallback_reference: Path::new(FALLBACK_SOURCE)
            .is_file()
            .then(|| FALLBACK_SOURCE.to_string()),
    }
}

/// Run the distro helper that re-enrolls the config hash.
#[tauri::command]
pub fn reenroll_config() -> Result<(), ConfigError> {
    let Some(helper) = HELPERS.iter().find(|helper| Path::new(helper).is_file()) else {
        return Err(ConfigError::NotFound(
            "No helper for re-enrolling the config hash is installed.".into(),
        ));
    };

    let status = Command::new("pkexec")
        .arg(helper)
        .status()
        .map_err(|error| match error.kind() {
            std::io::ErrorKind::NotFound => {
                ConfigError::NoPkexec("pkexec is not installed.".into())
            }
            _ => ConfigError::Io(error.to_string()),
        })?;

    if status.success() {
        return Ok(());
    }
    Err(escalation_error(status.code()))
}

/// True when the setting reads yes the way Limine itself reads it.
///
/// `load_key_value_config` in limine-common-functions exports every match as
/// it goes, so the last assignment in the file wins, and `enroll_config`
/// compares the value against `yes` exactly. Matching that bug for bug is the
/// point here: this has to report what Limine will do, not what a line looks
/// like it meant.
fn reads_yes(path: &Path) -> bool {
    let Ok(text) = fs::read_to_string(path) else {
        return false;
    };

    let mut enabled = false;
    for line in text.lines() {
        let Some(value) = assignment(line) else {
            continue;
        };
        enabled = value == "yes";
    }
    enabled
}

/// The value this line gives the setting, if it assigns one at all.
///
/// Only whitespace ahead of the value is dropped, and at most one pair of
/// double quotes, which is all the shell parser does. A trailing space really
/// does stop Limine from enrolling, so it has to stop this from saying it will.
fn assignment(line: &str) -> Option<&str> {
    // A comment cannot reach the name, and a longer name that merely starts
    // the same has something other than = after it.
    let rest = line.trim_start().strip_prefix(SETTING)?;
    let value = rest.trim_start().strip_prefix('=')?.trim_start();

    let value = value.strip_suffix('"').unwrap_or(value);
    Some(value.strip_prefix('"').unwrap_or(value))
}
