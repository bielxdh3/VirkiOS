// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-color', () => {
  it('adjusts the four values', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('video-color', { file: media('a.mp4') }, { brightness: 0.1, contrast: 1.2, saturation: 0.5, gamma: 2 }).result;
    expect(fake.exec[0][3]).toBe('eq=brightness=0.1:contrast=1.2:saturation=0.5:gamma=2,crop=trunc(iw/2)*2:trunc(ih/2)*2');
  });

  it('keeps the values inside the original limits', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('video-color', { file: media('a.mp4') }, { contrast: 9 }).result;
    expect(fake.exec[0][3]).toContain('contrast=4');
  });
});
