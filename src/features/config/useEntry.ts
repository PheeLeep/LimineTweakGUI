import { useCallback, useMemo } from "react";
import {
  allKeys,
  collectMacros,
  entryPath,
  getModules,
  getValue,
  getValues,
  isProtocol,
  locateEntry,
  removeValue,
  replaceEntry,
  setModules,
  setValue,
  setValues,
  type BodyNode,
  type DirectiveSpec,
  type Entry,
  type Module,
  type Protocol,
} from "../../lib/limine";
import { useConfig } from "./ConfigProvider";

/**
 * Read and write the options of one entry.
 *
 * The same shape as useGlobals, over an entry's body instead of the preamble,
 * so a field does not care which of the two it is editing.
 */
export function useEntry(entry: Entry | undefined) {
  const { config, apply } = useConfig();

  const macros = useMemo(() => collectMacros(config), [config]);

  const body = entry?.body ?? [];

  /** Every edit lands the same way: a new body, swapped into the tree. */
  const rewrite = useCallback(
    (next: BodyNode[]) => {
      if (!entry) return;

      apply({
        ...config,
        entries: replaceEntry(config.entries, entry, { ...entry, body: next }),
      });
    },
    [apply, config, entry],
  );

  const protocol = useMemo<Protocol | undefined>(() => {
    const value = getValue(body, ["protocol"]);
    return value && isProtocol(value) ? value : undefined;
  }, [body]);

  const read = useCallback(
    (spec: DirectiveSpec) => getValue(body, allKeys(spec)),
    [body],
  );

  const readAll = useCallback(
    (spec: DirectiveSpec) => getValues(body, allKeys(spec)),
    [body],
  );

  const write = useCallback(
    (spec: DirectiveSpec, value: string) => rewrite(setValue(body, allKeys(spec), value)),
    [body, rewrite],
  );

  const writeAll = useCallback(
    (spec: DirectiveSpec, values: string[]) =>
      rewrite(setValues(body, allKeys(spec), values)),
    [body, rewrite],
  );

  const clear = useCallback(
    (spec: DirectiveSpec) => rewrite(removeValue(body, allKeys(spec))),
    [body, rewrite],
  );

  const modules = useMemo(() => getModules(body), [body]);

  const writeModules = useCallback(
    (next: Module[]) => rewrite(setModules(body, next)),
    [body, rewrite],
  );

  /**
   * Rename the entry, and say what now addresses it.
   *
   * The name is half of the entry's path, so renaming moves it: the caller
   * has to follow, or it is left looking at a path nothing answers to.
   */
  const rename = useCallback(
    (name: string): string | undefined => {
      if (!entry) return undefined;

      apply({
        ...config,
        // The line no longer says what it said, so it stops being reused.
        entries: replaceEntry(config.entries, entry, { ...entry, name, raw: undefined }),
      });

      const place = locateEntry(config.entries, entry);
      if (!place) return undefined;

      // Counted the way the parser counts it: the repeats before this one.
      const twin = place.siblings
        .slice(0, place.siblings.indexOf(entry))
        .filter((sibling) => sibling.name === name).length;

      return entryPath(place.parent?.id ?? null, name, twin);
    },
    [apply, config, entry],
  );

  const setExpanded = useCallback(
    (expanded: boolean) => {
      if (!entry) return;

      apply({
        ...config,
        entries: replaceEntry(config.entries, entry, {
          ...entry,
          expanded,
          raw: undefined,
        }),
      });
    },
    [apply, config, entry],
  );

  return {
    macros,
    protocol,
    read,
    readAll,
    write,
    writeAll,
    clear,
    modules,
    writeModules,
    rename,
    setExpanded,
  };
}
