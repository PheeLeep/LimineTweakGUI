import { useState } from "react";
import { AppNavbar } from "./components/AppNavbar";
import { AppSidebar } from "./components/AppSidebar";
import { AboutPage } from "./features/about/AboutPage";
import { AppearancePage } from "./features/appearance/AppearancePage";
import { ConfigProvider } from "./features/config/ConfigProvider";
import { EntriesPage } from "./features/entries/EntriesPage";
import { EntryDetail } from "./features/entries/EntryDetail";
import { GeneralPage } from "./features/general/GeneralPage";
import { RawConfigPage } from "./features/rawconfig/RawConfigPage";
import { WelcomeScreen } from "./features/welcome/WelcomeScreen";
import { useContextMenuGuard } from "./lib/useContextMenuGuard";
import { MotionProvider } from "./theme/MotionProvider";
import { ThemeProvider } from "./theme/ThemeProvider";
import type { View } from "./navigation";

function App() {
  return (
    <ThemeProvider>
      <MotionProvider>
        <ConfigProvider>
          <AppShell />
        </ConfigProvider>
      </MotionProvider>
    </ThemeProvider>
  );
}

/** Remounts the pane on navigation so its enter animation replays. */
function paneKey(view: View): string {
  return view.kind === "entry" ? `entry:${view.entryId}` : view.kind;
}

function AppShell() {
  const [view, setView] = useState<View>({ kind: "welcome" });
  const [sidebarHidden, setSidebarHidden] = useState(false);

  useContextMenuGuard();

  return (
    <div className="app-shell">
      <AppNavbar
        sidebarHidden={sidebarHidden}
        onToggleSidebar={() => setSidebarHidden((hidden) => !hidden)}
      />

      <div className="app-body">
        <AppSidebar view={view} onNavigate={setView} hidden={sidebarHidden} />

        <main className="app-main">
          <div className="app-pane" key={paneKey(view)}>
            {view.kind === "welcome" && <WelcomeScreen onNavigate={setView} />}
            {view.kind === "entries" && <EntriesPage onNavigate={setView} />}
            {view.kind === "entry" && (
              <EntryDetail entryId={view.entryId} onNavigate={setView} />
            )}
            {view.kind === "general" && <GeneralPage />}
            {view.kind === "appearance" && <AppearancePage />}
            {view.kind === "raw" && <RawConfigPage />}
            {view.kind === "about" && <AboutPage />}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
