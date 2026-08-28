import { useId } from "react";
import { Button, Form } from "react-bootstrap";
import { RotateCcw } from "lucide-react";
import { PathField } from "./PathField";
import {
  checkDirectiveValue,
  formatBoolean,
  parseBoolean,
  type DirectiveSpec,
} from "../../lib/limine";
import { FieldLabel } from "./FieldLabel";

type Props = {
  spec: DirectiveSpec;
  /** Undefined when the config does not set this directive at all. */
  value: string | undefined;
  macros: Map<string, string>;
  onChange: (value: string) => void;
  onClear: () => void;
  disabled?: boolean;
};

/**
 * One directive rendered from its spec.
 *
 * A directive that is not set shows Limine's default rather than an empty
 * control, so the form reads as what will happen at boot, and clearing a
 * value removes the line instead of writing an empty one.
 */
export function DirectiveField({
  spec,
  value,
  macros,
  onChange,
  onClear,
  disabled,
}: Props) {
  const id = useId();
  const isSet = value !== undefined;
  const problem = isSet ? checkDirectiveValue(spec, value, macros) : undefined;

  // Emptying a control means "leave it to Limine", so the line goes away
  // rather than being written out with nothing after the colon.
  const handleChange = (next: string) => {
    if (next === "") {
      onClear();
      return;
    }
    onChange(next);
  };

  // A path is edited as its parts, which needs the whole row rather than the
  // narrow column a single control sits in.
  const wide = spec.kind === "path";

  return (
    <div className={wide ? "field field--wide" : "field"}>
      <div className="field__text">
        <FieldLabel label={spec.label} variable={spec.key} htmlFor={id} />
        <p className="field__hint">
          {spec.description}
          {spec.note && <span className="field__note"> {spec.note}</span>}
        </p>
        {problem && <p className="field__problem">{problem}</p>}
      </div>

      <div className={wide ? "field__control field__control--wide" : "field__control"}>
        <Control
          id={id}
          spec={spec}
          value={value}
          disabled={disabled}
          onChange={handleChange}
        />
        {isSet && !disabled && (
          <Button
            variant="link"
            size="sm"
            className="field__reset"
            onClick={onClear}
            title={spec.default ? `Back to the default of ${spec.default}` : "Unset"}
          >
            <RotateCcw className="icon-sm" aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

function Control({
  id,
  spec,
  value,
  disabled,
  onChange,
}: {
  id: string;
  spec: DirectiveSpec;
  value: string | undefined;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  if (spec.kind === "path") {
    return (
      <PathField
        value={value ?? ""}
        disabled={disabled}
        // The message is already shown above, beside the description.
        showProblem={false}
        onChange={onChange}
      />
    );
  }

  if (spec.kind === "boolean") {
    // An unset switch shows the default, which is what Limine would do.
    const effective = parseBoolean(value ?? spec.default ?? "no") ?? false;

    return (
      <Form.Check
        type="switch"
        id={id}
        checked={effective}
        disabled={disabled}
        onChange={(event) => onChange(formatBoolean(event.target.checked))}
      />
    );
  }

  if (spec.kind === "enum") {
    return (
      <Form.Select
        id={id}
        value={value ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{spec.default ? `Default (${spec.default})` : "Not set"}</option>
        {(spec.options ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </Form.Select>
    );
  }

  return (
    <Form.Control
      id={id}
      type={spec.kind === "number" ? "number" : "text"}
      value={value ?? ""}
      placeholder={spec.default ?? "Not set"}
      spellCheck={false}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
