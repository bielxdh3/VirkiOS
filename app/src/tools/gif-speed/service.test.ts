// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('gif-speed', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await runTool('gif-speed', { file: media('dance.gif', 'image/gif') }).result;
    expect(fake.exec).toEqual([
      ['-i', 't1.gif', '-filter_complex', '[0:v]setpts=0.5*PTS,split[a][b];[a]palettegen[p];[b][p]paletteuse', '-f', 'gif', '-fps_mode', 'vfr', '-r', '100', 't2.gif'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'dance-2x.gif' });
    expect(r.blob!.type).toBe('image/gif');
  });
});
