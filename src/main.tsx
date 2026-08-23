import React from "react";
import ReactDOM from "react-dom/client";
import { isTauri } from "@tauri-apps/api/core";
import App from "./App";
import { BrowserNotice } from "./components/BrowserNotice";

import "bootstrap/dist/css/bootstrap.min.css";
import "./styles/theme.css";
import "./styles/app.css";

// Outside the Tauri webview there is no IPC, so the app has nothing to talk
// to - render an explanation rather than a shell whose every action fails.
const Root = isTauri() ? App : BrowserNotice;

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
