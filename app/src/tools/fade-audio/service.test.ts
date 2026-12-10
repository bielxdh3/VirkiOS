// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { fadeFilter } from './service';

describe('fade-audio', () => {
  it('fades in at the start and out at the end', () => {
    expect(fadeFilter(2, 3, 60)).toBe('afade=t=in:st=0:d=2,afade=t=out:st=57:d=3');
  });

  it('shortens a fade that is longer than the clip', () => {
    expect(fadeFilter(5, 0, 2)).toBe('afade=t=in:st=0:d=2');
  });

  it('uses the probed length', async () => {
    fake.probe = probeOf({ duration: 10 });
    await runTool('fade-audio', { file: media('a.mp3', 'audio/mpeg') }, { fadeIn: 0, fadeOut: 4 }).result;
    expect(fake.exec[0]).toContain('afade=t=out:st=6:d=4');
  });

  it('refuses two zero fades without touching ffmpeg', async () => {
    expect(await runTool('fade-audio', { file: media('a.mp3', 'audio/mpeg') }, { fadeIn: 0, fadeOut: 0 }).result).toMatchObject({ status: 'error', error: { code: 'fade-none' } });
    expect(fake.exec).toEqual([]);
  });

  it('needs the length for a fade out', async () => {
    fake.probe = probeOf({ duration: null });
    expect(await runTool('fade-audio', { file: media('a.mp3', 'audio/mpeg') }).result).toMatchObject({ status: 'error', error: { code: 'no-length' } });
  });
});
