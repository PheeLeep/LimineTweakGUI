import { useEffect, useState } from "react";
import { Alert, Button, Form, ListGroup, Modal, Spinner } from "react-bootstrap";
import { indexImages } from "../../lib/media";

type Props = {
  show: boolean;

  /** Where to look, which is the partition the config was loaded from. */
  espRoot: string;
  onClose: () => void;

  /** Given the path as Limine would write it. */
  onPick: (liminePath: string) => void;
};

/**
 * Images on the boot partition, listed in one go.
 *
 * The listing needs root on a normal ESP, so it happens once when the picker
 * opens rather than per directory, which would ask for a password on every
 * click through a tree.
 */
export function WallpaperPicker({ show, espRoot, onClose, onPick }: Props) {
  const [paths, setPaths] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (!show) return;

    let cancelled = false;
    setLoading(true);
    setError(null);

    void indexImages(espRoot)
      .then((found) => {
        if (!cancelled) setPaths(found.paths);
      })
      .catch((failure: Error) => {
        if (!cancelled) setError(failure.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [espRoot, show]);

  const shown = paths.filter((path) =>
    path.toLowerCase().includes(filter.trim().toLowerCase()),
  );

  return (
    <Modal show={show} onHide={onClose} size="lg" scrollable>
      <Modal.Header closeButton>
        <Modal.Title className="h6">Images on {espRoot}</Modal.Title>
      </Modal.Header>

      <Modal.Body>
        {loading && (
          <div className="config-state">
            <Spinner animation="border" role="status" aria-hidden="true" />
            <p className="config-state__body mb-0">Looking for images.</p>
          </div>
        )}

        {error && <Alert variant="danger">{error}</Alert>}

        {!loading && !error && (
          <>
            <Form.Control
              type="search"
              placeholder="Filter by name"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              className="mb-2"
            />

            {shown.length === 0 ? (
              <p className="text-body-secondary small mb-0">
                No images were found here. Limine can only read what is on the boot.
              </p>
            ) : (
              <ListGroup>
                {shown.map((path) => (
                  <ListGroup.Item
                    key={path}
                    action
                    onClick={() => {
                      onPick(toLiminePath(path, espRoot));
                      onClose();
                    }}
                  >
                    <code>{path.replace(espRoot, "") || path}</code>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            )}
          </>
        )}
      </Modal.Body>

      <Modal.Footer>
        <Button variant="outline-secondary" onClick={onClose}>
          Cancel
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

/** An absolute path written the way Limine reads it. */
function toLiminePath(path: string, espRoot: string): string {
  const relative = path.startsWith(espRoot) ? path.slice(espRoot.length) : path;
  return `boot():${relative.startsWith("/") ? relative : `/${relative}`}`;
}
