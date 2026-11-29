import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-1 text-sm text-muted">The link may be old or mistyped.</p>
      <Link href="/" className={buttonClass("secondary", "mt-6")}>
        Go home
      </Link>
    </main>
  );
}
