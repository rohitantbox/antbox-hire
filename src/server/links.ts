/** Base URL for links back into Hire from Pit and People. */
export function hireOrigin() {
  return (process.env.HIRE_URL ?? process.env.AUTH_URL ?? "https://hire.theantbox.com").replace(/\/$/, "");
}
