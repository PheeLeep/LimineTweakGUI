import { invoke } from "@tauri-apps/api/core";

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

export type ConfigErrorKind =
  | "notFound"
  | "rejected"
  | "cancelled"
  | "noPkexec"
  | "io";

export class ConfigError extends Error {
  readonly kind: ConfigErrorKind;

  constructor(kind: ConfigErrorKind, message: string) {
    super(message);
    this.name = "ConfigError";
    this.kind = kind;
  }
}

const ERROR_KINDS: ConfigErrorKind[] = [
  "notFound",
  "rejected",
  "cancelled",
  "noPkexec",
  "io",
];

/** Rust rejects with `{ kind, message }`, anything else is a surprise. */
function toConfigError(raw: unknown): ConfigError {
  if (raw && typeof raw === "object" && "kind" in raw) {
    const { kind, message } = raw as { kind: unknown; message?: unknown };
    if (typeof kind === "string" && (ERROR_KINDS as string[]).includes(kind)) {
      return new ConfigError(
        kind as ConfigErrorKind,
        typeof message === "string" ? message : "The command failed.",
      );
    }
  }
  return new ConfigError("io", String(raw));
}

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw toConfigError(error);
  }
}

export function findConfigs(): Promise<Discovery> {
  return call<Discovery>("find_configs");
}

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
