import {
  collectMacros,
  expandMacros,
  findEntry,
  flattenEntries,
  getDirective,
  getValue,
} from "./document";
import { findEntrySpec, findGlobalSpec, type DirectiveSpec } from "./schema";
import type { BodyNode, Diagnostic, Entry, LimineConfig, Protocol } from "./types";
import {
  checkPath,
  checkTimeout,
  hasMacroReference,
  isColor,
  isColorList,
  isNumber,
  isResolution,
  isSize,
  normalizeProtocol,
  parseBoolean,
} from "./values";

/** The one directive each protocol cannot boot without. */
const REQUIRED_BY_PROTOCOL: Record<Protocol, string[]> = {
  linux: ["path", "kernel_path"],
  limine: ["path", "kernel_path"],
  multiboot1: ["path", "kernel_path"],
  multiboot2: ["path", "kernel_path"],
  efi: ["path", "image_path"],
  efi_boot_entry: ["entry"],
  bios: [],
};

/** Macros Limine defines itself, so a config never assigns them. */
const BUILT_IN_MACROS = ["ARCH", "FW_TYPE"];

/**
 * Check a parsed config against the directive catalog.
 *
 * Separate from `parseConfig`, which only reports syntax: a config can be
 * perfectly well formed and still name an option that does not exist.
 */
export function validateConfig(config: LimineConfig): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const macros = collectMacros(config);

  checkNodes(config.preamble, "global", undefined, macros, diagnostics);
  for (const entry of flattenEntries(config.entries)) {
    checkEntry(entry, macros, diagnostics);
  }
  checkDefaultEntry(config, diagnostics);

  return diagnostics.sort((left, right) => left.line - right.line);
}

function checkEntry(
  entry: Entry,
  macros: Map<string, string>,
  diagnostics: Diagnostic[],
): void {
  const declared = getDirective(entry.body, "protocol");

  // An entry holding sub-entries is a directory: it boots nothing itself, and
  // CONFIG.md allows it a comment between it and its first sub-entry.
  if (!declared) {
    if (entry.children.length === 0) {
      diagnostics.push({
        severity: "error",
        message: `"${entry.name}" has no protocol, so Limine cannot boot it.`,
        line: entry.line,
      });
    }
    checkNodes(entry.body, "entry", undefined, macros, diagnostics);
    return;
  }

  const protocol = normalizeProtocol(declared.value);
  if (!protocol) {
    diagnostics.push({
      severity: "error",
      message: `"${declared.value}" is not a boot protocol Limine supports.`,
      line: declared.line,
    });
    checkNodes(entry.body, "entry", undefined, macros, diagnostics);
    return;
  }

  checkNodes(entry.body, "entry", protocol, macros, diagnostics);

  const required = REQUIRED_BY_PROTOCOL[protocol];
  if (required.length > 0 && getValue(entry.body, required) === undefined) {
    diagnostics.push({
      severity: "error",
      message: `The ${protocol} protocol needs a ${required[0]}.`,
      line: entry.line,
    });
  }
}

/** Walk one body list: unknown keys, wrong values, repeated options, macros. */
function checkNodes(
  nodes: BodyNode[],
  scope: "global" | "entry",
  protocol: Protocol | undefined,
  macros: Map<string, string>,
  diagnostics: Diagnostic[],
): void {
  const seen = new Set<string>();

  for (const node of nodes) {
    if (node.kind !== "directive") continue;

    checkMacroReferences(node.value, node.line, macros, diagnostics);

    const spec =
      scope === "entry" ? findEntrySpec(node.key, protocol) : findGlobalSpec(node.key);

    if (!spec) {
      diagnostics.push({
        severity: "warning",
        message: unknownKeyMessage(node.key, scope),
        line: node.line,
      });
      continue;
    }

    if (protocol && spec.protocols && !spec.protocols.includes(protocol)) {
      diagnostics.push({
        severity: "warning",
        message: `The ${protocol} protocol ignores ${node.key}.`,
        line: node.line,
      });
    }

    if (!spec.repeatable) {
      if (seen.has(spec.key)) {
        diagnostics.push({
          severity: "warning",
          message: `${node.key} is set more than once here, so only one of them takes effect.`,
          line: node.line,
        });
      }
      seen.add(spec.key);
    }

    const problem = checkDirectiveValue(spec, node.value, macros);
    if (problem) {
      diagnostics.push({ severity: "warning", message: problem, line: node.line });
    }
  }
}

function unknownKeyMessage(key: string, scope: "global" | "entry"): string {
  if (scope === "global" && findEntrySpec(key)) {
    return `${key} belongs inside an entry, not above the first one.`;
  }
  if (scope === "entry" && findGlobalSpec(key)) {
    return `${key} is a global option and has no effect inside an entry.`;
  }
  return `${key} is not an option Limine knows.`;
}

/**
 * Value shape per directive kind. Returns a message, or nothing when fine.
 *
 * Exported so a form field can say the same thing about a value that the
 * diagnostics list would, rather than growing a second opinion.
 */
export function checkDirectiveValue(
  spec: DirectiveSpec,
  raw: string,
  macros: Map<string, string>,
): string | undefined {
  const value = expandMacros(raw, macros);

  // An unresolved macro is filled in by Limine at boot, so stop guessing here.
  if (hasMacroReference(value)) return undefined;

  // Checked ahead of the empty case: an empty timeout is not left alone the
  // way other text is, since Limine reads it as 0 and skips the menu.
  if (spec.key === "timeout") return checkTimeout(value);

  if (value === "") {
    return spec.kind === "text" ? undefined : `${spec.key} has no value.`;
  }

  switch (spec.kind) {
    case "boolean":
      return parseBoolean(value) === undefined
        ? `${spec.key} takes yes or no, not "${value}".`
        : undefined;
    case "number":
      return isNumber(value) ? undefined : `${spec.key} takes a number.`;
    case "color":
      return isColor(value)
        ? undefined
        : `${spec.key} takes a hex color such as 1e1e2e.`;
    case "color-list":
      return isColorList(value)
        ? undefined
        : `${spec.key} takes hex colors separated by semicolons.`;
    case "size":
      return isSize(value) ? undefined : `${spec.key} takes a size such as 8x16.`;
    case "resolution":
      return isResolution(value)
        ? undefined
        : `${spec.key} takes a resolution such as 1920x1080.`;
    case "enum":
      return checkEnum(spec, value);
    case "path":
      return checkPath(value);
    case "text":
      return undefined;
  }
}

function checkEnum(spec: DirectiveSpec, value: string): string | undefined {
  const options = spec.options ?? [];
  if (options.includes(value)) return undefined;

  // protocol has its own alias, and yes/no options already read as booleans.
  if (spec.key === "protocol" && normalizeProtocol(value)) return undefined;

  return `${spec.key} takes one of: ${options.join(", ")}.`;
}

function checkMacroReferences(
  value: string,
  line: number,
  macros: Map<string, string>,
  diagnostics: Diagnostic[],
): void {
  for (const match of value.matchAll(/\$\{([^}]*)\}/g)) {
    const name = match[1].trim();
    if (macros.has(name) || BUILT_IN_MACROS.includes(name)) continue;

    diagnostics.push({
      severity: "warning",
      message: `\${${name}} is used but never defined.`,
      line,
    });
  }
}

/** `default_entry` may be a 1-based number or a slash path to an entry. */
function checkDefaultEntry(config: LimineConfig, diagnostics: Diagnostic[]): void {
  const directive = config.preamble.find(
    (node) => node.kind === "directive" && node.key === "default_entry",
  );
  if (!directive || directive.kind !== "directive") return;

  const value = expandMacros(directive.value, collectMacros(config));
  if (hasMacroReference(value) || value === "") return;

  if (isNumber(value)) {
    const total = flattenEntries(config.entries).length;
    if (Number(value) >= 1 && Number(value) <= total) return;

    diagnostics.push({
      severity: "warning",
      message: `default_entry is ${value}, but the config has ${total} entries.`,
      line: directive.line,
    });
    return;
  }

  if (findEntry(config, value)) return;

  diagnostics.push({
    severity: "warning",
    message: `default_entry points at "${value}", which is not an entry in this config.`,
    line: directive.line,
  });
}
