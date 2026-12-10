// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

const mp3 = () => media('a.mp3', 'audio/mpeg');

describe('audio-channels', () => {
  it('mixes stereo down to mono', async () => {
    await runTool('audio-channels', { file: mp3() }, { mode: 'stereo-to-mono' }).result;
    expect(fake.exec[0]).toEqual(['-i', 't1.mp3', '-vn', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '192k', 't3.mp3']);
  });

  it('swaps left and right', async () => {
    await runTool('audio-channels', { file: mp3() }, { mode: 'swap' }).result;
    expect(fake.exec[0]).toContain('pan=stereo|c0=c1|c1=c0');
  });

  it('keeps only one side', async () => {
    await runTool('audio-channels', { file: mp3() }, { mode: 'keep-right' }).result;
    expect(fake.exec[0]).toContain('pan=mono|c0=c1');
  });

  it('refuses a mono file for a mode that needs two channels, but can make it stereo', async () => {
    fake.probe = probeOf({ audio: { channels: 1 } });
    expect(await runTool('audio-channels', { file: mp3() }, { mode: 'swap' }).result).toMatchObject({ status: 'error', error: { code: 'needs-stereo' } });
    expect(fake.exec).toEqual([]);
    await runTool('audio-channels', { file: mp3() }, { mode: 'mono-to-stereo' }).result;
    expect(fake.exec[0]).toContain('2');
  });
});
