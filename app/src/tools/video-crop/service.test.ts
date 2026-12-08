// @vitest-environment jsdom
// Tests written for the Virki: OmniTools (src/pages/tools/video/crop-video) has none.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from 'vue-i18n';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { MediaUnreadableError, runFFmpegTask } from '@/virki/kit/ffmpeg';
import { toPixels } from './service';

const engine = vi.hoisted(() => ({
  exec: vi.fn<(args: string[]) => Promise<number>>(async () => 0),
  writeFile: vi.fn<(name: string, data: Uint8Array) => Promise<void>>(async () => {}),
  readFile: vi.fn<(name: string) => Promise<Uint8Array>>(async () => new Uint8Array([1, 2, 3])),
}));
vi.mock('@/virki/kit/ffmpeg', async (original) => {
  let number = 0;
  return {
    ...(await original<typeof import('@/virki/kit/ffmpeg')>()),
    runFFmpegTask: vi.fn<(task: (c: unknown) => Promise<unknown>) => Promise<unknown>>((task) => task({ ffmpeg: engine, tempFile: (ext: string) => `t${++number}${ext}` })),
  };
});

const config = async () => {
  await import('./index');
  return vkToolConfigs().find((c) => c.id === 'video-crop')!;
};
const ctx = () => ({ signal: new AbortController().signal, progress: () => {} });
const file = new File([new Uint8Array(4)], 'filme.final.webm', { type: 'video/webm' });
const input = { id: 'visual', file, size: { w: 640, h: 360 }, crop: { x: 0.5, y: 0, w: 0.5, h: 1 } };

beforeEach(() => vi.clearAllMocks());

describe('toPixels', () => {
  it('turns the fractions of the crop box into pixels of the video', () => {
    expect(toPixels({ x: 0.5, y: 0, w: 0.5, h: 1 }, { w: 640, h: 360 })).toEqual({ x: 320, y: 0, width: 320, height: 360 });
  });

  it('keeps even numbers (H.264 needs them) and never leaves the picture', () => {
    expect(toPixels({ x: 0.2, y: 0.2, w: 0.8, h: 0.8 }, { w: 641, h: 359 })).toEqual({ x: 128, y: 72, width: 512, height: 286 });
    expect(toPixels({ x: 0, y: 0, w: 1, h: 1 }, { w: 641, h: 359 })).toEqual({ x: 0, y: 0, width: 640, height: 358 });
  });
});

describe('video-crop tool', () => {
  it('crops on the Visual template over a video, with the ffmpeg engine', async () => {
    const { template, category, visual, engine: id, options, errors, accept } = await config();
    expect([template, category, id]).toEqual(['visual', 'Video', 'ffmpeg']);
    expect(visual).toEqual({ crop: true, media: 'video' });
    expect(options).toEqual([]);
    expect(accept?.mime).toEqual(['video/*']);
    expect(errors).toEqual(['media-engine', 'media-unreadable', 'media-failed', 'no-picture']);
  });

  it('runs the original command with the cropped area and gives an MP4', async () => {
    const { run } = await config();
    const context = ctx();
    const result = await run(input, {}, context);
    const [from, to] = [engine.writeFile.mock.calls[0][0], engine.readFile.mock.calls[0][0]];
    expect(engine.exec.mock.calls).toEqual([[['-i', from, '-vf', 'crop=320:360:320:0', '-c:v', 'libx264', '-preset', 'ultrafast', to]]]);
    expect(result).toMatchObject({ id: 'visual', status: 'ok', name: 'filme.final_cropped.mp4', bytesBefore: 4, bytesAfter: 3 });
    expect(result.blob?.type).toBe('video/mp4');
    // Cancel and progress only work when they reach the engine.
    expect(vi.mocked(runFFmpegTask).mock.calls[0][1]).toEqual({ signal: context.signal, progress: context.progress });
  });

  it('a file ffmpeg cannot read becomes an explained error', async () => {
    engine.exec.mockRejectedValueOnce(new MediaUnreadableError('Invalid data found when processing input'));
    const { run } = await config();
    expect(await run(input, {}, ctx())).toEqual({ id: 'visual', status: 'error', error: { code: 'media-unreadable', details: 'Invalid data found when processing input' } });
  });

  it('a file with no picture is explained without starting the engine', async () => {
    const { run } = await config();
    expect(await run({ ...input, size: undefined }, {}, ctx())).toMatchObject({ status: 'error', error: { code: 'no-picture' } });
    expect(engine.exec).not.toHaveBeenCalled();
  });

  it.each([['pt', pt], ['en', en]])('shows the shared media texts in %s', async (locale, messages) => {
    const { global } = createI18n({ legacy: false, locale, messages: { [locale]: messages } } as never) as unknown as { global: { t: (k: string) => string } };
    for (const kind of ['engine', 'unreadable', 'failed']) {
      for (const part of ['what', 'todo']) {
        const shared = global.t(`vkParts.media.${kind}.${part}`);
        expect(shared).not.toContain('vkParts');
        expect(global.t(`tools.video-crop.errors.media-${kind}.${part}`)).toBe(shared);
      }
    }
  });
});
