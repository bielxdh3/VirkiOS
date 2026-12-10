// What an SVG may reference. Anything that would make the browser fetch something (a stylesheet, a picture, a filter
// image, a remote `url(...)`) is removed: only things inside the file itself are kept.

/** True when every `url(...)` in the value points at an element of the same file (`url(#gradient)`). */
export function onlyLocalUrls(value: string): boolean {
  const text = value.toLowerCase();
  for (let at = text.indexOf('url('); at >= 0; at = text.indexOf('url(', at + 4)) {
    let i = at + 4;
    while (i < text.length && (text[i] === ' ' || text[i] === '"' || text[i] === '\'' || text[i] === '\t' || text[i] === '\n')) {
      i++;
    }
    if (text[i] !== '#') {
      return false;
    }
  }
  return true;
}

/** A value is safe to keep when it has no CSS escape (which could spell `url(`), no @import and only local urls. */
export function isSafeValue(value: string): boolean {
  return !value.includes('\\') && !/@import|expression\(|javascript:/i.test(value) && onlyLocalUrls(value);
}

/** The declarations of a `style` attribute that are safe, as `prop:value;prop:value`. */
export function cleanStyleAttribute(style: string): string {
  const kept: string[] = [];
  for (const piece of style.split(';')) {
    const colon = piece.indexOf(':');
    if (colon < 1) {
      continue;
    }
    const property = piece.slice(0, colon).trim().toLowerCase();
    const value = piece.slice(colon + 1).trim();
    if (/^[a-z][a-z-]*$/.test(property) && value && isSafeValue(value)) {
      kept.push(`${property}:${value}`);
    }
  }
  return kept.join(';');
}

/** An `href` may point inside the file (`#id`), and a picture may be embedded (`data:image/...`), nothing else. */
export function isSafeHref(value: string, tag: string): boolean {
  const href = value.trim();
  if (href.startsWith('#')) {
    return true;
  }
  return tag === 'image' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(href);
}
