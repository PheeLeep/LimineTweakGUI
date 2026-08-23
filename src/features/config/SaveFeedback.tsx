import { Alert, Button, Spinner } from "react-bootstrap";
import { useConfig } from "./ConfigProvider";

/** Outcome of the last save, shared by every page that can write the config. */
export function SaveFeedback() {
  const {
    dirty,
    error,
    lastSave,
    enrollment,
    needsReenroll,
    reenrolling,
    reenroll,
    dismissError,
  } = useConfig();

  return (
    <>
      {error && (
        <Alert variant="danger" dismissible onClose={dismissError} className="mb-2">
          <span className="fw-semibold">
            {error.kind === "cancelled" ? "Not saved." : "That did not work."}
          </span>{" "}
          {error.message}
        </Alert>
      )}

      {needsReenroll && <ReenrollWarning
        helper={enrollment?.helper ?? null}
        busy={reenrolling}
        onReenroll={() => void reenroll()}
      />}

      {lastSave && !dirty && !needsReenroll && (
        <Alert variant="success" className="mb-2">
          Saved{lastSave.escalated ? " as root" : ""}.
          {lastSave.backupPath && ` The previous config is at ${lastSave.backupPath}.`}
        </Alert>
      )}
    </>
  );
}

/**
 * Shown while the bootloader still holds the hash of the previous config.
 *
 * Limine compares the config against that hash at boot, so leaving it stale
 * is what turns an edit here into a machine that will not boot.
 */
function ReenrollWarning({
  helper,
  busy,
  onReenroll,
}: {
  helper: string | null;
  busy: boolean;
  onReenroll: () => void;
}) {
  return (
    <Alert variant="warning" className="mb-2">
      <Alert.Heading className="h6">The bootloader needs the new hash.</Alert.Heading>
      <p className="small">
        This system enrolls the config's hash into Limine, and the config just
        changed. Until the hash is enrolled again, Limine sees a config it does not
        recognize.
      </p>

      {helper ? (
        <Button variant="warning" size="sm" onClick={onReenroll} disabled={busy}>
          {busy && <Spinner animation="border" size="sm" aria-hidden="true" />}
          Enroll the new hash
        </Button>
      ) : (
        <p className="small mb-0">
          No helper for this was found, so run your distribution's Limine update
          command before rebooting.
        </p>
      )}
    </Alert>
  );
}
