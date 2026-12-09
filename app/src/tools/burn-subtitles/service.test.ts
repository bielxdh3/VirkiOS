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

describe('burn-subtitles', () => {
  it('burns the subtitles with the shipped font, in a folder that is removed afterwards', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('burn-subtitles', { file: media('a.mp4') }, { subtitles: srt(), fontSize: 30 }).result;
    const vf = fake.exec[0][fake.exec[0].indexOf('-vf') + 1];
    expect(vf).toMatch(/^subtitles=t3\.srt:fontsdir=\/vkfonts-[\da-f-]+:force_style='FontName=Roboto,FontSize=30',crop=/);
    expect(fake.dirs).toHaveLength(1);
    expect(fake.written.get('t3.srt')).toBe('1\n00:00:00,000 --> 00:00:01,500\nHello\n');
    expect(r).toMatchObject({ status: 'ok', name: 'a_subtitled.mp4' });
  });

  it('asks for the subtitle file', async () => {
    expect(await runTool('burn-subtitles', { file: media('a.mp4') }).result).toMatchObject({ status: 'error', error: { code: 'subtitle-missing' } });
    expect(fake.exec).toEqual([]);
  });

  it('reads an old Windows-1252 subtitle file as text', async () => {
    fake.probe = probeOf({ video: {} });
    const latin = new File([new Uint8Array([0x61, 0xE7, 0xE3, 0x6F])], 's.srt');
    await runTool('burn-subtitles', { file: media('a.mp4') }, { subtitles: latin }).result;
    expect(fake.written.get('t3.srt')).toBe('açãº'.replace('º', 'o'));
  });
});
