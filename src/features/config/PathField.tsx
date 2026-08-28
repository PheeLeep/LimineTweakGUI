/*
Added the path builder, so a Limine path is edited as its parts rather than
typed as one string.

Date: August 28, 2026 @ 2:30PM (UTC+8)
Assisted By: Claude Opus 5

HUMAN REVIEW IS REQUIRED!
*/

import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  checkPath,
  findResource,
  formatPath,
  parsePath,
  RESOURCES,
  type LiminePath,
} from "../../lib/limine";

type Props = {
  value: string;
  placeholder?: string;
  disabled?: boolean;

  /** Off where the caller already shows the same message beside the label. */
  showProblem?: boolean;
  onChange: (value: string) => void;
};

/**
 * One Limine path, edited as `resource(argument):/path#hash`.
 *
 * The parts are separate controls because the punctuation between them is
 * load bearing and easy to get wrong by hand: a missing colon or a stray
 * bracket makes a path Limine cannot follow, and it only finds out at boot.
 * The text is still the source of truth, so anything unusual survives a
 * round trip through here untouched.
 */
export function PathField({
  value,
  placeholder,
  disabled,
  showProblem = true,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);

  const parts = parsePath(value);
  const resource = findResource(parts.resource);
  const problem = value.trim() === "" ? undefined : checkPath(value);

  const edit = (change: Partial<LiminePath>) => onChange(formatPath({ ...parts, ...change }));

  // Only a path with a resource can be compressed or reached on another volume.
  const extras = parts.resource !== "" || parts.hash !== "" || parts.compressed;

  return (
    <div className="path-field">
      <div className="path-field__row">
        <Form.Select
          className="path-field__resource"
          value={parts.resource.toLowerCase()}
          disabled={disabled}
          aria-label="Where the file lives"
          onChange={(event) =>
            edit({
              resource: event.target.value,
              // An argument for one resource means nothing to another.
              argument: "",
              compressed: event.target.value === "" ? false : parts.compressed,
            })
          }
        >
          <option value="">This volume</option>
          {RESOURCES.map((known) => (
            <option key={known.name} value={known.name}>
              {known.label}
            </option>
          ))}
        </Form.Select>

        {resource && (
          <Form.Control
            className="path-field__argument"
            value={parts.argument}
            placeholder={resource.placeholder}
            spellCheck={false}
            disabled={disabled}
            aria-label={resource.argument}
            title={resource.argument}
            onChange={(event) => edit({ argument: event.target.value })}
          />
        )}

        <Form.Control
          className="path-field__path"
          value={parts.path}
          placeholder={placeholder ?? "/path/to/file"}
          spellCheck={false}
          disabled={disabled}
          aria-label="Path on that volume"
          onChange={(event) => edit({ path: event.target.value })}
        />

        {extras && (
          <Button
            variant="link"
            size="sm"
            className="path-field__more"
            onClick={() => setOpen((shown) => !shown)}
            title={open ? "Hide the hash and compression" : "Hash and compression"}
            aria-expanded={open}
          >
            {open ? (
              <ChevronUp className="icon-sm" aria-hidden="true" />
            ) : (
              <ChevronDown className="icon-sm" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>

      {resource && <p className="path-field__hint">{resource.argument}</p>}

      {extras && open && (
        <div className="path-field__extra">
          <Form.Check
            type="switch"
            id={`${parts.path}-gzip`}
            label="Stored gzip compressed"
            checked={parts.compressed}
            disabled={disabled}
            onChange={(event) => edit({ compressed: event.target.checked })}
          />

          <Form.Control
            value={parts.hash}
            placeholder="blake2b hash, required under Secure Boot"
            spellCheck={false}
            disabled={disabled}
            aria-label="blake2b hash of the file"
            onChange={(event) => edit({ hash: event.target.value })}
          />
        </div>
      )}

      {showProblem && problem && <p className="field__problem">{problem}</p>}
    </div>
  );
}
