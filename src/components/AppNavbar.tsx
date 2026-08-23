import { PanelLeft } from "lucide-react";
import { ThemeToggle } from "../theme/ThemeToggle";
import { useWindowStyle } from "../lib/useWindowStyle";
import { WindowControls } from "./WindowControls";

/**
 * The navbar is also the titlebar: the window is undecorated, so this strip
 * carries the drag region and the window controls.
 *
 * `data-tauri-drag-region` only applies to the exact element clicked, so it
 * is repeated on the inert brand elements; interactive children stay
 * clickable simply by not carrying it.
 */
type Props = {
  sidebarHidden: boolean;
  onToggleSidebar: () => void;
};

export function AppNavbar({ sidebarHidden, onToggleSidebar }: Props) {
  const windowStyle = useWindowStyle();

  return (
    <header
      className={`app-navbar app-navbar--${windowStyle}`}
      data-tauri-drag-region
    >
      {windowStyle === "macos" && <WindowControls style="macos" />}

      <button
        type="button"
        className="icon-button"
        onClick={onToggleSidebar}
        aria-label={sidebarHidden ? "Show sidebar" : "Hide sidebar"}
        aria-expanded={!sidebarHidden}
        title={sidebarHidden ? "Show sidebar" : "Hide sidebar"}
      >
        <PanelLeft aria-hidden="true" />
      </button>

      <span className="app-brand" data-tauri-drag-region>
        LimineTweakGUI
      </span>

      <div className="ms-auto d-flex align-items-center gap-1">
        <ThemeToggle />
      </div>

      {windowStyle !== "macos" && <WindowControls style={windowStyle} />}
    </header>
  );
}
