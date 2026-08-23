import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ConfigError,
  findConfigs,
  readConfig,
  unlockConfig,
  writeConfig,
  type ConfigFile,
  type ConfigLocation,
  type WriteOutcome,
} from "../../lib/configFile";
import {
  parseConfig,
  serializeConfig,
  validateConfig,
  type Diagnostic,
  type LimineConfig,
} from "../../lib/limine";

/** A config is probably there, but root is needed to even read it. */
export type ConfigStatus =
  | "detecting"
  | "empty"
  | "locked"
  | "loading"
  | "ready"
  | "failed";

export type ConfigFailure = {
  kind: string;
  message: string;
};

type ConfigContextValue = {
  status: ConfigStatus;

  /** Configs found on this machine, whether or not one is open. */
  locations: ConfigLocation[];
  path: string | null;

  /** Needs a password prompt to save. */
  needsRoot: boolean;
  text: string;
  config: LimineConfig;
  diagnostics: Diagnostic[];
  dirty: boolean;
  saving: boolean;
  error: ConfigFailure | null;
  lastSave: WriteOutcome | null;
  open: (path: string) => Promise<void>;

  /** Search and open as root, which costs one authorisation prompt. */
  unlock: (path?: string) => Promise<void>;
  reload: () => Promise<void>;

  /** Edit the config as text, which is what the raw editor does. */
  setText: (text: string) => void;

  /** Edit the config through the model, which is what every other page does. */
  apply: (config: LimineConfig) => void;
  save: () => Promise<void>;
  dismissError: () => void;
};

const ConfigContext = createContext<ConfigContextValue | null>(null);

export function useConfig(): ConfigContextValue {
  const value = useContext(ConfigContext);
  if (!value) throw new Error("useConfig must be used inside a ConfigProvider");
  return value;
}

function toFailure(error: unknown): ConfigFailure {
  if (error instanceof ConfigError) return { kind: error.kind, message: error.message };
  return { kind: "io", message: String(error) };
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConfigStatus>("detecting");
  const [locations, setLocations] = useState<ConfigLocation[]>([]);
  const [path, setPath] = useState<string | null>(null);
  const [needsRoot, setNeedsRoot] = useState(false);
  const [text, setTextState] = useState("");

  /** What is on disk, so an edit can be told apart from a fresh load. */
  const [savedText, setSavedText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ConfigFailure | null>(null);
  const [lastSave, setLastSave] = useState<WriteOutcome | null>(null);

  // Text is the single source of truth: the model is derived from it and every
  // structured edit is serialised straight back, so the two cannot drift.
  const config = useMemo(() => parseConfig(text), [text]);

  const diagnostics = useMemo(() => {
    return [...config.diagnostics, ...validateConfig(config)].sort(
      (left, right) => left.line - right.line,
    );
  }, [config]);

  /** Both ways in share everything after the read itself. */
  const load = useCallback(
    async (read: () => Promise<ConfigFile>, onDenied: () => void) => {
      setStatus("loading");
      setError(null);
      setLastSave(null);

      try {
        const file = await read();
        setPath(file.path);
        setNeedsRoot(!file.writable);
        setTextState(file.text);
        setSavedText(file.text);
        setStatus("ready");
      } catch (failure) {
        const problem = toFailure(failure);

        // Denied is not a dead end: the same file usually opens as root.
        if (problem.kind === "rejected" || problem.kind === "notFound") {
          onDenied();
          return;
        }
        setError(problem);
        setStatus("failed");
      }
    },
    [],
  );

  const open = useCallback(
    async (target: string) => {
      await load(
        () => readConfig(target),
        
        // Unreadable as this user means the ESP is root-only, not that the
        // config is missing.
        () => setStatus("locked"),
      );
    },
    [load],
  );

  const unlock = useCallback(
    async (target?: string) => {
      await load(
        () => unlockConfig(target),
        () => setStatus("empty"),
      );
    },
    [load],
  );

  // Look once on startup and open the likeliest config, so the app starts on
  // something real. A locked ESP stops here: unlocking it prompts for a
  // password, which is the user's call to make, not something to spring on
  // them at launch.
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const found = await findConfigs();
        if (cancelled) return;

        setLocations(found.locations);
        if (found.locations.length > 0) {
          await open(found.locations[0].path);
          return;
        }
        setStatus(found.locked ? "locked" : "empty");
      } catch (failure) {
        if (cancelled) return;
        setError(toFailure(failure));
        setStatus("failed");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  const reload = useCallback(async () => {
    if (!path) return;
    await (needsRoot ? unlock(path) : open(path));
  }, [needsRoot, open, path, unlock]);

  const setText = useCallback((next: string) => {
    setTextState(next);
    setLastSave(null);
  }, []);

  const apply = useCallback((next: LimineConfig) => {
    setTextState(serializeConfig(next));
    setLastSave(null);
  }, []);

  const save = useCallback(async () => {
    if (!path || saving) return;

    setSaving(true);
    setError(null);

    try {
      const outcome = await writeConfig(path, text);
      setSavedText(text);
      setLastSave(outcome);
      setNeedsRoot(outcome.escalated);
    } catch (failure) {
      setError(toFailure(failure));
    } finally {
      setSaving(false);
    }
  }, [path, saving, text]);

  const dismissError = useCallback(() => setError(null), []);

  const value = useMemo<ConfigContextValue>(
    () => ({
      status,
      locations,
      path,
      needsRoot,
      text,
      config,
      diagnostics,
      dirty: text !== savedText,
      saving,
      error,
      lastSave,
      open,
      unlock,
      reload,
      setText,
      apply,
      save,
      dismissError,
    }),
    [
      status,
      locations,
      path,
      needsRoot,
      text,
      config,
      diagnostics,
      savedText,
      saving,
      error,
      lastSave,
      open,
      unlock,
      reload,
      setText,
      apply,
      save,
      dismissError,
    ],
  );

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}
