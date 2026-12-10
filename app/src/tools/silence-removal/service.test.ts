// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('silence-removal', () => {
  it('cuts the silence under the threshold that lasts at least the minimum', async () => {
    const r = await runTool('silence-removal', { file: media('a.wav', 'audio/wav') }, { threshold: -40, minSilence: 1.5 }).result;
    expect(fake.exec[0]).toContain('silenceremove=start_periods=1:start_threshold=-40dB:start_silence=0.1:stop_periods=-1:stop_threshold=-40dB:stop_duration=1.5');
    expect(r).toMatchObject({ name: 'a_nosilence.wav' });
  });
});
