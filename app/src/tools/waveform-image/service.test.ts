// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('waveform-image', () => {
  it('draws the waveform at the chosen size and colour', async () => {
    const r = await runTool('waveform-image', { file: media('a.mp3', 'audio/mpeg') }, { width: 800, height: 200, color: '#ff0000' }).result;
    expect(fake.exec).toEqual([['-i', 't1.mp3', '-filter_complex', 'showwavespic=s=800x200:colors=0xff0000', '-frames:v', '1', 't3.png']]);
    expect(r).toMatchObject({ status: 'ok', name: 'a_waveform.png' });
    expect(r.blob!.type).toBe('image/png');
  });

  it('falls back to the default colour for a bad value', async () => {
    await runTool('waveform-image', { file: media('a.mp3', 'audio/mpeg') }, { color: 'blue' }).result;
    expect(fake.exec[0]).toContain('showwavespic=s=1024x256:colors=0x4f46e5');
  });
});
