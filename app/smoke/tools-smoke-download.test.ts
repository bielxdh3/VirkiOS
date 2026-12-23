import { describe, expect, it, vi } from 'vitest';
import type { Download } from '@playwright/test';

describe('waitForDownload', () => {
  it('handles the Playwright rejection when a page closes before a download', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.waitForDownload, 'waitForDownload should handle a closed page').toBeTypeOf('function');
    if (!smokeDownload) return;

    const page = {
      waitForEvent: async () => {
        throw new Error('Target page, context or browser has been closed');
      },
    };

    await expect(smokeDownload.waitForDownload(page)).resolves.toBeUndefined();
  });

  it('waits past an expired listener for another listener to receive the download', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.firstSuccessfulDownload, 'firstSuccessfulDownload should ignore empty listeners').toBeTypeOf('function');
    if (!smokeDownload) return;

    let resolveLater!: (download: Download | undefined) => void;
    const laterDownload = new Promise<Download | undefined>((resolve) => {
      resolveLater = resolve;
    });
    const expected = { suggestedFilename: () => 'result.csv' } as Download;
    const result = smokeDownload.firstSuccessfulDownload([
      Promise.resolve(undefined),
      laterDownload,
    ]);

    resolveLater(expected);
    await expect(result).resolves.toBe(expected);
  });

  it('returns no download after all listeners expire', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.firstSuccessfulDownload, 'firstSuccessfulDownload should handle all expired listeners').toBeTypeOf('function');
    if (!smokeDownload) return;

    await expect(smokeDownload.firstSuccessfulDownload([Promise.resolve(undefined)])).resolves.toBeUndefined();
  });

  it('does not accept a download whose transfer later fails', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.waitForDownload, 'waitForDownload should check transfer completion').toBeTypeOf('function');
    if (!smokeDownload) return;

    const failedDownload = { failure: async () => 'download was cancelled' } as Download;
    const page = { waitForEvent: async () => failedDownload };

    await expect(smokeDownload.waitForDownload(page)).resolves.toBeUndefined();
  });

  it('accepts visible output without waiting for a download listener to expire', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.firstToolActionResult, 'firstToolActionResult should race result signals').toBeTypeOf('function');
    if (!smokeDownload) return;

    const noDownload = new Promise<Download | undefined>(() => undefined);
    await expect(smokeDownload.firstToolActionResult(noDownload, Promise.resolve(true)))
      .resolves.toEqual({ outputChanged: true });
  });

  it('accepts a download without waiting for the output observer to expire', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.firstToolActionResult, 'firstToolActionResult should race result signals').toBeTypeOf('function');
    if (!smokeDownload) return;

    const expected = { suggestedFilename: () => 'result.csv' } as Download;
    const noOutput = new Promise<boolean>(() => undefined);
    await expect(smokeDownload.firstToolActionResult(Promise.resolve(expected), noOutput))
      .resolves.toEqual({ download: expected, outputChanged: false });
  });

  it('returns no result when the download and output observers both expire', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.firstToolActionResult, 'firstToolActionResult should race result signals').toBeTypeOf('function');
    if (!smokeDownload) return;

    await expect(smokeDownload.firstToolActionResult(Promise.resolve(undefined), Promise.resolve(false)))
      .resolves.toEqual({ outputChanged: false });
  });

  it('accepts a refreshed result node when the displayed value repeats', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    const firstToolActionResult = Reflect.get(smokeDownload ?? {}, 'firstToolActionResult') as
      | ((download: Promise<Download | undefined>, ...outputSignals: Promise<boolean>[]) => Promise<{ outputChanged: boolean }>)
      | undefined;
    expect(firstToolActionResult, 'firstToolActionResult should accept repeated-value refresh evidence').toBeTypeOf('function');
    if (!firstToolActionResult) return;

    await expect(firstToolActionResult(
      Promise.resolve(undefined),
      Promise.resolve(false),
      Promise.resolve(false),
      Promise.resolve(true),
    )).resolves.toEqual({ outputChanged: true });
  });
});

describe('withDeadline', () => {
  it('closes a stalled tool check when its route deadline expires', async () => {
    const smokeWait = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeWait?.withDeadline, 'withDeadline should bound a stalled tool check').toBeTypeOf('function');
    if (!smokeWait) return;

    const closeContext = vi.fn();
    const stalledCheck = new Promise<never>(() => undefined);
    await expect(smokeWait.withDeadline(stalledCheck, 5, closeContext)).rejects.toThrow('Tool smoke check exceeded 5ms.');
    expect(closeContext).toHaveBeenCalledOnce();
  });
});

describe('closeSmokeContext', () => {
  it('allows bounded cleanup time for browser contexts under load', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.smokeContextCloseTimeoutMs).toBe(30_000);
  });

  it('waits for the browser context close promise before returning', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    const closeSmokeContext = Reflect.get(smokeDownload ?? {}, 'closeSmokeContext') as
      | ((close: () => Promise<void>, timeoutMs: number) => Promise<void>)
      | undefined;
    expect(closeSmokeContext, 'closeSmokeContext should await context cleanup').toBeTypeOf('function');
    if (!closeSmokeContext) return;

    let finishClose!: () => void;
    const close = vi.fn(() => new Promise<void>((resolve) => {
      finishClose = resolve;
    }));
    let finished = false;
    const pending = closeSmokeContext(close, 50).then(() => {
      finished = true;
    });

    await Promise.resolve();
    expect(close).toHaveBeenCalledOnce();
    expect(finished).toBe(false);
    finishClose();
    await pending;
    expect(finished).toBe(true);
  });

  it('rejects when context closure cannot be confirmed before its own deadline', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    const closeSmokeContext = Reflect.get(smokeDownload ?? {}, 'closeSmokeContext') as
      | ((close: () => Promise<void>, timeoutMs: number) => Promise<void>)
      | undefined;
    expect(closeSmokeContext, 'closeSmokeContext should bound context cleanup').toBeTypeOf('function');
    if (!closeSmokeContext) return;

    let stopScheduling = false;
    await expect(closeSmokeContext(() => new Promise<void>(() => undefined), 5, () => {
      stopScheduling = true;
    }))
      .rejects.toThrow('Browser context failed to close within 5ms.');
    expect(stopScheduling).toBe(true);
  });
});

describe('withSmokeWorkerContext', () => {
  it('reuses one context for a worker and closes it after its route loop', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.withSmokeWorkerContext, 'withSmokeWorkerContext should scope one context to a worker').toBeTypeOf('function');
    if (!smokeDownload) return;

    const context = { cache: 'worker-cache' };
    const createContext = vi.fn(async () => context);
    const close = vi.fn(async () => undefined);
    const visited: typeof context[] = [];

    await smokeDownload.withSmokeWorkerContext(createContext, async (workerContext) => {
      visited.push(workerContext);
      visited.push(workerContext);
    }, close);

    expect(createContext).toHaveBeenCalledOnce();
    expect(visited).toEqual([context, context]);
    expect(close).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith(context);
  });

  it('closes the worker context after a route loop fails', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.withSmokeWorkerContext, 'withSmokeWorkerContext should close after failures').toBeTypeOf('function');
    if (!smokeDownload) return;

    const context = { cache: 'worker-cache' };
    const close = vi.fn(async () => undefined);
    await expect(smokeDownload.withSmokeWorkerContext(
      async () => context,
      async () => { throw new Error('route worker failed'); },
      close,
    )).rejects.toThrow('route worker failed');
    expect(close).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith(context);
  });
});
