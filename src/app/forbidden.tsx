import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function Forbidden() {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-xl font-semibold">You don&apos;t have access to this page</h1>
      <p className="mt-1 text-sm text-muted">If you think you should, ask an admin.</p>
      <Link href="/" className={buttonClass("secondary", "mt-6")}>
        Go home
      </Link>
    </main>
  );
}
