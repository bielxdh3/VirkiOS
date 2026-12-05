import { useStorage } from '@vueuse/core';
import type { Ref } from 'vue';
import { appBaseUrl } from '@/utils/base-url';

// Cache names shared with the runtime caches in vite.config.ts: the service worker answers
// script/worker and .wasm requests for same-origin URLs from them (CacheFirst); a last rule
// serves everything else under the assets dir from OTHER_CACHE.
const CHUNKS_CACHE = 'app-chunks';
const WASM_CACHE = 'app-wasm';
const OTHER_CACHE = 'virki-offline';

interface DownloadManifest {
  core: { files: string[] };
  tools: Record<string, { files: string[] }>;
}

export function canUseOffline(): boolean {
  try {
    return typeof caches !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  } catch {
    return false;
  }
}

/** Tool routes saved for offline use in this browser. */
export function offlinePaths(): Ref<string[]> {
  return useStorage<string[]>('virkiOffline', [], undefined, {
    flush: 'sync',
    serializer: {
      read: (raw) => {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed.filter((p) => typeof p === 'string') : [];
        } catch {
          return [];
        }
      },
      write: (value) => JSON.stringify(value),
    },
  });
}

function cacheNameFor(file: string): string {
  if (file.endsWith('.js') || file.endsWith('.mjs')) {
    return CHUNKS_CACHE;
  }
  if (file.endsWith('.wasm')) {
    return WASM_CACHE;
  }
  return OTHER_CACHE;
}

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

const yieldToEventLoop = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export async function saveOffline(
  paths: string[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!canUseOffline()) {
    throw new Error('Offline storage is not available in this browser');
  }

  const root = new URL(appBaseUrl, location.origin);
  const response = await fetch(new URL('virki-download.json', root).href, { signal });
  if (!response.ok) {
    throw new Error(`Could not load the download manifest (${response.status})`);
  }
  const manifest = (await response.json()) as DownloadManifest;

  // Core once, then each requested tool's closure (which excludes core). Unknown paths,
  // such as sub-app tools, are not in the manifest and are skipped.
  const files = new Set<string>(manifest.core.files);
  for (const path of paths) {
    for (const file of manifest.tools[path]?.files ?? []) {
      files.add(file);
    }
  }

  const list = [...files];
  let done = 0;
  for (const file of list) {
    if (signal?.aborted) {
      throw abortError();
    }
    const url = new URL(file, root).href;
    const res = await fetch(url, { signal });
    if (!res.ok) {
      throw new Error(`Could not download ${file} (${res.status})`);
    }
    // A missing file behind the SPA fallback answers 200 with index.html; never cache that as code.
    if (!file.endsWith('.css') && (res.headers.get('content-type') ?? '').toLowerCase().includes('text/html')) {
      throw new Error(`Unexpected HTML response for ${file}`);
    }
    const cache = await caches.open(cacheNameFor(file));
    try {
      await cache.put(url, res);
    } catch (error) {
      throw new Error(`Could not save ${file} offline (storage may be full)`, { cause: error });
    }
    done += 1;
    onProgress(done, list.length);
    await yieldToEventLoop();
  }
}
