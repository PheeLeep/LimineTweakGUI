import { invoke } from "@tauri-apps/api/core";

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

/** Every call into Rust, with its rejection turned into a ConfigError. */
export async function call<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw toConfigError(error);
  }
}
