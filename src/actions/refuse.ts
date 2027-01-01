/** Stops a change and tells the person why. */
export class Refuse extends Error {
  constructor(message: string, public status = 400, public data?: unknown) { super(message); }
}
