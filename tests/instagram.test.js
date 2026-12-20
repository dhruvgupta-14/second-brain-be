import { afterEach, describe, expect, it, vi } from 'vitest';
import { createItem, refreshPreview } from '../src/controllers/items.controller.js';
import { Item } from '../src/models/item.js';
import { cleanPreview, instagramPage, previewFields } from '../src/services/library/instagram.js';
import { fetchMetadata } from '../src/services/library/metadata.js';

const reel = 'https://www.instagram.com/reel/Ab_C-12/';
const media = 'https://scontent.example.cdninstagram.com/v/123.jpg';
const login = '<title>Login • Instagram</title><meta property="og:image" content="' + media + '">';
const html = (content) => new Response(content, { headers: { 'Content-Type': 'text/html' } });
const fetchReel = (link = reel) => fetchMetadata(new URL(link), 'instagram');

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Instagram link previews', () => {
  it('repairs an old reel without resetting its status, tags or annotation', async () => {
    const doc = Item.hydrate({ category: 'instagram', url: reel, title: 'Login • Instagram', status: 'done',
      thumbnail: 'https://static.cdninstagram.com/login.png', description: 'My note', tags: ['learn'], updatedAt: new Date() });
    vi.spyOn(Item, 'findById').mockResolvedValue(doc);
    const save = vi.spyOn(doc, 'save').mockResolvedValue(doc);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(html(`<meta property="og:image" content="${media}"><title>Recovered</title>`)));
    const res = { locals: { params: { id: doc.id } }, status: vi.fn().mockReturnThis(), json: vi.fn() };
    await refreshPreview({}, res);
    expect(save).toHaveBeenCalledOnce();
    expect(doc.$where.updatedAt).toEqual(doc.updatedAt);
    expect(doc.toObject()).toMatchObject({ title: 'Recovered', description: 'My note', thumbnail: media, status: 'done', tags: ['learn'] });
  });

  it('refreshes a duplicate link on re-save instead of duplicating the entry', async () => {
    const doc = Item.hydrate({ category: 'instagram', url: reel, title: 'My own title', tags: ['old'] });
    vi.spyOn(Item, 'findOne').mockResolvedValue(doc);
    vi.spyOn(doc, 'save').mockResolvedValue(doc);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(html(`<meta property="og:image" content="${media}">`)));
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    await createItem({ body: { url: reel + '?igsh=token', tags: ['new'] } }, res);
    expect(res.json.mock.calls[0][0].data).toMatchObject({ title: 'My own title', thumbnail: media, duplicate: true, tags: ['old', 'new'] });
  });

  it('keeps shortcode case and strips the username, mobile host and tracking parameters', () => {
    const phone = new URL('https://m.instagram.com/creator.name/reels/Ab_C-12/?igsh=private&utm_source=share#top');
    expect(instagramPage(phone).href).toBe(reel);
    expect(instagramPage(new URL('https://www.instagram.com/p/Ab_C-12/?img_index=2')).pathname).toBe('/p/Ab_C-12/');
  });

  it('resolves a mobile share and decodes the signed image query only once', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.redirect(reel + '?igsh=private', 302))
      .mockResolvedValueOnce(html(`<meta property="og:title" content="My reel">
        <meta content="${media}?a=12&amp;b=23" property="og:image">`));
    vi.stubGlobal('fetch', fetch);
    expect(await fetchReel('https://instagram.com/share/reel/TOKEN/?igsh=secret')).toMatchObject({
      title: 'My reel', thumbnail: media + '?a=12&b=23', siteName: 'Instagram',
    });
    expect(fetch.mock.calls.map(([url]) => url.href)).toEqual(['https://www.instagram.com/share/reel/TOKEN/', reel]);
  });

  it('uses a public embed poster instead of a sign-in preview or avatar', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(html(login))
      .mockResolvedValueOnce(html(`<img src="${media}/avatar"><video poster="${media}"></video>`));
    vi.stubGlobal('fetch', fetch);
    const result = await fetchReel();
    expect(result.thumbnail).toBe(media);
    expect(result.title).toBeUndefined();
    expect(fetch.mock.calls[1][0].href).toBe(reel + 'embed/');
  });

  it('discards a static image and uses a public Twitter card image', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(html(`<meta property="og:image" content="https://static.cdninstagram.com/rsrc.php/v1/foo">
      <meta name="twitter:image" content="${media}">`)));
    expect((await fetchReel()).thumbnail).toBe(media);
  });

  it('leaves no login data when both attempts are blocked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(html(login))));
    const result = await fetchReel();
    expect(result.thumbnail).toBeUndefined();
    expect(result.title).toBeUndefined();
    expect(result.description).toBeUndefined();
  });

  it.each(['https://www.instagram.com/accounts/login/?next=anything', 'https://other.example/reel/123/'])(
    'never requests a redirected login or external address %s', async (target) => {
      const fetch = vi.fn().mockResolvedValueOnce(Response.redirect(target, 302)).mockResolvedValueOnce(new Response(null, { status: 404 }));
      vi.stubGlobal('fetch', fetch);
      expect((await fetchReel()).thumbnail).toBeUndefined();
      expect(fetch.mock.calls.map(([url]) => url.href)).toEqual([reel, reel + 'embed/']);
    },
  );

  it('hides legacy login cards immediately without mutating the stored object', () => {
    const old = { category: 'instagram', url: reel, title: 'Instagram • Login', thumbnail: media, description: 'Welcome back to Instagram. Sign in to check out what your friends shared.' };
    expect(cleanPreview(old)).toMatchObject({ title: 'Instagram reel', thumbnail: null, description: null });
    expect(old.thumbnail).toBe(media);
    expect(previewFields(old, { title: 'Recovered', thumbnail: media })).toMatchObject({ title: 'Recovered', thumbnail: media });
    const link = { ...old, category: 'link' };
    expect(cleanPreview(link)).toBe(link);
  });

  it('protects saved notes, custom covers and good previews if refresh fails', () => {
    const old = { category: 'instagram', url: reel, title: 'Try on Saturday', description: 'My plan', thumbnail: media };
    expect(previewFields(old)).toMatchObject({ title: old.title, description: old.description, thumbnail: media });
    const custom = { ...old, file: { publicId: 'custom' }, thumbnail: 'https://res.cloudinary.com/example/cover.jpg' };
    expect(previewFields(custom, { thumbnail: media, title: 'Replacement', description: 'Caption' }))
      .toMatchObject({ title: old.title, description: old.description, thumbnail: custom.thumbnail });
  });
});
