// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { unzipSync } from 'fflate';
import { ringtoneFade } from './service';

describe('ringtone-maker', () => {
  it('writes an iPhone ringtone from the chosen part, with fades', async () => {
    fake.probe = probeOf({ duration: 200 });
    const r = await runTool('ringtone-maker', { file: media('song.mp3', 'audio/mpeg') }, { start: 45, duration: 20 }).result;
    expect(fake.exec).toEqual([['-ss', '45', '-t', '20', '-i', 't1.mp3', '-vn', '-af', 'afade=t=in:st=0:d=0.5,afade=t=out:st=19.5:d=0.5', '-c:a', 'aac', '-b:a', '192k', '-f', 'ipod', 't3.m4r']]);
    expect(r).toMatchObject({ status: 'ok', name: 'song.m4r' });
    expect(r.blob!.type).toBe('audio/mp4');
  });

  it('can leave out the fades and write MP3', async () => {
    const r = await runTool('ringtone-maker', { file: media('song.mp3', 'audio/mpeg') }, { fade: false, format: 'mp3' }).result;
    expect(fake.exec[0]).not.toContain('-af');
    expect(r).toMatchObject({ name: 'song.mp3' });
  });

  it('shortens the fade of a very short clip', () => {
    expect(ringtoneFade(0.6)).toBe('afade=t=in:st=0:d=0.3,afade=t=out:st=0.3:d=0.3');
    expect(ringtoneFade(0.05)).toBeUndefined();
  });

  it('makes both formats in one zip', async () => {
    const r = await runTool('ringtone-maker', { file: media('song.mp3', 'audio/mpeg') }, { format: 'both' }).result;
    expect(fake.exec).toHaveLength(2);
    expect(Object.keys(unzipSync(new Uint8Array(await r.blob!.arrayBuffer())))).toEqual(['song.m4r', 'song.mp3']);
  });

  it('refuses a start after the end', async () => {
    fake.probe = probeOf({ duration: 30 });
    expect(await runTool('ringtone-maker', { file: media('a.mp3', 'audio/mpeg') }, { start: 40 }).result).toMatchObject({ status: 'error', error: { code: 'start-too-late' } });
  });
});
