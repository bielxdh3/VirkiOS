// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-to-gif', () => {
  it('keeps the uploaded video container while making a palette and the GIF', async () => {
    const { ctx, result } = runTool('video-to-gif', { file: media('clip.webm') });
    const r = await result;
    expect(fake.exec).toEqual([
      ['-i', 't1.webm', '-vf', 'fps=10,scale=320:-1:flags=bicubic,palettegen', '-frames:v', '1', 't3.png'],
      ['-i', 't1.webm', '-i', 't3.png', '-ss', '0', '-filter_complex', 'fps=10,scale=320:-1:flags=bicubic[x];[x][1:v]paletteuse', 't2.gif'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip.gif' });
    expect(r.blob!.type).toBe('image/gif');
    expect(fake.opts).toBe(ctx);
  });

  it('reads times as mm:ss and uses the chosen quality', async () => {
    await runTool('video-to-gif', { file: media('c.mp4') }, { range: '00:05 - 1:10', quality: 'ultra' }).result;
    expect(fake.exec[0]).toEqual(['-ss', '5', '-t', '65', '-i', 't1.mp4', '-vf', 'fps=15,scale=640:-1:flags=lanczos,palettegen', '-frames:v', '1', 't3.png']);
    expect(fake.exec[1]).toEqual([
      '-i', 't1.mp4', '-i', 't3.png', '-ss', '5', '-to', '70',
      '-filter_complex', 'fps=15,scale=640:-1:flags=lanczos[x];[x][1:v]paletteuse', 't2.gif',
    ]);
  });

  it('falls back to a full-stream palette once when a ranged WebM palette cannot be made', async () => {
    fake.failNextExec = true;
    await runTool('video-to-gif', { file: media('clip.webm') }, { range: '1 - 2' }).result;
    expect(fake.exec).toEqual([
      ['-ss', '1', '-t', '1', '-i', 't1.webm', '-vf', 'fps=10,scale=320:-1:flags=bicubic,palettegen', '-frames:v', '1', 't3.png'],
      ['-i', 't1.webm', '-vf', 'fps=10,scale=320:-1:flags=bicubic,palettegen', '-frames:v', '1', 't3.png'],
      ['-i', 't1.webm', '-i', 't3.png', '-ss', '1', '-to', '2', '-filter_complex', 'fps=10,scale=320:-1:flags=bicubic[x];[x][1:v]paletteuse', 't2.gif'],
    ]);
    expect(fake.deleted).toEqual(['t3.png']);
  });

  it.each(['', '10', '10 - 5', '5 - 5', 'a - b', '- 5', ' - '])('refuses the period %j without starting ffmpeg', async (range) => {
    expect(await runTool('video-to-gif', { file: media('c.mp4') }, { range }).result).toMatchObject({ status: 'error', error: { code: 'time-range' } });
    expect(fake.exec).toEqual([]);
  });
});
