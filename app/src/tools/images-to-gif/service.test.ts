// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

const pictures = () => [media('a.PNG', 'image/png'), media('b', 'image/jpeg')];

describe('images-to-gif', () => {
  it('lists each picture with its duration and runs the original arguments', async () => {
    const r = await runTool('images-to-gif', { files: pictures() }).result;
    expect(fake.written.get('t1.txt')).toBe('file \'t3.png\'\nduration 0.1\nfile \'t4.jpg\'\nduration 0.1\nfile \'t4.jpg\'');
    expect(fake.exec).toEqual([['-f', 'concat', '-safe', '0', '-i', 't1.txt', '-vf', 'settb=1/1000,setpts=N*0.1/TB,scale=iw:-2:flags=lanczos', '-loop', '0', '-fps_mode', 'vfr', '-r', '100', 't2.gif']]);
    expect(r).toMatchObject({ status: 'ok', name: 'animated.gif' });
    expect(r.blob!.type).toBe('image/gif');
  });

  it.each([
    ['delay', 250, '0.25'],
    ['delay', 10, '0.05'],
    ['fps', 100, String(1 / 60)],
  ])('in %s mode, %d becomes %s s per picture (the original limits)', async (frameRateMode, frameRateValue, seconds) => {
    await runTool('images-to-gif', { files: pictures() }, { frameRateMode, frameRateValue }).result;
    expect(String(fake.written.get('t1.txt'))).toContain(`duration ${seconds}\n`);
  });
});
