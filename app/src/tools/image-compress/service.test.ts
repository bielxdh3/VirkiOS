// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/image/generic/compress/compress.service.test.ts
// @vitest-environment jsdom
import imageCompression from 'browser-image-compression';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { OMNI_MIGRATED } from '@/virki/omni/migrated';
import { compressImage } from './service';

vi.mock('browser-image-compression', () => ({
  default: vi.fn<() => Promise<File>>(),
}));

const compression = vi.mocked(imageCompression);
const lastOptions = () => compression.mock.calls.at(-1)![1] as unknown as Record<string, unknown>;

beforeEach(() => {
  compression.mockReset();
  compression.mockResolvedValue(new File(['compressed'], 'photo.jpg', { type: 'image/jpeg' }));
});

describe('compressImage', () => {
  it('preserves JPEG EXIF metadata while compressing', async () => {
    const input = new File(['original'], 'photo.jpg', { type: 'image/jpeg' });

    await compressImage(input, { maxFileSizeInMB: 1, quality: 80 });

    expect(compression).toHaveBeenCalledWith(input, expect.objectContaining({ preserveExif: true }));
  });

  it('passes the same settings as the original', async () => {
    await compressImage(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), { maxFileSizeInMB: 0.5, quality: 60 });

    expect(lastOptions()).toMatchObject({ maxSizeMB: 0.5, maxWidthOrHeight: 1920, useWebWorker: true, initialQuality: 0.6 });
  });

  it('loads the worker library from the app itself, never from a CDN', async () => {
    await compressImage(new File(['x'], 'a.jpg', { type: 'image/jpeg' }), { maxFileSizeInMB: 1, quality: 80 });

    const url = new URL(String(lastOptions().libURL));
    expect(url.origin).toBe(window.location.origin);
    expect(url.pathname).toContain('browser-image-compression');
  });

  it('keeps a PNG a PNG, under the same name', async () => {
    compression.mockImplementation(async (file, options) => new File(['small'], 'blob', { type: (options as { fileType?: string }).fileType ?? file.type }));

    const out = await compressImage(new File(['original'], 'logo.png', { type: 'image/png' }), { maxFileSizeInMB: 1, quality: 80 });

    expect([out.name, out.type]).toEqual(['logo.png', 'image/png']);
    expect(lastOptions()).not.toHaveProperty('fileType');
  });
});

describe('image-compress tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'image-compress')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const input = { id: 'f1', file: new File(['0123456789'], 'a.png', { type: 'image/png' }) };

  it('takes many images, with the original options and defaults', async () => {
    const { template, category, options, limits, accept } = await config();
    expect([template, category]).toEqual(['arquivos', 'Images']);
    expect(limits?.maxFiles).toBeUndefined();
    expect(accept?.mime).toEqual(['image/*']);
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([
      ['maxFileSizeInMB', 'number', 1],
      ['quality', 'number', 80],
    ]);
  });

  it('run returns the smaller file with both sizes', async () => {
    compression.mockResolvedValue(new File(['0123'], 'blob', { type: 'image/png' }));
    const { run } = await config();

    const result = await run(input, { maxFileSizeInMB: 1, quality: 80 }, ctx);

    expect(result).toMatchObject({ id: 'f1', status: 'ok', name: 'a.png', bytesBefore: 10, bytesAfter: 4 });
  });

  it('run explains a file the browser cannot compress', async () => {
    compression.mockRejectedValue(new Error('The file given is not an image'));
    const { run, errors } = await config();

    const result = await run(input, { maxFileSizeInMB: 1, quality: 80 }, ctx);

    expect(result).toMatchObject({ status: 'error', error: { code: 'compress-failed' } });
    expect(errors).toContain('compress-failed');
  });

  it('run hands cancel and progress to the library', async () => {
    const controller = new AbortController();
    const seen: number[] = [];
    compression.mockImplementation(async (file, options) => {
      (options as { onProgress: (p: number) => void }).onProgress(50);
      return file;
    });
    const { run } = await config();

    await run(input, { maxFileSizeInMB: 1, quality: 80 }, { signal: controller.signal, progress: (p) => seen.push(p) });

    expect(lastOptions().signal).toBe(controller.signal);
    expect(seen).toEqual([0.5]);
  });
});

describe('Task 10 addresses', () => {
  it('the old omni addresses lead to the new tools', () => {
    expect(OMNI_MIGRATED).toMatchObject({
      '/omni/image-generic/compress': '/image-compress',
      '/omni/image-generic/rotate': '/image-rotate',
      '/omni/image-generic/split-to-pages': '/image-to-pdf-pages',
      '/omni/pdf/pdf-to-epub': '/pdf-to-epub',
    });
  });
});

describe('image-compress tool: formats it cannot keep', () => {
  it.each([
    ['anim.gif', 'image/gif'],
    ['logo.svg', 'image/svg+xml'],
  ])('refuses %s instead of writing other data under the same name', async (name, type) => {
    await import('./index');
    const { run, errors } = vkToolConfigs().find((c) => c.id === 'image-compress')!;

    const result = await run(
      { id: 'f1', file: new File(['x'], name, { type }) },
      { maxFileSizeInMB: 1, quality: 80 },
      { signal: new AbortController().signal, progress: () => {} },
    );

    expect(result).toMatchObject({ status: 'error', error: { code: 'unsupported-format' } });
    expect(errors).toContain('unsupported-format');
    expect(compression).not.toHaveBeenCalled();
  });
});
