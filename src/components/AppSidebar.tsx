import {
  FileCode2,
  Info,
  HardDrive,
  Palette,
  Sliders,
  type LucideIcon,
} from "lucide-react";
import type { Navigate, View } from "../navigation";

type Item = {
  kind: View["kind"];
  label: string;
  Icon: LucideIcon;
  view: View;
};

const CONFIG_ITEMS: Item[] = [
  { kind: "entries", label: "Boot entries", Icon: HardDrive, view: { kind: "entries" } },
  { kind: "general", label: "General", Icon: Sliders, view: { kind: "general" } },
  {
    kind: "appearance",
    label: "Appearance",
    Icon: Palette,
    view: { kind: "appearance" },
  },
];

const ADVANCED_ITEMS: Item[] = [
  { kind: "raw", label: "Raw config", Icon: FileCode2, view: { kind: "raw" } },
];

type Props = {
  view: View;
  onNavigate: Navigate;
  hidden: boolean;
};

export function AppSidebar({ view, onNavigate, hidden }: Props) {
  // An entry detail keeps "Boot entries" lit: it is where you came from and
  // where Back returns to, so the list should not look deselected.
  const activeKind = view.kind === "entry" ? "entries" : view.kind;

  const renderItem = (item: Item) => (
    <button
      key={item.kind}
      type="button"
      className={`sidebar-item${item.kind === activeKind ? " is-active" : ""}`}
      onClick={() => onNavigate(item.view)}
      aria-current={item.kind === activeKind ? "page" : undefined}
    >
      <item.Icon aria-hidden="true" />
      <span className="sidebar-item__label">{item.label}</span>
    </button>
  );

  return (
    <nav
      className={`app-sidebar${hidden ? " is-hidden" : ""}`}
      aria-label="Sections"
      aria-hidden={hidden}
    >
      <div className="app-sidebar__scroll">
        <div className="sidebar-label">Configuration</div>
        {CONFIG_ITEMS.map(renderItem)}

        <div className="sidebar-label">Advanced</div>
        {ADVANCED_ITEMS.map(renderItem)}
      </div>

      <div className="app-sidebar__footer">
        <button
          type="button"
          className={`sidebar-item${activeKind === "about" ? " is-active" : ""}`}
          onClick={() => onNavigate({ kind: "about" })}
        >
          <Info aria-hidden="true" />
          <span className="sidebar-item__label">About</span>
        </button>
      </div>
    </nav>
  );
}
