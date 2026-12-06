// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENGINES, clearEngineCache, isEngineCached, loadEngine, missingCapabilities } from './engines';

const stream = (chunks: number[][]) =>
  new ReadableStream<Uint8Array>({
    start(c) {
      chunks.forEach((x) => c.enqueue(new Uint8Array(x)));
      c.close();
    },
  });

beforeEach(() => clearEngineCache());
afterEach(() => vi.unstubAllGlobals());

describe('engines', () => {
  it('registers the seven engines under /wasm/<id>/ with a size', () => {
    expect(Object.keys(ENGINES).sort()).toEqual(['cpdf', 'ghostscript', 'libreoffice', 'pymupdf', 'qpdf', 'tesseract', 'ffmpeg'].sort());
    for (const [id, info] of Object.entries(ENGINES)) {
      expect(info.url).toBe(`/wasm/${id}/`);
      expect(info.bytes).toBeGreaterThan(0);
    }
  });

  it('downloads with progress the first time and comes from the cache after', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(stream([[1, 2], [3]]), { headers: { 'content-length': '3' } }));
    vi.stubGlobal('fetch', fetchMock);
    const progress: number[] = [];
    expect(await isEngineCached('qpdf')).toBe(false);
    const bytes = await loadEngine('qpdf', (p) => progress.push(p.loaded));
    expect([...bytes]).toEqual([1, 2, 3]);
    expect(progress).toEqual([2, 3]);
    expect(await isEngineCached('qpdf')).toBe(true);
    await loadEngine('qpdf');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('can be cancelled during the first download and then is not cached', async () => {
    const ctrl = new AbortController();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(stream([[1], [2], [3]]))));
    await expect(loadEngine('cpdf', () => ctrl.abort(), { signal: ctrl.signal })).rejects.toThrow();
    expect(await isEngineCached('cpdf')).toBe(false);
  });

  it('shares one download between concurrent calls', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(stream([[1, 2]])));
    vi.stubGlobal('fetch', fetchMock);
    const [a, b] = await Promise.all([loadEngine('tesseract'), loadEngine('tesseract')]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect([...a]).toEqual([...b]);
  });

  it('fails clearly when the files are missing', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('', { status: 404 })));
    await expect(loadEngine('ffmpeg')).rejects.toThrow('engine-ffmpeg-404');
  });
});

describe('missingCapabilities', () => {
  it('lists what the browser lacks', () => {
    vi.stubGlobal('SharedArrayBuffer', undefined);
    expect(missingCapabilities(['SharedArrayBuffer', 'WebAssembly'])).toEqual(['SharedArrayBuffer']);
  });

  it('is empty when everything is there', () => {
    expect(missingCapabilities(['WebAssembly'])).toEqual([]);
    expect(missingCapabilities([])).toEqual([]);
  });
});
