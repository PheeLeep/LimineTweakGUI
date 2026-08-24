import { Form } from "react-bootstrap";
import { fromSwatch, splitColorList, toSwatch } from "../../lib/limine";

/** The order Limine reads a palette in, from CONFIG.md. */
const BASE_SLOTS = [
  "black",
  "red",
  "green",
  "brown",
  "blue",
  "magenta",
  "cyan",
  "gray",
];

const BRIGHT_SLOTS = [
  "dark gray",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white",
];

type Props = {
  /** Which of the two palettes this is, so the slots can be named. */
  bright?: boolean;
  value: string | undefined;
  onChange: (value: string) => void;
};

/**
 * The eight semicolon separated colors of a terminal palette.
 *
 * Editing a slot rewrites the whole list, so a palette that arrived with
 * fewer than eight entries keeps its length rather than being padded out
 * with colors Limine never had.
 */
export function PaletteField({ bright, value, onChange }: Props) {
  const colors = splitColorList(value ?? "");
  const slots = bright ? BRIGHT_SLOTS : BASE_SLOTS;

  const replace = (index: number, color: string) => {
    const next = colors.slice();
    next[index] = color;
    onChange(next.join(";"));
  };

  return (
    <div className="palette">
      {slots.map((slot, index) => {
        const color = colors[index];
        if (color === undefined) return null;

        return (
          <label key={slot} className="palette__slot" title={`${slot}: ${color}`}>
            <Form.Control
              type="color"
              className="palette__swatch"
              value={toSwatch(color)}
              onChange={(event) => replace(index, fromSwatch(event.target.value, color))}
              aria-label={slot}
            />
            <span className="palette__name">{slot}</span>
          </label>
        );
      })}
    </div>
  );
}
