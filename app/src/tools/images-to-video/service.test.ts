// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

// jsdom has no picture decoder: this one rejects empty files, as the browser rejects unreadable ones.
beforeEach(() => {
  fake.reset();
  vi.stubGlobal('createImageBitmap', async (file: File) => {
    if (!file.size) {
      throw new Error('cannot decode');
    }
    return { close() {} };
  });
});

import { slideshowGraph } from './service';

const png = (name: string) => new File([new Uint8Array(2)], name, { type: 'image/png' });
const jpg = (name: string) => new File([new Uint8Array(2)], name, { type: 'image/jpeg' });

describe('slideshowGraph', () => {
  it('fits each picture in the frame and joins them', () => {
    expect(slideshowGraph(2, { secondsPerImage: 2, resolution: '720p', fps: 30, fade: false })).toBe(
      '[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p[v0];'
      + '[1:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p[v1];'
      + '[v0][v1]concat=n=2:v=1:a=0[v]',
    );
  });

  it('fades every picture in and out, shorter for a short picture', () => {
    expect(slideshowGraph(1, { secondsPerImage: 0.5, resolution: 'square', fps: 30, fade: true })).toContain('fade=t=in:st=0:d=0.25,fade=t=out:st=0.25:d=0.25');
  });
});

describe('images-to-video', () => {
  it('makes an MP4 from the pictures in order, each shown for the chosen time', async () => {
    const r = await runTool('images-to-video', { files: [png('a.png'), jpg('b.jpg')] }, { secondsPerImage: 3, fps: 25 }).result;
    const args = fake.exec[0];
    expect(args.slice(0, 12)).toEqual(['-framerate', '25', '-loop', '1', '-t', '3', '-i', 't1.png', '-framerate', '25', '-loop', '1']);
    expect(args).toEqual(expect.arrayContaining(['-i', 't2.jpg', '-map', '[v]', '-r', '25', 'libx264']));
    expect(args[args.length - 1]).toBe('t3.mp4');
    expect(r).toMatchObject({ status: 'ok', name: 'slideshow.mp4' });
  });

  it('refuses a picture that cannot be decoded before running FFmpeg', async () => {
    const r = await runTool('images-to-video', { files: [new File([], 'bad.png', { type: 'image/png' })] }, { secondsPerImage: 1, fps: 25 }).result;
    expect(r).toMatchObject({ status: 'error' });
    expect(fake.exec).toHaveLength(0);
  });
});
