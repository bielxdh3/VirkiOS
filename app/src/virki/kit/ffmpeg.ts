// Adapted from OmniTools (https://github.com/iib0011/omni-tools), src/lib/ffmpeg.ts.
// Copyright (c) 2024 Ibrahima Gaye Coulibaly. MIT License.
import { FFmpeg } from '@ffmpeg/ffmpeg';
import classWorkerURL from '@ffmpeg/ffmpeg/worker?worker&url';
import { classicWorkerWithCore, workerAssetURL } from './ffmpeg-assets';
import { isStandalone, standaloneAssetURL } from '../download/standalone';
import standaloneClassWorkerURL from './ffmpeg-classic-worker.js?worker&url';
// Shipped with the app, never a CDN (same files as tools/gif-to-mp4).
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
// A standalone file needs the classic loader's UMD build; module workers cannot start from its opaque file origin.
import classicCoreURL from '../../../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js?url';
import classicWasmURL from '../../../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.wasm?url';

export { runFFmpegTask, fetchFile, mediaError, MediaFailedError, MediaUnreadableError };
export type { FFmpegTaskContext, MediaErrorCode };

interface FFmpegTaskContext {
  ffmpeg: FFmpeg;
  /** A new file name in the engine's memory, deleted when the task ends. `extension` comes with its dot. */
  tempFile: (extension: string) => string;
}

type MediaErrorCode = 'media-engine' | 'media-unreadable' | 'media-failed';

/** The engine itself did not start (offline, a missing file, a blocked Worker): the user's file was never read. */
class MediaEngineError extends Error {
  name = 'MediaEngineError';
}

/** ffmpeg could not make sense of the input: broken, incomplete, or not the type its name says. */
class MediaUnreadableError extends Error {
  name = 'MediaUnreadableError';
}

class MediaFailedError extends Error {
  name = 'MediaFailedError';
  code = 'media-failed' as const;
}

/** The code a tool lists in `errors`, plus the technical text for "Copiar detalhes técnicos". */
function mediaError(e: unknown): { code: MediaErrorCode; details: string } {
  let code: MediaErrorCode = 'media-failed';
  if (e instanceof MediaEngineError) {
    code = 'media-engine';
  }
  else if (e instanceof MediaUnreadableError) {
    code = 'media-unreadable';
  }
  return { code, details: errorText(e) };
}

// The worker rejects with plain strings, not Error objects.
function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function fetchFile(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.arrayBuffer());
}

const LOG_LINES_KEPT = 20;

interface Engine {
  ffmpeg: FFmpeg;
  ready: Promise<unknown>;
  cancelLoad: () => void;
}

interface LoadOperation {
  ready: Promise<unknown>;
  cancel: () => void;
}

// One engine for the whole app, kept between tasks.
let current: Engine | null = null;

/** Ends the Worker (stopping whatever it runs); the next task loads a new one. */
function discard(engine: Engine) {
  try {
    engine.ffmpeg.terminate();
  }
  finally {
    engine.cancelLoad();
    if (current === engine) {
      current = null;
    }
  }
}

/**
 * `ffmpeg.load()`, plus the failure the library misses: it only listens to the Worker's messages, so a Worker script
 * that does not load leaves the promise pending forever. The library keeps its Worker private but creates it inside
 * `load()` before returning, so the global is swapped for that one synchronous call to listen for its `error`.
 */
function loadCore(ffmpeg: FFmpeg): LoadOperation {
  let cancel = () => {};
  const ready = new Promise((resolve, reject) => {
    const standalone = isStandalone();
    let core: ReturnType<typeof workerAssetURL> | undefined;
    let wasm: ReturnType<typeof workerAssetURL> | undefined;
    let wasmURLForLoad = '';
    let worker: ReturnType<typeof workerAssetURL> | undefined;
    let settled = false;
    let released = false;
    const release = () => {
      if (released) {
        return;
      }
      released = true;
      core?.release();
      wasm?.release();
      worker?.release();
    };
    const finish = (callback: (value: unknown) => void, value: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      release();
      callback(value);
    };
    const fail = (error: unknown) => finish(reject, new MediaEngineError(errorText(error)));
    cancel = () => fail(new Error('FFmpeg load was cancelled'));
    try {
      core = workerAssetURL(standalone ? standaloneAssetURL(classicCoreURL) : coreURL);
      if (standalone) {
        wasmURLForLoad = standaloneAssetURL(classicWasmURL);
      }
      else {
        wasm = workerAssetURL(wasmURL);
        wasmURLForLoad = wasm.url;
      }
      worker = workerAssetURL(standalone ? standaloneAssetURL(standaloneClassWorkerURL) : classWorkerURL);
      if (standalone) {
        worker = classicWorkerWithCore(core, worker);
      }
    }
    catch (error) {
      fail(error);
      return;
    }
    if (!core || !wasmURLForLoad || !worker) {
      fail(new Error('FFmpeg worker assets were not prepared'));
      return;
    }
    const standaloneWorkerURL = worker.url;
    const NativeWorker = globalThis.Worker;
    if (NativeWorker) {
      globalThis.Worker = class extends NativeWorker {
        constructor(url: string | URL, options?: WorkerOptions) {
          const classWorker = standalone && String(url) === standaloneWorkerURL;
          super(url, classWorker ? { ...options, type: 'classic' } : options);
          this.addEventListener('error', (event) => {
            const message = 'message' in event && typeof event.message === 'string' ? event.message : '';
            const detail = message ? `: ${message}` : '';
            fail(`the ffmpeg worker did not load${detail}: ${url}`);
          });
        }
      };
    }
    try {
      ffmpeg.load({ coreURL: core.url, wasmURL: wasmURLForLoad, classWorkerURL: worker.url }).then((value) => finish(resolve, value), fail);
    }
    catch (error) {
      fail(error);
    }
    finally {
      if (NativeWorker) {
        globalThis.Worker = NativeWorker;
      }
    }
  });
  return { ready, cancel: () => cancel() };
}

function createEngine(): Engine {
  const ffmpeg = new FFmpeg();
  const engine: Engine = { ffmpeg, ready: Promise.resolve(), cancelLoad: () => {} };

  let tail: string[] = [];
  let unreadable = false;
  ffmpeg.on('log', ({ message }) => {
    tail.push(message);
    if (tail.length > LOG_LINES_KEPT) {
      tail.shift();
    }
    unreadable ||= message.includes('Invalid data found when processing input');
  });

  // `exec` only returns the exit code and the tools do not read it: make a failed command throw, with the reason.
  const exec = ffmpeg.exec;
  ffmpeg.exec = async (...args) => {
    tail = [];
    unreadable = false;
    let code: number;
    try {
      code = await exec(...args);
    }
    catch (error) {
      // The Worker itself broke (e.g. out of memory): it cannot be trusted again.
      discard(engine);
      throw error;
    }
    if (code !== 0) {
      const details = [`ffmpeg exit code ${code}`, ...tail].join('\n');
      throw unreadable ? new MediaUnreadableError(details) : new MediaFailedError(details);
    }
    return code;
  };

  const loading = loadCore(ffmpeg);
  engine.ready = loading.ready;
  engine.cancelLoad = loading.cancel;
  return engine;
}

const aborted = () => new DOMException('Aborted', 'AbortError');

// The engine is not safe for concurrent commands: tasks take turns.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs `task` with the shared engine, loading it first when needed. Aborting `signal` rejects with `AbortError` at once
 * and, if the task already has the engine, ends it. `progress` gets 0..1 for each command the task runs.
 */
function runFFmpegTask<T>(
  task: (context: FFmpegTaskContext) => Promise<T>,
  { signal, progress }: { signal?: AbortSignal; progress?: (fraction: number) => void } = {},
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(aborted());
  }

  /** Set only while this task has its turn, so cancelling a waiting task leaves the running one alone. */
  let mine: Engine | null = null;
  let onAbort = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => {
      reject(aborted());
      if (mine) {
        discard(mine);
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
  cancelled.catch(() => {});

  async function takeTurn(): Promise<T> {
    if (signal?.aborted) {
      throw aborted();
    }
    const engine = (current ??= createEngine());
    mine = engine;
    try {
      await engine.ready;
    }
    catch (error) {
      discard(engine);
      throw error;
    }
    if (signal?.aborted) {
      throw aborted();
    }

    const tempFiles: string[] = [];
    const tempFile = (extension: string) => {
      const name = `${crypto.randomUUID()}${extension}`;
      tempFiles.push(name);
      return name;
    };
    const onProgress = ({ progress: fraction }: { progress: number }) => {
      if (Number.isFinite(fraction)) {
        progress?.(Math.min(1, Math.max(0, fraction)));
      }
    };

    engine.ffmpeg.on('progress', onProgress);
    try {
      return await task({ ffmpeg: engine.ffmpeg, tempFile });
    }
    finally {
      engine.ffmpeg.off('progress', onProgress);
      await Promise.all(tempFiles.map((name) => engine.ffmpeg.deleteFile(name).catch(() => {})));
      mine = null;
    }
  }

  // The turn ends on cancel too, even if the task never notices that its engine is gone.
  const turn = queue.then(() => Promise.race([takeTurn(), cancelled]));
  queue = turn.catch(() => {});

  return Promise.race([turn, cancelled]).finally(() => signal?.removeEventListener('abort', onAbort));
}
