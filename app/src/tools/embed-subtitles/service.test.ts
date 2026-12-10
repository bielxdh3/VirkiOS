// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

const srt = () => new File(['1\n00:00:00,000 --> 00:00:01,500\nHello\n'], 's.srt');

describe('embed-subtitles', () => {
  it('adds the subtitles as a first track in MP4 (mov_text)', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('embed-subtitles', { file: media('a.mov') }, { subtitles: srt(), language: 'por' }).result;
    expect(fake.exec[0]).toEqual(['-fflags', '+genpts', '-i', 't1.mov', '-i', 't3.srt', '-map', '0:v:0', '-map', '0:a?', '-map', '1:0', '-map', '0:s?', '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'mov_text', '-metadata:s:s:0', 'language=por', 't4.mp4']);
    expect(r).toMatchObject({ status: 'ok', name: 'a_subs.mp4' });
  });

  it('uses MKV and SRT for the other containers', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('embed-subtitles', { file: media('a.webm', 'video/webm') }, { subtitles: srt() }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['srt', 'language=eng']));
    expect(r).toMatchObject({ name: 'a_subs.mkv' });
  });

  it('refuses a language that is not three letters', async () => {
    expect(await runTool('embed-subtitles', { file: media('a.mp4') }, { subtitles: srt(), language: 'pt-BR' }).result).toMatchObject({ status: 'error', error: { code: 'bad-language' } });
  });

  it('asks for the subtitle file', async () => {
    expect(await runTool('embed-subtitles', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'subtitle-missing' } });
  });
});
