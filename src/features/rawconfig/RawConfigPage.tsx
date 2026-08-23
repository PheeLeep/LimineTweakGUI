import { useRef } from "react";
import { Alert, Badge, Button, Spinner } from "react-bootstrap";
import { AlertTriangle, RotateCw, Save, ShieldAlert, XCircle } from "lucide-react";
import { Page } from "../../components/Page";
import { ConfigGate } from "../config/ConfigGate";
import { useConfig } from "../config/ConfigProvider";
import { ManagedNotice } from "../config/ManagedNotice";
import type { Diagnostic } from "../../lib/limine";

export function RawConfigPage() {
  const { path, dirty, saving, save, reload } = useConfig();

  return (
    <Page
      title="Raw config"
      subtitle={path ?? "limine.conf as text, for anything the editor does not model yet."}
      fill
      actions={
        <>
          <Button
            variant="outline-secondary"
            onClick={() => void reload()}
            disabled={saving}
          >
            <RotateCw aria-hidden="true" />
            Reload
          </Button>
          <Button variant="primary" onClick={() => void save()} disabled={!dirty || saving}>
            {saving ? (
              <Spinner animation="border" size="sm" aria-hidden="true" />
            ) : (
              <Save aria-hidden="true" />
            )}
            Save
          </Button>
        </>
      }
    >
      <ConfigGate>
        <RawEditor />
      </ConfigGate>
    </Page>
  );
}

function RawEditor() {
  const { text, setText, diagnostics, dirty, needsRoot, error, lastSave, dismissError } =
    useConfig();
  const editor = useRef<HTMLTextAreaElement>(null);

  const errors = diagnostics.filter((item) => item.severity === "error").length;

  const goToLine = (line: number) => {
    const field = editor.current;
    if (!field) return;

    const lines = text.split("\n");
    const start = lines.slice(0, line - 1).reduce((total, one) => total + one.length + 1, 0);

    field.focus();
    field.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
  };

  return (
    <div className="raw-editor">
      <ManagedNotice />

      {error && (
        <Alert variant="danger" dismissible onClose={dismissError} className="mb-2">
          <span className="fw-semibold">
            {error.kind === "cancelled" ? "Not saved." : "The save failed."}
          </span>{" "}
          {error.message}
        </Alert>
      )}

      {lastSave && !dirty && (
        <Alert variant="success" className="mb-2">
          Saved{lastSave.escalated ? " as root" : ""}.
          {lastSave.backupPath && ` The previous config is at ${lastSave.backupPath}.`}
        </Alert>
      )}

      <div className="raw-editor__bar">
        {needsRoot && (
          <span className="raw-editor__hint">
            <ShieldAlert className="icon-sm" aria-hidden="true" />
            Saving asks for authorisation.
          </span>
        )}
        {dirty && <Badge bg="warning" text="dark">Unsaved changes</Badge>}
        <span className="raw-editor__count">
          {text.split("\n").length} lines
          {errors > 0 && `, ${errors} error${errors === 1 ? "" : "s"}`}
        </span>
      </div>

      <textarea
        ref={editor}
        className="raw-editor__field"
        value={text}
        onChange={(event) => setText(event.target.value)}
        spellCheck={false}
        autoComplete="off"
        aria-label="limine.conf"
      />

      <DiagnosticList diagnostics={diagnostics} onSelect={goToLine} />
    </div>
  );
}

function DiagnosticList({
  diagnostics,
  onSelect,
}: {
  diagnostics: Diagnostic[];
  onSelect: (line: number) => void;
}) {
  if (diagnostics.length === 0) {
    return <p className="raw-editor__clean">Nothing looks wrong with this config.</p>;
  }

  return (
    <ul className="diagnostics">
      {diagnostics.map((item, index) => (
        <li key={`${item.line}-${index}`}>
          <button
            type="button"
            className={`diagnostic diagnostic--${item.severity}`}
            onClick={() => onSelect(item.line)}
          >
            {item.severity === "error" ? (
              <XCircle className="icon-sm" aria-hidden="true" />
            ) : (
              <AlertTriangle className="icon-sm" aria-hidden="true" />
            )}
            <span className="diagnostic__line">Line {item.line}</span>
            <span className="diagnostic__message">{item.message}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
