// Starts a worker for one pixel job and makes sure it is always shut down: when the answer comes, and when the user
// cancels. Where there are no workers (the tests) the job runs right here.
import { type PixelJob, runPixelJob } from './pixel-job';
import type { Pixels } from './pixels';

export interface OffThreadOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** Makes the worker; the default is the real one. */
  makeWorker?: () => Worker;
}

const abortError = () => new DOMException('Aborted', 'AbortError');

export function runPixelsOffThread(job: PixelJob, { signal, onProgress, makeWorker }: OffThreadOptions = {}): Promise<Pixels> {
  if (signal?.aborted) {
    return Promise.reject(abortError());
  }
  if (!makeWorker && typeof Worker === 'undefined') {
    return Promise.resolve(runPixelJob(job, onProgress));
  }
  const make = makeWorker ?? (() => new Worker(new URL('./pixel.worker.ts', import.meta.url), { type: 'module' }));
  return new Promise<Pixels>((resolve, reject) => {
    const worker = make();
    let onAbort: () => void = () => {};
    const finish = (settle: () => void) => {
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
      settle();
    };
    onAbort = () => finish(() => reject(abortError()));
    signal?.addEventListener('abort', onAbort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<{ ok?: boolean; pixels?: Pixels; error?: string; progress?: number }>) => {
      if (typeof data.progress === 'number') {
        onProgress?.(data.progress);
        return;
      }
      finish(() => (data.ok ? resolve(data.pixels!) : reject(new Error(data.error))));
    };
    worker.onerror = (event: ErrorEvent) => finish(() => reject(new Error(event.message)));
    worker.postMessage(job);
  });
}
