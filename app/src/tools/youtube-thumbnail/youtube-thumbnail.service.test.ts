import { describe, expect, it } from 'vitest';
import { extractYoutubeId, getThumbnailUrl, getThumbnailUrls } from './youtube-thumbnail.service';

const ID = 'dQw4w9WgXcQ';

describe('extractYoutubeId', () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?feature=share&v=${ID}&t=10s`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://music.youtube.com/watch?v=${ID}`],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube-nocookie.com/embed/${ID}`],
    [`https://www.youtube.com/live/${ID}?feature=share`],
    [`youtube.com/watch?v=${ID}`],
    [`  ${ID}  `],
  ])('extracts the id from %s', (input) => {
    expect(extractYoutubeId(input)).toBe(ID);
  });

  it.each([[''], ['   '], ['https://example.com/watch?v=dQw4w9WgXcQ'], ['https://www.youtube.com/watch?v=short'], ['not a url'], ['https://youtu.be/']])(
    'returns null for %j',
    (input) => {
      expect(extractYoutubeId(input)).toBeNull();
    },
  );
});

describe('thumbnail urls', () => {
  it('builds a single url', () => {
    expect(getThumbnailUrl(ID, 'hqdefault')).toBe(`https://i.ytimg.com/vi/${ID}/hqdefault.jpg`);
  });

  it('lists all qualities in order', () => {
    expect(getThumbnailUrls(ID).map((t) => t.quality)).toEqual([
      'maxresdefault',
      'sddefault',
      'hqdefault',
      'mqdefault',
      'default',
    ]);
  });
});
