import { z } from 'zod';
import { isRealDay } from '../utils/dates.js';
import { normalizeTags } from '../utils/text.js';

/** A MongoDB ObjectId as it appears in URLs and JSON: 24 hex characters. */
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'That is not a valid id.');
export const optionalId = objectId.nullish();

export const idParams = z.object({ id: objectId });

/** A calendar day, 'YYYY-MM-DD'. */
export const day = z.string().refine(isRealDay, 'Use a real date in the format YYYY-MM-DD.');
export const optionalDay = day.nullish();

export const shortText = (max) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
export const longText = z.string().max(20_000, 'That is too long (20,000 characters maximum).');
export const nameField = (what, max = 200) =>
  z.string().trim().min(1, `Give the ${what} a name.`).max(max, `Use ${max} characters or fewer.`);
export const percent = z.number().int().min(0).max(100);

/** Every field optional, but at least one must be sent. */
export const partialNonEmpty = (shape) =>
  z.object(shape).partial().refine((d) => Object.keys(d).length > 0, { message: 'Nothing to update.' });

export const reorderBody = z.object({
  ids: z
    .array(objectId)
    .min(1)
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Each item can appear only once.' }),
});

/** Clients send their own local date so "today" is never wrong because of the server's time zone. */
export const todayQuery = z.object({ today: day.optional() });

export const archivedQuery = z.enum(['true', 'false', 'all']).default('false');
export const searchText = z.string().trim().max(100).optional();

/** ["React", "#js"] or "react, js" → ["react", "js"] */
export const tagsField = z
  .union([z.array(z.string().max(100)).max(50), z.string().max(2000)])
  .transform(normalizeTags);
