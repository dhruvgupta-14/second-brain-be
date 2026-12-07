// Fetches a title / description / thumbnail for a pasted URL.
// Uses free, keyless oEmbed endpoints where they exist, otherwise the page's
// Open Graph tags. Never throws: if a site blocks us we just return {}.
import { clip, decodeEntities, stripHtml } from '../../utils/text.js';

const USER_AGENT = 'Mozilla/5.0 (compatible; SecondBrainBot/3.0)';
const TIMEOUT_MS = 6000;
const MAX_HTML_BYTES = 512 * 1024; // OG tags live in <head>; no need for the whole page

async function getJson(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getHtmlHead(url) {
  const res = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!(res.headers.get('content-type') || '').includes('html')) return '';

  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  while (size < MAX_HTML_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  reader.cancel().catch(() => {});
  return Buffer.concat(chunks).toString('utf8');
}

function parseOpenGraph(html, pageUrl) {
  const meta = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const attrs = {};
    for (const [, name, , dq, sq] of tag.matchAll(/([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
      attrs[name.toLowerCase()] = dq ?? sq;
    }
    const key = (attrs.property || attrs.name || '').toLowerCase();
    if (key && attrs.content && !(key in meta)) meta[key] = decodeEntities(attrs.content);
  }
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];

  let thumbnail = meta['og:image'] || meta['twitter:image'];
  if (thumbnail) {
    try {
      thumbnail = new URL(thumbnail, pageUrl).href;
    } catch {
      thumbnail = undefined;
    }
  }

  return {
    title: meta['og:title'] || meta['twitter:title'] || (titleTag && decodeEntities(titleTag.trim())),
    description: meta['og:description'] || meta['description'] || meta['twitter:description'],
    thumbnail,
    siteName: meta['og:site_name'],
    author: meta['author'],
  };
}

async function fromYouTube(url) {
  const data = await getJson(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.href)}`);
  return { title: data.title, author: data.author_name, thumbnail: data.thumbnail_url, siteName: 'YouTube' };
}

async function fromX(url) {
  const data = await getJson(`https://publish.twitter.com/oembed?omit_script=true&dnt=true&url=${encodeURIComponent(url.href)}`);
  const text = stripHtml(data.html?.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] || '');
  return {
    title: text ? `${data.author_name}: ${clip(text, 120)}` : `Post by ${data.author_name}`,
    description: text,
    author: data.author_name,
    siteName: 'X',
  };
}

async function fromReddit(url) {
  try {
    const data = await getJson(`https://www.reddit.com/oembed?url=${encodeURIComponent(url.href)}`);
    const subreddit = url.pathname.match(/^\/r\/([^/]+)/)?.[1];
    return { title: data.title, author: data.author_name, siteName: subreddit ? `r/${subreddit}` : 'Reddit' };
  } catch {
    return { ...parseOpenGraph(await getHtmlHead(url), url), siteName: 'Reddit' };
  }
}

/** Returns { title?, description?, thumbnail?, author?, siteName? }. */
export async function fetchMetadata(url, category) {
  try {
    let meta;
    switch (category) {
      case 'youtube':
        meta = await fromYouTube(url);
        break;
      case 'x':
        meta = await fromX(url);
        break;
      case 'reddit':
        meta = await fromReddit(url);
        break;
      case 'image':
        meta = { thumbnail: url.href };
        break;
      case 'doc':
        meta = {};
        break;
      default: // instagram + generic links
        meta = parseOpenGraph(await getHtmlHead(url), url);
        if (category === 'instagram') {
          meta.siteName = 'Instagram';
          // Instagram usually serves a login wall whose title is just "Instagram".
          if (!meta.title || meta.title.trim().toLowerCase() === 'instagram') meta.title = undefined;
        }
    }
    return {
      title: clip(meta.title, 300),
      description: clip(meta.description, 2000),
      thumbnail: meta.thumbnail || undefined,
      author: clip(meta.author, 200),
      siteName: clip(meta.siteName, 200),
    };
  } catch (err) {
    console.warn(`Metadata fetch failed for ${url.hostname}: ${err.message}`);
    return {};
  }
}
