/** The native window this webview lives in.
 *
 *  Undecorated (see tauri.conf.json), so the navbar doubles as the titlebar:
 *  it carries `data-tauri-drag-region` and its own window buttons.
 */

import { getCurrentWindow } from "@tauri-apps/api/window";

export const appWindow = getCurrentWindow();
