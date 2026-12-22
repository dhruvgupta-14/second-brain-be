import { it, expect } from 'vitest';
import { bulkBody } from '../src/services/library/bulk.js';

it('requires distinct IDs and action-specific inputs for library edits', () => {
  const id = 'a'.repeat(24);
  expect(bulkBody.safeParse({ ids:[id,id], action:'trash' }).success).toBe(false);
  expect(bulkBody.safeParse({ ids:[id], action:'move' }).success).toBe(false);
  expect(bulkBody.parse({ ids:[id], action:'tag', tags:'React, react' }).tags).toEqual(['react']);
});
