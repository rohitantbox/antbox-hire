/** A rule or input problem the person can fix. Shown as is; anything else is a bug. */
export class HireError extends Error {
  constructor(
    message: string,
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}
