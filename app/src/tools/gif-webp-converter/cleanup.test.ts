// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fake } from '../_omni-utils/video-fake-ffmpeg';
import { convertGifWebp } from './service';

vi.mock('@/virki/kit/ffmpeg', async (original) => ({
  ...(await original<object>()),
  runFFmpegTask: (await import('../_omni-utils/video-fake-ffmpeg')).fakeRunFFmpegTask,
}));

beforeEach(() => {
  fake.reset();
  vi.stubGlobal('ImageDecoder', class {
    tracks = { ready: Promise.resolve(), selectedTrack: { frameCount: 2 } };
    async decode() {
      return { image: { displayWidth: 1, displayHeight: 1, duration: 100_000, close: () => {} } };
    }
  });
  vi.stubGlobal('OffscreenCanvas', class {
    getContext() { return { drawImage: () => {} }; }
    async convertToBlob() { return new Blob(['png'], { type: 'image/png' }); }
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('gif-webp-converter temporary files', () => {
  it('deletes the decoded PNG frames after making a GIF', async () => {
    const webp = new File([Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])], 'animation.webp');
    await convertGifWebp(webp, { quality: 80, lossless: false, resizePercent: 100 });

    const frameFiles = [...fake.written.keys()].filter((name) => name.endsWith('.png'));
    expect(frameFiles).toHaveLength(2);
    expect(fake.deleted).toEqual(expect.arrayContaining(frameFiles));
  });
});
