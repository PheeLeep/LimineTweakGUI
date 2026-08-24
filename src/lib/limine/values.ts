import type { Protocol } from "./types";

const TRUE_WORDS = ["yes", "true", "on", "1"];
const FALSE_WORDS = ["no", "false", "off", "0"];

/** Undefined when the text is not a yes or no value at all. */
export function parseBoolean(value: string): boolean | undefined {
  const word = value.trim().toLowerCase();
  if (TRUE_WORDS.includes(word)) return true;
  if (FALSE_WORDS.includes(word)) return false;
  return undefined;
}

export function formatBoolean(on: boolean): string {
  return on ? "yes" : "no";
}

/** RRGGBB, or TTRRGGBB where the terminal accepts transparency. */
export function isColor(value: string): boolean {
  return /^[0-9a-f]{6}$/i.test(value.trim()) || /^[0-9a-f]{8}$/i.test(value.trim());
}

/** The 8 semicolon separated colors a terminal palette takes. */
export function splitColorList(value: string): string[] {
  return value
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

export function isColorList(value: string): boolean {
  const colors = splitColorList(value);
  return colors.length > 0 && colors.every(isColor);
}

/** WIDTHxHEIGHT, as font sizes and scales take. */
export function isSize(value: string): boolean {
  return /^\d+x\d+$/i.test(value.trim());
}

/** WIDTHxHEIGHT with an optional bit depth. */
export function isResolution(value: string): boolean {
  return /^\d+x\d+(x\d+)?$/i.test(value.trim());
}

export function isNumber(value: string): boolean {
  return /^\d+(\.\d+)?$/.test(value.trim());
}

/** `timeout` is a number of seconds, or `no` to wait for a keypress. */
export function isTimeout(value: string): boolean {
  return value.trim().toLowerCase() === "no" || isNumber(value);
}

/** True once a value still holds a `${NAME}` that could not be resolved. */
export function hasMacroReference(value: string): boolean {
  return /\$\{[^}]*\}/.test(value);
}

/** Limine spells the first Multiboot protocol two ways. */
export function normalizeProtocol(value: string): Protocol | undefined {
  const name = value.trim();
  if (name === "multiboot") return "multiboot1";

  const known: Protocol[] = [
    "linux",
    "limine",
    "multiboot1",
    "multiboot2",
    "efi",
    "efi_boot_entry",
    "bios",
  ];
  return known.find((protocol) => protocol === name);
}

/**
 * Split a path into its resource and the part after it.
 *
 * Limine writes paths as `resource(argument):/path`, optionally prefixed with
 * `$` for gzip and suffixed with `#hash`. A plain path with no resource comes
 * back with an empty `resource`.
 */
export type LiminePath = {
  compressed: boolean;
  resource: string;
  argument: string;
  path: string;
  hash: string;
};

const PATH_PATTERN = /^(\$?)([a-z_]+)\(([^)]*)\):(.*)$/i;

export function parsePath(value: string): LiminePath {
  const withoutHash = value.split("#");
  const hash = withoutHash.length > 1 ? withoutHash.slice(1).join("#") : "";
  const body = withoutHash[0];

  const match = PATH_PATTERN.exec(body);
  if (!match) {
    return { compressed: false, resource: "", argument: "", path: body, hash };
  }

  return {
    compressed: match[1] === "$",
    resource: match[2],
    argument: match[3],
    path: match[4],
    hash,
  };
}

export function formatPath(parts: LiminePath): string {
  const prefix = parts.compressed ? "$" : "";
  const resource = parts.resource ? `${prefix}${parts.resource}(${parts.argument}):` : "";
  const hash = parts.hash ? `#${parts.hash}` : "";
  return `${resource}${parts.path}${hash}`;
}

/** A Limine color split into its optional transparency and its RGB part. */
export type ColorParts = {
  /** TT from TTRRGGBB, empty when the value is a plain RGB color. */
  transparency: string;
  rgb: string;
};

export function splitColor(value: string): ColorParts {
  const hex = value.trim();
  if (hex.length === 8) {
    return { transparency: hex.slice(0, 2), rgb: hex.slice(2) };
  }
  return { transparency: "", rgb: hex };
}

/** Put a color back together, keeping the transparency it arrived with. */
export function joinColor(parts: ColorParts): string {
  return `${parts.transparency}${parts.rgb}`;
}

/** `#rrggbb` for an <input type="color">, which has no notion of TT. */
export function toSwatch(value: string): string {
  const { rgb } = splitColor(value);
  return isColor(rgb) && rgb.length === 6 ? `#${rgb}` : "#000000";
}

/** Take a swatch back, leaving any transparency byte untouched. */
export function fromSwatch(swatch: string, previous: string): string {
  const { transparency } = splitColor(previous);
  return joinColor({ transparency, rgb: swatch.replace("#", "").toLowerCase() });
}

/**
 * A name as it sits inside an entry path.
 *
 * CONFIG.md gives `/` as the separator and reserves `\` and `#`, so a name
 * containing one has to say it means the character itself.
 */
export function escapeEntryName(name: string): string {
  return name.replace(/[\\/#]/g, (character) => `\\${character}`);
}

export function unescapeEntryName(segment: string): string {
  return segment.replace(/\\([\\/#])/g, "$1");
}

/**
 * The path `default_entry` uses to address an entry.
 *
 * Siblings are allowed to share a name, so the repeats carry `#N` counting
 * from the second, which is what CONFIG.md documents.
 */
export function entryPath(
  parentPath: string | null,
  name: string,
  twin: number,
): string {
  const segment = `${escapeEntryName(name)}${twin > 0 ? `#${twin}` : ""}`;
  return parentPath ? `${parentPath}/${segment}` : segment;
}
