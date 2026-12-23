import type { Download, Page } from '@playwright/test';

export const smokeContextCloseTimeoutMs = 30_000;

export async function waitForDownload(page: Pick<Page, 'waitForEvent'>): Promise<Download | undefined> {
  try {
    const download = await page.waitForEvent('download', { timeout: 10_000 });
    return await download.failure() === null ? download : undefined;
  } catch {
    return undefined;
  }
}

export function firstSuccessfulDownload(downloads: readonly Promise<Download | undefined>[]): Promise<Download | undefined> {
  return Promise.any(downloads.map((download) => download.then((value) => {
    if (value) return value;
    throw new Error('No download arrived before this listener expired.');
  }))).catch(() => undefined);
}

export type SmokeToolActionResult = {
  download?: Download;
  outputChanged: boolean;
};

export function firstToolActionResult(
  download: Promise<Download | undefined>,
  ...outputSignals: Promise<boolean>[]
): Promise<SmokeToolActionResult> {
  const signals: Promise<SmokeToolActionResult>[] = [
    download.then((value) => value
      ? { download: value, outputChanged: false }
      : Promise.reject(new Error('No download arrived.'))),
    ...outputSignals.map((outputChanged) => outputChanged.then((changed) => changed
      ? { outputChanged: true }
      : Promise.reject(new Error('No visible output changed.')))),
  ];

  return Promise.any(signals).catch(() => ({ outputChanged: false }));
}

export function withDeadline<T>(operation: Promise<T>, timeoutMs: number, onTimeout: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new Error(`Tool smoke check exceeded ${timeoutMs}ms.`));
    }, timeoutMs);
  });

  return Promise.race([operation, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export class SmokeContextCloseError extends Error {
  constructor(timeoutMs: number) {
    super(`Browser context failed to close within ${timeoutMs}ms.`);
    this.name = 'SmokeContextCloseError';
  }
}

export async function closeSmokeContext(
  close: () => Promise<void>,
  timeoutMs: number,
  onCloseFailure: () => void,
): Promise<void> {
  try {
    await withDeadline(Promise.resolve().then(close), timeoutMs, () => undefined);
  } catch {
    onCloseFailure();
    throw new SmokeContextCloseError(timeoutMs);
  }
}

export async function withSmokeWorkerContext<TContext, TResult>(
  createContext: () => Promise<TContext>,
  run: (context: TContext) => Promise<TResult>,
  close: (context: TContext) => Promise<void>,
): Promise<TResult> {
  const context = await createContext();
  try {
    return await run(context);
  } finally {
    await close(context);
  }
}
