// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, runTool } from '../_omni-utils/video-fake-ffmpeg';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('merge-video', () => {
  it('writes the list and runs the original arguments', async () => {
    const { ctx, result } = runTool('merge-video', { files: [media('one.mp4'), media('two.mp4'), media('three.mp4')] });
    const r = await result;
    expect(new TextDecoder().decode(fake.written.get('t2.txt') as Uint8Array)).toBe('file \'t3.mp4\'\nfile \'t4.mp4\'\nfile \'t5.mp4\'');
    expect(fake.exec).toEqual([
      ['-f', 'concat', '-safe', '0', '-i', 't2.txt', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-c:a', 'aac', 't1.mp4'],
    ]);
    expect(r).toMatchObject({ status: 'ok', name: 'one_merged_with_2_videos.mp4' });
    expect(r.blob!.type).toBe('video/mp4');
    expect(fake.opts).toBe(ctx);
  });
});
