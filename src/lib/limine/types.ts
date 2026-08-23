/** Boot methods Limine accepts in an entry's `protocol` directive. */
export type Protocol =
  | "linux"
  | "limine"
  | "multiboot1"
  | "multiboot2"
  | "efi"
  | "efi_boot_entry"
  | "bios";

/** Leading whitespace and the original line, carried by every node.
 *
 *  A config editor must not reformat what it did not touch: `limine.conf` is
 *  often maintained by a distro tool that looks for its own `###` markers, and
 *  files in the wild mix 2 and 4 space indents. `raw` is re-emitted verbatim,
 *  and an edit drops it so the node prints canonically instead.
 */
export type Source = {
  indent: string;
  raw?: string;
};

/** One `key: value` line. The value is stored exactly as written, macros and
 *  all, because expansion is Limine's job at boot, not ours. */
export type Directive = Source & {
  kind: "directive";
  key: string;
  value: string;
  line: number;
};

/** A `${NAME}=text` assignment. */
export type Macro = Source & {
  kind: "macro";
  name: string;
  value: string;
  line: number;
};

/** A whole-line `#` comment. Limine has no trailing comments.
 *
 *  `text` is everything after the first `#`, untouched, so a `###` heading
 *  stays a `###` heading when it is written back out. */
export type Comment = Source & {
  kind: "comment";
  text: string;
  line: number;
};

export type Blank = Source & {
  kind: "blank";
  line: number;
};

/** A line the parser could not classify. Kept so that saving never silently
 *  drops something the user wrote. */
export type Unknown = Source & {
  kind: "unknown";
  text: string;
  line: number;
};

/** Anything that can sit inside an entry or above the first one. */
export type BodyNode = Directive | Macro | Comment | Blank | Unknown;

export type Entry = Source & {
  kind: "entry";

  /** Slash count on the header line: 1 is a top-level entry. */
  depth: number;
  name: string;

  /** The `+` prefix, which opens the branch by default in the menu. */
  expanded: boolean;

  /** Ancestor names joined with `/`, the same form `default_entry` takes. */
  id: string;

  /** Directives, comments and blanks of this entry, in file order. */
  body: BodyNode[];
  children: Entry[];
  line: number;
};

export type Severity = "error" | "warning";

export type Diagnostic = {
  severity: Severity;
  message: string;

  /** 1-based, so it lines up with what an editor shows. */
  line: number;
};

export type LimineConfig = {
  
  /** Everything above the first entry: global directives, macros, comments. */
  preamble: BodyNode[];
  entries: Entry[];
  diagnostics: Diagnostic[];
};

export function emptyConfig(): LimineConfig {
  return { preamble: [], entries: [], diagnostics: [] };
}
