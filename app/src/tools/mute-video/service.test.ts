// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('mute-video', () => {
  it('drops the sound and copies the picture', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('mute-video', { file: media('clip.mp4') }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-c', 'copy', '-an', 't3.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_muted.mp4' });
  });

  it('puts a container the core cannot write into MKV', async () => {
    fake.probe = probeOf({ video: {} });
    expect(await runTool('mute-video', { file: media('old.avi') }).result).toMatchObject({ name: 'old_muted.mkv' });
  });

  it('refuses a file with no picture', async () => {
    expect(await runTool('mute-video', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'no-video' } });
  });
});
