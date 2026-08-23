import type { ReactNode } from "react";
import { Alert, Button, ListGroup, Spinner } from "react-bootstrap";
import { FileQuestion, RotateCw, ShieldCheck } from "lucide-react";
import { useConfig } from "./ConfigProvider";

/** Where Limine keeps its config, for when none was found. */
const USUAL_PATH = "/boot/limine.conf";

export function ConfigGate({ children }: { children: ReactNode }) {
  const { status, error, locations, open, unlock, reload } = useConfig();

  if (status === "ready") return <>{children}</>;

  // The ESP is normally mounted so only root may read it. Unlocking prompts
  // for a password, so it waits for the user to ask rather than firing off a
  // dialog the moment the app opens.
  if (status === "locked") {
    return (
      <div className="config-state">
        <ShieldCheck className="icon-xl" aria-hidden="true" />
        <p className="config-state__body">
          Your boot partition can only be read by root, which is how an EFI system
          partition is normally mounted. Opening the config needs your password once.
        </p>
        <Button variant="primary" onClick={() => void unlock()}>
          Unlock the config
        </Button>
      </div>
    );
  }

  if (status === "detecting" || status === "loading") {
    return (
      <div className="config-state">
        <Spinner animation="border" role="status" aria-hidden="true" />
        <p className="config-state__body">
          {status === "detecting" ? "Looking for a Limine config." : "Opening the config."}
        </p>
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="config-state">
        <Alert variant="danger" className="w-100 text-start">
          <Alert.Heading className="h6">The config could not be opened.</Alert.Heading>
          <p className="mb-0 small">{error?.message}</p>
        </Alert>

        {locations.length > 0 && (
          <ConfigChoices onOpen={open} paths={locations.map((entry) => entry.path)} />
        )}

        <Button variant="outline-secondary" onClick={() => void reload()}>
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="config-state">
      <FileQuestion className="icon-xl" aria-hidden="true" />
      <p className="config-state__body">
        No Limine config was found in the usual places, so there is nothing to edit
        yet. Limine normally keeps one at <code>{USUAL_PATH}</code>.
      </p>
    </div>
  );
}

function ConfigChoices({
  paths,
  onOpen,
}: {
  paths: string[];
  onOpen: (path: string) => Promise<void>;
}) {
  return (
    <ListGroup className="w-100">
      {paths.map((path) => (
        <ListGroup.Item key={path} action onClick={() => void onOpen(path)}>
          <code>{path}</code>
        </ListGroup.Item>
      ))}
    </ListGroup>
  );
}
