import type { BodyNode, Diagnostic, Entry, LimineConfig } from "./types";

const MACRO_ASSIGNMENT = /^\$\{([^}]*)\}\s*=(.*)$/;

/**
 * Read a limine.conf into the document model.
 *
 * Parsing is total: a malformed line becomes an `unknown` node plus a
 * diagnostic, so a broken file still opens and still saves back unharmed.
 */
export function parseConfig(text: string): LimineConfig {
  const preamble: BodyNode[] = [];
  const entries: Entry[] = [];
  const diagnostics: Diagnostic[] = [];

  const stack: Entry[] = [];

  const push = (node: BodyNode) => {
    const parent = stack[stack.length - 1];
    (parent ? parent.body : preamble).push(node);
  };

  const lines = text.split("\n");

  lines.forEach((rawLine, index) => {
    const line = index + 1;
    const raw = rawLine.replace(/\r$/, "");
    const trimmed = raw.trim();
    const indent = raw.slice(0, raw.length - raw.trimStart().length);

    if (trimmed === "") {
      push({ kind: "blank", line, indent: "", raw });
      return;
    }

    if (trimmed.startsWith("#")) {
      push({ kind: "comment", text: trimmed.slice(1), line, indent, raw });
      return;
    }

    if (trimmed.startsWith("/")) {
      const entry = parseEntryHeader(trimmed, line, stack, diagnostics, indent, raw);
      stack.length = entry.depth - 1;
      const parent = stack[stack.length - 1];

      entry.id = parent ? `${parent.id}/${entry.name}` : entry.name;
      warnOnDuplicateId(entry, parent ? parent.children : entries, diagnostics);

      (parent ? parent.children : entries).push(entry);
      stack.push(entry);
      return;
    }

    const macro = MACRO_ASSIGNMENT.exec(trimmed);
    if (macro) {
      const name = macro[1].trim();
      if (name === "") {
        diagnostics.push({ severity: "error", message: "Macro has no name.", line });
      }
      push({ kind: "macro", name, value: macro[2].trim(), line, indent, raw });
      return;
    }

    const separator = trimmed.indexOf(":");
    if (separator > 0) {
      push({
        kind: "directive",
        key: trimmed.slice(0, separator).trim(),
        value: trimmed.slice(separator + 1).trim(),
        line,
        indent,
        raw,
      });
      return;
    }

    diagnostics.push({
      severity: "error",
      message: `Not an entry, a macro or a "key: value" option.`,
      line,
    });
    push({ kind: "unknown", text: trimmed, line, indent, raw });
  });
  
  const openEntry = stack[stack.length - 1];
  dropTrailingBlank(openEntry ? openEntry.body : preamble, lines);

  return { preamble, entries, diagnostics };
}

/** `//+Name` reduced to depth, expansion flag and name. */
function parseEntryHeader(
  trimmed: string,
  line: number,
  stack: Entry[],
  diagnostics: Diagnostic[],
  indent: string,
  raw: string,
): Entry {
  let slashes = 0;
  while (slashes < trimmed.length && trimmed[slashes] === "/") slashes += 1;

  let rest = trimmed.slice(slashes).trim();
  const expanded = rest.startsWith("+");
  if (expanded) rest = rest.slice(1).trim();

  if (rest === "") {
    diagnostics.push({ severity: "error", message: "Entry has no name.", line });
  }

  // Limine reads a deeper jump as one level down, so mirror that rather than
  // inventing the missing parents.
  let depth = slashes;
  if (depth > stack.length + 1) {
    diagnostics.push({
      severity: "warning",
      message: `Nested ${depth} levels under a parent at ${stack.length}, treated as level ${stack.length + 1}.`,
      line,
    });
    depth = stack.length + 1;
  }

  return {
    kind: "entry",
    depth,
    name: rest,
    expanded,
    id: rest,
    body: [],
    children: [],
    line,
    indent,
    raw,
  };
}

function warnOnDuplicateId(
  entry: Entry,
  siblings: Entry[],
  diagnostics: Diagnostic[],
): void {
  if (!siblings.some((sibling) => sibling.name === entry.name)) return;

  diagnostics.push({
    severity: "warning",
    message: `Another entry is already named "${entry.name}" here, so default_entry cannot address either by path.`,
    line: entry.line,
  });
}

function dropTrailingBlank(nodes: BodyNode[], lines: string[]): void {
  if (lines[lines.length - 1] !== "") return;

  const last = nodes[nodes.length - 1];
  if (last && last.kind === "blank") nodes.pop();
}
