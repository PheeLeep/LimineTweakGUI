import { Button, Form } from "react-bootstrap";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import type { Module } from "../../lib/limine";

type Props = {
  modules: Module[];
  /** Whether this protocol reads a string alongside each module. */
  withStrings: boolean;
  disabled?: boolean;
  onChange: (modules: Module[]) => void;
};

/**
 * The modules of one entry, in the order Limine loads them.
 *
 * Order is part of the meaning here, not presentation: `module_string` binds
 * to the `module_path` above it, so the pair moves together.
 */
export function ModuleList({ modules, withStrings, disabled, onChange }: Props) {
  const edit = (at: number, module: Module) => {
    const next = modules.slice();
    next[at] = module;
    onChange(next);
  };

  const move = (at: number, by: number) => {
    const to = at + by;
    if (to < 0 || to >= modules.length) return;

    const next = modules.slice();
    next.splice(to, 0, ...next.splice(at, 1));
    onChange(next);
  };

  return (
    <div className="module-list">
      {modules.map((module, at) => (
        <div className="module" key={at}>
          <div className="module__row">
            <Form.Control
              value={module.path}
              placeholder="boot():/path/to/module"
              spellCheck={false}
              disabled={disabled}
              onChange={(event) => edit(at, { ...module, path: event.target.value })}
            />

            <Button
              variant="link"
              size="sm"
              className="module__action"
              onClick={() => move(at, -1)}
              disabled={disabled || at === 0}
              title="Load this one earlier"
            >
              <ArrowUp className="icon-sm" aria-hidden="true" />
            </Button>
            <Button
              variant="link"
              size="sm"
              className="module__action"
              onClick={() => move(at, 1)}
              disabled={disabled || at === modules.length - 1}
              title="Load this one later"
            >
              <ArrowDown className="icon-sm" aria-hidden="true" />
            </Button>
            <Button
              variant="link"
              size="sm"
              className="module__action module__action--danger"
              onClick={() => onChange(modules.filter((_, index) => index !== at))}
              disabled={disabled}
              title="Remove this module"
            >
              <X className="icon-sm" aria-hidden="true" />
            </Button>
          </div>

          {withStrings && (
            <Form.Control
              className="module__string"
              value={module.string ?? ""}
              placeholder="Optional string for this module"
              spellCheck={false}
              disabled={disabled}
              onChange={(event) => edit(at, { ...module, string: event.target.value })}
            />
          )}
        </div>
      ))}

      {modules.length === 0 && (
        <p className="module-list__empty">
          No modules found.
        </p>
      )}

      <Button
        variant="outline-secondary"
        size="sm"
        className="align-self-start"
        onClick={() => onChange([...modules, { path: "" }])}
        disabled={disabled}
      >
        <Plus className="icon-sm" aria-hidden="true" />
        Add a module
      </Button>
    </div>
  );
}
