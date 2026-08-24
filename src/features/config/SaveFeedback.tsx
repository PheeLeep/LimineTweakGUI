import { Alert, Button, Spinner } from "react-bootstrap";
import { useConfig } from "./ConfigProvider";

/** Outcome of the last save, shared by every page that can write the config. */
export function SaveFeedback() {
  const {
    dirty,
    error,
    lastSave,
    backupPath,
    enrollment,
    needsReenroll,
    reenrolling,
    saving,
    reenroll,
    rollback,
    saveAnyway,
    dismissError,
  } = useConfig();

  const blocked = error?.kind === "noFallback";

  return (
    <>
      {blocked && error && (
        <NoFallbackWarning
          message={error.message}
          busy={saving}
          onOverride={saveAnyway}
          onDismiss={dismissError}
        />
      )}

      {/* A stale hash follows a write that landed, so "not saved" would be
          the wrong story. The warning below carries the reason instead. */}
      {error && !blocked && !needsReenroll && (
        <Alert variant="danger" dismissible onClose={dismissError} className="mb-2">
          <span className="fw-semibold">
            {error.kind === "cancelled" ? "Not saved." : "That did not work."}
          </span>{" "}
          {error.message}
        </Alert>
      )}

      {needsReenroll && <ReenrollWarning
        helper={enrollment?.helper ?? null}
        reason={error?.message ?? null}
        busy={reenrolling || saving}
        onReenroll={() => void reenroll()}
        onRollback={() => void rollback()}
      />}

      {lastSave && !dirty && !needsReenroll && (
        <Alert variant="success" className="mb-2">
          Saved{lastSave.escalated ? " as root" : ""}
          {enrollment?.enabled ? " and enrolled" : ""}.
          {backupPath && ` The config from before this session is at ${backupPath}.`}
        </Alert>
      )}
    </>
  );
}

/**
 * Shown when the save was refused for want of a way back.
 *
 * Enrolling the hash is what makes a bad config unbootable, and the fallback
 * loader is the only thing that makes it recoverable from the machine itself.
 * Saving without one is allowed, but not by accident.
 */
function NoFallbackWarning({
  message,
  busy,
  onOverride,
  onDismiss,
}: {
  message: string;
  busy: boolean;
  onOverride: () => void;
  onDismiss: () => void;
}) {
  return (
    <Alert variant="danger" className="mb-2">
      <Alert.Heading className="h6">Nothing was saved.</Alert.Heading>
      <p className="small">{message}</p>

      <p className="small">
        Run <code>limine-install --fallback</code> to put one in place, then try
        again. Saving without it means a config the bootloader rejects can only
        be repaired from another machine.
      </p>

      <Button variant="outline-secondary" size="sm" onClick={onDismiss} className="me-2">
        Leave it alone
      </Button>

      <Button variant="outline-danger" size="sm" onClick={onOverride} disabled={busy}>
        Save without a fallback
      </Button>
    </Alert>
  );
}

/**
 * Shown while the bootloader still holds the hash of the previous config.
 *
 * Limine compares the config against that hash at boot, so leaving it stale
 * is what turns an edit here into a machine that will not boot. Saving
 * enrolls the new hash on its own, so getting here means that step failed.
 */
function ReenrollWarning({
  helper,
  reason,
  busy,
  onReenroll,
  onRollback,
}: {
  helper: string | null;

  /** Why the enroll did not happen, when something said so. */
  reason: string | null;
  busy: boolean;
  onReenroll: () => void;
  onRollback: () => void;
}) {
  return (
    <Alert variant="warning" className="mb-2">
      <Alert.Heading className="h6">The bootloader needs the new hash.</Alert.Heading>
      <p className="small">
        The config was saved but its hash was not enrolled, so Limine sees a
        config it does not recognize. {reason}
      </p>

      <p className="small">
        Putting the previous config back is the other way out: the bootloader
        already accepts it, so nothing has to be enrolled for the machine to
        boot.
      </p>

      {helper ? (
        <Button variant="warning" size="sm" onClick={onReenroll} disabled={busy} className="me-2">
          {busy && <Spinner animation="border" size="sm" aria-hidden="true" />}
          Enroll the new hash
        </Button>
      ) : (
        <p className="small">
          No helper for this was found, so run your distribution's Limine update
          command before rebooting.
        </p>
      )}

      <Button variant="outline-secondary" size="sm" onClick={onRollback} disabled={busy}>
        Put the previous config back
      </Button>
    </Alert>
  );
}
