/** A refusal that is safe to show to the person who asked. Any other error stays in our logs. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
