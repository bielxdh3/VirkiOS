// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-rotate', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await runTool('video-rotate', { file: media('clip.mp4') }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-vf', 'transpose=1', '-c:v', 'libx264', '-preset', 'ultrafast', 't2.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_rotated.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it.each([['180', 'transpose=2,transpose=2'], ['270', 'transpose=2']])('turns %s degrees', async (rotation, filter) => {
    await runTool('video-rotate', { file: media('a.mp4') }, { rotation }).result;
    expect(fake.exec[0][3]).toBe(filter);
  });
});
