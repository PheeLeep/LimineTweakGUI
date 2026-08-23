import type { ReactNode } from "react";

type Props = {
  title: string;
  subtitle?: string;
  /** Hand the page the full pane height instead of the centered column.
   *  Anything that owns its own scrolling (the raw editor) wants this. */
  fill?: boolean;
  actions?: ReactNode;
  children?: ReactNode;
};

export function Page({ title, subtitle, fill, actions, children }: Props) {
  return (
    <div className={fill ? "page page--fill" : "page"}>
      <div className="page__header d-flex align-items-start gap-3">
        <div className="flex-grow-1 min-w-0">
          <h1 className="page__title">{title}</h1>
          {subtitle && <p className="page__subtitle">{subtitle}</p>}
        </div>
        {actions && (
          <div className="d-flex align-items-center gap-2">{actions}</div>
        )}
      </div>
      {children}
    </div>
  );
}

/** Stands in for a pane that has no content yet. */
export function PageStub({ children }: { children: ReactNode }) {
  return <div className="page__stub">{children}</div>;
}
