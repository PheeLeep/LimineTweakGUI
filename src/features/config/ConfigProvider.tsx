import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { BackupPrompt } from "./BackupPrompt";
import { CloseGuard } from "./CloseGuard";
import { ConfigError } from "../../lib/ipc";
import {
  inspectEnrollment,
  reenrollConfig,
  type Enrollment,
} from "../../lib/enrollment";
import {
  backupStamp,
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

/**
 * Where the backup question stands for the config that is open.
 *
 * Asked once, then left alone: the answer covers every save until the app
 * closes or another config is opened.
 */
type BackupState = "unasked" | "taken" | "declined";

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

  /** Where this session's copy of the original config went, if one was made. */
  backupPath: string | null;
  /** Whether this system pins the config's hash inside the bootloader. */
  enrollment: Enrollment | null;
  reenrolling: boolean;
  /** True once a save has left the enrolled hash stale. */
  needsReenroll: boolean;
  open: (path: string) => Promise<void>;

  /** Search and open as root, which costs one authorization prompt. */
  unlock: (path?: string) => Promise<void>;
  reload: () => Promise<void>;

  /** Edit the config as text, which is what the raw editor does. */
  setText: (text: string) => void;

  /** Edit the config through the model, which is what every other page does. */
  apply: (config: LimineConfig) => void;
  save: () => Promise<void>;

  /** Save with the fallback check waived, after being told what that costs. */
  saveAnyway: () => void;

  /** Put back the last config the bootloader accepts. */
  rollback: () => Promise<void>;
  /** Redo the enrollment so the bootloader accepts the saved config. */
  reenroll: () => Promise<void>;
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
  const [backupState, setBackupState] = useState<BackupState>("unasked");
  const [backupPath, setBackupPath] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  /** Date and time the session's copy is named after. */
  const [stamp, setStamp] = useState("");

  /** The text whose hash the bootloader currently accepts. */
  const [enrolledText, setEnrolledText] = useState("");

  /** Set when the user chose to save without a fallback to recover with. */
  const [fallbackOverride, setFallbackOverride] = useState(false);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [reenrolling, setReenrolling] = useState(false);
  const [needsReenroll, setNeedsReenroll] = useState(false);

  // Text is the single source of truth: the model is derived from it and every
  // structured edit is serialized straight back, so the two cannot drift.
  const config = useMemo(() => parseConfig(text), [text]);

  const diagnostics = useMemo(() => {
    return [...config.diagnostics, ...validateConfig(config)].sort(
      (left, right) => left.line - right.line,
    );
  }, [config]);

  // Read inside load, which has to stay stable for the startup effect.
  const openedPath = useRef<string | null>(null);

  /** Both ways in share everything after the read itself. */
  const load = useCallback(
    async (read: () => Promise<ConfigFile>, onDenied: () => void) => {
      setStatus("loading");
      setError(null);
      setLastSave(null);

      try {
        const file = await read();

        // Another config has its own backup to answer for.
        if (openedPath.current !== file.path) {
          setBackupState("unasked");
          setBackupPath(null);
        }
        openedPath.current = file.path;

        setPath(file.path);
        setNeedsRoot(!file.writable);
        setTextState(file.text);
        setSavedText(file.text);

        // What is on disk is what the machine booted, so it is what the
        // enrolled hash was taken from.
        setEnrolledText(file.text);
        setNeedsReenroll(false);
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

  // Reading a setting file costs nothing and needs no password, so it happens
  // up front rather than in the middle of a save.
  useEffect(() => {
    let cancelled = false;

    void inspectEnrollment()
      .then((found) => {
        if (!cancelled) setEnrollment(found);
      })
      .catch(() => {
        // Not knowing is the same as not enrolled for what the UI does here.
      });

    return () => {
      cancelled = true;
    };
  }, []);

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

  /** Only demanded where a stale hash would actually stop the machine. */
  const gate = enrollment?.enabled === true && !fallbackOverride;

  /**
   * Put text on disk and leave the bootloader agreeing with it.
   *
   * The enroll is part of the save rather than a button afterwards: between
   * the two the machine will not boot, and that window must not be something
   * the user can walk away from.
   */
  const write = useCallback(
    async (value: string, backup: string | null, requireFallback: boolean) => {
      if (!path || saving) return;

      setSaving(true);
      setError(null);

      try {
        const outcome = await writeConfig(path, value, backup, requireFallback);
        setTextState(value);
        setSavedText(value);
        setLastSave(outcome);
        setNeedsRoot(outcome.escalated);
        if (outcome.backupPath) setBackupPath(outcome.backupPath);

        // Only a write that landed settles the question. A dismissed password
        // prompt leaves the disk alone, so there is still nothing to fall back
        // on and the next attempt should ask again.
        setBackupState((current) => {
          if (current !== "unasked") return current;
          return outcome.backupPath ? "taken" : "declined";
        });

        // Putting back the text the bootloader already accepts needs no
        // enroll: the pair matches again the moment it lands.
        if (value === enrolledText) {
          setNeedsReenroll(false);
          return;
        }

        if (!enrollment?.enabled) return;

        try {
          await reenrollConfig();
          setEnrolledText(value);
          setNeedsReenroll(false);
        } catch (failure) {
          // Written but not enrolled is the state that does not boot, so it
          // is reported as an error rather than a note.
          setNeedsReenroll(true);
          setError(toFailure(failure));
        }
      } catch (failure) {
        setError(toFailure(failure));
      } finally {
        setSaving(false);
      }
    },
    [enrolledText, enrollment, path, saving],
  );

  const save = useCallback(async () => {
    if (!path || saving) return;

    // The first change of the session is the one worth stopping at: the config
    // still on disk is the one that booted this machine.
    if (backupState === "unasked") {
      // Fixed now so the prompt can name the file it is offering to write.
      setStamp(backupStamp());
      setAsking(true);
      return;
    }
    await write(text, null, gate);
  }, [backupState, gate, path, saving, text, write]);

  const answerBackup = useCallback(
    (backup: boolean) => {
      setAsking(false);
      void write(text, backup ? stamp : null, gate);
    },
    [gate, stamp, text, write],
  );

  /** Save with the fallback check waived, which the user has to ask for. */
  const saveAnyway = useCallback(() => {
    setFallbackOverride(true);
    setError(null);

    if (backupState === "unasked") {
      setStamp(backupStamp());
      setAsking(true);
      return;
    }
    void write(text, null, false);
  }, [backupState, text, write]);

  /**
   * Put back the last config the bootloader accepts.
   *
   * Worth having when the enroll failed: the hash on disk is stale, but the
   * one still inside the bootloader matches this text, so writing it is a
   * complete undo without touching the bootloader at all.
   */
  const rollback = useCallback(async () => {
    await write(enrolledText, null, false);
  }, [enrolledText, write]);

  const reenroll = useCallback(async () => {
    if (reenrolling) return;

    setReenrolling(true);
    setError(null);

    try {
      await reenrollConfig();

      // The helper hashes the file on disk, which is the last text saved.
      setEnrolledText(savedText);
      setNeedsReenroll(false);
    } catch (failure) {
      setError(toFailure(failure));
    } finally {
      setReenrolling(false);
    }
  }, [reenrolling, savedText]);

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
      backupPath,
      enrollment,
      reenrolling,
      needsReenroll,
      open,
      unlock,
      reload,
      setText,
      apply,
      save,
      saveAnyway,
      rollback,
      reenroll,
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
      backupPath,
      enrollment,
      reenrolling,
      needsReenroll,
      open,
      unlock,
      reload,
      setText,
      apply,
      save,
      saveAnyway,
      rollback,
      reenroll,
      dismissError,
    ],
  );

  // Kept here rather than on a page, so every save button asks the same way.
  return (
    <ConfigContext.Provider value={value}>
      {children}

      <BackupPrompt
        show={asking}
        path={path}
        stamp={stamp}
        enrolled={enrollment?.enabled ?? false}
        canCheckFallback={enrollment?.fallbackReference != null}
        onAnswer={answerBackup}
        onCancel={() => setAsking(false)}
      />

      <CloseGuard stale={needsReenroll} />
    </ConfigContext.Provider>
  );
}
