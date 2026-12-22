import { it, expect } from 'vitest';
import { CourseResource as course } from '../src/resources/learning.js';

it('accepts web resources only', () => {
  const valid = (url) => course.createSchema.safeParse({ title:'Study', modules:[], sessions:[], resources:[{ title:'Course', url }] }).success;
  expect(valid('https://example.org')).toBe(true);
  expect(valid('data:text/html,example')).toBe(false);
});
