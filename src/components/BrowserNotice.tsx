import { MonitorX } from "lucide-react";

/**
 * Shown instead of the app when the page is opened in a normal browser.
 *
 * Presentation, not protection: the dev server still serves the bundle on
 * localhost, and the flag this is keyed off is a plain global anyone can set
 * from a console. It exists so the dev URL does not look like a working web
 * app - every real feature here talks to Rust over IPC and would fail anyway.
 */
export function BrowserNotice() {
  return (
    <div className="browser-notice">
      <MonitorX className="icon-xl" aria-hidden="true" />
      <h1 className="browser-notice__title">Desktop app only</h1>
      <p className="browser-notice__body">
        LimineTweakGUI reads and writes your bootloader configuration through
        its Rust backend, which a browser tab has no access to.
      </p>
      <p className="browser-notice__body">
        Run <code>npm run tauri dev</code> and use the window it opens.
      </p>
    </div>
  );
}
