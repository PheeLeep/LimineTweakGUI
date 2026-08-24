import { useConfig } from "../config/ConfigProvider";
import {
  flattenEntries,
  getValue,
  isColor,
  parseBoolean,
  splitColor,
  type Entry,
} from "../../lib/limine";

/** What Limine falls back to when a color is not set. */
const DEFAULTS = {
  background: "000000",
  foreground: "cacaca",
  branding: "00aaaa",
  help: "00aa00",
};

/**
 * The key bindings Limine prints at the top of the screen.
 *
 * Taken from a running menu rather than the docs, which only say the help text
 * exists. The second row is what a UEFI machine shows, so a BIOS one will
 * differ here.
 */
const HELP_ROWS: { key: string; label: string }[][] = [
  [
    { key: "ARROWS", label: "Select" },
    { key: "ENTER", label: "Boot" },
    { key: "E", label: "Edit" },
  ],
  [
    { key: "S", label: "Firmware Setup" },
    { key: "B", label: "Blank Entry" },
  ],
];

/** One visible menu row, with what the tree needs to draw its branch. */
type Row = {
  entry: Entry;

  /** For each ancestor, whether that ancestor has siblings left below it. */
  guides: boolean[];
  last: boolean;
  
  /** Whether this row's siblings include a directory, which reserves a column. */
  marked: boolean;
};

type Props = {
  /** The wallpaper as a data URI, once it has been read from the ESP. */
  wallpaper?: string | null;
};

/**
 * A sketch of the boot menu as the current settings would draw it.
 *
 * Not a renderer: it shows the colors, the branding, the layout and the entry
 * list so a change can be judged before it reaches the ESP. Limine's own CP437
 * font and its exact pixel metrics are not reproduced.
 */
export function BootPreview({ wallpaper }: Props) {
  const { config } = useConfig();

  const read = (key: string, ...aliases: string[]) =>
    getValue(config.preamble, [key, ...aliases]);

  const background = cssColor(read("term_background"), DEFAULTS.background);
  const foreground = cssColor(read("term_foreground"), DEFAULTS.foreground);
  const branding = cssColor(
    read("interface_branding_color", "interface_branding_colour"),
    DEFAULTS.branding,
  );
  const help = cssColor(
    read("interface_help_color", "interface_help_colour"),
    DEFAULTS.help,
  );
  const backdrop = cssColor(read("backdrop"), "000000");

  const margin = clamp(Number(read("term_margin") ?? 0), 0, 64);
  const rotation = Number(read("interface_rotation") ?? 0) % 360;
  const helpHidden = parseBoolean(read("interface_help_hidden") ?? "no") ?? false;
  const title = read("interface_branding");

  const rows = visibleEntries(config.entries);
  const selected = defaultEntry(config.entries, read("default_entry"));
  const comment = selected ? getValue(selected.body, ["comment"]) : undefined;
  const style = read("wallpaper_style") ?? "stretched";

  return (
    <div
      className="preview__frame"
      style={{
        background: backdrop,
        // term_margin holds the terminal off the edge; the wallpaper shows there.
        padding: `${margin / 2}px`,
        ...wallpaperStyle(wallpaper, style),
      }}
    >
      <div
        className="preview__screen"
        style={{
          background,
          color: foreground,
          transform: rotation ? `rotate(${rotation}deg)` : undefined,
        }}
      >
        <div className="preview__top">
          {title && (
            <p className="preview__branding" style={{ color: branding }}>
              {title}
            </p>
          )}

          {!helpHidden &&
            HELP_ROWS.map((row, index) => (
              <p className="preview__help" key={index}>
                {row.map(({ key, label }) => (
                  <span className="preview__help-item" key={key}>
                    <span style={{ color: help }}>{key}</span> {label}
                  </span>
                ))}
              </p>
            ))}
        </div>

        <div className="preview__menu">
          <ul className="preview__entries">
            {rows.map((row) => (
              <li className="preview__entry" key={`${row.entry.id}-${row.entry.line}`}>
                {prefixOf(row)}
                <span
                  className="preview__name"
                  // Limine marks the selection by swapping the two colors.
                  style={
                    row.entry === selected
                      ? { background: foreground, color: background }
                      : undefined
                  }
                >
                  {row.entry.name}
                </span>
              </li>
            ))}

            {rows.length === 0 && (
              <li className="preview__entry preview__entry--empty">No entries yet</li>
            )}
          </ul>
        </div>

        <p className="preview__comment">{comment ?? " "}</p>
      </div>
    </div>
  );
}

/** The tree branch and the open or closed marker, as one run of text. */
function prefixOf({ entry, guides, last, marked }: Row): string {
  // The branch of every ancestor but the first, which sits under its name.
  const stem = guides
    .slice(1)
    .map((continues) => (continues ? "│  " : "   "))
    .join("");

  const branch = guides.length === 0 ? "" : last ? "└──▶ " : "├──▶ ";

  let marker = "";
  if (entry.children.length > 0) {
    marker = entry.expanded ? "[-] " : "[+] ";
  } else if (marked) {
    // Lines the name up with the directories beside it. The real menu leaves
    // this column blank, which reads as a gap, so a hyphen sits where the
    // bracket's own hyphen would be.
    marker = "";
  }

  return `${stem}${branch}${marker}`;
}

/** How Limine lays the wallpaper out behind the terminal. */
function wallpaperStyle(
  wallpaper: string | null | undefined,
  style: string,
): Record<string, string> {
  if (!wallpaper) return {};

  const common = { backgroundImage: `url("${wallpaper}")` };
  if (style === "tiled") {
    return { ...common, backgroundRepeat: "repeat" };
  }
  if (style === "centered") {
    return { ...common, backgroundRepeat: "no-repeat", backgroundPosition: "center" };
  }
  return { ...common, backgroundSize: "100% 100%", backgroundRepeat: "no-repeat" };
}

/** Entries the menu would show: children only under an expanded directory. */
function visibleEntries(entries: Entry[], guides: boolean[] = []): Row[] {
  const rows: Row[] = [];
  const marked = entries.some((entry) => entry.children.length > 0);

  entries.forEach((entry, index) => {
    const last = index === entries.length - 1;
    rows.push({ entry, guides, last, marked });

    if (entry.expanded) {
      rows.push(...visibleEntries(entry.children, [...guides, !last]));
    }
  });
  return rows;
}

/** The entry `default_entry` points at, by index or by path. */
function defaultEntry(entries: Entry[], value: string | undefined): Entry | undefined {
  const all = flattenEntries(entries);
  if (!value) return all[0];

  const index = Number(value);
  if (Number.isInteger(index) && index >= 1) return all[index - 1];

  return all.find((entry) => entry.id === value);
}

/** A Limine color as CSS, keeping TTRRGGBB transparency. */
function cssColor(value: string | undefined, fallback: string): string {
  const { transparency, rgb } = splitColor(value ?? "");
  const hex = isColor(rgb) ? rgb : fallback;

  if (transparency === "") return `#${hex}`;

  // Limine reads TT as how transparent the color is, so it inverts here.
  const alpha = 1 - parseInt(transparency, 16) / 255;
  const [red, green, blue] = [0, 2, 4].map((at) =>
    parseInt(hex.slice(at, at + 2), 16),
  );

  return `rgba(${red}, ${green}, ${blue}, ${alpha.toFixed(2)})`;
}

function clamp(value: number, low: number, high: number): number {
  if (!Number.isFinite(value)) return low;
  return Math.min(Math.max(value, low), high);
}
