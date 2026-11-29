import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { devLoginEnabled, signIn } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { safeNext } from "@/lib/redirect";
import { Button, Input, Label } from "@/components/ui";
import { Wordmark } from "@/components/logo";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  domain: "Please sign in with your @theantbox.com Google account.",
  not_in_people: "You're not in AntBox People yet, or your access has ended.",
  no_access: "You don't have access to Hire. Ask a Hire admin to grant it in AntBox People.",
  AccessDenied: "You don't have access to Hire. Ask a Hire admin to grant it in AntBox People.",
  CredentialsSignin: "No one with Hire access has that email.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : undefined);
  if (await getCurrentUser()) redirect(next);

  const errorKey = typeof params.error === "string" ? params.error : typeof params.code === "string" ? params.code : undefined;
  const error = errorKey ? (ERRORS[errorKey] ?? "Sign-in didn't work. Please try again.") : null;

  async function google() {
    "use server";
    await signIn("google", { redirectTo: next });
  }

  async function dev(formData: FormData) {
    "use server";
    try {
      await signIn("dev", { email: formData.get("email"), redirectTo: next });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/login?error=CredentialsSignin`);
      throw e;
    }
  }

  return (
    <main className="grid min-h-dvh md:grid-cols-[1.15fr_1fr]">
      <section className="relative flex flex-col gap-8 border-b border-line px-6 pt-12 pb-8 md:gap-12 md:border-r md:border-b-0 md:px-14 md:py-14 lg:px-[72px]">
        <div className="flex items-center gap-2.5">
          <Wordmark height={22} />
          <span className="font-display text-[17px] font-medium text-muted">Hire</span>
        </div>

        <div className="max-w-[520px]">
          <h1 className="text-[30px] leading-[1.15] font-semibold tracking-[-0.025em] md:text-[46px] md:leading-[1.1]">
            Skills over degrees.{" "}
            <span className="bg-gradient-to-r from-brand to-[oklch(0.68_0.17_35)] bg-clip-text text-transparent">Hire on Proof of Work.</span>
          </h1>
          <p className="mt-4 hidden text-[16px] leading-relaxed text-ink-2 md:block">
            Campuses, referrals, interviews and offers for AntBox&apos;s interns and our own team, in one place.
          </p>
        </div>

        <ProductPreview />

        <p className="mt-auto hidden text-[12.5px] text-muted md:block">© {new Date().getFullYear()} AntBox</p>
      </section>

      <section className="flex items-start justify-center bg-surface px-6 py-10 shadow-[0_0_60px_-30px_rgb(24_24_27/0.25)] md:items-center md:py-12">
        <div className="animate-fade-in w-full max-w-[360px]">
          <h2 className="text-[24px] font-semibold tracking-[-0.02em]">Sign in</h2>
          <p className="mt-2 text-[14.5px] text-ink-2">Use your @theantbox.com Google account.</p>

          {error ? (
            <p role="alert" className="mt-6 rounded-xl border border-bad-dot/30 bg-bad-soft px-3.5 py-2.5 text-[13.5px] text-bad">
              {error}
            </p>
          ) : null}

          <form action={google} className="mt-7">
            <Button type="submit" variant="secondary" className="h-12 w-full rounded-xl border-line-strong text-[15px]">
              <GoogleMark />
              Continue with Google
            </Button>
          </form>
          <p className="mt-5 text-[13px] text-muted">Trouble signing in? Message a founder on Slack.</p>

          {devLoginEnabled ? (
            <form action={dev} className="mt-8 space-y-2 border-t border-dashed border-line-strong pt-6">
              <Label htmlFor="email">Developer sign-in · local only</Label>
              <Input id="email" name="email" type="email" placeholder="name@theantbox.com" required />
              <Button type="submit" variant="ghost" className="w-full">
                Sign in without Google
              </Button>
            </form>
          ) : null}
        </div>
      </section>
    </main>
  );
}

/** A quiet, decorative glimpse of the app. */
function ProductPreview() {
  return (
    <div aria-hidden className="animate-[rise_600ms_cubic-bezier(0.2,0.8,0.2,1)_both] pointer-events-none grid max-w-[560px] gap-3.5 select-none">
      <div className="flex items-center gap-4 rounded-[20px] border border-line bg-surface px-5 py-4 shadow-lg md:px-6 md:py-5">
        <div className="min-w-0 flex-1">
          <p className="text-[12.5px] text-muted">Hired this cohort</p>
          <p className="mt-1 flex items-center gap-2 font-display text-[22px] font-semibold tracking-[-0.02em] tabular-nums md:text-[28px]">
            <span className="h-2 w-2 rounded-full bg-ok-dot" />
            38
          </p>
          <p className="hidden text-[13px] text-ink-2 md:block">From 9 campuses and 7 referrals</p>
        </div>
        <span className="flex h-10 items-center rounded-xl bg-strong px-4 text-[14px] font-medium text-on-strong">Open a role</span>
      </div>
      <div className="hidden grid-cols-3 gap-3.5 md:grid">
        {[
          ["In interviews", "23"],
          ["Feedback owed", "4"],
          ["Offers out", "6"],
        ].map(([label, n]) => (
          <div key={label} className="rounded-[14px] border border-line bg-surface px-4 py-3.5">
            <p className="text-[12px] text-muted">{label}</p>
            <p className="mt-1 font-display text-[22px] font-semibold">{n}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
