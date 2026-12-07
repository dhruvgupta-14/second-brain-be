// Cloudinary file storage (free plan).
// Images are stored as "image" resources (so Cloudinary can make thumbnails);
// PDF / Word files are stored as "raw" resources (served as-is).
import path from 'node:path';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config/env.js';

cloudinary.config({
  cloud_name: env.cloudinary.cloudName,
  api_key: env.cloudinary.apiKey,
  api_secret: env.cloudinary.apiSecret,
  secure: true,
});

const IMAGE_TYPES = {
  mimes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  exts: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
};
const DOC_TYPES = {
  mimes: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  exts: ['.pdf', '.doc', '.docx'],
};

/** Returns "image", "doc", or null if the file type isn't allowed. */
export function detectFileKind(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (IMAGE_TYPES.mimes.includes(file.mimetype) && IMAGE_TYPES.exts.includes(ext)) return 'image';
  if (DOC_TYPES.exts.includes(ext) && (DOC_TYPES.mimes.includes(file.mimetype) || file.mimetype === 'application/octet-stream')) {
    return 'doc';
  }
  return null;
}

function slugify(name) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50) || 'file'
  );
}

/** Uploads a multer in-memory file. Resolves to Cloudinary's upload result. */
export function uploadFile(file, kind) {
  const ext = path.extname(file.originalname).toLowerCase();
  const unique = `${slugify(path.basename(file.originalname, ext))}-${Date.now().toString(36)}`;
  const options = {
    folder: env.cloudinary.folder,
    resource_type: kind === 'image' ? 'image' : 'raw',
    // Raw files keep their extension in the public id so the URL downloads correctly.
    public_id: kind === 'image' ? unique : `${unique}${ext}`,
  };

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => (err ? reject(err) : resolve(result)));
    stream.end(file.buffer);
  });
}

export function imageThumbnailUrl(publicId) {
  return cloudinary.url(publicId, {
    width: 480,
    height: 480,
    crop: 'limit',
    quality: 'auto',
    fetch_format: 'auto',
    secure: true,
  });
}

/** Deletes a stored file ({ publicId, resourceType }). Throws if Cloudinary can't be reached. */
export async function deleteFile(file) {
  if (!file?.publicId) return;
  const result = await cloudinary.uploader.destroy(file.publicId, {
    resource_type: file.resourceType,
    invalidate: true,
  });
  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error(`Cloudinary could not delete ${file.publicId}: ${result.result}`);
  }
}
