import { Page, PageStub } from "../../components/Page";
import type { Navigate } from "../../navigation";

type Props = { entryId: string; onNavigate: Navigate };

export function EntryDetail({ entryId, onNavigate: _onNavigate }: Props) {
  return (
    <Page title={entryId} subtitle="Protocol, kernel path, cmdline and modules.">
      <PageStub>Entry editor goes here.</PageStub>
    </Page>
  );
}
