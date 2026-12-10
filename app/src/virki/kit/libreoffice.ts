// The LibreOffice engine (WASM, in a Worker), shared by the office converters. The engine files are the ones BentoPDF
// already ships under /pdf/libreoffice-wasm/ (see ENGINES.libreoffice), so the same copy serves both and nothing is
// downloaded twice. The wrapper below follows BentoPDF's libreoffice-loader (AGPL-3.0, pinned in apps/bentopdf).
import { WorkerBrowserConverter } from '@matbee/libreoffice-converter/browser';
import type { ConversionOptions, InputFormat, OutputFormat } from '@matbee/libreoffice-converter/browser';
import { ENGINES, loadEngine } from './engines';

export { LibreOfficeError, convertWithLibreOffice, createLibreOfficeClient, engineFolder, gunzipIfNeeded, shutdownLibreOffice };
export type { LibreOfficeJob, LibreOfficeDeps, LibreOfficeKind, Converter };

type LibreOfficeKind = 'engine' | 'password' | 'convert';

/** `engine`: it did not start; `password`: the document is protected; `convert`: it started but could not do this file. */
class LibreOfficeError extends Error {
  name = 'LibreOfficeError';
  constructor(readonly kind: LibreOfficeKind, message: string) {
    super(message);
  }
}

interface LibreOfficeJob {
  data: Uint8Array;
  name: string;
  from: string;
  to: string;
  password?: string;
}

/** The part of WorkerBrowserConverter the client uses. */
interface Converter {
  initialize: () => Promise<void>;
  convert: (input: Uint8Array, options: ConversionOptions, filename?: string) => Promise<{ data: Uint8Array }>;
  destroy: () => Promise<void>;
}

interface LibreOfficeDeps {
  /** Starts a converter that is ready to convert (files fetched, Worker up). */
  start: (signal?: AbortSignal, onProgress?: (fraction: number) => void) => Promise<Converter>;
}

const GZIP = [0x1F, 0x8B];

/** The folder of the engine files (with the trailing slash), taken from the engine's registered address. */
function engineFolder(url: string): string {
  const clean = url.split(/[?#]/)[0];
  return clean.slice(0, clean.lastIndexOf('/') + 1);
}

/** A server may send the .gz as it is (not decoded by the browser): unpack it when it starts with the gzip bytes. */
async function gunzipIfNeeded(bytes: Uint8Array): Promise<Uint8Array> {
  if (bytes[0] !== GZIP[0] || bytes[1] !== GZIP[1]) {
    return bytes;
  }
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * One client keeps one engine alive and gives the conversions to it one at a time (the engine works on a single
 * virtual disk, so two at once would clash). A failed start is forgotten, so the next conversion tries again.
 */
function createLibreOfficeClient(deps: LibreOfficeDeps) {
  let ready: Promise<Converter> | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  function shutdown(): Promise<void> {
    const current = ready;
    ready = undefined;
    return current ? current.then((c) => c.destroy()).catch(() => {}) : Promise.resolve();
  }

  async function engine(signal?: AbortSignal, onProgress?: (fraction: number) => void): Promise<Converter> {
    ready ??= deps.start(signal, onProgress).catch((error) => {
      ready = undefined;
      throw error;
    });
    return ready;
  }

  function convert(job: LibreOfficeJob, signal?: AbortSignal, onProgress?: (fraction: number) => void): Promise<Uint8Array> {
    const run = async (): Promise<Uint8Array> => {
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      let converter: Converter;
      try {
        converter = await engine(signal, onProgress);
      }
      catch (error) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        throw new LibreOfficeError('engine', error instanceof Error ? error.message : String(error));
      }
      // The only way to stop a running conversion is to end its Worker; the next one starts a fresh engine.
      // The wait ends at once too: a dead Worker never answers, and the queue must not wait for it.
      let onAbort = () => {};
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => {
          void shutdown();
          reject(new DOMException('Aborted', 'AbortError'));
        };
        signal?.addEventListener('abort', onAbort, { once: true });
      });
      try {
        const result = await Promise.race([
          converter.convert(
            job.data,
            { outputFormat: job.to as OutputFormat, inputFormat: job.from as InputFormat, ...(job.password ? { password: job.password } : {}) },
            job.name,
          ),
          aborted,
        ]);
        return new Uint8Array(result.data);
      }
      catch (error) {
        if (signal?.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        const code = (error as { code?: string })?.code;
        const message = error instanceof Error ? error.message : String(error);
        throw new LibreOfficeError(code === 'PASSWORD_REQUIRED' ? 'password' : 'convert', message);
      }
      finally {
        signal?.removeEventListener('abort', onAbort);
      }
    };
    const next = queue.then(run, run);
    queue = next.catch(() => {});
    return next;
  }

  return { convert, shutdown };
}

const CACHE_NAME = 'virki-engines-v1';

/** A file of the engine, from the browser cache when it was downloaded before. */
async function fetchCached(url: string, signal?: AbortSignal): Promise<Uint8Array> {
  const cache = typeof caches === 'undefined' ? undefined : await caches.open(CACHE_NAME).catch(() => undefined);
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) {
    return new Uint8Array(await hit.arrayBuffer());
  }
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`engine-libreoffice-${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  // A server that answers a missing file with the app's own page must not be kept as the engine.
  if (bytes[0] === 0x3C) {
    throw new Error('engine-libreoffice-invalid');
  }
  await cache?.put(url, new Response(bytes as BodyInit)).catch(() => {});
  return bytes;
}

async function startWorker(signal?: AbortSignal, onProgress?: (fraction: number) => void): Promise<Converter> {
  const base = engineFolder(ENGINES.libreoffice.url);
  // The big file goes through the engine loader (progress, cache); the data file comes right after.
  const [wasm, data] = await Promise.all([
    loadEngine('libreoffice', undefined, { signal }),
    fetchCached(`${base}soffice.data.gz`, signal),
  ]);
  const [wasmBytes, dataBytes] = await Promise.all([gunzipIfNeeded(wasm), gunzipIfNeeded(data)]);
  const blobUrl = (bytes: Uint8Array, type: string) => URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const converter = new WorkerBrowserConverter({
    sofficeJs: `${base}soffice.js`,
    sofficeWasm: blobUrl(wasmBytes, 'application/wasm'),
    sofficeData: blobUrl(dataBytes, 'application/octet-stream'),
    sofficeWorkerJs: `${base}soffice.worker.js`,
    browserWorkerJs: `${base}browser.worker.global.js`,
    verbose: false,
    onProgress: (info: { percent: number }) => onProgress?.(Math.min(1, info.percent / 100)),
  });
  await converter.initialize();
  return converter as unknown as Converter;
}

const client = createLibreOfficeClient({ start: startWorker });
const convertWithLibreOffice = client.convert;
const shutdownLibreOffice = client.shutdown;
