import { useState } from "react";
import { Alert, Badge, Button, Card, Form, Spinner } from "react-bootstrap";
import { ArrowLeft, Lock, RotateCw, Save } from "lucide-react";
import { Page, PageStub } from "../../components/Page";
import { ConfigGate } from "../config/ConfigGate";
import { useConfig } from "../config/ConfigProvider";
import { DirectiveField } from "../config/DirectiveField";
import { FieldLabel } from "../config/FieldLabel";
import { useManaged } from "../config/ManagedNotice";
import { SaveFeedback } from "../config/SaveFeedback";
import { useEntry } from "../config/useEntry";
import { ModuleList } from "./ModuleList";
import {
  entrySpecsFor,
  findEntry,
  findEntrySpec,
  PROTOCOLS,
  type Entry,
} from "../../lib/limine";
import { isGenerated } from "../../lib/managedConfig";
import type { Navigate } from "../../navigation";

type Props = { entryId: string; onNavigate: Navigate };

/** Protocols that read a string alongside each module. */
const STRING_PROTOCOLS = ["limine", "multiboot1", "multiboot2"];

/** Handled by the module editor rather than as plain fields. */
const MODULE_KEYS = ["module_path", "module_string", "module_cmdline"];

export function EntryDetail({ entryId, onNavigate }: Props) {
  const { dirty, saving, save, reload } = useConfig();

  return (
    <Page
      title={entryId}
      subtitle="Protocol, kernel path, cmdline and modules."
      actions={
        <>
          <Button
            variant="outline-secondary"
            onClick={() => onNavigate({ kind: "entries" })}
          >
            <ArrowLeft aria-hidden="true" />
            Back
          </Button>
          <Button
            variant="outline-secondary"
            onClick={() => void reload()}
            disabled={saving}
          >
            <RotateCw aria-hidden="true" />
            Reload
          </Button>
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={!dirty || saving}
          >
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
        <EntryEditor entryId={entryId} onNavigate={onNavigate} />
      </ConfigGate>
    </Page>
  );
}

function EntryEditor({ entryId, onNavigate }: Props) {
  const { config } = useConfig();
  const managed = useManaged();
  const entry = findEntry(config, entryId);

  if (!entry) {
    return (
      <PageStub>
        Nothing here answers to <code>{entryId}</code> any more. It may have been
        renamed or removed since this page was opened.
      </PageStub>
    );
  }

  return (
    <>
      <SaveFeedback />
      <EntryFields
        entry={entry}
        locked={isGenerated(managed, entry)}
        onNavigate={onNavigate}
      />
    </>
  );
}

function EntryFields({
  entry,
  locked,
  onNavigate,
}: {
  entry: Entry;
  locked: boolean;
  onNavigate: Navigate;
}) {
  const {
    macros,
    protocol,
    read,
    write,
    clear,
    modules,
    writeModules,
    rename,
    setExpanded,
  } = useEntry(entry);

  // The name is edited as a draft: every keystroke would otherwise move the
  // entry's path, and the page addresses it by that path.
  const [draft, setDraft] = useState<string | null>(null);
  const directory = entry.children.length > 0;

  const commitName = () => {
    if (draft === null) return;

    const name = draft.trim();
    setDraft(null);
    if (name === "" || name === entry.name) return;

    const moved = rename(name);
    if (moved) onNavigate({ kind: "entry", entryId: moved });
  };

  const protocolSpec = findEntrySpec("protocol", protocol);
  const all = entrySpecsFor(protocol);

  // Modules get their own editor further down, because a module's string
  // belongs to the path above it rather than to a list of its own.
  const specs = all.filter(
    (spec) => spec.key !== "protocol" && !MODULE_KEYS.includes(spec.key),
  );
  const hasModules = all.some((spec) => spec.key === "module_path");

  // A protocol that is set but unknown reads as unset, so say which it is.
  const written = protocolSpec ? read(protocolSpec) : undefined;

  return (
    <>
      {locked && (
        <Alert variant="warning" className="mb-3">
          <Alert.Heading className="h6">
            <Lock className="icon-sm me-1" aria-hidden="true" />
            This entry is generated.
          </Alert.Heading>
          <p className="mb-0 small">
            A distro tool rewrites it on the next kernel update.
          </p>
        </Alert>
      )}

      <Card className="settings-group">
        <Card.Body>
          <h2 className="settings-group__title">Entry</h2>
          <p className="settings-group__blurb">
            What the menu calls this entry, and how it is addressed.
          </p>

          <div className="field">
            <div className="field__text">
              <FieldLabel label="Name" />
              <p className="field__hint">
                The title shown in the boot menu. It is also half of the path
                <code className="ms-1">default_entry</code> uses, so changing it
                changes what points here.
              </p>
            </div>
            <div className="field__control">
              <Form.Control
                value={draft ?? entry.name}
                spellCheck={false}
                disabled={locked}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commitName}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                  if (event.key === "Escape") setDraft(null);
                }}
              />
            </div>
          </div>

          <div className="field">
            <div className="field__text">
              <FieldLabel label="Path" />
              <p className="field__hint">
                What <code>default_entry</code> writes to select this entry.
              </p>
            </div>
            <div className="field__control">
              <code className="entry-path">{entry.id}</code>
            </div>
          </div>

          {directory && (
            <div className="field">
              <div className="field__text">
                <FieldLabel label="Expanded" variable="expanded" />
                <p className="field__hint">
                  Show the sub-entries open in the menu rather than collapsed.
                </p>
              </div>
              <div className="field__control">
                <Form.Check
                  type="switch"
                  checked={entry.expanded}
                  disabled={locked}
                  onChange={(event) => setExpanded(event.target.checked)}
                />
              </div>
            </div>
          )}
        </Card.Body>
      </Card>

      {directory ? (
        <DirectoryNotice entry={entry} onNavigate={onNavigate} />
      ) : (
        <>
          <Card className="settings-group">
            <Card.Body>
              <h2 className="settings-group__title">Boot</h2>
              <p className="settings-group__blurb">
                The protocol decides which options below apply.
              </p>

              {protocolSpec && (
                <DirectiveField
                  spec={protocolSpec}
                  value={read(protocolSpec)}
                  macros={macros}
                  disabled={locked}
                  onChange={(value) => write(protocolSpec, value)}
                  onClear={() => clear(protocolSpec)}
                />
              )}

              {!protocol && (
                <p className="field__problem">
                  {written
                    ? `Limine does not know a protocol called "${written}", so this entry would not boot.`
                    : "Without a protocol Limine cannot boot this entry."}
                </p>
              )}
            </Card.Body>
          </Card>

          {protocol && (
            <>
              <Card className="settings-group">
                <Card.Body>
                  <h2 className="settings-group__title">
                    Options
                    <Badge bg="secondary-subtle" text="secondary-emphasis" className="ms-2">
                      {PROTOCOLS.find((known) => known.value === protocol)?.label}
                    </Badge>
                  </h2>
                  <p className="settings-group__blurb">
                    What this protocol reads. An option another protocol uses is
                    left out rather than shown as unavailable.
                  </p>

                  {specs.map((spec) => (
                    <DirectiveField
                      key={`${spec.key}-${spec.protocols?.join() ?? "any"}`}
                      spec={spec}
                      value={read(spec)}
                      macros={macros}
                      disabled={locked}
                      onChange={(value) => write(spec, value)}
                      onClear={() => clear(spec)}
                    />
                  ))}
                </Card.Body>
              </Card>

              {hasModules && (
                <Card className="settings-group">
                  <Card.Body>
                    <h2 className="settings-group__title">Modules</h2>
                    <p className="settings-group__blurb">
                      Loaded in this order, alongside the kernel.
                    </p>

                    <ModuleList
                      modules={modules}
                      withStrings={STRING_PROTOCOLS.includes(protocol)}
                      disabled={locked}
                      onChange={writeModules}
                    />
                  </Card.Body>
                </Card>
              )}
            </>
          )}
        </>
      )}
    </>
  );
}

/** A directory holds sub-entries rather than boot options of its own. */
function DirectoryNotice({
  entry,
  onNavigate,
}: {
  entry: Entry;
  onNavigate: Navigate;
}) {
  return (
    <Card className="settings-group">
      <Card.Body>
        <h2 className="settings-group__title">Sub-entries</h2>
        <p className="settings-group__blurb">
          This entry is a directory, so the menu opens it instead of booting it.
          CONFIG.md allows it a comment and nothing else, so the boot options
          belong on the entries inside.
        </p>

        <ul className="entry-tree entry-tree--plain">
          {entry.children.map((child) => (
            <li className="entry-row" key={`${child.id}-${child.line}`}>
              <button
                type="button"
                className="entry-row__open"
                onClick={() => onNavigate({ kind: "entry", entryId: child.id })}
              >
                <span className="entry-row__text">
                  <span className="entry-row__name">{child.name}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card.Body>
    </Card>
  );
}
