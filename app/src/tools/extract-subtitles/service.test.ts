// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('extract-subtitles', () => {
  it('takes the first subtitle track as SRT', async () => {
    fake.probe = probeOf({ video: {}, subtitles: 2 });
    const r = await runTool('extract-subtitles', { file: media('a.mkv', 'video/x-matroska') }).result;
    expect(fake.exec).toEqual([['-i', 't1.mkv', '-map', '0:s:0', 't3.srt']]);
    expect(r).toMatchObject({ status: 'ok', name: 'a.srt' });
  });

  it('takes the track the user picked, in another format', async () => {
    fake.probe = probeOf({ video: {}, subtitles: 2 });
    await runTool('extract-subtitles', { file: media('a.mkv') }, { track: 2, format: 'vtt' }).result;
    expect(fake.exec[0]).toEqual(['-i', 't1.mkv', '-map', '0:s:1', 't3.vtt']);
  });

  it('says when there is no subtitle track, or not that many', async () => {
    fake.probe = probeOf({ video: {} });
    expect(await runTool('extract-subtitles', { file: media('a.mp4') }).result).toMatchObject({ error: { code: 'no-subtitles' } });
    fake.probe = probeOf({ video: {}, subtitles: 1 });
    expect(await runTool('extract-subtitles', { file: media('a.mp4') }, { track: 3 }).result).toMatchObject({ error: { code: 'no-such-track' } });
    expect(fake.exec).toEqual([]);
  });

  it('refuses a track made of pictures', async () => {
    const json = probeOf({ video: {}, subtitles: 1 }) as unknown as { streams: { codec_type: string; codec_name: string }[] };
    json.streams.find((s) => s.codec_type === 'subtitle')!.codec_name = 'hdmv_pgs_subtitle';
    fake.probe = json;
    expect(await runTool('extract-subtitles', { file: media('a.mkv') }).result).toMatchObject({ error: { code: 'bitmap-subtitles' } });
  });
});
