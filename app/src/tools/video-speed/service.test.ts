// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('video-speed', () => {
  it('runs the original arguments for the defaults', async () => {
    const r = await runTool('video-speed', { file: media('clip.webm', 'video/webm') }).result;
    expect(fake.exec).toEqual([
      ['-i', 't1.webm', '-vf', 'setpts=0.5*(PTS-STARTPTS)', '-filter:a', 'atempo=2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-fps_mode', 'passthrough', '-enc_time_base', '1/1000', '-bsf:v', 'setts=duration=if(N\\,PTS-PREV_INPTS\\,DURATION/2)', 't2.mp4'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'clip-2x.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
  });

  it('chains atempo outside 0.5 to 2', async () => {
    await runTool('video-speed', { file: media('a.mp4') }, { speed: 4 }).result;
    await runTool('video-speed', { file: media('a.mp4') }, { speed: 0.25 }).result;
    expect(fake.exec.map((a) => a[5])).toEqual(['atempo=2.0,atempo=2.00', 'atempo=0.5,atempo=0.50']);
  });

  it('keeps the speed inside the original limits', async () => {
    await runTool('video-speed', { file: media('a.mp4') }, { speed: null }).result;
    await runTool('video-speed', { file: media('a.mp4') }, { speed: 0 }).result;
    expect(fake.exec.map((a) => a[3])).toEqual(['setpts=0.5*(PTS-STARTPTS)', 'setpts=4*(PTS-STARTPTS)']);
    expect(fake.exec.map((a) => a[17])).toEqual([
      'setts=duration=if(N\\,PTS-PREV_INPTS\\,DURATION/2)',
      'setts=duration=if(N\\,PTS-PREV_INPTS\\,DURATION/0.25)',
    ]);
  });
});
