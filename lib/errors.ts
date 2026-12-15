/** A problem the person can do something about. Its message is shown to them as it is. */
export class UserError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "UserError";
    this.status = status;
  }
}

export const notFound = (what: string) => new UserError(`${what} was not found.`, 404);
