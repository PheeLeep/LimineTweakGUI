import { Button, Card, Spinner } from "react-bootstrap";
import { RotateCw, Save } from "lucide-react";
import { Page } from "../../components/Page";
import { ConfigGate } from "../config/ConfigGate";
import { useConfig } from "../config/ConfigProvider";
import { DirectiveField } from "../config/DirectiveField";
import { SaveFeedback } from "../config/SaveFeedback";
import { useGlobals } from "../config/useGlobals";
import { globalSpecsIn, type Group } from "../../lib/limine";

/** Sections this page owns. Wallpaper and terminal colors live in Appearance. */
const SECTIONS: { group: Group; title: string; blurb: string }[] = [
  {
    group: "boot",
    title: "Boot",
    blurb: "What Limine selects, and how long it waits before booting it.",
  },
  {
    group: "behavior",
    title: "Behavior",
    blurb: "How much Limine says on the way through, and how it draws the menu.",
  },
  {
    group: "input",
    title: "Input",
    blurb: "Keyboard and pointer handling in the menu.",
  },
  {
    group: "hardware",
    title: "Hardware and security",
    blurb: "Serial output, memory, and the checks made before handing over.",
  },
  {
    group: "editor",
    title: "Boot menu editor",
    blurb: "Limine's own editor, reachable from the menu at boot.",
  },
];

export function GeneralPage() {
  const { dirty, saving, save, reload } = useConfig();

  return (
    <Page
      title="General"
      subtitle="Directives that apply to the whole config, above the first entry."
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
        <GeneralSettings />
      </ConfigGate>
    </Page>
  );
}

function GeneralSettings() {
  const { macros, read, write, clear } = useGlobals();

  return (
    <>
      <SaveFeedback />

      {SECTIONS.map((section) => (
        <Card key={section.group} className="settings-group">
          <Card.Body>
            <h2 className="settings-group__title">{section.title}</h2>
            <p className="settings-group__blurb">{section.blurb}</p>

            {globalSpecsIn(section.group).map((spec) => (
              <DirectiveField
                key={spec.key}
                spec={spec}
                value={read(spec)}
                macros={macros}
                onChange={(value) => write(spec, value)}
                onClear={() => clear(spec)}
              />
            ))}
          </Card.Body>
        </Card>
      ))}
    </>
  );
}
