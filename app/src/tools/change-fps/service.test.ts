// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('change-fps', () => {
  it('re-encodes at the new frame rate and keeps the sound', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('change-fps', { file: media('a.mov') }, { fps: 24 }).result;
    expect(fake.exec[0].slice(0, 4)).toEqual(['-i', 't1.mov', '-vf', 'fps=24,crop=trunc(iw/2)*2:trunc(ih/2)*2']);
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['libx264', '-c:a', 'copy']));
    expect(r).toMatchObject({ name: 'a_fps.mov' });
  });

  it('turns a WebM sound into Opus because WebM cannot hold AAC', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('change-fps', { file: media('a.webm', 'video/webm') }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['libvpx-vp9', 'libopus']));
    expect(fake.exec[0]).not.toContain('copy');
  });
});
