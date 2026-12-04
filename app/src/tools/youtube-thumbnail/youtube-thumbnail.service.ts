const ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

export const THUMBNAIL_QUALITIES = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'] as const;
export type ThumbnailQuality = (typeof THUMBNAIL_QUALITIES)[number];

/** Extracts the 11-char video ID from a YouTube URL (watch?v=, youtu.be/, shorts/, embed/, live/, v/) or a bare ID. */
export function extractYoutubeId(input: string): string | null {
  const value = input.trim();
  if (!value) {
    return null;
  }
  if (ID_REGEX.test(value)) {
    return value;
  }

  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
  let candidate: string | null | undefined;

  if (host === 'youtu.be') {
    candidate = url.pathname.split('/')[1];
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, kind, id] = url.pathname.split('/');
    if (kind === 'watch') {
      candidate = url.searchParams.get('v');
    } else if (['shorts', 'embed', 'live', 'v'].includes(kind)) {
      candidate = id;
    }
  }

  return candidate && ID_REGEX.test(candidate) ? candidate : null;
}

export function getThumbnailUrl(id: string, quality: ThumbnailQuality): string {
  return `https://i.ytimg.com/vi/${id}/${quality}.jpg`;
}

export function getThumbnailUrls(id: string) {
  return THUMBNAIL_QUALITIES.map((quality) => ({ quality, url: getThumbnailUrl(id, quality) }));
}
