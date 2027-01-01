// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('normalize-audio', () => {
  it('runs loudnorm at the target and restores the sample rate', async () => {
    fake.probe = probeOf({ audio: { sampleRate: 48000 } });
    await runTool('normalize-audio', { file: media('a.mp3', 'audio/mpeg') }, { target: -23 }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['loudnorm=I=-23:TP=-1.5:LRA=11:linear=false', '-ar', '48000']));
  });

  it('pads a clip under 3 s and cuts it back', async () => {
    fake.probe = probeOf({ duration: 2, audio: { sampleRate: 48000 } });
    await runTool('normalize-audio', { file: media('a.mp3', 'audio/mpeg') }, { target: -5 }).result;
    expect(fake.exec[0]).toContain('apad=whole_dur=4,loudnorm=I=-5:TP=-1.5:LRA=11:linear=false,atrim=end=2');
  });

  it('defaults to -16 LUFS and names the file', async () => {
    const r = await runTool('normalize-audio', { file: media('talk.ogg', 'audio/ogg') }).result;
    expect(fake.exec[0]).toEqual(expect.arrayContaining(['loudnorm=I=-16:TP=-1.5:LRA=11:linear=false', '-ar', '44100']));
    expect(r).toMatchObject({ name: 'talk_normalized.ogg' });
  });
});
