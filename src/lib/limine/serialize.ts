import type { BodyNode, Entry, LimineConfig } from "./types";

const INDENT = "    ";

/**
 * Render the config as Limine reads it.
 *
 * A line that was read and never edited goes back out byte for byte, which
 * matters because limine.conf is often maintained by a distro tool that looks
 * for its own `###` markers. Only edited and newly added lines are formatted:
 * entry headers flush left, where their slashes already show the nesting, and
 * options indented one level.
 */
export function serializeConfig(config: LimineConfig): string {
  const lines: string[] = [];

  for (const node of config.preamble) lines.push(renderNode(node, 0));
  for (const entry of config.entries) renderEntry(entry, lines);

  return `${lines.join("\n")}\n`;
}

function renderEntry(entry: Entry, lines: string[]): void {
  // An entry that was never in the file starts its own block, the way entries
  // are normally spaced, rather than butting against the options above it.
  // Only the top level: CONFIG.md wants a sub-entry right after its directory,
  // and a renamed entry keeps its line number, so it is left where it sits.
  const added = entry.line === 0 && entry.depth === 1;
  if (added && lines.length > 0 && lines[lines.length - 1] !== "") lines.push("");

  lines.push(
    entry.raw ??
      entry.indent + "/".repeat(entry.depth) + (entry.expanded ? "+" : "") + entry.name,
  );

  for (const node of entry.body) lines.push(renderNode(node, 1));
  for (const child of entry.children) renderEntry(child, lines);
}

function renderNode(node: BodyNode, depth: number): string {
  if (node.raw !== undefined) return node.raw;

  const indent = node.indent || indentOf(depth);

  switch (node.kind) {
    case "blank":
      return "";
    case "comment":
      return `${indent}#${node.text}`.trimEnd();
    case "macro":
      return `${indent}\${${node.name}}=${node.value}`;
    case "directive":
      return `${indent}${node.key}: ${node.value}`.trimEnd();
    case "unknown":
      return indent + node.text;
  }
}

function indentOf(depth: number): string {
  return depth > 0 ? INDENT.repeat(depth) : "";
}
