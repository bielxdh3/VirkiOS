// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-compress', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await runTool('video-compress', { file: media('clip.mp4') }).result;
    expect(fake.exec).toEqual([
      ['-i', 't1.mp4', '-vf', 'scale=480:-2', '-c:v', 'libx264', '-crf', '23', '-c:a', 'aac', '-b:a', '128k', 't2.mp4'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_compressed_480p.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });
});
