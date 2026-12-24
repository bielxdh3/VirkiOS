// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('stabilize-video', () => {
  it.each([['light', 16], ['medium', 32], ['strong', 64]])('%s searches %i pixels', async (strength, range) => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('stabilize-video', { file: media('a.mp4') }, { strength }).result;
    expect(fake.exec[0][3]).toBe(`deshake=rx=${range}:ry=${range}:edge=mirror,crop=trunc(iw/2)*2:trunc(ih/2)*2`);
    expect(r).toMatchObject({ name: 'a_stabilized.mp4' });
  });
});
