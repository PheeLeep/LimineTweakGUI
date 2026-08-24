import { Form } from "react-bootstrap";
import { fromSwatch, splitColor, toSwatch } from "../../lib/limine";

type Props = {
  id?: string;
  value: string | undefined;
  fallback?: string;
  onChange: (value: string) => void;
};

/**
 * A hex color with a swatch beside it.
 *
 * The text field stays authoritative because Limine accepts TTRRGGBB (TT refers to transparency)
 */
export function ColorInput({ id, value, fallback, onChange }: Props) {
  const shown = value ?? "";
  const { transparency } = splitColor(shown || fallback || "");

  return (
    <div className="color-input">
      <Form.Control
        type="color"
        className="color-input__swatch"
        value={toSwatch(shown || fallback || "000000")}
        onChange={(event) => onChange(fromSwatch(event.target.value, shown))}
        aria-label="Pick a color"
      />
      <Form.Control
        id={id}
        type="text"
        value={shown}
        placeholder={fallback ?? "Not set"}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value.trim())}
      />
      {transparency && <span className="color-input__alpha">alpha {transparency}</span>}
    </div>
  );
}
