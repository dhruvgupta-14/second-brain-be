import { expect, it } from 'vitest';
import { checkLink } from '../src/services/library/links.js';
import { urlKeyFor } from '../src/services/library/detect.js';

it('normalises named Instagram paths but keeps share tokens separate', () => {
  const key = (p) => urlKeyFor(new URL('https://www.instagram.com/' + p), 'instagram');
  expect(key('author/reel/ABC/?igsh=stuff')).toBe(key('p/ABC/'));
  expect(key('share/reel/ABC/')).not.toBe(key('p/ABC/'));
});
it('skips other hosts and treats blocked reads as inconclusive', async () => {
  const url = 'https://www.instagram.com/p/ABC/';
  expect(await checkLink('https://example.org/')).toBe('unsupported');
  expect(await checkLink(url, async () => ({ status:403 }))).toBe('unknown');
  expect(await checkLink(url, async () => ({ status:410 }))).toBe('unavailable');
});
