/** Throw anywhere in a handler; the error handler turns it into { success: false, error }. */
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const Errors = {
  unauthenticated: () => new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.'),
  forbidden: (message, code = 'FORBIDDEN') => new AppError(403, code, message),
  notFound: (what = 'Item') => new AppError(404, 'NOT_FOUND', `${what} not found.`),
  conflict: (code, message, details) => new AppError(409, code, message, details),
  validation: (details) => new AppError(400, 'VALIDATION_ERROR', 'Some fields need attention.', details),
};
