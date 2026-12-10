// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { pitchFilter } from './service';

describe('pitch-shift', () => {
  it('moves the pitch by the sample rate and restores the length', () => {
    // +12 semitones: twice the rate, half the speed back.
    expect(pitchFilter(12, 44100)).toBe('asetrate=88200,aresample=44100,atempo=0.500000');
    expect(pitchFilter(-12, 44100)).toBe('asetrate=22050,aresample=44100,atempo=2.000000');
  });

  it('runs on the probed sample rate', async () => {
    fake.probe = probeOf({ audio: { sampleRate: 48000 } });
    await runTool('pitch-shift', { file: media('a.mp3', 'audio/mpeg') }, { semitones: 12 }).result;
    expect(fake.exec[0]).toContain('asetrate=96000,aresample=48000,atempo=0.500000');
  });

  it('refuses zero semitones', async () => {
    expect(await runTool('pitch-shift', { file: media('a.mp3', 'audio/mpeg') }, { semitones: 0 }).result).toMatchObject({ status: 'error', error: { code: 'no-shift' } });
  });
});
