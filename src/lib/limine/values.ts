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

/** `timeout` is a number of seconds, or `no` to disable automatic boot. */
export function isTimeout(value: string): boolean {
  return value.trim().toLowerCase() === "no" || isNumber(value);
}

/** The longest wait Limine keeps; it clamps anything above this. */
export const MAX_TIMEOUT = 9999;

/**
 * Check a `timeout`, which fails quietly rather than loudly.
 *
 * CONFIG.md reads a value that is neither `no` nor a number as `0`, and `0`
 * boots without drawing the menu at all. A typo here does not stop the boot,
 * it removes the menu that would let you fix it, so the message says so.
 */
export function checkTimeout(value: string): string | undefined {
  const wait = value.trim().toLowerCase();
  if (wait === "no") return undefined;

  if (!isNumber(wait)) {
    return "timeout takes a number of seconds, or no. Limine reads anything else as 0, which boots at once without showing the menu.";
  }

  return Number(wait) > MAX_TIMEOUT
    ? `timeout is capped at ${MAX_TIMEOUT} seconds, so a longer wait is cut to that.`
    : undefined;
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

/** Where a Limine path can look for a file, and what its argument means. */
export type ResourceSpec = {
  name: string;
  label: string;

  /** What the argument holds, shown beside the control. */
  argument: string;
  placeholder: string;

  /** Undefined when the argument suits this resource. */
  check: (argument: string) => string | undefined;
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DRIVE_PARTITION = /^(\d+):(\d*)$/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

/** Drive and partition numbers are 1-based, with 5 and up for MBR logicals. */
function checkDrivePartition(argument: string): string | undefined {
  const match = DRIVE_PARTITION.exec(argument.trim());
  if (!match) {
    return "The argument is drive:partition, such as 3:1. Leave the partition off, as in 2:, for the whole volume.";
  }

  if (Number(match[1]) < 1) return "Drives are numbered from 1.";
  if (match[2] !== "" && Number(match[2]) < 1) return "Partitions are numbered from 1.";
  return undefined;
}

export const RESOURCES: readonly ResourceSpec[] = [
  {
    name: "boot",
    label: "boot - the drive Limine booted from",
    argument: "Partition number, or empty for the one holding this config",
    placeholder: "empty",
    check: (argument) => {
      const value = argument.trim();
      if (value === "") return undefined;
      if (!/^\d+$/.test(value)) return "The argument is a partition number, such as 2.";
      return Number(value) < 1 ? "Partitions are numbered from 1." : undefined;
    },
  },
  {
    name: "hdd",
    label: "hdd - a hard disk",
    argument: "Drive and partition, both counted from 1",
    placeholder: "3:1",
    check: checkDrivePartition,
  },
  {
    name: "odd",
    label: "odd - an optical disc",
    argument: "Drive and partition, both counted from 1",
    placeholder: "3:1",
    check: checkDrivePartition,
  },
  {
    name: "guid",
    label: "guid - a filesystem or partition GUID",
    argument: "The GUID of the filesystem, or of the GPT partition",
    placeholder: "736b5698-5ae1-4dff-be2c-ef8f44a61c52",
    check: (argument) =>
      GUID.test(argument.trim()) ? undefined : "The argument is a GUID, such as 736b5698-5ae1-4dff-be2c-ef8f44a61c52.",
  },
  {
    name: "uuid",
    label: "uuid - the same as guid",
    argument: "The GUID of the filesystem, or of the GPT partition",
    placeholder: "736b5698-5ae1-4dff-be2c-ef8f44a61c52",
    check: (argument) =>
      GUID.test(argument.trim()) ? undefined : "The argument is a UUID, such as 736b5698-5ae1-4dff-be2c-ef8f44a61c52.",
  },
  {
    name: "fslabel",
    label: "fslabel - a filesystem label",
    argument: "The label the filesystem carries",
    placeholder: "MYDISK",
    check: (argument) =>
      argument.trim() === "" ? "The argument is the filesystem label." : undefined,
  },
  {
    name: "tftp",
    label: "tftp - a PXE server",
    argument: "Server address, or empty for the one Limine booted from",
    placeholder: "empty",
    check: (argument) => {
      const value = argument.trim();
      if (value === "") return undefined;

      const match = IPV4.exec(value);
      if (!match) return "The argument is the server's IP address.";

      return match.slice(1).every((part) => Number(part) <= 255)
        ? undefined
        : "Each part of an IP address is 255 at most.";
    },
  },
];

export function findResource(name: string): ResourceSpec | undefined {
  return RESOURCES.find((resource) => resource.name === name.toLowerCase());
}

/**
 * Check a path the way Limine reads it.
 *
 * A path with no resource is left alone: Limine accepts one, and it means the
 * volume the config came from.
 */
export function checkPath(value: string): string | undefined {
  const parts = parsePath(value);

  if (parts.resource !== "") {
    const resource = findResource(parts.resource);
    if (!resource) {
      return `Limine has no "${parts.resource}" resource. It reads ${RESOURCES.map(
        (known) => known.name,
      ).join(", ")}.`;
    }

    const problem = resource.check(parts.argument);
    if (problem) return problem;

    if (parts.path !== "" && !parts.path.startsWith("/")) {
      return "The path after the resource starts at the root of that volume, so it needs a leading slash.";
    }
  }

  if (parts.path.trim() === "") return "The path itself is missing.";

  // Limine appends a blake2b digest, which is hex and nothing else.
  if (parts.hash !== "" && !/^[0-9a-f]+$/i.test(parts.hash)) {
    return "The part after # is a blake2b hash, written as hex.";
  }
  return undefined;
}
