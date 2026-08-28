import { Alert, Button, Modal } from "react-bootstrap";
import { backupPathFor } from "../../lib/configFile";

/**
 * Asked before the first save of a session.
 *
 * The config on disk at this point is the one the machine booted from, which
 * makes it the copy worth keeping. Later saves in the same session reuse it
 * rather than overwrite it, so a run of edits cannot bury the working config.
 */
export function BackupPrompt({
  show,
  path,
  stamp,
  enrolled,
  canCheckFallback,
  onAnswer,
  onCancel,
}: {
  show: boolean;
  path: string | null;

  /** Date and time the copy is named after. */
  stamp: string;

  /** This system pins the config's hash inside the bootloader. */
  enrolled: boolean;

  /** Whether a fallback loader can be recognized on this system at all. */
  canCheckFallback: boolean;
  onAnswer: (backup: boolean) => void;
  onCancel: () => void;
}) {
  return (
    <Modal show={show} onHide={onCancel} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h6">Keep a copy of this config?</Modal.Title>
      </Modal.Header>

      <Modal.Body>
        <p className="small">
          This is the first change to {path ?? "the config"} since the app
          opened. The config as it stands now can be copied next to it first:
        </p>

        <p className="small">
          <code>{path ? backupPathFor(path, stamp) : ""}</code>
        </p>

        <p className="small text-body-secondary">
          If the machine stops booting, that copy can be put back by hand from a
          live USB. The name carries the date and time, so it sits alongside the
          copies from earlier sessions rather than replacing them. It is taken
          once, so the rest of this session's changes will not overwrite it, and
          you will be asked again the next time the app opens.
        </p>

        {enrolled && (
          <Alert variant="warning" className="small mb-0">
            This system enrolls the config's hash into the bootloader, so the
            new hash is enrolled as part of saving.{" "}
            {canCheckFallback
              ? "Nothing is written unless an un-enrolled fallback loader is there to recover with."
              : "No reference loader is installed here, so whether a fallback exists cannot be checked."}
          </Alert>
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onCancel}>
          Cancel
        </Button>

        <Button variant="outline-danger" onClick={() => onAnswer(false)}>
          Save without a copy
        </Button>

        <Button variant="primary" onClick={() => onAnswer(true)}>
          Copy, then save
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
