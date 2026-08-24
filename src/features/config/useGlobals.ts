import { useCallback, useMemo } from "react";
import {
  allKeys,
  collectMacros,
  getValue,
  getValues,
  removeValue,
  setValue,
  setValues,
  type DirectiveSpec,
} from "../../lib/limine";
import { useConfig } from "./ConfigProvider";

/**
 * Read and write the directives above the first entry.
 *
 * Every write goes through the model and back out as text, so the raw editor
 * and the settings pages can never disagree about what the config says.
 */
export function useGlobals() {
  const { config, apply } = useConfig();

  const macros = useMemo(() => collectMacros(config), [config]);

  const read = useCallback(
    (spec: DirectiveSpec) => getValue(config.preamble, allKeys(spec)),
    [config],
  );

  /** Every occurrence, for a directive Limine accepts more than once. */
  const readAll = useCallback(
    (spec: DirectiveSpec) => getValues(config.preamble, allKeys(spec)),
    [config],
  );

  const write = useCallback(
    (spec: DirectiveSpec, value: string) => {
      apply({ ...config, preamble: setValue(config.preamble, allKeys(spec), value) });
    },
    [apply, config],
  );

  const writeAll = useCallback(
    (spec: DirectiveSpec, values: string[]) => {
      apply({ ...config, preamble: setValues(config.preamble, allKeys(spec), values) });
    },
    [apply, config],
  );

  const clear = useCallback(
    (spec: DirectiveSpec) => {
      apply({ ...config, preamble: removeValue(config.preamble, allKeys(spec)) });
    },
    [apply, config],
  );

  return { macros, read, readAll, write, writeAll, clear };
}
