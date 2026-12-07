export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const excerpt = (text, max = 220) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max).trimEnd()}…` : flat;
};

/** A short window of `text` around the first match of `q`. */
export function snippet(text, q, radius = 70) {
  const flat = text.replace(/\s+/g, ' ').trim();
  const at = flat.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0) return excerpt(flat, radius * 2);
  const from = Math.max(0, at - radius);
  const to = Math.min(flat.length, at + q.length + radius);
  return `${from > 0 ? '…' : ''}${flat.slice(from, to).trim()}${to < flat.length ? '…' : ''}`;
}

/** Trim + cut to `max` chars. Returns undefined for empty / non-string input. */
export function clip(value, max) {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  if (!text) return undefined;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function decodeEntities(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

export function stripHtml(html) {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Accepts ["React", "#js"] or "react, js" and returns ["react", "js"]:
 * lowercase, no '#', spaces -> '-', unique, max 30 tags of 40 chars.
 */
export function normalizeTags(input) {
  const raw = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  const tags = raw
    .filter((tag) => typeof tag === 'string')
    .map((tag) => tag.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-').slice(0, 40))
    .filter(Boolean);
  return [...new Set(tags)].slice(0, 30);
}

/** First line of a note, used when no title is given. */
export function titleFromText(text) {
  const firstLine = text.split('\n').find((line) => line.trim()) || 'Untitled note';
  return clip(firstLine, 80);
}
