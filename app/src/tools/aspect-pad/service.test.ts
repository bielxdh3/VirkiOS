// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { canvasFor } from './service';

describe('canvasFor', () => {
  it('widens a tall video to the ratio', () => {
    expect(canvasFor(720, 1280, 16, 9)).toEqual({ cw: 2276, ch: 1280 });
  });

  it('makes a wide video taller for a vertical ratio, with even sizes', () => {
    expect(canvasFor(1920, 1080, 9, 16)).toEqual({ cw: 1920, ch: 3414 });
  });

  it('leaves a picture that already has the ratio as it is', () => {
    expect(canvasFor(1280, 720, 16, 9)).toEqual({ cw: 1280, ch: 720 });
  });
});

describe('aspect-pad', () => {
  it('pads with the chosen colour and copies the sound', async () => {
    fake.probe = probeOf({ video: { width: 1280, height: 720 } });
    const r = await runTool('aspect-pad', { file: media('a.mp4') }, { target: '1:1', color: '#112233' }).result;
    expect(fake.exec[0].slice(0, 4)).toEqual(['-i', 't1.mp4', '-vf', 'pad=1280:1280:(ow-iw)/2:(oh-ih)/2:color=0x112233']);
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['-c:a', 'copy']));
    expect(r).toMatchObject({ name: 'a_padded.mp4' });
  });

  it('refuses a file with no picture', async () => {
    expect(await runTool('aspect-pad', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'no-video' } });
  });
});
