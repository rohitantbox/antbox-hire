import Link from "next/link";
import { Suspense } from "react";
import { LogOut, Settings } from "lucide-react";
import { signOut } from "@/auth";
import { requireUser } from "@/lib/session";
import { can, ROLE_LABEL } from "@/lib/permissions";
import { PRODUCT_NAME } from "@/lib/config";
import { Avatar } from "@/components/ui";
import { Wordmark } from "@/components/logo";
import { BottomNav, NewMenu, SideNav, type NavKey, type NewOption } from "@/components/nav";
import { navSummary } from "@/server/nav";
import { appUrl } from "@/server/outbox";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette, SearchButton, type QuickAction } from "@/components/command-palette";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const pit = appUrl("PIT", "/");
  const summary = await navSummary(user);
  const show: NavKey[] = [
    "today",
    ...(can(user, "pipeline.view") ? (["roles", "candidates"] as const) : []),
    "interviews",
    ...(can(user, "referrals.triage") ? (["referrals"] as const) : []),
    ...(can(user, "offers.view") ? (["offers"] as const) : []),
    ...(can(user, "universities.view") ? (["universities", "cohorts"] as const) : []),
    ...(can(user, "insights.view") ? (["insights"] as const) : []),
  ];
  const newOptions: NewOption[] = [
    ...(can(user, "roles.edit") ? [{ href: "/roles/new", label: "Role", note: "An intern intake or a position on our team", icon: "role" as const }] : []),
    ...(can(user, "candidates.edit") ? [{ href: "/candidates/new", label: "Candidate", note: "Someone to consider: from a campus, an application or a DM", icon: "candidate" as const }] : []),
    ...(can(user, "universities.edit") ? [{ href: "/universities?new=1", label: "University", note: "A campus we're talking to or recruit from", icon: "university" as const }] : []),
  ];
  const quick: QuickAction[] = [
    { label: "Today", href: "/" },
    { label: "My interviews", href: "/interviews" },
    ...(can(user, "roles.edit") ? [{ label: "Open a role", href: "/roles/new" }] : []),
    ...(can(user, "candidates.edit") ? [{ label: "Add a candidate", href: "/candidates/new" }] : []),
    ...(can(user, "referrals.triage") ? [{ label: "Referrals inbox", href: "/referrals" }] : []),
    ...(can(user, "universities.view") ? [{ label: "Universities", href: "/universities" }, { label: "Cohort pipeline", href: "/cohorts" }] : []),
    ...(can(user, "insights.view") ? [{ label: "Hiring numbers", href: "/insights" }] : []),
    ...(can(user, "settings.manage") ? [{ label: "Settings", href: "/settings" }, { label: "Connections to People and Pit", href: "/settings/connections" }] : []),
  ];
  const role = ROLE_LABEL.find(([p]) => user.permissions.has(p))?.[1] ?? PRODUCT_NAME;

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-30 hidden h-dvh flex-col gap-4 border-r border-line px-3 py-4 md:flex">
        <Link href="/" aria-label={`AntBox ${PRODUCT_NAME} home`} className="flex h-9 items-center gap-2 rounded-[10px] px-2.5">
          <Wordmark height={18} />
          <span className="font-display text-[15px] font-medium text-muted">{PRODUCT_NAME}</span>
        </Link>
        <div className="flex items-center gap-1.5">
          <NewMenu options={newOptions} compact />
          <SearchButton className="min-w-0 flex-1" />
        </div>
        <Suspense fallback={null}>
          <SideNav summary={summary} show={show} pitUrl={pit} />
        </Suspense>
        <div className="mt-auto flex flex-wrap items-center gap-1 rounded-xl p-1.5">
          <div className="flex w-full min-w-0 items-center gap-2.5 p-1">
            <Avatar name={user.name} src={user.photoUrl} size={32} />
            <span className="min-w-0">
              <span className="block truncate font-display text-[13.5px] font-medium">{user.name}</span>
              <span className="block truncate text-[12px] text-muted">{role}</span>
            </span>
          </div>
          {can(user, "settings.manage") ? (
            <Link href="/settings" aria-label="Settings" title="Settings" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2 hover:text-ink">
              <Settings size={15} aria-hidden />
            </Link>
          ) : null}
          <ThemeToggle />
          <form action={logout}>
            <button type="submit" aria-label="Sign out" title="Sign out" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2 hover:text-ink">
              <LogOut size={15} aria-hidden />
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="glass-bar sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line px-4 md:hidden">
          <Link href="/" aria-label={`AntBox ${PRODUCT_NAME} home`} className="flex items-center gap-2">
            <Wordmark height={16} />
            <span className="font-display text-[14px] font-medium text-muted">{PRODUCT_NAME}</span>
          </Link>
          <div className="flex items-center gap-1">
            <SearchButton className="w-auto border-0 shadow-none" />
            <NewMenu options={newOptions} compact align="right" />
            {can(user, "settings.manage") ? (
              <Link href="/settings" aria-label="Settings" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2">
                <Settings size={15} aria-hidden />
              </Link>
            ) : null}
            <ThemeToggle />
            <form action={logout}>
              <button type="submit" aria-label="Sign out" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2">
                <LogOut size={15} aria-hidden />
              </button>
            </form>
          </div>
        </header>
        <main className="min-h-dvh">
          <div className="animate-fade-in mx-auto w-full max-w-[1120px] px-4 pt-6 pb-28 md:px-10 md:pt-9 md:pb-16">{children}</div>
        </main>
      </div>
      <Suspense fallback={null}>
        <BottomNav summary={summary} show={show} pitUrl={pit} />
      </Suspense>
      <CommandPalette actions={quick} />
    </div>
  );
}
