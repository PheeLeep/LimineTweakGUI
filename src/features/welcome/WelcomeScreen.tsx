import { Button } from "react-bootstrap";
import { FileCode2, List, Sliders } from "lucide-react";
import { Page } from "../../components/Page";
import type { Navigate } from "../../navigation";

export function WelcomeScreen({ onNavigate }: { onNavigate: Navigate }) {
  return (
    <Page
      title="LimineTweakGUI"
      subtitle="Edit your Limine bootloader configuration without hand-writing limine.conf."
    >
      <div className="d-flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => onNavigate({ kind: "entries" })}>
          <List aria-hidden="true" />
          Boot entries
        </Button>
        <Button
          variant="outline-secondary"
          onClick={() => onNavigate({ kind: "general" })}
        >
          <Sliders aria-hidden="true" />
          General settings
        </Button>
        <Button
          variant="outline-secondary"
          onClick={() => onNavigate({ kind: "raw" })}
        >
          <FileCode2 aria-hidden="true" />
          Raw config
        </Button>
      </div>
    </Page>
  );
}
