/** AntBox runs on India time; the server runs on UTC. Always derive "today" in IST. */
export const TIME_ZONE = "Asia/Kolkata";

export function todayIST(now = new Date()): string {
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The current time, for server components that compare against it (one request = one render). */
export const nowMs = () => Date.now();

/** The date `days` from today in IST, as YYYY-MM-DD. */
export const daysFromTodayIST = (days: number) => todayIST(new Date(nowMs() + days * 86_400_000));
