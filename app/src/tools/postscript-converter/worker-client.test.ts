import { describe, expect, it, vi } from 'vitest';
import { orderedPages } from './service';
import { runInWorker } from './worker-client';
import type { GsJob } from './worker-client';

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

const job: GsJob = { wasm: 'https://x.test/gs.wasm', args: ['-dSAFER'], inputName: 'in.ps', input: new Uint8Array([1]) };
const as = (w: FakeWorker) => () => w as unknown as Worker;

describe('runInWorker: Ghostscript runs off the page and Cancel really stops it (found in review: it froze the tab)', () => {
  it('terminates the worker when the job is cancelled', async () => {
    const worker = new FakeWorker();
    const controller = new AbortController();
    const pending = runInWorker(as(worker), job, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminated).toBe(true);
  });

  it('does not even start a worker when the job was cancelled already', async () => {
    const make = vi.fn<() => Worker>();
    const controller = new AbortController();
    controller.abort();
    await expect(runInWorker(make, job, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(make).not.toHaveBeenCalled();
  });

  it('terminates a worker that runs for too long (a PostScript file with an endless loop)', async () => {
    const worker = new FakeWorker();
    await expect(runInWorker(as(worker), job, { timeoutMs: 20 })).rejects.toMatchObject({ name: 'TimeoutError' });
    expect(worker.terminated).toBe(true);
  });

  it('gives back what the worker sends, and shuts the worker down', async () => {
    const worker = new FakeWorker();
    const pending = runInWorker(as(worker), job, {});
    expect(worker.posted).toEqual([job]);
    worker.onmessage?.({ data: { ok: true, result: { code: 0, files: [{ name: 'out.pdf', bytes: new Uint8Array([9]) }] } } });
    expect(await pending).toEqual({ code: 0, files: [{ name: 'out.pdf', bytes: new Uint8Array([9]) }] });
    expect(worker.terminated).toBe(true);
  });

  it('turns an error in the worker into a rejection', async () => {
    const worker = new FakeWorker();
    const pending = runInWorker(as(worker), job, {});
    worker.onmessage?.({ data: { ok: false, error: 'boom' } });
    await expect(pending).rejects.toThrow('boom');
    expect(worker.terminated).toBe(true);
  });
});

describe('orderedPages', () => {
  it('sorts page files by their number, not as text (page 1000 comes after page 101)', () => {
    expect(orderedPages(['out-1000.png', 'out-101.png', 'out-002.png', 'in.ps', 'out-10.png'])).toEqual(['out-002.png', 'out-10.png', 'out-101.png', 'out-1000.png']);
    expect(orderedPages(['out.pdf'])).toEqual(['out.pdf']);
  });
});
