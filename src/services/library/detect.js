// Works out what a pasted URL is, and builds a canonical key for duplicate detection.

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif)$/i;
const DOC_EXT = /\.(pdf|docx?)$/i;

// Query params that only track where a link was shared from.
const TRACKING_PARAMS = /^(utm_.+|fbclid|gclid|igsh|igshid|si|feature|ref_src|ref_url|share_id)$/i;

/** Returns a URL object for valid http(s) input, otherwise null. */
export function parseUrl(input) {
  if (typeof input !== 'string') return null;
  try {
    const url = new URL(input.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function bareHost(url) {
  return url.hostname.toLowerCase().replace(/^(www\.|m\.|mobile\.|old\.|new\.)/, '');
}

const hostIs = (host, domain) => host === domain || host.endsWith(`.${domain}`);

export function detectCategory(url) {
  const host = bareHost(url);
  if (hostIs(host, 'youtube.com') || host === 'youtu.be') return 'youtube';
  if (hostIs(host, 'x.com') || hostIs(host, 'twitter.com')) return 'x';
  if (hostIs(host, 'instagram.com')) return 'instagram';
  if (hostIs(host, 'reddit.com') || host === 'redd.it') return 'reddit';
  if (IMAGE_EXT.test(url.pathname)) return 'image';
  if (DOC_EXT.test(url.pathname)) return 'doc';
  return 'link';
}

function youtubeId(url) {
  if (bareHost(url) === 'youtu.be') return url.pathname.split('/')[1] || null;
  if (url.searchParams.get('v')) return url.searchParams.get('v');
  const match = url.pathname.match(/^\/(shorts|embed|live)\/([^/?]+)/);
  return match ? match[2] : null;
}

/**
 * Same content -> same key, however the link was shared.
 * e.g. youtu.be/abc?si=x and youtube.com/watch?v=abc -> "youtube:abc"
 */
export function urlKeyFor(url, category) {
  if (category === 'youtube') {
    const id = youtubeId(url);
    if (id) return `youtube:${id}`;
  }
  if (category === 'x') {
    const match = url.pathname.match(/\/status(?:es)?\/(\d+)/);
    if (match) return `x:${match[1]}`;
  }
  if (category === 'reddit') {
    const match = url.pathname.match(/\/comments\/([a-z0-9]+)/i);
    if (match) return `reddit:${match[1].toLowerCase()}`;
  }
  if (category === 'instagram') {
    const match = url.pathname.match(/^\/(?!share\/)(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)(?:\/embed)?\/?$/i);
    if (match) return `instagram:${match[2]}`;
  }

  const clean = new URL(url.href);
  clean.hash = '';
  clean.hostname = bareHost(clean);
  clean.protocol = 'https:';
  for (const key of [...clean.searchParams.keys()]) {
    if (TRACKING_PARAMS.test(key) || (category === 'x' && (key === 's' || key === 't'))) {
      clean.searchParams.delete(key);
    }
  }
  clean.searchParams.sort();
  // "/post/" and "/post" are the same page (the root "/" is dropped too).
  clean.pathname = clean.pathname.replace(/\/+$/, '');
  return clean.toString().replace(/\/$/, '');
}

/** Title to use when nothing better can be fetched. */
export function fallbackTitle(url, category) {
  if (category === 'instagram' && /\/reels?\//i.test(url.pathname)) return 'Instagram reel';
  const labels = { youtube: 'YouTube video', x: 'Post on X', instagram: 'Instagram post', reddit: 'Reddit post' };
  if (labels[category]) return labels[category];
  const file = decodeURIComponent(url.pathname.split('/').pop() || '');
  if ((category === 'image' || category === 'doc') && file) return file;
  return bareHost(url) + (url.pathname !== '/' ? url.pathname : '');
}
