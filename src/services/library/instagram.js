import { decodeEntities } from '../../utils/text.js';
import { fallbackTitle, parseUrl } from './detect.js';

const LOGIN_TITLE = /^(?:instagram\s*(?:[•|·:–—-]\s*)?(?:log\s*in|sign\s*(?:in|up)|create an account)(?:\s+or\s+sign\s*up)?|(?:log\s*in|sign\s*(?:in|up)|create an account)(?:\s+or\s+sign\s*up)?(?:\s+to)?\s*(?:[•|·:–—-]\s*)?instagram|log\s*in|sign\s*up|welcome back to instagram|page not found\s*[•|·:–—-]?\s*instagram)[.!]?$/i;
const LOGIN_DESCRIPTION = /^(?:welcome back to instagram[.!]|log (?:in|into) (?:to )?instagram (?:to|and)|sign in to (?:instagram|check out what your friends)|create an account or log in to instagram|join instagram (?:today|to)|see photos and videos from your friends)/i;

const loginTitle = (value) => LOGIN_TITLE.test(value?.trim() ?? '');
const loginDescription = (value) => LOGIN_DESCRIPTION.test(value?.trim() ?? '');

export function instagramImage(value) {
  const url = parseUrl(value);
  if (!url || url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  if (!/(^|\.)(cdninstagram\.com|fbcdn\.net)$/.test(url.hostname)) return null;
  if (/^(?:static|lookaside|external)[.-]/.test(url.hostname) || /\/(?:rsrc\.php|static|images\/ico|login|accounts)(?:\/|$)|(?:logo|favicon|login[_-]?page)/i.test(url.pathname)) return null;
  return url.href;
}

// Keep the saved link unchanged. Request only the public page without the
// phone's tracking parameters. Share tokens are not post shortcodes.
export function instagramPage(url) {
  if (!url || !/^(?:(?:www|m|mobile)\.)?instagram\.com$/i.test(url.hostname) || url.port || url.username || url.password) return null;
  const path = url.pathname;
  const direct = path.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)(?:\/embed)?\/?$/i);
  let clean = path;
  if (!/^\/share\/(?:[a-z]+\/)?[\w-]+\/?$/i.test(path)) {
    if (direct) clean = `/${direct[1].toLowerCase().replace('reels', 'reel')}/${direct[2]}/`;
    else if (!/^\/[\w.]+\/?$/.test(path) || /^\/(?:accounts|login|challenge|checkpoint|consent|privacy|auth|share)\/?$/i.test(path)) return null;
  }
  return new URL(`https://www.instagram.com${clean}`);
}

export function instagramMetadata(tags, title, html) {
  if ([title, tags['og:title'], tags['twitter:title']].some(loginTitle) ||
      [tags.description, tags['og:description'], tags['twitter:description']].some(loginDescription) ||
      /\/accounts\/login\b/i.test(tags['og:url'] ?? '')) return {};
  const caption = tags['og:title'] || tags['twitter:title'] || title;
  let thumbnail = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src']
    .map((name) => instagramImage(tags[name])).find(Boolean);
  if (!thumbnail) {
    // The public embed may contain a poster. Avoid avatars and suggested posts.
    for (const [tag] of html.matchAll(/<(?:video|img)\b[^>]*>/gi)) {
      const attr = /^<video\b/i.test(tag) ? /\sposter=["']([^"']+)/i :
        /\sclass=["'][^"']*\bEmbeddedMediaImage\b/i.test(tag) ? /\ssrc=["']([^"']+)/i : null;
      const image = attr && tag.match(attr)?.[1];
      if (image && (thumbnail = instagramImage(decodeEntities(image)))) break;
    }
  }
  return {
    title: /^instagram$/i.test(caption?.trim()) ? undefined : caption,
    description: tags['og:description'] || tags.description || tags['twitter:description'],
    thumbnail, author: tags.author,
  };
}

// Also used when reading pre-fix records. Leave personal titles and notes alone.
export function previewFields(item, meta = {}) {
  const generic = !item.title || loginTitle(item.title) || /^instagram(?: post| reel)?$/i.test(item.title.trim());
  const oldImage = loginTitle(item.title) || loginDescription(item.description) ? null : instagramImage(item.thumbnail);
  const url = parseUrl(item.url);
  const fallback = url ? fallbackTitle(url, 'instagram') : 'Instagram post';
  return {
    title: generic ? meta.title || fallback : item.title,
    description: loginDescription(item.description) ? meta.description || null : item.description || meta.description || null,
    thumbnail: item.file?.publicId ? item.thumbnail : meta.thumbnail || oldImage,
    siteName: 'Instagram',
  };
}

export function cleanPreview(item) {
  return item.category === 'instagram' ? { ...item, ...previewFields(item) } : item;
}
