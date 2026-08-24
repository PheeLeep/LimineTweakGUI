import { useState, type ReactNode } from "react";
import { Button, Card, Spinner } from "react-bootstrap";
import { FolderOpen, RotateCw, Save } from "lucide-react";
import { Page } from "../../components/Page";
import { ConfigGate } from "../config/ConfigGate";
import { useConfig } from "../config/ConfigProvider";
import { ColorInput } from "../config/ColorInput";
import { DirectiveField } from "../config/DirectiveField";
import { FieldLabel } from "../config/FieldLabel";
import { PaletteField } from "../config/PaletteField";
import { PathListField } from "../config/PathListField";
import { SaveFeedback } from "../config/SaveFeedback";
import { useGlobals } from "../config/useGlobals";
import { PreviewPanel } from "./PreviewPanel";
import { WallpaperPicker } from "./WallpaperPicker";
import { checkDirectiveValue, globalSpecsIn, type DirectiveSpec } from "../../lib/limine";
import { espRootOf } from "../../lib/media";

const SECTIONS: { group: "interface" | "terminal"; title: string; blurb: string }[] = [
  {
    group: "interface",
    title: "Menu",
    blurb: "Wallpaper, branding and the colors around the entry list.",
  },
  {
    group: "terminal",
    title: "Terminal",
    blurb: "The font, the margins and the sixteen colors Limine draws text with.",
  },
];

export function AppearancePage() {
  const { dirty, saving, save, reload } = useConfig();

  return (
    <Page
      title="Appearance"
      subtitle="How the boot menu looks, previewed as you change it."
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
        <AppearanceSettings />
      </ConfigGate>
    </Page>
  );
}

function AppearanceSettings() {
  return (
    <>
      <SaveFeedback />
      <PreviewPanel />

      {SECTIONS.map((section) => (
        <Card key={section.group} className="settings-group">
          <Card.Body>
            <h2 className="settings-group__title">{section.title}</h2>
            <p className="settings-group__blurb">{section.blurb}</p>

            {globalSpecsIn(section.group).map((spec) => (
              <AppearanceField key={spec.key} spec={spec} />
            ))}
          </Card.Body>
        </Card>
      ))}
    </>
  );
}

/** Picks the control that suits the directive, falling back to the plain one. */
function AppearanceField({ spec }: { spec: DirectiveSpec }) {
  const { macros, read, write, clear } = useGlobals();

  if (spec.repeatable) {
    return <WallpaperField spec={spec} />;
  }

  if (spec.kind === "color-list") {
    return (
      <WideField spec={spec}>
        <PaletteField
          bright={spec.key.endsWith("_bright")}
          value={read(spec)}
          onChange={(value) => write(spec, value)}
        />
      </WideField>
    );
  }

  if (spec.kind === "color") {
    const value = read(spec);

    return (
      <div className="field">
        <FieldText spec={spec} value={value} macros={macros} />
        <div className="field__control">
          <ColorInput
            value={value}
            fallback={spec.default}
            onChange={(next) => (next === "" ? clear(spec) : write(spec, next))}
          />
        </div>
      </div>
    );
  }

  return (
    <DirectiveField
      spec={spec}
      value={read(spec)}
      macros={macros}
      onChange={(value) => write(spec, value)}
      onClear={() => clear(spec)}
    />
  );
}

/** The wallpaper list, with a picker over what is on the boot partition. */
function WallpaperField({ spec }: { spec: DirectiveSpec }) {
  const { path } = useConfig();
  const { readAll, writeAll, clear } = useGlobals();
  const [picking, setPicking] = useState(false);

  const values = readAll(spec);

  return (
    <WideField spec={spec}>
      <PathListField
        values={values}
        placeholder="boot():/path/to/image.png"
        onChange={(next) => (next.length > 0 ? writeAll(spec, next) : clear(spec))}
      />

      <Button
        variant="outline-secondary"
        size="sm"
        className="align-self-start"
        onClick={() => setPicking(true)}
      >
        <FolderOpen aria-hidden="true" />
        Browse the boot partition
      </Button>

      <WallpaperPicker
        show={picking}
        espRoot={espRootOf(path)}
        onClose={() => setPicking(false)}
        onPick={(picked) => writeAll(spec, [...values, picked])}
      />
    </WideField>
  );
}

/** A row whose control needs the full width, such as a palette. */
function WideField({
  spec,
  children,
}: {
  spec: DirectiveSpec;
  children: ReactNode;
}) {
  return (
    <div className="field field--wide">
      <FieldText spec={spec} />
      <div className="field__control field__control--wide">{children}</div>
    </div>
  );
}

function FieldText({
  spec,
  value,
  macros,
}: {
  spec: DirectiveSpec;
  value?: string;
  macros?: Map<string, string>;
}) {
  const problem =
    value !== undefined && macros ? checkDirectiveValue(spec, value, macros) : undefined;

  return (
    <div className="field__text">
      <FieldLabel label={spec.label} variable={spec.key} />
      <p className="field__hint">
        {spec.description}
        {spec.note && <span className="field__note"> {spec.note}</span>}
      </p>
      {problem && <p className="field__problem">{problem}</p>}
    </div>
  );
}
