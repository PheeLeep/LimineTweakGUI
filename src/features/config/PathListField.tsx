import { useState } from "react";
import { Button, Form } from "react-bootstrap";
import { Plus, X } from "lucide-react";

type Props = {
  values: string[];
  placeholder?: string;
  onChange: (values: string[]) => void;
};

/**
 * A directive Limine accepts more than once, such as `wallpaper`.
 *
 * Each line is one occurrence, so removing the last one removes the directive
 * rather than leaving an empty value behind.
 */
export function PathListField({ values, placeholder, onChange }: Props) {
  const [draft, setDraft] = useState("");

  const add = () => {
    const path = draft.trim();
    if (path === "") return;

    onChange([...values, path]);
    setDraft("");
  };

  return (
    <div className="path-list">
      {values.map((value, index) => (
        <div className="path-list__row" key={`${value}-${index}`}>
          <Form.Control
            type="text"
            value={value}
            spellCheck={false}
            onChange={(event) => {
              const next = values.slice();
              next[index] = event.target.value;
              onChange(next);
            }}
          />
          <Button
            variant="link"
            size="sm"
            className="path-list__remove"
            onClick={() => onChange(values.filter((_, at) => at !== index))}
            title="Remove"
          >
            <X className="icon-sm" aria-hidden="true" />
          </Button>
        </div>
      ))}

      <div className="path-list__row">
        <Form.Control
          type="text"
          value={draft}
          placeholder={placeholder ?? "Add a path"}
          spellCheck={false}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
        />
        <Button
          variant="link"
          size="sm"
          className="path-list__add"
          onClick={add}
          disabled={draft.trim() === ""}
          title="Add"
        >
          <Plus className="icon-sm" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
