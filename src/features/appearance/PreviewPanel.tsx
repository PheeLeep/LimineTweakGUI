import { useEffect, useState } from "react";
import { Button, Modal, Spinner } from "react-bootstrap";
import { Image as ImageIcon, Maximize2 } from "lucide-react";
import { useConfig } from "../config/ConfigProvider";
import { getValue } from "../../lib/limine";
import { espRootOf, readImage, resolveOnEsp } from "../../lib/media";
import { BootPreview } from "./BootPreview";

/**
 * The preview, with the wallpaper and a full screen view.
 *
 * The wallpaper is fetched only when asked for: on a normal ESP it takes root
 * to read, and a password prompt for opening a settings page would be rude.
 * Once fetched it is remembered, so changing colors does not ask again.
 */
export function PreviewPanel() {
  const { config, path } = useConfig();
  const [wallpaper, setWallpaper] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  const espRoot = espRootOf(path);
  const configured = getValue(config.preamble, ["wallpaper"]);
  const resolved = configured ? resolveOnEsp(configured, espRoot) : null;

  // A different wallpaper means what was loaded no longer applies.
  useEffect(() => {
    setWallpaper(null);
    setError(null);
  }, [configured]);

  const load = () => {
    if (!resolved) return;

    setLoading(true);
    setError(null);

    void readImage(resolved)
      .then(setWallpaper)
      .catch((failure: Error) => setError(failure.message))
      .finally(() => setLoading(false));
  };

  return (
    <section className="preview">
      <div className="preview__bar">
        <span className="preview__label">Preview</span>

        {configured && !wallpaper && (
          <Button
            variant="link"
            size="sm"
            className="preview__action"
            onClick={load}
            disabled={loading || !resolved}
            title={
              resolved
                ? "Read the wallpaper from the boot partition"
                : "Only a wallpaper on the boot partition can be shown here"
            }
          >
            {loading ? (
              <Spinner animation="border" size="sm" aria-hidden="true" />
            ) : (
              <ImageIcon className="icon-sm" aria-hidden="true" />
            )}
            Show wallpaper (requires root)
          </Button>
        )}

        <Button
          variant="link"
          size="sm"
          className="preview__action"
          onClick={() => setExpanded(true)}
          title="Fill the window"
        >
          <Maximize2 className="icon-sm" aria-hidden="true" />
          Full screen
        </Button>
      </div>

      {error && <p className="preview__error">{error}</p>}

      <BootPreview wallpaper={wallpaper} />

      <Modal show={expanded} onHide={() => setExpanded(false)} fullscreen>
        <Modal.Header closeButton>
          <Modal.Title className="h6">Boot menu preview</Modal.Title>
        </Modal.Header>
        <Modal.Body className="preview__stage">
          <BootPreview wallpaper={wallpaper} />
        </Modal.Body>
      </Modal>
    </section>
  );
}
