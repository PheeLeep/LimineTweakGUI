import { Badge, Button, Card, Spinner } from "react-bootstrap";
import {
  ChevronRight,
  CornerDownRight,
  Lock,
  Plus,
  RotateCw,
  Save,
  Trash2,
} from "lucide-react";
import { Page, PageStub } from "../../components/Page";
import { ConfigGate } from "../config/ConfigGate";
import { useConfig } from "../config/ConfigProvider";
import { ManagedNotice, useManaged } from "../config/ManagedNotice";
import { SaveFeedback } from "../config/SaveFeedback";
import {
  addEntry,
  getValue,
  moveEntry,
  removeEntry,
  type Entry,
} from "../../lib/limine";
import { isGenerated, type ManagedInfo } from "../../lib/managedConfig";
import type { Navigate } from "../../navigation";

export function EntriesPage({ onNavigate }: { onNavigate: Navigate }) {
  const { dirty, saving, save, reload } = useConfig();

  return (
    <Page
      title="Boot entries"
      subtitle="Every entry Limine offers at boot, in the order it shows them."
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
        <EntryList onNavigate={onNavigate} />
      </ConfigGate>
    </Page>
  );
}

function EntryList({ onNavigate }: { onNavigate: Navigate }) {
  const { config, apply } = useConfig();
  const managed = useManaged();

  const rows = flatten(config.entries);

  const add = (parent: Entry | null) => {
    apply({ ...config, entries: addEntry(config.entries, parent, "New entry") });
  };

  const drop = (entry: Entry) => {
    apply({ ...config, entries: removeEntry(config.entries, entry) });
  };

  const move = (entry: Entry, by: number) => {
    apply({ ...config, entries: moveEntry(config.entries, entry, by) });
  };

  return (
    <>
      <SaveFeedback />
      <ManagedNotice />

      {rows.length === 0 ? (
        <PageStub>
          This config has no entries, so Limine would boot nothing. Adding one gives
          it something to offer.
        </PageStub>
      ) : (
        <Card className="settings-group">
          <Card.Body className="p-0">
            <ul className="entry-tree">
              {rows.map((row) => (
                <EntryRow
                  key={`${row.entry.id}-${row.entry.line}`}
                  row={row}
                  managed={managed}
                  onOpen={() => onNavigate({ kind: "entry", entryId: row.entry.id })}
                  onAddChild={() => add(row.entry)}
                  onDelete={() => drop(row.entry)}
                  onMove={(by) => move(row.entry, by)}
                />
              ))}
            </ul>
          </Card.Body>
        </Card>
      )}

      <Button variant="outline-secondary" onClick={() => add(null)}>
        <Plus aria-hidden="true" />
        Add an entry
      </Button>
    </>
  );
}

function EntryRow({
  row,
  managed,
  onOpen,
  onAddChild,
  onDelete,
  onMove,
}: {
  row: Row;
  managed: ManagedInfo;
  onOpen: () => void;
  onAddChild: () => void;
  onDelete: () => void;
  onMove: (by: number) => void;
}) {
  const { entry, depth, first, last } = row;
  const locked = isGenerated(managed, entry);

  const protocol = getValue(entry.body, ["protocol"]);
  const comment = getValue(entry.body, ["comment"]);
  const directory = entry.children.length > 0;

  return (
    <li className="entry-row" style={{ paddingLeft: `${0.75 + depth * 1.5}rem` }}>
      <button type="button" className="entry-row__open" onClick={onOpen}>
        {depth > 0 && <CornerDownRight className="icon-sm entry-row__nest" aria-hidden="true" />}

        <span className="entry-row__text">
          <span className="entry-row__name">{entry.name || "Unnamed entry"}</span>
          {comment && <span className="entry-row__comment">{comment}</span>}
        </span>

        {directory && (
          <Badge bg="secondary-subtle" text="secondary-emphasis">
            {entry.children.length} inside
          </Badge>
        )}
        {protocol && !directory && (
          <Badge bg="secondary-subtle" text="secondary-emphasis">
            {protocol}
          </Badge>
        )}
        {locked && (
          <span className="entry-row__lock" title="Regenerated on the next kernel update">
            <Lock className="icon-sm" aria-hidden="true" />
          </span>
        )}

        <ChevronRight className="icon-sm entry-row__chevron" aria-hidden="true" />
      </button>

      <div className="entry-row__actions">
        <Button
          variant="link"
          size="sm"
          className="entry-row__action"
          onClick={() => onMove(-1)}
          disabled={first}
          title="Move up"
        >
          Up
        </Button>
        <Button
          variant="link"
          size="sm"
          className="entry-row__action"
          onClick={() => onMove(1)}
          disabled={last}
          title="Move down"
        >
          Down
        </Button>
        <Button
          variant="link"
          size="sm"
          className="entry-row__action"
          onClick={onAddChild}
          disabled={locked}
          title="Add a sub-entry under this one"
        >
          <Plus className="icon-sm" aria-hidden="true" />
        </Button>
        <Button
          variant="link"
          size="sm"
          className="entry-row__action entry-row__action--danger"
          onClick={onDelete}
          disabled={locked}
          title={
            directory
              ? "Remove this entry and everything under it"
              : "Remove this entry"
          }
        >
          <Trash2 className="icon-sm" aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

type Row = {
  entry: Entry;
  depth: number;
  /** Whether it is first or last among its own siblings, which bounds moving. */
  first: boolean;
  last: boolean;
};

/** The whole tree as rows, since the list shows every level at once. */
function flatten(entries: Entry[], depth = 0): Row[] {
  return entries.flatMap((entry, index) => [
    {
      entry,
      depth,
      first: index === 0,
      last: index === entries.length - 1,
    },
    ...flatten(entry.children, depth + 1),
  ]);
}
