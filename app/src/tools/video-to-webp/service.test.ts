// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-to-webp', () => {
  it('makes an animated, looping WebP without sound', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('video-to-webp', { file: media('clip.mp4') }, { fps: 10, width: 320, quality: 60 }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-vf', 'fps=10,scale=320:-2:flags=lanczos', '-c:v', 'libwebp_anim', '-quality', '60', '-loop', '0', '-an', '-fps_mode', 'vfr', 't3.webp']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip.webp' });
    expect(r.blob!.type).toBe('image/webp');
  });

  it('plays once when the loop is off', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('video-to-webp', { file: media('clip.mp4') }, { loop: false }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['-loop', '1']));
  });
});
