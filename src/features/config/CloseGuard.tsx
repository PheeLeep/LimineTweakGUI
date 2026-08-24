import { useEffect, useState } from "react";
import { Button, Modal } from "react-bootstrap";
import { appWindow } from "../../lib/appWindow";

/**
 * Holds the window open while the bootloader would reject the saved config.
 *
 * This is the one state the app can leave a machine in that does not boot, so
 * closing on it has to be a deliberate act rather than a stray click.
 */
export function CloseGuard({ stale }: { stale: boolean }) {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const listening = appWindow.onCloseRequested((event) => {
      if (!stale) return;
      event.preventDefault();
      setAsking(true);
    });

    return () => {
      void listening.then((stop) => stop());
    };
  }, [stale]);

  return (
    <Modal show={asking} onHide={() => setAsking(false)} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h6">The bootloader still has the old hash.</Modal.Title>
      </Modal.Header>

      <Modal.Body>
        <p className="small">
          The config was saved but its hash was not enrolled, so Limine will
          refuse to boot it. Closing now leaves the machine that way.
        </p>

        <p className="small mb-0 text-body-secondary">
          If it does not start, pick the fallback loader in the firmware boot
          menu, the entry for <code>EFI/BOOT/BOOTX64.EFI</code>. It carries no
          enrolled hash, so it boots this config, and you can run{" "}
          <code>limine-enroll-config</code> from there.
        </p>
      </Modal.Body>

      <Modal.Footer>
        <Button variant="primary" onClick={() => setAsking(false)}>
          Stay and fix it
        </Button>

        <Button variant="outline-danger" onClick={() => void appWindow.destroy()}>
          Close anyway
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
