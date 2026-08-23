import { Alert } from "react-bootstrap";
import { inspectManaged, type ManagedInfo } from "../../lib/managedConfig";
import { useConfig } from "./ConfigProvider";

/** What owns the open config, recomputed as it is edited. */
export function useManaged(): ManagedInfo {
  const { config } = useConfig();
  return inspectManaged(config);
}

export function ManagedNotice() {
  const info = useManaged();
  if (!info.managed) return null;

  const count = info.generated.size;

  return (
    <Alert variant="warning" className="mb-3">
      <Alert.Heading className="h6">
        {info.tools.join(" and ")} maintains part of this config.
      </Alert.Heading>
      <p className="mb-0 small">
        {count === 0
          ? "No entry here is generated yet, but this file is regenerated on kernel updates."
          : `${count} ${count === 1 ? "entry is" : "entries are"} rewritten on the next kernel update, so they are shown but not offered for editing.`}{" "}
        Change those at their source instead: {info.sources.join(" or ")}. Settings
        outside the generated entries, such as the theme, are yours to edit.
      </p>
    </Alert>
  );
}
