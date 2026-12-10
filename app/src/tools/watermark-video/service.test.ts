// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from '../_media-b/fake';
import './index';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

import { markPosition } from './service';

describe('markPosition', () => {
  it('places text by its own size and images by theirs', () => {
    expect(markPosition('br', 'text')).toBe('x=w-tw-24:y=h-th-24');
    expect(markPosition('c', 'image')).toBe('(W-w)/2:(H-h)/2');
    expect(markPosition('tl', 'image')).toBe('24:24');
  });
});

describe('watermark-video', () => {
  const logo = () => new File([new Uint8Array(2)], 'logo.png', { type: 'image/png' });

  it('draws the text literally, with the shipped font', async () => {
    fake.probe = probeOf({ video: {} });
    const r = await runTool('watermark-video', { file: media('a.mp4') }, { text: '50% off %{pts}', fontSize: 40, opacity: 25, color: '#ff0000', position: 'tl' }).result;
    expect(fake.written.get('t3.txt')).toBe('50% off %{pts}');
    expect(fake.exec[0][3]).toMatch(/^drawtext=fontfile=t4\.ttf:textfile=t3\.txt:fontsize=40:fontcolor=0xff0000@0\.25:x=24:y=24:expansion=none,crop=/);
    expect(r).toMatchObject({ status: 'ok', name: 'a_watermarked.mp4' });
  });

  it('lays an image over the video, scaled to a share of its width', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('watermark-video', { file: media('a.mp4') }, { mode: 'image', image: logo(), opacity: 80, imageWidth: 10, position: 'tr' }).result;
    const args = fake.exec[0];
    expect(args.slice(0, 4)).toEqual(['-i', 't1.mp4', '-i', 't3.png']);
    expect(args[args.indexOf('-filter_complex') + 1]).toBe('[1:v]format=rgba,colorchannelmixer=aa=0.80[wm0];[wm0][0:v]scale2ref=w=iw*0.100:h=ow/mdar[wm][base];[base][wm]overlay=W-w-24:24[marked];[marked]crop=trunc(iw/2)*2:trunc(ih/2)*2[v]');
  });

  it('asks for the text or the image that the mode needs', async () => {
    expect(await runTool('watermark-video', { file: media('a.mp4') }, { text: '  ' }).result).toMatchObject({ status: 'error', error: { code: 'text-missing' } });
    expect(await runTool('watermark-video', { file: media('a.mp4') }, { mode: 'image' }).result).toMatchObject({ status: 'error', error: { code: 'image-missing' } });
    expect(fake.exec).toEqual([]);
  });
});
