// A simple error that carries an HTTP status, so services can signal failures
// (validation, not-found, ...) without knowing about Express. The error
// middleware turns these into responses.
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
  }
}

export const badRequest = (msg) => new AppError(400, msg);
export const notFound = (msg) => new AppError(404, msg);
export const serverError = (msg) => new AppError(500, msg);
