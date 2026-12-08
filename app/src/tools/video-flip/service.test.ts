// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-flip', () => {
  it('runs the original arguments for the defaults', async () => {
    const { ctx, result } = runTool('video-flip', { file: media('clip.mp4') });
    const r = await result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-vf', 'hflip', '-c:v', 'libx264', '-preset', 'ultrafast', 't2.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_flipped.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
    expect(fake.opts).toBe(ctx);
  });

  it('flips upside down', async () => {
    await runTool('video-flip', { file: media('a.mp4') }, { orientation: 'vertical' }).result;
    expect(fake.exec[0][3]).toBe('vflip');
  });
});
