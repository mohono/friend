/** Errors that map to an HTTP response. Messages are user-facing, hence Persian. */
export class HttpError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): HttpError {
  return new HttpError(400, message, details);
}

export function notFound(what: string): HttpError {
  return new HttpError(404, `${what} پیدا نشد.`);
}

export function conflict(message: string): HttpError {
  return new HttpError(409, message);
}

