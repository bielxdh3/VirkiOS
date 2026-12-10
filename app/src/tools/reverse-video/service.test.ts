// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('reverse-video', () => {
  it('reverses picture and sound', async () => {
    fake.probe = probeOf({ duration: 10, video: { width: 640, height: 360 } });
    await runTool('reverse-video', { file: media('a.mp4') }).result;
    expect(fake.exec[0].slice(0, 6)).toEqual(['-i', 't1.mp4', '-vf', 'reverse,crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264']);
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['-af', 'areverse']));
  });

  it('drops a missing sound instead of failing', async () => {
    fake.probe = probeOf({ duration: 5, audio: false, video: { width: 320, height: 240 } });
    await runTool('reverse-video', { file: media('a.mp4') }).result;
    expect(fake.exec[0]).toContain('-an');
    expect(fake.exec[0]).not.toContain('-af');
  });

  it('refuses a clip too big to hold in memory', async () => {
    fake.probe = probeOf({ duration: 60, video: { width: 1920, height: 1080 } });
    expect(await runTool('reverse-video', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'too-long' } });
    expect(fake.exec).toEqual([]);
  });
});
