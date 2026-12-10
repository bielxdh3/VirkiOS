// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-metadata', () => {
  it('copies the streams without any tag or chapter', async () => {
    fake.probe = probeOf({ video: {}, tags: { location: '+10.0+20.0/' } });
    const r = await runTool('video-metadata', { file: media('a.mp4') }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp4', '-map', '0:v', '-map', '0:a?', '-map', '0:s?', '-map_metadata', '-1', '-map_metadata:s:v', '-1', '-map_metadata:s:a', '-1', '-map_metadata:s:s', '-1', '-map_chapters', '-1', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', '-c', 'copy', 't3.mp4']]);
    expect(r).toMatchObject({ status: 'ok', name: 'a_clean.mp4' });
  });

  it('writes MKV for a container the core cannot write', async () => {
    fake.probe = probeOf({ video: {} });
    expect(await runTool('video-metadata', { file: media('a.avi') }).result).toMatchObject({ name: 'a_clean.mkv' });
  });
});
