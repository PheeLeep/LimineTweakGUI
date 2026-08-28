/** Which pane the main area is showing. Deliberately not a router yet -
 *  swap for TanStack Router once entries need deep links. */
export type View =
  /** The entry list, which is where the app opens. */
  | { kind: "entries" }
  /** One boot entry. `entryId` is the path through the `/`-nesting in
   *  limine.conf, so a sub-entry addresses itself without a separate id. */
  | { kind: "entry"; entryId: string }
  /** Global directives: timeout, default_entry, verbose, interface bits. */
  | { kind: "general" }
  /** Wallpaper, backdrop, terminal palette and font. */
  | { kind: "appearance" }
  /** The config as text, for anything the UI does not model yet. */
  | { kind: "raw" }
  | { kind: "about" };

export type Navigate = (view: View) => void;
