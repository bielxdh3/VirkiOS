// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('noise-reduction', () => {
  it.each([['light', 6], ['medium', 12], ['strong', 24]])('%s removes %i dB', async (strength, db) => {
    await runTool('noise-reduction', { file: media('a.mp3', 'audio/mpeg') }, { strength }).result;
    expect(fake.exec[0]).toContain(`afftdn=nr=${db}:nf=-80:tn=1`);
  });
});
