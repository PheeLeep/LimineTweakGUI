/* ── Window chrome ─────────────────────────────────────────────────────── */

/** Which platform's titlebar the navbar imitates.
 *
 *  Purely cosmetic. LimineTweakGUI only ships on Linux, so unlike ParolaSSH
 *  there is no `auto` here - the host is always the same, and the point of
 *  the setting is letting people pick a convention they prefer. */
export type WindowStyle = "linux" | "windows" | "macos";

export const WINDOW_STYLE_STORAGE_KEY = "limine:window-style";

const WINDOW_STYLES: WindowStyle[] = ["linux", "windows", "macos"];

let windowStyle: WindowStyle | null = null;
const listeners = new Set<(style: WindowStyle) => void>();

export function readWindowStyle(): WindowStyle {
  if (windowStyle) return windowStyle;

  windowStyle = "linux";
  try {
    const stored = localStorage.getItem(WINDOW_STYLE_STORAGE_KEY);
    if (stored && (WINDOW_STYLES as string[]).includes(stored)) {
      windowStyle = stored as WindowStyle;
    }
  } catch {
    // localStorage can be unavailable (private mode, embedded webview policy)
  }
  return windowStyle;
}

export function writeWindowStyle(style: WindowStyle): void {
  windowStyle = style;
  try {
    localStorage.setItem(WINDOW_STYLE_STORAGE_KEY, style);
  } catch {
    // non-fatal: the preference just won't survive a restart
  }
  for (const listener of listeners) listener(style);
}

/** The navbar renders once and lives for the whole session, so it subscribes
 *  rather than re-reading - a change in the menu has to reach it immediately. */
export function subscribeWindowStyle(
  listener: (style: WindowStyle) => void,
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
