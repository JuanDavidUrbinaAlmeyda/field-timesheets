export type ErrorCode = 'invalid' | 'wrong_credentials' | 'signed_out' | 'not_allowed' | 'not_found' | 'not_waiting' | 'closed' | 'too_many_attempts' | 'server';

/** The code is turned into words by the screen, in the person's language. */
export class UserError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 429,
    readonly code: ErrorCode,
  ) {
    super(code);
  }
}
