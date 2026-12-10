// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('volume-adjust', () => {
  it('changes the volume in decibels and keeps the format', async () => {
    const r = await runTool('volume-adjust', { file: media('song.mp3', 'audio/mpeg') }, { amount: -6 }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp3', '-vn', '-af', 'volume=-6dB', '-c:a', 'libmp3lame', '-b:a', '192k', 't3.mp3']]);
    expect(r).toMatchObject({ status: 'ok', name: 'song_volume.mp3' });
  });

  it('reads percent as a factor', async () => {
    await runTool('volume-adjust', { file: media('a.wav', 'audio/wav') }, { unit: 'percent', amount: 50 }).result;
    expect(fake.exec[0]).toContain('volume=0.5');
    expect(fake.exec[0]).toContain('pcm_s16le');
  });

  it('keeps the amount inside the limits of each unit', async () => {
    await runTool('volume-adjust', { file: media('a.mp3', 'audio/mpeg') }, { amount: 99 }).result;
    expect(fake.exec[0]).toContain('volume=30dB');
  });

  it('refuses a file with no sound', async () => {
    fake.probe = probeOf({ audio: false, video: {} });
    expect(await runTool('volume-adjust', { file: media('a.mp3', 'audio/mpeg') }).result).toMatchObject({ status: 'error', error: { code: 'no-audio' } });
    expect(fake.exec).toEqual([]);
  });
});

describe('a file ffprobe cannot read', () => {
  it('is reported as unreadable, not as a failure of the engine', async () => {
    fake.probe = null;
    expect(await runTool('volume-adjust', { file: media('broken.mp3', 'audio/mpeg') }).result).toMatchObject({ status: 'error', error: { code: 'media-unreadable' } });
    expect(fake.exec).toEqual([]);
  });
});
