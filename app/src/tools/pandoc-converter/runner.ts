// The main-thread side of the pandoc Worker: one Worker for the app, ended when a conversion is cancelled.
import type { PandocRun } from './pandoc-wasi';
import type { WorkerReply, WorkerRequest } from './pandoc.worker';

export { runPandoc, PandocEngineError };
export type { PandocRunner };

type PandocRunner = (job: Omit<WorkerRequest, 'id'>, signal?: AbortSignal) => Promise<PandocRun>;

/** The engine did not start (offline, a blocked Worker): the user's file was never read. */
class PandocEngineError extends Error {
  name = 'PandocEngineError';
}

let worker: Worker | null = null;
let nextId = 1;

function endWorker() {
  worker?.terminate();
  worker = null;
}

const runPandoc: PandocRunner = (job, signal) => new Promise<PandocRun>((resolve, reject) => {
  if (signal?.aborted) {
    reject(new DOMException('Aborted', 'AbortError'));
    return;
  }
  worker ??= new Worker(new URL('./pandoc.worker.ts', import.meta.url), { type: 'module' });
  const mine = worker;
  const id = nextId++;
  // Every listener below is removed together when this one is aborted.
  const listeners = new AbortController();
  const cleanup = () => listeners.abort();
  const onMessage = ({ data }: MessageEvent<WorkerReply>) => {
    if (data.id !== id) {
      return;
    }
    cleanup();
    return data.ok ? resolve(data.run) : reject(new PandocEngineError(data.error));
  };
  const onError = (event: ErrorEvent) => {
    cleanup();
    endWorker();
    reject(new PandocEngineError(event.message || 'the pandoc worker did not load'));
  };
  const onAbort = () => {
    cleanup();
    // The only way to stop a running conversion is to end its Worker; the next one starts a new Worker.
    endWorker();
    reject(new DOMException('Aborted', 'AbortError'));
  };
  mine.addEventListener('message', onMessage, { signal: listeners.signal });
  mine.addEventListener('error', onError, { signal: listeners.signal });
  signal?.addEventListener('abort', onAbort, { once: true, signal: listeners.signal });
  mine.postMessage({ ...job, id } satisfies WorkerRequest);
});
