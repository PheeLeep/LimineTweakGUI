import { Page, PageStub } from "../../components/Page";

export function RawConfigPage() {
  return (
    <Page
      title="Raw config"
      subtitle="limine.conf as text, for anything the editor does not model yet."
      fill
    >
      <PageStub>Config editor goes here.</PageStub>
    </Page>
  );
}
