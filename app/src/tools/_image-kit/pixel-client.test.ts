import { describe, expect, it, vi } from 'vitest';
import { createPixels } from './pixels';
import { runPixelJob } from './pixel-job';
import { runPixelsOffThread } from './pixel-client';
import type { PixelJob } from './pixel-job';

// A stand-in for a Web Worker that does nothing until the test makes it answer.
class FakeWorker {
  terminated = false;
  posted: unknown[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message: string }) => void) | null = null;
  postMessage(message: unknown) {
    this.posted.push(message);
  }

  terminate() {
    this.terminated = true;
  }
}

const as = (w: FakeWorker) => () => w as unknown as Worker;
const job = (): PixelJob => ({ kind: 'noise-removal', pixels: createPixels(4, 4), options: { method: 'median', strength: 50, detail: 50, colorNoise: 0 } });

describe('heavy pixel tools run off the page (found in review: they froze the tab and Cancel could not work)', () => {
  it('does the work in the worker and gives the picture back', async () => {
    const worker = new FakeWorker();
    const pending = runPixelsOffThread(job(), { makeWorker: as(worker) });
    const answer = createPixels(2, 2);
    worker.onmessage?.({ data: { ok: true, pixels: answer } });
    expect(await pending).toBe(answer);
    expect(worker.terminated).toBe(true);
  });

  it('passes progress on while it works', async () => {
    const worker = new FakeWorker();
    const seen: number[] = [];
    const pending = runPixelsOffThread(job(), { makeWorker: as(worker), onProgress: (f) => seen.push(f) });
    worker.onmessage?.({ data: { progress: 0.25 } });
    worker.onmessage?.({ data: { progress: 0.75 } });
    worker.onmessage?.({ data: { ok: true, pixels: createPixels(1, 1) } });
    await pending;
    expect(seen).toEqual([0.25, 0.75]);
  });

  it('stops the worker when the job is cancelled', async () => {
    const worker = new FakeWorker();
    const controller = new AbortController();
    const pending = runPixelsOffThread(job(), { makeWorker: as(worker), signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
  });

  it('does not start a worker for a job that was cancelled already', async () => {
    const make = vi.fn<() => Worker>();
    const controller = new AbortController();
    controller.abort();
    await expect(runPixelsOffThread(job(), { makeWorker: make, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(make).not.toHaveBeenCalled();
  });

  it('turns an error in the worker into a rejection', async () => {
    const worker = new FakeWorker();
    const pending = runPixelsOffThread(job(), { makeWorker: as(worker) });
    worker.onmessage?.({ data: { ok: false, error: 'boom' } });
    await expect(pending).rejects.toThrow('boom');
    expect(worker.terminated).toBe(true);
  });
});

describe('runPixelJob (what the worker runs)', () => {
  it('runs the noise filter on the pixels it is given', () => {
    const pixels = createPixels(5, 5);
    pixels.data.fill(100);
    pixels.data.set([255, 255, 255, 255], (2 * 5 + 2) * 4);
    const out = runPixelJob({ kind: 'noise-removal', pixels, options: { method: 'median', strength: 50, detail: 50, colorNoise: 0 } });
    expect(out.data[(2 * 5 + 2) * 4]).toBe(100);
  });

  it('runs content-aware resize and reports progress', () => {
    const pixels = createPixels(12, 6);
    pixels.data.fill(80);
    const progress: number[] = [];
    const out = runPixelJob({ kind: 'content-aware-resize', pixels, options: { width: 9, height: 0 } }, (f) => progress.push(f));
    expect(out.width).toBe(9);
    expect(progress.at(-1)).toBe(1);
  });
});
