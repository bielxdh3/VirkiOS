// Starts a worker for one job and makes sure it is always shut down: when the answer comes, when the user cancels and
// when it takes too long.
import type { GsJob, GsResult } from './gs-core';

export type { GsJob, GsResult };

export interface RunOptions {
  signal?: AbortSignal;
  /** The worker is terminated after this many milliseconds. */
  timeoutMs?: number;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

export function runInWorker(makeWorker: () => Worker, job: GsJob, { signal, timeoutMs = 120_000 }: RunOptions): Promise<GsResult> {
  if (signal?.aborted) {
    return Promise.reject(abortError());
  }
  return new Promise<GsResult>((resolve, reject) => {
    const worker = makeWorker();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let onAbort: () => void = () => {};
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      settle();
    };
    onAbort = () => finish(() => reject(abortError()));
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => finish(() => reject(new DOMException('Ghostscript took too long', 'TimeoutError'))), timeoutMs);
    worker.onmessage = ({ data }: MessageEvent<{ ok: boolean; result?: GsResult; error?: string }>) => {
      finish(() => (data.ok ? resolve(data.result!) : reject(new Error(data.error))));
    };
    worker.onerror = (event: ErrorEvent) => finish(() => reject(new Error(event.message)));
    worker.postMessage(job);
  });
}
