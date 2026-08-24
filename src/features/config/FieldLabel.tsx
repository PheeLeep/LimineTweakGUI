import type { ReactNode } from "react";

type Props = {
  label: ReactNode;

  /** Limine's own spelling, so the form still maps onto the config file. */
  variable?: string;

  /** Renders a real label element when the field has one control to point at. */
  htmlFor?: string;
};

export function FieldLabel({ label, variable, htmlFor }: Props) {
  const text = (
    <>
      {label}
      {variable && <span className="field__variable"> (variable: {variable})</span>}
    </>
  );

  if (htmlFor) {
    return (
      <label className="field__label" htmlFor={htmlFor}>
        {text}
      </label>
    );
  }

  return <span className="field__label">{text}</span>;
}
