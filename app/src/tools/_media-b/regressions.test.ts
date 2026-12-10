// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fake, media, probeOf, runTool } from './fake';
import '../watermark-video/index';
import '../video-metadata/index';
import { imageGraph } from '../watermark-video/service';
import { CLEAN_ARGS } from '../video-metadata/service';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('./fake')).fakeRunFFmpegTask,
}));

beforeEach(() => fake.reset());

describe('media tools regressions (found in review)', () => {
  it('sizes the picture mark from the VIDEO width: in scale2ref, iw is the reference (the video), main_w is the logo', () => {
    const graph = imageGraph({ opacity: 1, imageWidth: 20, position: 'tr' });
    expect(graph).toContain('scale2ref=w=iw*0.200:h=ow/mdar');
    expect(graph).not.toContain('main_w');
  });

  it('keeps the video size even after the picture mark, as the text mark does (libx264 refuses odd sizes)', () => {
    expect(imageGraph({ opacity: 1, imageWidth: 20, position: 'tr' })).toMatch(/\[v\]$/);
    expect(imageGraph({ opacity: 1, imageWidth: 20, position: 'tr' })).toContain('crop=trunc(iw/2)*2:trunc(ih/2)*2[v]');
  });

  it('re-encodes the sound when the container changes (AVI or WMV audio cannot be copied into MP4)', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('watermark-video', { file: media('old.avi') }, { text: 'x', fontSize: 20, opacity: 50, color: '#ffffff', position: 'tl' }).result;
    const args = fake.exec[0];
    expect(args.join(' ')).not.toContain('-c:a copy');
    expect(args).toContain('aac');
  });

  it('still copies the sound when the container stays the same', async () => {
    fake.probe = probeOf({ video: {} });
    await runTool('watermark-video', { file: media('same.mp4') }, { text: 'x', fontSize: 20, opacity: 50, color: '#ffffff', position: 'tl' }).result;
    expect(fake.exec[0].join(' ')).toContain('-c:a copy');
  });

  it('also clears the tags of each stream (creation time, handler name) when cleaning metadata', () => {
    const args = CLEAN_ARGS.join(' ');
    expect(args).toContain('-map_metadata -1');
    expect(args).toContain('-map_metadata:s:v -1');
    expect(args).toContain('-map_metadata:s:a -1');
    expect(args).toContain('-map_metadata:s:s -1');
  });
});
