// Keeps the uploaded file in memory and streams it straight to Cloudinary,
// so nothing is written to disk (Render's free disk is wiped on restart anyway).
import multer from 'multer';
import { detectFileKind } from '../services/library/storage.js';
import { AppError } from '../utils/errors.js';

export const MAX_FILE_BYTES = 10 * 1024 * 1024; // Cloudinary free plan limit

export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (detectFileKind(file)) return cb(null, true);
    cb(new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Unsupported file type. Allowed: jpg, png, webp, gif, pdf, doc, docx.'));
  },
}).single('file');
