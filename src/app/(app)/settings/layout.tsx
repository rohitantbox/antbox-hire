import { PageHeader } from "@/components/ui";
import { requireCapability } from "@/lib/session";
import { SettingsTabs } from "./tabs";

export default async function SettingsLayout({ children }: LayoutProps<"/settings">) {
  await requireCapability("settings.manage");
  return (
    <>
      <PageHeader title="Settings" description="Every rule Hire follows. Who can use Hire is granted in AntBox People." tabs={<SettingsTabs />} />
      {children}
    </>
  );
}
