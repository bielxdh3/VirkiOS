// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-loudnorm', () => {
  it('normalizes the sound and copies the picture', async () => {
    fake.probe = probeOf({ video: {}, audio: { sampleRate: 48000 } });
    const r = await runTool('video-loudnorm', { file: media('a.mp4') }, { target: -14 }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:linear=false', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', 't3.mp4']]);
    expect(r).toMatchObject({ name: 'a_loudnorm.mp4' });
  });

  it('refuses a video with no sound', async () => {
    fake.probe = probeOf({ video: {}, audio: false });
    expect(await runTool('video-loudnorm', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'no-audio' } });
  });
});
