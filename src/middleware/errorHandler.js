import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';

export function notFoundHandler(_req, res) {
  sendError(res, 404, 'NOT_FOUND', 'That endpoint does not exist.');
}

// Express 5 forwards errors thrown in async handlers here automatically.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) return sendError(res, err.status, err.code, err.message, err.details);

  // Uploads
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return sendError(res, 413, 'FILE_TOO_LARGE', 'That file is too large (10 MB maximum).');
    return sendError(res, 400, 'UPLOAD_ERROR', 'That upload could not be read. Send one file in the "file" field.');
  }
  if (err?.http_code) {
    // Error returned by Cloudinary
    console.error(`Cloudinary error ${err.http_code}: ${err.message}`);
    return sendError(res, 502, 'STORAGE_ERROR', 'File storage is not responding. Try again in a moment.');
  }

  // body-parser
  if (err?.type === 'entity.too.large') return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'That request is too large.');
  if (err?.type === 'entity.parse.failed') return sendError(res, 400, 'INVALID_JSON', 'The request body is not valid JSON.');

  // Mongoose / MongoDB
  if (err?.name === 'CastError') return sendError(res, 404, 'NOT_FOUND', 'Item not found.');
  if (err?.name === 'ValidationError') return sendError(res, 400, 'VALIDATION_ERROR', 'Some fields need attention.');
  if (err?.code === 11000) return sendError(res, 409, 'CONFLICT', 'That already exists.');

  // Never log messages or bodies: database error text can embed the private data being written.
  if (!env.isTest) {
    console.error(`Unhandled ${err?.name ?? 'error'}${err?.code ? ` (${err.code})` : ''} on ${req.method} ${req.path}`);
    if (!env.isProduction && err instanceof Error && !/^\/api\/vault/i.test(req.path)) console.error(err.stack);
  }
  sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong on the server. Try again in a moment.');
}
