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
  it('makes a palette and then the GIF with the original arguments for the whole video by default', async () => {
    const { ctx, result } = runTool('video-to-gif', { file: media('clip.mov') });
    const r = await result;
    expect(fake.exec).toEqual([
      ['-ss', '0', '-i', 't1.mp4', '-vf', 'fps=10,scale=320:-1:flags=bicubic,palettegen', 't3.png'],
      ['-ss', '0', '-i', 't1.mp4', '-i', 't3.png', '-filter_complex', 'fps=10,scale=320:-1:flags=bicubic[x];[x][1:v]paletteuse', '-fps_mode', 'cfr', 't2.gif'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip.gif' });
    expect(r.blob!.type).toBe('image/gif');
    expect(fake.opts).toBe(ctx);
  });

  it('reads times as mm:ss and uses the chosen quality', async () => {
    await runTool('video-to-gif', { file: media('c.mp4') }, { range: '00:05 - 1:10', quality: 'ultra' }).result;
    expect(fake.exec[0].slice(0, 8)).toEqual(['-ss', '5', '-to', '70', '-i', 't1.mp4', '-vf', 'fps=15,scale=640:-1:flags=lanczos,palettegen']);
  });

  it.each(['', '10', '10 - 5', '5 - 5', 'a - b', '- 5', ' - '])('refuses the period %j without starting ffmpeg', async (range) => {
    expect(await runTool('video-to-gif', { file: media('c.mp4') }, { range }).result).toMatchObject({ status: 'error', error: { code: 'time-range' } });
    expect(fake.exec).toEqual([]);
  });
});
