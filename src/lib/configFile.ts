import { call } from "./ipc";

export type ConfigLocation = {
  path: string;
  writable: boolean;
  size: number;
};

export type Discovery = {
  locations: ConfigLocation[];
  locked: boolean;
};

export type ConfigFile = {
  path: string;
  text: string;
  writable: boolean;
};

export type WriteOutcome = {
  escalated: boolean;
  backupPath: string | null;
};

export function findConfigs(): Promise<Discovery> {
  return call<Discovery>("find_configs");
}

/** Search and open as root, in one authorization prompt. */
export function unlockConfig(path?: string): Promise<ConfigFile> {
  return call<ConfigFile>("unlock_config", { path: path ?? null });
}

export function readConfig(path: string): Promise<ConfigFile> {
  return call<ConfigFile>("read_config", { path });
}

/**
 * Suffix the backup copy gets, matching BACKUP_SUFFIX in config_file.rs.
 *
 * Only used to name the file before a write. What a save actually produced
 * comes back as the outcome's backupPath.
 */
const BACKUP_SUFFIX = ".ltgui.bak";

export function backupPathFor(path: string, stamp: string): string {
  return `${path}.${stamp}${BACKUP_SUFFIX}`;
}

/**
 * The date and time a backup is named after.
 *
 * Local time, since the name is there to be read. No colons or spaces: the
 * copy lands on the ESP, and FAT32 takes neither.
 */
export function backupStamp(when: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");

  const day = [when.getFullYear(), pad(when.getMonth() + 1), pad(when.getDate())];
  const time = [when.getHours(), when.getMinutes(), when.getSeconds()].map(pad);

  return `${day.join("-")}_${time.join("")}`;
}

/**
 * Save the config.
 *
 * `backup` is the stamp to name the copy after, or null to skip it: taking
 * one is a per-session decision, not a per-save one. `requireFallback`
 * refuses the write unless an un-enrolled loader is on the boot partition to
 * recover with, which only matters where the config hash is enrolled.
 * Nothing is touched when that check fails.
 */
export function writeConfig(
  path: string,
  text: string,
  backup: string | null,
  requireFallback: boolean,
): Promise<WriteOutcome> {
  return call<WriteOutcome>("write_config", {
    path,
    text,
    backup,
    requireFallback,
  });
}
