// Deleted library items sit in the trash for 30 days, then are removed for good
// (including their Cloudinary file).
import { trusted } from '../../lib/filters.js';
import { Item } from '../../models/item.js';
import { deleteFile } from './storage.js';

export const TRASH_DAYS = 30;

/** Permanently removes items in `filter` after deleting their files. Returns the count removed. */
export async function purgeItems(filter) {
  const items = await Item.find(filter).select('file').lean();
  const removable = [];
  for (const item of items) {
    try {
      await deleteFile(item.file);
      removable.push(item._id);
    } catch (err) {
      // Keep the item so the file isn't orphaned; it will be retried next run.
      console.error(`Could not delete file for item ${item._id}: ${err.message}`);
    }
  }
  if (removable.length) await Item.deleteMany({ _id: trusted({ $in: removable }) });
  return removable.length;
}

/** Permanently removes trashed items deleted on or before `cutoff`. */
export function purgeTrash(cutoff = new Date(Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000)) {
  return purgeItems({ deletedAt: trusted({ $ne: null, $lte: cutoff }) });
}

/** Runs on startup and every 6 hours (Render free instances sleep, so startup matters). */
export function scheduleTrashPurge() {
  const run = () =>
    purgeTrash()
      .then((count) => count && console.log(`Trash purge: removed ${count} item(s)`))
      .catch((err) => console.error(`Trash purge failed: ${err.name}`));
  run();
  setInterval(run, 6 * 60 * 60 * 1000).unref();
}
