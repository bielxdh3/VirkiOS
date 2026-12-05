// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appBaseUrl } from '@/utils/base-url';
import { canUseOffline, offlinePaths, saveOffline } from './offline';

const manifest = {
  core: { files: ['assets/index-A.js', 'assets/core.css'], bytes: 10 },
  tools: {
    '/a': { files: ['assets/a-1.js', 'assets/shared.js'], bytes: 1, packable: true },
    '/b': { files: ['assets/b-1.js', 'assets/shared.js', 'assets/b.wasm', 'assets/w.mjs', 'assets/m.onnx'], bytes: 1, packable: false },
  },
};

function installEnv() {
  const stores: Record<string, Map<string, unknown>> = {};
  const caches = {
    open: vi.fn<(name: string) => Promise<unknown>>(async (name: string) => {
      stores[name] ??= new Map();
      return { put: vi.fn<(url: string, res: unknown) => Promise<void>>(async (url, res) => void stores[name].set(url, res)) };
    }),
  };
  const fetchMock = vi.fn<(url: string) => Promise<Response>>(async (url: string) => {
    if (String(url).endsWith('virki-download.json')) {
      return new Response(JSON.stringify(manifest));
    }
    return new Response('x');
  });
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('fetch', fetchMock);
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  return { stores, fetchMock };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe('offline', () => {
  it('canUseOffline is false without caches or service worker, never throws', () => {
    expect(canUseOffline()).toBe(false);
    installEnv();
    expect(canUseOffline()).toBe(true);
    vi.stubGlobal('caches', undefined);
    expect(canUseOffline()).toBe(false);
  });

  it('counts unique files (core once) and routes by extension', async () => {
    const { stores, fetchMock } = installEnv();
    const progress = vi.fn<(done: number, total: number) => void>();
    await saveOffline(['/a', '/b', '/sub-app'], progress);
    // core 2 + a 2 + b 5 minus shared dup = 2 + 2 + 4 = 8 unique
    expect(progress).toHaveBeenLastCalledWith(8, 8);
    expect(progress).toHaveBeenCalledTimes(8);
    expect(fetchMock.mock.calls.filter(([u]) => !String(u).endsWith('.json'))).toHaveLength(8);
    expect([...stores['app-wasm'].keys()].map((k) => k.split('/').pop())).toEqual(['b.wasm']);
    expect([...stores['app-chunks'].keys()].map((k) => k.split('/').pop())).toEqual([
      'index-A.js',
      'a-1.js',
      'shared.js',
      'b-1.js',
      'w.mjs',
    ]);
    expect([...stores['virki-offline'].keys()].map((k) => k.split('/').pop())).toEqual(['core.css', 'm.onnx']);
  });

  it('keys the cache by origin + appBaseUrl + file', async () => {
    const { stores } = installEnv();
    await saveOffline(['/a'], vi.fn<(done: number, total: number) => void>());
    expect(stores['app-chunks'].has(`${location.origin}${appBaseUrl}assets/a-1.js`)).toBe(true);
  });

  it('rejects an HTML (SPA fallback) response for a script', async () => {
    const { fetchMock } = installEnv();
    fetchMock.mockImplementation(async (url: string) =>
      String(url).endsWith('.json')
        ? new Response(JSON.stringify(manifest))
        : new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    await expect(saveOffline(['/a'], vi.fn<(done: number, total: number) => void>())).rejects.toThrow(/index-A\.js/);
  });

  it('names the file when cache.put fails', async () => {
    installEnv();
    vi.stubGlobal('caches', {
      open: async () => ({
        put: async () => {
          throw new Error('QuotaExceededError');
        },
      }),
    });
    await expect(saveOffline(['/a'], vi.fn<(done: number, total: number) => void>())).rejects.toThrow(/index-A\.js/);
  });

  it('aborts between files', async () => {
    const { fetchMock } = installEnv();
    const ctrl = new AbortController();
    const progress = vi.fn<(done: number) => void>((done: number) => {
      if (done === 2) {
        ctrl.abort();
      }
    });
    await expect(saveOffline(['/a', '/b'], progress, ctrl.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock.mock.calls.filter(([u]) => !String(u).endsWith('.json'))).toHaveLength(2);
  });

  it('offlinePaths persists in virkiOffline', () => {
    const paths = offlinePaths();
    paths.value = ['/a'];
    expect(JSON.parse(localStorage.getItem('virkiOffline') ?? '[]')).toEqual(['/a']);
  });
});
