// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

const song = () => media('song.mp3', 'audio/mpeg');
const run = (opts: Record<string, unknown> = {}) => runTool('video-add-audio', { file: media('clip.mp4') }, { audio: song(), ...opts }).result;

describe('video-add-audio', () => {
  it('replaces the audio with the original arguments for the defaults', async () => {
    const r = await run();
    expect(fake.exec).toEqual([
      ['-i', 't1.mp4', '-stream_loop', '-1', '-i', 't2.mp3', '-c:v', 'copy', '-filter_complex', '[1:a]volume=1.00[aout]', '-map', '0:v:0', '-map', '[aout]', '-shortest', '-y', 't3.mp4'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip_with_audio.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it('mixes, with volume, start and end, and stops at the end of the video', async () => {
    await run({ mode: 'mix', loop: false, volume: 50, timingMode: 'startEnd', startTime: '00:00:02', endTime: '00:00:05' });
    expect(fake.exec[0]).toEqual([
      '-i', 't1.mp4', '-i', 't2.mp3', '-c:v', 'copy', '-filter_complex',
      '[1:a]volume=0.50,atrim=start=0:end=3,adelay=2000|2000,apad[a1];[0:a][a1]amix=inputs=2:duration=longest:normalize=0[aout]',
      // `apad` never ends: without -shortest (which the original leaves out here) ffmpeg would run forever.
      '-map', '0:v', '-map', '[aout]', '-shortest', '-y', 't3.mp4',
    ]);
  });

  it('keeps a requested boost above 100 percent in mix mode', async () => {
    await run({ mode: 'mix', loop: false, volume: 200, timingMode: 'default' });
    expect(fake.exec[0][fake.exec[0].indexOf('-filter_complex') + 1]).toBe(
      '[1:a]volume=2.00[a1];[0:a][a1]amix=inputs=2:duration=longest:normalize=0[aout]',
    );
  });

  it('only uses the times the chosen timing asks for', async () => {
    await run({ timingMode: 'default', startTime: '00:00:09', endTime: '00:00:20' });
    await run({ timingMode: 'start', startTime: '00:00:02', endTime: '00:00:20' });
    await run({ timingMode: 'end', startTime: '00:00:02', endTime: '00:00:20' });
    expect(fake.exec.map((args) => args[args.indexOf('-filter_complex') + 1])).toEqual([
      '[1:a]volume=1.00[aout]',
      '[1:a]volume=1.00,adelay=2000|2000,apad[aout]',
      '[1:a]volume=1.00,atrim=start=0:end=20,apad[aout]',
    ]);
  });

  it('asks for the audio file when there is none', async () => {
    expect(await run({ audio: null })).toMatchObject({ status: 'error', error: { code: 'audio-missing' } });
    expect(fake.exec).toEqual([]);
  });

  it.each([
    { timingMode: 'start', startTime: 'abc' },
    { timingMode: 'startEnd', startTime: '00:00:09', endTime: '00:00:05' },
  ])('refuses the times %j', async (opts) => {
    expect(await run(opts)).toMatchObject({ status: 'error', error: { code: 'time-format' } });
    expect(fake.exec).toEqual([]);
  });
});
