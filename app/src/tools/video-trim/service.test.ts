// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-trim', () => {
  it('keeps the whole video by default (no -to, like the original once the video loads)', async () => {
    const r = await runTool('video-trim', { file: media('clip.mp4') }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-c', 'copy', 't2.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_trimmed.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it('reads hh:mm:ss and fractions', async () => {
    await runTool('video-trim', { file: media('a.mp4') }, { range: '1:00:01 - 1:00:02,5' }).result;
    expect(fake.exec[0].slice(2, 6)).toEqual(['-ss', '3601', '-to', '3602.5']);
  });

  it('refuses a period that ends before it starts', async () => {
    expect(await runTool('video-trim', { file: media('a.mp4') }, { range: '9 - 3' }).result).toMatchObject({ status: 'error', error: { code: 'time-range' } });
    expect(fake.exec).toEqual([]);
  });

  it('goes to the end of the video when the end is left empty', async () => {
    await runTool('video-trim', { file: media('a.mp4') }, { range: '1:30 -' }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-ss', '90', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', 't2.mp4']]);
  });
});
