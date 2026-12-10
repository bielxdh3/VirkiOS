// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('audio-metadata', () => {
  it('writes only the tags that were filled in, without encoding the sound', async () => {
    const r = await runTool('audio-metadata', { file: media('a.mp3', 'audio/mpeg') }, { title: 'Song', year: '2020' }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp3', '-map', '0', '-metadata', 'title=Song', '-metadata', 'date=2020', '-c:a', 'copy', '-id3v2_version', '3', 't3.mp3']]);
    expect(r).toMatchObject({ status: 'ok', name: 'a_tags.mp3' });
  });

  it('strips the tags and the cover', async () => {
    await runTool('audio-metadata', { file: media('a.flac', 'audio/flac') }, { strip: true }).result;
    expect(fake.exec[0]).toEqual(['-i', 't1.flac', '-map', '0:a', '-map_metadata', '-1', '-c:a', 'copy', 't3.flac']);
  });

  it('adds a cover picture as an attached picture', async () => {
    await runTool('audio-metadata', { file: media('a.mp3', 'audio/mpeg') }, { cover: new File([new Uint8Array(2)], 'c.jpg', { type: 'image/jpeg' }) }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['-i', 't4.jpg', '-map', '1:v', '-disposition:v', 'attached_pic']));
  });

  it('refuses a cover for a format that cannot hold one', async () => {
    const cover = new File([new Uint8Array(2)], 'c.jpg', { type: 'image/jpeg' });
    expect(await runTool('audio-metadata', { file: media('a.wav', 'audio/wav') }, { cover }).result).toMatchObject({ status: 'error', error: { code: 'cover-unsupported' } });
  });
});
