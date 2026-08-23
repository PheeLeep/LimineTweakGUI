import type { BodyNode, Directive, Entry, LimineConfig } from "./types";

const SYNTHETIC = 0;
const DEFAULT_INDENT = "    ";

const MACRO_REFERENCE = /\$\{([^}]+)\}/g;
const MAX_EXPANSION_PASSES = 8;

export function flattenEntries(entries: Entry[]): Entry[] {
  const flat: Entry[] = [];
  for (const entry of entries) {
    flat.push(entry, ...flattenEntries(entry.children));
  }
  return flat;
}

/** Look an entry up by the slash path `default_entry` also uses. */
export function findEntry(config: LimineConfig, id: string): Entry | undefined {
  return flattenEntries(config.entries).find((entry) => entry.id === id);
}

function matches(node: BodyNode, keys: string[]): node is Directive {
  return node.kind === "directive" && keys.includes(node.key);
}

/** First directive under `key`, or under any of its aliases. */
export function getDirective(
  nodes: BodyNode[],
  key: string | string[],
): Directive | undefined {
  const keys = toKeys(key);
  return nodes.find((node): node is Directive => matches(node, keys));
}

export function getValue(
  nodes: BodyNode[],
  key: string | string[],
): string | undefined {
  return getDirective(nodes, key)?.value;
}

/** Every value under `key`, for repeatable directives such as `module_path`. */
export function getValues(nodes: BodyNode[], key: string | string[]): string[] {
  const keys = toKeys(key);
  return nodes
    .filter((node): node is Directive => matches(node, keys))
    .map((node) => node.value);
}

/* Editing */

/**
 * Set a directive, replacing the first occurrence or appending a new one.
 *
 * Returns a new list: nothing here mutates the document, so React state can
 * hold the model directly.
 */
export function setValue(
  nodes: BodyNode[],
  key: string | string[],
  value: string,
): BodyNode[] {
  const keys = toKeys(key);
  const index = nodes.findIndex((node) => matches(node, keys));

  if (index >= 0) {
    const existing = nodes[index] as Directive;
    const next = nodes.slice();
    // The original line no longer describes this node, so it stops being
    // reused verbatim and gets printed from the model instead.
    next[index] = { ...existing, value, raw: undefined };
    return next;
  }

  return insertDirective(nodes, newDirective(keys[0], value, nodes));
}

/** Drop every directive under `key`. */
export function removeValue(nodes: BodyNode[], key: string | string[]): BodyNode[] {
  const keys = toKeys(key);
  return nodes.filter((node) => !matches(node, keys));
}

/** Replace all values of a repeatable directive, keeping the first one's slot. */
export function setValues(
  nodes: BodyNode[],
  key: string | string[],
  values: string[],
): BodyNode[] {
  const keys = toKeys(key);
  const anchor = nodes.findIndex((node) => matches(node, keys));
  const without = removeValue(nodes, key);

  const directives: Directive[] = values.map((value) =>
    newDirective(keys[0], value, nodes),
  );

  if (anchor < 0) {
    return directives.reduce(insertDirective, without);
  }

  const at = Math.min(anchor, without.length);
  return [...without.slice(0, at), ...directives, ...without.slice(at)];
}

/** A new option, indented the way the surrounding ones already are. */
function newDirective(key: string, value: string, siblings: BodyNode[]): Directive {
  const neighbour = siblings.find((node) => node.kind === "directive");

  return {
    kind: "directive",
    key,
    value,
    line: SYNTHETIC,
    indent: neighbour?.indent ?? DEFAULT_INDENT,
  };
}

/** Put a new directive after the last one, so options stay grouped together. */
function insertDirective(nodes: BodyNode[], directive: Directive): BodyNode[] {
  let at = nodes.length;
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const kind = nodes[index].kind;
    if (kind === "directive" || kind === "macro") {
      at = index + 1;
      break;
    }
  }
  return [...nodes.slice(0, at), directive, ...nodes.slice(at)];
}

/** Swap one entry in the tree for an edited copy, matched by identity. */
export function replaceEntry(
  entries: Entry[],
  target: Entry,
  updated: Entry,
): Entry[] {
  return entries.map((entry) => {
    if (entry === target) return updated;
    if (entry.children.length === 0) return entry;

    return { ...entry, children: replaceEntry(entry.children, target, updated) };
  });
}

/** Macros defined in the preamble, where Limine expects them. */
export function collectMacros(config: LimineConfig): Map<string, string> {
  const macros = new Map<string, string>();
  for (const node of config.preamble) {
    if (node.kind === "macro" && node.name !== "") macros.set(node.name, node.value);
  }
  return macros;
}

/**
 * Expand `${NAME}` references for preview purposes.
 *
 * Built-ins such as `${ARCH}` are only known to Limine at boot, so anything
 * undefined is left as written instead of being blanked out.
 */
export function expandMacros(value: string, macros: Map<string, string>): string {
  let result = value;

  for (let pass = 0; pass < MAX_EXPANSION_PASSES; pass += 1) {
    const next = result.replace(MACRO_REFERENCE, (reference, name: string) =>
      macros.get(name.trim()) ?? reference,
    );
    if (next === result) break;
    result = next;
  }
  return result;
}

function toKeys(key: string | string[]): string[] {
  return Array.isArray(key) ? key : [key];
}
