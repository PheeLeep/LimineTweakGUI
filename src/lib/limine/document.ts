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

/**
 * Drop every directive under `key`, and the comment that described it.
 *
 * A comment block sitting directly above the removed line goes too, but only
 * when nothing else is left for it to describe. That keeps a section heading
 * such as `### Theme` when one of its settings is cleared, while not leaving
 * `### Show warning instead of panic` standing over unrelated directives.
 */
export function removeValue(nodes: BodyNode[], key: string | string[]): BodyNode[] {
  const keys = toKeys(key);

  const removed = new Set<number>();
  nodes.forEach((node, index) => {
    if (matches(node, keys)) removed.add(index);
  });
  if (removed.size === 0) return nodes;

  const orphaned = new Set<number>();
  for (const index of removed) {
    const block: number[] = [];
    for (let above = index - 1; above >= 0 && nodes[above].kind === "comment"; above -= 1) {
      block.push(above);
    }
    if (block.length === 0) continue;

    // Whatever survives directly below still answers to that comment.
    let below = index + 1;
    while (removed.has(below)) below += 1;

    const survivor = nodes[below];
    if (survivor && (survivor.kind === "directive" || survivor.kind === "macro")) continue;

    for (const line of block) orphaned.add(line);
  }

  // Removing a whole commented section would otherwise leave the blank line
  // above it stacked on the one below. Only the seam is tidied, so blank lines
  // elsewhere in the file stay exactly as the author left them.
  const kept: BodyNode[] = [];
  let justDropped = false;

  nodes.forEach((node, index) => {
    if (removed.has(index) || orphaned.has(index)) {
      justDropped = true;
      return;
    }

    const previous = kept[kept.length - 1];
    if (justDropped && node.kind === "blank" && previous?.kind === "blank") {
      justDropped = false;
      return;
    }

    justDropped = false;
    kept.push(node);
  });

  return kept;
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

  // Landing under a commented section would read as part of it, so a new
  // directive that has nothing to do with that comment gets its own space.
  const separated = headsASection(nodes, at)
    ? [{ kind: "blank" as const, line: SYNTHETIC, indent: "" }, directive]
    : [directive];

  return [...nodes.slice(0, at), ...separated, ...nodes.slice(at)];
}

/** Whether the run of options directly above `at` sits under a comment. */
function headsASection(nodes: BodyNode[], at: number): boolean {
  let index = at - 1;
  while (index >= 0 && (nodes[index].kind === "directive" || nodes[index].kind === "macro")) {
    index -= 1;
  }
  return index >= 0 && nodes[index].kind === "comment";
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

/** Where an entry sits: its parent, and the level it shares with its siblings. */
export function locateEntry(
  entries: Entry[],
  target: Entry,
  parent: Entry | null = null,
): { parent: Entry | null; siblings: Entry[] } | undefined {
  if (entries.includes(target)) return { parent, siblings: entries };

  for (const entry of entries) {
    const found = locateEntry(entry.children, target, entry);
    if (found) return found;
  }
  return undefined;
}

/** Drop an entry, and everything nested under it. */
export function removeEntry(entries: Entry[], target: Entry): Entry[] {
  return entries
    .filter((entry) => entry !== target)
    .map((entry) =>
      entry.children.length === 0
        ? entry
        : { ...entry, children: removeEntry(entry.children, target) },
    );
}

/** Move an entry among its own siblings, which is the order the menu shows. */
export function moveEntry(entries: Entry[], target: Entry, by: number): Entry[] {
  const at = entries.indexOf(target);

  if (at < 0) {
    return entries.map((entry) =>
      entry.children.length === 0
        ? entry
        : { ...entry, children: moveEntry(entry.children, target, by) },
    );
  }

  const to = at + by;
  if (to < 0 || to >= entries.length) return entries;

  const reordered = entries.slice();
  reordered.splice(to, 0, ...reordered.splice(at, 1));
  return reordered;
}

/** Add an entry, at the end of the top level or of a parent's children. */
export function addEntry(entries: Entry[], parent: Entry | null, name: string): Entry[] {
  if (!parent) return [...entries, newEntry(name, 1)];

  return replaceEntry(entries, parent, {
    ...parent,
    children: [...parent.children, newEntry(name, parent.depth + 1)],
  });
}

/** A blank entry, which the header line is printed from rather than reused. */
export function newEntry(name: string, depth: number): Entry {
  return {
    kind: "entry",
    depth,
    name,
    expanded: false,
    id: name,
    body: [],
    children: [],
    line: SYNTHETIC,
    indent: "",
  };
}

/**
 * A module, which Limine writes as a path followed by its optional string.
 *
 * The pairing is positional: `module_string` belongs to the `module_path`
 * above it, so the two cannot be read or written as independent lists.
 */
export type Module = {
  path: string;
  string?: string;
};

const MODULE_PATH = ["module_path"];
const MODULE_STRING = ["module_string", "module_cmdline"];

export function getModules(nodes: BodyNode[]): Module[] {
  const modules: Module[] = [];

  for (const node of nodes) {
    if (node.kind !== "directive") continue;

    if (MODULE_PATH.includes(node.key)) {
      modules.push({ path: node.value });
      continue;
    }

    // A string with no path above it is Limine's problem to report, not
    // something to attach to an unrelated module.
    if (MODULE_STRING.includes(node.key) && modules.length > 0) {
      modules[modules.length - 1].string = node.value;
    }
  }
  return modules;
}

/**
 * Write the module list back, in place of the lines it came from.
 *
 * A line whose key and value are unchanged is reused rather than rebuilt, so
 * modules the user did not touch still go out byte for byte.
 */
export function setModules(nodes: BodyNode[], modules: Module[]): BodyNode[] {
  const spare = nodes.filter(
    (node): node is Directive =>
      node.kind === "directive" &&
      (MODULE_PATH.includes(node.key) || MODULE_STRING.includes(node.key)),
  );

  const take = (keys: string[], value: string): Directive => {
    const at = spare.findIndex((node) => keys.includes(node.key) && node.value === value);
    if (at >= 0) return spare.splice(at, 1)[0];

    return newDirective(keys[0], value, nodes);
  };

  const rendered = modules.flatMap((module) => {
    const lines = [take(MODULE_PATH, module.path)];
    if (module.string !== undefined && module.string !== "") {
      lines.push(take(MODULE_STRING, module.string));
    }
    return lines;
  });

  let placed = false;
  const kept: BodyNode[] = [];

  for (const node of nodes) {
    const isModule =
      node.kind === "directive" &&
      (MODULE_PATH.includes(node.key) || MODULE_STRING.includes(node.key));

    if (isModule) {
      if (!placed) {
        kept.push(...rendered);
        placed = true;
      }
      continue;
    }
    kept.push(node);
  }

  return placed ? kept : rendered.reduce(insertDirective, kept);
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
