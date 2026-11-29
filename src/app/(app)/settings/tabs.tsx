"use client";

import { usePathname } from "next/navigation";
import { LinkTabs } from "@/components/tab-nav";

export function SettingsTabs() {
  const p = usePathname();
  return (
    <LinkTabs
      tabs={[
        { href: "/settings", label: "Rules", active: p === "/settings" },
        { href: "/settings/scorecards", label: "Scorecards", active: p === "/settings/scorecards" },
        { href: "/settings/team", label: "Who has access", active: p === "/settings/team" },
        { href: "/settings/connections", label: "Connections", active: p === "/settings/connections" },
      ]}
    />
  );
}
