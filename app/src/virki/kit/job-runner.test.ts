// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createJobRunner } from './job-runner';
import type { VkItemResult } from './job-runner';

const ok = (id: string): VkItemResult => ({ id, status: 'ok' });
const ids = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, input: i }));

describe('createJobRunner', () => {
  it('never runs more than `concurrency` items at once and finishes all', async () => {
    let active = 0;
    let peak = 0;
    const runner = createJobRunner<number>({
      concurrency: 2,
      run: async ({ id }) => {
        active++;
        peak = Math.max(peak, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        return ok(id);
      },
    });
    runner.add(ids(7));
    await runner.runFrom();
    expect(peak).toBe(2);
    expect(runner.items.value.every((i) => i.status === 'done' && i.progress === 1)).toBe(true);
  });

  it('one failing item does not stop the others ("197 de 200")', async () => {
    const runner = createJobRunner<number>({
      run: async ({ id, input }) => {
        if (input % 100 === 0) {
          throw new Error('quebrou');
        }
        return ok(id);
      },
    });
    runner.add(ids(200));
    await runner.runFrom();
    expect(runner.summary()).toEqual({ ok: 198, same: 0, locked: 0, failed: 2, total: 200 });
    const bad = runner.items.value.find((i) => i.id === 'f0');
    expect(bad?.status).toBe('error');
    expect(bad?.result?.error?.code).toBe('falha');
  });

  it('a result with status error counts as failed', async () => {
    const runner = createJobRunner<number>({ run: async ({ id }) => ({ id, status: 'error', error: { code: 'senha' } }) });
    runner.add(ids(1));
    await runner.runFrom();
    expect(runner.summary().failed).toBe(1);
  });

  it('cancel aborts in-flight items through the signal and keeps finished ones', async () => {
    const aborted: string[] = [];
    const runner = createJobRunner<number>({
      concurrency: 2,
      run: ({ id, input }, ctx) =>
        new Promise((resolve, reject) => {
          if (input < 2) {
            setTimeout(() => resolve(ok(id)), 5);
            return;
          }
          ctx.signal.addEventListener('abort', () => {
            aborted.push(id);
            reject(new Error('abortado'));
          });
        }),
    });
    runner.add(ids(5));
    const done = runner.runFrom();
    await new Promise((r) => setTimeout(r, 30));
    runner.cancel();
    await done;
    const status = Object.fromEntries(runner.items.value.map((i) => [i.id, i.status]));
    expect(status).toEqual({ f0: 'done', f1: 'done', f2: 'pending', f3: 'pending', f4: 'pending' });
    expect(aborted.sort()).toEqual(['f2', 'f3']);
    // the pending ones can be run again later
    expect(runner.summary().ok).toBe(2);
  });

  it('a result that arrives after cancel is dropped', async () => {
    const runner = createJobRunner<number>({ run: async ({ id }) => new Promise((r) => setTimeout(() => r(ok(id)), 20)) });
    runner.add(ids(1));
    const done = runner.runFrom();
    runner.cancel();
    await done;
    expect(runner.items.value[0].status).toBe('pending');
    expect(runner.items.value[0].result).toBeUndefined();
  });

  it('marks finished items stale when the options signature changes; runFrom only takes pending', async () => {
    const run = vi.fn<(item: { id: string }) => Promise<VkItemResult>>(async ({ id }) => ok(id));
    const runner = createJobRunner<number>({ run });
    runner.setSignature('a');
    runner.add(ids(2));
    await runner.runFrom();
    expect(runner.items.value.some((i) => i.stale)).toBe(false);
    runner.setSignature('b');
    expect(runner.items.value.every((i) => i.stale)).toBe(true);
    runner.add([{ id: 'novo', input: 9 }]);
    await runner.runFrom();
    expect(run).toHaveBeenCalledTimes(3);
    runner.refreshStale();
    await runner.runFrom(['f0']);
    expect(run).toHaveBeenCalledTimes(4);
    expect(runner.items.value.find((i) => i.id === 'f0')?.stale).toBe(false);
    expect(runner.items.value.find((i) => i.id === 'f1')?.status).toBe('pending');
  });

  it('reports progress per item', async () => {
    let seen = 0;
    const runner = createJobRunner<number>({
      run: async ({ id }, ctx) => {
        ctx.progress(0.4);
        seen = runner.items.value[0].progress;
        return ok(id);
      },
    });
    runner.add(ids(1));
    await runner.runFrom();
    expect(seen).toBe(0.4);
  });

  it('a result that finishes after the options changed comes back stale', async () => {
    const runner = createJobRunner<number>({ run: async ({ id }) => new Promise((r) => setTimeout(() => r(ok(id)), 20)) });
    runner.setSignature('a');
    runner.add(ids(1));
    const done = runner.runFrom();
    await new Promise((r) => setTimeout(r, 5));
    runner.setSignature('b');
    await done;
    expect(runner.items.value[0].status).toBe('done');
    expect(runner.items.value[0].stale).toBe(true);
  });

  it('cancel takes effect at once: running items are pending again and a new runFrom sees them', async () => {
    let calls = 0;
    const runner = createJobRunner<number>({
      run: ({ id }, ctx) => {
        calls++;
        return new Promise((resolve, reject) => {
          if (calls > 1) {
            resolve(ok(id));
            return;
          }
          ctx.signal.addEventListener('abort', () => reject(new Error('x')));
        });
      },
    });
    runner.add(ids(1));
    const first = runner.runFrom();
    await new Promise((r) => setTimeout(r, 5));
    runner.cancel();
    expect(runner.items.value[0].status).toBe('pending');
    runner.items.value[0].progress = 0;
    await runner.runFrom();
    await first;
    expect(runner.items.value[0].status).toBe('done');
  });

  it('cancel does not hang on a run that ignores the signal, and late progress is ignored', async () => {
    let progress: (n: number) => void = () => {};
    const runner = createJobRunner<number>({
      run: ({ id }, ctx) => {
        progress = ctx.progress;
        return new Promise((r) => setTimeout(() => r(ok(id)), 50));
      },
    });
    runner.add(ids(1));
    const done = runner.runFrom();
    await new Promise((r) => setTimeout(r, 5));
    runner.cancel();
    await done;
    progress(0.9);
    expect(runner.items.value[0].progress).toBe(0);
    expect(runner.items.value[0].status).toBe('pending');
  });

  it('counts locked and same results on their own, not as ok', async () => {
    const statuses = ['ok', 'same', 'locked'] as const;
    const runner = createJobRunner<number>({ run: async ({ id, input }) => ({ id, status: statuses[input] }) });
    runner.add(ids(3));
    await runner.runFrom();
    expect(runner.summary()).toEqual({ ok: 1, same: 1, locked: 1, failed: 0, total: 3 });
  });

  it('an item removed and put back after the options changed comes back stale', async () => {
    const runner = createJobRunner<number>({ run: async ({ id }) => ok(id) });
    runner.setSignature('a');
    runner.add(ids(1));
    await runner.runFrom();
    const snapshot = { ...runner.items.value[0] };
    runner.remove('f0');
    runner.setSignature('b');
    runner.restore(snapshot);
    expect(runner.items.value[0].stale).toBe(true);
    expect(runner.items.value[0].status).toBe('done');
  });

  it('a queued item removed during a run is never started', async () => {
    const started: string[] = [];
    const runner = createJobRunner<number>({
      concurrency: 1,
      run: async ({ id }) => {
        started.push(id);
        await new Promise((r) => setTimeout(r, 10));
        return ok(id);
      },
    });
    runner.add(ids(3));
    const done = runner.runFrom();
    await new Promise((r) => setTimeout(r, 3));
    runner.remove('f1');
    await done;
    expect(started).toEqual(['f0', 'f2']);
  });
});
