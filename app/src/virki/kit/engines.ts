// The ffmpeg core the app bundles: the same file `kit/ffmpeg` loads.
import ffmpegWasmURL from '@ffmpeg/core/wasm?url';

export { ENGINES, loadEngine, engineInfo, isEngineCached, clearEngineCache, missingCapabilities };
export type { EngineId, EngineInfo, EngineProgress, Capability };

type EngineId = 'pymupdf' | 'ghostscript' | 'cpdf' | 'qpdf' | 'libreoffice' | 'tesseract' | 'ffmpeg' | 'pandoc';
type Capability = 'SharedArrayBuffer' | 'OffscreenCanvas' | 'WebAssembly';

interface EngineInfo {
  /**
   * Local address of the engine. A `/wasm/<id>/` one is only registered: its files arrive with the tools that need them.
   * It is also the cache key, so a new address makes browsers download again.
   */
  url: string;
  /** Approximate download size, shown before the first load. */
  bytes: number;
}

interface EngineProgress {
  loaded: number;
  total: number;
}

const MB = 1024 * 1024;

const ENGINES: Record<EngineId, EngineInfo> = {
  pymupdf: { url: '/wasm/pymupdf/', bytes: 12 * MB },
  ghostscript: { url: '/wasm/ghostscript/', bytes: 18 * MB },
  cpdf: { url: '/wasm/cpdf/', bytes: 3 * MB },
  qpdf: { url: '/wasm/qpdf/', bytes: 2 * MB },
  // BentoPDF's own copy (apps/bentopdf serves it under /pdf/): the big file is the engine; the data file next to it
  // (about 29 MB) is fetched with it by `kit/libreoffice`. `bytes` is the whole download.
  libreoffice: { url: '/pdf/libreoffice-wasm/soffice.wasm.gz', bytes: 78 * MB },
  tesseract: { url: '/wasm/tesseract/', bytes: 16 * MB },
  ffmpeg: { url: ffmpegWasmURL, bytes: 32 * MB },
  // The official pandoc.wasm, put there by the Dockerfile (a Vite dev server needs the file copied to public/wasm/pandoc/).
  pandoc: { url: '/wasm/pandoc/pandoc.wasm', bytes: 63 * MB },
};

const CACHE_NAME = 'virki-engines-v1';
const memory = new Map<EngineId, Uint8Array>();
const inflight = new Map<EngineId, { promise: Promise<Uint8Array>; listeners: Set<(progress: EngineProgress) => void> }>();

function engineInfo(id: EngineId): EngineInfo {
  return ENGINES[id];
}

/**
 * A wasm file starts with the bytes 00 61 73 6d (a `.wasm.gz` one with the gzip bytes 1f 8b, or those of wasm when the
 * server already unpacked it); a server that answers a missing file with index.html has neither.
 */
function looksRight(id: EngineId, bytes: Uint8Array): boolean {
  // Plain string work, not `new URL`: the address is only looked at for its ending (query and hash cut off).
  const path = ENGINES[id].url.split(/[?#]/)[0];
  const isWasm = bytes[0] === 0x00 && bytes[1] === 0x61 && bytes[2] === 0x73 && bytes[3] === 0x6D;
  if (path.endsWith('.wasm.gz')) {
    return isWasm || (bytes[0] === 0x1F && bytes[1] === 0x8B);
  }
  return !path.endsWith('.wasm') || isWasm;
}

async function fromBrowserCache(id: EngineId): Promise<Uint8Array | null> {
  if (typeof caches === 'undefined') {
    return null;
  }
  try {
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(ENGINES[id].url);
    if (!hit) {
      return null;
    }
    const bytes = new Uint8Array(await hit.arrayBuffer());
    if (!looksRight(id, bytes)) {
      // An old run saved a page that is not the engine: forget it, so the real file is downloaded.
      await cache.delete(ENGINES[id].url).catch(() => {});
      return null;
    }
    return bytes;
  }
  catch (_) {
    return null;
  }
}

async function toBrowserCache(id: EngineId, bytes: Uint8Array): Promise<void> {
  if (typeof caches === 'undefined') {
    return;
  }
  try {
    await (await caches.open(CACHE_NAME)).put(ENGINES[id].url, new Response(bytes as BodyInit));
  }
  catch (_) {
    // A full or blocked cache only means the next load downloads again.
  }
}

/** True when the engine does not need a download (already loaded in this session or kept in the browser cache). */
async function isEngineCached(id: EngineId): Promise<boolean> {
  return memory.has(id) || (await fromBrowserCache(id)) !== null;
}

function clearEngineCache() {
  memory.clear();
}

/**
 * Loads an engine. The first time it downloads with progress (cancel with the signal); afterwards it comes from the cache.
 */
function loadEngine(
  id: EngineId,
  onProgress?: (progress: EngineProgress) => void,
  opts: { signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  // Concurrent calls for one engine share a single download (the first caller's signal governs it).
  const running = inflight.get(id);
  if (running) {
    if (onProgress) {
      running.listeners.add(onProgress);
    }
    return running.promise;
  }
  const listeners = new Set<(progress: EngineProgress) => void>();
  if (onProgress) {
    listeners.add(onProgress);
  }
  const promise = download(id, (p) => listeners.forEach((l) => l(p)), opts).finally(() => inflight.delete(id));
  inflight.set(id, { promise, listeners });
  return promise;
}

async function download(
  id: EngineId,
  onProgress?: (progress: EngineProgress) => void,
  opts: { signal?: AbortSignal } = {},
): Promise<Uint8Array> {
  const info = ENGINES[id];
  const ready = memory.get(id) ?? (await fromBrowserCache(id));
  if (ready) {
    memory.set(id, ready);
    onProgress?.({ loaded: ready.byteLength, total: ready.byteLength });
    return ready;
  }
  const response = await fetch(info.url, { signal: opts.signal });
  if (!response.ok) {
    throw new Error(`engine-${id}-${response.status}`);
  }
  const total = Number(response.headers.get('content-length')) || info.bytes;
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const reader = response.body?.getReader();
  if (reader) {
    for (;;) {
      if (opts.signal?.aborted) {
        await reader.cancel();
        throw new DOMException('Aborted', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.({ loaded, total });
    }
  }
  else {
    const whole = new Uint8Array(await response.arrayBuffer());
    chunks.push(whole);
    loaded = whole.byteLength;
    onProgress?.({ loaded, total: loaded });
  }
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  if (!looksRight(id, bytes)) {
    throw new Error(`engine-${id}-invalid`);
  }
  memory.set(id, bytes);
  await toBrowserCache(id, bytes);
  return bytes;
}

/** Names of the capabilities this browser lacks (empty when all are there). */
function missingCapabilities(list: readonly Capability[]): Capability[] {
  return list.filter((name) => typeof (globalThis as Record<string, unknown>)[name] === 'undefined');
}
