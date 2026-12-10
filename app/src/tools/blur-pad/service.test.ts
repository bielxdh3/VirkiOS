// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('blur-pad', () => {
  it('lays the sharp video over a blurred copy that fills the canvas', async () => {
    fake.probe = probeOf({ video: { width: 1280, height: 720 } });
    const r = await runTool('blur-pad', { file: media('a.mp4') }, { target: '1:1', blur: 30 }).result;
    const args = fake.exec[0];
    expect(args[args.indexOf('-filter_complex') + 1]).toBe('[0:v]split[bg][fg];[bg]scale=1280:1280:force_original_aspect_ratio=increase,crop=1280:1280,gblur=sigma=30[b];[b][fg]overlay=(W-w)/2:(H-h)/2[v]');
    expect(args).toEqual(expect.arrayContaining(['-map', '[v]', '-map', '0:a?', '-c:a', 'copy']));
    expect(r).toMatchObject({ name: 'a_blurpad.mp4' });
  });
});
