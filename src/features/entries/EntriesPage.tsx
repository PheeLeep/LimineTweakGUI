import { Page, PageStub } from "../../components/Page";
import type { Navigate } from "../../navigation";

export function EntriesPage({ onNavigate: _onNavigate }: { onNavigate: Navigate }) {
  return (
    <Page
      title="Boot entries"
      subtitle="Every entry Limine offers at boot, in the order it shows them."
    >
      <PageStub>No entries loaded yet.</PageStub>
    </Page>
  );
}
