// The original (src/pages/tools/image/generic/rotate) has no test. It ran ffmpeg; this one draws on a canvas.
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { processImage, rotatedSize } from './service';

type Pixel = [number, number, number, number];

/**
 * A canvas that really moves pixels: it keeps the translate and rotate it is given and fills each destination pixel from
 * the source by the inverse transform. It has no fillRect, so painting a background would throw.
 */
function stubCanvas(width: number, height: number, source: Pixel[]) {
  const out = { width: 0, height: 0, type: '', pixels: [] as Pixel[] };
  const close = vi.fn<() => void>();
  vi.stubGlobal('createImageBitmap', vi.fn<() => Promise<unknown>>().mockResolvedValue({ width, height, close }));
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
    if (tag !== 'canvas') {
      return create(tag);
    }
    let [tx, ty, angle] = [0, 0, 0];
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => ({
        translate: (x: number, y: number) => {
          [tx, ty] = [x, y];
        },
        rotate: (a: number) => {
          angle = a;
        },
        drawImage: (_bitmap: unknown, dx: number, dy: number) => {
          out.pixels = Array.from({ length: canvas.width * canvas.height }, (_, i): Pixel => {
            const x = (i % canvas.width) + 0.5 - tx;
            const y = Math.floor(i / canvas.width) + 0.5 - ty;
            const sx = Math.floor(x * Math.cos(angle) + y * Math.sin(angle) - dx);
            const sy = Math.floor(-x * Math.sin(angle) + y * Math.cos(angle) - dy);
            return sx >= 0 && sy >= 0 && sx < width && sy < height ? source[sy * width + sx] : [0, 0, 0, 0];
          });
        },
      }),
      toBlob: (callback: BlobCallback, type: string) => {
        [out.width, out.height, out.type] = [canvas.width, canvas.height, type];
        callback(new Blob(['png'], { type }));
      },
    };
    return canvas as unknown as HTMLElement;
  });
  return { out, close };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const RED: Pixel = [255, 0, 0, 255];
const CLEAR: Pixel = [0, 0, 0, 0];
const png = () => new File(['x'], 'flag.png', { type: 'image/png' });

describe('rotatedSize', () => {
  it('is the box around the turned picture, like ffmpeg rotw and roth', () => {
    expect(rotatedSize(40, 20, 90)).toEqual({ width: 20, height: 40 });
    expect(rotatedSize(40, 20, 180)).toEqual({ width: 40, height: 20 });
    expect(rotatedSize(40, 20, -90)).toEqual({ width: 20, height: 40 });
    expect(rotatedSize(100, 100, 45)).toEqual({ width: 141, height: 141 });
  });
});

describe('processImage', () => {
  it('turns clockwise and keeps the transparent pixel transparent', async () => {
    const { out } = stubCanvas(2, 1, [RED, CLEAR]);

    await processImage(png(), 90);

    expect([out.width, out.height]).toEqual([1, 2]);
    expect(out.pixels).toEqual([RED, CLEAR]);
  });

  it('puts the transparent pixel on the other side at 270 degrees', async () => {
    const { out } = stubCanvas(2, 1, [RED, CLEAR]);

    await processImage(png(), 270);

    expect(out.pixels).toEqual([CLEAR, RED]);
  });

  it('returns a PNG named like the original tool, and frees the bitmap', async () => {
    const { out, close } = stubCanvas(2, 1, [RED, CLEAR]);

    const file = await processImage(new File(['x'], 'photo.old.jpg', { type: 'image/jpeg' }), 180);

    expect([file.name, file.type, out.type]).toEqual(['rotated_photo.old.png', 'image/png', 'image/png']);
    expect(close).toHaveBeenCalled();
  });

  it('keeps an SVG an SVG, turned around its box', async () => {
    const proto = SVGElement.prototype as unknown as { getBBox?: () => unknown };
    proto.getBBox = () => ({ x: 0, y: 0, width: 40, height: 20 });
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"/>'], 'a.svg', { type: 'image/svg+xml' });

    const file = await processImage(svg, 90);
    delete proto.getBBox;

    expect([file.name, file.type]).toEqual(['a.svg', 'image/svg+xml']);
    expect(await file.text()).toContain('transform="rotate(90 20 10)"');
  });
});

describe('image-rotate tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-rotate')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it('offers the original method and angles, with no engine to download', async () => {
    const { template, category, options, engine } = await config();
    expect([template, category, engine]).toEqual(['arquivos', 'Images', undefined]);
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['rotateMethod', 'segmented', 'Preset'],
      ['presetAngle', 'select', '90'],
      ['customAngle', 'number', 90],
    ]);
    expect(options[0]).toMatchObject({ values: ['Preset', 'Custom'] });
    expect(options[1]).toMatchObject({ values: ['90', '180', '270'] });
    expect(options[2]).toMatchObject({ min: -360, max: 360 });
  });

  it('run uses the angle of the chosen method', async () => {
    const { run } = await config();
    const opts = { presetAngle: '180', customAngle: 90 };

    const preset = stubCanvas(2, 1, [RED, CLEAR]);
    await run({ id: 'f1', file: png() }, { ...opts, rotateMethod: 'Preset' }, ctx);
    expect([preset.out.width, preset.out.height]).toEqual([2, 1]);

    vi.restoreAllMocks();
    const custom = stubCanvas(2, 1, [RED, CLEAR]);
    const result = await run({ id: 'f1', file: png() }, { ...opts, rotateMethod: 'Custom' }, ctx);
    expect([custom.out.width, custom.out.height]).toEqual([1, 2]);
    expect(result).toMatchObject({ id: 'f1', status: 'ok', name: 'rotated_flag.png' });
  });

  it('run explains an image the browser cannot open', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn<() => Promise<unknown>>().mockRejectedValue(new Error('InvalidStateError')));
    const { run, errors } = await config();

    const result = await run({ id: 'f1', file: png() }, { rotateMethod: 'Preset', presetAngle: '90' }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'rotate-failed' } });
    expect(errors).toContain('rotate-failed');
  });
});

describe('image-rotate tool: review fixes', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-rotate')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };

  it.each([null, ''])('run asks for the angle when the free field is empty (%j)', async (customAngle) => {
    stubCanvas(2, 1, [RED, CLEAR]);
    const { run, errors } = await config();

    const result = await run({ id: 'f1', file: png() }, { rotateMethod: 'Custom', presetAngle: '90', customAngle }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'no-angle' } });
    expect(errors).toContain('no-angle');
  });

  it('adds .png to an image whose name has no extension', async () => {
    stubCanvas(2, 1, [RED, CLEAR]);

    const file = await processImage(new File(['x'], 'photo', { type: 'image/jpeg' }), 90);

    expect(file.name).toBe('rotated_photo.png');
  });
});
