// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canUseOffline, offlinePaths, saveOffline } from './offline';

const manifest = {
  core: { files: ['assets/index-A.js', 'assets/core.css'], bytes: 10 },
  tools: {
    '/a': { files: ['assets/a-1.js', 'assets/shared.js'], bytes: 1, packable: true },
    '/b': { files: ['assets/b-1.js', 'assets/shared.js', 'assets/b.wasm'], bytes: 1, packable: false },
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
    // core 2 + a 2 + b 3 minus shared dup = 2 + 2 + 2 = 6 unique
    expect(progress).toHaveBeenLastCalledWith(6, 6);
    expect(progress).toHaveBeenCalledTimes(6);
    expect(fetchMock.mock.calls.filter(([u]) => !String(u).endsWith('.json'))).toHaveLength(6);
    expect([...stores['app-wasm'].keys()].map((k) => k.split('/').pop())).toEqual(['b.wasm']);
    expect(stores['app-chunks'].size).toBe(4);
    expect([...stores['virki-offline'].keys()].map((k) => k.split('/').pop())).toEqual(['core.css']);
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
