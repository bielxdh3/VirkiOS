// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('reverse-audio', () => {
  it('reverses the sound', async () => {
    const r = await runTool('reverse-audio', { file: media('a.flac', 'audio/flac') }).result;
    expect(fake.exec[0]).toEqual(['-i', 't1.flac', '-vn', '-af', 'areverse', '-c:a', 'flac', 't3.flac']);
    expect(r).toMatchObject({ name: 'a_reversed.flac' });
  });

  it('refuses audio too long to hold in memory', async () => {
    fake.probe = probeOf({ duration: 3600 });
    expect(await runTool('reverse-audio', { file: media('long.mp3', 'audio/mpeg') }).result).toMatchObject({ status: 'error', error: { code: 'too-long' } });
    expect(fake.exec).toEqual([]);
  });
});
