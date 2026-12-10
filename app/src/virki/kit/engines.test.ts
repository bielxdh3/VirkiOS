// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import wasmURL from '@ffmpeg/core/wasm?url';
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
  it('registers the eight engines with a size, under /wasm/<id>/ unless the app bundles the file', () => {
    expect(Object.keys(ENGINES).sort()).toEqual(['cpdf', 'ghostscript', 'libreoffice', 'pymupdf', 'qpdf', 'tesseract', 'ffmpeg', 'pandoc'].sort());
    for (const info of Object.values(ENGINES)) {
      expect(info.bytes).toBeGreaterThan(0);
    }
    // LibreOffice is BentoPDF's own copy, served by the portal under /pdf/ (see its own test below).
    const registeredOnly = Object.entries(ENGINES).filter(([id]) => id !== 'ffmpeg' && id !== 'pandoc' && id !== 'libreoffice');
    expect(registeredOnly.map(([, info]) => info.url)).toEqual(registeredOnly.map(([id]) => `/wasm/${id}/`));
  });

  it('points ffmpeg at the core the app itself ships, the same file the runner loads', () => {
    expect(ENGINES.ffmpeg.url).toBe(wasmURL);
    expect(ENGINES.ffmpeg.url).toMatch(/ffmpeg-core\.wasm$/);
  });

  it('points libreoffice at the copy BentoPDF already serves, so the portal keeps one engine', () => {
    expect(ENGINES.libreoffice.url).toBe('/pdf/libreoffice-wasm/soffice.wasm.gz');
  });

  it('accepts the gzipped LibreOffice file (or wasm, when the server unpacked it) and refuses a page', async () => {
    vi.stubGlobal('caches', undefined);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(stream([[0x1F, 0x8B, 8, 0]]))));
    expect([...(await loadEngine('libreoffice'))]).toEqual([0x1F, 0x8B, 8, 0]);
    clearEngineCache();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(stream([[0, 97, 115, 109]]))));
    expect([...(await loadEngine('libreoffice'))]).toEqual([0, 97, 115, 109]);
    clearEngineCache();
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response('<!doctype html>')));
    await expect(loadEngine('libreoffice')).rejects.toThrow('engine-libreoffice-invalid');
  });

  it('downloads again in a browser that had cached index.html as the ffmpeg engine', async () => {
    // What the old address left behind: the SPA fallback page, saved as if it were the engine.
    const stores = new Map([['virki-engines-v1', new Map([['/wasm/ffmpeg/', new Response('<!doctype html>')]])]]);
    vi.stubGlobal('caches', {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>();
        stores.set(name, store);
        return {
          match: async (url: string) => store.get(url)?.clone(),
          put: async (url: string, response: Response) => void store.set(url, response),
        };
      },
    });
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(stream([[0, 97, 115, 109]])));
    vi.stubGlobal('fetch', fetchMock);

    expect(await isEngineCached('ffmpeg')).toBe(false);
    expect([...(await loadEngine('ffmpeg'))]).toEqual([0, 97, 115, 109]);
    expect(fetchMock).toHaveBeenCalledWith(wasmURL, expect.anything());
  });

  it('never keeps an HTML page as a wasm engine, whether the server sent it or an old run cached it (found in the browser)', async () => {
    // A server that answers a missing /wasm/pandoc/pandoc.wasm with index.html and a 200 poisoned the cache for good.
    const stores = new Map([['virki-engines-v1', new Map([['/wasm/pandoc/pandoc.wasm', new Response('<!doctype html><title>x</title>')]])]]);
    vi.stubGlobal('caches', {
      open: async (name: string) => {
        const store = stores.get(name) ?? new Map<string, Response>();
        stores.set(name, store);
        return {
          match: async (url: string) => store.get(url)?.clone(),
          put: async (url: string, response: Response) => void store.set(url, response),
          delete: async (url: string) => store.delete(url),
        };
      },
    });
    let answer: () => Response = () => new Response('<!doctype html>');
    const fetchMock = vi.fn<typeof fetch>(async () => answer());
    vi.stubGlobal('fetch', fetchMock);

    // The cached page is not taken for the engine; the server's page is refused too and is not saved.
    expect(await isEngineCached('pandoc')).toBe(false);
    await expect(loadEngine('pandoc')).rejects.toThrow('engine-pandoc-invalid');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(stores.get('virki-engines-v1')!.get('/wasm/pandoc/pandoc.wasm')).toBeUndefined();

    // Once the real file is served, it loads and is kept.
    answer = () => new Response(stream([[0, 97, 115, 109, 1, 0, 0, 0]]));
    expect([...(await loadEngine('pandoc'))].slice(0, 4)).toEqual([0, 97, 115, 109]);
    clearEngineCache();
    expect(await isEngineCached('pandoc')).toBe(true);
  });

  it('does not depend on the URL constructor, which many tests replace with a stub (found in CI after the magic-byte check)', async () => {
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} });
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(stream([[1, 2, 3]]))));
    expect([...(await loadEngine('qpdf'))]).toEqual([1, 2, 3]);
    vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => new Response(stream([[0, 97, 115, 109]]))));
    expect([...(await loadEngine('ffmpeg'))]).toEqual([0, 97, 115, 109]);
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
