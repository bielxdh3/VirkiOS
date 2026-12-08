// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-loop', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await runTool('video-loop', { file: media('clip.mp4') }).result;
    expect(fake.exec).toEqual([['-stream_loop', '1', '-i', 't1.mp4', '-c:v', 'libx264', '-preset', 'ultrafast', 't2.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_looped.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it('one time keeps the file as it is', async () => {
    expect(await runTool('video-loop', { file: media('clip.mp4') }, { loops: 1 }).result).toEqual({ id: 'x', status: 'same' });
    expect(fake.exec).toEqual([]);
  });
});
