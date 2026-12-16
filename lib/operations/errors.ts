// A refused operations transaction: a code for tests and a message for the coach.
export class RecordError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RecordError';
  }
}
