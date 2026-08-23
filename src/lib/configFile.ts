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

export function writeConfig(
  path: string,
  text: string,
  backup = true,
): Promise<WriteOutcome> {
  return call<WriteOutcome>("write_config", { path, text, backup });
}
